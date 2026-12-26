"""Multilingual scam-pattern detection: English, Nepali and Romanized Nepali.

Evidence strings are always exact slices of the input so the UI can highlight them.
All patterns use bounded gaps to keep matching time linear on hostile input.
"""
import re

from ..schemas import Indicator
from ..utils.privacy import URL_RE, cap_runs
from . import kit, stories
from .risk import indicator
from .url import InvalidUrl, analyse_url

GAP = r"[^.!?।\n]{0,40}?"
SECRET = r"(?:otp|o\.t\.p|m-?pin|\bpin\b|cvv|verification code|security code|one[- ]time (?:password|code)|ओटीपी|ओ\.टी\.पी|पिन|कोड)"
SEND_EN = r"(?:send|share|tell|give|forward|reply|provide|enter|submit|confirm|message)"
SEND_ROM = r"(?:patha(?:u|unu|unuhos|idinu\w*|idiu\w*|ais)?\w*|dinu\w*|dinus|bhan(?:nu|a|nus)\w*|haal\w*|halnu\w*|share gar\w*)"
SEND_NE = r"(?:पठाउ\w*|पठाइ\w*|पठाई\w*|दिनु\w*|दिनुहोस्|भन्नु\w*|हाल्नु\w*|सेयर गर\w*|बताउ\w*)"

