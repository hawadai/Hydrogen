"""Privacy Cleanup API. Every record belongs to one private key and is only reachable with it."""
import logging
import os
import secrets
from datetime import timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import utcnow
from ..models.cleanup import (CleanupAction, CleanupPreference, CleanupSession, CleanupUser, RemovalRequest,
                              RemovalRequestEvent)
from ..schemas.cleanup import (ActionUpdate, Findings, Preferences, RequestsIn, RequestUpdate, SessionIn)
from ..services import cleanup, removal_registry
from ..services.plans import paid_plan
from ..utils.privacy import CODE_RE, clean_text, keyed_hash

router = APIRouter(prefix="/api/cleanup", tags=["cleanup"])
# Export and delete stay open to everyone: people can always get and remove what was saved about them.
PAID = [Depends(paid_plan)]
log = logging.getLogger("cybersaathi.cleanup")  # ids and event names only, never content
if not log.handlers:
    log.addHandler(logging.StreamHandler())
    log.setLevel(logging.INFO)


def audit(event: str, user: CleanupUser) -> None:
    log.info("cleanup %s user=%s", event, user.id[:8])


def current_user(authorization: str = Header(default=""), db: Session = Depends(get_db)) -> CleanupUser:
    scheme, _, key = authorization.partition(" ")
    user = None
    if scheme.lower() == "bearer" and 20 <= len(key) <= 100:
        user = db.scalar(select(CleanupUser).where(CleanupUser.key_hash == keyed_hash(f"cleanup:{key}")))
    if not user:
        raise HTTPException(401, "A valid Privacy Cleanup key is needed.")
    if utcnow() - user.last_seen_at > timedelta(hours=1):
        user.last_seen_at = utcnow()
        db.commit()
        cleanup.apply_retention(db, user.id, preferences(db, user).retention_days)
    return user


def preferences(db: Session, user: CleanupUser) -> CleanupPreference:
    row = db.get(CleanupPreference, user.id)
    if not row:
        row = CleanupPreference(user_id=user.id, region="OTHER", retention_days=settings.cleanup_retention_days,
                                reminders_enabled=True)
        db.add(row)
        db.commit()
    return row


def utc(value):
    return value and value.replace(tzinfo=timezone.utc)


def request_view(row: RemovalRequest, events: list[RemovalRequestEvent]) -> dict:
    return {
        "id": row.id, "provider_id": row.provider_id, "session_id": row.session_id,
        "target": (row.target or {}).get("name", ""), "data_category": row.data_category,
        "request_type": row.request_type, "status": row.status, "created_at": utc(row.created_at),
        "submitted_at": utc(row.submitted_at), "updated_at": utc(row.updated_at), "follow_up_on": row.follow_up_on,
        "evidence": row.evidence or "", "notes": row.notes or "",
        # Nothing here can check a provider's site, so every outcome is the user's own report.
        "verification": "user_reported",
        "allowed": sorted(cleanup.TRANSITIONS[row.status]),
        "timeline": [{"from": e.from_status, "to": e.to_status, "at": utc(e.at)} for e in events],
    }


def workspace_view(db: Session, user: CleanupUser) -> dict:
    prefs = preferences(db, user)
    sessions = db.scalars(select(CleanupSession).where(CleanupSession.user_id == user.id)
                          .order_by(CleanupSession.created_at.desc())).all()
    actions = db.scalars(select(CleanupAction).where(CleanupAction.user_id == user.id)).all()
    requests = db.scalars(select(RemovalRequest).where(RemovalRequest.user_id == user.id)
                          .order_by(RemovalRequest.created_at.desc())).all()
    events = db.scalars(select(RemovalRequestEvent).where(RemovalRequestEvent.user_id == user.id)
                        .order_by(RemovalRequestEvent.id)).all()
    latest = sessions[0] if sessions else None
    suggested = []
    if latest:
        data = latest.data or {}
        suggested = cleanup.suggest_providers(removal_registry.providers(), data.get("categories", []),
                                              latest.breach_count, prefs.region)
    history = [{"at": utc(s.created_at), "type": "check", "breaches": s.breach_count, "severity": s.severity} for s in sessions]
    history += [{"at": utc(a.completed_at), "type": "action", "key": a.action_key} for a in actions if a.completed_at]
    by_id = {r.id: r for r in requests}
    history += [{"at": utc(e.at), "type": "request", "provider_id": by_id[e.request_id].provider_id, "status": e.to_status}
                for e in events if e.request_id in by_id]
    return {
        "preferences": {"region": prefs.region, "retention_days": prefs.retention_days,
                        "reminders_enabled": prefs.reminders_enabled},
        "session": latest and {"id": latest.id, "created_at": utc(latest.created_at), "severity": latest.severity,
                               "breach_count": latest.breach_count, **(latest.data or {})},
        "actions": [{"id": a.id, "key": a.action_key, "category": a.category, "priority": a.priority,
                     "status": a.status, "completed_at": utc(a.completed_at)}
                    for a in sorted(actions, key=lambda a: (-cleanup.RANK[a.priority], a.action_key))],
        "requests": [request_view(r, [e for e in events if e.request_id == r.id]) for r in requests],
        "suggested_providers": suggested,
        "progress": cleanup.progress(actions, requests),
        "history": sorted(history, key=lambda h: h["at"], reverse=True)[:200],
        "temporary_storage": settings.temporary_storage,
    }


