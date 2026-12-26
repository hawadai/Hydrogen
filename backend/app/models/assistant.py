"""What Cyber Sathi AI keeps, only for people with a paid plan and only when they ask for it. Private parts are encrypted."""
import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base
from ..utils.crypto import Encrypted
from . import utcnow


class AssistantRecord(Base):
    """Settings, checklist ticks, removal requests and scores. `owner` is a plan key's or family member's id, so family
    members never see each other's record."""

    __tablename__ = "assistant_records"
    owner: Mapped[str] = mapped_column(String(40), primary_key=True)
    history_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)  # conversations are kept only with this on
    data: Mapped[dict | None] = mapped_column(Encrypted)
    scores: Mapped[list | None] = mapped_column(Encrypted)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False, index=True)


class AssistantChat(Base):
    __tablename__ = "assistant_chats"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    messages: Mapped[list | None] = mapped_column(Encrypted)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow, nullable=False, index=True)


class AssistantFeedback(Base):
    """How many answers were marked helpful or not on a day. No question, answer or person is kept with it."""

    __tablename__ = "assistant_feedback"
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    helpful: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    unhelpful: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
