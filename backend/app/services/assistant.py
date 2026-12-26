"""Cyber Sathi AI: who may use what, the free daily messages, and keeping words clean on the way in and out."""
import re
import unicodedata
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, time, timedelta, timezone

from fastapi import Header, HTTPException, Request
from sqlalchemy import delete
from sqlalchemy.orm import Session

from ..config import settings
from ..data.emergency import CONTACTS
from ..database import SessionLocal
from ..middleware.security import client_ip, limiter
from ..models import utcnow
from ..models.assistant import AssistantChat, AssistantRecord
from ..models.plans import DailyUse
from ..utils.privacy import CODE_RE, EMAIL_RE, URL_RE, _host_only, cap_runs, defang, keyed_hash
from . import plans
from .dashboard_stats import today
from .plans import PlanProblem

STANDARD = {"voice", "screenshot", "advanced_check", "complaint", "tracker", "score", "history"}
PREMIUM = STANDARD | {"live", "premium_voices", "report", "score_history", "week"}
FEATURES = {"free": set(), "standard": STANDARD, "premium": PREMIUM}
NEPAL = timezone(timedelta(hours=5, minutes=45))
KEEP_DAYS = 365  # records nobody opened for this long are deleted


# ---------------------------------------------------------------- who is asking
@dataclass
class Caller:
    """The plan always comes from the database, by the private key. Nothing the browser says about its plan is used."""

    plan: str
    owner: str | None  # whose record this is: a plan key's or a family member's id
    known: bool
    expires_at: datetime | None
    counters: list[tuple[str, int]]
    pace: str

    def need(self, feature: str) -> None:
        if feature in FEATURES[self.plan]:
            return
        if feature in STANDARD:
            raise PlanProblem("PLAN_NEEDED", "This is part of the Standard and Premium plans.")
        raise PlanProblem("PREMIUM_NEEDED", "This is part of the Premium plan.")

    def pause(self, kind: str, a_minute: int, an_hour: int) -> None:
        """Paid plans have no daily limit. This only stops automated misuse."""
        if not (limiter.allow(f"{kind}:{self.pace}", a_minute) and limiter.allow(f"{kind}h:{self.pace}", an_hour, 3600)):
            raise HTTPException(429, "Too many requests at once. Please wait a minute and try again.")


def counters(request: Request, visitor: str, device: str) -> list[tuple[str, int]]:
    """Free messages are counted by browser, by device on this network (so clearing the browser does not start again) and,
    loosely, by network. All three are scrambled and change every day."""
    limit, day, address = settings.free_daily_messages, today(), client_ip(request)
    network = keyed_hash(f"ai:network:{day}:{address}")
    if not re.fullmatch(r"[A-Za-z0-9-]{16,64}", visitor):
        return [(network, limit)]
    agent = request.headers.get("user-agent", "")[:300]
    return [(keyed_hash(f"ai:visitor:{day}:{visitor}"), limit), (keyed_hash(f"ai:device:{day}:{address}:{agent}:{device[:200]}"), limit),
            (network, limit * plans.SHARED)]


def caller(request: Request, x_plan_key: str = Header(default=""), x_visitor: str = Header(default=""), x_device: str = Header(default="")) -> Caller:
    """Route dependency."""
    with SessionLocal() as db:
        row, member = plans.seat(db, x_plan_key)
    plan = plans.plan_of(row)
    free = counters(request, x_visitor, x_device) if plan == "free" else []
    owner = member.id if member else row.id if row else None
    return Caller(plan=plan, owner=owner, known=bool(row or member), expires_at=row.expires_at if plan != "free" else None, counters=free,
                  pace=owner or free[0][0])


def resets_at() -> datetime:
    """Midnight in Nepal."""
    return datetime.combine(today() + timedelta(days=1), time(), NEPAL)


def left(db: Session, who: Caller) -> int | None:
    return min((max(0, limit - plans.used(db, owner)) for owner, limit in who.counters), default=None)


# ---------------------------------------------------------------- free messages
class Message:
    """One message being answered. It is reserved first, so messages sent at the same moment cannot pass the limit, and given
    back unless `done` was set. The same message sent again after a lost connection is answered without counting twice."""

    def __init__(self) -> None:
        self.done = False


@contextmanager
def message(who: Caller, request_id: str, text: str):
    turn, taken = Message(), []
    mark = keyed_hash(f"ai:sent:{who.pace}:{request_id}:{text}")
    if who.counters:
        with SessionLocal() as db:
            if plans.take(db, mark, 1):
                for owner, limit in who.counters:
                    if not plans.take(db, owner, limit):
                        undo(db, taken, mark)
                        raise PlanProblem("MESSAGE_LIMIT", "You have used today's free messages. They start again at midnight, Nepal time.")
                    taken.append(owner)
            elif not plans.take(db, keyed_hash(f"again:{mark}"), 2):
                raise HTTPException(409, "This message was already answered.")
    try:
        yield turn
    finally:
        if taken and not turn.done:
            with SessionLocal() as db:
                undo(db, taken, mark)


