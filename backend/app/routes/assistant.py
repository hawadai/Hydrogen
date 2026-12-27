"""Cyber Sathi AI. The plan and the free messages are checked here for every request, whatever the page shows.

Conversations, recordings and pictures are used to answer and then dropped. A conversation is stored only for a paid plan whose
owner switched that on.
"""
import asyncio
import json
import logging
from datetime import timezone
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import settings
from ..data import safety_score
from ..database import SessionLocal, get_db
from ..detectors import kit
from ..detectors.message import analyse_message
from ..detectors.risk import assess
from ..detectors.url import InvalidUrl, analyse_url
from ..models import utcnow
from ..models.assistant import AssistantChat, AssistantFeedback, AssistantRecord
from ..schemas import Lang, Strict
from ..services import assistant, assistant_ai as ai, plans
from ..services.assistant import Caller, caller
from ..services.photo_place import ServiceProblem, shrink
from ..utils.privacy import clean_text
from .scan import PAYMENT_RE, SHOT_BYTES, online_signs, qr_result, read_upload, t

log = logging.getLogger("cybersaathi.assistant")
router = APIRouter(prefix="/api/assistant", tags=["assistant"])
SOUND_BYTES = 2_800_000
MAX_CHATS = 20


def problem_text(problem: ServiceProblem, lang: str) -> tuple[int, str, str]:
    status, code, en, ne = {
        "off": (503, "AI_OFF", "The AI is not switched on right now. Emergency help and the guides still work.",
                "AI अहिले खोलिएको छैन। आपतकालीन सहयोग र मार्गदर्शन भने चल्छन्।"),
        "key": (503, "AI_OFF", "The AI service did not accept this website. Emergency help and the guides still work.",
                "AI सेवाले यो वेबसाइट स्वीकार गरेन। आपतकालीन सहयोग र मार्गदर्शन भने चल्छन्।"),
        "busy": (503, "AI_BUSY", "The AI has answered as much as it can for now. Try again in a few minutes.",
                 "AI ले अहिलेका लागि सक्ने जति जवाफ दिइसक्यो। केही मिनेटपछि फेरि प्रयास गर्नुहोस्।"),
        "full": (503, "AI_BUSY", "The AI is very busy right now. Try again in a minute.", "AI अहिले धेरै व्यस्त छ। एक मिनेटपछि फेरि प्रयास गर्नुहोस्।"),
        "blocked": (422, "AI_REFUSED", "The AI could not answer that. Try saying it another way.", "AI ले यसको जवाफ दिन सकेन। अर्को तरिकाले लेखेर हेर्नुहोस्।"),
        "cut": (502, "AI_CUT", "The answer stopped halfway. Try again.", "जवाफ बीचमै रोकियो। फेरि प्रयास गर्नुहोस्।"),
    }.get(problem.why, (502, "AI_DOWN", "The AI did not answer. Try again.", "AI ले जवाफ दिएन। फेरि प्रयास गर्नुहोस्।"))
    return status, code, ne if lang == "ne" else en


class AiProblem(HTTPException):
    def __init__(self, problem: ServiceProblem, lang: str) -> None:
        status, self.code, message = problem_text(problem, lang)
        super().__init__(status, message)


def count(db: Session, who: Caller) -> dict:
    return {"limit": settings.free_daily_messages if who.counters else None, "left": assistant.left(db, who), "resets_at": assistant.resets_at().isoformat()}


# ---------------------------------------------------------------- what this visitor has
@router.get("/me")
def me(who: Caller = Depends(caller), db: Session = Depends(get_db)):
    row = assistant.record(db, who.owner) if who.owner else None
    voices = ai.VOICES["premium" if who.plan == "premium" else "standard"]
    return {
        "plan": who.plan, "expires_at": who.expires_at.replace(tzinfo=timezone.utc) if who.expires_at else None, **count(db, who),
        "now": utcnow().replace(tzinfo=timezone.utc), "available": bool(settings.gemini_api_key), "features": sorted(assistant.FEATURES[who.plan]),
        "voices": [{"id": key, "kind": kind} for key, (_, kind) in voices.items()], "history": bool(row and row.history_enabled), "saved": bool(row),
    }


