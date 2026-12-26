"""Plans, daily limits and payments.

Free: a few checks a day; a breach check says that data leaked, but not where. Standard: everything, with a higher daily
limit. Premium: everything, with no daily limit, for the owner and a few family members. Breach checks on Free start after a
short wait, which the page says openly. The short pause against automated abuse (middleware/security.py) is for all.
"""
import base64
import binascii
import hashlib
import hmac
import json
import logging
import re
import secrets
import time
from datetime import timedelta

import httpx
from fastapi import Header, HTTPException, Request
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import settings
from ..database import SessionLocal
from ..middleware.security import client_ip
from ..models import utcnow
from ..models.plans import DailyUse, FamilyMember, PlanKey, PlanPayment
from ..utils.privacy import keyed_hash
from .dashboard_stats import today

log = logging.getLogger("cybersaathi.plans")
PRICES = {"standard": 499, "premium": 1099}  # rupees for PERIOD; nothing renews by itself
PERIOD = timedelta(days=30)
LIMITS = {"free": settings.free_daily_checks, "standard": settings.standard_daily_checks, "premium": None}
FAMILY = 5  # people a Premium owner can add
FREE_WAIT = 5  # seconds before a free breach check starts
SHARED = 10  # people behind one address (a school, a mobile network) share this many free allowances

# eSewa publishes this code and secret for testing. No money moves with them.
TEST_CODE, TEST_SECRET = "EPAYTEST", "8gBm/:&EnhH.1/q"


class PlanProblem(HTTPException):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(402, message)
        self.code = code


# ---------------------------------------------------------------- who is asking
def find(db: Session, key: str) -> PlanKey | None:
    return db.scalar(select(PlanKey).where(PlanKey.key_hash == keyed_hash(f"plan:{key}"))) if 20 <= len(key) <= 100 else None


def seat(db: Session, key: str) -> tuple[PlanKey | None, FamilyMember | None]:
    """The plan a key may use: its own, or the Premium plan of the owner who added this person."""
    own = find(db, key)
    if own or not 20 <= len(key) <= 100:
        return own, None
    member = db.scalar(select(FamilyMember).where(FamilyMember.key_hash == keyed_hash(f"plan:{key}")))
    owner = db.get(PlanKey, member.owner_id) if member else None
    return (owner if plan_of(owner) == "premium" else None), member


def plan_of(row: PlanKey | None) -> str:
    return row.plan if row and row.expires_at and row.expires_at > utcnow() else "free"


def allowances(request: Request, row: PlanKey | None, visitor: str) -> list[tuple[str, int]]:
    """The counters a check goes on, with their limits. Free visitors are counted by browser and, more loosely, by address."""
    plan = plan_of(row)
    if LIMITS[plan] is None:
        return []
    if plan != "free":
        return [(f"key:{row.id}", LIMITS[plan])]
    limit = LIMITS["free"]
    address = keyed_hash(f"address:{today()}:{client_ip(request)}")  # changes daily, so days cannot be linked
    if not re.fullmatch(r"[A-Za-z0-9-]{16,64}", visitor):
        return [(address, limit)]
    return [(keyed_hash(f"visitor:{today()}:{visitor}"), limit), (address, limit * SHARED)]


# ---------------------------------------------------------------- daily limit
def used(db: Session, owner: str) -> int:
    return db.scalar(select(DailyUse.used).where(DailyUse.owner == owner, DailyUse.day == today())) or 0


def take(db: Session, owner: str, limit: int) -> bool:
    """Counts one check in a single step, so checks sent at the same moment cannot pass the limit."""
    day = today()
    mine = (DailyUse.owner == owner, DailyUse.day == day)
    for _ in range(2):
        counted = db.execute(update(DailyUse).where(*mine, DailyUse.used < limit).values(used=DailyUse.used + 1)).rowcount
        db.commit()
        if counted:
            return True
        if limit < 1 or db.scalar(select(DailyUse.used).where(*mine)) is not None:
            return False
        try:
            db.add(DailyUse(owner=owner, day=day, used=1))
            db.execute(delete(DailyUse).where(DailyUse.day < day - timedelta(days=1)))
            db.commit()
            return True
        except IntegrityError:  # another check made the row first
            db.rollback()
    return False


def give_back(db: Session, owner: str) -> None:
    db.execute(update(DailyUse).where(DailyUse.owner == owner, DailyUse.day == today(), DailyUse.used > 0)
               .values(used=DailyUse.used - 1))
    db.commit()


