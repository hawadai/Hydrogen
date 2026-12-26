"""Creates or resets a staff account from the command line.

    python admin_user.py <name> [admin|moderator]

Uses DATABASE_URL, so set it to the live database to create the live account. The password is asked for
on screen and never shown or stored in plain text.
"""
import getpass
import sys

from sqlalchemy import select

from app.database import Base, SessionLocal, engine
from app.models.dashboard import AdminUser
from app.services import admin_auth


def main(argv: list[str]) -> int:
    if not argv or (len(argv) > 1 and argv[1] not in ("admin", "moderator")):
        print(__doc__)
        return 2
    name, role = argv[0].lower(), argv[1] if len(argv) > 1 else "admin"
    password = getpass.getpass("New password (12 characters or more): ")
    if len(password) < admin_auth.MIN_PASSWORD or password != getpass.getpass("Type it again: "):
        print("Too short, or the two entries differ.")
        return 1
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        user = db.scalar(select(AdminUser).where(AdminUser.username == name))
        if user:
            user.password_hash, user.role, user.active, user.locked_until = admin_auth.hash_password(password), role, True, None
            db.commit()
        else:
            admin_auth.create_user(db, name, password, role)
    print(f"{role} account '{name}' is ready.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
