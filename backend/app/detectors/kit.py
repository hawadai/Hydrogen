"""Translates ScannerKit findings into CyberSaathi indicators, so every scanner shows them the same way.

The kit's English wording is not passed through: each finding is one of our own EN/NE catalogue entries.
"""
import re

import idna
from fastapi import HTTPException

from ..scannerkit import common, links, mailcheck, messages, phones, reputation, qrcheck

# Kit message rule -> catalogue code. A code the local engine already raised is not repeated.
TEXT_CODES = {
    "code_request": "otp_request", "credential_request": "credential_request", "gift_cards": "gift_cards",
    "remote_access": "remote_access", "job_fee": "advance_fee", "romance_money": "romance_money",
    "investment": "investment_scheme", "advance_fee": "advance_fee", "suspension": "account_threat",
    "prize": "unexpected_reward", "secrecy": "secrecy", "urgency": "urgency", "payment": "payment_mention",
    "pressured_payment": "pressured_payment",
}
PATTERNS = {code: pattern for code, pattern, _, _ in messages.RULES}


def domain_list(host: str) -> dict:
    """PhishDestroy exact-host lookup: {source, state, match?, downloaded?}."""
    try:
        ascii_host = host if host.isascii() else idna.encode(host, uts46=True).decode("ascii")
    except (idna.IDNAError, UnicodeError):
        return {"source": reputation.SOURCES["domains"], "state": "unavailable", "match": None}
    return reputation.lookup("domains", ascii_host.lower().rstrip("."))


def text_findings(text: str) -> list[tuple[str, str]]:
    """(code, evidence) pairs from the kit's English rules. Evidence is a slice of the input."""
    result = common.result("message")
    messages.inspect_text(result, text)
    found = []
    for item in result["evidence"]:
        pattern = PATTERNS.get(item["code"])
        hit = re.search(pattern, text, re.IGNORECASE) if pattern else None
        found.append((TEXT_CODES[item["code"]], hit.group(0) if hit else ""))
    return found


def link_hints(url: str) -> set[str]:
    try:
        return {item["code"] for item in links.scan_link(url)["evidence"]}
    except HTTPException:
        return set()


def phone_report(e164: str) -> dict:
    return phones.scan_phone(e164)


def read_eml(raw: bytes) -> dict:
    """Parses an uploaded .eml. Attachments are never opened."""
    return mailcheck.scan_eml(raw)


def read_qr(raw: bytes) -> list[dict]:
    """Decodes a QR picture. Wi-Fi and authenticator contents are withheld by the kit."""
    return qrcheck.scan_qr(raw, preview=True)["codes"]
