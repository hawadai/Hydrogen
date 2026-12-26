"""Real scam stories from the imported news and advisories.

These are news stories, not victim reports: they are only ever counted as stories, and the same event told by
several publishers is counted once."""
import re
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import utcnow
from ..models.dashboard import ArticleMeta, Brand, ExternalItem, Source
from .dashboard_sources import classify, keyword_map
from .places import PLACES, provinces_in

# The headline itself has to be about a scam; a passing mention further down is not enough.
ABOUT_SCAM = re.compile(
    r"\b(?:scam\w*|phishing|fraud\w*|swindl\w*|dup(?:e|es|ed|ing)|cheat(?:s|ed|ing)?|sextortion|extort\w*|impersonat\w+"
    r"|cyber ?crimes?)\b"
    r"|\bfake\b.{0,40}\b(?:offer|link|website|site|sms|call|message|job|gift|account|profile|app|campaign|payment|statement)s?\b"
    r"|ठगी|ठग्ने|फिसिङ|साइबर अपराध|बैंकिङ कसुर|नक्कली.{0,30}(?:स्टेटमेन्ट|लिङ्क|भुक्तानी|सन्देश|एप)", re.IGNORECASE)
IN_NEPAL = re.compile(
    r"nepal|kathmandu|pokhara|lalitpur|bhaktapur|biratnagar|butwal|chitwan|birgunj|esewa|khalti|connectips|fonepay"
    r"|ime ?pay|ncell|\bntc\b|cyber bureau|rastra bank|\bnrb\b|npcert|daraz|\brs\.? ?\d|नेपाल|काठमाडौं|प्रहरी", re.IGNORECASE)
ONLINE = re.compile(
    r"online|cyber|digital|internet|phone|call cent|scam cent|\bcalls?\b|\bsms\b|message|\bapps?\b|website|\blinks?\b|e-?mail"
    r"|facebook|whatsapp|viber|telegram|tiktok|instagram|messenger|\botp\b|\bqr\b|wallet|esewa|khalti|connectips"
    r"|अनलाइन|साइबर|फोन|सन्देश|डिजिटल|भुक्तानी", re.IGNORECASE)

# Court and corruption cases about public figures are not warnings for ordinary people, and repeating an
# unproven allegation against a named person is not this page's job.
CASE_NEWS = re.compile(
    r"minister|secretary|ambassador|diplomat|lawmaker|parliament|\bcib\b|embezzl|corruption|bestinet|medical (?:fraud|scam|check|fee)"
    r"|worker[- ]fee|(?:investigation|charges?|case|complaint) (?:filed )?against|charged in|भ्रष्टाचार|सांसद|मन्त्री", re.IGNORECASE)
# First match wins, so the more specific kinds come first.
KINDS = [(slug, re.compile(pattern, re.IGNORECASE)) for slug, pattern in (
    ("otp", r"\botp\b|verification code|ओटिपी"),
    ("qr_payment", r"\bqr\b|क्युआर"),
    ("foreign_employment", r"\bvisas?\b|foreign (?:job|employment)|manpower|work permit|jobs? abroad|वैदेशिक|भिसा|म्यानपावर|पठाउने भन्दै"),
    ("employment", r"\bjobs?\b|work[- ]from[- ]home|part[- ]time|task scam|recruit|जागिर|रोजगार"),
    ("investment", r"\binvest(?:ment|ments|or|ors|ing)?\b|crypto|bitcoin|forex|ponzi|trading|network marketing|hyper ?fund|क्रिप्टो|लगानी"),
    ("lottery", r"lottery|giveaway|\bprize|lucky draw|free (?:data|gift|recharge)|anniversary|चिट्ठा|पुरस्कार|उपहार"),
    ("delivery", r"parcel|courier|delivery|customs|पार्सल|भन्सार"),
    ("loan_refund", r"\bloans?\b|refund|ऋण|कर्जा"),
    ("romance", r"romance|dating|sextortion|matrimon|प्रेम"),
    ("phishing", r"phishing|fake (?:web ?)?(?:site|link)|malicious link|फिसिङ"),
    ("wallet_reward", r"esewa|khalti|connectips|ime ?pay|fonepay|e-?wallet|fake payment|ईसेवा|खल्ती|भुक्तानी"),
    ("social_media", r"facebook|whatsapp|viber|telegram|tiktok|instagram|messenger|social media|fake (?:account|profile|id)|फेसबुक|टिकटक"),
    ("support_call", r"customer (?:care|support|service)|fake calls?|phone calls?|ग्राहक सेवा"),
    ("shopping", r"shopping|online (?:store|shop|seller)|e-?commerce|अनलाइन किनमेल"),
    ("banking", r"\bbank|\batm\b|\bcard\b|बैंक|एटिएम"),
    ("impersonation", r"impersonat|posing as|pretend|digital arrest|fake (?:police|officer)"),
)]
# These are online-age scams even when the headline does not say "online".
ALWAYS = {"otp", "qr_payment", "foreign_employment", "employment", "investment", "lottery", "loan_refund", "romance", "phishing"}
PLATFORMS = [(name, re.compile(pattern, re.IGNORECASE)) for name, pattern in (
    ("facebook", r"facebook|फेसबुक"), ("messenger", r"messenger"), ("whatsapp", r"whatsapp|ह्वाट्सएप"), ("viber", r"viber|भाइबर"),
    ("telegram", r"telegram|टेलिग्राम"), ("tiktok", r"tiktok|टिकटक"), ("instagram", r"instagram"), ("esewa", r"esewa|ईसेवा"),
    ("khalti", r"khalti|खल्ती"), ("sms", r"\bsms\b|एसएमएस"), ("phone_call", r"phone call|\bcalls?\b|फोन"), ("email", r"e-?mail"),
    ("website", r"website|web site|फेक साइट"),
)]
DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")
# Words nearly every scam headline shares, which say nothing about whether two stories are the same one.
COMMON = set("the a an of in on to for and or over with from at by as is are be was were police arrest arrested held nepal nepali "
             "online fraud scam cyber alleged suspected ठगी अनलाइन पक्राउ प्रहरी नेपाल गर्ने भन्दै".split())


