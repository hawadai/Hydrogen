"""Shared risk engine used by every detector."""
from ..schemas import Indicator, ScanResponse
from .catalog import CATALOG


def indicator(code: str, evidence: str, lang: str = "en") -> Indicator:
    weight, severity, title_en, title_ne, desc_en, desc_ne = CATALOG[code]
    return Indicator(
        code=code,
        title=title_ne if lang == "ne" else title_en,
        severity=severity,
        evidence=evidence[:300],
        description=desc_ne if lang == "ne" else desc_en,
    )


def score_of(indicators: list[Indicator]) -> int:
    codes = {i.code for i in indicators}
    total = sum(CATALOG[c][0] for c in codes)
    return min(total, 100)


def level_of(score: int | None) -> str:
    if score is None:
        return "unknown"
    if score >= 70:
        return "high"
    if score >= 30:
        return "moderate"
    return "low"


SUMMARY = {
    "en": {
        "high": "Strong warning signs found. Do not click, pay or share anything until you verify.",
        "moderate": "Some warning signs found. Verify before you act.",
        "low": "No major warning signs found. This does not guarantee it is safe.",
        "unknown": "There is not enough evidence to judge this.",
    },
    "ne": {
        "high": "बलियो खतराका संकेत भेटिए। पुष्टि नभएसम्म क्लिक, भुक्तानी वा विवरण सेयर नगर्नुहोस्।",
        "moderate": "केही खतराका संकेत भेटिए। केही गर्नुअघि पुष्टि गर्नुहोस्।",
        "low": "ठूलो खतराको संकेत भेटिएन। तर यसले सुरक्षित भएको ग्यारेन्टी दिँदैन।",
        "unknown": "निर्णय गर्न पर्याप्त प्रमाण छैन।",
    },
}

LIMITATION = {
    "en": "This checks for known warning signs. It cannot confirm that something is fraud or that it is safe.",
    "ne": "यसले ज्ञात खतराका संकेत मात्र जाँच्छ। ठगी हो वा सुरक्षित हो भनी निश्चित गर्न सक्दैन।",
}

# (indicator codes that trigger it, english, nepali)
ADVICE: list[tuple[set[str], str, str]] = [
    ({"otp_request"}, "Do not share your OTP or PIN with anyone.", "आफ्नो OTP वा PIN कसैलाई नदिनुहोस्।"),
    ({"credential_request"}, "Do not enter your password. Open the official app yourself instead.",
     "पासवर्ड नहाल्नुहोस्। बरु आधिकारिक एप आफैँ खोल्नुहोस्।"),
    ({"advance_fee", "money_request", "job_offer", "investment_scheme", "gift_cards", "romance_money", "pressured_payment"},
     "Do not send money or fees. Verify the offer independently first.",
     "पैसा वा शुल्क नपठाउनुहोस्। पहिले प्रस्ताव आफैँ पुष्टि गर्नुहोस्।"),
    ({"job_offer"}, "For foreign jobs, check the agency's licence with the Department of Foreign Employment.",
     "वैदेशिक रोजगारीका लागि वैदेशिक रोजगार विभागमा एजेन्सीको इजाजत जाँच्नुहोस्।"),
    ({"unexpected_reward", "account_threat", "impersonation", "payment_claim"},
     "Verify inside the official app or website, typed by you.",
     "आफैँ खोलेको आधिकारिक एप वा वेबसाइटमा पुष्टि गर्नुहोस्।"),
    ({"brand_impersonation", "lookalike_domain", "userinfo_trick", "punycode", "ip_host", "reputation_hit", "listed_phishing",
      "dangerous_scheme", "shortener", "suspicious_keywords", "subdomain_trick", "listed_stale", "listed_online", "misleading_anchor"},
     "Do not open the link. Type the official address yourself.",
     "लिंक नखोल्नुहोस्। आधिकारिक ठेगाना आफैँ टाइप गर्नुहोस्।"),
    ({"remote_access", "download_link", "dangerous_attachment", "double_extension", "macro_archive"},
     "Do not install or open the file.", "फाइल इन्स्टल वा नखोल्नुहोस्।"),
    ({"qr_payment"}, "Check the receiver's name in your wallet app before paying.",
     "तिर्नुअघि वालेट एपमा पाउने व्यक्तिको नाम जाँच्नुहोस्।"),
    ({"ai_generation_metadata", "editing_software"}, "Look for the original source before trusting or sharing this image.",
     "तस्बिर पत्याउनु वा सेयर गर्नुअघि मूल स्रोत खोज्नुहोस्।"),
]
FALLBACK = {
    "en": ["Stay cautious with unexpected messages.", "Verify through an official channel if money or accounts are involved."],
    "ne": ["अनपेक्षित सन्देशमा सावधान रहनुहोस्।", "पैसा वा खाताको कुरा भए आधिकारिक माध्यमबाट पुष्टि गर्नुहोस्।"],
}


def advice_for(indicators: list[Indicator], lang: str) -> list[str]:
    codes = {i.code for i in indicators}
    result = [ne if lang == "ne" else en for triggers, en, ne in ADVICE if codes & triggers]
    if level_of(score_of(indicators)) == "high":
        result.append("शंकास्पद सन्देश रिपोर्ट गर्नुहोस्।" if lang == "ne" else "Report this so others are warned.")
    return result or FALLBACK[lang]


def assess(
    scan_type: str,
    indicators: list[Indicator],
    lang: str = "en",
    *,
    limitations: list[str] | None = None,
    insufficient: bool = False,
    method: str = "local_rules",
    details: dict | None = None,
) -> ScanResponse:
    """Build the standard response. `insufficient` yields a null score when nothing was found."""
    order = {"high": 0, "moderate": 1, "low": 2, "info": 3}
    indicators = sorted(indicators, key=lambda i: order[i.severity])
    score = None if insufficient and not indicators else score_of(indicators)
    level = level_of(score)
    return ScanResponse(
        scan_type=scan_type,
        risk_score=score,
        risk_level=level,
        summary=SUMMARY[lang][level],
        indicators=indicators,
        recommendations=advice_for(indicators, lang),
        analysis_method=method,
        limitations=[LIMITATION[lang], *(limitations or [])],
        details=details or {},
    )
