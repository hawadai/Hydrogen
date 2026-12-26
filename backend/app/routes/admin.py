"""Administrator and moderator API. Every route except setup and login needs a staff session."""
import csv
import hmac
import io
import json
import os
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ScamReport, utcnow
from ..models.dashboard import (AdminSession, AdminUser, Brand, Correction, DeskCase, Evidence, ExternalItem, ImportLog, MessagePattern,
                                ModerationLog, ReportDetail, ScamCategory, Source, SourceState, Warning_)
from ..models.assistant import AssistantFeedback
from ..models.plans import PlanKey
from ..schemas import PROVINCES, RowId
from ..schemas.dashboard import (ArticleIn, BrandIn, CategoryIn, Credentials, ImportIn, PasswordIn, PatternPatch, ReportPatch, SetupIn,
                                 SourceIn, SourcePatch, UserIn, UserPatch, WarningIn)
from ..services import admin_auth as auth, dashboard_news, dashboard_notify as notify, dashboard_reports, dashboard_sources, dashboard_stats as stats
from ..services.dashboard_core import audit, bump
from ..utils.crypto import _fernet
from ..utils.privacy import keyed_hash, redact
from .dashboard import iso, warning_view

router = APIRouter(prefix="/api/admin", tags=["admin"])
staff, boss, anyone = Depends(auth.moderator), Depends(auth.admin), Depends(auth.signed_in)


def need(db: Session, model, key):
    row = db.get(model, key)
    if row is None:
        raise HTTPException(404, "Not found.")
    return row


def done(db: Session, user: AdminUser, action: str, target="", detail="", changed: bool = True):
    audit(db, user.username, action, str(target), detail)
    if changed:
        bump(db)
    db.commit()
    return {"success": True}


@router.get("/state")
def state(db: Session = Depends(get_db)):
    """Whether the first administrator still has to be created."""
    empty = not db.scalar(select(func.count(AdminUser.id)))
    return {"success": True, "needs_setup": empty, "setup_enabled": bool(os.getenv("ADMIN_SETUP_KEY"))}


@router.post("/setup", status_code=201)
def setup(body: SetupIn, db: Session = Depends(get_db)):
    key = os.getenv("ADMIN_SETUP_KEY", "").strip()
    if not key or db.scalar(select(func.count(AdminUser.id))) or not hmac.compare_digest(body.setup_key.encode(), key.encode()):
        raise HTTPException(403, "Setup is not available, or the setup key is wrong.")
    auth.create_user(db, body.username, body.password, "admin")
    audit(db, body.username, "setup")
    db.commit()
    return {"success": True}


@router.post("/login")
def login(body: Credentials, db: Session = Depends(get_db)):
    token = auth.login(db, body.username, body.password)
    if not token:
        raise HTTPException(401, "Wrong name or password, or the account is locked for a few minutes.")
    user = db.scalar(select(AdminUser).where(AdminUser.username == body.username.lower()))
    return {"success": True, "token": token, "username": user.username, "role": user.role}


@router.post("/logout")
def logout(request: Request, user: AdminUser = anyone, db: Session = Depends(get_db)):
    db.execute(delete(AdminSession).where(AdminSession.token_hash == keyed_hash(f"admin:{auth.bearer(request)}")))
    db.commit()
    return {"success": True}


@router.post("/password")
def change_password(body: PasswordIn, request: Request, user: AdminUser = anyone, db: Session = Depends(get_db)):
    """Changes the signed-in person's own password and signs out their other devices."""
    if not auth.login_allowed(db, user, body.current):
        raise HTTPException(403, "The current password is wrong, or the account is locked for a few minutes.")
    user.password_hash = auth.hash_password(body.new)
    db.execute(delete(AdminSession).where(AdminSession.user_id == user.id,
                                          AdminSession.token_hash != keyed_hash(f"admin:{auth.bearer(request)}")))
    return done(db, user, "change_password", user.username, changed=False)


MODERATION = func.coalesce(ReportDetail.moderation_status, "pending")


def report_rows(*columns):
    return (select(*columns).select_from(ScamReport).outerjoin(ReportDetail, ReportDetail.report_id == ScamReport.id)
            .where(ScamReport.is_demo.is_(False)))


