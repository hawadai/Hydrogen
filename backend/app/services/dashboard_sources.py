"""Imports from permitted public feeds. News, advisories and blocklists are stored separately from incident
reports and are never counted as incidents."""
import html
import ipaddress
import json
import logging
import re
import socket
import time
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urljoin, urlsplit

import httpx
from defusedxml import ElementTree
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..models import utcnow
from ..models.dashboard import Brand, ExternalItem, ImportLog, ScamCategory, Source, SourceState
from ..utils.privacy import defang, keyed_hash
from .dashboard_core import bump

log = logging.getLogger("cybersaathi.sources")
AGENT = "CyberSaathiAwarenessBot/1.0"
MAX_BYTES = 30 * 1024 * 1024
RELEVANT = re.compile(
    r"\b(scam\w*|phishing|fraud\w*|cyber\s?(?:crime|fraud|attack|security|bureau)|hack(?:ed|er|ers|ing)?|otp|malware|ransomware"
    r"|data (?:breach|leak)|impersonat\w+|fake (?:job|payment|offer|link|website|sms|call|account)s?)\b"
    r"|साइबर|फिसिङ|ह्याक|ठगी|बैंकिङ कसुर|नक्कली", re.IGNORECASE)
AUTOMATIC = ("rss", "wpjson", "blocklist")
# These are read only when the source they stand in for could not be reached.
FALLBACKS = {"okh_rss_fraud": "okh_api_fraud", "nepalnews_rss_fraud": "nepalnews_api"}
# Phone numbers and e-mail addresses are removed from imported text.
PERSONAL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+|(?<!\d)(?:\+?977[\s-]?)?9[678]\d{8}(?!\d)")
# Brand names short enough to appear inside ordinary words need a dot or hyphen around them.
LOOKALIKE = {"esewa": "esewa", "khalti": "khalti", "connectips": "connectips", "fonepay": "fonepay", "imepay": "imepay",
             "ncell": r"(?:^|[.-])ncell(?:[.-]|$)", "daraz": r"(?:^|[.-])daraz(?:[.-]|$)|daraz-?nepal"}


class Blocked(Exception):
    pass


def check_url(url: str) -> None:
    """Only https to public addresses, so a configured source cannot reach internal services."""
    parts = urlsplit(url)
    if parts.scheme != "https" or not parts.hostname or parts.username:
        raise Blocked("Only https addresses are allowed.")
    try:
        infos = socket.getaddrinfo(parts.hostname, parts.port or 443, proto=socket.IPPROTO_TCP)
    except OSError:
        raise Blocked("The address could not be found.") from None
    if any(not ipaddress.ip_address(i[4][0]).is_global for i in infos):
        raise Blocked("The address points to a private network.")


def fetch(url: str, cache: dict | None = None) -> bytes | None:
    """Downloads a public file, retrying passing faults. None means the publisher says nothing changed."""
    for attempt in range(3):
        try:
            return _fetch_once(url, cache)
        except (httpx.TransportError, httpx.HTTPStatusError) as exc:
            passing = isinstance(exc, httpx.TransportError) or exc.response.status_code in (502, 503, 504)
            if attempt == 2 or not passing:
                raise
            time.sleep(1 + 2 * attempt)


def _fetch_once(url: str, cache: dict | None) -> bytes | None:
    headers = {"User-Agent": AGENT}
    if cache and cache.get("etag"):
        headers["If-None-Match"] = cache["etag"]
    if cache and cache.get("last_modified"):
        headers["If-Modified-Since"] = cache["last_modified"]
    with httpx.Client(headers=headers, timeout=20, follow_redirects=False) as client:
        for _ in range(4):
            check_url(url)
            with client.stream("GET", url) as response:
                if response.status_code == 304:
                    return None
                if response.is_redirect:
                    url = urljoin(url, response.headers["location"])
                    continue
                response.raise_for_status()
                body = bytearray()
                for chunk in response.iter_bytes():
                    body += chunk
                    if len(body) > MAX_BYTES:
                        raise Blocked("The file is too large.")
                if cache is not None:
                    cache["etag"] = (response.headers.get("etag") or "")[:200] or None
                    cache["last_modified"] = (response.headers.get("last-modified") or "")[:100] or None
                return bytes(body)
    raise Blocked("Too many redirects.")


def plain(value: str, limit: int) -> str:
    text = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", value or "")).split())
    return text if len(text) <= limit else text[: limit - 1].rsplit(" ", 1)[0] + "…"


