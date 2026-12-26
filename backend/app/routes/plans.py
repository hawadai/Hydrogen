"""Plans: what the visitor has, buying one and confirming the payment."""
import os
from datetime import timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import utcnow
from ..models.plans import PlanKey, PlanPayment
from ..schemas import Strict
from ..services import plans

router = APIRouter(prefix="/api/plans", tags=["plans"])


class OrderIn(Strict):
    plan: Literal["standard", "premium"]


class ConfirmIn(Strict):
    order: str = Field(max_length=36)
    data: str = Field(default="", max_length=4000)


def holder(x_plan_key: str = Header(default=""), db: Session = Depends(get_db)) -> PlanKey | None:
    return plans.find(db, x_plan_key)


def site(request: Request) -> str:
    """Where eSewa sends the visitor back to."""
    vercel = os.getenv("VERCEL_PROJECT_PRODUCTION_URL")
    known = os.getenv("SITE_URL") or (f"https://{vercel}" if vercel else "")
    origin = request.headers.get("origin", "")
    return (known or (origin if settings.environment != "production" else "")).rstrip("/")


def view(request: Request, row: PlanKey | None, visitor: str, db: Session) -> dict:
    plan = plans.plan_of(row)
    counters = plans.allowances(request, row, visitor)
    waiting = db.scalars(select(PlanPayment.id).where(
        PlanPayment.owner_id == row.id, PlanPayment.status == "pending", PlanPayment.provider == plans.mode(),
        PlanPayment.provider != "demo", PlanPayment.created_at > utcnow() - timedelta(days=2),
    ).order_by(PlanPayment.created_at.desc()).limit(3)).all() if row else []
    return {
        "plan": plan, "known": row is not None, "expired": bool(row and row.expires_at and plan == "free"),
        "expires_at": row.expires_at.replace(tzinfo=timezone.utc) if plan != "free" else None,
        "limit": plans.LIMITS[plan], "used": plans.used(db, counters[0][0]) if counters else 0,
        "left": min((max(0, limit - plans.used(db, owner)) for owner, limit in counters), default=None),
        "prices": plans.PRICES, "limits": plans.LIMITS, "days": plans.PERIOD.days, "mode": plans.mode(), "waiting": waiting,
    }


@router.get("/me")
def me(request: Request, x_visitor: str = Header(default=""), row: PlanKey | None = Depends(holder), db: Session = Depends(get_db)):
    return view(request, row, x_visitor, db)


@router.post("/order", status_code=201)
def order(req: OrderIn, request: Request, row: PlanKey | None = Depends(holder), db: Session = Depends(get_db)):
    address = site(request)
    if plans.mode() != "demo" and not address:
        raise HTTPException(503, "Payments are not set up yet.")
    payment, key = plans.order(db, row, req.plan)
    return {"order": payment.id, "key": key, "plan": payment.plan, "amount": payment.amount, "mode": payment.provider,
            "checkout": plans.checkout(payment, address)}


@router.post("/confirm")
def confirm(req: ConfirmIn, request: Request, x_visitor: str = Header(default=""), row: PlanKey | None = Depends(holder),
            db: Session = Depends(get_db)):
    payment = db.get(PlanPayment, req.order)
    if not row or not payment or payment.owner_id != row.id:
        raise HTTPException(404, "This order was not found.")
    try:
        plans.confirm(db, payment, req.data)
    except plans.NotConfirmed as problem:
        if problem.why == "down":
            raise HTTPException(503, "eSewa did not answer. If you paid, your plan starts as soon as it does. Try again in a minute.") from None
        raise HTTPException(409, "eSewa has not received this payment. If you did pay, try again in a few minutes.") from None
    db.refresh(row)
    return view(request, row, x_visitor, db)