@router.get("/overview")
def overview(user: AdminUser = staff, db: Session = Depends(get_db)):
    count = lambda query: db.scalar(query) or 0
    reports = dict(db.execute(report_rows(MODERATION, func.count()).group_by(MODERATION)).all())
    now = utcnow()
    result = {"success": True, "user": {"username": user.username, "role": user.role},
              "reports": reports, "pending": reports.get("pending", 0), "total": sum(reports.values()),
              "verified": count(report_rows(func.count()).where(MODERATION == "approved", ScamReport.verification_status == "verified")),
              "week": count(report_rows(func.count()).where(ScamReport.created_at >= now - timedelta(days=7))),
              "patterns": count(select(func.count(MessagePattern.id)).where(MessagePattern.status == "pending")),
              "corrections": count(select(func.count(Correction.id)).where(Correction.status == "open")),
              "warnings": count(select(func.count(Warning_.id)).where(Warning_.lifecycle == "active")),
              "failing": [s.name for s in db.scalars(select(Source).where(Source.enabled, Source.status == "connection_failed"))]}
    if user.role == "admin":
        result["plans"] = dict(db.execute(select(PlanKey.plan, func.count()).where(PlanKey.plan != "free", PlanKey.expires_at > now)
                                          .group_by(PlanKey.plan)).all())
    marks = db.execute(select(func.sum(AssistantFeedback.helpful), func.sum(AssistantFeedback.unhelpful))
                       .where(AssistantFeedback.day >= stats.today() - timedelta(days=30))).one()
    result["assistant"] = {"helpful": marks[0] or 0, "unhelpful": marks[1] or 0}
    return result


@router.get("/reports")
def reports(moderation: str = "pending", q: str = Query("", max_length=80), offset: int = Query(0, ge=0, le=1_000_000),
            user: AdminUser = staff, db: Session = Depends(get_db)):
    conditions = [] if moderation == "all" else [MODERATION == moderation]
    if words := q.strip():
        match = (ScamReport.sanitized_description.icontains(words, autoescape=True) | ReportDetail.message.icontains(words, autoescape=True)
                 | ScamReport.masked_identifier.icontains(words, autoescape=True))
        number = words.lstrip("#")
        if number.isascii() and number.isdigit() and int(number) < 2**31:
            match = match | (ScamReport.id == int(number))
        conditions.append(match)
    total = db.scalar(report_rows(func.count()).where(*conditions)) or 0
    rows = db.execute(report_rows(ScamReport, ReportDetail).where(*conditions).order_by(ScamReport.id.desc()).offset(offset).limit(20)).all()
    desk = dict(db.execute(select(DeskCase.report_id, DeskCase.status).where(DeskCase.report_id.in_([r.id for r, _ in rows]))).all())
    with_evidence = set(db.scalars(select(Evidence.report_id).where(Evidence.report_id.in_([r.id for r, _ in rows]))))
    return {"success": True, "total": total, "items": [
        {"id": r.id, "category": r.scam_category, "description": r.sanitized_description, "province": r.province,
         "identifier": r.masked_identifier, "identifier_type": r.scam_type,
         "status": r.verification_status, "created_at": iso(r.created_at), "moderation": d.moderation_status if d else "pending",
         "message": d.message if d else None, "extra": d.extra if d else None, "platform": d.platform if d else "other",
         "brand": d.brand if d else None, "amount_npr": d.amount_npr if d else None, "risk": d.risk_level if d else None,
         "incident_date": d.incident_date if d else None, "public_summary": d.public_summary if d else None,
         "duplicate_of": d.duplicate_of if d else None, "source_type": d.source_type if d else "community",
         "evidence": r.id in with_evidence, "desk": desk.get(r.id, "new")}
        for r, d in rows]}


