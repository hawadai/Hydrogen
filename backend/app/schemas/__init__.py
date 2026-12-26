"""Request and response shapes. Mirrors docs/API.md and frontend/src/types/api.ts."""
from typing import Annotated, Literal

from fastapi import Path
from pydantic import BaseModel, ConfigDict, Field, field_validator

Lang = Literal["en", "ne"]
RiskLevel = Literal["low", "moderate", "high", "unknown"]
Severity = Literal["info", "low", "moderate", "high"]

CATEGORIES = [
    "phishing", "wallet_reward", "banking", "otp", "employment", "foreign_employment", "shopping", "delivery", "investment",
    "lottery", "social_media", "impersonation", "romance", "support_call", "trading", "gaming", "loan_refund",
    "account_suspension", "qr_payment", "government", "misinformation", "fake_screenshot", "other",
]
PROVINCES = ["koshi", "madhesh", "bagmati", "gandaki", "lumbini", "karnali", "sudurpashchim"]
Category = Literal[
    "phishing", "wallet_reward", "banking", "otp", "employment", "foreign_employment", "shopping", "delivery", "investment",
    "lottery", "social_media", "impersonation", "romance", "support_call", "trading", "gaming", "loan_refund",
    "account_suspension", "qr_payment", "government", "misinformation", "fake_screenshot", "other",
]
Province = Literal["koshi", "madhesh", "bagmati", "gandaki", "lumbini", "karnali", "sudurpashchim"]
ReportType = Literal["phone", "url", "email", "social", "payment", "other"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ScanBase(Strict):
    language: Lang = "en"
    allow_external_ai: bool = False


class UrlScanRequest(ScanBase):
    url: str = Field(min_length=3, max_length=2048)
    online_check: bool = False  # ask outside services about the website name


class MessageScanRequest(ScanBase):
    text: str = Field(min_length=3, max_length=5000)
    platform: Literal["sms", "whatsapp", "messenger", "viber", "telegram", "social", "other"] = "sms"


class EmailScanRequest(ScanBase):
    sender: str = Field(min_length=3, max_length=320)
    subject: str = Field(default="", max_length=300)
    body: str = Field(min_length=1, max_length=20000)
    attachments: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("attachments")
    @classmethod
    def short_names(cls, value: list[str]) -> list[str]:
        return [v[:200] for v in value]


class PhoneScanRequest(Strict):
    number: str = Field(min_length=3, max_length=32)
    country_code: str = Field(default="+977", pattern=r"^\+\d{1,4}$")
    language: Lang = "en"
    include_demo: bool = False


class QrScanRequest(ScanBase):
    content: str = Field(min_length=1, max_length=4096)
    online_check: bool = False


class Indicator(BaseModel):
    code: str
    title: str
    severity: Severity
    evidence: str
    description: str


RowId = Annotated[int, Path(ge=1, le=2**31 - 1)]  # what the database can hold


class AiInsight(BaseModel):
    explanation: str
    category: str
    recommendations: list[str]


class ScanResponse(BaseModel):
    success: bool = True
    scan_type: Literal["url", "message", "email", "phone", "media", "qr"]
    risk_score: int | None
    risk_level: RiskLevel
    summary: str
    indicators: list[Indicator]
    recommendations: list[str]
    analysis_method: str
    limitations: list[str]
    is_demo: bool = False
    ai_status: Literal["not_requested", "used", "unavailable"] = "not_requested"
    ai: AiInsight | None = None
    details: dict = Field(default_factory=dict)


class QuizAnswer(Strict):
    id: str = Field(max_length=40)
    choice: int = Field(ge=0, le=9)


class QuizSubmit(Strict):
    answers: list[QuizAnswer] = Field(min_length=1, max_length=50)
    language: Lang = "en"
