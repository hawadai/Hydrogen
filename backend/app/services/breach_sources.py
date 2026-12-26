"""Extra email-breach sources, ported from the LeakLens widget. All free, no keys.

Only breach names and data categories are passed on: never raw replies, sample records or passwords.
The address is used for the request and is not stored or logged. A reply we do not understand is a
failure, never "no match".
"""
import hashlib
import logging
import time

import httpx

logging.getLogger("httpx").setLevel(logging.WARNING)  # one source takes the address in its URL: never log it

LABELS = {"email": "Email address", "pass": "Password", "ip": "IP address", "nick": "Username",
          "birth": "Date of birth", "ssn_preview": "Partial SSN", "ssn": "SSN", "driver_id": "Driver's license",
          "phone": "Phone number"}
_info = {"ready": False, "until": 0.0}


class SourceError(Exception):
    def __init__(self, status: int = 502) -> None:
        super().__init__(status)
        self.status = status


def _json(method: str, url: str, timeout: float = 12.0, **kwargs):
    try:
        response = httpx.request(method, url, timeout=timeout, follow_redirects=False,
                                 headers={"User-Agent": "CyberSaathi", "Accept": "application/json"}, **kwargs)
        if response.status_code != 200:
            raise SourceError(429 if response.status_code == 429 else 502)
        return response.json()
    except (httpx.HTTPError, ValueError):
        raise SourceError from None


def _require(ok: bool) -> None:
    if not ok:
        raise SourceError


def _text(value) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _count(value) -> bool:
    return type(value) is int and value >= 0


def _label(kind: str) -> str:
    return LABELS.get(kind) or kind.split(".")[-1].replace("_", " ").capitalize()


def leakcheck(email: str) -> dict:
    # Only the first 24 characters of a hash are sent, not the address.
    prefix = hashlib.sha256(email.lower().encode()).hexdigest()[:24]
    data = _json("GET", "https://leakcheck.io/api/public", params={"check": prefix})
    if data.get("success") is False and data.get("error") == "Not found":
        return {"rows": []}
    sources = data.get("sources")
    _require(data.get("success") is True and isinstance(sources, list) and bool(sources)
             and all(_text(s.get("name")) for s in sources))
    fields = data.get("fields")
    return {"rows": [{"name": s["name"], "date": str(s.get("date") or "")} for s in sources],
            "fields": [_label(f) for f in fields if _text(f)] if isinstance(fields, list) else []}


def orelys(email: str) -> dict:
    data = _json("POST", "https://api.orelys.io/v1/breaches/check", timeout=55.0, json={"email": email})
    items, hidden = data.get("breaches"), data.get("hidden")
    _require(isinstance(items, list) and data.get("count") == len(items) and _count(hidden)
             and data.get("found") == (len(items) + hidden > 0))
    rows = []
    for item in items:
        kinds = item.get("found_types")
        _require(_text(item.get("name")) and isinstance(kinds, list) and all(_text(k) for k in kinds))
        rows.append({"name": item["name"], "date": str(item.get("breach_date") or "")[:10],
                     "data": [_label(k) for k in kinds], "unverified": item.get("unverified") is True,
                     "details": item["summary"] if _text(item.get("summary")) else ""})
    return {"rows": rows, "hidden": hidden}


def projectdiscovery(email: str) -> dict:
    data = _json("GET", "https://api.projectdiscovery.io/v1/leaks/stats/email", params={"email": email})
    # The reply also holds sample records and addresses of pages. Only the three counts are read.
    counts = [data["leak_user_count"][0]["user"], data["leak_devices_count"][0]["devices"],
              data["combolist_exposure"][0]["combolist_exposure"]]
    _require(all(_count(n) for n in counts))
    return {"rows": [], "flagged": sum(counts) > 0}


def _infosearch(email: str) -> dict:
    data = _json("GET", "https://api.infosearch.io/v1/public/check", timeout=6.5, params={"query": email})
    found = data.get("data", data)
    _require(not data.get("error") and data.get("success") is not False and isinstance(found.get("compromised"), bool))
    return {"rows": [], "flagged": found["compromised"]}


def infosearch(email: str) -> dict:
    """This service is often offline, so it is tried with a sample address before a real one is sent."""
    if _info["until"] <= time.monotonic():
        try:
            _infosearch("availability-check@example.com")
            _info["ready"] = True
        except (SourceError, AttributeError):
            _info["ready"] = False
        _info["until"] = time.monotonic() + 300
    if not _info["ready"]:
        return {"rows": [], "skipped": True}
    return _infosearch(email)


SOURCES = {"leakcheck": leakcheck, "orelys": orelys, "projectdiscovery": projectdiscovery, "infosearch": infosearch}


def check(source: str, email: str) -> dict:
    try:
        return SOURCES[source](email)
    except (AttributeError, KeyError, IndexError, TypeError):  # the reply did not have the expected shape
        raise SourceError from None
