"""Public dashboard API. Everything returned here is aggregated, moderator-published or taken from a public source."""
import asyncio
import json
import secrets
import time
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import ValidationError
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from ..database import SessionLocal, get_db
from ..detectors.phone import InvalidPhone
from ..middleware.security import client_ip
from ..models import ScamReport, utcnow
from ..models.dashboard import (Brand, Correction, ExternalItem, MessagePattern, ReportDetail, ScamCategory, Source,
                                Subscription, Warning_)
from ..schemas import PROVINCES, Province, RowId
from ..schemas.dashboard import CorrectionIn, Platform, ReportIn, Risk, SubscribeIn, UnsubscribeIn
from ..services import challenge, dashboard_news, dashboard_notify as notify, dashboard_privacy as privacy, dashboard_reports, dashboard_stats as stats
from ..services.dashboard_core import bump, revision
from ..utils.privacy import keyed_hash, redact

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])
STREAM_SECONDS, POLL_SECONDS = 55, 4


def iso(moment: datetime | None) -> str | None:
    return moment.replace(tzinfo=timezone.utc).isoformat(timespec="seconds") if moment else None


def filters(
    range: Literal["today", "7d", "30d", "90d", "12m", "all", "custom"] = "30d",
    start: date | None = Query(None, ge=date(2000, 1, 1), le=date(2100, 1, 1)),
    end: date | None = Query(None, ge=date(2000, 1, 1), le=date(2100, 1, 1)),
    category: str | None = Query(None, max_length=32), province: Province | None = None,
    platform: Platform | None = None, brand: str | None = Query(None, max_length=32), risk: Risk | None = None,
    status: Literal["unverified", "under_review", "verified", "archived"] | None = None,
    source: Literal["community", "import"] | None = None, language: Literal["en", "ne", "rn"] | None = None,
    loss_min: int | None = Query(None, ge=0, le=100_000_000), loss_max: int | None = Query(None, ge=0, le=100_000_000),
) -> stats.Filters:
    if range == "custom" and start and (end or stats.today()) < start:
        raise HTTPException(422, "The start date must be before the end date.")
    if range == "custom" and start and ((end or stats.today()) - start).days > 3660:
        raise HTTPException(422, "Choose a shorter date range.")
    return stats.Filters(range, start, end, category, province, platform, brand, risk, status, source, language, loss_min, loss_max)


def warning_view(w: Warning_, lang: str) -> dict:
    ne = lang == "ne"
    return {
        "id": w.id, "title": (w.title_ne if ne else "") or w.title, "description": (w.description_ne if ne else "") or w.description,
        "category": w.category, "risk": w.risk, "status": w.status, "lifecycle": w.lifecycle, "pinned": w.pinned,
        "platform": w.platform, "brand": w.brand, "province": w.province, "example": w.example,
        "signs": [s for s in w.signs.splitlines() if s.strip()], "actions": [s for s in w.actions.splitlines() if s.strip()],
        "source_name": w.source_name, "source_url": w.source_url, "published_at": iso(w.published_at),
    }


def article_view(a: ExternalItem, names: dict) -> dict:
    return {"id": a.id, "title": a.title, "excerpt": a.excerpt, "url": a.url, "kind": a.kind, "category": a.category,
            "brand": a.brand, "source": names.get(a.source_id, a.source_id), "published_at": iso(a.published_at),
            "imported_at": iso(a.imported_at)}


@router.get("/meta")
def meta(language: Literal["en", "ne"] = "en", db: Session = Depends(get_db)):
    ne = language == "ne"
    categories = []
    for c in db.scalars(select(ScamCategory).where(ScamCategory.active).order_by(ScamCategory.position, ScamCategory.slug)):
        content = json.loads(c.content).get(language) or {}
        categories.append({"slug": c.slug, "name": c.name_ne if ne else c.name_en, "icon": c.icon,
                           "how": content.get("how", ""), "signs": content.get("signs", []), "tips": content.get("tips", []),
                           "example": content.get("example", "")})
    brands = [{"slug": b.slug, "name": b.name, "official_url": b.official_url,
               "methods": json.loads(b.methods).get(language, []), "precautions": json.loads(b.precautions).get(language, [])}
              for b in db.scalars(select(Brand).where(Brand.active).order_by(Brand.name))]
    return {"success": True, "categories": categories, "brands": brands, "email_alerts": notify.email_ready(),
            "push_key": notify.vapid_keys(db)["public"]}


