"""Known phishing addresses from Phishing.Database (MIT licence).

fetch_phishing_list.py saves a copy of the public list when the app is built. A submitted address is
only compared with that local copy: it is never sent anywhere.
"""
import gzip
import logging
import os
import tempfile
import time
from datetime import date as today
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

import httpx

log = logging.getLogger("cybersaathi.phishing_list")

PATH = Path(os.getenv("PHISHING_LIST_PATH") or Path(__file__).resolve().parent.parent / "data" / "phishing_list.txt.gz")
# Daily refreshes go to a writable folder (a hosted filesystem is otherwise read-only).
RUNTIME = None if os.getenv("PHISHING_LIST_PATH") else (
    Path(tempfile.gettempdir()) / "cybersaathi" if os.getenv("VERCEL") else Path(__file__).resolve().parents[2] / "data"
) / "lists" / "phishing_list.txt.gz"
SOURCE = "https://phish.co.za/latest/"  # fixed address
MAX_BYTES = 60 * 1024 * 1024
DEADLINE_SECONDS = 600


def link_key(host: str, path: str, query: str) -> str:
    return f"{host.lower().removeprefix('www.')}{path}{'?' + query if query else ''}".rstrip("/")


def save(domains: list[str], links: list[str], date: str, path: Path | None = None) -> None:
    target = path or PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_name(target.name + ".part")
    with gzip.open(partial, "wt", encoding="utf-8") as out:
        out.write(f"{date}\n")
        for line in domains:
            host = line.strip().lower()
            if host and not host.startswith("#"):
                out.write(f"d {host}\n")
        for line in links:
            try:
                parts = urlsplit(line.strip())
                if parts.hostname:
                    out.write(f"l {link_key(parts.hostname, parts.path, parts.query)}\n")
            except ValueError:
                continue
    partial.replace(target)


@lru_cache(maxsize=1)
def snapshot() -> tuple[str, frozenset[str], frozenset[str]]:
    """(date saved, domains, links). Empty when no copy was saved."""
    domains, links = set(), set()
    saved = [p for p in (PATH, RUNTIME) if p and p.is_file()]
    try:
        with gzip.open(max(saved, key=lambda p: p.stat().st_mtime, default=PATH), "rt", encoding="utf-8") as source:
            date = source.readline().strip()
            for line in source:
                (domains if line[0] == "d" else links).add(line[2:].rstrip("\n"))
    except (OSError, EOFError, UnicodeError, IndexError):
        log.warning("No phishing list saved; link checks run without it")
        return "", frozenset(), frozenset()
    return date, frozenset(domains), frozenset(links)


def status(host: str, path: str, query: str) -> str:
    """'listed', 'not_listed' or 'unavailable'."""
    _, domains, links = snapshot()
    if not (domains or links):
        return "unavailable"
    bare = host.removeprefix("www.")
    if host in domains or bare in domains or f"www.{bare}" in domains or link_key(host, path, query) in links:
        return "listed"
    return "not_listed"


def _download(name: str) -> list[str]:
    started, body = time.monotonic(), bytearray()
    with httpx.stream("GET", SOURCE + name, timeout=60, follow_redirects=True) as response:
        response.raise_for_status()
        for chunk in response.iter_bytes():
            body += chunk
            if len(body) > MAX_BYTES or time.monotonic() - started > DEADLINE_SECONDS:
                raise ValueError(f"{name} is too large or too slow")
    return body.decode("utf-8", "replace").splitlines()


def refresh(path: Path | None = None) -> tuple[int, int]:
    """Downloads a new copy. Raises on failure and leaves the previous copy in place."""
    domains, links = _download("phishing-domains-ACTIVE.txt"), _download("phishing-links-ACTIVE.txt")
    if len(domains) < 1000 or len(links) < 1000:
        raise ValueError("the downloaded list is unexpectedly short")
    save(domains, links, today.today().isoformat(), path or RUNTIME or PATH)
    snapshot.cache_clear()
    return len(domains), len(links)
