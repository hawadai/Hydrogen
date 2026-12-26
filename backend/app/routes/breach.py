"""Email breach lookups that have to go through our server (the sources do not accept browser calls)."""
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..services import breach_sources

router = APIRouter(prefix="/api/breach", tags=["breach"])


class Lookup(BaseModel):
    email: str = Field(max_length=254, pattern=r"^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$")


@router.post("/{source}")
def lookup(source: Literal["leakcheck", "orelys", "projectdiscovery", "infosearch"], req: Lookup):
    try:
        return breach_sources.check(source, req.email)
    except breach_sources.SourceError as failure:
        raise HTTPException(failure.status, "The breach source did not answer.") from None
