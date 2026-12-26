"""Plan tables. A plan belongs to a private key kept in the visitor's browser: no name, email or card is stored."""
import uuid
from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base
from . import utcnow


class PlanKey(Base):
    __tablename__ = "plan_keys"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    key_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    plan: Mapped[str] = mapped_column(String(12), default="free", nullable=False)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)


class FamilyMember(Base):
    """Someone a Premium owner shares the plan with. They have their own key, so the owner's key stays private."""

    __tablename__ = "plan_family"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_id: Mapped[str] = mapped_column(String(36), ForeignKey("plan_keys.id", ondelete="CASCADE"), nullable=False, index=True)
    key_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(30), nullable=False)  # a nickname the owner chose
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)


class PlanPayment(Base):
    __tablename__ = "plan_payments"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_id: Mapped[str] = mapped_column(String(36), ForeignKey("plan_keys.id", ondelete="CASCADE"), nullable=False, index=True)
    plan: Mapped[str] = mapped_column(String(12), nullable=False)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)  # whole rupees
    provider: Mapped[str] = mapped_column(String(12), nullable=False)  # demo | esewa-test | esewa
    status: Mapped[str] = mapped_column(String(12), default="pending", nullable=False, index=True)  # pending | paid
    reference: Mapped[str | None] = mapped_column(String(40))  # the payment service's own number
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime)


class DailyUse(Base):
    """How many checks were made in one day (Nepal time). Rows are deleted after two days."""

    __tablename__ = "daily_use"
    owner: Mapped[str] = mapped_column(String(64), primary_key=True)
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    used: Mapped[int] = mapped_column(Integer, nullable=False)