# ---------------------------------------------------------------- chat
class Turn(Strict):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=6000)


class ChatIn(Strict):
    id: str = Field(pattern=r"^[A-Za-z0-9-]{16,40}$")  # made by the page for each message; a resend keeps it
    messages: list[Turn] = Field(min_length=1, max_length=40)
    language: Lang = "en"  # of the page, for error messages
    reply: Literal["auto", "en", "ne"] = "auto"
    spoken: bool = False

    @field_validator("messages")
    @classmethod
    def ends_with_a_question(cls, value: list[Turn]) -> list[Turn]:
        if value[-1].role != "user" or len(value[-1].text) > 4000:
            raise ValueError("The last message must be yours, with at most 4,000 characters.")
        return value


def turns_for_ai(messages: list[Turn]) -> tuple[list[dict], bool]:
    """The recent part of the talk, cleaned. Also says whether something was hidden in the newest message."""
    recent, size = [], 0
    for turn in reversed(messages[-14:]):
        text = clean_text(turn.text).strip()
        size += len(text)
        if recent and size > 14_000:
            break
        recent.append((turn.role, text))
    recent.reverse()
    while recent[0][0] != "user":  # Google wants the talk to start with the person
        recent.pop(0)
    turns, hidden = [], False
    for role, text in recent:
        clean, marks = assistant.hide(text) if role == "user" else (text, {})
        hidden = role == "user" and (bool(marks) or "[hidden]" in clean)
        if turns and turns[-1]["role"] == role:
            turns[-1]["text"] += f"\n\n{clean}"
        else:
            turns.append({"role": role, "text": clean})
    return turns, hidden


@router.post("/chat")
async def chat(req: ChatIn, who: Caller = Depends(caller)):
    """One JSON object per line: pieces of the answer, then `done` with the buttons and what is left, or `error`."""
    question = clean_text(req.messages[-1].text).strip()
    if not question:
        raise HTTPException(422, t(req.language, "Write a message first.", "पहिले सन्देश लेख्नुहोस्।"))
    if req.spoken:
        who.need("live")
    who.pause("chat", 15, 150)
    if not settings.gemini_api_key:
        raise AiProblem(ServiceProblem("off"), req.language)
    lang = req.reply if req.reply != "auto" else "en" if assistant.language_of(question) == "en" else "ne"
    turns, hidden = turns_for_ai(req.messages)
    reserved = assistant.message(who, req.id, question)
    turn = await run_in_threadpool(reserved.__enter__)  # refused here, before any answer starts, when the day's messages are used

    async def answer():
        def line(kind: str, **data) -> str:
            return json.dumps({"type": kind, **data}, ensure_ascii=False, default=str) + "\n"

        out = assistant.Outflow(lang)
        try:
            yield line("start", language=lang, hidden=hidden)
            async for piece in ai.talk(turns, lang, who.plan == "premium", req.spoken):
                if piece is None:  # the answer begins again: the page drops what it has
                    out = assistant.Outflow(lang)
                    yield line("start", language=lang, hidden=hidden)
                elif ready := out.feed(piece):
                    turn.done = turn.done or bool(ready.strip())  # counted from here on, also when the page is closed halfway
                    yield line("text", text=ready)
            if rest := out.end():
                turn.done = turn.done or bool(rest.strip())
                yield line("text", text=rest)
            if not turn.done:
                raise ServiceProblem("down")
            with SessionLocal() as db:
                yield line("done", actions=out.actions, **count(db, who))
        except ServiceProblem as problem:
            turn.done = False  # an answer that failed on our side is not counted
            _, code, message = problem_text(problem, req.language)
            yield line("error", code=code, message=message)
        finally:
            reserved.__exit__(None, None, None)

    return StreamingResponse(answer(), media_type="application/x-ndjson", headers={"X-Accel-Buffering": "no"})


