"""Receiving scam reports: redaction, duplicate detection, message grouping and private evidence."""
import io
import secrets
from datetime import date, timedelta

from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import ScamReport, utcnow
from ..models.dashboard import Evidence, MessagePattern, ReportDetail
from ..utils.crypto import _fernet
from ..utils.privacy import keyed_hash, mask_identifier
from . import dashboard_privacy as privacy
from .dashboard_core import bump
from .reports import normalise_identifier

MAX_EVIDENCE = 3 * 1024 * 1024
ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


class Duplicate(Exception):
    pass


class BadImage(Exception):
    pass


def new_reference() -> str:
    return "NS-" + "".join(secrets.choice(ALPHABET) for _ in range(10))


def reference_hash(reference: str) -> str:
    return keyed_hash(f"reference:{reference.strip().upper()}")


def clean_image(raw: bytes) -> bytes:
    """Re-encodes a screenshot, which drops location and every other metadata block."""
    if len(raw) > MAX_EVIDENCE:
        raise BadImage("The screenshot must be 3 MB or smaller.")
    try:
        with Image.open(io.BytesIO(raw)) as img:
            if img.format not in ("JPEG", "PNG", "WEBP"):
                raise BadImage("Upload a PNG, JPG or WebP picture.")
            if img.width * img.height > 40_000_000:
                raise BadImage("The picture is too large.")
            img = ImageOps.exif_transpose(img).convert("RGB")
            img.thumbnail((1600, 1600))
            out = io.BytesIO()
            img.save(out, "JPEG", quality=82)
            return out.getvalue()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise BadImage("That file is not a readable picture.") from None


def group_message(db: Session, message: str, category: str, platform: str) -> MessagePattern | None:
    """Puts a redacted message with similar ones. A count is how often it was reported, never proof."""
    words = privacy.tokens(message)
    if len(words) < 4:
        return None
    fingerprint = keyed_hash("pattern:" + " ".join(sorted(words)))
    pattern = db.scalar(select(MessagePattern).where(MessagePattern.fingerprint == fingerprint))
    if pattern is None:
        candidates = db.scalars(select(MessagePattern).where(MessagePattern.category == category)
                                .order_by(MessagePattern.last_at.desc()).limit(300))
        pattern = next((p for p in candidates if privacy.similar(words, privacy.tokens(p.text)) >= 0.7), None)
    if pattern is None:
        pattern = MessagePattern(fingerprint=fingerprint, category=category, platform=platform,
                                 language=privacy.language_of(message), text=message, report_count=0)
        db.add(pattern)
    pattern.report_count = (pattern.report_count or 0) + 1
    pattern.last_at = utcnow()
    db.flush()
    return pattern


def create(db: Session, *, category: str, description: str, message: str, extra: str, platform: str,
           brand: str | None, province: str | None, incident_date: date | None, amount_npr: int | None,
           client_ip: str, evidence: bytes | None = None, source_type: str = "community",
           source_ref: str | None = None, identifier: str = "", identifier_type: str = "other") -> str:
    """Stores a report as unconfirmed and waiting for moderation. Returns the private reference number."""
    now = utcnow()
    image = clean_image(evidence) if evidence else None
    identifier_hash = masked = None
    if identifier:
        value = normalise_identifier(identifier, identifier_type)  # raises InvalidPhone
        identifier_hash, masked = keyed_hash(f"{identifier_type}:{value}"), mask_identifier(value, identifier_type)[:80]  # the column is 80 wide
    content_hash = keyed_hash(" ".join(description.lower().split()))
    reporter_hash = keyed_hash(f"reporter:{now:%Y-%m-%d}:{client_ip}")
    same = select(ScamReport).where(ScamReport.content_hash == content_hash, ScamReport.is_demo.is_(False),
                                    ScamReport.created_at >= now - timedelta(days=30))
    if source_type == "community" and db.scalar(same.where(ScamReport.reporter_hash == reporter_hash).limit(1)):
        raise Duplicate()
    if identifier_hash and db.scalar(select(ScamReport.id).where(
            ScamReport.identifier_hash == identifier_hash, ScamReport.reporter_hash == reporter_hash).limit(1)):
        raise Duplicate()
    original = db.scalar(same.order_by(ScamReport.id).limit(1))
    if source_type == "import" and original:
        raise Duplicate()

    safe_message = privacy.scrub(message) if message else None
    report = ScamReport(
        scam_type=identifier_type, scam_category=category, masked_identifier=masked, identifier_hash=identifier_hash,
        content_hash=content_hash, reporter_hash=reporter_hash,
        sanitized_description=privacy.scrub(description), province=province,
    )
    db.add(report)
    db.flush()
    reference = new_reference()
    # The same description again, word for word, is kept but not counted until a moderator says otherwise.
    pattern = group_message(db, safe_message, category, platform) if safe_message and not original else None
    db.add(ReportDetail(
        report_id=report.id, reference_hash=reference_hash(reference), platform=platform, brand=brand,
        amount_npr=amount_npr, incident_date=incident_date, language=privacy.language_of(description),
        message=safe_message, extra=privacy.scrub(extra) if extra else None, pattern_id=pattern.id if pattern else None,
        moderation_status="duplicate" if original else "pending", duplicate_of=original.id if original else None,
        source_type=source_type, source_ref=source_ref,
    ))
    if image:
        db.add(Evidence(report_id=report.id, data=_fernet().encrypt(image), size=len(image)))
    bump(db)
    db.commit()
    return reference
