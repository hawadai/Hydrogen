"""Static URL analysis. Never fetches or resolves the submitted address."""
import ipaddress
import re
from urllib.parse import unquote, urlsplit

from ..data.brands import BRANDS, KEYWORDS, RISKY_TLDS, SHORTENERS, TWO_LEVEL_SUFFIXES
from ..schemas import Indicator
from ..services import phishing_list
from .risk import indicator

# Characters commonly swapped to imitate a brand.
HOMOGLYPHS = str.maketrans({"0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "$": "s", "@": "a"})


class InvalidUrl(ValueError):
    pass


def registrable_domain(host: str) -> str:
    parts = host.split(".")
    if len(parts) >= 3 and ".".join(parts[-2:]) in TWO_LEVEL_SUFFIXES:
        return ".".join(parts[-3:])
    return ".".join(parts[-2:])


def edit_distance(a: str, b: str) -> int:
    """Damerau-Levenshtein (adjacent swaps count as one edit)."""
    prev2: list[int] = []
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            best = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb))
            if i > 1 and j > 1 and ca == b[j - 2] and a[i - 2] == cb:
                best = min(best, prev2[j - 2] + 1)
            cur.append(best)
        prev2, prev = prev, cur
    return prev[-1]


def _as_ip(host: str):
    try:
        return ipaddress.ip_address(host.strip("[]"))
    except ValueError:
        # Integer or hex forms such as http://3232235777/
        if re.fullmatch(r"(0x[0-9a-f]+|\d{8,10})", host):
            number = int(host, 0)
            if number <= 0xFFFFFFFF:
                return ipaddress.ip_address(number)
    return None


def parse(url: str):
    url = url.strip()
    if not url or any(c.isspace() for c in url):
        raise InvalidUrl("A web address cannot be empty or contain spaces.")
    had_scheme = bool(re.match(r"^[a-z][a-z0-9+.-]*://", url, re.IGNORECASE))
    candidate = url if had_scheme else f"http://{url}"
    try:
        parts = urlsplit(candidate)
        host = (parts.hostname or "").rstrip(".")
        port = parts.port
    except ValueError as exc:
        raise InvalidUrl("That does not look like a web address.") from exc
    if parts.scheme.lower() not in ("http", "https"):
        raise InvalidUrl("Only http and https addresses can be analysed.")
    if not host or ("." not in host and ":" not in host and not _as_ip(host)):
        raise InvalidUrl("That does not look like a web address.")
    return parts, host.lower(), port, had_scheme


def brand_findings(host: str, domain: str, path: str, lang: str) -> list[Indicator]:
    official = {d for _, domains in BRANDS.values() for d in domains}
    if domain in official:
        return []
    labels = [label for label in re.split(r"[.-]", host) if label]
    squashed = re.sub(r"[.-]", "", host)
    main = domain.split(".")[0]
    for brand, (tokens, domains) in BRANDS.items():
        for token in tokens:
            # Short tokens (ntc, rbb, nrb) must be a whole label to avoid matching inside words.
            exact = token in labels if len(token) <= 5 and token not in ("esewa", "nabil", "ncell", "daraz") else token in squashed
            if exact:
                return [indicator("brand_impersonation", f"{host} (not {domains[0]})", lang)]
            if len(token) >= 5:
                for part in {main, *main.split("-")}:
                    disguised = part.translate(HOMOGLYPHS).replace("rn", "m").replace("vv", "w")
                    limit = 1 if len(token) < 8 else 2
                    if (disguised == token and part != token) or 0 < edit_distance(part, token) <= limit:
                        return [indicator("lookalike_domain", f"{part} ≈ {brand}", lang)]
    # Brand only in the path, e.g. attacker.top/esewa/login
    lowered = path.lower()
    for brand, (tokens, domains) in BRANDS.items():
        if any(len(t) >= 5 and t in lowered for t in tokens):
            return [indicator("brand_impersonation", f"'{brand}' in the path of {domain}", lang)]
    return []


def analyse_url(url: str, lang: str = "en") -> tuple[list[Indicator], dict]:
    raw = url.strip()
    scheme = raw.split(":", 1)[0].lower()
    if scheme in ("javascript", "data", "vbscript", "file"):
        return [indicator("dangerous_scheme", raw[:60], lang)], {"host": "", "domain": ""}

    parts, host, port, had_scheme = parse(raw)
    found: list[Indicator] = []
    ip = _as_ip(host)
    domain = host if ip else registrable_domain(host)
    official = any(domain in domains for _, domains in BRANDS.values())
    path = unquote(f"{parts.path}?{parts.query}" if parts.query else parts.path)

    if "@" in parts.netloc:
        found.append(indicator("userinfo_trick", parts.netloc, lang))
    if ip:
        found.append(indicator("ip_host", host, lang))
    else:
        if any(label.startswith("xn--") for label in host.split(".")) or not host.isascii():
            found.append(indicator("punycode", host, lang))
        found += brand_findings(host, domain, path, lang)
        if domain in SHORTENERS:
            found.append(indicator("shortener", domain, lang))
        tld = host.rsplit(".", 1)[-1]
        if tld in RISKY_TLDS:
            found.append(indicator("risky_tld", f".{tld}", lang))
        subdomains = host[: -len(domain)].rstrip(".").split(".") if host != domain else []
        subdomains = [s for s in subdomains if s != "www"]
        looks_like_domain = any(s in ("com", "np", "org", "net") for s in subdomains)
        if not official and (len(subdomains) >= 3 or looks_like_domain):
            found.append(indicator("subdomain_trick", host, lang))
        if not official and domain.split(".")[0].count("-") >= 2:
            found.append(indicator("many_hyphens", domain, lang))

    if not official:
        haystack = f"{host}{path}".lower()
        words = [w for w in KEYWORDS if w in haystack]
        if words:
            found.append(indicator("suspicious_keywords", ", ".join(words[:5]), lang))
    if had_scheme and parts.scheme.lower() == "http":
        found.append(indicator("no_https", "http://", lang))
    if port not in (None, 80, 443):
        found.append(indicator("odd_port", f":{port}", lang))
    if raw.count("%") >= 4 or "%2f%2f" in raw.lower() or re.search(r"[A-Za-z0-9+/]{60,}={0,2}", parts.query):
        found.append(indicator("encoded", raw[:80], lang))
    if len(raw) > 100:
        found.append(indicator("long_url", f"{len(raw)} characters", lang))
    if re.search(r"\.(apk|exe|scr|msi|bat|cmd|jar|vbs)($|\?)", parts.path, re.IGNORECASE):
        found.append(indicator("download_link", parts.path.rsplit("/", 1)[-1], lang))

    # Official brand domains are skipped: a mistake in a community list must not flag a real bank or wallet.
    listed = "not_listed" if official else phishing_list.status(host, parts.path, parts.query)
    if listed == "listed":
        found.insert(0, indicator("listed_phishing", f"{host} (list saved {phishing_list.snapshot()[0]})", lang))

    return found, {"host": host, "domain": domain, "official_domain": official, "phishing_list": listed,
                   "phishing_list_date": phishing_list.snapshot()[0]}
