"""Opt-in browser push and email alerts. Only moderator-published warnings are ever sent."""
import base64
import json
import logging
import os
import smtplib
from email.message import EmailMessage
from urllib.parse import urlsplit

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models.dashboard import State, Subscription

log = logging.getLogger("cybersaathi.notify")
TOPICS = ("verified", "high_risk", "province", "phishing", "financial", "weekly")
# Push addresses come from the browser, so only the real push services may be contacted.
PUSH_HOSTS = ("fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com", ".notify.windows.com")
FINANCIAL = {"wallet_reward", "banking", "investment", "loan_refund", "qr_payment", "trading", "fake_screenshot"}


def allowed_endpoint(endpoint: str) -> bool:
    parts = urlsplit(endpoint)
    host = parts.hostname or ""
    return parts.scheme == "https" and any(host == h or (h.startswith(".") and host.endswith(h)) for h in PUSH_HOSTS)


def vapid_keys(db: Session) -> dict:
    """Generated once and kept encrypted in the database, so no manual key setup is needed."""
    row = db.get(State, "vapid")
    if row is None:
        key = ec.generate_private_key(ec.SECP256R1())
        private = base64.urlsafe_b64encode(key.private_numbers().private_value.to_bytes(32, "big")).decode().rstrip("=")
        public = base64.urlsafe_b64encode(key.public_key().public_bytes(
            serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)).decode().rstrip("=")
        row = State(key="vapid", value={"private": private, "public": public})
        db.add(row)
        try:
            db.commit()
        except IntegrityError:  # another first visitor created the keys a moment earlier
            db.rollback()
            row = db.get(State, "vapid")
    return row.value


def email_ready() -> bool:
    return bool(os.getenv("SMTP_HOST") and os.getenv("SMTP_FROM"))


def send_email(to: str, subject: str, body: str) -> bool:
    if not email_ready():
        return False
    message = EmailMessage()
    message["From"], message["To"], message["Subject"] = os.getenv("SMTP_FROM"), to, subject
    message.set_content(body)
    try:
        with smtplib.SMTP(os.getenv("SMTP_HOST"), int(os.getenv("SMTP_PORT", "587")), timeout=15) as smtp:
            smtp.starttls()
            if os.getenv("SMTP_USER"):
                smtp.login(os.getenv("SMTP_USER"), os.getenv("SMTP_PASSWORD", ""))
            smtp.send_message(message)
        return True
    except (OSError, smtplib.SMTPException) as exc:
        log.warning("email not sent: %s", type(exc).__name__)
        return False


def topics_for(warning) -> set[str]:
    topics = {"verified"}
    if warning.risk in ("high", "critical"):
        topics.add("high_risk")
    if warning.province:
        topics.add("province")
    if warning.category == "phishing":
        topics.add("phishing")
    if warning.category in FINANCIAL:
        topics.add("financial")
    return topics


def deliver(db: Session, subscription: Subscription, title: str, text: str, path: str) -> bool:
    site = os.getenv("SITE_URL") or (f"https://{os.getenv('VERCEL_PROJECT_PRODUCTION_URL')}" if os.getenv("VERCEL_PROJECT_PRODUCTION_URL") else "")
    if subscription.kind == "email":
        return send_email(subscription.data, title, f"{text}\n\n{site}{path}\n\nStop these emails under Scam alerts: {site}/scam-dashboard#alerts")
    from pywebpush import WebPushException, webpush

    try:
        webpush(subscription_info=json.loads(subscription.data), data=json.dumps({"title": title, "body": text, "url": path}),
                vapid_private_key=vapid_keys(db)["private"], vapid_claims={"sub": site or "https://cybersaathi.example"}, timeout=10, ttl=86400)
        return True
    except WebPushException as exc:
        if exc.response is not None and exc.response.status_code in (404, 410):
            db.delete(subscription)  # the browser unsubscribed
        return False
    except Exception as exc:  # a broken subscription must not stop the others
        log.warning("push not sent: %s", type(exc).__name__)
        return False


def announce(db: Session, warning) -> int:
    """Sends a newly published warning to people who asked for its kind."""
    topics, sent = topics_for(warning), 0
    for sub in db.scalars(select(Subscription).where(Subscription.confirmed)).all():
        wanted = set(sub.topics.split(",")) & (topics - {"province"})
        if "province" in sub.topics.split(",") and warning.province and warning.province == sub.province:
            wanted.add("province")
        if wanted:
            sent += deliver(db, sub, f"Scam warning: {warning.title}", warning.description[:180], f"/scam-dashboard?warning={warning.id}")
    db.commit()
    return sent


def weekly_summary(db: Session, total: int, warnings: int) -> int:
    sent = 0
    for sub in db.scalars(select(Subscription).where(Subscription.confirmed)).all():
        if "weekly" in sub.topics.split(","):
            sent += deliver(db, sub, "Weekly scam summary",
                            f"Community reports in the last 7 days: {total}. New published warnings: {warnings}.", "/scam-dashboard?range=7d")
    db.commit()
    return sent