class FeedbackIn(Strict):
    helpful: bool


@router.post("/feedback", status_code=204)
def feedback(req: FeedbackIn, who: Caller = Depends(caller), db: Session = Depends(get_db)):
    who.pause("feedback", 10, 60)
    day, column = plans.today(), AssistantFeedback.helpful if req.helpful else AssistantFeedback.unhelpful
    for _ in range(2):
        if db.execute(update(AssistantFeedback).where(AssistantFeedback.day == day).values({column: column + 1})).rowcount:
            db.commit()
            return
        try:
            db.add(AssistantFeedback(day=day, helpful=int(req.helpful), unhelpful=int(not req.helpful)))
            db.commit()
            return
        except IntegrityError:  # another answer was marked at the same moment
            db.rollback()


# ---------------------------------------------------------------- scam check
RANK = {level: n for n, level in enumerate(ai.LEVELS)}
FROM_RULES = {"unknown": "insufficient", "low": "low", "moderate": "suspicious", "high": "high"}


@router.post("/check")
async def check(file: UploadFile | None = File(None), text: str = Form("", max_length=5000), language: Lang = Form("en"),
                id: str = Form(pattern=r"^[A-Za-z0-9-]{16,40}$"), who: Caller = Depends(caller), db: Session = Depends(get_db)):
    """A risk card: this site's own rules and lists, the links, any QR code, and the AI's reading. The most worrying one decides."""
    if file is not None:
        who.need("screenshot")
    full = "advanced_check" in assistant.FEATURES[who.plan]
    words = clean_text(text).strip()
    if not words and file is None:
        raise HTTPException(422, t(language, "Paste a message or link, or add a screenshot.", "सन्देश वा लिंक टाँस्नुहोस्, वा स्क्रिनसट राख्नुहोस्।"))
    who.pause("check", 8, 60)
    picture = codes = None
    if file is not None:
        data = await read_upload(file, SHOT_BYTES)
        picture = await run_in_threadpool(shrink, data)  # checks that it is a real picture and drops its hidden details
        codes = await run_in_threadpool(kit.read_qr, data)

    reserved = assistant.message(who, id, words)
    turn = await run_in_threadpool(reserved.__enter__)
    # The code's link is looked up while the AI reads the picture, so nobody waits for one after the other.
    code_check = asyncio.create_task(qr_result(codes, True, db, language)) if codes else None
    try:
        verdict = problem = None
        try:
            verdict = await ai.check(assistant.hide(words)[0], picture, language, who.plan == "premium")
        except ServiceProblem as exc:
            problem = exc
            if picture and not codes and not words:  # nothing else could read the picture
                raise AiProblem(exc, language) from None
        seen = "\n".join(filter(None, [words, clean_text(verdict.words) if verdict else ""]))
        found, details = analyse_message(seen, language)
        hosts, lookups = [], []
        for link in details["links"]:
            if not full or len(hosts) == 2 or link["host"] in hosts:
                continue
            try:
                _, about = analyse_url(link["url"], language)
            except InvalidUrl:
                continue
            hosts.append(link["host"])
            lookups.append(online_signs(link["url"], about, language))
        online = [asked[0] for asked in await asyncio.gather(*lookups) if asked]
        if code_check:
            online.append((await code_check).indicators)
        for signs in online:
            found += [sign for sign in signs if sign.code not in {f.code for f in found}]
        rules = assess("message", found, language, insufficient=len(seen.split()) < 4 and not hosts)
        level = FROM_RULES[rules.risk_level]
        if level == "high" and rules.risk_score >= 90:
            level = "critical"
        if verdict:
            # The AI alone can raise it to high; critical needs a warning sign this site found as well.
            limit = "critical" if level in ("suspicious", "high", "critical") else "high"
            level = max(level, min(verdict.level, limit, key=RANK.get), key=RANK.get)
        if level == "low" and (PAYMENT_RE.search(seen) or not verdict or verdict.level == "insufficient"):
            level = "insufficient"  # "low" would read as "this is fine", which a receipt or half a check cannot show
        signs = [{"title": sign.title, "quote": sign.evidence, "why": sign.description, "by": "rules"} for sign in rules.indicators if sign.severity != "info"]
        signs += [{"title": "", "quote": sign.quote, "why": sign.why, "by": "ai"} for sign in (verdict.signs if verdict else [])]
        clean = lambda values: [assistant.scrub(value, language) for value in values]  # noqa: E731
        turn.done = verdict is not None  # without the AI's part it is not counted
        await run_in_threadpool(reserved.__exit__, None, None, None)
        reserved = None
        return {
            "level": level, "kind": verdict.kind if verdict else "", "explanation": clean([verdict.explanation])[0] if verdict else rules.summary,
            "signs": signs[:8] if full else signs[:3], "now": (clean(verdict.now) if verdict else []) or rules.recommendations,
            "consequences": clean(verdict.consequences) if full and verdict else [], "prevent": clean(verdict.prevent) if full and verdict else [],
            "locked": not full, "online": hosts, "ai": verdict is not None, "note": "" if verdict else problem_text(problem, language)[2],
            "report": level in ("high", "critical"), "language": language, **count(db, who),
        }
    finally:
        if code_check:
            code_check.cancel()  # does nothing once it has finished
        if reserved:
            reserved.__exit__(None, None, None)


