import io
import itertools
import json
import os
import tempfile

import pytest

# Isolate the database and switch off external services before the app is imported.
os.environ["DATABASE_URL"] = f"sqlite:///{tempfile.mkdtemp().replace(os.sep, '/')}/test.db"
os.environ["IDENTIFIER_HASH_KEY"] = "test-key"
os.environ["GEMINI_API_KEY"] = os.environ["GEMINI_VOICE_API_KEY"] = ""
os.environ["SAFE_BROWSING_API_KEY"] = ""
os.environ["PHISHING_LIST_PATH"] = "no-phishing-list-in-tests"
os.environ["LIST_AUTO_UPDATE"] = "0"
os.environ["FREE_DAILY_CHECKS"] = "100000"  # the limits have their own tests
os.environ["SCANNER_DATA_DIR"] = tempfile.mkdtemp()

from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image, PngImagePlugin  # noqa: E402

from sqlalchemy import select  # noqa: E402

from app.config import settings  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.middleware.security import limiter  # noqa: E402
from app.models.dashboard import ReportDetail  # noqa: E402
from app.services import challenge  # noqa: E402
from app.scannerkit import reputation  # noqa: E402

# A tiny stand-in threat list, so "not listed" means something. No real list is read by these tests.
reputation.BUNDLED = reputation.ROOT / "no-bundled-lists"
reputation.save_index("domains", ["flagged.example"])


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(autouse=True)
def reset_limits():
    limiter.hits.clear()


def send_report(client, **fields):
    """Submits a report the way the form does, solving the spam check first."""
    ticket = client.get("/api/dashboard/challenge").json()["token"]
    nonce = next(str(n) for n in itertools.count() if challenge.solved(ticket, str(n)))
    body = {"category": "other", "description": "A fictional report used only by the tests.", "consent": True,
            "challenge": ticket, "nonce": nonce, **fields}
    return client.post("/api/dashboard/report", data={"data": json.dumps(body)})


def approve_all():
    with SessionLocal() as db:
        for detail in db.scalars(select(ReportDetail).where(ReportDetail.moderation_status == "pending")):
            detail.moderation_status = "approved"
        db.commit()


def url(client, value):
    return client.post("/api/scan/url", json={"url": value}).json()


def message(client, text, **extra):
    return client.post("/api/scan/message", json={"text": text, **extra}).json()


def codes(result):
    return {i["code"] for i in result["indicators"]}


@pytest.mark.parametrize("value", [
    "https://www.esewa.com.np/", "https://khalti.com/info", "https://www.google.com/search?q=nepal",
    "https://en.wikipedia.org/wiki/Nepal",
])
def test_safe_looking_urls_are_low(client, value):
    assert url(client, value)["risk_level"] == "low"


def test_suspicious_url(client):
    result = url(client, "https://nepal-bank-verify.example/login")
    assert result["risk_level"] != "low"
    assert "suspicious_keywords" in codes(result)


@pytest.mark.parametrize("value,code", [
    ("http://esewa-rewards.xyz/claim", "brand_impersonation"),
    ("https://esewa.com.np.verify-kyc.top/login", "brand_impersonation"),
    ("https://faceb00k.com/login", "lookalike_domain"),
    ("https://khlati.com", "lookalike_domain"),
    ("http://192.168.4.20/login", "ip_host"),
    ("https://esewa.com.np@evil.example/login", "userinfo_trick"),
    ("https://xn--esew-9na.com/", "punycode"),
    ("javascript:alert(1)", "dangerous_scheme"),
])
def test_url_signals(client, value, code):
    assert code in codes(url(client, value))


