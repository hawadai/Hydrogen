"""Tables for the Nepal Scam Dashboard. Community reports stay in scam_reports; ReportDetail extends it 1:1,
so no existing table is altered."""
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, LargeBinary, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base
from ..utils.crypto import Encrypted
from . import utcnow


def _pk() -> Mapped[int]:
    return mapped_column(Integer, primary_key=True)


def _now(**kw) -> Mapped[datetime]:
    return mapped_column(DateTime, default=utcnow, nullable=False, **kw)


class ScamCategory(Base):
    __tablename__ = "scam_categories"
    slug: Mapped[str] = mapped_column(String(32), primary_key=True)
    name_en: Mapped[str] = mapped_column(String(80), nullable=False)
    name_ne: Mapped[str] = mapped_column(String(80), nullable=False)
    icon: Mapped[str] = mapped_column(String(16), nullable=False, default="🚨")
    content: Mapped[str] = mapped_column(Text, nullable=False, default="{}")  # JSON: how, signs, tips, example per language
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=100)


class Brand(Base):
    __tablename__ = "impersonated_brands"
    slug: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    official_url: Mapped[str | None] = mapped_column(String(200))
    methods: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    precautions: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class MessagePattern(Base):
    __tablename__ = "scam_message_patterns"
    id: Mapped[int] = _pk()
    fingerprint: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    platform: Mapped[str] = mapped_column(String(24), nullable=False, default="other")
    language: Mapped[str] = mapped_column(String(4), nullable=False, default="en", index=True)
    text: Mapped[str] = mapped_column(Text, nullable=False)  # redacted
    report_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    first_at: Mapped[datetime] = _now()
    last_at: Mapped[datetime] = _now(index=True)
    status: Mapped[str] = mapped_column(String(12), nullable=False, default="pending", index=True)  # pending|approved|hidden
    verification: Mapped[str] = mapped_column(String(16), nullable=False, default="unconfirmed")


class ReportDetail(Base):
    __tablename__ = "report_details"
    report_id: Mapped[int] = mapped_column(Integer, ForeignKey("scam_reports.id", ondelete="CASCADE"), primary_key=True)
    reference_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    platform: Mapped[str] = mapped_column(String(24), nullable=False, default="other", index=True)
    brand: Mapped[str | None] = mapped_column(String(32), index=True)
    amount_npr: Mapped[int | None] = mapped_column(Integer)
    incident_date: Mapped[date | None] = mapped_column(Date)
    language: Mapped[str] = mapped_column(String(4), nullable=False, default="en")
    message: Mapped[str | None] = mapped_column(Text)  # redacted
    extra: Mapped[str | None] = mapped_column(Text)  # redacted
    pattern_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("scam_message_patterns.id", ondelete="SET NULL"), index=True)
    risk_level: Mapped[str | None] = mapped_column(String(8))
    moderation_status: Mapped[str] = mapped_column(String(12), nullable=False, default="pending", index=True)
    duplicate_of: Mapped[int | None] = mapped_column(Integer)
    public_summary: Mapped[str | None] = mapped_column(Text)  # written or approved by a moderator
    published_at: Mapped[datetime | None] = mapped_column(DateTime, index=True)
    source_type: Mapped[str] = mapped_column(String(12), nullable=False, default="community")  # community|import
    source_ref: Mapped[str | None] = mapped_column(String(200))
    updated_at: Mapped[datetime] = _now()


class Evidence(Base):
    __tablename__ = "report_evidence"
    id: Mapped[int] = _pk()
    report_id: Mapped[int] = mapped_column(Integer, ForeignKey("scam_reports.id", ondelete="CASCADE"), nullable=False, index=True)
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)  # encrypted JPEG with metadata removed
    size: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = _now(index=True)


class Warning_(Base):
    """Verified community warnings and official alerts, published by a moderator."""
    __tablename__ = "warnings"
    id: Mapped[int] = _pk()
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    title_ne: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    description: Mapped[str] = mapped_column(Text, nullable=False)
    description_ne: Mapped[str] = mapped_column(Text, nullable=False, default="")
    category: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    risk: Mapped[str] = mapped_column(String(8), nullable=False, default="medium")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="verified")  # verified|official_advisory
    lifecycle: Mapped[str] = mapped_column(String(12), nullable=False, default="active", index=True)
    pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    platform: Mapped[str] = mapped_column(String(24), nullable=False, default="other")
    brand: Mapped[str | None] = mapped_column(String(32))
    province: Mapped[str | None] = mapped_column(String(32))
    example: Mapped[str] = mapped_column(Text, nullable=False, default="")
    signs: Mapped[str] = mapped_column(Text, nullable=False, default="")  # one per line
    actions: Mapped[str] = mapped_column(Text, nullable=False, default="")
    source_name: Mapped[str] = mapped_column(String(120), nullable=False)
    source_url: Mapped[str | None] = mapped_column(String(300))
    published_at: Mapped[datetime] = _now(index=True)
    updated_at: Mapped[datetime] = _now()


