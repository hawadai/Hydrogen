"""Entry point for the hosted (Vercel) deployment. app.py stays unchanged for local use."""
import time
from collections import defaultdict, deque

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app import app as detector_app, health as detector_health

MAX_UPLOAD_MB = 4  # Vercel rejects request bodies over 4.5 MB
SCANS_PER_MINUTE = 30  # per visitor and per instance; inference is expensive

app = FastAPI(title="Framecheck (hosted)", docs_url=None, redoc_url=None, openapi_url=None)
recent: dict[str, deque] = defaultdict(deque)


@app.middleware("http")
async def limit(request: Request, call_next):
    if request.method == "POST":
        size = request.headers.get("content-length", "")
        if not size.isdigit() or int(size) > (MAX_UPLOAD_MB + 0.5) * 1024 * 1024:
            return JSONResponse({"detail": f"Maximum upload is {MAX_UPLOAD_MB} MB."}, status_code=413)
        # Vercel overwrites X-Forwarded-For with the visitor's address.
        visitor = request.headers.get("x-forwarded-for", "").split(",")[-1].strip() or "unknown"
        now = time.monotonic()
        hits = recent[visitor]
        while hits and now - hits[0] > 60:
            hits.popleft()
        if len(hits) >= SCANS_PER_MINUTE:
            return JSONResponse({"detail": "Too many scans. Wait a minute and try again."}, status_code=429)
        hits.append(now)
    return await call_next(request)


@app.get("/api/media/health")
def health():
    return {**detector_health(), "max_upload_mb": MAX_UPLOAD_MB}


app.mount("/api/media", detector_app)

# Load the models once, before the first request. Requests that arrive together would otherwise
# each load a copy, which took over 2 GB of memory when tested.
detector_health()
