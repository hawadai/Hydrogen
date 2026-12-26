"""Database migration for Privacy Cleanup. Adds tables only; existing tables are not changed.

    python migrate.py            create the missing tables and load the provider registry
    python migrate.py --rollback drop the cleanup tables (this deletes all cleanup data)

Uses DATABASE_URL, like the app. The app also creates missing tables when it starts.
"""
import sys

from sqlalchemy import inspect

from app.database import Base, SessionLocal, engine
from app.models import cleanup
from app.services import removal_registry

if "--rollback" in sys.argv:
    Base.metadata.drop_all(engine, tables=cleanup.TABLES)
    print("Cleanup tables dropped.")
else:
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        removal_registry.sync(db)
    names = inspect(engine).get_table_names()
    print("Tables present:", ", ".join(t.name for t in cleanup.TABLES if t.name in names))