class Source(Base):
    __tablename__ = "data_sources"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    website: Mapped[str] = mapped_column(String(300), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)  # official|news|intelligence
    method: Mapped[str] = mapped_column(String(12), nullable=False)  # rss|blocklist|manual|api
    url: Mapped[str | None] = mapped_column(String(300))
    note: Mapped[str] = mapped_column(Text, nullable=False, default="")
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="waiting")
    interval_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    last_attempt_at: Mapped[datetime | None] = mapped_column(DateTime)
    last_success_at: Mapped[datetime | None] = mapped_column(DateTime)
    next_due_at: Mapped[datetime | None] = mapped_column(DateTime)
    records_imported: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    failed_imports: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    failures_in_row: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error: Mapped[str | None] = mapped_column(String(300))


class ExternalItem(Base):
    """News, advisories and intelligence. Never counted as incidents."""
    __tablename__ = "external_articles"
    id: Mapped[int] = _pk()
    source_id: Mapped[str] = mapped_column(String(40), ForeignKey("data_sources.id", ondelete="CASCADE"), nullable=False, index=True)
    url: Mapped[str] = mapped_column(String(500), nullable=False)
    url_key: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    title_key: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    excerpt: Mapped[str] = mapped_column(String(400), nullable=False, default="")
    kind: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False, default="other")
    brand: Mapped[str | None] = mapped_column(String(32))
    published_at: Mapped[datetime | None] = mapped_column(DateTime, index=True)
    imported_at: Mapped[datetime] = _now()
    hidden: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class SourceState(Base):
    """What the last check of a source found, and the publisher's cache markers so unchanged feeds are not re-sent."""
    __tablename__ = "source_state"
    source_id: Mapped[str] = mapped_column(String(40), ForeignKey("data_sources.id", ondelete="CASCADE"), primary_key=True)
    fetched: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    filtered: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    duplicates: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    etag: Mapped[str | None] = mapped_column(String(200))
    last_modified: Mapped[str | None] = mapped_column(String(100))


class ArticleMeta(Base):
    """How an imported article was sorted. Recalculated after each collection, so better rules apply to old rows."""
    __tablename__ = "article_meta"
    article_id: Mapped[int] = mapped_column(Integer, ForeignKey("external_articles.id", ondelete="CASCADE"), primary_key=True)
    language: Mapped[str] = mapped_column(String(4), nullable=False, default="en")
    category: Mapped[str] = mapped_column(String(32), nullable=False, default="other")
    relevance: Mapped[str] = mapped_column(String(16), nullable=False, default="not_relevant")  # relevant|not_relevant
    verification: Mapped[str] = mapped_column(String(16), nullable=False, default="unverified")  # unverified|official
    duplicate_of: Mapped[int | None] = mapped_column(Integer)  # the article telling the same event
    platforms: Mapped[str] = mapped_column(String(120), nullable=False, default="")


class ImportLog(Base):
    __tablename__ = "import_logs"
    id: Mapped[int] = _pk()
    source_id: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    at: Mapped[datetime] = _now(index=True)
    ok: Mapped[bool] = mapped_column(Boolean, nullable=False)
    imported: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    skipped: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error: Mapped[str | None] = mapped_column(String(300))


class DeskCase(Base):
    """Progress of a report on the demonstration case desk. A report without a row is new there."""

    __tablename__ = "desk_cases"
    report_id: Mapped[int] = mapped_column(Integer, ForeignKey("scam_reports.id", ondelete="CASCADE"), primary_key=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="new")  # new|reviewing|investigating|closed
    note: Mapped[str] = mapped_column(Text, nullable=False, default="")  # redacted
    updated_by: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    updated_at: Mapped[datetime] = _now()


class ModerationLog(Base):
    __tablename__ = "moderation_logs"
    id: Mapped[int] = _pk()
    actor: Mapped[str] = mapped_column(String(40), nullable=False)
    action: Mapped[str] = mapped_column(String(40), nullable=False)
    target: Mapped[str] = mapped_column(String(60), nullable=False, default="")
    detail: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    at: Mapped[datetime] = _now(index=True)


class AdminUser(Base):
    __tablename__ = "user_roles"
    id: Mapped[int] = _pk()
    username: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    password_hash: Mapped[str] = mapped_column(String(200), nullable=False)
    role: Mapped[str] = mapped_column(String(12), nullable=False, default="moderator")  # admin|moderator|officer (demonstration desk only)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    failed_logins: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = _now()


class AdminSession(Base):
    __tablename__ = "admin_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("user_roles.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)


class Subscription(Base):
    __tablename__ = "notification_preferences"
    id: Mapped[int] = _pk()
    kind: Mapped[str] = mapped_column(String(8), nullable=False)  # push|email
    key_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    data: Mapped[str] = mapped_column(Encrypted, nullable=False)  # push subscription JSON or email address
    topics: Mapped[str] = mapped_column(String(120), nullable=False)
    province: Mapped[str | None] = mapped_column(String(32))
    confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    token_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    created_at: Mapped[datetime] = _now()


class Correction(Base):
    __tablename__ = "correction_requests"
    id: Mapped[int] = _pk()
    target: Mapped[str] = mapped_column(String(60), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)  # redacted
    status: Mapped[str] = mapped_column(String(8), nullable=False, default="open", index=True)
    created_at: Mapped[datetime] = _now()


class State(Base):
    """Small server values: the data revision used for live updates, and the generated push keys."""
    __tablename__ = "dashboard_state"
    key: Mapped[str] = mapped_column(String(32), primary_key=True)
    value: Mapped[str] = mapped_column(Encrypted, nullable=False)
    updated_at: Mapped[datetime] = _now()