@router.patch("/reports/{report_id}")
def moderate(report_id: RowId, body: ReportPatch, user: AdminUser = staff, db: Session = Depends(get_db)):
    row = need(db, ScamReport, report_id)
    detail = db.get(ReportDetail, report_id)
    if detail is None:
        detail = ReportDetail(report_id=report_id)
        db.add(detail)
        db.flush()
    changes = body.model_dump(exclude_unset=True)
    if body.category:
        need(db, ScamCategory, body.category)
        row.scam_category = body.category
    if body.duplicate_of is not None:  # merge into another report
        if body.duplicate_of == report_id:
            raise HTTPException(422, "A report cannot be merged into itself.")
        need(db, ScamReport, body.duplicate_of)
        detail.duplicate_of, detail.moderation_status = body.duplicate_of, "duplicate"
    if body.moderation:
        detail.moderation_status = body.moderation
        if body.moderation != "duplicate":
            detail.duplicate_of = None
        if body.moderation in ("rejected", "fraudulent"):
            row.verification_status = "rejected"
        elif row.verification_status == "rejected":
            row.verification_status = "unverified"
    if body.status:
        row.verification_status = body.status
    for name, attribute in (("risk", "risk_level"), ("brand", "brand")):
        if name in changes:
            setattr(detail, attribute, changes[name])
    if "public_summary" in changes:
        detail.public_summary = redact(body.public_summary) if body.public_summary else None
    detail.published_at = (detail.published_at or utcnow()) if detail.moderation_status == "approved" else None
    detail.updated_at = utcnow()
    return done(db, user, "moderate_report", report_id, ", ".join(f"{k}={v}" for k, v in changes.items() if k != "public_summary"))


@router.delete("/reports/{report_id}")
def remove_report(report_id: RowId, user: AdminUser = boss, db: Session = Depends(get_db)):
    """Permanent removal, for correction and deletion requests."""
    need(db, ScamReport, report_id)
    db.execute(delete(Evidence).where(Evidence.report_id == report_id))
    db.execute(delete(DeskCase).where(DeskCase.report_id == report_id))
    db.execute(delete(ReportDetail).where(ReportDetail.report_id == report_id))
    db.execute(delete(ScamReport).where(ScamReport.id == report_id))
    return done(db, user, "delete_report", report_id)


@router.get("/reports/{report_id}/evidence")
def evidence(report_id: RowId, user: AdminUser = staff, db: Session = Depends(get_db)):
    row = db.scalar(select(Evidence).where(Evidence.report_id == report_id))
    if not row:
        raise HTTPException(404, "No screenshot.")
    audit(db, user.username, "view_evidence", str(report_id))
    db.commit()
    return Response(_fernet().decrypt(row.data), media_type="image/jpeg", headers={"Content-Disposition": "inline"})


@router.get("/patterns")
def patterns(status: str = "pending", user: AdminUser = staff, db: Session = Depends(get_db)):
    rows = db.scalars(select(MessagePattern).where(MessagePattern.status == status).order_by(MessagePattern.last_at.desc()).limit(50))
    return {"success": True, "items": [{"id": p.id, "text": p.text, "category": p.category, "count": p.report_count,
                                        "status": p.status, "verification": p.verification, "language": p.language} for p in rows]}


@router.patch("/patterns/{pattern_id}")
def edit_pattern(pattern_id: RowId, body: PatternPatch, user: AdminUser = staff, db: Session = Depends(get_db)):
    row = need(db, MessagePattern, pattern_id)
    if body.text:
        row.text = redact(body.text)
    if body.status:
        row.status = body.status
    if body.verification:
        row.verification = body.verification
    return done(db, user, "edit_message", pattern_id, f"{body.status or ''} {body.verification or ''}")


@router.get("/warnings")
def list_warnings(user: AdminUser = staff, db: Session = Depends(get_db)):
    rows = db.scalars(select(Warning_).order_by(Warning_.published_at.desc()).limit(100))
    return {"success": True, "items": [{**warning_view(w, "en"), "title_ne": w.title_ne, "description_ne": w.description_ne,
                                        "signs": w.signs, "actions": w.actions} for w in rows]}


def check_refs(db: Session, category: str | None, brand: str | None):
    if category:
        need(db, ScamCategory, category)
    if brand:
        need(db, Brand, brand)


@router.post("/warnings", status_code=201)
def publish_warning(body: WarningIn, user: AdminUser = staff, db: Session = Depends(get_db)):
    check_refs(db, body.category, body.brand)
    if body.status == "official_advisory" and not body.source_url:
        raise HTTPException(422, "An official advisory needs a link to its original source.")
    row = Warning_(**body.model_dump())
    db.add(row)
    db.flush()
    result = done(db, user, "publish_warning", row.id, row.title)
    return {**result, "id": row.id, "notified": notify.announce(db, row) if row.lifecycle == "active" else 0}