@router.get("/data")
def data(f: stats.Filters = Depends(filters), bucket: Literal["day", "week", "month", "year"] | None = None,
         db: Session = Depends(get_db)):
    result = stats.dashboard(db, f, bucket)
    synced = db.scalar(select(func.max(Source.last_success_at)))
    failing = db.scalar(select(func.count(Source.id)).where(Source.enabled, Source.status == "connection_failed"))
    newest = db.scalar(select(func.max(ScamReport.created_at)).where(ScamReport.is_demo.is_(False)))
    return {"success": True, **result, "revision": revision(db), "generated_at": iso(utcnow()),
            "last_sync": iso(synced), "last_report": iso(newest), "failing_sources": failing or 0}


@router.get("/warnings")
def warnings(language: Literal["en", "ne"] = "en", q: str = Query("", max_length=80), category: str | None = None,
             province: Province | None = None, risk: Risk | None = None, brand: str | None = None,
             lifecycle: Literal["active", "resolved", "archived"] = "active", limit: int = Query(20, ge=1, le=50),
             db: Session = Depends(get_db)):
    query = select(Warning_).where(Warning_.lifecycle == lifecycle)
    for column, value in ((Warning_.category, category), (Warning_.province, province), (Warning_.risk, risk), (Warning_.brand, brand)):
        if value:
            query = query.where(column == value)
    if q.strip():
        query = query.where(or_(*(col.icontains(q.strip(), autoescape=True) for col in (Warning_.title, Warning_.description, Warning_.title_ne))))
    rows = db.scalars(query.order_by(Warning_.pinned.desc(), Warning_.published_at.desc()).limit(limit))
    return {"success": True, "items": [warning_view(w, language) for w in rows]}


@router.get("/warnings/{warning_id}")
def warning(warning_id: RowId, language: Literal["en", "ne"] = "en", db: Session = Depends(get_db)):
    row = db.get(Warning_, warning_id)
    if not row:
        raise HTTPException(404, "Warning not found.")
    return {"success": True, "item": warning_view(row, language)}


@router.get("/latest")
def latest(q: str = Query("", max_length=80), language: Literal["", "en", "ne"] = "", source: str = Query("", max_length=120),
           kind: str = Query("", max_length=32), days: int = Query(365, ge=7, le=365), db: Session = Depends(get_db)):
    """Real scam stories in the news, grouped by kind, with coverage trends and official advisories."""
    return {"success": True, **dashboard_news.latest(db, q, language, source, kind, days)}


@router.get("/articles")
def articles(kind: Literal["official", "news", "intelligence"] | None = None, q: str = Query("", max_length=80),
             category: str | None = None, brand: str | None = None, source: str | None = Query(None, max_length=40),
             offset: int = Query(0, ge=0, le=5000), limit: int = Query(10, ge=1, le=30), db: Session = Depends(get_db)):
    query = select(ExternalItem).where(ExternalItem.hidden.is_(False))
    for column, value in ((ExternalItem.kind, kind), (ExternalItem.category, category), (ExternalItem.brand, brand),
                          (ExternalItem.source_id, source)):
        if value:
            query = query.where(column == value)
    if q.strip():
        query = query.where(ExternalItem.title.icontains(q.strip(), autoescape=True) | ExternalItem.excerpt.icontains(q.strip(), autoescape=True))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(query.order_by(func.coalesce(ExternalItem.published_at, ExternalItem.imported_at).desc()).offset(offset).limit(limit))
    names = {s.id: s.name for s in db.scalars(select(Source))}
    return {"success": True, "items": [article_view(a, names) for a in rows], "total": total}