# ---------------------------------------------------------------- voice
@router.post("/listen")
async def listen(file: UploadFile = File(...), language: Lang = Form("en"), who: Caller = Depends(caller)):
    """Speech to text. The recording is used once and never written to disk or the database."""
    who.need("voice")
    who.pause("listen", 12, 150)
    data = await read_upload(file, SOUND_BYTES)
    if not ai.speech_file(data):
        raise HTTPException(422, t(language, "This recording cannot be used. Try again, up to one minute.", "यो रेकर्डिङ प्रयोग गर्न मिलेन। एक मिनेटसम्म फेरि बोल्नुहोस्।"))
    try:
        return {"text": clean_text(await ai.listen(data))}
    except ServiceProblem as problem:
        raise AiProblem(problem, language) from None


class SpeakIn(Strict):
    text: str = Field(min_length=1, max_length=1800)
    language: Lang
    voice: str = Field(default="asha", max_length=12)


@router.post("/speak")
async def speak(req: SpeakIn, who: Caller = Depends(caller)):
    """MP3 that can be played while it is still arriving. A problem before the first sound is an ordinary error."""
    who.need("voice")
    who.pause("speak", 25, 250)
    text = " ".join(clean_text(req.text).split())
    if not any(ch.isalnum() for ch in text):
        raise HTTPException(422, "There is nothing to read.")
    pieces = ai.speak(text, req.language, req.voice, who.plan == "premium")
    try:
        first = await anext(pieces)
    except ServiceProblem as problem:
        raise AiProblem(problem, req.language) from None

    async def sound():
        yield first
        async for piece in pieces:
            yield piece

    return StreamingResponse(sound(), media_type="audio/mpeg", headers={"X-Accel-Buffering": "no"})


# ---------------------------------------------------------------- complaint letter
class ComplaintIn(Strict):
    kind: Literal["money", "account", "fake_profile", "blackmail", "leak", "other"]
    story: str = Field(min_length=10, max_length=3000)
    when: str = Field(default="", max_length=60)
    where: str = Field(default="", max_length=120)
    amount: str = Field(default="", max_length=40)
    transaction: str = Field(default="", max_length=80)
    suspect: str = Field(default="", max_length=300)
    language: Lang = "en"


