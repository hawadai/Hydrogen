"""Community report storage, lookup and statistics."""
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..detectors.phone import InvalidPhone, normalise
from ..models import ScamReport, utcnow
from ..models.dashboard import ReportDetail
from ..utils.privacy import keyed_hash


def normalise_identifier(value: str, kind: str) -> str:
    if kind == "phone":
        return normalise(value)  # raises InvalidPhone
    value = value.strip().lower()
    if kind == "url":
        value = value.split("://", 1)[-1].rstrip("/").removeprefix("www.")
    return value


def public_view(report: ScamReport) -> dict:
    """Allowlist of fields that may leave the server."""
    return {
        "id": report.id,
        "scam_type": report.scam_type,
        "scam_category": report.scam_category,
        "masked_identifier": report.masked_identifier,
        "description": report.sanitized_description,
        "province": report.province,
        "created_at": report.created_at.isoformat(timespec="seconds") + "Z",
        "verification_status": report.verification_status,
        "is_demo": report.is_demo,
    }


def list_reports(db: Session, *, q: str, category: str | None, province: str | None, sort: str,
                 demo: bool, limit: int, offset: int) -> tuple[list[dict], int]:
    conditions = [ScamReport.is_demo.is_(demo), ScamReport.verification_status.not_in(("rejected", "archived"))]
    if not demo:  # nothing a visitor typed is shown until a moderator has approved it
        conditions.append(ScamReport.id.in_(select(ReportDetail.report_id).where(ReportDetail.moderation_status == "approved")))
    if category:
        conditions.append(ScamReport.scam_category == category)
    if province:
        conditions.append(ScamReport.province == province)
    if q:
        text_match = ScamReport.sanitized_description.icontains(q, autoescape=True)
        # Searching a full phone number matches by keyed hash, never by raw value.
        try:
            conditions.append(text_match | (ScamReport.identifier_hash == keyed_hash(f"phone:{normalise(q)}")))
        except InvalidPhone:
            conditions.append(text_match | ScamReport.masked_identifier.icontains(q, autoescape=True))
    total = db.scalar(select(func.count(ScamReport.id)).where(*conditions)) or 0
    order = ScamReport.created_at.asc() if sort == "oldest" else ScamReport.created_at.desc()
    rows = db.scalars(select(ScamReport).where(*conditions).order_by(order, ScamReport.id.desc()).limit(limit).offset(offset))
    items = [public_view(r) for r in rows]
    if items and not demo:  # a summary the moderator wrote replaces the submitter's words
        summaries = dict(db.execute(select(ReportDetail.report_id, ReportDetail.public_summary)
                                    .where(ReportDetail.report_id.in_([i["id"] for i in items]))).all())
        for item in items:
            item["description"] = summaries.get(item["id"]) or item["description"]
    return items, total


def stats(db: Session, *, demo: bool, days: int = 30) -> dict:
    base = [ScamReport.is_demo.is_(demo), ScamReport.verification_status != "rejected"]
    if not demo:
        base += [ScamReport.verification_status != "archived",
                 ScamReport.id.in_(select(ReportDetail.report_id).where(ReportDetail.moderation_status == "approved"))]
    total = db.scalar(select(func.count(ScamReport.id)).where(*base)) or 0

    def grouped(column):
        rows = db.execute(select(column, func.count()).where(*base, column.is_not(None)).group_by(column).order_by(func.count().desc()))
        return [{"key": key, "count": count} for key, count in rows]

    since = (utcnow() - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    days_counted = db.execute(
        select(func.date(ScamReport.created_at), func.count()).where(*base, ScamReport.created_at >= since)
        .group_by(func.date(ScamReport.created_at))
    ).all()
    per_day = {str(day): count for day, count in days_counted}  # Postgres gives dates, SQLite gives text
    trend = []
    for i in range(days):
        day = (since + timedelta(days=i)).strftime("%Y-%m-%d")
        trend.append({"date": day, "count": per_day.get(day, 0)})
    return {
        "total": total, "by_category": grouped(ScamReport.scam_category),
        # real province figures under five are withheld so that nobody can be singled out
        "by_province": [g for g in grouped(ScamReport.province) if demo or g["count"] >= 5], "trend": trend, "is_demo": demo,
    }


def link_reports(db: Session, url: str, host: str) -> int:
    """How many approved reports name this exact address or this whole website. Unapproved ones do not count:
    anyone could use them to blacken a real website."""
    hashes = {keyed_hash(f"url:{normalise_identifier(value, 'url')}") for value in (url, host)}
    return db.scalar(select(func.count(ScamReport.id)).where(
        ScamReport.identifier_hash.in_(hashes), ScamReport.is_demo.is_(False), ScamReport.verification_status.not_in(("rejected", "archived")),
        ScamReport.id.in_(select(ReportDetail.report_id).where(ReportDetail.moderation_status == "approved")))) or 0


def phone_summary(db: Session, e164: str, *, demo: bool) -> dict:
    digest = keyed_hash(f"phone:{e164}")
    base = [ScamReport.identifier_hash == digest, ScamReport.is_demo.is_(demo), ScamReport.verification_status != "rejected"]
    total, latest = db.execute(select(func.count(ScamReport.id), func.max(ScamReport.created_at)).where(*base)).one()
    categories = db.execute(select(ScamReport.scam_category, func.count()).where(*base).group_by(ScamReport.scam_category)).all()
    return {
        "total_reports": total,
        "categories": [{"key": k, "count": c} for k, c in categories],
        "latest_report": latest.date().isoformat() if latest else None,
    }