PATTERNS: dict[str, list[str]] = {
    "otp_request": [
        rf"{SEND_EN}{GAP}{SECRET}", rf"{SECRET}{GAP}(?:to (?:claim|verify|receive|activate|unblock)|{SEND_EN}|{SEND_ROM}|{SEND_NE})",
        rf"{SEND_ROM}{GAP}{SECRET}",
    ],
    "credential_request": [
        rf"(?:{SEND_EN}|update|verify|reset){GAP}(?:password|login (?:details|credentials)|account details|bank details|card (?:number|details)|credentials)",
        rf"(?:password|bank details){GAP}(?:{SEND_ROM}|{SEND_NE})",
        rf"पासवर्ड{GAP}{SEND_NE}", r"(?:log ?in|click){0}(?:click (?:here )?to (?:log ?in|verify)[^.!?\n]{0,30})",
    ],
    "unexpected_reward": [
        rf"congratulations?{GAP}(?:won|win|received|selected|awarded)", r"you(?:'ve| have)? (?:won|been selected)",
        rf"(?:claim|receive|get|free){GAP}(?:reward|prize|cashback|gift|bonus|rs\.?\s?[\d,]+)", r"lottery|lucky draw|lakhpati|crorepati|kbc",
        rf"(?:cashback|lottery|prize|inaam|upahar|chittha){GAP}(?:pare\w*|jitnu\w*|jit(?:eko|nubhayo)\w*|milyo|paunu\w*)",
        rf"(?:rs\.?|rupees?|rupaiya){GAP}(?:jitnu\w*|jiteko\w*|pareko)",
        r"(?:पुरस्कार|चिट्ठा|क्यासब्याक|उपहार|इनाम)", r"जित्नुभ\w*|जित्नु भ\w*|परेको छ",
    ],
    "advance_fee": [
        rf"(?:pay|send|deposit|transfer){GAP}(?:registration|processing|activation|delivery|customs|security|verification|booking|release)\s(?:fee|charge|deposit|amount)",
        rf"(?:registration|processing|activation|customs|release)\s(?:fee|charge){GAP}(?:required|pay|send|to)",
        rf"pay\s(?:rs\.?|npr|रु\.?)\s?[\d,]+{GAP}(?:to|for)\s(?:activate|claim|receive|register|confirm|release|unlock)",
        rf"(?:processing|registration|delivery)\s(?:fee|charge|shulka){GAP}(?:{SEND_ROM}|tirnu\w*)",
        rf"(?:दर्ता|प्रशोधन|भन्सार|बीमा|कर|तालिम|डेलिभरी|फाइल)\s?(?:शुल्क|दस्तुर){GAP}(?:{SEND_NE}|तिर्नु\w*|बुझाउनु\w*)",
    ],
    "job_offer": [
        rf"work(?:ing)?[- ]from[- ]home{GAP}(?:earn|rs|npr|daily|salary)", rf"earn{GAP}(?:rs\.?|npr|\$)\s?[\d,]+{GAP}(?:daily|per day|a day|weekly|per hour)",
        rf"(?:part[- ]time|online) job{GAP}(?:earn|daily|income|salary)",
        rf"(?:japan|korea|dubai|qatar|europe|poland|romania|croatia|canada|australia){GAP}(?:job|work|visa|vacancy){GAP}(?:guarantee\w*|no interview|direct|urgent|100%)",
        rf"ghar(?: mai)? ?basi{GAP}(?:kamau\w*|kamaunu\w*|income)", rf"(?:dainik|din ko){GAP}(?:rs\.?)?\s?[\d,]+{GAP}kama\w*",
        rf"(?:घरमै|घर बसी|घरबाटै){GAP}(?:कमाउ\w*|आम्दानी|काम)", rf"(?:वैदेशिक रोजगार|भिसा){GAP}(?:ग्यारेन्टी|पक्का)",
    ],
    "investment_scheme": [
        rf"(?:double|triple){GAP}(?:your )?(?:money|investment|paisa)", r"guaranteed (?:return|profit|income)s?",
        rf"(?:crypto|forex|trading|bitcoin|usdt){GAP}(?:guarantee\w*|profit|daily return|signal)", rf"invest{GAP}(?:daily|weekly) (?:profit|return|income)",
        rf"paisa{GAP}(?:double|dobbar)", rf"(?:पैसा|लगानी){GAP}(?:दोब्बर|ग्यारेन्टी)",
    ],
    "urgency": [
        r"immediately|urgent(?:ly)?|right now|act now|hurry|last chance|expires? (?:today|soon|in \d+)|within \d+ ?(?:hours?|hrs?|minutes?|mins?)|(?:blocked|suspended|closed|deactivated|disconnected) (?:today|tonight|tomorrow)|before (?:midnight|it(?:'s| is) too late)",
        r"turuntai|turunta|chito(?: garnu\w*)?|aajai|ahile nai", r"तुरुन्तै?|अहिल्यै|आजै|चाँडो|२४ घण्टा",
    ],
    "account_threat": [
        rf"(?:account|wallet|sim|card|id){GAP}(?:will be |has been |is )?(?:blocked|suspended|closed|deactivated|locked|frozen|terminated)",
        r"(?:legal action|police case|arrest warrant)",
        rf"(?:khata|account|sim){GAP}(?:banda|block) ?(?:huncha|hunecha|hune|bhayo|gariyeko)", rf"(?:खाता|सिम|SIM){GAP}(?:बन्द|ब्लक|रोक्का)",
    ],
    "payment_claim": [
        r"(?:payment|transaction) (?:successful|completed|received)", r"(?:i|we)(?: have)? (?:sent|paid|transferred)[^.!?\n]{0,30}(?:screenshot|by mistake|wrongly)",
        r"(?:sent|transferred)[^.!?\n]{0,20}by mistake", r"galti(?: le|le)[^.!?\n]{0,30}(?:pathaye\w*|gayo)", r"गल्तीले[^.!?।\n]{0,30}(?:पठा\w*|गयो)",
    ],
    "money_request": [
        rf"(?:send|transfer){GAP}(?:money|rs\.?\s?[\d,]+|npr\s?[\d,]+|amount)", r"(?:paisa|rakam)[^.!?\n]{0,25}(?:patha\w*|hal\w*|dinu\w*)",
        rf"(?:पैसा|रकम|रु\.?\s?[०-९\d,]+){GAP}(?:पठाउ\w*|पठाइ\w*|हालिदि\w*)",
    ],
    "remote_access": [
        rf"(?:install|download){GAP}(?:anydesk|teamviewer|quicksupport|rustdesk|apk|this app)", r"anydesk|teamviewer quicksupport|screen ?shar(?:e|ing)",
    ],
    "misinformation_hook": [
        r"forward (?:this )?(?:to|message)[^.!?\n]{0,30}(?:people|friends|groups|contacts)", r"share (?:this )?(?:with|to) (?:everyone|all|\d+)",
        r"sabailai (?:share|patha)\w*", r"सबैलाई (?:पठा|सेयर|शेयर)\w*",
    ],
    "impersonation": [
        r"\b(?:e-?sewa|khalti|fonepay|ime ?pay|ncell|ntc|nepal telecom|nabil|nic asia|global ime|rastra bank|nrb|facebook|instagram|whatsapp|daraz|police|customs|bank)\b",
        r"ईसेवा|इसेवा|खल्ती|नेपाल टेलिकम|एनसेल|बैंक|प्रहरी|भन्सार",
    ],
}
def _whole_words(pattern: str) -> str:
    """Python's \\w skips Devanagari vowel signs and virama, which would cut Nepali words in half."""
    return re.sub(r"(?<=[\u0900-\u097f])\\w\*", lambda _: r"[\w\u0900-\u0963]*", pattern)


COMPILED = {code: [re.compile(_whole_words(p), re.IGNORECASE) for p in patterns] for code, patterns in PATTERNS.items()}

# "Never share your OTP" is safety advice, not a request.
NEGATION_BEFORE = re.compile(r"(?:\bnever\b|\bdo not\b|\bdon'?t\b|\bwill never\b|\bnot to\b|\bkahilyai\b|कहिल्यै|कसैलाई पनि)[^.!?।\n]{0,30}$", re.IGNORECASE)
NEGATION_INSIDE = re.compile(r"\bnadi\w+|\bna ?patha\w*|\bnabhan\w*|\bnot share\b|नदिनु|नपठाउनु|नभन्नु|नगर्नु|सेयर नगर", re.IGNORECASE)
NEGATION_AFTER = re.compile(r"^[^.!?।\n]{0,25}?(?:\bwith anyone\b|\bkasailai\b[^.!?\n]{0,15}\bna\w+|कसैलाई[^.!?।\n]{0,15}न)", re.IGNORECASE)
NEGATABLE = {"otp_request", "credential_request", "money_request", "advance_fee", "remote_access"}
# "I will transfer the amount" is a promise, not a request.
OWN_PAYMENT = re.compile(r"\b(?:i will|i'll|i can|i am going to|let me)\s+(?:\w+\s+)?$", re.IGNORECASE)
# A map pin is not a secret PIN.
MAP_PIN = re.compile(r"\bpin(?=\s+(?:location|on (?:the |google )?maps?)\b)|(?<=\bdrop a )pin\b|(?<=\bdrop the )pin\b|(?<=\bdrop your )pin\b"
                     r"|(?<=\blocation )pin\b|(?<=\bmap )pin\b", re.IGNORECASE)