def kind_of(title: str, excerpt: str = "") -> str | None:
    """The kind of scam a story is about, or None when it is not a scam story about Nepal."""
    text = f"{title} {excerpt}"
    nepali = re.search(r"[\u0900-\u097f]", title)  # Nepali-language headlines come from Nepali newsrooms
    if not ABOUT_SCAM.search(title) or not (nepali or IN_NEPAL.search(text)) or CASE_NEWS.search(title):
        return None
    kind = next((slug for slug, rule in KINDS if rule.search(title)), None)
    # A passing "bank" or "shop" further down says nothing about the kind of scam.
    kind = kind or next((slug for slug, rule in KINDS if slug not in ("banking", "shopping") and rule.search(excerpt)), "other")
    return kind if kind in ALWAYS or ONLINE.search(text) else None


def date_of(item: ExternalItem) -> datetime | None:
    """The publisher's date; some feeds only carry it in the address."""
    if item.published_at:
        return item.published_at
    found = re.search(r"/(20\d\d)/(\d\d)/(\d\d)/", item.url)
    try:
        return datetime(*map(int, found.groups())) if found else None
    except ValueError:
        return None


def words(title: str) -> set[str]:
    found = re.findall(r"[a-z]+|\d+|[\u0900-\u097f]+", title.lower().translate(DIGITS))
    # Nepali joins "in", "from" and "of" to the word before them
    return {re.sub(r"(?<=..)(?:बाट|लाई|मा|को|का|की|ले)$", "", w) for w in found} - COMMON


def same_event(a: dict, b: dict) -> bool:
    if abs((a["_when"] - b["_when"]).days) > 3:
        return False
    x, y = a["_words"], b["_words"]
    shared = x & y
    figure = any(w.isdigit() and len(w) >= 2 and not 2000 <= int(w) <= 2100 for w in shared)
    return (figure and len(shared) >= 2) or (len(x | y) > 0 and len(shared) / len(x | y) >= 0.5)


def assess(db: Session) -> list[dict]:
    """Every news and advisory article with how it sorts, newest first."""
    rows = db.scalars(select(ExternalItem).where(ExternalItem.hidden.is_(False), ExternalItem.kind.in_(("news", "official")))
                      .order_by(ExternalItem.id.desc()).limit(2000)).all()
    names = dict(db.execute(select(Source.id, Source.name)).all())
    _, brands = keyword_map(db)
    out = []
    for item in rows:
        text = f"{item.title} {item.excerpt}"
        kind = kind_of(item.title, item.excerpt)
        published = date_of(item)
        out.append({"id": item.id, "kind": kind, "title": item.title, "excerpt": item.excerpt, "url": item.url,
                    "source_id": item.source_id, "source": names.get(item.source_id, "").split(" (")[0],
                    "official": item.kind == "official", "date": published.date().isoformat() if published else None,
                    "language": "ne" if re.search(r"[\u0900-\u097f]", item.title) else "en",
                    "brand": classify(text, brands), "platforms": [n for n, rule in PLATFORMS if rule.search(text)][:4],
                    "provinces": provinces_in(item.title, item.excerpt),
                    "duplicate_of": None, "also": [], "_when": published or item.imported_at, "_words": words(item.title)})
    out.sort(key=lambda s: (s["_when"], s["id"]), reverse=True)
    firsts: list[dict] = []
    for story in (s for s in out if s["kind"]):
        first = next((f for f in firsts if same_event(f, story)), None)
        if first is None:
            firsts.append(story)
            continue
        story["duplicate_of"] = first["id"]
        if story["source"] != first["source"] and all(a["source"] != story["source"] for a in first["also"]):
            first["also"].append({"source": story["source"], "url": story["url"]})
    return out