def one_check(request: Request, x_plan_key: str = Header(default=""), x_visitor: str = Header(default="")):
    """Route dependency: counts a check, and gives it back when the check fails."""
    taken: list[str] = []
    with SessionLocal() as db:
        for owner, limit in allowances(request, seat(db, x_plan_key)[0], x_visitor):
            if not take(db, owner, limit):
                for other in taken:
                    give_back(db, other)
                raise PlanProblem("DAILY_LIMIT", "You have used today's checks. They start again at midnight, Nepal time.")
            taken.append(owner)
    try:
        yield
    except Exception:
        with SessionLocal() as db:
            for owner in taken:
                give_back(db, owner)
        raise


def paid_plan(x_plan_key: str = Header(default="")) -> str:
    """Route dependency: only for Standard and Premium."""
    with SessionLocal() as db:
        plan = plan_of(seat(db, x_plan_key)[0])
    if plan == "free":
        raise PlanProblem("PLAN_NEEDED", "This is part of the Standard and Premium plans.")
    return plan


# ---------------------------------------------------------------- family
def family(db: Session, owner: PlanKey) -> list[FamilyMember]:
    return list(db.scalars(select(FamilyMember).where(FamilyMember.owner_id == owner.id).order_by(FamilyMember.created_at)))


def add_member(db: Session, owner: PlanKey, name: str) -> tuple[FamilyMember, str]:
    """A new member and their key. Only a hash of the key is kept, so it can be shown just once."""
    db.scalar(select(PlanKey).where(PlanKey.id == owner.id).with_for_update())  # two requests at once must not pass the limit
    if len(family(db, owner)) >= FAMILY:
        raise HTTPException(409, f"You can add up to {FAMILY} family members. Remove one first.")
    key = secrets.token_urlsafe(32)
    member = FamilyMember(owner_id=owner.id, key_hash=keyed_hash(f"plan:{key}"), name=name)
    db.add(member)
    db.commit()
    return member, key


# ---------------------------------------------------------------- breach checks: one check, several sources
def breach_ticket(email: str, full: bool) -> str:
    until, part = int(time.time()) + 900, "full" if full else "part"
    return f"{until}.{part}.{keyed_hash(f'breach:{email.strip().lower()}:{until}:{part}')}"


def open_ticket(ticket: str, email: str) -> bool:
    """True when the ticket allows the names of the breached sites."""
    until, part, seal = (ticket.split(".") + ["", "", ""])[:3]
    right = keyed_hash(f"breach:{email.strip().lower()}:{until}:{part}")
    if not hmac.compare_digest(seal.encode(), right.encode()) or int(until) < time.time():
        raise HTTPException(403, "This check has run out. Start it again.")
    return part == "full"


def without_names(result: dict) -> dict:
    """What the free plan gets: how many places and which kinds of data, never the names or dates."""
    rows = result.get("rows", [])
    kinds = sorted({kind for row in rows for kind in row.get("data") or []})[:40]
    return {**{k: v for k, v in result.items() if k in ("flagged", "hidden", "fields", "pastes", "skipped")},
            "rows": [], "locked": len(rows), "kinds": kinds}


# ---------------------------------------------------------------- payments
class NotConfirmed(Exception):
    """`why` is one of: unpaid, down."""

    def __init__(self, why: str) -> None:
        super().__init__(why)
        self.why = why


def mode() -> str:
    if not settings.esewa_code:
        return "demo"
    return "esewa-test" if settings.esewa_code == TEST_CODE else "esewa"


def _host(provider: str) -> str:
    return "https://rc-epay.esewa.com.np" if provider == "esewa-test" else "https://epay.esewa.com.np"


def _seal(message: str, provider: str) -> str:
    secret = TEST_SECRET if provider == "esewa-test" else settings.esewa_secret
    return base64.b64encode(hmac.new(secret.encode(), message.encode(), hashlib.sha256).digest()).decode()


def order(db: Session, row: PlanKey | None, plan: str) -> tuple[PlanPayment, str | None]:
    """A new unpaid order, and a new key when the visitor has none yet."""
    if row and plan_of(row) == "premium" and plan == "standard":
        raise HTTPException(409, "You already have Premium, which includes everything in Standard.")
    old = utcnow() - timedelta(days=7)  # orders nobody paid, and keys that never had a paid one
    db.execute(delete(PlanPayment).where(PlanPayment.status == "pending", PlanPayment.created_at < old))
    db.execute(delete(PlanKey).where(PlanKey.expires_at.is_(None), PlanKey.created_at < old,
                                     PlanKey.id.not_in(select(PlanPayment.owner_id))))
    key = None
    if not row:
        key = secrets.token_urlsafe(32)
        row = PlanKey(key_hash=keyed_hash(f"plan:{key}"))
        db.add(row)
        db.flush()
    payment = PlanPayment(owner_id=row.id, plan=plan, amount=PRICES[plan], provider=mode())
    db.add(payment)
    db.commit()
    return payment, key


