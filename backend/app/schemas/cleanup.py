from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from typing_extensions import Annotated

Label = Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)]
Region = Literal["NP", "IN", "US", "US-CA", "EU", "UK", "OTHER"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Breach(Strict):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    date: Label = ""
    data: list[Label] = Field(default_factory=list, max_length=60)


class Findings(Strict):
    """What a breach check reported. It has no field for the email address or for any leaked value."""

    breaches: list[Breach] = Field(default_factory=list, max_length=300)
    extra_types: list[Label] = Field(default_factory=list, max_length=60)
    unnamed: int = Field(default=0, ge=0, le=10_000)


class SessionIn(Findings):
    # Already masked in the browser; anything that looks like a full address is refused.
    masked_email: str = Field(default="", max_length=80, pattern=r"^$|^[^@]{0,3}\*{3}@[^@\s]+$")
    consent: bool


class Preferences(Strict):
    region: Region | None = None
    retention_days: Literal[30, 90, 180, 365] | None = None
    reminders_enabled: bool | None = None


class ActionUpdate(Strict):
    status: Literal["todo", "done", "not_applicable"]


class RequestItem(Strict):
    provider_id: str = Field(max_length=40)
    request_type: Literal["opt_out", "delisting", "account_deletion", "data_deletion", "gdpr_erasure", "ccpa_deletion"]
    data_category: Literal["email", "password", "phone", "name", "address", "ip", "username", "dob", "financial",
                           "government_id", "other"] = "email"
    target: Label = ""  # the affected website or organisation, if the provider needs one


class RequestsIn(Strict):
    items: list[RequestItem] = Field(min_length=1, max_length=25)
    session_id: str | None = Field(default=None, max_length=36)
    consent: bool


class RequestUpdate(Strict):
    status: str | None = Field(default=None, max_length=24)
    follow_up_on: date | None = None
    clear_follow_up: bool = False
    evidence: str | None = Field(default=None, max_length=500)
    notes: str | None = Field(default=None, max_length=1000)
