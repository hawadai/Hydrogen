"""Administrator and moderator accounts. Passwords are stored only as scrypt hashes."""
import base64
import hashlib
import hmac
import secrets
from datetime import timedelta

from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import utcnow
from ..models.dashboard import AdminSession, AdminUser
from ..utils.privacy import keyed_hash

SESSION_HOURS = 8
MAX_FAILURES, LOCK_MINUTES = 5, 15
MIN_PASSWORD = 12


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"scrypt${base64.b64encode(salt).decode()}${base64.b64encode(_scrypt(password, salt)).decode()}"


def check_password(password: str, stored: str) -> bool:
    try:
        _, salt, digest = stored.split("$")
        return hmac.compare_digest(_scrypt(password, base64.b64decode(salt)), base64.b64decode(digest))
    except ValueError:
        return False


_DUMMY = hash_password(secrets.token_hex(8))


def create_user(db: Session, username: str, password: str, role: str) -> AdminUser:
    user = AdminUser(username=username.lower(), password_hash=hash_password(password), role=role)
    db.add(user)
    db.commit()
    return user


def login_allowed(db: Session, user: AdminUser | None, password: str) -> bool:
    """Checks a password and counts wrong ones. Unknown names cost the same time as wrong passwords."""
    now = utcnow()
    correct = check_password(password, user.password_hash if user else _DUMMY)
    if not user or not user.active or (user.locked_until and user.locked_until > now):
        return False
    if not correct:
        user.failed_logins += 1
        if user.failed_logins >= MAX_FAILURES:
            user.locked_until, user.failed_logins = now + timedelta(minutes=LOCK_MINUTES), 0
        db.commit()
        return False
    user.failed_logins, user.locked_until = 0, None
    return True


def login(db: Session, username: str, password: str) -> str | None:
    """Returns a session token, or None."""
    user = db.scalar(select(AdminUser).where(AdminUser.username == username.lower()))
    if not login_allowed(db, user, password):
        return None
    now = utcnow()
    token = secrets.token_urlsafe(32)
    db.execute(delete(AdminSession).where(AdminSession.expires_at < now))
    db.add(AdminSession(token_hash=keyed_hash(f"admin:{token}"), user_id=user.id, expires_at=now + timedelta(hours=SESSION_HOURS)))
    db.commit()
    return token


def bearer(request: Request) -> str:
    header = request.headers.get("authorization", "")
    return header[7:] if header.startswith("Bearer ") else ""


def signed_in(request: Request, db: Session = Depends(get_db)) -> AdminUser:
    """Anyone with an account, including officers of the demonstration desk."""
    session = db.get(AdminSession, keyed_hash(f"admin:{bearer(request)}"))
    user = db.get(AdminUser, session.user_id) if session and session.expires_at > utcnow() else None
    if not user or not user.active:
        raise HTTPException(401, "Please sign in.")
    return user


def moderator(user: AdminUser = Depends(signed_in)) -> AdminUser:
    """The CyberSaathi team. Desk officers cannot open anything in the admin area."""
    if user.role not in ("admin", "moderator"):
        raise HTTPException(403, "This account is only for the demonstration case desk.")
    return user


def admin(user: AdminUser = Depends(moderator)) -> AdminUser:
    if user.role != "admin":
        raise HTTPException(403, "Only an administrator can do this.")
    return user