def checkout(payment: PlanPayment, site: str) -> dict | None:
    """The form that opens eSewa. The amount is signed, so it cannot be changed in the browser."""
    if payment.provider == "demo":
        return None
    code, amount = settings.esewa_code, str(payment.amount)
    return {"url": f"{_host(payment.provider)}/api/epay/main/v2/form", "fields": {
        "amount": amount, "tax_amount": "0", "product_service_charge": "0", "product_delivery_charge": "0", "total_amount": amount,
        "transaction_uuid": payment.id, "product_code": code,
        "success_url": f"{site}/plans/paid", "failure_url": f"{site}/plans/failed",
        "signed_field_names": "total_amount,transaction_uuid,product_code",
        "signature": _seal(f"total_amount={amount},transaction_uuid={payment.id},product_code={code}", payment.provider),
    }}


def _matches(answer: dict, payment: PlanPayment) -> bool:
    try:
        total = float(str(answer.get("total_amount")).replace(",", ""))
    except ValueError:
        return False
    return (answer.get("status") == "COMPLETE" and total == payment.amount and answer.get("transaction_uuid") == payment.id
            and answer.get("product_code") == settings.esewa_code)


def signed_answer(data: str, provider: str) -> dict | None:
    """The note eSewa sends back with the visitor, if its signature is right."""
    try:
        answer = json.loads(base64.b64decode(data.replace(" ", "+") + "=" * (-len(data) % 4)))
        names = answer["signed_field_names"].split(",")
        message = ",".join(f"{name}={answer[name]}" for name in names)
        sealed = hmac.compare_digest(str(answer["signature"]).encode(), _seal(message, provider).encode())
    except (binascii.Error, ValueError, KeyError, TypeError, AttributeError):
        return None
    return answer if sealed and {"status", "total_amount", "transaction_uuid", "product_code"} <= set(names) else None


def confirm(db: Session, payment: PlanPayment, data: str = "") -> None:
    """Switches the plan on after the payment service itself says the order was paid."""
    if payment.status == "paid":
        return
    reference = "demo"
    if payment.provider != mode():
        raise NotConfirmed("unpaid")  # a leftover demo order must not count once real payments are on
    if payment.provider != "demo":
        try:
            reply = httpx.get(f"{_host(payment.provider)}/api/epay/transaction/status/", timeout=12, params={
                "product_code": settings.esewa_code, "total_amount": payment.amount, "transaction_uuid": payment.id})
            reply.raise_for_status()
            answer = reply.json()
        except (httpx.HTTPError, ValueError) as problem:
            log.warning("Payment status unavailable: %s", type(problem).__name__)
            answer = signed_answer(data, payment.provider)
            if answer is None:
                raise NotConfirmed("down") from None
        if not isinstance(answer, dict) or not _matches(answer, payment):
            raise NotConfirmed("unpaid")
        reference = str(answer.get("ref_id") or answer.get("transaction_code") or "")[:40]
    activate(db, payment, reference)


def activate(db: Session, payment: PlanPayment, reference: str) -> None:
    now = utcnow()
    row = db.scalar(select(PlanKey).where(PlanKey.id == payment.owner_id).with_for_update())
    # Confirming twice (two tabs, a reload) must add the days only once.
    first = db.execute(update(PlanPayment).where(PlanPayment.id == payment.id, PlanPayment.status == "pending")
                       .values(status="paid", paid_at=now, reference=reference)).rowcount
    if first:
        current = plan_of(row)
        left = row.expires_at - now if current != "free" else timedelta()
        bought = PERIOD
        # Moving between plans counts by value: unused Standard days become fewer Premium days, and so does a late Standard order.
        worth = PRICES["standard"] / PRICES["premium"]
        if current == "standard" and payment.plan == "premium":
            left *= worth
        elif current == "premium" and payment.plan == "standard":
            bought *= worth
        if current != "premium":
            row.plan = payment.plan
        row.expires_at = now + left + bought
    db.commit()
    db.refresh(payment)