SUBJECT = {
    "money": ("Online financial fraud", "विद्युतीय माध्यमबाट भएको आर्थिक ठगी"), "account": ("Hacked account", "अकाउन्ट ह्याक भएको"),
    "fake_profile": ("Fake profile in my name", "मेरो नाममा नक्कली प्रोफाइल बनाइएको"), "blackmail": ("Online threats and blackmail", "अनलाइन धम्की र ब्ल्याकमेल"),
    "leak": ("My personal information published without consent", "मेरो अनुमतिबिना व्यक्तिगत विवरण सार्वजनिक गरिएको"), "other": ("Cybercrime", "साइबर अपराध"),
}


def letter(req: ComplaintIn, body: str, ne: bool) -> str:
    """Places for identity and account numbers stay empty: the person fills them in on their own copy."""
    facts = [(("मिति र समय" if ne else "Date and time"), req.when), (("एप वा वेबसाइट" if ne else "App or website"), req.where),
             (("रकम" if ne else "Amount"), req.amount), (("कारोबार ID" if ne else "Transaction ID"), req.transaction),
             (("आरोपितको नम्बर, प्रोफाइल वा लिंक" if ne else "Other person's number, profile or link"), req.suspect)]
    lines = [f"{name}: {clean_text(value).strip()}" for name, value in facts if value.strip()]
    if req.kind == "money":
        lines.append("मेरो बैंक वा वालेट: [बैंक/वालेटको नाम], खाता: [खाता नम्बर]" if ne else "My bank or wallet: [bank or wallet name], account: [account number]")
    subject = SUBJECT[req.kind][1 if ne else 0]
    if ne:
        return "\n".join(["मिति: [मिति]", "", "श्रीमान् प्रमुखज्यू,", "नेपाल प्रहरी साइबर ब्यूरो, भोटाहिटी, काठमाडौँ", "", f"विषय: {subject} सम्बन्धमा उजुरी।", "",
                          "महोदय,", "", body, "", *lines, "", "यससाथ प्रमाणका स्क्रिनसट, लिंक र कारोबारका कागजात तथा मेरो परिचयपत्रको प्रतिलिपि संलग्न छ।",
                          "यस विषयमा आवश्यक छानबिन गरी कारबाही गरिदिनुहुन अनुरोध गर्दछु।", "", "निवेदक", "नाम: [पूरा नाम]", "ठेगाना: [ठेगाना]",
                          "परिचयपत्र नं.: [नागरिकता / राष्ट्रिय परिचयपत्र / राहदानी नम्बर]", "फोन: [फोन नम्बर]", "इमेल: [इमेल]", "हस्ताक्षर: ____________"])
    return "\n".join(["Date: [date]", "", "To the Chief,", "Nepal Police Cyber Bureau, Bhotahiti, Kathmandu", "", f"Subject: Complaint about: {subject}", "",
                      "Dear Sir or Madam,", "", body, "", *lines, "", "I attach screenshots, links and transaction records as evidence, and a copy of my identity document.",
                      "I request you to look into this and take the necessary action.", "", "Applicant", "Name: [full name]", "Address: [address]",
                      "Identity document no.: [citizenship / national ID / passport number]", "Phone: [phone number]", "Email: [email]", "Signature: ____________"])


@router.post("/complaint")
async def complaint(req: ComplaintIn, who: Caller = Depends(caller)):
    """Two drafts, English and Nepali. Nothing is sent to anyone: the person reads, changes and hands them in."""
    who.need("complaint")
    who.pause("complaint", 5, 30)
    notes, marks = assistant.hide(clean_text(req.story), name_sites=False)
    try:
        story = await ai.story(notes, who.plan == "premium")
        en, ne, note = story.en, story.ne, ""
    except ServiceProblem as problem:  # the person's own words are still a usable letter
        en = ne = notes
        note = problem_text(problem, req.language)[2]
    return {"en": letter(req, assistant.bring_back(en.strip(), marks), False), "ne": letter(req, assistant.bring_back(ne.strip(), marks), True),
            "ai": not note, "note": note}


