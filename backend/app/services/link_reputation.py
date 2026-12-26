"""Free online checks for the link scanner. No API keys.

Only the website name is sent out, never the path or query of a link, and the submitted page is never
opened. A service that fails or times out is "unavailable", never "not listed".
"""
import base64
import ipaddress
import re
import struct
import time
from concurrent.futures import ThreadPoolExecutor, wait
from datetime import datetime, timezone
from urllib.parse import urlsplit

import httpx

TIMEOUT = 6.0
DEADLINE = 8.0
HOST_RE = re.compile(r"(?=.{4,253}$)(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z][a-z0-9-]{1,62}")
PLAIN_DNS = "https://cloudflare-dns.com/dns-query"
FILTERS = {"Cloudflare Security": "https://security.cloudflare-dns.com/dns-query",
           "Quad9": "https://dns.quad9.net/dns-query",
           "CleanBrowsing": "https://doh.cleanbrowsing.org/doh/security-filter/"}
OPENPHISH = "https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt"
_feed = {"urls": frozenset(), "until": 0.0}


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


def _phishstats(host: str, path: str) -> bool:
    rows = _json("https://api.phishstats.info/api/phishing", params={"_where": f"(url,like,~{host}~)", "_size": "20"})
    if not isinstance(rows, list):
        raise ValueError("unexpected reply")
    return any(_same_page(str(row.get("url", "")), host, path) for row in rows)


def _openphish(host: str, path: str) -> bool:
    # The whole public feed is downloaded, so nothing about the link is sent.
    if _feed["until"] <= time.monotonic():
        response = _get(OPENPHISH)
        response.raise_for_status()
        urls = frozenset(line for line in response.text.splitlines() if line.startswith("http"))
        if not urls:
            raise ValueError("empty feed")
        _feed.update(urls=urls, until=time.monotonic() + 3600)
    return any(_same_page(url, host, path) for url in _feed["urls"])


def _age_days(domain: str) -> int:
    """Days since the domain was registered, from the public registry. Many country endings do not say."""
    response = _get(f"https://rdap.org/domain/{domain}", follow=True, headers={"Accept": "application/rdap+json"})
    response.raise_for_status()
    date = next(e["eventDate"] for e in response.json()["events"] if e["eventAction"] == "registration")
    registered = datetime.fromisoformat(date.replace("Z", "+00:00"))
    if registered.tzinfo is None:
        registered = registered.replace(tzinfo=timezone.utc)
    return max((datetime.now(timezone.utc) - registered).days, 0)


def check(host: str, domain: str, path: str) -> dict:
    """Asks every service at once. `host` and `domain` must come from hostname()."""
    checks = {name: (lambda server=server: _blocked(server, host)) for name, server in FILTERS.items()}
    checks.update({"PhishDestroy (live)": lambda: _destroy(host), "Sinking Yachts": lambda: _sinking_yachts(host),
                   "FishFish": lambda: _fishfish(host), "PhishStats": lambda: _phishstats(host, path),
                   "OpenPhish": lambda: _openphish(host, path)})
    pool = ThreadPoolExecutor(max_workers=len(checks) + 2)
    try:
        futures = {name: pool.submit(run) for name, run in checks.items()}
        age = pool.submit(_age_days, domain)
        exists = pool.submit(dns, PLAIN_DNS, host)
        done, _ = wait([*futures.values(), age, exists], timeout=DEADLINE)
    finally:
        pool.shutdown(wait=False, cancel_futures=True)

    def value(future, default=None):
        return future.result() if future in done and future.exception() is None else default

    sources = []
    for name, future in futures.items():
        listed = value(future)
        sources.append({"source": name, "state": "unavailable" if listed is None else "listed" if listed else "not_listed"})
    answer = value(exists)
    return {"sources": sources, "age_days": value(age), "exists": None if answer is None else answer[0] == 0}
