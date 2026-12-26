"""Scan endpoints. Submitted content is analysed in memory and never stored or logged."""
import json
import re
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.concurrency import iterate_in_threadpool, run_in_threadpool
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..database import get_db
from ..detectors import kit
from ..detectors.email import analyse_eml, analyse_email
from ..detectors.media import MAX_BYTES, analyse_image
from ..detectors.message import analyse_message
from ..detectors.phone import normalise
from ..detectors.qr import analyse_qr
from ..detectors.risk import assess, indicator, score_of
from ..detectors.url import InvalidUrl, analyse_url
from ..schemas import (EmailScanRequest, Indicator, MessageScanRequest, PhoneScanRequest, QrScanRequest, ScanResponse,
                       UrlScanRequest)
from ..scannerkit import reputation
from ..services import link_reputation, phishing_list
from ..services.plans import one_check
from ..services.external import add_ai
from ..services.reports import link_reports, phone_summary
from ..utils.privacy import clean_text, redact

router = APIRouter(prefix="/api/scan", tags=["scan"])


EML_BYTES = 2 * 1024 * 1024
MAX_CODES = 5  # codes checked in one picture
SECRET_CODES = {"wifi", "otpauth", "login"}  # hold a password or a sign-in secret, so their text is not returned or sent on
SHOT_BYTES = 4 * 1024 * 1024  # the host refuses larger requests


def t(lang: str, en: str, ne: str) -> str:
    return ne if lang == "ne" else en


async def read_upload(file: UploadFile, limit: int) -> bytes:
    try:
        data = await file.read(limit + 1)
    finally:
        await file.close()  # removes any spooled temporary file
    if len(data) > limit:
        raise HTTPException(413, "The file is too large.")
    return data


def list_limits(details: dict, lang: str) -> list[str]:
    """Says plainly when a list could not be used: a missing list is not a clean result."""
    notes = []
    for entry in details.get("phishing_lists", []):
        if entry["state"] == "unavailable":
            notes.append(t(lang, f"The {entry['source']} list is not available, so it was not checked.",
                           f"{entry['source']} सूची उपलब्ध नभएकाले जाँचिएको छैन।"))
        elif entry["stale"]:
            notes.append(t(lang, f"The {entry['source']} list is out of date.", f"{entry['source']} सूची पुरानो भइसकेको छ।"))
    return notes


def lookup_target(url: str, details: dict) -> tuple[str, str, str] | None:
    """What outside services may be asked about: the website name, its registered domain and the page path.
    Only the name leaves the server. None when the link has no public website name."""
    host = link_reputation.hostname(details["host"])
    if not host:
        return None
    address = url.strip()
    path = urlsplit(address if "://" in address else f"//{address}").path
    return host, link_reputation.hostname(details["domain"]) or host, path


def read_online(host: str, online: dict, details: dict, lang: str) -> list:
    """The warning signs in what the outside services answered."""
    if details.get("official_domain"):  # a mistake in a community list must not flag a real bank or wallet
        for entry in online["sources"]:
            entry["state"] = "not_listed" if entry["state"] == "listed" else entry["state"]
    found = []
    flagged = [entry["source"] for entry in online["sources"] if entry["state"] == "listed"]
    if flagged:
        found.append(indicator("listed_online", f"{host}: {', '.join(flagged)}", lang))
    if online["age_days"] is not None and online["age_days"] <= 30:
        found.append(indicator("new_domain", t(lang, f"registered {online['age_days']} day(s) ago",
                                               f"{online['age_days']} दिन अघि दर्ता"), lang))
    if online["exists"] is False:
        found.append(indicator("domain_not_found", host, lang))
    return found


async def online_signs(url: str, details: dict, lang: str) -> tuple[list, dict] | None:
    """Asks outside services about a link's website name. `details` is what analyse_url returned for it."""
    target = lookup_target(url, details)
    if not target:
        return None
    online = await run_in_threadpool(link_reputation.check, *target)
    return read_online(target[0], online, details, lang), online


async def reported_signs(db: Session, url: str, details: dict, lang: str) -> list:
    if details.get("official_domain") or not details.get("host"):
        return []
    count = await run_in_threadpool(link_reports, db, url, details["host"])
    details["reports"] = count
    return [indicator("reported_link", t(lang, f"{count} approved report(s)", f"{count} स्वीकृत रिपोर्ट"), lang)] if count else []


