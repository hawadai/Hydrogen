"""Scan endpoints. Submitted content is analysed in memory and never stored or logged."""
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy.orm import Session

from ..database import get_db
from ..detectors.email import analyse_email
from ..detectors.media import MAX_BYTES, analyse_image
from ..detectors.message import analyse_message
from ..detectors.phone import normalise
from ..detectors.qr import analyse_qr
from ..detectors.risk import assess, indicator
from ..detectors.url import analyse_url
from ..schemas import (EmailScanRequest, MessageScanRequest, PhoneScanRequest, QrScanRequest, ScanResponse,
                       UrlScanRequest)
from ..services.external import add_ai, check_reputation
from ..services.reports import phone_summary
from ..utils.privacy import clean_text

router = APIRouter(prefix="/api/scan", tags=["scan"])


def t(lang: str, en: str, ne: str) -> str:
    return ne if lang == "ne" else en


@router.post("/url", response_model=ScanResponse)
async def scan_url(req: UrlScanRequest):
    found, details = analyse_url(req.url, req.language)
    result = assess("url", found, req.language, details=details, limitations=[t(
        req.language, "The page was not visited, so its content has not been checked.",
        "पृष्ठ खोलिएको छैन, त्यसैले त्यसको सामग्री जाँचिएको छैन।")])
    result = await check_reputation(result, req.url, req.language, req.allow_external_ai)
    return await add_ai(result, req.url, req.language, req.allow_external_ai)


@router.post("/message", response_model=ScanResponse)
async def scan_message(req: MessageScanRequest):
    text = clean_text(req.text)
    found, details = analyse_message(text, req.language)
    result = assess("message", found, req.language, details=details, insufficient=len(text.split()) < 4)
    return await add_ai(result, text, req.language, req.allow_external_ai)


@router.post("/email", response_model=ScanResponse)
async def scan_email(req: EmailScanRequest):
    found, details = analyse_email(req)
    result = assess("email", found, req.language, details=details, limitations=[t(
        req.language, "Email headers (SPF, DKIM, DMARC) are not available here and were not checked.",
        "इमेल हेडर (SPF, DKIM, DMARC) उपलब्ध नभएकाले जाँचिएको छैन।")])
    return await add_ai(result, f"Subject: {req.subject}\n{req.body}", req.language, req.allow_external_ai)


@router.post("/qr", response_model=ScanResponse)
async def scan_qr(req: QrScanRequest):
    found, details = analyse_qr(req.content, req.language)
    result = assess("qr", found, req.language, details=details, limitations=[t(
        req.language, "A payment code's receiver cannot be verified here. Confirm the name in your wallet app.",
        "भुक्तानी कोडको पाउने व्यक्ति यहाँ पुष्टि गर्न सकिँदैन। वालेट एपमा नाम जाँच्नुहोस्।")])
    if details.get("kind") == "url":
        result = await check_reputation(result, req.content, req.language, req.allow_external_ai)
    return await add_ai(result, req.content, req.language, req.allow_external_ai)


@router.post("/phone", response_model=ScanResponse)
def scan_phone(req: PhoneScanRequest, db: Session = Depends(get_db)):
    lang = req.language
    e164 = normalise(req.number, req.country_code)
    summary = phone_summary(db, e164, demo=False)
    is_demo = False
    if not summary["total_reports"] and req.include_demo:
        demo = phone_summary(db, e164, demo=True)
        if demo["total_reports"]:
            summary, is_demo = demo, True

    total = summary["total_reports"]
    found = []
    if total:
        found = [indicator("community_reports", t(lang, f"{total} unverified report(s)", f"{total} अप्रमाणित रिपोर्ट"), lang)]
    result = assess("phone", found, lang, insufficient=True, method="community_database",
                    details={"e164": e164, **summary}, limitations=[t(
                        lang, "Only community reports in this app are checked. Owner identity and location are never looked up.",
                        "यस एपका सामुदायिक रिपोर्ट मात्र जाँचिन्छ। धनीको पहिचान वा स्थान खोजिँदैन।")])
    if total:
        # More independent reports raise caution; capped because reports are unverified.
        score = min(30 + 15 * (total - 1), 75)
        result.risk_score = score
        result.risk_level = "high" if score >= 70 else "moderate"
        result.summary = t(lang, f"This number has {total} unverified community report(s). Be careful.",
                           f"यस नम्बरमा {total} वटा अप्रमाणित रिपोर्ट छन्। सावधान रहनुहोस्।")
        result.recommendations = [t(lang, "Do not share OTPs or send money to this number.", "यस नम्बरलाई OTP नदिनुहोस् वा पैसा नपठाउनुहोस्।"),
                                  t(lang, "Call the organisation back on its official number.", "संस्थाको आधिकारिक नम्बरमा आफैँ फोन गर्नुहोस्।")]
    else:
        result.summary = t(lang, "No community reports for this number. That does not mean it is safe.",
                           "यस नम्बरबारे कुनै रिपोर्ट छैन। यसको अर्थ सुरक्षित भन्ने होइन।")
    result.is_demo = is_demo
    return result


@router.post("/media", response_model=ScanResponse)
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