@router.get("/providers")
def providers(language: str = Query("en", pattern="^(en|ne)$")):
    return {"providers": removal_registry.localised(language)}


@router.post("/analyse")
def analyse(req: Findings):
    """Severity and recommendations for a check. Nothing is stored."""
    return cleanup.analyse([b.model_dump() for b in req.breaches], req.extra_types, req.unnamed)


@router.post("/workspace", status_code=201, dependencies=PAID)
def create_workspace(db: Session = Depends(get_db)):
    cleanup.purge_inactive(db, int(os.getenv("CLEANUP_PURGE_DAYS", "365")))
    key = secrets.token_urlsafe(32)
    user = CleanupUser(key_hash=keyed_hash(f"cleanup:{key}"))
    db.add(user)
    db.commit()
    preferences(db, user)
    audit("workspace_created", user)
    return {"key": key}


@router.get("/workspace", dependencies=PAID)
def workspace(user: CleanupUser = Depends(current_user), db: Session = Depends(get_db)):
    return workspace_view(db, user)


@router.delete("/workspace")
def delete_workspace(user: CleanupUser = Depends(current_user), db: Session = Depends(get_db)):
    audit("workspace_deleted", user)
    cleanup.erase(db, user.id)
    return {"success": True}


@router.patch("/preferences", dependencies=PAID)
def set_preferences(req: Preferences, user: CleanupUser = Depends(current_user), db: Session = Depends(get_db)):
    row = preferences(db, user)
    for field, value in req.model_dump(exclude_none=True).items():
        setattr(row, field, value)
    db.commit()
    if req.retention_days:
        cleanup.apply_retention(db, user.id, row.retention_days)
    return workspace_view(db, user)


@router.post("/sessions", status_code=201, dependencies=PAID)
def save_session(req: SessionIn, user: CleanupUser = Depends(current_user), db: Session = Depends(get_db)):
    if not req.consent:
        raise HTTPException(422, "Consent is needed before a check can be saved.")
    result = cleanup.analyse([b.model_dump() for b in req.breaches], req.extra_types, req.unnamed)
    data = {"masked_email": req.masked_email, "categories": result["categories"], "reasons": result["reasons"],
            "breaches": [{**b.model_dump(), "categories": cleanup.categorise(b.data)} for b in req.breaches]}
    latest = db.scalar(select(CleanupSession).where(CleanupSession.user_id == user.id)
                       .order_by(CleanupSession.created_at.desc()))
    # Saving the same result twice (a double click or a retry) keeps one record.
    if not latest or latest.data != data:
        db.add(CleanupSession(user_id=user.id, severity=result["severity"], breach_count=result["breach_count"], data=data))
    existing = {a.action_key: a for a in db.scalars(select(CleanupAction).where(CleanupAction.user_id == user.id))}
    for action in result["actions"]:
        row = existing.get(action["key"])
        if not row:
            db.add(CleanupAction(user_id=user.id, action_key=action["key"], category=action["category"],
                                 priority=action["priority"]))
        elif cleanup.RANK[action["priority"]] > cleanup.RANK[row.priority]:
            row.priority, row.category = action["priority"], action["category"]
    db.commit()
    audit("check_saved", user)
    return workspace_view(db, user)