# ---------------------------------------------------------------- safety score, weekly plan and report
class ScoreIn(Strict):
    answers: dict[str, Literal[0, 1, 2]]
    language: Lang = "en"
    save: bool = False

    @field_validator("answers")
    @classmethod
    def every_area(cls, value: dict) -> dict:
        if set(value) != set(safety_score.AREAS):
            raise ValueError("Answer every question.")
        return value


@router.get("/score")
def score_questions(language: Lang = "en", who: Caller = Depends(caller), db: Session = Depends(get_db)):
    who.need("score")
    row = assistant.record(db, who.owner)
    return {"questions": safety_score.questions(language), "past": (row.scores or []) if row and who.plan == "premium" else []}


@router.post("/score")
def score(req: ScoreIn, who: Caller = Depends(caller), db: Session = Depends(get_db)):
    who.need("score")
    result = safety_score.grade(req.answers, req.language)
    premium = who.plan == "premium"
    if req.save and premium:
        row = own_record(db, who)
        row.scores = [*(row.scores or []), {"at": f"{utcnow():%Y-%m-%dT%H:%M:%SZ}", "score": result["score"], "band": result["band"]}][-24:]
        db.commit()
    return {**result, "week": safety_score.week(req.answers, req.language) if premium else None}


class Tick(Strict):
    text: str = Field(min_length=1, max_length=300)
    done: bool


class ReportIn(ScoreIn):
    checklist: list[Tick] = Field(default_factory=list, max_length=60)


@router.post("/report")
def report(req: ReportIn, who: Caller = Depends(caller)):
    who.need("report")
    who.pause("report", 6, 60)
    from ..services import assistant_report  # the PDF library is slow to load, and most requests never need it
    data = assistant_report.build(req.answers, [(clean_text(item.text), item.done) for item in req.checklist], req.language)
    return Response(data, media_type="application/pdf", headers={"Content-Disposition": 'attachment; filename="cyber-safety-report.pdf"'})


# ---------------------------------------------------------------- the saved record: settings, checklists, removal requests
class Removal(Strict):
    id: str = Field(pattern=r"^[A-Za-z0-9-]{4,40}$")
    what: str = Field(min_length=1, max_length=160)
    where: str = Field(default="", max_length=300)
    status: Literal["prepared", "submitted", "waiting", "follow_up", "confirmed"]
    updated: str = Field(max_length=30)


class RecordData(Strict):
    """No field here is for a password, code or account number, and the page never asks for one."""

    reply: Literal["auto", "en", "ne"] = "auto"
    voice: str = Field(default="asha", max_length=12)
    auto: bool = False
    speed: float = Field(default=1, ge=0.5, le=2)
    ticks: dict[str, bool] = Field(default_factory=dict, max_length=200)
    removals: list[Removal] = Field(default_factory=list, max_length=50)
    updated: str = Field(default="", max_length=30)

    @field_validator("ticks")
    @classmethod
    def short_names(cls, value: dict) -> dict:
        if any(len(key) > 60 for key in value):
            raise ValueError("A checklist name is too long.")
        return value


def own_record(db: Session, who: Caller) -> AssistantRecord:
    row = assistant.record(db, who.owner)
    if row is None:
        db.add(AssistantRecord(owner=who.owner))
        try:
            db.commit()
        except IntegrityError:  # another tab made it first
            db.rollback()
        assistant.purge(db)
        row = assistant.record(db, who.owner)
    return row


def known(who: Caller = Depends(caller)) -> Caller:
    """Reading and deleting stay possible after a plan has ended."""
    if not who.owner:
        raise plans.PlanProblem("PLAN_NEEDED", "This is part of the Standard and Premium plans.")
    return who


@router.get("/record")
def read_record(who: Caller = Depends(known), db: Session = Depends(get_db)):
    row = assistant.record(db, who.owner)
    return {"data": row.data if row else None, "history": bool(row and row.history_enabled)}


