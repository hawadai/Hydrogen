"""The demonstration case desk: shows how a police cyber unit could receive community reports.

It is not connected to Nepal Police and sends nothing anywhere. Officers see the redacted report, never the screenshot,
and their notes stay between them and the CyberSaathi team.
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ScamReport, utcnow
from ..models.dashboard import AdminUser, DeskCase, ReportDetail
from ..schemas import RowId
from ..schemas.dashboard import DeskPatch
from ..services import admin_auth as auth
from ..services.dashboard_core import audit
from ..utils.privacy import redact
from .dashboard import iso

router = APIRouter(prefix="/api/desk", tags=["desk"])
MODERATION = func.coalesce(ReportDetail.moderation_status, "pending")
STATE = func.coalesce(DeskCase.status, "new")


def cases(*columns):
    """Every real report, from the moment it is sent, until the CyberSaathi team rejects it."""
    return (select(*columns).select_from(ScamReport).outerjoin(ReportDetail, ReportDetail.report_id == ScamReport.id)
            .outerjoin(DeskCase, DeskCase.report_id == ScamReport.id)
            .where(ScamReport.is_demo.is_(False), MODERATION.in_(("pending", "approved")), ScamReport.verification_status != "archived"))


def view(r: ScamReport, d: ReportDetail | None, c: DeskCase | None) -> dict:
    checked = "waiting" if not d or d.moderation_status == "pending" else "verified" if r.verification_status == "verified" else "approved"
    return {"id": r.id, "category": r.scam_category, "description": r.sanitized_description, "province": r.province,
            "identifier": r.masked_identifier, "identifier_type": r.scam_type, "received": iso(r.created_at), "checked": checked,
            "message": d.message if d else None, "platform": d.platform if d else "other", "brand": d.brand if d else None,
            "amount_npr": d.amount_npr if d else None, "incident_date": d.incident_date if d else None,
            "state": c.status if c else "new", "note": c.note if c else "", "updated_by": c.updated_by if c else None,
            "updated_at": iso(c.updated_at) if c else None}


@router.get("/cases")
def list_cases(state: str = Query("", max_length=16), q: str = Query("", max_length=80), offset: int = Query(0, ge=0, le=1_000_000),
               user: AdminUser = Depends(auth.signed_in), db: Session = Depends(get_db)):
    counts = dict(db.execute(cases(STATE, func.count()).group_by(STATE)).all())
    conditions = [STATE == state] if state else []
    if words := q.strip():
        match = ScamReport.sanitized_description.icontains(words, autoescape=True) | ReportDetail.message.icontains(words, autoescape=True)
        number = words.upper().removeprefix("DEMO-").lstrip("#")
        if number.isascii() and number.isdigit() and int(number) < 2**31:
            match = match | (ScamReport.id == int(number))
        conditions.append(match)
    rows = db.execute(cases(ScamReport, ReportDetail, DeskCase).where(*conditions).order_by(ScamReport.id.desc()).offset(offset).limit(25)).all()
    return {"success": True, "user": {"username": user.username, "role": user.role}, "counts": counts,
            "total": db.scalar(cases(func.count()).where(*conditions)) or 0, "items": [view(*row) for row in rows]}


@router.patch("/cases/{report_id}")
def update_case(report_id: RowId, body: DeskPatch, user: AdminUser = Depends(auth.signed_in), db: Session = Depends(get_db)):
    row = db.execute(cases(ScamReport, ReportDetail, DeskCase).where(ScamReport.id == report_id)).first()
    if not row:
        raise HTTPException(404, "This case is no longer open to the desk.")
    report, detail, case = row
    if case is None:
        case = DeskCase(report_id=report_id)
        db.add(case)
    if body.state:
        case.status = body.state
    if body.note is not None:
        case.note = redact(body.note.strip())
    case.updated_by, case.updated_at = user.username, utcnow()
    audit(db, user.username, "desk_case", str(report_id), body.state or "note")
    db.commit()
    return {"success": True, "case": view(report, detail, case)}
