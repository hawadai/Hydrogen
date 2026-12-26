"""Catalogue loading, the live-update revision, and the audit log."""
import json
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models import utcnow
from ..models.dashboard import Brand, ModerationLog, ScamCategory, Source, State

DATA = Path(__file__).resolve().parent.parent / "data"


def load(name: str):
    return json.loads((DATA / f"{name}.json").read_text(encoding="utf-8"))


def seed(db: Session) -> None:
    """Adds catalogue rows that are missing. Rows an administrator edited are never overwritten."""
    have_categories = set(db.scalars(select(ScamCategory.slug)))
    for position, c in enumerate(load("dashboard_categories")):
        if c["slug"] not in have_categories:
            content = {**c["content"], "keywords": c["keywords"]}
            db.add(ScamCategory(slug=c["slug"], name_en=c["name_en"], name_ne=c["name_ne"], icon=c["icon"],
                                content=json.dumps(content, ensure_ascii=False), position=position))
    have_brands = set(db.scalars(select(Brand.slug)))
    for b in load("dashboard_brands"):
        if b["slug"] not in have_brands:
            db.add(Brand(slug=b["slug"], name=b["name"], official_url=b["official_url"],
                         methods=json.dumps({**b["methods"], "keywords": b["keywords"]}, ensure_ascii=False),
                         precautions=json.dumps(b["precautions"], ensure_ascii=False)))
    existing = {s.id: s for s in db.scalars(select(Source))}
    for s in load("dashboard_sources"):
        row = existing.get(s["id"])
        if row is None:
            db.add(Source(**s))
        elif row.method in ("manual", "api"):  # descriptive only, so follow the file
            row.note = s["note"]
        elif s["interval_minutes"] == 30 and row.interval_minutes == 60:  # still on the old default
            row.interval_minutes = 30
    try:
        db.commit()
    except IntegrityError:  # another instance seeded at the same moment
        db.rollback()


def bump(db: Session) -> None:
    """Tells open dashboards that something they show has changed. The caller commits."""
    row = db.get(State, "revision")
    if row is None:
        db.add(State(key="revision", value=1))
    else:
        row.value = int(row.value or 0) + 1
        row.updated_at = utcnow()


def revision(db: Session) -> int:
    row = db.get(State, "revision")
    return int(row.value or 0) if row else 0


def audit(db: Session, actor: str, action: str, target: str = "", detail: str = "") -> None:
    db.add(ModerationLog(actor=actor[:40], action=action[:40], target=target[:60], detail=detail[:300]))
