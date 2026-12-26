"""Interprets the text decoded from a QR code. Nothing is opened or paid."""
import json
import re
from urllib.parse import parse_qs, unquote

from ..schemas import Indicator
from .message import analyse_message
from .risk import indicator
from .url import InvalidUrl, analyse_url

CURRENCIES = {"524": "NPR", "356": "INR", "840": "USD", "978": "EUR"}
# Codes that sign another device in to your account. Scammers show them as "scan to vote" or "scan to verify".
LOGIN_RE = re.compile(r"\d@[\w+/=]{20,},[\w+/=,-]{20,}|tg://login\?.*|sgnl://linkdevice.*|https?://(?:www\.)?discord(?:app)?\.com/ra/.*"
                      r"|https?://signal\.link/.*linkdevice.*", re.IGNORECASE | re.DOTALL)


def parse_emv(content: str) -> dict[str, str]:
    """EMVCo merchant QR: repeated tag(2) length(2) value."""
    fields, i = {}, 0
    while i + 4 <= len(content):
        tag, length = content[i:i + 2], content[i + 2:i + 4]
        if not (tag.isdecimal() and length.isdecimal() and tag.isascii() and length.isascii()):
            break
        fields[tag] = content[i + 4: i + 4 + int(length)]
        i += 4 + int(length)
    return fields


def checksum_ok(content: str) -> bool | None:
    """The code ends in a CRC-16 of everything before it. None when it carries none."""
    if content[-8:-4] != "6304":
        return None
    crc = 0xFFFF
    for byte in content[:-4].encode("utf-8"):
        crc ^= byte << 8
        for _ in range(8):
            crc = (crc << 1 ^ 0x1021 if crc & 0x8000 else crc << 1) & 0xFFFF
    return f"{crc:04X}" == content[-4:].upper()


def payment(details: dict, lang: str) -> tuple[list[Indicator], dict]:
    details = {"kind": "payment", **{key: str(value).strip()[:120] for key, value in details.items() if value and str(value).strip()}}
    shown = [details[key] for key in ("merchant", "receiver", "app") if key in details]
    found = [indicator("qr_payment", " · ".join(shown) or "EMV", lang)]
    if "amount" in details:
        found.append(indicator("qr_amount_set", f"{details.get('currency', '')} {details['amount']}".strip(), lang))
    return found, details


def emv(text: str, lang: str) -> tuple[list[Indicator], dict]:
    fields = parse_emv(text)
    accounts = [parse_emv(fields[tag]) for tag in map(str, range(26, 52)) if tag in fields]
    found, details = payment({
        "merchant": fields.get("59"), "city": fields.get("60"), "amount": fields.get("54"),
        "currency": CURRENCIES.get(fields.get("53", ""), fields.get("53")),
        "app": ", ".join(dict.fromkeys(a["00"] for a in accounts if a.get("00", "").isprintable() and a.get("00"))),
    }, lang)
    details["checksum"] = checksum_ok(text)
    if details["checksum"] is False:
        found.append(indicator("qr_checksum", fields.get("63", ""), lang))
    return found, details


def wallet(text: str, lang: str) -> tuple[list[Indicator], dict] | None:
    """eSewa and Khalti codes are JSON; UPI and cryptocurrency codes are addresses."""
    if text.startswith("{"):
        try:
            data = {str(key).lower(): value for key, value in json.loads(text).items() if isinstance(value, str | int | float)}
        except (ValueError, AttributeError, RecursionError):
            return None
        for app in ("eSewa", "Khalti"):
            if (key := f"{app.lower()}_id") in data:
                return payment({"app": app, "receiver": data[key], "merchant": data.get("name"), "amount": data.get("amount")}, lang)
        return None
    scheme, _, rest = text.partition(":")
    scheme = scheme.lower()
    address, _, query = rest.lstrip("/").partition("?")
    asked = {key.lower(): values[0] for key, values in parse_qs(query).items()}
    if scheme == "upi":
        return payment({"app": "UPI", "receiver": asked.get("pa"), "merchant": asked.get("pn"), "amount": asked.get("am"),
                        "currency": asked.get("cu", "INR") if asked.get("am") else None}, lang)
    if scheme in ("esewa", "khalti"):
        return payment({"app": {"esewa": "eSewa", "khalti": "Khalti"}[scheme], "receiver": unquote(address)}, lang)
    if scheme in ("bitcoin", "ethereum", "solana", "litecoin", "lightning", "tron", "usdt"):
        found, details = payment({"app": scheme.capitalize(), "receiver": address, "amount": asked.get("amount")}, lang)
        return [*found, indicator("crypto_payment", scheme, lang)], details
    return None


