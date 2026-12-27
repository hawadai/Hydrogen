"""Settings, read once from the environment."""
import os
import secrets
import tempfile
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    def __init__(self) -> None:
        # Vercel sets VERCEL. Its filesystem is read-only apart from the temp folder.
        hosted = bool(os.getenv("VERCEL"))
        self.environment = os.getenv("ENVIRONMENT", "production" if hosted else "development")
        self.data_dir = Path(tempfile.gettempdir()) / "cybersaathi" if hosted else BASE_DIR / "data"
        self.data_dir.mkdir(exist_ok=True)
        default_db = f"sqlite:///{(self.data_dir / 'cybersaathi.db').as_posix()}"
        # On such a host the default database is lost whenever the instance is replaced.
        self.temporary_storage = hosted and not os.getenv("DATABASE_URL")
        self.max_upload_mb = 4 if hosted else 8  # Vercel rejects request bodies over 4.5 MB
        self.database_url = os.getenv("DATABASE_URL") or default_db
        # Hosted Postgres addresses start "postgres://" or "postgresql://": use the installed driver.
        for prefix in ("postgres://", "postgresql://"):
            if self.database_url.startswith(prefix):
                self.database_url = "postgresql+psycopg://" + self.database_url.removeprefix(prefix)
        retention = os.getenv("CLEANUP_RETENTION_DAYS", "180")
        self.cleanup_retention_days = int(retention) if retention in ("30", "90", "180", "365") else 180
        self.cors_origins = [
            o.strip()
            for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
            if o.strip() and o.strip() != "*"
        ]
        raw_hops = os.getenv("TRUST_PROXY", "1" if hosted else "0").strip()
        self.trust_proxy = int(raw_hops) if raw_hops.isdigit() else 0  # number of proxy hops
        self.seed_demo = os.getenv("SEED_DEMO_DATA", "1") == "1"
        self.gemini_api_key = os.getenv("GEMINI_API_KEY", "").strip()
        self.gemini_voice_key = os.getenv("GEMINI_VOICE_API_KEY", "").strip()  # only for Cyber Sathi's voice
        self.gemini_model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()
        self.gemini_fast_model = "gemini-3.5-flash-lite"  # answers when the bigger ones are overloaded
        self.gemini_url = os.getenv("GEMINI_API_URL", "https://generativelanguage.googleapis.com/v1beta").rstrip("/")
        self.safe_browsing_key = os.getenv("SAFE_BROWSING_API_KEY", "").strip()
        # Plans. Without a merchant code the checkout is a labelled demo and no money is taken.
        self.free_daily_checks = int(os.getenv("FREE_DAILY_CHECKS", "10"))
        self.free_daily_messages = int(os.getenv("FREE_DAILY_MESSAGES", "6"))  # Cyber Sathi AI; paid plans have no daily limit
        self.standard_daily_checks = int(os.getenv("STANDARD_DAILY_CHECKS", "50"))
        self.esewa_code = os.getenv("ESEWA_PRODUCT_CODE", "").strip()
        self.esewa_secret = os.getenv("ESEWA_SECRET_KEY", "").strip()
        if self.esewa_code not in ("", "EPAYTEST") and not self.esewa_secret:
            raise RuntimeError("ESEWA_SECRET_KEY must be set together with ESEWA_PRODUCT_CODE")
        self.hash_key = self._hash_key()

    def _hash_key(self) -> bytes:
        key = os.getenv("IDENTIFIER_HASH_KEY", "").strip()
        if key:
            return key.encode()
        if self.environment == "production":
            raise RuntimeError("IDENTIFIER_HASH_KEY must be set in production")
        # Development only: keep a generated key so lookups survive restarts.
        path = self.data_dir / ".hash_key"
        if not path.exists():
            path.write_text(secrets.token_hex(32))
        return path.read_text().strip().encode()


settings = Settings()