def online_notes(online: dict, lang: str) -> list[str]:
    notes = [t(lang, "Outside services were given only the website name, not the rest of the link.",
               "बाहिरी सेवालाई वेबसाइटको नाम मात्र पठाइयो, लिंकको बाँकी भाग पठाइएन।")]
    if any(entry["source"] == link_reputation.GOOGLE and entry["state"] != "unavailable" for entry in online["sources"]):
        # Google's terms ask for this wording and link.
        notes.append(t(lang, "Advisory provided by Google (https://developers.google.com/safe-browsing/v4/advisory). Google works to provide accurate, "
                             "up-to-date information about unsafe websites, but cannot guarantee it is complete or free of errors. Google got "
                             "only short scrambled codes made from the link.",
                       "Google ले दिएको सूचना (https://developers.google.com/safe-browsing/v4/advisory)। Google ले असुरक्षित वेबसाइटबारे सही र नयाँ "
                       "जानकारी दिन खोज्छ, तर पूर्ण वा त्रुटिरहित हुने ग्यारेन्टी दिँदैन। Google लाई लिंकबाट बनाइएका छोटा गोप्य कोड मात्र पठाइयो।"))
    return notes


@router.get("/capabilities")
def capabilities():
    saved, domains, links = phishing_list.snapshot()
    return {"requires_api_keys": False, "lists": {
        "domains": reputation.lookup("domains"), "phones": reputation.lookup("phones"),
        "phishing_database": {"source": "Phishing.Database", "state": "ready" if domains or links else "unavailable",
                              "downloaded": saved, "entries": len(domains) + len(links)}}}


async def url_result(req: UrlScanRequest, found: list, details: dict, checked: tuple[list, dict] | None) -> ScanResponse:
    lang = req.language
    notes = [t(lang, "The page was not visited, so its content has not been checked.",
               "पृष्ठ खोलिएको छैन, त्यसैले त्यसको सामग्री जाँचिएको छैन।"), *list_limits(details, lang)]
    answered = False
    if checked:
        signs, online = checked
        answered = any(entry["state"] != "unavailable" for entry in online["sources"])
        found = found + signs
        details["online"] = online
        notes += online_notes(online, lang)
    # With no list to compare against and no other sign, there is not enough evidence to call it low risk.
    result = assess("url", found, lang, details=details,
                    insufficient=details.get("phishing_list") == "unavailable" and not answered, limitations=notes)
    return await add_ai(result, req.url, req.language, req.allow_external_ai)


@router.post("/url", response_model=ScanResponse, dependencies=[Depends(one_check)])
async def scan_url(req: UrlScanRequest, db: Session = Depends(get_db)):
    found, details = analyse_url(req.url, req.language)
    found += await reported_signs(db, req.url, details, req.language)
    checked = await online_signs(req.url, details, req.language) if req.online_check else None
    return await url_result(req, found, details, checked)


@router.post("/url/steps", dependencies=[Depends(one_check)])
async def scan_url_steps(req: UrlScanRequest, db: Session = Depends(get_db)):
    """The same check, one JSON object per line, each sent when that step has really finished."""
    found, details = analyse_url(req.url, req.language)  # a bad address is refused before anything is sent
    found += await reported_signs(db, req.url, details, req.language)
    target = lookup_target(req.url, details) if req.online_check else None

    async def steps():
        def line(step: str, **data) -> str:
            return json.dumps({"step": step, **data}, ensure_ascii=False) + "\n"

        yield line("read", **{key: details.get(key) for key in ("host", "domain", "official_domain", "tests", "phishing_lists", "reports")},
                   services=list(link_reputation.SERVICES) if target else [])
        checked = None
        if target:
            answers = {}
            async for name, answer, ms in iterate_in_threadpool(link_reputation.ask(*target)):
                if name in link_reputation.SERVICES:
                    answer = False if answer and details.get("official_domain") else answer  # see read_online
                    yield line("service", source=name, state=link_reputation.state_of(answer), ms=ms)
                answers[name] = answer, ms
            online = link_reputation.collect(answers)
            checked = read_online(target[0], online, details, req.language), online
        yield line("result", result=(await url_result(req, found, details, checked)).model_dump(mode="json"))

    return StreamingResponse(steps(), media_type="application/x-ndjson", headers={"X-Accel-Buffering": "no"})


@router.post("/message", response_model=ScanResponse, dependencies=[Depends(one_check)])
async def scan_message(req: MessageScanRequest):
    text = clean_text(req.text)
    found, details = analyse_message(text, req.language)
    result = assess("message", found, req.language, details=details, insufficient=len(text.split()) < 4)
    return await add_ai(result, text, req.language, req.allow_external_ai)


