"""CyberSaathi API."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import DataError, DBAPIError
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import settings
from .data.seed_demo import seed_demo_reports
from .database import Base, SessionLocal, engine
from .detectors.media import InvalidImage
from .detectors.phone import InvalidPhone
from .detectors.url import InvalidUrl
from .middleware.security import error, security_middleware
from .routes import admin, assistant, breach, cleanup, community, dashboard, desk, jobs, photo, plans, scan
from .services import dashboard_core, list_updater, removal_registry

log = logging.getLogger("cybersaathi")


@asynccontextmanager
async def lifespan(_: FastAPI):
    try:
        Base.metadata.create_all(engine)  # adds missing tables only; see migrate.py
    except DBAPIError:  # another instance was creating them at the same moment
        Base.metadata.create_all(engine)
    with SessionLocal() as db:
        removal_registry.sync(db)
        dashboard_core.seed(db)
    if settings.seed_demo:
        with SessionLocal() as db:
            seed_demo_reports(db)
    list_updater.start()  # refreshes threat lists older than a day, in the background
    yield


app = FastAPI(title="CyberSaathi API", version="1.0.0", lifespan=lifespan)
app.middleware("http")(security_middleware)
# Added last so CORS headers are present on every response, including errors.
app.add_middleware(
    CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["Content-Type", "Authorization", "X-Plan-Key", "X-Visitor", "X-Device"],
)


@app.exception_handler(RequestValidationError)
async def on_validation(_: Request, exc: RequestValidationError):
    # Name the field, never echo the submitted value.
    first = exc.errors()[0]
    field = str(first["loc"][-1]) if first.get("loc") else "input"
    return error(422, "INVALID_INPUT", f"Please check the '{field}' field: {first.get('msg', 'invalid value')}.")


@app.exception_handler(InvalidUrl)
@app.exception_handler(InvalidPhone)
@app.exception_handler(InvalidImage)
async def on_invalid(_: Request, exc: Exception):
    return error(422, "INVALID_INPUT", str(exc))


@app.exception_handler(DataError)
async def on_unstorable(request: Request, _: Exception):
    """The database refused a value, such as text with a NUL character."""
    log.warning("Unstorable value on %s", request.url.path)
    return error(422, "INVALID_INPUT", "Something you entered cannot be used. Please check it and try again.")


@app.exception_handler(StarletteHTTPException)
async def on_http(_: Request, exc: HTTPException):
    codes = {401: "UNAUTHORIZED", 404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED", 409: "DUPLICATE"}
    return error(exc.status_code, getattr(exc, "code", None) or codes.get(exc.status_code, "REQUEST_ERROR"), str(exc.detail))


@app.exception_handler(Exception)
async def on_crash(request: Request, exc: Exception):
    # Log the type and route only; bodies may contain private content.
    log.error("Unhandled %s on %s", type(exc).__name__, request.url.path)
    return error(500, "SERVER_ERROR", "Something went wrong on our side. Please try again.")


@app.get("/api/health", tags=["health"])
def health():
    return {"success": True, "status": "ok", "ai_available": bool(settings.gemini_api_key),
            "reputation_available": bool(settings.safe_browsing_key),
            "temporary_storage": settings.temporary_storage, "max_upload_mb": settings.max_upload_mb}


app.include_router(scan.router)
app.include_router(photo.router)
app.include_router(community.router)
app.include_router(breach.router)
app.include_router(cleanup.router)
app.include_router(dashboard.router)
app.include_router(admin.router)
app.include_router(desk.router)
app.include_router(jobs.router)
app.include_router(plans.router)
app.include_router(assistant.router)
