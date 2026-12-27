"""Rate limiting, request-size limits and security headers."""
import time
from collections import defaultdict, deque

from fastapi import Request
from fastapi.responses import JSONResponse

from ..config import settings

MAX_BODY = 9 * 1024 * 1024       # image uploads (8 MB) plus multipart overhead
MAX_JSON_BODY = 128 * 1024
MAX_EML_BODY = 3 * 1024 * 1024    # a 2 MB email file plus multipart overhead
PHOTO_AI = ("/api/photo/locate", "/api/photo/profile", "/api/photo/risks", "/api/photo/opinion")
UPLOAD_LIMITS = {"/api/scan/media": MAX_BODY, "/api/scan/qr/image": MAX_BODY, "/api/scan/email/file": MAX_EML_BODY,
                 "/api/scan/screenshot": 5 * 1024 * 1024, **dict.fromkeys(PHOTO_AI, 4 * 1024 * 1024),
                 "/api/dashboard/report": 4 * 1024 * 1024, "/api/assistant/check": 5 * 1024 * 1024,
                 "/api/assistant/listen": 3 * 1024 * 1024}
WINDOW = 60.0


class RateLimiter:
    """In-memory sliding window. Per process: use a shared store if you run several."""

    def __init__(self) -> None:
        self.hits: dict[str, deque] = defaultdict(deque)

    def allow(self, key: str, limit: int, window: float = WINDOW) -> bool:
        now = time.monotonic()
        if len(self.hits) > 10_000:
            self.hits.clear()
        queue = self.hits[key]
        while queue and now - queue[0] > window:
            queue.popleft()
        if len(queue) >= limit:
            return False
        queue.append(now)
        return True


limiter = RateLimiter()


def client_ip(request: Request) -> str:
    if settings.trust_proxy:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            # Count from the right: entries added by our proxies are reliable, earlier ones can be forged.
            hops = [part.strip() for part in forwarded.split(",")]
            return hops[-min(settings.trust_proxy, len(hops))]
    return request.client.host if request.client else "unknown"


def error(status: int, code: str, message: str, headers: dict | None = None) -> JSONResponse:
    return JSONResponse({"success": False, "error": {"code": code, "message": message}}, status_code=status, headers=headers)


async def security_middleware(request: Request, call_next):
    path = request.url.path
    if request.method in ("POST", "PUT", "PATCH"):
        limit_bytes = UPLOAD_LIMITS.get(path, MAX_JSON_BODY)
        length = request.headers.get("content-length")
        if length is None or not length.isdigit():
            return error(411, "LENGTH_REQUIRED", "A Content-Length header is required.")
        if int(length) > limit_bytes:
            return error(413, "PAYLOAD_TOO_LARGE", "The request is too large.")

    if request.method != "OPTIONS" and path.startswith("/api/") and path != "/api/health":
        ip = client_ip(request)
        if path == "/api/reports" and request.method == "POST":
            allowed = limiter.allow(f"report:{ip}", 5, 600)
        elif path == "/api/cleanup/workspace" and request.method == "POST":
            allowed = limiter.allow(f"workspace:{ip}", 5, 600)
        elif path in ("/api/dashboard/report", "/api/dashboard/corrections", "/api/dashboard/subscribe") and request.method == "POST":
            allowed = limiter.allow(f"{path}:{ip}", 5, 600)
        elif path in ("/api/admin/login", "/api/admin/setup", "/api/admin/password"):
            allowed = limiter.allow(f"login:{ip}", 10, 600)
        elif path.startswith(("/api/dashboard/", "/api/admin/", "/api/desk/")):
            allowed = limiter.allow(f"dashboard:{ip}", 240)
        elif path.startswith("/api/cleanup/"):
            allowed = limiter.allow(f"cleanup:{ip}", 90)
        elif path.startswith("/api/breach/"):
            allowed = limiter.allow(f"breach:{ip}", 25)  # a ticket and four sources per check
        elif path.startswith("/api/plans/family"):
            allowed = limiter.allow(f"family:{ip}", 60, 600)  # apart from orders, so adding people never blocks a payment
        elif path.startswith("/api/plans/") and request.method == "POST":
            allowed = limiter.allow(f"plans:{ip}", 20, 600)
        elif path.startswith("/api/assistant/") and request.method != "GET":
            allowed = limiter.allow(f"assistant:{ip}", 60)  # a shared address; each plan has its own, lower pause as well
        elif path in PHOTO_AI:
            allowed = limiter.allow(f"locate:{ip}", 30, 600)  # each one uses the shared free allowance
        elif path == "/api/photo/address":
            allowed = limiter.allow(f"address:{ip}", 10)
        elif path.startswith("/api/scan/"):
            allowed = limiter.allow(f"scan:{ip}", 30)
        else:
            allowed = limiter.allow(f"read:{ip}", 120)
        if not allowed:
            return error(429, "RATE_LIMITED", "Too many requests. Please wait a minute and try again.", {"Retry-After": "60"})

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    if settings.environment == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response
