"""Fictional reports for demonstrations. Always stored with is_demo=True."""
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import ScamReport, utcnow
from ..utils.privacy import keyed_hash, mask_identifier

# Demo phone numbers used by "Try Example". Fictional fixtures.
DEMO_PHONE = "+9779800000000"
DEMO_PHONE_2 = "+9779800000001"

# (days_ago, type, category, identifier, province, description)
FIXTURES = [
    (1, "phone", "otp", DEMO_PHONE, "bagmati", "[Fictional] Caller said my wallet KYC expired and asked me to read out the OTP."),
    (3, "phone", "wallet_reward", DEMO_PHONE, "gandaki", "[Fictional] SMS promised Rs. 25,000 cashback and asked for a code."),
    (6, "phone", "otp", DEMO_PHONE, "koshi", "[Fictional] Pretended to be wallet support and requested the login PIN."),
    (2, "phone", "employment", DEMO_PHONE_2, "lumbini", "[Fictional] Asked for a registration fee for a data-entry job."),
    (8, "url", "banking", "nepal-bank-verify.example", "bagmati", "[Fictional] Fake bank page asked for username and password."),
    (4, "social", "impersonation", "fake.profile.demo", "madhesh", "[Fictional] A copied profile messaged friends asking for money."),
    (10, "other", "lottery", None, "karnali", "[Fictional] Lottery message asked for a processing fee before payout."),
    (12, "payment", "fake_screenshot", None, "bagmati", "[Fictional] Buyer showed an edited payment screenshot at a small shop."),
    (15, "url", "shopping", "cheap-phones-demo.example", "sudurpashchim", "[Fictional] Online store took advance payment and never delivered."),
    (18, "other", "investment", None, "gandaki", "[Fictional] Group promised to double money invested in crypto in a week."),
    (21, "payment", "qr_payment", None, "lumbini", "[Fictional] QR sticker on a counter had been replaced with another receiver."),
    (25, "other", "misinformation", None, "koshi", "[Fictional] Forwarded voice clip claimed banks would close; source unknown."),
]


def seed_demo_reports(db: Session) -> None:
    if db.scalar(select(func.count(ScamReport.id)).where(ScamReport.is_demo.is_(True))):
        return
    for index, (days, kind, category, identifier, province, description) in enumerate(FIXTURES):
        db.add(ScamReport(
            scam_type=kind, scam_category=category,
            masked_identifier=mask_identifier(identifier, kind) if identifier else None,
            identifier_hash=keyed_hash(f"{kind}:{identifier}") if identifier else None,
            content_hash=keyed_hash(f"demo:{index}"), sanitized_description=description,
            province=province, created_at=utcnow() - timedelta(days=days), is_demo=True,
        ))
    db.commit()