def wifi(text: str, lang: str) -> tuple[list[Indicator], dict]:
    """The password is never repeated back."""
    parts = {key.upper(): re.sub(r"\\(.)", r"\1", value) for key, value in re.findall(r"(?:^|;)([TSH]):((?:\\.|[^;\\])*)", text[5:], re.IGNORECASE)}
    security = parts.get("T", "").upper() or "NOPASS"
    weak = security in ("NOPASS", "WEP")
    found = [indicator("open_wifi" if weak else "qr_action", "WIFI", lang)]
    return found, {"kind": "wifi", "network": parts.get("S", "")[:64], "security": "open" if security == "NOPASS" else security[:12]}


def action(kind: str, text: str, lang: str) -> tuple[list[Indicator], dict]:
    """Codes that call, write to or save somebody."""
    if kind == "contact":
        def line(name: str) -> str:
            hit = re.search(rf"^{name}[^:\n]*:(.+)$", text, re.IGNORECASE | re.MULTILINE)
            return hit.group(1).strip()[:120] if hit else ""
        details = {"name": line("FN") or line("N").replace(";", " ").strip(), "number": line("TEL"), "address": line("EMAIL"), "website": line("URL")}
        body = details["website"]
    else:
        target, _, query = text.split(":", 1)[1].partition("?")
        asked = {key.lower(): values[0] for key, values in parse_qs(query).items()}
        number, _, after = target.partition(":")  # smsto:number:message
        body = " ".join(filter(None, (asked.get("subject"), asked.get("body"), after)))
        details = {"address" if kind == "mailto" else "number": unquote(number)[:120], "message": body[:500]} if kind != "geo" else {"place": number[:60]}
    found = [indicator("qr_action", next((v for v in details.values() if v), kind.upper()), lang)]
    if body:
        signs, _ = analyse_message(body, lang)
        found += signs
    return found, {"kind": kind, **{key: value for key, value in details.items() if value}}


def analyse_qr(content: str, lang: str = "en") -> tuple[list[Indicator], dict]:
    text = content.strip()
    lowered = text.lower()
    scheme = lowered.split(":", 1)[0] if re.match(r"[a-z][a-z0-9+.-]*:", lowered) else ""

    if scheme.startswith("otpauth"):  # holds a sign-in secret
        return [indicator("qr_action", "OTPAUTH", lang)], {"kind": "otpauth"}
    if LOGIN_RE.fullmatch(text):  # holds a sign-in token, so it is not repeated back
        return [indicator("login_qr", "", lang)], {"kind": "login"}
    if text.startswith("000201"):
        return emv(text, lang)
    if paid := wallet(text, lang):
        return paid
    if scheme == "wifi":
        return wifi(text, lang)
    if scheme in ("tel", "sms", "smsto", "mailto", "geo"):
        return action(scheme, text, lang)
    if lowered.startswith("begin:vcard"):
        return action("contact", text, lang)

    looks_like_url = not any(c.isspace() for c in text) and (
        "://" in text or lowered.startswith(("www.", "javascript:", "data:")) or re.match(r"^[\w-]+(\.[\w-]+)+(/|$)", text)
    )
    if looks_like_url:
        if scheme and "://" in text and scheme not in ("http", "https", "file"):  # market://, intent:// and other app addresses
            return [indicator("app_link", text[:80], lang)], {"kind": "app"}
        try:
            found, details = analyse_url(text, lang)
            return found, {"kind": "url", **details}
        except InvalidUrl:
            pass

    found, details = analyse_message(text, lang)
    return found, {"kind": "text", **details}