def _date(value: str | None) -> datetime | None:
    if not value:
        return None
    for parse in (parsedate_to_datetime, lambda v: datetime.fromisoformat(v.replace("Z", "+00:00"))):
        try:
            moment = parse(value.strip())
            if moment.tzinfo:
                moment = moment.astimezone(timezone.utc).replace(tzinfo=None)
            return min(moment, utcnow())
        except (TypeError, ValueError, OverflowError):
            continue
    return None


def declare_prefixes(body: bytes) -> bytes:
    """Some publishers use tags such as media:thumbnail without declaring the prefix, which strict XML rejects."""
    for prefix in set(re.findall(rb"<([A-Za-z][A-Za-z0-9]*):", body)):
        if b"xmlns:" + prefix not in body:
            body = re.sub(rb"<(rss|feed)\b", rb'<\1 xmlns:' + prefix + b'="urn:x-' + prefix + b'"', body, count=1)
    return body


def parse_feed(body: bytes) -> list[dict]:
    """RSS 2.0 or Atom."""
    root = ElementTree.fromstring(declare_prefixes(body.lstrip()))
    local = lambda el: el.tag.rsplit("}", 1)[-1]
    out = []
    for node in root.iter():
        if local(node) not in ("item", "entry"):
            continue
        fields: dict[str, str] = {}
        for child in node:
            name = local(child)
            value = child.get("href") if name == "link" and child.get("href") else (child.text or "")
            fields.setdefault(name, value.strip())
        link = fields.get("link", "")
        title = plain(fields.get("title", ""), 300)
        if title and link.startswith(("https://", "http://")):
            out.append({"title": title, "url": link[:500], "excerpt": plain(fields.get("description") or fields.get("summary", ""), 280),
                        "published_at": _date(fields.get("pubDate") or fields.get("published") or fields.get("updated"))})
    return out


def parse_wordpress(body: bytes) -> list[dict]:
    """The posts list of a WordPress site's public JSON API."""
    try:
        rows = json.loads(body.lstrip(b"\xef\xbb\xbf \r\n\t"))
        if not isinstance(rows, list):
            raise ValueError
    except ValueError:
        raise Blocked("The reply is not the expected list of posts.") from None
    out = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        title = row.get("title")
        title = plain(str(title.get("rendered", "") if isinstance(title, dict) else title or ""), 300)
        link = str(row.get("link") or "")
        if title and link.startswith("https://"):
            out.append({"title": title, "url": link[:500], "excerpt": "", "published_at": _date(str(row.get("date_gmt") or ""))})
    return out


def keyword_map(db: Session) -> tuple[list, list]:
    categories = [(c.slug, json.loads(c.content).get("keywords", [])) for c in
                  db.scalars(select(ScamCategory).where(ScamCategory.active).order_by(ScamCategory.position))]
    brands = [(b.slug, json.loads(b.methods).get("keywords", [])) for b in db.scalars(select(Brand).where(Brand.active))]
    return categories, brands


def classify(text: str, table: list) -> str | None:
    """The entry whose keywords appear most; None when none do."""
    lower = text.lower()
    best, score = None, 0
    for slug, words in table:
        found = sum(bool(re.search(rf"(?<![a-z]){re.escape(w)}", lower)) for w in words)
        if found > score:
            best, score = slug, found
    return best


def store_items(db: Session, source: Source, items: list[dict], categories: list, brands: list) -> tuple[int, int]:
    """Inserts items not already imported from any source, matching on address or headline."""
    imported = skipped = 0
    for item in items:
        url_key = keyed_hash("url:" + item["url"].split("#")[0].rstrip("/").lower())
        title_key = keyed_hash("title:" + " ".join(re.findall(r"[\wऀ-ॿ]+", item["title"].lower())))
        if db.scalar(select(ExternalItem.id).where((ExternalItem.url_key == url_key) | (ExternalItem.title_key == title_key)).limit(1)):
            skipped += 1
            continue
        text = f"{item['title']} {item.get('excerpt', '')}"
        db.add(ExternalItem(
            source_id=source.id, url=item["url"], url_key=url_key, title_key=title_key, title=item["title"],
            excerpt=item.get("excerpt", "")[:400], kind=item.get("kind", source.kind),
            category=item.get("category") or classify(text, categories) or "other", brand=item.get("brand") or classify(text, brands),
            published_at=item.get("published_at"),
        ))
        db.flush()
        imported += 1
    return imported, skipped