# Wording that marks a picture as a payment receipt or a money-received message.
PAYMENT_RE = re.compile(
    r"(?i)payment\s+(successful|success|complete|completed|received)|transaction\s+(id|code|successful|complete)"
    r"|\btxn\b|fund\s+transfer|money\s+(sent|received)|you\s+have\s+received\s+(rs|npr|रु)"
    r"|भुक्तानी\s*(सफल|भयो)|कारोबार\s*(सफल|कोड)")
EDIT_CODES = ("editing_software", "ai_generation_metadata")


@router.post("/screenshot", response_model=ScanResponse, dependencies=[Depends(one_check)])
async def scan_screenshot(file: UploadFile | None = File(None), text: str = Form("", max_length=5000),
                          online_check: bool = Form(False), language: Literal["en", "ne"] = Form("en")):
    """Checks the words read from a screenshot, the links in them, and the picture file's own records.

    The words are read in the visitor's browser. The picture is analysed in memory and not kept.
    """
    lang = language
    words = clean_text(text).strip()
    image = None
    if file is not None:
        _, signs, meta = analyse_image(await read_upload(file, SHOT_BYTES), lang)
        image = {"findings": [item.model_dump() for item in signs], "software": meta["software"],
                 "width": meta["width"], "height": meta["height"], "format": meta["format"]}
    if not words and image is None:
        raise HTTPException(422, t(lang, "Add a screenshot or type the message.", "स्क्रिनसट राख्नुहोस् वा सन्देश लेख्नुहोस्।"))

    found, details = analyse_message(words, lang)
    payment = bool(PAYMENT_RE.search(words))
    notes = [t(lang, "A picture cannot prove that a chat, message or payment is real. Screenshots are easy to fake.",
               "तस्बिरले कुराकानी, सन्देश वा भुक्तानी साँचो हो भन्ने प्रमाणित गर्दैन। स्क्रिनसट सजिलै नक्कली बनाउन सकिन्छ।")]

    checked_hosts: set[str] = set()
    for link in details["links"]:
        if not online_check or len(checked_hosts) == 2 or link["host"] in checked_hosts:
            continue
        try:
            _, link_details = analyse_url(link["url"], lang)
        except InvalidUrl:
            continue
        checked_hosts.add(link["host"])
        if checked := await online_signs(link["url"], link_details, lang):
            signs, link["online"] = checked
            found += [item for item in signs if item.code not in {f.code for f in found}]
    if checked_hosts:
        notes.append(t(lang, "Outside services were given only the website names from the screenshot.",
                       "बाहिरी सेवालाई स्क्रिनसटका वेबसाइटको नाम मात्र पठाइयो।"))

    # An editing trace matters when the picture is offered as proof of money; otherwise it is only shown.
    if image and payment:
        found += [Indicator(**item) for item in image["findings"] if item["code"] in EDIT_CODES]
    details.update(image=image, payment=payment, shareable=redact(words))
    result = assess("message", found, lang, details=details, insufficient=len(words.split()) < 4, limitations=notes)
    if payment:
        # "Low risk" would read as "the money is fine", which a picture can never show.
        if result.risk_level == "low":
            result.risk_score, result.risk_level = None, "unknown"
            result.summary = t(lang, "A picture cannot show that this payment happened. Check your own wallet or bank app.",
                               "तस्बिरले भुक्तानी भएको देखाउँदैन। आफ्नै वालेट वा बैंक एपमा जाँच्नुहोस्।")
        result.recommendations.insert(0, t(
            lang, "Open your own wallet or bank app and confirm the money arrived. Do not hand over anything until you see it there.",
            "आफ्नै वालेट वा बैंक एप खोलेर पैसा आएको पक्का गर्नुहोस्। त्यहाँ नदेखेसम्म केही नदिनुहोस्।"))
    return result


@router.post("/email", response_model=ScanResponse, dependencies=[Depends(one_check)])
async def scan_email(req: EmailScanRequest):
    found, details = analyse_email(req)
    result = assess("email", found, req.language, details=details, limitations=[t(
        req.language, "Email headers (SPF, DKIM, DMARC) are not available here and were not checked.",
        "इमेल हेडर (SPF, DKIM, DMARC) उपलब्ध नभएकाले जाँचिएको छैन।")])
    return await add_ai(result, f"Subject: {req.subject}\n{req.body}", req.language, req.allow_external_ai)


