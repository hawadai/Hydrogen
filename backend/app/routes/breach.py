"""Email breach lookups that have to go through our server (the sources do not accept browser calls)."""
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from ..database import SessionLocal
from ..services import breach_sources, plans

router = APIRouter(prefix="/api/breach", tags=["breach"])


class Lookup(BaseModel):
    email: str = Field(max_length=254, pattern=r"^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$")


class Ask(Lookup):
    ticket: str = Field(max_length=100)


@router.post("/start", dependencies=[Depends(plans.one_check)])
def start(req: Lookup, x_plan_key: str = Header(default="")):
    """Counts one check and gives a short-lived ticket for the sources. Nothing about the address is stored."""
    with SessionLocal() as db:
        full = plans.plan_of(plans.seat(db, x_plan_key)[0]) != "free"
    return {"ticket": plans.breach_ticket(req.email, full), "full": full, "wait": 0 if full else plans.FREE_WAIT}


@router.post("/{source}")
def lookup(source: Literal["leakcheck", "orelys", "projectdiscovery", "infosearch"], req: Ask):
    full = plans.open_ticket(req.ticket, req.email)
    try:
        result = breach_sources.check(source, req.email)
    except breach_sources.SourceError as failure:
        raise HTTPException(failure.status, "The breach source did not answer.") from None
    return result if full else plans.without_names(result)
