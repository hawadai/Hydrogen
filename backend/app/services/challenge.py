"""Spam protection for the report form: a small proof-of-work, plus Cloudflare Turnstile when keys are set."""
import hashlib
import hmac
import os
import secrets
import time

import httpx

from ..config import settings

DIFFICULTY = 14  # leading zero bits: about a second of work in a browser
LIFETIME = 900
_used: dict[str, float] = {}


def _sign(value: str) -> str:
    return hmac.new(settings.hash_key, value.encode(), hashlib.sha256).hexdigest()


def issue() -> dict:
    expires = int(time.time()) + LIFETIME
    token = f"{secrets.token_hex(12)}.{expires}"
    return {"token": f"{token}.{_sign(token)}", "difficulty": DIFFICULTY,
            "turnstile_site_key": os.getenv("TURNSTILE_SITE_KEY") if os.getenv("TURNSTILE_SECRET_KEY") else None}


def solved(token: str, nonce: str) -> bool:
    digest = hashlib.sha256(f"{token}:{nonce}".encode()).digest()
    return int.from_bytes(digest[:4], "big") >> (32 - DIFFICULTY) == 0


def verify(token: str, nonce: str, turnstile: str = "", ip: str = "") -> bool:
    try:
        salt, expires, signature = token.split(".")
        fresh = int(expires) > time.time()
    except ValueError:
        return False
    if not (fresh and hmac.compare_digest(signature, _sign(f"{salt}.{expires}")) and solved(token, nonce)):
        return False
    now = time.time()
    for old in [k for k, until in _used.items() if until < now]:
        _used.pop(old, None)
    if token in _used:
        return False
    _used[token] = int(expires)
    secret = os.getenv("TURNSTILE_SECRET_KEY")
    if not secret:
        return True
    try:
        reply = httpx.post("https://challenges.cloudflare.com/turnstile/v0/siteverify",
                           data={"secret": secret, "response": turnstile, "remoteip": ip}, timeout=8)
        return bool(reply.json().get("success"))
    except (httpx.HTTPError, ValueError):
        return False