@router.put("/record")
def write_record(req: RecordData, who: Caller = Depends(known), db: Session = Depends(get_db)):
    who.need("tracker")
    own_record(db, who).data = req.model_dump()
    db.commit()
    return {"success": True}


@router.delete("/record", status_code=204)
def erase_record(who: Caller = Depends(known), db: Session = Depends(get_db)):
    """Everything the assistant stored for this person."""
    db.execute(delete(AssistantChat).where(AssistantChat.owner == who.owner))
    db.execute(delete(AssistantRecord).where(AssistantRecord.owner == who.owner))
    db.commit()


# ---------------------------------------------------------------- saved conversations, only after the person agreed
class Consent(Strict):
    on: bool


class SavedTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=6000)
    at: str = Field(default="", max_length=30)


class SaveIn(Strict):
    messages: list[SavedTurn] = Field(min_length=1, max_length=60)


@router.put("/history")
def set_history(req: Consent, who: Caller = Depends(known), db: Session = Depends(get_db)):
    if req.on:
        who.need("history")
    own_record(db, who).history_enabled = req.on
    if not req.on:
        db.execute(delete(AssistantChat).where(AssistantChat.owner == who.owner))
    db.commit()
    return {"history": req.on}


@router.get("/chats")
def chats(who: Caller = Depends(known), db: Session = Depends(get_db)):
    rows = db.scalars(select(AssistantChat).where(AssistantChat.owner == who.owner).order_by(AssistantChat.updated_at.desc()).limit(MAX_CHATS))
    return {"chats": [{"id": row.id, "at": row.updated_at.replace(tzinfo=timezone.utc),
                       "title": next((m["text"][:80] for m in row.messages or [] if m["role"] == "user"), "")} for row in rows]}


def own_chat(db: Session, who: Caller, chat_id: str) -> AssistantChat:
    row = db.get(AssistantChat, chat_id)
    if not row or row.owner != who.owner:
        raise HTTPException(404, "This conversation was not found.")
    return row


@router.get("/chats/{chat_id}")
def read_chat(chat_id: str, who: Caller = Depends(known), db: Session = Depends(get_db)):
    return {"messages": own_chat(db, who, chat_id).messages or []}


@router.put("/chats/{chat_id}")
def save_chat(chat_id: str, req: SaveIn, who: Caller = Depends(known), db: Session = Depends(get_db)):
    who.need("history")
    row = assistant.record(db, who.owner)
    if not row or not row.history_enabled:
        raise HTTPException(403, "Saving conversations is switched off.")
    # Passwords, numbers and addresses are taken out before the text is stored, encrypted.
    messages = [{"role": m.role, "at": m.at, "text": assistant.hide(clean_text(m.text))[0] if m.role == "user" else clean_text(m.text)} for m in req.messages]
    if len(chat_id) != 36:
        raise HTTPException(422, "This conversation cannot be saved.")
    saved = db.get(AssistantChat, chat_id)
    if saved and saved.owner != who.owner:
        raise HTTPException(404, "This conversation was not found.")
    if saved:
        saved.messages = messages
    else:
        db.add(AssistantChat(id=chat_id, owner=who.owner, messages=messages))
        db.flush()
        if (db.scalar(select(func.count()).select_from(AssistantChat).where(AssistantChat.owner == who.owner)) or 0) > MAX_CHATS:
            oldest = db.scalars(select(AssistantChat.id).where(AssistantChat.owner == who.owner).order_by(AssistantChat.updated_at.desc()).offset(MAX_CHATS)).all()
            db.execute(delete(AssistantChat).where(AssistantChat.id.in_(oldest)))
    db.commit()
    return {"success": True}


@router.delete("/chats/{chat_id}", status_code=204)
def delete_chat(chat_id: str, who: Caller = Depends(known), db: Session = Depends(get_db)):
    db.delete(own_chat(db, who, chat_id))
    db.commit()
