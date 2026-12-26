"""Email phishing analysis: sender, subject, body, links and attachment names."""
import re

from ..data.brands import BRANDS, FREE_MAIL
from ..schemas import EmailScanRequest, Indicator
from . import kit
from .message import analyse_message
from .risk import indicator
from .url import InvalidUrl, analyse_url, brand_findings, registrable_domain

SENDER_RE = re.compile(r"^\s*(?:\"?(?P<name>[^\"<]*?)\"?\s*<)?(?P<email>[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)>?\s*$")
DANGEROUS = {"exe", "apk", "scr", "bat", "cmd", "js", "vbs", "jar", "msi", "ps1", "iso", "lnk", "hta"}
RISKY = {"zip", "rar", "7z", "docm", "xlsm", "html", "htm"}
DOCUMENT_LIKE = {"pdf", "doc", "docx", "xls", "xlsx", "jpg", "jpeg", "png", "txt"}


def _claimed_brand(text: str) -> str | None:
    lowered = re.sub(r"[\s-]", "", text.lower())
    for brand, (tokens, _) in BRANDS.items():
        # Short tokens are too common inside ordinary words to use on free text.
        if any(len(t) >= 5 and t in lowered for t in tokens):
            return brand
    return None


def analyse_email(req: EmailScanRequest) -> tuple[list[Indicator], dict]:
    lang = req.language
    found, details = analyse_message(f"{req.subject}\n{req.body}", lang)
    details["sender_domain"] = None

    match = SENDER_RE.match(req.sender)
    if not match:
        found.append(indicator("invalid_sender", req.sender[:100], lang))
    else:
        address = match["email"].lower()
        host = address.split("@")[1]
        domain = registrable_domain(host)
        details["sender_domain"] = host
        claimed = _claimed_brand(f"{match['name'] or ''} {req.subject} {address.split('@')[0]}")
        official = any(domain in domains for _, domains in BRANDS.values())
        listing = kit.domain_list(host)
        if listing.get("match") and not official:
            code = "listed_stale" if listing["state"] == "stale" else "listed_phishing"
            found.append(indicator(code, f"{host} (PhishDestroy {listing['downloaded'][:10]})", lang))
        if domain in FREE_MAIL:
            claimed = claimed if claimed != "Google" else None
            if claimed:
                found.append(indicator("free_mail_brand", f"{claimed} from @{domain}", lang))
        elif not official:
            domain_hits = brand_findings(host, domain, "", lang)
            if domain_hits:
                found += domain_hits
            elif claimed and claimed != "Google":
                found.append(indicator("sender_brand_mismatch", f"{claimed} from @{domain}", lang))

    for name in req.attachments:
        pieces = name.lower().strip().rsplit(".", 2)
        ext = pieces[-1] if len(pieces) > 1 else ""
        if ext in DANGEROUS and len(pieces) == 3 and pieces[1].strip() in DOCUMENT_LIKE:
            found.append(indicator("double_extension", name, lang))
        elif ext in DANGEROUS:
            found.append(indicator("dangerous_attachment", name, lang))
        elif ext in RISKY:
            found.append(indicator("macro_archive", name, lang))

    unique: dict[str, Indicator] = {}
    for item in found:
        unique.setdefault(item.code, item)
    return list(unique.values()), details


def analyse_eml(raw: bytes, lang: str = "en") -> tuple[list[Indicator], dict]:
    """An uploaded .eml: the checks above on its text, plus what only the headers and HTML can show."""
    parsed_mail = kit.read_eml(raw)
    mail = parsed_mail["parsed"]
    found, details = analyse_email(EmailScanRequest.model_construct(
        sender=mail["sender"], subject=mail["subject"], body=mail["body"],
        attachments=mail["attachment_names"], language=lang))
    codes = {i.code for i in found}

    def add(code: str, evidence: str = "") -> None:
        if code not in codes:
            codes.add(code)
            found.append(indicator(code, evidence, lang))

    for item in parsed_mail["evidence"]:
        if item["code"] in ("reply_domain", "misleading_anchor"):
            add(item["code"])
        elif item["code"] == "sender_count":
            add("invalid_sender")
    for href in mail["links"]:  # targets hidden behind HTML link text
        try:
            for hit in analyse_url(href, lang)[0]:
                add(hit.code, href)
        except InvalidUrl:
            continue
    details.update(subject=mail["subject"], attachments=parsed_mail["attachments"],
                   reported_authentication=parsed_mail["reported_authentication"])
    return found, details