@router.get("/feed")
def feed(language: Literal["en", "ne"] = "en", category: str | None = None,
         status: Literal["unverified", "under_review", "verified"] | None = None,
         offset: int = Query(0, ge=0, le=5000), limit: int = Query(10, ge=1, le=30), db: Session = Depends(get_db)):
    """Only reports whose summary a moderator wrote or approved, and published warnings."""
    query = (select(ScamReport, ReportDetail).join(ReportDetail, ReportDetail.report_id == ScamReport.id)
             .where(ScamReport.is_demo.is_(False), ReportDetail.moderation_status == "approved", ReportDetail.public_summary.is_not(None),
                    ReportDetail.public_summary != "", ScamReport.verification_status != "rejected"))
    if category:
        query = query.where(ScamReport.scam_category == category)
    if status:
        query = query.where(ScamReport.verification_status == status)
    located = stats.located_provinces(db)
    items = [{"id": f"r{r.id}", "type": "report", "category": r.scam_category, "province": r.province if r.province in located else None,
              "platform": d.platform, "at": iso(r.created_at), "status": r.verification_status, "risk": d.risk_level,
              "summary": d.public_summary}
             for r, d in db.execute(query.order_by(ScamReport.created_at.desc()).limit(offset + limit + 1))]
    if status in (None, "verified"):
        warned = select(Warning_).where(Warning_.lifecycle == "active")
        if category:
            warned = warned.where(Warning_.category == category)
        items += [{"id": f"w{w.id}", "type": "warning", "category": w.category, "province": w.province, "platform": w.platform,
                   "at": iso(w.published_at), "status": w.status, "risk": w.risk, "summary": warning_view(w, language)["title"]}
                  for w in db.scalars(warned.order_by(Warning_.published_at.desc()).limit(offset + limit + 1))]
    items.sort(key=lambda i: i["at"], reverse=True)
    return {"success": True, "items": items[offset: offset + limit], "more": len(items) > offset + limit}


@router.get("/messages")
def messages(language: Literal["en", "ne"] = "en", q: str = Query("", max_length=80), lang: Literal["en", "ne", "rn"] | None = None,
             category: str | None = None, offset: int = Query(0, ge=0, le=5000), limit: int = Query(9, ge=1, le=30),
             db: Session = Depends(get_db)):
    query = select(MessagePattern).where(MessagePattern.status == "approved")
    if lang:
        query = query.where(MessagePattern.language == lang)
    if category:
        query = query.where(MessagePattern.category == category)
    if q.strip():
        query = query.where(MessagePattern.text.icontains(q.strip(), autoescape=True))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    out = []
    for p in db.scalars(query.order_by(MessagePattern.report_count.desc(), MessagePattern.last_at.desc()).offset(offset).limit(limit)):
        spans, reasons = privacy.analyse_message(p.text, language)
        out.append({"id": p.id, "text": p.text, "category": p.category, "platform": p.platform, "language": p.language,
                    "count": p.report_count, "first_at": iso(p.first_at), "last_at": iso(p.last_at), "status": p.verification,
                    "highlights": spans, "reasons": reasons})
    return {"success": True, "items": out, "total": total}


@router.get("/sources")
def sources(db: Session = Depends(get_db)):
    rows = db.scalars(select(Source).order_by(Source.kind, Source.name))
    return {"success": True, "items": [
        {"id": s.id, "name": s.name, "website": s.website, "kind": s.kind, "method": s.method, "status": s.status,
         "enabled": s.enabled, "last_success_at": iso(s.last_success_at), "next_due_at": iso(s.next_due_at) if s.enabled else None,
         "imported": s.records_imported, "failed": s.failed_imports, "note": s.note,
         "stale": bool(s.enabled and s.last_success_at and utcnow() - s.last_success_at > timedelta(minutes=s.interval_minutes * 3 + 60))}
        for s in rows]}


@router.get("/challenge")
def get_challenge():
    return {"success": True, **challenge.issue()}


@router.post("/report", status_code=201)
async def report(request: Request, data: str = Form(..., max_length=20_000), screenshot: UploadFile | None = File(None),
                 db: Session = Depends(get_db)):
    try:
        body = ReportIn.model_validate_json(data)
    except ValidationError as exc:
        first = exc.errors()[0]
        field = ".".join(str(p) for p in first["loc"]) or "request"
        raise HTTPException(422, f"{field}: {first['msg']}") from None
    if body.website:  # a bot filled the hidden field: answer like success, store nothing
        return {"success": True, "reference": dashboard_reports.new_reference()}
    ip = client_ip(request)
    raw = await screenshot.read(dashboard_reports.MAX_EVIDENCE + 1) if screenshot else None

    def save():
        if not challenge.verify(body.challenge, body.nonce, body.turnstile, ip):
            raise HTTPException(400, "The spam check expired. Please send the form again.")
        category = db.get(ScamCategory, body.category)
        if not category or not category.active:
            raise HTTPException(422, "Unknown scam category.")
        if body.brand and not db.get(Brand, body.brand):
            raise HTTPException(422, "Unknown organisation.")
        return dashboard_reports.create(
            db, category=body.category, description=body.description, message=body.message, extra=body.extra,
            platform=body.platform, brand=body.brand, province=body.province, incident_date=body.incident_date,
            amount_npr=body.amount_npr or None, client_ip=ip, evidence=raw or None,
            identifier=body.identifier, identifier_type=body.identifier_type)

    try:
        reference = await run_in_threadpool(save)
    except dashboard_reports.Duplicate:
        raise HTTPException(409, "This report was already received. Thank you.") from None
    except dashboard_reports.BadImage as exc:
        raise HTTPException(422, str(exc)) from None
    except InvalidPhone:
        raise HTTPException(422, "identifier: that is not a valid phone number.") from None
    return {"success": True, "reference": reference}


