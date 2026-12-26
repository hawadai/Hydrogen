"""Request bodies for the scam dashboard and its admin panel."""
from datetime import date
from typing import Literal

from pydantic import Field, field_validator

from . import Province, ReportType, Strict
from ..services.dashboard_stats import today

Platform = Literal["sms", "phone_call", "whatsapp", "viber", "messenger", "facebook", "instagram", "tiktok", "telegram",
                   "email", "website", "esewa", "khalti", "bank_app", "other"]
Risk = Literal["critical", "high", "medium", "low"]
Status = Literal["unverified", "under_review", "verified", "rejected", "archived"]
Moderation = Literal["pending", "approved", "rejected", "duplicate", "fraudulent"]
Topic = Literal["verified", "high_risk", "province", "phishing", "financial", "weekly"]
Slug = Field(max_length=32, pattern=r"^[a-z0-9_]+$")
MAX_AMOUNT = 100_000_000


class ReportIn(Strict):
    category: str = Slug
    description: str = Field(min_length=20, max_length=1500)
    message: str = Field(default="", max_length=2000)
    extra: str = Field(default="", max_length=500)
    identifier: str = Field(default="", max_length=300)  # the reported number, address or link
    identifier_type: ReportType = "other"
    platform: Platform = "other"
    brand: str | None = Field(default=None, max_length=32, pattern=r"^[a-z0-9_]+$")
    province: Province | None = None
    incident_date: date | None = None
    amount_npr: int | None = Field(default=None, ge=0, le=MAX_AMOUNT)
    consent: Literal[True]
    challenge: str = Field(max_length=200)
    nonce: str = Field(max_length=20)
    turnstile: str = Field(default="", max_length=3000)
    website: str = Field(default="", max_length=200)  # honeypot

    @field_validator("incident_date")
    @classmethod
    def not_future(cls, value):
        if value and value > today():
            raise ValueError("The incident date cannot be in the future.")
        return value


class CorrectionIn(Strict):
    target: str = Field(min_length=1, max_length=60)
    message: str = Field(min_length=10, max_length=1000)


class PushKeys(Strict):
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)


class PushSubscriptionIn(Strict):
    endpoint: str = Field(max_length=600)
    keys: PushKeys
    expirationTime: float | None = None


class SubscribeIn(Strict):
    topics: list[Topic] = Field(min_length=1, max_length=6)
    province: Province | None = None
    consent: Literal[True]
    push: PushSubscriptionIn | None = None
    email: str | None = Field(default=None, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class UnsubscribeIn(Strict):
    endpoint: str | None = Field(default=None, max_length=600)
    email: str | None = Field(default=None, max_length=254)


class Credentials(Strict):
    username: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9_.-]+$")
    password: str = Field(min_length=1, max_length=200)


class SetupIn(Credentials):
    setup_key: str = Field(max_length=200)
    password: str = Field(min_length=12, max_length=200)


class UserIn(Credentials):
    password: str = Field(min_length=12, max_length=200)
    role: Literal["admin", "moderator", "officer"] = "moderator"


class UserPatch(Strict):
    active: bool | None = None
    role: Literal["admin", "moderator", "officer"] | None = None
    password: str | None = Field(default=None, min_length=12, max_length=200)


class PasswordIn(Strict):
    current: str = Field(min_length=1, max_length=200)
    new: str = Field(min_length=12, max_length=200)


class ReportPatch(Strict):
    moderation: Moderation | None = None
    status: Status | None = None
    risk: Risk | None = None
    category: str | None = Field(default=None, max_length=32)
    brand: str | None = Field(default=None, max_length=32)
    public_summary: str | None = Field(default=None, max_length=600)
    duplicate_of: int | None = Field(default=None, ge=1, le=2**31 - 1)


class DeskPatch(Strict):
    state: Literal["new", "reviewing", "investigating", "closed"] | None = None
    note: str | None = Field(default=None, max_length=1000)


class PatternPatch(Strict):
    status: Literal["pending", "approved", "hidden"] | None = None
    verification: Literal["unconfirmed", "verified"] | None = None
    text: str | None = Field(default=None, min_length=5, max_length=2000)


class WarningIn(Strict):
    title: str = Field(min_length=5, max_length=160)
    title_ne: str = Field(default="", max_length=200)
    description: str = Field(min_length=10, max_length=2000)
    description_ne: str = Field(default="", max_length=2000)
    category: str = Slug
    risk: Risk = "medium"
    status: Literal["verified", "official_advisory"] = "verified"
    lifecycle: Literal["active", "resolved", "archived"] = "active"
    pinned: bool = False
    platform: Platform = "other"
    brand: str | None = Field(default=None, max_length=32)
    province: Province | None = None
    example: str = Field(default="", max_length=600)
    signs: str = Field(default="", max_length=1000)
    actions: str = Field(default="", max_length=1000)
    source_name: str = Field(min_length=2, max_length=120)
    source_url: str | None = Field(default=None, max_length=300, pattern=r"^https://")


class ArticleIn(Strict):
    source_id: str = Field(max_length=40)
    url: str = Field(max_length=500, pattern=r"^https://")
    title: str = Field(min_length=5, max_length=300)
    excerpt: str = Field(default="", max_length=400)
    category: str = Field(default="other", max_length=32)
    published: date | None = None


class SourcePatch(Strict):
    enabled: bool | None = None
    url: str | None = Field(default=None, max_length=300, pattern=r"^https://")
    interval_minutes: int | None = Field(default=None, ge=30, le=10080)


class SourceIn(Strict):
    id: str = Field(max_length=40, pattern=r"^[a-z0-9_]+$")
    name: str = Field(min_length=2, max_length=120)
    website: str = Field(max_length=300, pattern=r"^https://")
    kind: Literal["official", "news", "intelligence"]
    url: str | None = Field(default=None, max_length=300, pattern=r"^https://")


class CategoryIn(Strict):
    slug: str = Slug
    name_en: str = Field(min_length=2, max_length=80)
    name_ne: str = Field(min_length=2, max_length=80)
    icon: str = Field(default="🚨", max_length=8)
    active: bool = True


class BrandIn(Strict):
    slug: str = Slug
    name: str = Field(min_length=2, max_length=80)
    official_url: str | None = Field(default=None, max_length=200, pattern=r"^https://")
    active: bool = True


class ImportIn(Strict):
    kind: Literal["incidents", "advisories"]
    format: Literal["csv", "json"]
    source_id: str | None = Field(default=None, max_length=40)
    content: str = Field(min_length=2, max_length=110_000)
    confirm: Literal[True]
