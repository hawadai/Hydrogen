"""Scheduled background work. Runs with no visitors through app/routes/jobs.py (Vercel Schedules) or `python jobs.py`."""
from datetime import timedelta

from sqlalchemy import delete, func, select

from ..database import SessionLocal
from ..models import dashboard as models, utcnow
from . import dashboard_notify, dashboard_sources, dashboard_stats


def sync_sources() -> dict:
    """Official feeds every 30 minutes, news every hour, blocklist daily (each source keeps its own interval)."""
    with SessionLocal() as db:
        return dashboard_sources.sync_due(db)


def daily() -> None:
    """Deletes expired evidence and sessions, and sends the weekly summary on Sundays."""
    with SessionLocal() as db:
        old = utcnow() - timedelta(days=180)
        db.execute(delete(models.Evidence).where(models.Evidence.created_at < old))
        db.execute(delete(models.AdminSession).where(models.AdminSession.expires_at < utcnow()))
        db.execute(delete(models.Subscription).where(models.Subscription.confirmed.is_(False),
                                                     models.Subscription.created_at < utcnow() - timedelta(days=2)))
        db.commit()
        if dashboard_stats.today().weekday() == 6:
            week = dashboard_stats.dashboard(db, dashboard_stats.Filters(range="7d"))
            new = db.scalar(select(func.count(models.Warning_.id)).where(models.Warning_.published_at >= utcnow() - timedelta(days=7)))
            dashboard_notify.weekly_summary(db, week["cards"]["total"], new or 0)
