"""Turns a breach check into exposure categories, a severity, recommended actions and progress.

Everything here works only from what the breach sources reported. Nothing is guessed.
"""
import re
from datetime import timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..models import utcnow
from ..models.cleanup import (CleanupAction, CleanupPreference, CleanupSession, CleanupUser, RemovalRequest,
                              RemovalRequestEvent)

CATEGORIES = ("email", "password", "phone", "name", "address", "ip", "username", "dob", "financial",
              "government_id", "other")
# Order matters: "Email addresses" and "IP addresses" must be matched before "address".
PATTERNS = [
    ("other", r"password hint|security question"),
    ("email", r"e-?mail"),
    ("ip", r"\bip\b|ip[ _-]?address"),
    ("password", r"password|passwd"),
    ("financial", r"credit|debit|\bcard|bank|financial|payment|iban|\bcvv"),
    ("government_id", r"social security|\bssn\b|passport|government|national id|driver'?s? licen|tax id|aadhaar|citizenship"),
    ("dob", r"birth|\bdob\b"),
    ("phone", r"phone|mobile"),
    ("username", r"user ?_?name|login"),
    ("address", r"address|postcode|zip code|\bcity\b"),
    ("name", r"name"),
]


def classify(label: str) -> str:
    text = label.strip().lower()
    return next((category for category, pattern in PATTERNS if re.search(pattern, text)), "other")


def categorise(labels: list[str]) -> list[str]:
    found = {classify(label) for label in labels if label.strip()}
    return [c for c in CATEGORIES if c in found]


def severity(categories: list[str], breach_count: int) -> tuple[str, list[str]]:
    """Returns the level and the codes of the reasons for it."""
    has = set(categories)
    critical = [c for c in ("government_id", "financial") if c in has]
    if critical:
        return "critical", critical
    high = ["password"] if "password" in has else []
    if len(has & {"dob", "address", "phone"}) >= 2:
        high.append("identity_combo")
    if high:
        return "high", high
    medium = [c for c in ("phone", "address", "dob") if c in has]
    if breach_count >= 5:
        medium.append("many_breaches")
    if medium:
        return "medium", medium
    if breach_count == 0:
        return "low", ["no_breaches"]
    return "low", ["basic"] if has else ["unknown_data"]


RANK = {"low": 0, "medium": 1, "high": 2, "critical": 3}
ACTIONS = {  # category: [(action key, priority)]
    "password": [("change_compromised", "critical"), ("change_reused", "high"), ("enable_2fa", "high"),
                 ("sign_out_sessions", "medium"), ("password_manager", "medium")],
    "email": [("phishing_protection", "medium"), ("review_recovery", "medium"), ("login_alerts", "medium")],
    "phone": [("sim_swap", "high"), ("carrier_pin", "high"), ("sms_phishing", "medium")],
    "financial": [("contact_bank", "critical"), ("monitor_transactions", "high"), ("fraud_resources", "medium")],
    "government_id": [("identity_theft", "critical"), ("credit_protection", "high")],
    "dob": [("identity_theft", "high")],
    "address": [("identity_theft", "medium")],
    "ip": [("secure_network", "low")],
    "username": [("review_usernames", "low")],
    "name": [("phishing_protection", "low")],
    "other": [("review_accounts", "low")],
}
PREVENTIVE = [("enable_2fa", "medium"), ("password_manager", "medium"), ("review_recovery", "low"),
              ("phishing_protection", "low"), ("search_yourself", "low")]


def recommend(categories: list[str], breach_count: int) -> list[dict]:
    chosen: dict[str, dict] = {}
    wanted = [(key, priority, category) for category in categories for key, priority in ACTIONS[category]]
    if breach_count == 0:
        wanted = [(key, priority, "other") for key, priority in PREVENTIVE]
    elif not wanted:  # a source flagged the address without saying what was exposed
        wanted = [(key, priority, "other") for key, priority in [("review_accounts", "medium"), *PREVENTIVE[:2]]]
    for key, priority, category in wanted:
        if key not in chosen or RANK[priority] > RANK[chosen[key]["priority"]]:
            chosen[key] = {"key": key, "priority": priority, "category": category}
    return sorted(chosen.values(), key=lambda a: -RANK[a["priority"]])


def suggest_providers(providers: dict[str, dict], categories: list[str], breach_count: int, region: str) -> list[str]:
    if not breach_count:
        return []
    exposed = set(categories) or {"email"}
    return [p["id"] for p in providers.values()
            if ("global" in p["regions"] or region in p["regions"]) and exposed & set(p["categories"])
            and p["id"] != "google_outdated"]  # only useful once a page has already changed


