"""The removal provider registry: a JSON file, checked before use and mirrored into the database."""
import json
import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models.cleanup import RemovalProvider

DEFAULT_FILE = Path(__file__).resolve().parent.parent / "data" / "removal_providers.json"

# A link is only ever shown when its site is on this list, whatever the file says.
TRUSTED_HOSTS = {
    "haveibeenpwned.com", "support.google.com", "myactivity.google.com", "search.google.com", "www.bing.com",
    "www.microsoft.com", "www.spokeo.com", "www.intelius.com", "suppression.peopleconnect.us", "www.whitepages.com",
    "www.beenverified.com", "www.truepeoplesearch.com", "www.fastpeoplesearch.com", "privacy.ca.gov",
    "justdeleteme.xyz", "eur-lex.europa.eu",
}


def trusted(url: str | None) -> bool:
    if url is None:
        return True
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.hostname in TRUSTED_HOSTS and parts.username is None and parts.port is None


@lru_cache(maxsize=1)
def providers() -> dict[str, dict]:
    path = Path(os.getenv("CLEANUP_PROVIDERS_FILE") or DEFAULT_FILE)
    entries = json.loads(path.read_text(encoding="utf-8"))["providers"]
    return {p["id"]: p for p in entries if trusted(p["website"]) and trusted(p["removal_url"])}


def localised(lang: str) -> list[dict]:
    return [{**p, "steps": p["steps"].get(lang) or p["steps"]["en"],
             "verification": p["verification"].get(lang) or p["verification"]["en"]} for p in providers().values()]


def sync(db: Session) -> None:
    listed = providers()
    for row in db.query(RemovalProvider).all():
        row.active = row.id in listed
    for p in listed.values():
        db.merge(RemovalProvider(id=p["id"], name=p["name"], kind=p["kind"], website=p["website"],
                                 removal_url=p["removal_url"], method=p["method"], active=True))
    try:
        db.commit()
    except IntegrityError:  # another instance starting at the same moment wrote them first
        db.rollback()
