"""Extra redaction for scam messages, language detection, suspicious phrases and message grouping."""
import json
import re
from functools import lru_cache
from pathlib import Path

from ..utils.privacy import clean_text, redact

_NAME_LEAD = r"dear|mr\.?|mrs\.?|ms\.?|shri|sri|my name is|i am|this is|mero naam|mero nam"
NAME_RE = re.compile(rf"(?i:\b({_NAME_LEAD})\b)(\s+)(?!(?:Customer|Sir|Madam|User|Member|The|A|An|From|Your)\b)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)")
NAME_NE_RE = re.compile(r"(श्रीमती|श्री|मेरो नाम)(\s+)([ऀ-ॣ]+)")
HANDLE_RE = re.compile(r"(?<![\w\[])@[A-Za-z0-9_.]{3,}")
# Transaction ids and similar: 6+ characters mixing capitals and digits.
REF_RE = re.compile(r"\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6,}\b")

ROMAN_NEPALI = {"tapai", "tapaiko", "hajur", "paisa", "pathaunu", "pathau", "garnu", "garnuhos", "chha", "cha", "huncha", "hunuhuncha",
                "ko", "lai", "bata", "badhai", "jitnu", "bhayo", "mero", "timro", "khata", "ahile", "aaja", "turunta", "chahiyo"}


def scrub(text: str) -> str:
    """redact() removes emails, links, numbers and codes; this adds names, handles and transaction ids."""
    text = redact(clean_text(text))
    text = NAME_RE.sub(r"\1\2[name]", text)
    text = NAME_NE_RE.sub(r"\1\2[name]", text)
    text = HANDLE_RE.sub("[handle]", text)
    return REF_RE.sub("[id]", text)


def language_of(text: str) -> str:
    """ne (Devanagari), rn (Romanised Nepali) or en."""
    letters = [c for c in text if c.isalpha()]
    if letters and sum("ऀ" <= c <= "ॿ" for c in letters) > len(letters) * 0.3:
        return "ne"
    words = re.findall(r"[a-z]+", text.lower())
    hits = sum(w in ROMAN_NEPALI for w in words)
    return "rn" if hits >= 2 and hits >= len(words) * 0.15 else "en"


@lru_cache(maxsize=1)
def _phrases() -> dict:
    return json.loads((Path(__file__).resolve().parent.parent / "data" / "dashboard_phrases.json").read_text(encoding="utf-8"))


def analyse_message(text: str, lang: str = "en") -> tuple[list[list[int]], list[str]]:
    """Character spans to highlight, and why the message looks suspicious."""
    lower = text.lower()
    spans, reasons = [], []
    for rule in _phrases().values():
        found = False
        for term in rule["terms"]:
            start = lower.find(term)
            while start >= 0:
                spans.append([start, start + len(term)])
                found = True
                start = lower.find(term, start + len(term))
        if found:
            reasons.append(rule["ne" if lang == "ne" else "en"])
    merged: list[list[int]] = []
    for a, b in sorted(spans):
        if merged and a <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], b)
        else:
            merged.append([a, b])
    return merged, reasons


def tokens(text: str) -> set[str]:
    """Words that matter for grouping: placeholders, numbers and punctuation are ignored."""
    text = re.sub(r"\[[^\]]*\]|hxxp\S+", " ", text.lower())
    return {w for w in re.findall(r"[^\W\d_]{2,}|[ऀ-ॿ]{2,}", text)}


def similar(a: set[str], b: set[str]) -> float:
    return len(a & b) / len(a | b) if a and b else 0.0
