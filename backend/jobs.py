"""Runs the scheduled work by hand: python jobs.py"""
from app.database import Base, SessionLocal, engine
from app.services import dashboard_core, dashboard_jobs

if __name__ == "__main__":
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        dashboard_core.seed(db)
    print("sources", dashboard_jobs.sync_sources())
    dashboard_jobs.daily()
    print("daily tasks done")