@router.put("/warnings/{warning_id}")
def edit_warning(warning_id: RowId, body: WarningIn, user: AdminUser = staff, db: Session = Depends(get_db)):
    row = need(db, Warning_, warning_id)
    check_refs(db, body.category, body.brand)
    for key, value in body.model_dump().items():
        setattr(row, key, value)
    row.updated_at = utcnow()
    return done(db, user, "edit_warning", warning_id, f"{body.lifecycle} pinned={body.pinned}")


@router.get("/sources")
def sources(user: AdminUser = staff, db: Session = Depends(get_db)):
    rows = db.scalars(select(Source).order_by(Source.kind, Source.name))
    logs = db.scalars(select(ImportLog).order_by(ImportLog.id.desc()).limit(40))
    states = {x.source_id: x for x in db.scalars(select(SourceState))}
    last = lambda s: states.get(s.id)
    return {"success": True, "items": [
        {"id": s.id, "name": s.name, "website": s.website, "kind": s.kind, "method": s.method, "url": s.url, "status": s.status,
         "format": {"rss": "RSS", "wpjson": "JSON API", "blocklist": "Text list"}.get(s.method, "Added by hand"),
         "fallback_for": dashboard_sources.FALLBACKS.get(s.id),
         "read": last(s).fetched if last(s) else None, "filtered": last(s).filtered if last(s) else None,
         "duplicates": last(s).duplicates if last(s) else None,
         "enabled": s.enabled, "interval_minutes": s.interval_minutes, "last_success_at": iso(s.last_success_at),
         "next_due_at": iso(s.next_due_at) if s.enabled else None, "imported": s.records_imported, "failed": s.failed_imports,
         "error": s.error, "note": s.note} for s in rows],
        "logs": [{"source": x.source_id, "at": iso(x.at), "ok": x.ok, "imported": x.imported, "skipped": x.skipped, "error": x.error} for x in logs]}


@router.post("/sources", status_code=201)
def add_source(body: SourceIn, user: AdminUser = boss, db: Session = Depends(get_db)):
    if db.get(Source, body.id):
        raise HTTPException(409, "That id is already used.")
    db.add(Source(**body.model_dump(), method="rss" if body.url else "manual", enabled=bool(body.url),
                  status="waiting" if body.url else "no_public_api"))
    return done(db, user, "add_source", body.id)


@router.patch("/sources/{source_id}")
def edit_source(source_id: str, body: SourcePatch, user: AdminUser = boss, db: Session = Depends(get_db)):
    row = need(db, Source, source_id)
    if body.url:
        try:
            dashboard_sources.check_url(body.url)
        except dashboard_sources.Blocked as exc:
            raise HTTPException(422, str(exc)) from None
        if row.method not in dashboard_sources.AUTOMATIC:
            row.method = "rss"
        row.url, row.status, row.next_due_at = body.url, "waiting", None
    if body.enabled is not None:
        if body.enabled and not row.url:
            raise HTTPException(422, "Give this source a feed address first.")
        row.enabled = body.enabled
    if body.interval_minutes:
        row.interval_minutes = body.interval_minutes
    return done(db, user, "edit_source", source_id, json.dumps(body.model_dump(exclude_unset=True))[:300])


@router.post("/sources/{source_id}/test")
def test_source(source_id: str, user: AdminUser = staff, db: Session = Depends(get_db)):
    """Reads the source and checks the reply without storing anything."""
    row = need(db, Source, source_id)
    if not row.url or row.method not in dashboard_sources.AUTOMATIC:
        raise HTTPException(422, "This source has no automatic feed.")
    try:
        items, read, filtered = dashboard_sources.collect(row)
    except Exception as exc:  # the reason is shown to the moderator
        reason = str(exc) if isinstance(exc, dashboard_sources.Blocked) else type(exc).__name__
        code = getattr(getattr(exc, "response", None), "status_code", None)
        return {"success": True, "ok": False, "error": f"The site answered {code}." if code else reason[:300]}
    return {"success": True, "ok": True, "read": read, "relevant": len(items), "filtered": filtered}


@router.post("/sources/{source_id}/refresh")
def refresh(source_id: str, user: AdminUser = staff, db: Session = Depends(get_db)):
    row = need(db, Source, source_id)
    if not row.url or row.method not in dashboard_sources.AUTOMATIC:
        raise HTTPException(422, "This source has no automatic feed. Add its advisories by link.")
    ok = dashboard_sources.sync(db, row)
    dashboard_news.annotate(db)
    audit(db, user.username, "refresh_source", source_id, "ok" if ok else "failed")
    db.commit()
    row = db.get(Source, source_id)
    return {"success": True, "ok": ok, "status": row.status, "error": row.error}


