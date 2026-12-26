"""Interprets the text decoded from a QR code. Nothing is opened or paid."""
import re

from ..schemas import Indicator
from .message import analyse_message
from .risk import indicator
from .url import InvalidUrl, analyse_url


def parse_emv(content: str) -> dict[str, str]:
    """EMVCo merchant QR: repeated tag(2) length(2) value."""
    fields, i = {}, 0
    while i + 4 <= len(content):
        tag, length = content[i:i + 2], content[i + 2:i + 4]
        if not (tag.isdigit() and length.isdigit()):
            break
        value = content[i + 4: i + 4 + int(length)]
        fields[tag] = value
        i += 4 + int(length)
    return fields


def analyse_qr(content: str, lang: str = "en") -> tuple[list[Indicator], dict]:
    text = content.strip()
    lowered = text.lower()

    if lowered.startswith("otpauth:"):  # holds a sign-in secret
        return [indicator("qr_action", "OTPAUTH", lang)], {"kind": "otpauth"}

    if text.startswith("000201"):
        fields = parse_emv(text)
        details = {
            "kind": "payment", "merchant": fields.get("59"), "city": fields.get("60"),
            "amount": fields.get("54"), "currency": "NPR" if fields.get("53") == "524" else fields.get("53"),
        }
        evidence = fields.get("59") or "EMV payment code"
        return [indicator("qr_payment", evidence, lang)], details

    if re.match(r"^(upi|esewa|khalti|bitcoin|ethereum):", lowered) or ('"esewa_id"' in lowered) or ('"khalti_id"' in lowered):
        return [indicator("qr_payment", text[:80], lang)], {"kind": "payment"}

    if re.match(r"^(tel|sms|smsto|mailto|wifi|geo):", lowered) or lowered.startswith("begin:vcard"):
        kind = lowered.split(":", 1)[0]
        # A Wi-Fi code holds the network password; do not repeat it back.
        return [indicator("qr_action", kind.upper() if kind == "wifi" else text[:80], lang)], {"kind": kind}

    looks_like_url = not any(c.isspace() for c in text) and (
        "://" in text or lowered.startswith(("www.", "javascript:", "data:")) or re.match(r"^[\w-]+(\.[\w-]+)+(/|$)", text)
    )
    if looks_like_url:
        try:
            found, details = analyse_url(text, lang)
            return found, {"kind": "url", **details}
        except InvalidUrl:
            pass

    found, details = analyse_message(text, lang)
    return found, {"kind": "text", **details}