@router.post("/email/file", response_model=ScanResponse, dependencies=[Depends(one_check)])
async def scan_email_file(file: UploadFile = File(...), language: Literal["en", "ne"] = Form("en")):
    lang = language
    found, details = analyse_eml(await read_upload(file, EML_BYTES), lang)
    limitations = [t(lang, "Headers in an uploaded file can be forged. SPF, DKIM and DMARC are not verified here.",
                     "अपलोड गरिएको फाइलका हेडर नक्कली हुन सक्छन्। SPF, DKIM र DMARC यहाँ पुष्टि गरिँदैन।")]
    if details["attachments"]:
        limitations.append(t(lang, "Only attachment names were checked. Files were not opened or scanned for malware.",
                             "संलग्न फाइलका नाम मात्र जाँचिए। फाइल खोलिएको वा मालवेयरका लागि स्क्यान गरिएको छैन।"))
    return assess("email", found, lang, details=details, limitations=limitations)


async def qr_result(codes: list[str], online_check: bool, db: Session, lang: str) -> ScanResponse:
    """Checks every code in the picture and returns the most worrying one."""
    best = None
    for content in codes[:MAX_CODES]:
        found, details = analyse_qr(content, lang)
        notes = [t(lang, "A payment code's receiver cannot be verified here. Confirm the name in your wallet app.",
                   "भुक्तानी कोडको पाउने व्यक्ति यहाँ पुष्टि गर्न सकिँदैन। वालेट एपमा नाम जाँच्नुहोस्।")] if details["kind"] == "payment" else []
        notes += list_limits(details, lang)
        if details["kind"] == "url" and details.get("host"):
            found += await reported_signs(db, content, details, lang)
            if online_check and (checked := await online_signs(content, details, lang)):
                signs, details["online"] = checked
                found += signs
                notes += online_notes(details["online"], lang)
        if details["kind"] not in SECRET_CODES:
            details["content"] = content
        result = assess("qr", found, lang, details=details, limitations=notes)
        if best is None or (result.risk_score or 0) > (best.risk_score or 0):
            best = result
    if len(codes) > 1:
        best.details["codes"] = len(codes)
        best.limitations.append(t(lang, f"The picture holds {len(codes)} codes. This is the most worrying of the {min(len(codes), MAX_CODES)} checked.",
                                  f"तस्बिरमा {len(codes)} वटा कोड छन्। जाँचिएका {min(len(codes), MAX_CODES)} मध्ये सबैभन्दा शंकास्पद यही हो।"))
    return best


@router.post("/qr/image", response_model=ScanResponse, dependencies=[Depends(one_check)])
async def scan_qr_image(file: UploadFile = File(...), online_check: bool = Form(False), language: Literal["en", "ne"] = Form("en"),
                        db: Session = Depends(get_db)):
    """For pictures the browser could not read: the server decodes them and then applies the same checks."""
    codes = kit.read_qr(await read_upload(file, MAX_BYTES))
    if not codes:
        raise HTTPException(422, t(language, "No QR code was found in that image.", "तस्बिरमा QR कोड भेटिएन।"))
    return await qr_result(codes, online_check, db, language)


@router.post("/qr", response_model=ScanResponse, dependencies=[Depends(one_check)])
async def scan_qr(req: QrScanRequest, db: Session = Depends(get_db)):
    result = await qr_result([req.content], req.online_check, db, req.language)
    result.details.pop("content", None)  # the visitor's own device read it
    secret = result.details["kind"] in SECRET_CODES
    return await add_ai(result, req.content, req.language, req.allow_external_ai and not secret)


