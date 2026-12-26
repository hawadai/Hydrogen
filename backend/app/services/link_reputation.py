"""Free online checks for the link scanner. Only Google Safe Browsing needs a key, and it is skipped without one.

Only the website name is sent out, never the path or query of a link, and the submitted page is never
opened. Google gets the first four bytes of scrambled versions of the address, from which it cannot be read back. A service that fails or times out is "unavailable", never "not listed".
"""
import base64
import hashlib
import ipaddress
import re
import struct
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from threading import Lock
from urllib.parse import quote, unquote, urlsplit

import httpx

from ..config import settings

TIMEOUT = 6.0
DEADLINE = 8.0
HOST_RE = re.compile(r"(?=.{4,253}$)(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z][a-z0-9-]{1,62}")
PLAIN_DNS = "https://cloudflare-dns.com/dns-query"
FILTERS = {"Cloudflare Security": "https://security.cloudflare-dns.com/dns-query",
           "Quad9": "https://dns.quad9.net/dns-query",
           "CleanBrowsing": "https://doh.cleanbrowsing.org/doh/security-filter/",
           "Control D": "https://freedns.controld.com/p1"}
OPENPHISH = "https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt"
CERT_PL = "https://hole.cert.pl/domains/v2/domains.txt"
SAFE_BROWSING = "https://safebrowsing.googleapis.com/v5/hashes:search"
MAX_FEED = 20 * 1024 * 1024
_feeds: dict[str, tuple[frozenset[str], float]] = {}
_feed_locks = {OPENPHISH: Lock(), CERT_PL: Lock()}


def hostname(host: str) -> str | None:
    """The host as plain ASCII, or None for addresses and anything that is not a public website name."""
    try:
        ascii_host = host.rstrip(".").encode("idna").decode("ascii").lower()
        ipaddress.ip_address(ascii_host)
        return None
    except UnicodeError:
        return None
    except ValueError:
        return ascii_host if HOST_RE.fullmatch(ascii_host) else None


def _get(url: str, **kwargs) -> httpx.Response:
    headers = {"User-Agent": "CyberSaathi", **kwargs.pop("headers", {})}
    # Quad9 only answers over HTTP/2.
    with httpx.Client(http2=True, timeout=TIMEOUT, follow_redirects=kwargs.pop("follow", False), max_redirects=3) as client:
        return client.get(url, headers=headers, **kwargs)


def _json(url: str, **kwargs):
    response = _get(url, **kwargs)
    response.raise_for_status()
    return response.json()


def dns(server: str, host: str) -> tuple[int, list[str]]:
    """One DNS-over-HTTPS question: (result code, IPv4 addresses)."""
    name = b"".join(bytes([len(part)]) + part.encode() for part in host.split(".")) + b"\0"
    query = struct.pack(">6H", 0, 0x0100, 1, 0, 0, 0) + name + struct.pack(">2H", 1, 1)
    response = _get(server, params={"dns": base64.urlsafe_b64encode(query).rstrip(b"=").decode()},
                    headers={"Accept": "application/dns-message"})
    response.raise_for_status()
    data = response.content

    def skip(at: int) -> int:
        while data[at] and data[at] & 0xC0 != 0xC0:
            at += data[at] + 1
        return at + (2 if data[at] else 1)

    code, answers = data[3] & 15, struct.unpack(">H", data[6:8])[0]
    if code not in (0, 3):
        raise ValueError("DNS server error")
    at, found = skip(12) + 4, []
    for _ in range(answers):
        at = skip(at)
        kind, _, _, size = struct.unpack(">HHIH", data[at:at + 10])
        at += 10
        if kind == 1 and size == 4:
            found.append(".".join(map(str, data[at:at + 4])))
        at += size
    return code, found


def _blocked(server: str, host: str) -> bool:
    code, addresses = dns(server, host)
    if addresses and all(a == "0.0.0.0" for a in addresses):
        return True
    if code != 3:
        return False
    # "No such name" from a filter means blocked only if an ordinary resolver does find the name.
    plain_code, plain = dns(PLAIN_DNS, host)
    return plain_code == 0 and bool(plain)


def _destroy(host: str) -> bool:
    threat = _json("https://api.destroy.tools/v1/check", params={"domain": host})["threat"]
    if not isinstance(threat, bool):
        raise ValueError("unexpected reply")
    return threat


def _sinking_yachts(host: str) -> bool:
    listed = _json(f"https://phish.sinking.yachts/v2/check/{host}", headers={"X-Identity": "CyberSaathi"})
    if not isinstance(listed, bool):
        raise ValueError("unexpected reply")
    return listed


def _fishfish(host: str) -> bool:
    response = _get(f"https://api.fishfish.gg/v1/domains/{host}")
    if response.status_code == 404:
        return False
    response.raise_for_status()
    return response.json()["category"] in ("phishing", "malware")


def _same_page(listed_url: str, host: str, path: str) -> bool:
    """This exact page, or the whole site. One bad page on a shared site must not flag all of it."""
    try:
        parts = urlsplit(listed_url.strip())
        listed_path = parts.path.rstrip("/")
        return (parts.hostname or "").lower() == host and listed_path in ("", path.rstrip("/"))
    except ValueError:
        return False