def test_invalid_url(client):
    response = client.post("/api/scan/url", json={"url": "not a url"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID_INPUT"


@pytest.mark.parametrize("text", [
    "Congratulations! You have received Rs. 25,000 eSewa cashback. Send your OTP immediately to claim your reward.",
    "Tapailai Rs 25000 ko cashback pareko cha. OTP pathaunuhos.",
    "तपाईंले रु ५०,००० जित्नुभएको छ। पुरस्कार प्राप्त गर्न आफ्नो OTP पठाउनुहोस्।",
])
def test_otp_scams_in_three_scripts(client, text):
    result = message(client, text)
    assert result["risk_level"] == "high"
    assert {"otp_request", "unexpected_reward"} <= codes(result)
    assert all(i["evidence"] in text for i in result["indicators"])


def test_nepali_evidence_covers_whole_words(client):
    import unicodedata
    text = "पुरस्कार प्राप्त गर्न आफ्नो OTP पठाउनुहोस्।"
    for item in message(client, text)["indicators"]:
        end = text.index(item["evidence"]) + len(item["evidence"])
        assert end == len(text) or unicodedata.category(text[end])[0] != "M", item["evidence"]


def test_romanized_advance_fee(client):
    result = message(client, "Tapailai Rs 50000 ko lottery pareko cha. Prize lina Rs 1000 processing fee pathaunuhos.")
    assert result["risk_level"] == "high"
    assert "advance_fee" in codes(result)


def test_job_scam(client):
    result = message(client, "Work from home and earn Rs. 8,000 daily. Pay Rs. 1,500 registration fee to activate your job.")
    assert result["risk_level"] == "high"
    assert {"job_offer", "advance_fee"} <= codes(result)


@pytest.mark.parametrize("text", [
    "Never share your OTP with anyone. eSewa will never ask for it.",
    "Do not share your OTP or password with anyone.",
    "आफ्नो OTP कसैलाई नदिनुहोस्।",
    "Tapaiko OTP kasailai nadinuhos.",
    "Are we still meeting for tea at five this evening?",
])
def test_safety_advice_and_normal_chat_are_low(client, text):
    assert message(client, text)["risk_level"] == "low"


def test_very_short_message_is_unknown(client):
    result = message(client, "ok then")
    assert result["risk_level"] == "unknown" and result["risk_score"] is None


def test_nepali_output(client):
    result = message(client, "Send your OTP now to claim your prize", language="ne")
    assert "OTP" in result["indicators"][0]["title"] and "माग" in result["indicators"][0]["title"]


def test_hostile_input_is_fast(client):
    import time
    started = time.perf_counter()
    for chunk in ("send ", "a.", "a-"):
        body = (chunk * 20000)[:20000]
        response = client.post("/api/scan/email", json={"sender": "a@b.com", "body": body})
        assert response.status_code == 200
    assert time.perf_counter() - started < 3


def test_phishing_email(client):
    result = client.post("/api/scan/email", json={
        "sender": "eSewa Support <esewa.support.team@gmail.com>",
        "subject": "Urgent: your account will be suspended",
        "body": "Verify your password within 24 hours at http://esewa-verify.top/login",
        "attachments": ["statement.pdf.exe"],
    }).json()
    assert result["risk_level"] == "high"
    assert {"free_mail_brand", "account_threat", "double_extension", "brand_impersonation"} <= codes(result)


def test_ordinary_email(client):
    result = client.post("/api/scan/email", json={
        "sender": "friend@example.com", "subject": "Lunch", "body": "Shall we have lunch on Friday?"}).json()
    assert result["risk_level"] == "low"


@pytest.mark.parametrize("number", ["9841234567", "984-123-4567", "+977 9841234567", "९८४१२३४५६७"])
def test_phone_normalisation(client, number):
    result = client.post("/api/scan/phone", json={"number": number}).json()
    assert result["details"]["e164"] == "+9779841234567"


def test_unknown_phone(client):
    result = client.post("/api/scan/phone", json={"number": "9841234567"}).json()
    assert result["risk_level"] == "unknown" and result["risk_score"] is None


def test_demo_phone_only_with_demo_flag(client):
    plain = client.post("/api/scan/phone", json={"number": "9800000000"}).json()
    demo = client.post("/api/scan/phone", json={"number": "9800000000", "include_demo": True}).json()
    assert plain["risk_level"] == "unknown" and not plain["is_demo"]
    assert demo["is_demo"] and demo["details"]["total_reports"] == 3


def test_report_privacy_duplicates_and_lookup(client):
    fields = {"category": "otp", "identifier": "9812345678", "identifier_type": "phone", "province": "bagmati",
              "description": "Caller from 9812345678 asked for OTP 445566 and emailed a@b.com"}
    created = send_report(client, **fields)
    assert created.status_code == 201 and created.json()["reference"].startswith("NS-")
    assert send_report(client, **fields).status_code == 409
    assert client.get("/api/reports").json()["total"] == 0  # nothing is public before review
    approve_all()
    found = client.get("/api/reports", params={"q": "9812345678"}).json()
    assert found["total"] == 1
    for secret in ("9812345678", "445566", "a@b.com"):
        assert secret not in str(found)
    assert client.post("/api/scan/phone", json={"number": "9812345678"}).json()["risk_level"] == "moderate"


def test_demo_data_is_separate(client):
    real = client.get("/api/reports/stats").json()
    demo = client.get("/api/reports/stats", params={"demo": True}).json()
    assert demo["total"] == 12 and real["total"] < 12
    assert all(item["is_demo"] for item in client.get("/api/reports", params={"demo": True}).json()["items"])


def test_search_is_not_injectable(client):
    assert client.get("/api/reports", params={"q": "' OR 1=1 --", "demo": True}).json()["total"] == 0
    assert client.get("/api/reports", params={"q": "%", "demo": True}).json()["total"] < 12


def test_report_rate_limit(client):
    statuses = [send_report(client, description=f"A distinct fictional report number {i} for limits").status_code for i in range(7)]
    assert statuses[-1] == 429


def test_qr(client):
    link = client.post("/api/scan/qr", json={"content": "https://esewa-rewards.example/claim"}).json()
    assert link["details"]["kind"] == "url" and link["risk_level"] != "low"
    pay = client.post("/api/scan/qr", json={"content": "00020101021152040000530352454031005802NP5909Demo Shop6009Kathmandu"}).json()
    assert pay["details"]["merchant"] == "Demo Shop" and pay["details"]["amount"] == "100"


def png(**text) -> bytes:
    info = PngImagePlugin.PngInfo()
    for key, value in text.items():
        info.add_text(key, value)
    buffer = io.BytesIO()
    Image.new("RGB", (8, 8)).save(buffer, "PNG", pnginfo=info)
    return buffer.getvalue()


def upload(client, data, name="x.png"):
    return client.post("/api/scan/media", files={"file": (name, data, "image/png")})


def test_media_with_generation_metadata(client):
    result = upload(client, png(parameters="a cat, Steps: 20, Sampler: Euler")).json()
    assert result["details"]["verdict"] == "potentially_ai" and result["risk_score"] is None


def test_media_without_metadata_is_not_called_ai(client):
    result = upload(client, png()).json()
    assert result["details"]["verdict"] == "insufficient_evidence" and result["risk_level"] == "unknown"


@pytest.mark.parametrize("data", [b"not an image", b"\x89PNG\r\n\x1a\ngarbage", b""])
def test_invalid_images(client, data):
    assert upload(client, data).status_code == 422


def test_oversized_json_rejected(client):
    assert client.post("/api/scan/message", json={"text": "a" * 200_000}).status_code == 413


def test_validation_does_not_echo_input(client):
    response = client.post("/api/scan/message", json={"text": "secret123", "platform": "pigeon"})
    assert response.status_code == 422 and "secret123" not in response.text


def test_ai_fallback_without_key(client):
    result = message(client, "Send your OTP to claim the prize", allow_external_ai=True)
    assert result["ai_status"] == "unavailable" and result["risk_level"] == "high"


def test_ai_failure_falls_back(client, monkeypatch):
    import httpx

    async def boom(*args, **kwargs):
        raise httpx.ConnectTimeout("down")

    monkeypatch.setattr(settings, "gemini_api_key", "fake")
    monkeypatch.setattr(httpx.AsyncClient, "post", boom)
    result = message(client, "Send your OTP to claim the prize", allow_external_ai=True)
    assert result["ai_status"] == "unavailable" and result["analysis_method"] == "local_rules"


def test_ai_receives_redacted_text(client, monkeypatch):
    import httpx
    sent = {}

    async def fake(self, endpoint, json, headers):
        sent["body"] = str(json)
        text = '{"explanation": "Looks like an OTP scam.", "category": "otp", "recommendations": ["Do not reply."]}'
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]},
                              request=httpx.Request("POST", endpoint))

    monkeypatch.setattr(settings, "gemini_api_key", "fake")
    monkeypatch.setattr(httpx.AsyncClient, "post", fake)
    result = message(client, "Send your OTP 778899 to 9812345678 now", allow_external_ai=True)
    assert result["ai_status"] == "used"
    assert "778899" not in sent["body"] and "9812345678" not in sent["body"]


def test_academy_and_emergency(client):
    questions = client.get("/api/academy/questions").json()["questions"]
    assert len(questions) >= 8 and "answer" not in questions[0]
    graded = client.post("/api/academy/submit", json={"answers": [{"id": "otp-1", "choice": 0}]}).json()
    assert graded["results"][0]["correct"] and graded["xp"] == 10
    for kind in ("money", "otp", "password", "malware", "account", "impersonation", "blackmail"):
        assert client.get(f"/api/emergency/{kind}", params={"language": "ne"}).json()["steps"]
    assert client.get("/api/emergency/nope").status_code == 404


def test_health_and_headers(client):
    response = client.get("/api/health")
    assert response.json()["status"] == "ok"
    assert response.headers["x-content-type-options"] == "nosniff"
