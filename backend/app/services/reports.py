"""Community report storage, lookup and statistics."""
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..detectors.phone import InvalidPhone, normalise
from ..models import ScamReport, utcnow
from ..schemas import ReportCreate
from ..utils.privacy import clean_text, keyed_hash, mask_identifier, redact


class DuplicateReport(Exception):
    pass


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


def create_report(db: Session, data: ReportCreate, client_ip: str) -> ScamReport:
    identifier_hash = masked = None
    if data.identifier:
        value = normalise_identifier(data.identifier, data.scam_type)
        identifier_hash = keyed_hash(f"{data.scam_type}:{value}")
        masked = mask_identifier(value, data.scam_type)
    description = redact(clean_text(data.description))
    content_hash = keyed_hash(" ".join(data.description.lower().split()))
    reporter_hash = keyed_hash(f"reporter:{utcnow():%Y-%m-%d}:{client_ip}")

    since = utcnow() - timedelta(hours=24)
    recent = select(ScamReport.id).where(ScamReport.created_at >= since, ScamReport.is_demo.is_(False))
    same_text = recent.where(ScamReport.content_hash == content_hash, ScamReport.identifier_hash == identifier_hash)
    same_sender = recent.where(ScamReport.identifier_hash == identifier_hash, ScamReport.reporter_hash == reporter_hash)
    if db.scalar(same_text.limit(1)) or (identifier_hash and db.scalar(same_sender.limit(1))):
        raise DuplicateReport()

    report = ScamReport(
        scam_type=data.scam_type, scam_category=data.scam_category, masked_identifier=masked,
        identifier_hash=identifier_hash, content_hash=content_hash, reporter_hash=reporter_hash,
        sanitized_description=description, province=data.province,
    )
    db.add(report)
    db.commit()
    return report


def list_reports(db: Session, *, q: str, category: str | None, province: str | None, sort: str,
                 demo: bool, limit: int, offset: int) -> tuple[list[dict], int]:
    conditions = [ScamReport.is_demo.is_(demo), ScamReport.verification_status != "rejected"]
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
    return [public_view(r) for r in rows], total


def stats(db: Session, *, demo: bool, days: int = 30) -> dict:
    base = [ScamReport.is_demo.is_(demo), ScamReport.verification_status != "rejected"]
    total = db.scalar(select(func.count(ScamReport.id)).where(*base)) or 0

    def grouped(column):
        rows = db.execute(select(column, func.count()).where(*base, column.is_not(None)).group_by(column).order_by(func.count().desc()))
        return [{"key": key, "count": count} for key, count in rows]

    since = (utcnow() - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    per_day = dict(db.execute(
        select(func.date(ScamReport.created_at), func.count()).where(*base, ScamReport.created_at >= since)
        .group_by(func.date(ScamReport.created_at))
    ).all())
    trend = []
    for i in range(days):
        day = (since + timedelta(days=i)).strftime("%Y-%m-%d")
        trend.append({"date": day, "count": per_day.get(day, 0)})
    return {
        "total": total, "by_category": grouped(ScamReport.scam_category),
        "by_province": grouped(ScamReport.province), "trend": trend, "is_demo": demo,
    }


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