@router.patch("/actions/{action_id}", dependencies=PAID)
def update_action(action_id: str, req: ActionUpdate, user: CleanupUser = Depends(current_user),
                  db: Session = Depends(get_db)):
    row = db.get(CleanupAction, action_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Not found.")
    row.status = req.status
    row.completed_at = utcnow() if req.status == "done" else None
    db.commit()
    return workspace_view(db, user)


def open_key(user_id: str, provider_id: str, request_type: str, target: str) -> str:
    return keyed_hash(f"open:{user_id}:{provider_id}:{request_type}:{target.strip().lower()}")


@router.post("/requests", dependencies=PAID)
def create_requests(req: RequestsIn, user: CleanupUser = Depends(current_user), db: Session = Depends(get_db)):
    """Adds tracker entries. Nothing is sent to any provider."""
    if not req.consent:
        raise HTTPException(422, "Consent is needed before requests are added.")
    registry = removal_registry.providers()
    if req.session_id:
        session = db.get(CleanupSession, req.session_id)
        if not session or session.user_id != user.id:
            raise HTTPException(404, "Not found.")
    results = []
    for item in req.items:
        if item.provider_id not in registry:
            results.append({"provider_id": item.provider_id, "target": item.target, "outcome": "unknown_provider"})
            continue
        key = open_key(user.id, item.provider_id, item.request_type, item.target)
        found = db.scalar(select(RemovalRequest).where(RemovalRequest.open_key == key))
        if found:
            results.append({"provider_id": item.provider_id, "target": item.target, "outcome": "exists", "id": found.id})
            continue
        row = RemovalRequest(user_id=user.id, provider_id=item.provider_id, session_id=req.session_id, open_key=key,
                             target={"name": item.target}, data_category=item.data_category,
                             request_type=item.request_type, status="not_started")
        try:
            db.add(row)
            db.flush()
            db.add(RemovalRequestEvent(request_id=row.id, user_id=user.id, to_status="not_started"))
            db.commit()
        except IntegrityError:  # added by a parallel call in the meantime
            db.rollback()
            results.append({"provider_id": item.provider_id, "target": item.target, "outcome": "exists"})
            continue
        results.append({"provider_id": item.provider_id, "target": item.target, "outcome": "created", "id": row.id})
    audit("requests_added", user)
    return {"results": results, "workspace": workspace_view(db, user)}


def private_text(value: str) -> str:
    """Notes are the user's own, but a password or code pasted by mistake is not kept."""
    return CODE_RE.sub(lambda m: f"{m.group(1)}{m.group(2)}[removed]" if any(c.isdigit() for c in m.group(3)) else m.group(0),
                       clean_text(value).strip())


@router.patch("/requests/{request_id}", dependencies=PAID)
def update_request(request_id: str, req: RequestUpdate, user: CleanupUser = Depends(current_user),
                   db: Session = Depends(get_db)):
    row = db.get(RemovalRequest, request_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Not found.")
    if req.evidence is not None:
        row.evidence = private_text(req.evidence)
    if req.notes is not None:
        row.notes = private_text(req.notes)
    if req.follow_up_on or req.clear_follow_up:
        row.follow_up_on = None if req.clear_follow_up else req.follow_up_on
    if req.status and req.status != row.status:
        if req.status not in cleanup.TRANSITIONS[row.status]:
            raise HTTPException(409, "That status change is not possible from here.")
        if req.status == "confirmed" and not (row.evidence or "").strip():
            raise HTTPException(422, "Add evidence, such as the confirmation email's subject, before marking it confirmed.")
        previous, row.status = row.status, req.status
        if req.status == "submitted" or (req.status in cleanup.SENT and not row.submitted_at):
            row.submitted_at = utcnow()
        row.open_key = None if req.status in cleanup.CLOSED else open_key(
            user.id, row.provider_id, row.request_type, (row.target or {}).get("name", ""))
        db.add(RemovalRequestEvent(request_id=row.id, user_id=user.id, from_status=previous, to_status=req.status))
    row.updated_at = utcnow()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An open request for this already exists.") from None
    return workspace_view(db, user)


@router.get("/export")
def export(user: CleanupUser = Depends(current_user), db: Session = Depends(get_db)):
    audit("exported", user)
    return workspace_view(db, user)