def undo(db: Session, taken: list[str], mark: str) -> None:
    for owner in taken:
        plans.give_back(db, owner)
    db.execute(delete(DailyUse).where(DailyUse.owner == mark))
    db.commit()


# ---------------------------------------------------------------- the saved record
def record(db: Session, owner: str) -> AssistantRecord | None:
    return db.get(AssistantRecord, owner)


def purge(db: Session) -> None:
    old = utcnow() - timedelta(days=KEEP_DAYS)
    for table in (AssistantRecord, AssistantChat):
        db.execute(delete(table).where(table.updated_at < old))
    db.commit()


# ---------------------------------------------------------------- language
STRONG = set("mero malai hamro timro tapai tapaiko tapailai bhayo bhako vayo vako chha xa chaina chhaina xaina garne garnu garnus garera garyo gareko kasari "
             "kasto aba aaba paisa gayo harayo hajur kati kaha bata pani thyo huncha hunxa sakincha sakinxa aayo ayo khata chori thagi sahayog "
             "chahiyo kosle kasle usle maile haru pathayo pathaunu hataune hatauna parcha parxa bujhina dhanyabad namaste".split())
WEAK = set("yo tyo ho ki ke k ko ma le lai cha ani ra kina hola na ta ni".split())


def language_of(text: str) -> str:
    """en, ne (Devanagari) or roman (Nepali in English letters)."""
    letters = [ch for ch in text if ch.isalpha()]
    if letters and sum("\u0900" <= ch <= "\u097f" for ch in letters) / len(letters) > 0.25:
        return "ne"
    words = re.findall(r"[a-z]+", text.lower())
    strong, weak = sum(w in STRONG for w in words), sum(w in WEAK for w in words)
    return "roman" if strong + weak >= 2 and (2 * strong + weak) / len(words) >= 0.3 else "en"


# ---------------------------------------------------------------- words going out to Google
SECRET_RE = re.compile(r"(?i)\b(password|passcode|passwd|pin|mpin|otp|cvv|cvc)\b(\s*(?:is|was|ho|:|=|-)\s*)(\S+)|(पासवर्ड|पिन|ओटीपी)(\s*(?:हो|:|=|-)\s*)(\S+)")
PHRASE_RE = re.compile(r"(?i)((?:seed|recovery|backup|secret)\s+(?:phrase|words?)\W+(?:is\W+|are\W+)?)((?:[a-z]{3,8}[\s,]+){9,}[a-z]{3,8})")
MONEY = r"(?:rs\.?|npr|रु\.?|रू\.?|\$|usd|inr)"
SPARE_RE = re.compile(rf"(?i){MONEY}\s*[\d,]+(?:\.\d+)?(?![\d-])|(?<![\d-])[\d,]{{1,12}}(?=\s*(?:rupees|rupiya|rupaiya|hajar|lakh|रुपैयाँ|रुपैया|हजार|लाख|{MONEY}))"
                      r"|(?<!\d)(?:19|20)\d\d(?!\d)")
# "15000 pathaye", "sent 2500": an amount beside a word for paying, in a text that is not about a code
PAID = r"(?:sent|send|paid|pay|lost|transferred|deposited|paisa|pathaye\w*|pathaidiye\w*|pathauna|tire\w*|tiryo|gayo|gumaye|पैसा|रकम|पठाए\w*|तिरे\w*|गुमाए\w*)"
PAID_RE = re.compile(rf"(?i)(?<!\w){PAID}\s+(\d{{3,5}}0)(?![\d,.-]*\d)|(?<![\d,.-])(\d{{3,5}}0)\s+{PAID}")
CODE_TALK_RE = re.compile(r"(?i)\b(?:otp|m?pin|code|password|cvv|cvc)\b|कोड|पिन|ओटीपी|पासवर्ड")
NUMBER_RE = re.compile(r"\+?\d(?:[\s-]?\d){6,}|(?<![\d,.])\d{4,6}(?![\d,.])")
NOT_SECRET = {"a", "the", "my", "not", "for", "and", "or", "to", "it", "in", "what", "reset", "change"}


def _secret(m: re.Match) -> str:
    word, gap, value = (m.group(1), m.group(2), m.group(3)) if m.group(1) else (m.group(4), m.group(5), m.group(6))
    return m.group(0) if value.lower().strip(".,!?") in NOT_SECRET else f"{word}{gap}[hidden]"


