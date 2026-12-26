"""Privacy Cleanup tables. Sensitive text is encrypted; no password or full email is stored."""
import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base
from ..utils.crypto import Encrypted
from . import utcnow


def new_id() -> str:
    return str(uuid.uuid4())


def owner() -> Mapped[str]:
    return mapped_column(String(36), ForeignKey("cleanup_users.id", ondelete="CASCADE"), nullable=False, index=True)


class CleanupUser(Base):
    """An anonymous workspace. The private key is shown to its owner once and only its hash is kept."""

    __tablename__ = "cleanup_users"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    key_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False, index=True)


class CleanupPreference(Base):
    """Cleanup and notification preferences."""

    __tablename__ = "cleanup_preferences"
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("cleanup_users.id", ondelete="CASCADE"), primary_key=True)
    region: Mapped[str] = mapped_column(String(8), default="OTHER", nullable=False)
    retention_days: Mapped[int] = mapped_column(Integer, nullable=False)
    reminders_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class CleanupSession(Base):
    """One saved breach check."""

    __tablename__ = "cleanup_sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = owner()
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    severity: Mapped[str] = mapped_column(String(8), nullable=False)
    breach_count: Mapped[int] = mapped_column(Integer, nullable=False)
    data: Mapped[dict] = mapped_column(Encrypted, nullable=False)  # masked email, breaches, categories, reasons


class CleanupAction(Base):
    """A security recommendation and whether the user says it is done."""

    __tablename__ = "cleanup_actions"
    __table_args__ = (UniqueConstraint("user_id", "action_key", name="uq_cleanup_action"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = owner()
    action_key: Mapped[str] = mapped_column(String(64), nullable=False)
    category: Mapped[str] = mapped_column(String(24), nullable=False)
    priority: Mapped[str] = mapped_column(String(8), nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="todo", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)


class RemovalProvider(Base):
    """Copy of the registry file, so requests can refer to a provider."""

    __tablename__ = "removal_providers"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    website: Mapped[str] = mapped_column(String(200), nullable=False)
    removal_url: Mapped[str | None] = mapped_column(String(200))
    method: Mapped[str] = mapped_column(String(16), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class RemovalRequest(Base):
    __tablename__ = "removal_requests"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = owner()
    provider_id: Mapped[str] = mapped_column(String(40), ForeignKey("removal_providers.id"), nullable=False)
    session_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("cleanup_sessions.id", ondelete="SET NULL"))
    # Set while the request is open, cleared when it closes: the database then refuses a duplicate.
    open_key: Mapped[str | None] = mapped_column(String(64), unique=True)
    target: Mapped[dict] = mapped_column(Encrypted, nullable=False)  # {"name": affected site or ""}
    data_category: Mapped[str] = mapped_column(String(24), nullable=False)
    request_type: Mapped[str] = mapped_column(String(24), nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="not_started", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    follow_up_on: Mapped[date | None] = mapped_column(Date)
    evidence: Mapped[str | None] = mapped_column(Encrypted)
    notes: Mapped[str | None] = mapped_column(Encrypted)


class RemovalRequestEvent(Base):
    __tablename__ = "removal_request_events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    request_id: Mapped[str] = mapped_column(String(36), ForeignKey("removal_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[str] = owner()
    from_status: Mapped[str | None] = mapped_column(String(24))
    to_status: Mapped[str] = mapped_column(String(24), nullable=False)
    at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)


TABLES = [model.__table__ for model in (CleanupUser, CleanupPreference, CleanupSession, CleanupAction,
                                        RemovalProvider, RemovalRequest, RemovalRequestEvent)]