def add_articles(db: Session, source: Source, items: list[dict]) -> tuple[int, int]:
    categories, brands = dashboard_sources.keyword_map(db)
    imported, skipped = dashboard_sources.store_items(db, source, items, categories, brands)
    source.records_imported += imported
    db.add(ImportLog(source_id=source.id, ok=True, imported=imported, skipped=skipped))
    return imported, skipped


@router.post("/articles", status_code=201)
def add_article(body: ArticleIn, user: AdminUser = staff, db: Session = Depends(get_db)):
    """Adds an advisory by its link. The page is not fetched; the moderator types the headline."""
    source = need(db, Source, body.source_id)
    from datetime import datetime
    published = datetime.combine(body.published, datetime.min.time()) if body.published else None
    imported, _ = add_articles(db, source, [{"url": body.url, "title": body.title, "excerpt": body.excerpt,
                                             "category": body.category, "published_at": published}])
    if not imported:
        raise HTTPException(409, "That link or headline is already listed.")
    return done(db, user, "add_advisory", source.id, body.title)


@router.post("/import")
def import_data(body: ImportIn, user: AdminUser = staff, db: Session = Depends(get_db)):
    try:
        rows = json.loads(body.content) if body.format == "json" else list(csv.DictReader(io.StringIO(body.content)))
        if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
            raise ValueError
    except (ValueError, csv.Error):
        raise HTTPException(422, "The file must be a CSV with a header row, or a JSON list of objects.") from None
    if len(rows) > 500:
        raise HTTPException(422, "Import at most 500 rows at a time.")
    imported = skipped = 0
    errors: list[str] = []
    text = lambda row, key: str(row.get(key) or "").strip()
    if body.kind == "advisories":
        source = need(db, Source, body.source_id or "")
        items = []
        for number, row in enumerate(rows, 1):
            if not text(row, "url").startswith("https://") or len(text(row, "title")) < 5:
                errors.append(f"row {number}: needs an https url and a title")
                continue
            items.append({"url": text(row, "url")[:500], "title": text(row, "title")[:300], "excerpt": text(row, "excerpt")[:400],
                          "published_at": dashboard_sources._date(text(row, "date") or None)})
        imported, skipped = add_articles(db, source, items)
    else:
        categories = set(db.scalars(select(ScamCategory.slug)))
        brands = set(db.scalars(select(Brand.slug)))
        for number, row in enumerate(rows, 1):
            try:
                category = text(row, "category")
                if category not in categories or len(text(row, "description")) < 20:
                    raise ValueError("needs a known category and a description of 20 characters or more")
                amount = int(float(text(row, "amount_npr"))) if text(row, "amount_npr") else None
                if amount is not None and not 0 <= amount <= 100_000_000:
                    raise ValueError("amount out of range")
                from datetime import date
                day = date.fromisoformat(text(row, "incident_date")) if text(row, "incident_date") else None
                dashboard_reports.create(
                    db, category=category, description=text(row, "description")[:1500], message=text(row, "message")[:2000], extra="",
                    platform=text(row, "platform")[:24] or "other", brand=text(row, "brand") if text(row, "brand") in brands else None,
                    province=text(row, "province") if text(row, "province") in PROVINCES else None, incident_date=day,
                    amount_npr=amount, client_ip=f"import:{user.id}", source_type="import", source_ref=body.source_id)
                imported += 1
            except dashboard_reports.Duplicate:
                skipped += 1
            except (ValueError, OverflowError) as exc:
                errors.append(f"row {number}: {exc}")
    done(db, user, "import", body.kind, f"imported={imported} skipped={skipped} errors={len(errors)}")
    return {"success": True, "imported": imported, "skipped": skipped, "errors": errors[:20]}


@router.get("/categories")
def categories(user: AdminUser = staff, db: Session = Depends(get_db)):
    return {"success": True,
            "categories": [{"slug": c.slug, "name_en": c.name_en, "name_ne": c.name_ne, "icon": c.icon, "active": c.active}
                           for c in db.scalars(select(ScamCategory).order_by(ScamCategory.position, ScamCategory.slug))],
            "brands": [{"slug": b.slug, "name": b.name, "official_url": b.official_url, "active": b.active}
                       for b in db.scalars(select(Brand).order_by(Brand.name))]}