def _feed(url: str) -> frozenset[str]:
    """A public list, downloaded whole and kept for an hour, so nothing about the link is sent."""
    with _feed_locks[url]:
        lines, until = _feeds.get(url, (frozenset(), 0.0))
        if until <= time.monotonic():
            response = _get(url)
            response.raise_for_status()
            if len(response.content) > MAX_FEED:
                raise ValueError("the list is too large")
            lines = frozenset(line.strip().lower() if url == CERT_PL else line.strip() for line in response.text.splitlines() if "." in line)
            if not lines:
                raise ValueError("empty list")
            _feeds[url] = lines, time.monotonic() + 3600
        return lines


def _openphish(host: str, path: str) -> bool:
    return any(_same_page(url, host, path) for url in _feed(OPENPHISH))


def _cert_pl(host: str) -> bool:
    """CERT Polska lists whole websites, so a name under a listed one counts too."""
    listed, parts = _feed(CERT_PL), host.split(".")
    return any(".".join(parts[i:]) in listed for i in range(len(parts) - 1))


def expressions(host: str, domain: str, path: str) -> list[str]:
    """Every "website/path" that Google may have listed for this link: the page, its folders, and the wider website."""
    for _ in range(5):
        if (plain := unquote(path)) == path:
            break
        path = plain
    kept: list[str] = []
    for part in path.split("/"):
        if part == "..":
            del kept[-1:]
        elif part not in ("", "."):
            kept.append(quote(part, safe="!$&'()*+,;=:@~\"<>[]\\^`{|}-._"))
    page = "/" + "/".join(kept) + ("/" if kept and path.endswith("/") else "")
    folders = ["/" + "".join(f"{part}/" for part in kept[:i]) for i in range(min(len(kept), 4))]
    extra = host.removesuffix(domain).strip(".").split(".") if host != domain else []
    names = [host, domain, *(".".join([*extra[-i:], domain]) for i in range(1, min(len(extra), 3) + 1))]
    return [name + one for name in dict.fromkeys(names) for one in dict.fromkeys([page, *folders, "/"])]


def _google(host: str, domain: str, path: str) -> bool:
    hashes = {hashlib.sha256(text.encode()).digest() for text in expressions(host, domain, path)}
    response = _get(SAFE_BROWSING, params={"hashPrefixes": [base64.b64encode(h[:4]).decode() for h in hashes], "alt": "json"},
                    headers={"x-goog-api-key": settings.safe_browsing_key})
    response.raise_for_status()
    for entry in response.json().get("fullHashes", []):
        if base64.b64decode(entry["fullHash"]) in hashes and any(
                detail.get("threatType") in ("MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE") and not detail.get("attributes")
                for detail in entry.get("fullHashDetails", [])):
            return True
    return False


def _age_days(domain: str) -> int:
    """Days since the domain was registered, from the public registry. Many country endings do not say."""
    response = _get(f"https://rdap.org/domain/{domain}", follow=True, headers={"Accept": "application/rdap+json"})
    response.raise_for_status()
    date = next(e["eventDate"] for e in response.json()["events"] if e["eventAction"] == "registration")
    registered = datetime.fromisoformat(date.replace("Z", "+00:00"))
    if registered.tzinfo is None:
        registered = registered.replace(tzinfo=timezone.utc)
    return max((datetime.now(timezone.utc) - registered).days, 0)


AGE, EXISTS = "age", "exists"  # the two questions that are not about a scam list
GOOGLE = "Google Safe Browsing"
SERVICES = (*((GOOGLE,) if settings.safe_browsing_key else ()), *FILTERS, "PhishDestroy (live)", "Sinking Yachts", "FishFish",
            "OpenPhish", "CERT Polska")


def ask(host: str, domain: str, path: str):
    """Asks every service at once and yields (name, answer, milliseconds) as each one replies.
    No answer in time is None. `host` and `domain` must come from hostname()."""
    checks = {name: (lambda server=server: _blocked(server, host)) for name, server in FILTERS.items()}
    checks.update({"PhishDestroy (live)": lambda: _destroy(host), "Sinking Yachts": lambda: _sinking_yachts(host),
                   "FishFish": lambda: _fishfish(host), "OpenPhish": lambda: _openphish(host, path),
                   "CERT Polska": lambda: _cert_pl(host),
                   AGE: lambda: _age_days(domain), EXISTS: lambda: dns(PLAIN_DNS, host)[0] == 0})
    if GOOGLE in SERVICES:
        checks[GOOGLE] = lambda: _google(host, domain, path)
    pool, started = ThreadPoolExecutor(max_workers=len(checks)), time.monotonic()
    try:
        waiting = {pool.submit(run): name for name, run in checks.items()}
        try:
            for future in as_completed(list(waiting), timeout=DEADLINE):
                answer = None if future.exception() else future.result()
                yield waiting.pop(future), answer, round((time.monotonic() - started) * 1000)
        except TimeoutError:
            pass
        for name in waiting.values():
            yield name, None, None
    finally:
        pool.shutdown(wait=False, cancel_futures=True)


def state_of(listed: bool | None) -> str:
    return "unavailable" if listed is None else "listed" if listed else "not_listed"


def collect(answers: dict) -> dict:
    """The shape used in scan results, from {name: (answer, milliseconds)}."""
    return {"sources": [{"source": name, "state": state_of(answers[name][0]), "ms": answers[name][1]} for name in SERVICES],
            "age_days": answers[AGE][0], "exists": answers[EXISTS][0]}


def check(host: str, domain: str, path: str) -> dict:
    return collect({name: (answer, ms) for name, answer, ms in ask(host, domain, path)})
