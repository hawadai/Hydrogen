"""Addresses the scheduler calls. Closed unless CRON_SECRET is set; Vercel sends it as a bearer token."""
import hmac
import os

from fastapi import APIRouter, Depends, Request

from ..middleware.security import error
from ..services import dashboard_jobs

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


def allowed(request: Request) -> bool:
    secret = os.getenv("CRON_SECRET", "").strip()  # pasted or piped values can carry a newline
    given = request.headers.get("authorization", "")
    return len(secret) >= 16 and hmac.compare_digest(given.encode(), f"Bearer {secret}".encode())


@router.get("/sync")
def sync(ok: bool = Depends(allowed)):
    if not ok:
        return error(401, "UNAUTHORIZED", "Not allowed.")
    return {"success": True, "sources": dashboard_jobs.sync_sources()}


@router.get("/daily")
def daily(ok: bool = Depends(allowed)):
    if not ok:
        return error(401, "UNAUTHORIZED", "Not allowed.")
    dashboard_jobs.daily()
    return {"success": True}
