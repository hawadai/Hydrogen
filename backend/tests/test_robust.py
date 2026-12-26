"""Odd input gets a clear answer instead of a crash, ordinary content raises no alarm, and AI explanations have a spare model."""
import json

import httpx
import pytest
from sqlalchemy.exc import DataError

from test_api import client  # noqa: F401  (sets the test environment first)

from app.config import settings
from app.database import get_db
from app.detectors.message import analyse_message
from app.detectors.risk import level_of, score_of
from app.detectors.url import InvalidUrl, analyse_url
from app.main import app
from app.middleware.security import limiter
from app.services import external


@pytest.fixture(autouse=True)
def clean():
    limiter.hits.clear()


@pytest.mark.parametrize("url", ["http://0123456789/", "http://०१२३४५६७८९"])
def test_impossible_number_addresses_are_refused(client, url):  # noqa: F811
    with pytest.raises(InvalidUrl):
        analyse_url(url)
    assert client.post("/api/scan/url", json={"url": url}).status_code == 422


@pytest.mark.parametrize("url", ["http://3232235777/", "http://0xc0a80101/", "http://030052000401/"])
def test_disguised_ip_addresses_are_still_found(url):
    assert "ip_host" in [i.code for i in analyse_url(url)[0]]


@pytest.mark.parametrize("path", [
    "warnings/99999999999", "warnings/0", "data?range=custom&start=0001-01-01", "data?range=custom&end=9999-12-31",
])
def test_impossible_numbers_and_dates_are_refused(client, path):  # noqa: F811
    assert client.get(f"/api/dashboard/{path}").status_code == 422


def test_value_the_database_refuses_is_a_clear_error(client):  # noqa: F811
    class Refusing:
        def __getattr__(self, _):
            raise DataError("SELECT 1", {}, ValueError("NUL"))

    app.dependency_overrides[get_db] = Refusing
    try:
        reply = client.get("/api/reports", params={"q": "\x00"})
    finally:
        app.dependency_overrides.pop(get_db)
    assert reply.status_code == 422 and reply.json()["error"]["code"] == "INVALID_INPUT"


@pytest.mark.parametrize("url", [
    "https://ekantipur.com/news/2026/12/01/khalti-esewa-new-rule", "https://apps.apple.com/np/app/khalti/id1263400741",
    "https://en.wikipedia.org/wiki/ESewa", "https://nabin.com.np",
])
def test_ordinary_pages_about_a_brand_are_low_risk(url):
    assert level_of(score_of(analyse_url(url)[0])) == "low"


@pytest.mark.parametrize("url", ["https://attacker.top/esewa/login", "https://attacker.example/esewa", "https://attacker.example/khalti-verify"])
def test_brand_in_the_path_of_a_strange_site_is_flagged(url):
    assert "brand_impersonation" in [i.code for i in analyse_url(url)[0]]


@pytest.mark.parametrize("text", ["Can you share the pin location of the restaurant?", "I will transfer the amount for rent tomorrow"])
def test_ordinary_messages_raise_no_alarm(text):
    assert analyse_message(text)[0] == []


@pytest.mark.parametrize("text", ["Share your PIN to receive the prize", "Share your PIN and the map location now"])
def test_asking_for_a_secret_pin_is_high_risk(text):
    assert level_of(score_of(analyse_message(text)[0])) == "high"


@pytest.fixture
def models(monkeypatch):
    """Replaces Google. `down` names the models that refuse; `asked` records who was called."""
    state = {"asked": [], "down": ()}
    answer = {"explanation": "It asks for a code.", "category": "phishing", "recommendations": ["a", "b", "c", "d"]}

    def reply(request):
        name = request.url.path.split("/")[-1].split(":")[0]
        state["asked"].append(name)
        if name in state["down"]:
            return httpx.Response(503)
        parts = [{"text": "thinking", "thought": True}, {"text": json.dumps(answer)}]
        return httpx.Response(200, json={"candidates": [{"content": {"parts": parts}}]})

    real = httpx.AsyncClient
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(external.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(reply), **kw))
    return state


def explain(client):  # noqa: F811
    return client.post("/api/scan/message", json={"text": "Send the OTP to claim your prize now", "allow_external_ai": True}).json()


def test_explanation_comes_from_the_quick_model(client, models):  # noqa: F811
    body = explain(client)
    assert body["ai_status"] == "used" and len(body["ai"]["recommendations"]) == 3
    assert models["asked"] == [settings.gemini_fast_model]


def test_explanation_has_a_spare_model(client, models):  # noqa: F811
    models["down"] = (settings.gemini_fast_model,)
    assert explain(client)["ai_status"] == "used"
    models["down"] = (settings.gemini_fast_model, settings.gemini_model)
    assert explain(client)["ai_status"] == "unavailable"