# "Your code is 1234. Do not share it."
CODE_NOTICE = re.compile(r"\bcode\b[^.!?\n]{0,24}\bis:? ?\d{4,8}\b(?s:.{0,120})\b(?:do not|don't|never) share", re.IGNORECASE)
APP_FILE = re.compile(r"[\w-]{1,60}\.(?:apk|xapk|exe|scr|msi)\b", re.IGNORECASE)


def _is_negated(text: str, match: re.Match) -> bool:
    before = text[max(0, match.start() - 45): match.start()]
    around = text[match.start(): match.end() + 15]
    after = text[match.end(): match.end() + 45]
    return bool(NEGATION_BEFORE.search(before) or NEGATION_INSIDE.search(around) or NEGATION_AFTER.search(after))


def find_patterns(text: str, lang: str) -> list[Indicator]:
    found: list[Indicator] = []
    for code, patterns in COMPILED.items():
        hit = next(
            (m for p in patterns for m in p.finditer(text)
             if not (code in NEGATABLE and _is_negated(text, m))
             and not (code == "money_request" and OWN_PAYMENT.search(text[max(0, m.start() - 40): m.start()]))),
            None,
        )
        if hit:
            found.append(indicator(code, hit.group(0).strip(), lang))
    return found


def kit_patterns(text: str, lang: str, already: set[str]) -> list[Indicator]:
    """Extra English rules from ScannerKit, for warning signs the rules above did not raise."""
    found = []
    for code, evidence in kit.text_findings(cap_runs(text)):
        start = text.find(evidence) if evidence else -1
        negated = start >= 0 and code in NEGATABLE and _is_negated(text, re.compile(re.escape(evidence)).search(text))
        if code not in already and not negated:
            already.add(code)
            found.append(indicator(code, evidence, lang))
    return found


BARE_HOST_RE = re.compile(r"(?<![\w@./-])(?:[a-z0-9-]{1,63}\.){1,8}[a-z]{2,24}(?![\w-])", re.IGNORECASE)


def listed_hosts(text: str) -> list[str]:
    """Bare domains with less common endings are only treated as links when a threat list has them."""
    hosts = dict.fromkeys(m.group(0) for m in BARE_HOST_RE.finditer(text))
    return [host for host in list(hosts)[:20] if kit.domain_list(host).get("match")]


def link_findings(text: str, lang: str) -> tuple[list[Indicator], list[dict]]:
    found: list[Indicator] = []
    links: list[dict] = []
    # Email addresses are not links.
    searchable = re.sub(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+", " ", cap_runs(text))
    addresses = [match.group(0).rstrip(".,;:!?)]}") for match in list(URL_RE.finditer(searchable))[:10]]
    addresses += [host for host in listed_hosts(URL_RE.sub(" ", searchable)) if host not in addresses]
    for url in addresses:
        try:
            indicators, details = analyse_url(url, lang)
        except InvalidUrl:
            continue
        links.append({"url": url, "host": details.get("host", ""), "warnings": [i.title for i in indicators]})
        for item in indicators:
            if item.code not in {f.code for f in found}:
                found.append(item.model_copy(update={"evidence": url}))
    return found, links


def analyse_message(text: str, lang: str = "en") -> tuple[list[Indicator], dict]:
    words = MAP_PIN.sub("---", text)  # same length, so evidence positions stay right
    found = find_patterns(words, lang)
    found += kit_patterns(words, lang, {i.code for i in found})
    for item in found if words != text else []:
        start = words.find(item.evidence) if item.evidence else -1
        if start >= 0:
            item.evidence = text[start: start + len(item.evidence)]
    known = {i.code for i in found}
    found += [indicator(code, evidence, lang) for code, evidence in stories.match(cap_runs(text)) if code not in known]
    if (app := APP_FILE.search(text)) and "download_link" not in known:
        found.append(indicator("download_link", app.group(0), lang))
    # A bare brand mention is normal; only count it alongside another warning.
    links_found, links = link_findings(text, lang)
    # So are "expires in 5 minutes" and the name of the service in a genuine code message.
    quiet = {"impersonation", "urgency"} if CODE_NOTICE.search(text) else {"impersonation"}
    if {i.code for i in found} <= quiet and not links_found:
        found = []
    codes = {i.code for i in found}
    found += [i for i in links_found if i.code not in codes]
    return found, {"links": links}
