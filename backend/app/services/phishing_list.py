"""Known phishing addresses from Phishing.Database (MIT licence).

fetch_phishing_list.py saves a copy of the public list when the app is built. A submitted address is
only compared with that local copy: it is never sent anywhere.
"""
import gzip
import logging
import os
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

log = logging.getLogger("cybersaathi.phishing_list")

PATH = Path(os.getenv("PHISHING_LIST_PATH") or Path(__file__).resolve().parent.parent / "data" / "phishing_list.txt.gz")


def link_key(host: str, path: str, query: str) -> str:
    return f"{host.lower().removeprefix('www.')}{path}{'?' + query if query else ''}".rstrip("/")


def save(domains: list[str], links: list[str], date: str) -> None:
    partial = PATH.with_name(PATH.name + ".part")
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
    partial.replace(PATH)


@lru_cache(maxsize=1)
def snapshot() -> tuple[str, frozenset[str], frozenset[str]]:
    """(date saved, domains, links). Empty when no copy was saved."""
    domains, links = set(), set()
    try:
        with gzip.open(PATH, "rt", encoding="utf-8") as source:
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