def annotate(db: Session) -> None:
    """Saves how each article was sorted."""
    have = {m.article_id: m for m in db.scalars(select(ArticleMeta))}
    for s in assess(db):
        row = have.get(s["id"]) or ArticleMeta(article_id=s["id"])
        row.language, row.category = s["language"], s["kind"] or "other"
        row.relevance = "relevant" if s["kind"] else "not_relevant"
        row.verification = "official" if s["official"] else "unverified"
        row.duplicate_of, row.platforms = s["duplicate_of"], ",".join(s["platforms"])
        db.add(row)
    db.commit()


def _buckets(stories: list[dict], days: int) -> list[dict]:
    """Stories per week for short ranges, per month for long ones, including the empty ones."""
    today = utcnow().date()
    if days <= 90:
        starts = [today - timedelta(days=today.weekday() + 7 * n) for n in range(min(days // 7 + 1, 13))]
        key = lambda d: d - timedelta(days=d.weekday())
    else:
        starts, month = [], today.replace(day=1)
        for _ in range(12):
            starts.append(month)
            month = (month - timedelta(days=1)).replace(day=1)
        key = lambda d: d.replace(day=1)
    counts = {d: 0 for d in starts}
    for s in stories:
        if s["date"] and (start := key(date.fromisoformat(s["date"]))) in counts:
            counts[start] += 1
    return [{"start": d.isoformat(), "count": counts[d], "unit": "week" if days <= 90 else "month"} for d in sorted(counts)]


def latest(db: Session, q: str = "", language: str = "", source: str = "", kind: str = "", days: int = 365) -> dict:
    """The news page: scam types, the story list (filtered), its provinces, coverage trends and official advisories."""
    now = utcnow()
    everything = assess(db)
    year = [s for s in everything if s["kind"] and not s["duplicate_of"] and s["_when"] >= now - timedelta(days=365)]

    kinds: dict[str, dict] = {}
    for story in year:  # newest first, so kinds come out ordered by their newest story
        group = kinds.setdefault(story["kind"], {"kind": story["kind"], "count": 0, "latest": story["date"], "stories": []})
        group["count"] += 1
        if len(group["stories"]) < 5:
            group["stories"].append(story)

    needle = q.strip().lower()
    stories = [s for s in year if s["_when"] >= now - timedelta(days=days)
               and (not language or s["language"] == language) and (not kind or s["kind"] == kind)
               and (not source or s["source"] == source) and (not needle or needle in f"{s['title']} {s['excerpt']}".lower())]

    recent = [s for s in year if s["_when"] >= now - timedelta(days=30)]
    before = [s for s in year if now - timedelta(days=60) <= s["_when"] < now - timedelta(days=30)]
    moving = sorted(({"kind": k, "now": sum(s["kind"] == k for s in recent), "before": sum(s["kind"] == k for s in before)}
                     for k in {s["kind"] for s in recent}), key=lambda t: (-t["now"], t["kind"]))
    names = dict(db.execute(select(Brand.slug, Brand.name)).all())
    mentioned: dict[str, int] = {}
    for s in year:
        if s["brand"] in names:
            mentioned[s["brand"]] = mentioned.get(s["brand"], 0) + 1

    public = lambda s: {k: v for k, v in s.items() if not k.startswith("_") and k not in ("source_id", "duplicate_of")}
    ordered = sorted(kinds.values(), key=lambda g: g["kind"] == "other")  # "other" goes last
    for group in ordered:
        group["stories"] = [public(s) for s in group["stories"]]
    advisories = [s for s in everything if s["official"] and s["_when"] >= now - timedelta(days=365)][:5]
    # the map follows the same filters as the list
    by_province = {p: [s for s in stories if p in s["provinces"]] for p in PLACES}
    checked = db.scalar(select(func.max(Source.last_success_at)))
    return {"kinds": ordered, "stories": [public(s) for s in stories[:60]], "total": len(stories),
            "located": sum(bool(s["provinces"]) for s in stories),
            "provinces": [{"key": p, "count": len(found), "stories": [public(s) for s in found[:10]]} for p, found in by_province.items()],
            "sources": sorted({s["source"] for s in year if s["source"]}),
            "trends": {"timeline": _buckets(stories, days), "types": moving[:6],
                       "brands": [{"brand": names[b], "count": n} for b, n in sorted(mentioned.items(), key=lambda t: -t[1])[:6]]},
            "advisories": [public(s) for s in advisories],
            "updated": checked.isoformat() + "Z" if checked else None}
