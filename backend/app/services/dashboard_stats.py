"""Aggregation for the public dashboard. Every number is counted from database records at request time.

Privacy: a province figure below MIN_GROUP is never returned, and when a view is narrowed by province or
by money lost, every breakdown below MIN_GROUP is hidden as well.
"""
from collections import Counter, defaultdict
from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..models import ScamReport, utcnow
from ..models.dashboard import ReportDetail, Warning_
from ..schemas import PROVINCES

NPT = timedelta(hours=5, minutes=45)
MIN_GROUP = 5
RANGES = {"today": 1, "7d": 7, "30d": 30, "90d": 90, "12m": 365, "all": None}
GEO_RANGES = {"30d", "90d", "12m", "all"}  # short or custom windows could single people out
EXCLUDED = ("rejected", "duplicate", "fraudulent")


def npt_date(moment: datetime) -> date:
    return (moment + NPT).date()


def today() -> date:
    return npt_date(utcnow())


@dataclass(frozen=True)
class Filters:
    range: str = "30d"
    start: date | None = None  # custom range only
    end: date | None = None
    category: str | None = None
    province: str | None = None
    platform: str | None = None
    brand: str | None = None
    risk: str | None = None
    status: str | None = None  # unverified | under_review | verified | archived
    source: str | None = None  # community | import
    language: str | None = None
    loss_min: int | None = None
    loss_max: int | None = None

    def window(self) -> tuple[date | None, date]:
        if self.range == "custom":
            end = self.end or today()
            return (self.start or end - timedelta(days=29)), end
        days = RANGES.get(self.range, 30)
        return (today() - timedelta(days=days - 1) if days else None), today()

    @property
    def restricted(self) -> bool:
        return self.province is not None or self.loss_min is not None or self.loss_max is not None


def eligible(filters: Filters):
    """Real (never demo) reports that moderators have not rejected, narrowed by the filters except dates."""
    d = ReportDetail
    query = (
        select(ScamReport.id, ScamReport.created_at, ScamReport.scam_category, ScamReport.province, ScamReport.verification_status,
               d.moderation_status, d.amount_npr, d.platform, d.brand, d.risk_level, d.language, d.source_type)
        .outerjoin(d, d.report_id == ScamReport.id)
        .where(ScamReport.is_demo.is_(False), ScamReport.verification_status != "rejected",
               or_(d.moderation_status.is_(None), d.moderation_status.not_in(EXCLUDED)))
    )
    for column, value in ((ScamReport.scam_category, filters.category), (ScamReport.province, filters.province),
                          (ScamReport.verification_status, filters.status), (d.platform, filters.platform),
                          (d.brand, filters.brand), (d.risk_level, filters.risk), (d.language, filters.language),
                          (d.source_type, filters.source)):
        if value is not None:
            query = query.where(column == value)
    if filters.loss_min is not None:
        query = query.where(d.amount_npr >= filters.loss_min)
    if filters.loss_max is not None:
        query = query.where(d.amount_npr <= filters.loss_max)
    return query


def totals(rows) -> dict:
    return {
        "total": len(rows),
        "verified": sum(r.verification_status == "verified" for r in rows),
        "unconfirmed": sum(r.verification_status == "unverified" for r in rows),
        "awaiting": sum((r.moderation_status or "pending") == "pending" for r in rows),
        "loss": sum(r.amount_npr or 0 for r in rows),
        "loss_verified": sum(r.amount_npr or 0 for r in rows if r.verification_status == "verified"),
        "loss_reports": sum(bool(r.amount_npr) for r in rows),
    }


def change(now: int, before: int) -> float | None:
    """Percentage change; None when there is nothing to compare with."""
    return round((now - before) * 100 / before, 1) if before else None


def bucket_of(day: date, size: str) -> str:
    if size == "week":
        return (day - timedelta(days=day.weekday())).isoformat()
    if size == "month":
        return day.strftime("%Y-%m")
    if size == "year":
        return str(day.year)
    return day.isoformat()


def series(rows, start: date, end: date, size: str) -> list[dict]:
    keys: list[str] = []
    day = start
    while day <= end:
        key = bucket_of(day, size)
        if not keys or keys[-1] != key:
            keys.append(key)
        day += timedelta(days=1)
    found = defaultdict(list)
    for r in rows:
        found[bucket_of(npt_date(r.created_at), size)].append(r)
    out = []
    for key in keys[-400:]:
        group = found.get(key, [])
        t = totals(group)
        out.append({"date": key, "count": t["total"], "verified": t["verified"], "unconfirmed": t["total"] - t["verified"], "loss": t["loss"]})
    return out


def ranked(rows, previous, attribute: str, floor: int = 1) -> list[dict]:
    now = Counter(getattr(r, attribute) for r in rows if getattr(r, attribute))
    before = Counter(getattr(r, attribute) for r in previous if getattr(r, attribute))
    total = sum(now.values())
    return [{"key": key, "count": count, "percent": round(count * 100 / total, 1),
             "change": change(count, before[key]), "previous": before[key]}
            for key, count in now.most_common() if count >= floor]


