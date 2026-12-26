from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class ScamReport(Base):
    __tablename__ = "scam_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    scam_type: Mapped[str] = mapped_column(String(16), nullable=False)  # phone|url|email|social|payment|other
    scam_category: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    masked_identifier: Mapped[str | None] = mapped_column(String(80))
    identifier_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    # Daily-rotating keyed hash of the sender, only used to stop one source repeating a report.
    reporter_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    sanitized_description: Mapped[str] = mapped_column(Text, nullable=False)
    province: Mapped[str | None] = mapped_column(String(32), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False, index=True)
    verification_status: Mapped[str] = mapped_column(String(16), default="unverified", nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