@router.put("/categories")
def save_category(body: CategoryIn, user: AdminUser = boss, db: Session = Depends(get_db)):
    row = db.get(ScamCategory, body.slug) or ScamCategory(slug=body.slug, content="{}")
    for key, value in body.model_dump().items():
        setattr(row, key, value)
    db.add(row)
    return done(db, user, "save_category", body.slug)


@router.put("/brands")
def save_brand(body: BrandIn, user: AdminUser = boss, db: Session = Depends(get_db)):
    row = db.get(Brand, body.slug) or Brand(slug=body.slug, methods="{}", precautions="{}")
    for key, value in body.model_dump().items():
        setattr(row, key, value)
    db.add(row)
    return done(db, user, "save_brand", body.slug)


@router.get("/corrections")
def corrections(user: AdminUser = staff, db: Session = Depends(get_db)):
    refs = {"ref:" + h[:40]: i for h, i in db.execute(select(ReportDetail.reference_hash, ReportDetail.report_id)) if h}
    rows = db.scalars(select(Correction).where(Correction.status == "open").order_by(Correction.id.desc()).limit(50))
    return {"success": True, "items": [{"id": c.id, "target": f"report #{refs[c.target]}" if c.target in refs else c.target,
                                        "message": c.message, "at": iso(c.created_at)} for c in rows]}


@router.post("/corrections/{correction_id}/close")
def close_correction(correction_id: RowId, user: AdminUser = staff, db: Session = Depends(get_db)):
    need(db, Correction, correction_id).status = "closed"
    return done(db, user, "close_correction", correction_id, changed=False)


@router.get("/logs")
def logs(user: AdminUser = staff, db: Session = Depends(get_db)):
    rows = db.scalars(select(ModerationLog).order_by(ModerationLog.id.desc()).limit(100))
    return {"success": True, "items": [{"actor": x.actor, "action": x.action, "target": x.target, "detail": x.detail, "at": iso(x.at)} for x in rows]}


@router.get("/users")
def users(user: AdminUser = boss, db: Session = Depends(get_db)):
    return {"success": True, "items": [{"id": u.id, "username": u.username, "role": u.role, "active": u.active}
                                       for u in db.scalars(select(AdminUser).order_by(AdminUser.id))]}


@router.post("/users", status_code=201)
def add_user(body: UserIn, user: AdminUser = boss, db: Session = Depends(get_db)):
    if db.scalar(select(AdminUser.id).where(AdminUser.username == body.username.lower())):
        raise HTTPException(409, "That name is taken.")
    auth.create_user(db, body.username, body.password, body.role)
    return done(db, user, "add_user", body.username.lower(), body.role, changed=False)


@router.patch("/users/{user_id}")
def edit_user(user_id: RowId, body: UserPatch, user: AdminUser = boss, db: Session = Depends(get_db)):
    row = need(db, AdminUser, user_id)
    if row.id == user.id:
        raise HTTPException(422, "Use Change password for yourself. You cannot change your own role or disable yourself.")
    if body.active is not None:
        row.active = body.active
    if body.role:
        row.role = body.role
    if body.password:
        row.password_hash, row.failed_logins, row.locked_until = auth.hash_password(body.password), 0, None
    db.execute(delete(AdminSession).where(AdminSession.user_id == row.id))
    return done(db, user, "edit_user", row.username, "new password" if body.password else f"{body.role or ''} active={body.active}", changed=False)


@router.get("/export")
def export(user: AdminUser = staff, db: Session = Depends(get_db)):
    """Monthly counts by category and province. Groups under five are left out."""
    from collections import Counter
    counts, money = Counter(), Counter()
    for r in db.execute(stats.eligible(stats.Filters(range="all"))):
        key = (stats.npt_date(r.created_at).strftime("%Y-%m"), r.scam_category, r.province or "unspecified")
        counts[key] += 1
        money[key] += r.amount_npr or 0
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["month", "category", "province", "reports", "reported_loss_npr"])
    writer.writerows([*key, n, money[key]] for key, n in sorted(counts.items()) if n >= stats.MIN_GROUP)
    audit(db, user.username, "export")
    db.commit()
    return Response(out.getvalue(), media_type="text/csv", headers={"Content-Disposition": 'attachment; filename="scam-reports-aggregated.csv"'})
