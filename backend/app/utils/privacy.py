"""Masking, redaction and keyed hashing for anything sensitive."""
import hashlib
import hmac
import re
import unicodedata

from ..config import settings

EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
URL_RE = re.compile(
    r"(?:https?://|www\.)[^\s<>\"'।]+"
    r"|\b(?:[a-z0-9-]+\.)+(?:com|net|org|np|info|xyz|top|online|site|club|live|shop|icu|buzz|tk|ml|ga|cf|gq|link|click|io|co|app|example|test)\b(?:/[^\s<>\"'।]*)?",
    re.IGNORECASE,
)
# 7 or more digits, allowing spaces/dashes. \d also matches Devanagari digits.
LONG_NUMBER_RE = re.compile(r"\+?\d(?:[\s-]?\d){6,}")
CODE_RE = re.compile(r"(?i)\b(otp|pin|mpin|password|passcode|cvv|code)\b(\s*(?:is|:|=|-)?\s*)([^\s,.]{3,})")
SHORT_CODE_RE = re.compile(r"(?<![\d,.])\d{4,6}(?![\d,.])")


def cap_runs(text: str) -> str:
    """Trim absurdly long unbroken runs so link and email matching stays fast on hostile input."""
    return re.sub(r"\S{513,}", lambda m: m.group(0)[:512], text)


def keyed_hash(value: str) -> str:
    return hmac.new(settings.hash_key, value.encode("utf-8"), hashlib.sha256).hexdigest()


def clean_text(value: str) -> str:
    """Drop control characters (keeps newlines, tabs and Devanagari joiners)."""
    return "".join(
        ch for ch in unicodedata.normalize("NFC", value)
        if ch in "\n\t\u200c\u200d" or unicodedata.category(ch)[0] != "C"
    )


def defang(url: str) -> str:
    return url.replace("http", "hxxp").replace(".", "[.]")


def redact(text: str) -> str:
    """Remove personal data before text is stored publicly or sent to a third party."""
    text = EMAIL_RE.sub("[email]", cap_runs(text))
    text = URL_RE.sub(lambda m: "[link: " + defang(_host_only(m.group(0))) + "]", text)
    text = LONG_NUMBER_RE.sub("[number]", text)
    text = CODE_RE.sub(
        lambda m: f"{m.group(1)}{m.group(2)}[redacted]" if any(c.isdigit() for c in m.group(3)) else m.group(0),
        text,
    )
    return SHORT_CODE_RE.sub("[digits]", text)


def _host_only(url: str) -> str:
    return re.sub(r"^[a-z]+://", "", url, flags=re.IGNORECASE).split("/")[0].split("?")[0].split("@")[-1]


def mask_identifier(value: str, kind: str) -> str:
    if kind == "phone":
        return f"{value[:6]}{'*' * max(len(value) - 8, 3)}{value[-2:]}"
    if kind == "email" and "@" in value:
        name, domain = value.split("@", 1)
        return f"{name[:2]}***@{domain}"
    if kind == "url":
        return defang(_host_only(value))[:80]
    return f"{value[:3]}***{value[-2:]}" if len(value) > 6 else "***"