@router.get("/report/{reference}")
def report_status(reference: str, db: Session = Depends(get_db)):
    detail = db.scalar(select(ReportDetail).where(ReportDetail.reference_hash == dashboard_reports.reference_hash(reference[:20])))
    if not detail:
        raise HTTPException(404, "No report has that reference number.")
    row = db.get(ScamReport, detail.report_id)
    return {"success": True, "status": row.verification_status, "moderation": detail.moderation_status, "received_at": iso(row.created_at)}


@router.post("/corrections", status_code=201)
def correction(body: CorrectionIn, db: Session = Depends(get_db)):
    target = body.target.strip()
    if target.upper().startswith("NS-"):  # keep only the hash of a private reference
        target = "ref:" + dashboard_reports.reference_hash(target)[:40]
    db.add(Correction(target=target[:60], message=redact(body.message)))
    db.commit()
    return {"success": True}


@router.post("/subscribe", status_code=201)
def subscribe(body: SubscribeIn, db: Session = Depends(get_db)):
    if bool(body.push) == bool(body.email):
        raise HTTPException(422, "Choose browser notifications or email.")
    if body.push:
        if not notify.allowed_endpoint(body.push.endpoint):
            raise HTTPException(422, "That push service is not supported.")
        kind, key, value, confirmed, token = "push", body.push.endpoint, body.push.model_dump_json(), True, None
    else:
        if not notify.email_ready():
            raise HTTPException(503, "Email alerts are not set up on this server.")
        kind, key, value, confirmed, token = "email", body.email.lower(), body.email, False, secrets.token_urlsafe(24)
    key_hash = keyed_hash(f"sub:{key}")
    row = db.scalar(select(Subscription).where(Subscription.key_hash == key_hash))
    if row is None:
        row = Subscription(kind=kind, key_hash=key_hash, data=value, topics="", confirmed=confirmed)
        db.add(row)
    row.topics, row.province = ",".join(sorted(set(body.topics))), body.province
    if kind == "push":
        row.data = value
    elif not row.confirmed:
        row.token_hash = keyed_hash(f"confirm:{token}")
        notify.send_email(body.email, "Confirm scam alerts", f"Open this page to start receiving alerts:\n\n"
                          f"{notify.os.getenv('SITE_URL', '')}/scam-dashboard?confirm={token}\n\nIgnore this email if you did not ask.")
    db.commit()
    return {"success": True, "confirmation_needed": not row.confirmed}


@router.post("/confirm/{token}")
def confirm(token: str, db: Session = Depends(get_db)):
    row = db.scalar(select(Subscription).where(Subscription.token_hash == keyed_hash(f"confirm:{token[:60]}")))
    if not row:
        raise HTTPException(404, "That confirmation link is no longer valid.")
    row.confirmed, row.token_hash = True, None
    db.commit()
    return {"success": True}


@router.post("/unsubscribe")
def unsubscribe(body: UnsubscribeIn, db: Session = Depends(get_db)):
    key = body.endpoint or (body.email or "").lower()
    row = db.scalar(select(Subscription).where(Subscription.key_hash == keyed_hash(f"sub:{key}")))
    if row:
        db.delete(row)
        db.commit()
    return {"success": True}


def _current_revision() -> int:
    with SessionLocal() as db:
        return revision(db)


@router.get("/stream")
async def stream(request: Request, once: bool = False):
    """Server-sent events. The connection is closed after under a minute and the browser reconnects."""
    async def events():
        started, last = time.monotonic(), None
        yield "retry: 1500\n\n"
        while True:
            current = await run_in_threadpool(_current_revision)
            if current != last:
                last = current
                yield f"event: revision\ndata: {current}\n\n"
            else:
                yield "event: ping\ndata: 1\n\n"
            if once or time.monotonic() - started > STREAM_SECONDS or await request.is_disconnected():
                return
            await asyncio.sleep(POLL_SECONDS)

    return StreamingResponse(events(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"})