def hide(text: str, name_sites: bool = True) -> tuple[str, dict[str, str]]:
    """Takes secrets and personal details out. Returns the cleaned text and what each numbered mark stands for. Passwords, codes
    and recovery phrases get no mark, so they cannot come back."""
    text = PHRASE_RE.sub(r"\1[hidden]", cap_runs(text))
    text = SECRET_RE.sub(_secret, text)
    text = CODE_RE.sub(lambda m: f"{m.group(1)}{m.group(2)}[hidden]" if any(c.isdigit() for c in m.group(3)) else m.group(0), text)
    marks: dict[str, str] = {}

    def mark(name: str, value: str) -> str:
        marks[name] = re.sub("\ue000(\\d+)\ue001", lambda m: list(marks.values())[int(m.group(1))], value)
        return f"\ue000{len(marks) - 1}\ue001"  # stands in until the end, so a later step cannot change it; clean_text removes these from input

    def link(m: re.Match) -> str:  # the site's name matters for the advice; the rest of a link can hold personal details
        site = f": {defang(_host_only(m.group(0)))}" if name_sites else ""
        return mark(f"[link {len(marks) + 1}{site}]", m.group(0))

    text = EMAIL_RE.sub(lambda m: mark(f"[email {len(marks) + 1}]", m.group(0)), text)
    text = URL_RE.sub(link, text)
    kept = [m.span() for m in SPARE_RE.finditer(text)]  # amounts and years are not personal, and the advice depends on them
    if not CODE_TALK_RE.search(text):
        kept += [m.span(m.lastindex) for m in PAID_RE.finditer(text)]

    def number(m: re.Match) -> str:
        if any(start <= m.start() and m.end() <= end for start, end in kept):
            return m.group(0)
        return mark(f"[number {len(marks) + 1}]", m.group(0)) if sum(ch.isdigit() for ch in m.group(0)) > 6 else "[hidden]"

    text = NUMBER_RE.sub(number, text)
    names = list(marks)
    return re.sub("\ue000(\\d+)\ue001", lambda m: names[int(m.group(1))], text), marks


def bring_back(text: str, marks: dict[str, str]) -> str:
    for name, value in marks.items():
        text = text.replace(name, value)
    return text


# ---------------------------------------------------------------- words coming back from Google
ACTIONS = ("rescue", "scam", "breach", "report", "recover", "remove", "score", "learn")
VERIFIED = {
    "cyberbureau.nepalpolice.gov.np", "nepalpolice.gov.np", "haveibeenpwned.com", "stopncii.org", "takeitdown.ncmec.org", "nrb.org.np", "dofe.gov.np",
    "esewa.com.np", "khalti.com", "connectips.com", "facebook.com", "instagram.com", "whatsapp.com", "google.com", "account.live.com", "tiktok.com",
    "lookup.icann.org",
}


def _digits(value: str) -> str:
    plain = "".join(str(unicodedata.digit(ch)) for ch in value if ch.isdigit())
    return (plain.removeprefix("977") if len(plain) > 10 else plain).lstrip("0")


KNOWN_NUMBERS = {_digits(phone) for contact in CONTACTS.values() for phone in contact["phones"] if len(phone) > 6} | {"16600141516"}
KNOWN_EMAILS = {contact["email"] for contact in CONTACTS.values() if contact["email"]}
PHONE_RE = re.compile(r"\+?\d[\d\s()-]{5,}\d")
FOREIGN_RE = re.compile(r"(?<![\d,.])(?:1930|१९३०|155260)(?![\d,.])|\b[\w.-]+\.gov\.in\b\S*")  # Indian helpline and portal


def verified(host: str) -> bool:
    host = host.lower().split(":")[0].removeprefix("www.")
    return any(host == known or host.endswith(f".{known}") for known in VERIFIED)


def scrub(text: str, lang: str) -> str:
    """The AI can make up a phone number or address. Only ones this site has checked get through."""
    gone = "[नम्बर हटाइयो]" if lang == "ne" else "[number removed]"

    def phone(m: re.Match) -> str:
        value, plain = m.group(0), _digits(m.group(0))
        if re.fullmatch(r"\d{4}-\d{1,2}-\d{1,2}", value) or any(plain.startswith(known) for known in KNOWN_NUMBERS):
            return value
        looks = re.search(r"[\s()+-]", value) or value[0] in "0०" or re.match(r"9[678]|1660|1800|९[६७८]", value)
        return gone if looks else value

    def site(m: re.Match) -> str:
        link = m.group(0).rstrip(".,;:!?)*")
        return (link if verified(_host_only(link)) else defang(_host_only(link))) + m.group(0)[len(link):]

    text = FOREIGN_RE.sub(gone, text)
    text = EMAIL_RE.sub(lambda m: m.group(0) if m.group(0).lower() in KNOWN_EMAILS else "[email]", text)
    text = URL_RE.sub(site, text)
    return PHONE_RE.sub(phone, text)


class Outflow:
    """Cleans an answer while it streams. The end of the text is held back while it could still be half a number, a link or the
    closing line that names the buttons."""

    HOLD_RE = re.compile(r"(?:\[\[go:.*|[+(\d][\d\s()-]*|\S+)\Z", re.S)

    def __init__(self, lang: str) -> None:
        self.lang, self.waiting, self.actions = lang, "", []

    def feed(self, text: str) -> str:
        self.waiting += text
        cut = self.waiting.find("[[go:")
        if cut < 0:
            held = self.HOLD_RE.search(self.waiting)
            cut = held.start() if held else len(self.waiting)
        ready, self.waiting = self.waiting[:cut], self.waiting[cut:]
        return scrub(ready, self.lang)

    def end(self) -> str:
        rest, _, marker = self.waiting.partition("[[go:")
        self.waiting = ""
        self.actions = [name for name in dict.fromkeys(re.findall(r"[a-z]+", marker)) if name in ACTIONS][:3]
        return scrub(rest, self.lang)
