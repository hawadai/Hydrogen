"""Settings, read once from the environment."""
import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    def __init__(self) -> None:
        self.environment = os.getenv("ENVIRONMENT", "development")
        (BASE_DIR / "data").mkdir(exist_ok=True)
        default_db = f"sqlite:///{(BASE_DIR / 'data' / 'cybersaathi.db').as_posix()}"
        self.database_url = os.getenv("DATABASE_URL") or default_db
        self.cors_origins = [
            o.strip()
            for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
            if o.strip() and o.strip() != "*"
        ]
        raw_hops = os.getenv("TRUST_PROXY", "0").strip()
        self.trust_proxy = int(raw_hops) if raw_hops.isdigit() else 0  # number of proxy hops
        self.seed_demo = os.getenv("SEED_DEMO_DATA", "1") == "1"
        self.gemini_api_key = os.getenv("GEMINI_API_KEY", "").strip()
        self.gemini_model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()
        self.safe_browsing_key = os.getenv("SAFE_BROWSING_API_KEY", "").strip()
        self.hash_key = self._hash_key()

    def _hash_key(self) -> bytes:
        key = os.getenv("IDENTIFIER_HASH_KEY", "").strip()
        if key:
            return key.encode()
        if self.environment == "production":
            raise RuntimeError("IDENTIFIER_HASH_KEY must be set in production")
        # Development only: keep a generated key so lookups survive restarts.
        path = BASE_DIR / "data" / ".hash_key"
        if not path.exists():
            path.write_text(secrets.token_hex(32))
        return path.read_text().strip().encode()


settings = Settings()