def provinces(rows, loss: bool = True) -> list[dict]:
    """Per-province figures with small and complementary suppression."""
    counts = {p: [r for r in rows if r.province == p] for p in PROVINCES}
    hidden = {p for p, group in counts.items() if len(group) < MIN_GROUP}
    shown = sorted((p for p in PROVINCES if p not in hidden), key=lambda p: len(counts[p]))
    # Total minus the shown figures must not pin down a small group, so hide more until it cannot.
    while shown and hidden and (len(hidden) == 1 or 0 < len(rows) - sum(len(counts[p]) for p in shown) < MIN_GROUP):
        hidden.add(shown.pop(0))
    out = []
    for p in PROVINCES:
        if p in hidden:
            out.append({"key": p, "suppressed": True, "count": None, "loss": None, "verified": None, "top": None})
        else:
            group = counts[p]
            top = Counter(r.scam_category for r in group).most_common(1)[0]
            money = [r.amount_npr for r in group if r.amount_npr]
            out.append({"key": p, "suppressed": False, "count": len(group),
                        "loss": sum(money) if loss and len(money) >= MIN_GROUP else None,
                        "verified": (v if (v := sum(r.verification_status == "verified" for r in group)) >= MIN_GROUP else None),
                        "top": top[0] if top[1] >= MIN_GROUP else None})
    return out


def spikes(rows_all, on: date) -> list[dict]:
    """Categories with at least MIN_GROUP reports this week and double their usual week."""
    week = Counter(r.scam_category for r in rows_all if 0 <= (on - npt_date(r.created_at)).days < 7)
    earlier = Counter(r.scam_category for r in rows_all if 7 <= (on - npt_date(r.created_at)).days < 35)
    out = [{"category": c, "this_week": n, "usual_week": round(earlier[c] / 4, 1)} for c, n in week.items()
           if n >= MIN_GROUP and n >= 2 * max(earlier[c] / 4, 1)]
    return sorted(out, key=lambda x: -x["this_week"])


def emerging(rows_all, on: date) -> list[dict]:
    now = Counter(r.scam_category for r in rows_all if 0 <= (on - npt_date(r.created_at)).days < 30)
    before = Counter(r.scam_category for r in rows_all if 30 <= (on - npt_date(r.created_at)).days < 60)
    out = [{"category": c, "count": n, "previous": before[c]} for c, n in now.items() if n >= 3 and n >= 1.5 * before[c] and n > before[c]]
    return sorted(out, key=lambda x: x["previous"] - x["count"])[:5]


def dashboard(db: Session, filters: Filters, bucket: str | None = None) -> dict:
    now_date = today()
    every = db.execute(eligible(filters)).all()
    start, end = filters.window()
    if start is None:
        start = min((npt_date(r.created_at) for r in every), default=now_date)
    length = (end - start).days + 1
    rows = [r for r in every if start <= npt_date(r.created_at) <= end]
    before = [] if filters.range == "all" else [r for r in every if start - timedelta(days=length) <= npt_date(r.created_at) < start]
    size = bucket or ("day" if length <= 92 else "week" if length <= 400 else "month")

    geo_ok = filters.range in GEO_RANGES
    suppressed = filters.restricted and (len(rows) < MIN_GROUP or (filters.province is not None and not geo_ok))
    if filters.province and geo_ok and not suppressed:
        # a province hidden on the map must not be readable by filtering to it
        nationwide = [r for r in db.execute(eligible(replace(filters, province=None))).all() if start <= npt_date(r.created_at) <= end]
        suppressed = next(p["suppressed"] for p in provinces(nationwide) if p["key"] == filters.province)
    floor = MIN_GROUP if filters.restricted else 1
    warnings_high = db.scalar(select(func.count(Warning_.id)).where(Warning_.lifecycle == "active", Warning_.risk.in_(("high", "critical"))))
    result = {
        "range": {"key": filters.range, "start": start.isoformat(), "end": end.isoformat(), "bucket": size},
        "suppressed": suppressed, "restricted": filters.restricted, "min_group": MIN_GROUP,
        "high_risk_warnings": warnings_high or 0,
        "coverage": {"from": min((npt_date(r.created_at) for r in every), default=None),
                     "to": max((npt_date(r.created_at) for r in every), default=None)},
    }
    if suppressed:
        return {**result, "cards": None, "series": [], "categories": [], "brands": [], "platforms": [], "provinces": [], "spikes": [], "emerging": []}

    in_days = lambda n: [r for r in every if (now_date - npt_date(r.created_at)).days < n and npt_date(r.created_at) <= now_date]
    current, previous = totals(rows), totals(before)
    categories = ranked(rows, before, "scam_category", floor)
    quick = {"today": len(in_days(1)), "week": len(in_days(7)), "month": len(in_days(30))}
    if filters.restricted:
        quick = {k: (v if v >= MIN_GROUP else None) for k, v in quick.items()}
        for key in ("verified", "unconfirmed", "awaiting", "loss_reports"):
            current[key] = current[key] if current[key] >= MIN_GROUP else None
        money = sum(bool(r.amount_npr) for r in rows) >= MIN_GROUP
        current["loss"] = current["loss"] if money else None
        current["loss_verified"] = None
    result["cards"] = {
        **current, **quick,
        "top_category": categories[0]["key"] if categories else None,
        "change": change(len(rows), len(before)) if before else None,
        "previous_total": len(before) if not filters.restricted or len(before) >= MIN_GROUP else None,
        "loss_change": change(current["loss"], previous["loss"]) if current["loss"] is not None else None,
    }
    result.update(
        series=[] if filters.restricted else series(rows, start, end, size),
        categories=categories,
        brands=ranked(rows, before, "brand", floor),
        platforms=ranked(rows, before, "platform", floor),
        provinces=provinces(rows) if geo_ok else None,
        spikes=[] if filters.restricted else spikes(every, now_date),
        emerging=[] if filters.restricted else emerging(every, now_date),
    )
    return result


def located_provinces(db: Session) -> set[str]:
    """Provinces with enough recent reports for a location to be shown beside one of them."""
    rows = db.execute(eligible(Filters(range="90d"))).all()
    since = today() - timedelta(days=89)
    counts = Counter(r.province for r in rows if r.province and npt_date(r.created_at) >= since)
    return {p for p, n in counts.items() if n >= MIN_GROUP}
