"""Encryption at rest for the sensitive parts of cleanup records."""
import base64
import hashlib
import hmac
import json
import os

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import Text
from sqlalchemy.types import TypeDecorator

from ..config import settings


def _fernet() -> Fernet:
    # CLEANUP_ENCRYPTION_KEY is optional: without it the key is derived from IDENTIFIER_HASH_KEY.
    secret = os.getenv("CLEANUP_ENCRYPTION_KEY", "").strip().encode() or settings.hash_key
    return Fernet(base64.urlsafe_b64encode(hmac.new(secret, b"cleanup-encryption", hashlib.sha256).digest()))


class Encrypted(TypeDecorator):
    """Any JSON value, stored encrypted."""

    impl = Text
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return None if value is None else _fernet().encrypt(json.dumps(value).encode()).decode()

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        try:
            return json.loads(_fernet().decrypt(value.encode()))
        except (InvalidToken, ValueError):
            return None  # the key changed: the text is unreadable, not fatal