def analyse(breaches: list[dict], extra: list[str], unnamed: int) -> dict:
    labels = [label for breach in breaches for label in breach["data"]] + extra
    count = len(breaches) + unnamed
    categories = categorise(labels)
    level, reasons = severity(categories, count)
    return {"breach_count": count, "categories": categories, "severity": level, "reasons": reasons,
            "actions": recommend(categories, count)}


# ---------------------------------------------------------------- request statuses
STATUSES = ("not_started", "in_progress", "awaiting_verification", "submitted", "pending", "confirmed",
            "rejected", "failed", "follow_up", "cancelled")
TRANSITIONS = {
    "not_started": {"in_progress", "awaiting_verification", "submitted", "cancelled"},
    "in_progress": {"awaiting_verification", "submitted", "failed", "cancelled"},
    "awaiting_verification": {"submitted", "failed", "cancelled"},
    "submitted": {"pending", "confirmed", "rejected", "failed", "follow_up", "cancelled"},
    "pending": {"confirmed", "rejected", "failed", "follow_up", "cancelled"},
    "follow_up": {"submitted", "pending", "confirmed", "rejected", "failed", "cancelled"},
    "confirmed": {"follow_up"},  # the information can reappear
    "rejected": {"in_progress", "cancelled"},
    "failed": {"in_progress", "cancelled"},
    "cancelled": {"not_started"},
}
CLOSED = {"confirmed", "rejected", "failed", "cancelled"}
SENT = {"submitted", "pending", "follow_up", "confirmed"}


def progress(actions: list[CleanupAction], requests: list[RemovalRequest]) -> dict:
    """Completed applicable actions over all applicable ones. A sent request is not a confirmed removal."""
    security = [a for a in actions if a.status != "not_applicable"]
    removals = [r for r in requests if r.status != "cancelled"]
    done = sum(a.status == "done" for a in security)
    sent = sum(r.status in SENT for r in removals)
    total = len(security) + len(removals)
    return {
        "percent": round(100 * (done + sent) / total) if total else 0,
        "total": total, "completed": done + sent,
        "security_total": len(security), "security_done": done,
        "removals_total": len(removals), "submitted": sent,
        "pending": sum(r.status in ("submitted", "pending", "follow_up") for r in removals),
        "confirmed": sum(r.status == "confirmed" for r in removals),
        "failed": sum(r.status in ("failed", "rejected") for r in removals),
        "outstanding": total - done - sent,
    }


# ---------------------------------------------------------------- retention and deletion
def erase(db: Session, user_id: str) -> None:
    """Removes a workspace and everything in it. Explicit deletes: SQLite does not cascade by default."""
    for model in (RemovalRequestEvent, RemovalRequest, CleanupAction, CleanupSession, CleanupPreference):
        db.execute(delete(model).where(model.user_id == user_id))
    db.execute(delete(CleanupUser).where(CleanupUser.id == user_id))
    db.commit()


def apply_retention(db: Session, user_id: str, days: int) -> None:
    """Drops saved checks and closed requests older than the owner's chosen period."""
    limit = utcnow() - timedelta(days=days)
    old = db.scalars(select(RemovalRequest.id).where(
        RemovalRequest.user_id == user_id, RemovalRequest.open_key.is_(None), RemovalRequest.updated_at < limit)).all()
    if old:
        db.execute(delete(RemovalRequestEvent).where(RemovalRequestEvent.request_id.in_(old)))
        db.execute(delete(RemovalRequest).where(RemovalRequest.id.in_(old)))
    stale = db.scalars(select(CleanupSession.id).where(
        CleanupSession.user_id == user_id, CleanupSession.created_at < limit)).all()
    if stale:
        for request in db.scalars(select(RemovalRequest).where(RemovalRequest.session_id.in_(stale))):
            request.session_id = None
        db.execute(delete(CleanupSession).where(CleanupSession.id.in_(stale)))
    db.commit()


def purge_inactive(db: Session, days: int) -> int:
    """Removes workspaces nobody has opened for the retention period."""
    limit = utcnow() - timedelta(days=days)
    users = db.scalars(select(CleanupUser.id).where(CleanupUser.last_seen_at < limit)).all()
    for user_id in users:
        erase(db, user_id)
    return len(users)