def collect(source: Source, cache: dict | None = None) -> tuple[list[dict], int, int]:
    """The relevant items, how many were read, and how many were left out as unrelated."""
    body = fetch(source.url, cache)
    if body is None:
        return [], 0, 0
    if source.method in ("rss", "wpjson"):
        items = (parse_feed if source.method == "rss" else parse_wordpress)(body)
        if not items:
            raise Blocked("The feed has no readable entries.")
        kept = [{**i, "title": PERSONAL.sub("[removed]", i["title"]), "excerpt": PERSONAL.sub("[removed]", i["excerpt"])}
                for i in items if RELEVANT.search(f"{i['title']} {i['excerpt']}")]
        return kept, len(items), len(items) - len(kept)
    hosts = [line.split()[-1].lower() for line in body.decode("utf-8", "ignore").splitlines() if line and line[0] != "#"]
    found = []
    for brand, pattern in LOOKALIKE.items():
        regex = re.compile(pattern)
        for host in [h for h in hosts if regex.search(h)][:40]:
            shown = defang(host)
            found.append({"title": f"Listed phishing domain resembling a brand: {shown}", "url": f"{source.website}#{shown}",
                          "excerpt": "Reported as active by the PhishDestroy blocklist. Do not visit it.", "brand": brand,
                          "category": "phishing", "published_at": None})
    return found, len(found), 0


def sync(db: Session, source: Source) -> bool:
    now = utcnow()
    source.last_attempt_at = now
    state = db.get(SourceState, source.id)
    cache = {"etag": state.etag, "last_modified": state.last_modified} if state else {}
    try:
        items, fetched, filtered = collect(source, cache)
        categories, brands = keyword_map(db)
        # blocklist entries share one page address, so the fragment is what tells them apart
        if source.method == "blocklist":
            imported = skipped = 0
            for item in items:
                key = keyed_hash("url:" + item["url"])
                if db.scalar(select(ExternalItem.id).where(ExternalItem.url_key == key)):
                    skipped += 1
                    continue
                db.add(ExternalItem(source_id=source.id, url=source.website, url_key=key, title_key=key, title=item["title"],
                                    excerpt=item["excerpt"], kind=source.kind, category=item["category"], brand=item["brand"]))
                imported += 1
        else:
            imported, skipped = store_items(db, source, items, categories, brands)
    except Exception as exc:  # any failure is recorded and retried later
        db.rollback()
        source = db.get(Source, source.id)
        reason = str(exc) if isinstance(exc, Blocked) else type(exc).__name__
        if isinstance(exc, httpx.HTTPStatusError):
            reason = f"The site answered {exc.response.status_code}."
        source.last_attempt_at, source.status, source.error = now, "connection_failed", reason[:300]
        source.failures_in_row += 1
        source.failed_imports += 1
        wait = min(source.interval_minutes * 2 ** (source.failures_in_row - 1), 1440)  # back off, at most a day
        source.next_due_at = now + timedelta(minutes=wait)
        db.add(ImportLog(source_id=source.id, ok=False, error=reason[:300]))
        db.commit()
        log.warning("source %s failed: %s", source.id, reason)
        return False
    state = state or SourceState(source_id=source.id)
    state.fetched, state.filtered, state.duplicates = fetched, filtered, skipped
    state.etag, state.last_modified = cache.get("etag"), cache.get("last_modified")
    db.add(state)
    source.status, source.error, source.failures_in_row = "connected", None, 0
    source.last_success_at = now
    source.next_due_at = now + timedelta(minutes=source.interval_minutes)
    source.records_imported += imported
    db.add(ImportLog(source_id=source.id, ok=True, imported=imported, skipped=skipped))
    bump(db)
    db.commit()
    return True


def sync_due(db: Session, budget_seconds: float = 240) -> dict:
    """Runs every enabled source whose time has come, stand-ins last and only when needed."""
    from . import dashboard_news

    started, done, failed = time.monotonic(), 0, 0
    # a few minutes' slack so a schedule that fires early still picks a source up
    soon = utcnow() + timedelta(minutes=16)
    rows = db.scalars(select(Source).where(Source.enabled, Source.method.in_(AUTOMATIC))).all()
    due = [s.id for s in sorted(rows, key=lambda s: s.id in FALLBACKS) if s.next_due_at is None or s.next_due_at <= soon]
    for source_id in due:
        if time.monotonic() - started > budget_seconds:
            break
        primary = db.get(Source, FALLBACKS[source_id]) if source_id in FALLBACKS else None
        if primary and primary.enabled and primary.status != "connection_failed":
            row = db.get(Source, source_id)
            row.status, row.error = "standby", None
            db.commit()
            continue
        if sync(db, db.get(Source, source_id)):
            done += 1
        else:
            failed += 1
    dashboard_news.annotate(db)
    db.execute(delete(ExternalItem).where(ExternalItem.imported_at < utcnow() - timedelta(days=365)))
    db.execute(delete(ImportLog).where(ImportLog.at < utcnow() - timedelta(days=90)))
    db.commit()
    return {"ok": done, "failed": failed}
