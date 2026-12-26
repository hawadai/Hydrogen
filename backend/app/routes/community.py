"""Community reports, academy and emergency endpoints."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from ..data.academy import grade, question_view
from ..data.emergency import INCIDENTS, incident_view
from ..database import get_db
from ..middleware.security import client_ip
from ..schemas import CATEGORIES, PROVINCES, Category, Lang, Province, QuizSubmit, ReportCreate
from ..services import reports as service

router = APIRouter(prefix="/api")


@router.post("/reports", status_code=201, tags=["reports"])
def submit_report(data: ReportCreate, request: Request, db: Session = Depends(get_db)):
    if data.website:  # honeypot: answer like success, store nothing
        return {"success": True, "report": None}
    try:
        report = service.create_report(db, data, client_ip(request))
    except service.DuplicateReport:
        raise HTTPException(409, "This report was already received. Thank you.") from None
    return {"success": True, "report": service.public_view(report)}


@router.get("/reports", tags=["reports"])
def get_reports(
    q: str = Query("", max_length=100), category: Category | None = None, province: Province | None = None,
    sort: Literal["newest", "oldest"] = "newest", demo: bool = False,
    limit: int = Query(20, ge=1, le=50), offset: int = Query(0, ge=0, le=10_000), db: Session = Depends(get_db),
):
    items, total = service.list_reports(db, q=q.strip(), category=category, province=province, sort=sort,
                                        demo=demo, limit=limit, offset=offset)
    return {"success": True, "items": items, "total": total}


@router.get("/reports/stats", tags=["reports"])
def get_stats(demo: bool = False, db: Session = Depends(get_db)):
    return {"success": True, **service.stats(db, demo=demo)}


@router.get("/reports/categories", tags=["reports"])
def get_categories():
    return {"success": True, "categories": CATEGORIES, "provinces": PROVINCES}


@router.get("/academy/questions", tags=["academy"])
def get_questions(language: Lang = "en"):
    return {"success": True, "questions": question_view(language)}


@router.post("/academy/submit", tags=["academy"])
def submit_quiz(data: QuizSubmit):
    try:
        return grade([(a.id, a.choice) for a in data.answers], data.language)
    except KeyError:
        raise HTTPException(404, "Unknown question.") from None


@router.get("/emergency/{incident_type}", tags=["emergency"])
def get_emergency(incident_type: str, language: Lang = "en"):
    if incident_type not in INCIDENTS:
        raise HTTPException(404, "Unknown incident type.")
    return incident_view(incident_type, language)