@router.post("/phone", response_model=ScanResponse, dependencies=[Depends(one_check)])
def scan_phone(req: PhoneScanRequest, db: Session = Depends(get_db)):
    lang = req.language
    e164 = normalise(req.number, req.country_code)
    summary = phone_summary(db, e164, demo=False)
    is_demo = False
    if not summary["total_reports"] and req.include_demo:
        demo = phone_summary(db, e164, demo=True)
        if demo["total_reports"]:
            summary, is_demo = demo, True

    report = kit.phone_report(e164)
    ftc = report.get("ftc_reports")
    total = summary["total_reports"]
    found = []
    if total:
        found.append(indicator("community_reports", t(lang, f"{total} unverified report(s)", f"{total} अप्रमाणित रिपोर्ट"), lang))
    codes = {item["code"] for item in report["evidence"]}
    if "reported_call" in codes:
        dates = ftc["file_dates"]
        found.append(indicator("reported_call", f"FTC {min(dates)} – {max(dates)}", lang))
    if "premium_rate" in codes:
        found.append(indicator("premium_rate", e164, lang))

    method = "community_database+numbering_plan" + ("+public_lists" if ftc else "")
    limitations = [t(lang, "Owner identity and location are never looked up. Caller ID can be faked.",
                     "धनीको पहिचान वा स्थान खोजिँदैन। कलर आईडी नक्कली हुन सक्छ।")]
    if not ftc:
        limitations.append(t(lang, "Complaint files only cover US numbers, so this number was not looked up in any.",
                             "उजुरी फाइलमा अमेरिकी नम्बर मात्र हुन्छन्, त्यसैले यो नम्बर तिनमा खोजिएन।"))
    elif ftc["state"] != "ready":
        limitations.append(t(lang, "The US complaint files are missing or out of date.",
                             "अमेरिकी उजुरी फाइल उपलब्ध छैन वा पुरानो भइसकेको छ।"))
    # The original carrier can differ from today's, so it is labelled that way on screen.
    details = {"e164": e164, **summary, "number_type": report["number_type"], "region": report["region"],
               "original_carrier": report["original_carrier"],
               "ftc": {key: ftc.get(key) for key in ("state", "match", "file_dates")} if ftc else None}
    result = assess("phone", found, lang, insufficient=True, method=method, details=details, limitations=limitations)

    if total:
        # More independent reports raise caution; capped because reports are unverified.
        score = max(min(30 + 15 * (total - 1), 75), score_of(found))
        result.risk_score = score
        result.risk_level = "high" if score >= 70 else "moderate"
        result.summary = t(lang, f"This number has {total} unverified community report(s). Be careful.",
                           f"यस नम्बरमा {total} वटा अप्रमाणित रिपोर्ट छन्। सावधान रहनुहोस्।")
    elif "reported_call" in codes:
        result.summary = t(lang, "This number appears in US unwanted-call complaints. That does not prove who is calling.",
                           "यो नम्बर अमेरिकी अनावश्यक कल उजुरीमा छ। यसले फोन गर्ने को हो भन्ने प्रमाणित गर्दैन।")
    elif "premium_rate" in codes:
        result.summary = t(lang, "This is a premium-rate number. Check the charge before you call.",
                           "यो महँगो शुल्क लाग्ने नम्बर हो। फोन गर्नुअघि शुल्क जाँच्नुहोस्।")
    else:
        result.summary = t(lang, "No reports found for this number. That does not mean it is safe.",
                           "यस नम्बरबारे कुनै रिपोर्ट भेटिएन। यसको अर्थ सुरक्षित भन्ने होइन।")
    if total or "reported_call" in codes:
        result.recommendations = [t(lang, "Do not share OTPs or send money to this number.", "यस नम्बरलाई OTP नदिनुहोस् वा पैसा नपठाउनुहोस्।"),
                                  t(lang, "Call the organisation back on its official number.", "संस्थाको आधिकारिक नम्बरमा आफैँ फोन गर्नुहोस्।")]
    result.is_demo = is_demo
    return result


@router.post("/media", response_model=ScanResponse, dependencies=[Depends(one_check)])
async def scan_media(file: UploadFile = File(...), language: Literal["en", "ne"] = Form("en")):
    try:
        data = await file.read(MAX_BYTES + 1)
    finally:
        await file.close()  # removes any spooled temporary file
    verdict, found, details = analyse_image(data, language)
    result = assess("media", found, language, details=details, insufficient=True, method="metadata_analysis", limitations=[
        t(language, "Only file metadata and provenance markers are read. Pixels are not examined by an AI detector.",
          "फाइलको मेटाडेटा र स्रोत चिन्ह मात्र पढिन्छ। तस्बिरका पिक्सेल AI बाट जाँचिँदैन।"),
        t(language, "Metadata can be removed or forged. Missing metadata proves nothing.",
          "मेटाडेटा हटाउन वा नक्कली बनाउन सकिन्छ। मेटाडेटा नहुनुले केही प्रमाणित गर्दैन।")])
    # Media results are verdicts, not scores: no percentages are invented.
    result.risk_score = None
    result.risk_level = {"potentially_ai": "moderate", "potentially_manipulated": "moderate",
                         "no_significant_indicators": "low", "insufficient_evidence": "unknown"}[verdict]
    result.summary = {
        "potentially_ai": t(language, "Potentially AI-generated", "सम्भवतः AI बाट बनेको"),
        "potentially_manipulated": t(language, "Potentially manipulated", "सम्भवतः बदलिएको"),
        "no_significant_indicators": t(language, "No significant indicators detected", "उल्लेखनीय संकेत भेटिएन"),
        "insufficient_evidence": t(language, "Insufficient evidence", "प्रमाण पर्याप्त छैन"),
    }[verdict]
    return result
