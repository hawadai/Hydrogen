"""Photo Privacy Scanner: the optional online part. No test calls a real service."""
import io
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.config import settings
from app.main import app
from app.middleware.security import limiter
from app.services import photo_place

client = TestClient(app)
GUESS = {"place": "Salon de Kathmandu", "city": "Kathmandu", "country": "Nepal", "confidence": "high", "clues": ["Sign on the wall"]}


def picture() -> bytes:
    exif = Image.Exif()
    exif[271] = "SecretCamera"
    out = io.BytesIO()
    Image.new("RGB", (2400, 1200), "teal").save(out, "JPEG", exif=exif)
    return out.getvalue()


@pytest.fixture(autouse=True)
def fake(monkeypatch):
    limiter.hits.clear()
    photo_place._known.clear()
    monkeypatch.setattr(photo_place, "_last", -10.0)
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    state = {"calls": [], "overloaded": (), "status": 200, "guess": GUESS, "places": [{"display_name": "Salon de Kathmandu, Nepal", "lat": "27.71", "lon": "85.31"}]}

    def answer(request: httpx.Request) -> httpx.Response:
        state["calls"].append(request)
        if request.url.host == "nominatim.openstreetmap.org":
            return httpx.Response(200, json={"display_name": "Durbar Marg, Kathmandu"} if request.url.path == "/reverse" else state["places"])
        if any(name in request.url.path for name in state["overloaded"]):
            return httpx.Response(503)
        text = state["guess"] if isinstance(state["guess"], str) else json.dumps(state["guess"])
        return httpx.Response(state["status"], json={"candidates": [{"content": {"parts": [{"text": text}]}}]})

    real = httpx.AsyncClient
    monkeypatch.setattr(photo_place.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(answer), **kw))
    return state


def locate(agreed="true", data=None):
    return client.post("/api/photo/locate", files={"file": ("x.jpg", data or picture(), "image/jpeg")}, data={"agreed": agreed})


def test_finds_a_place_and_sends_only_the_picture(fake):
    body = locate().json()
    assert body["place"] == "Salon de Kathmandu" and body["map"] == {"name": "Salon de Kathmandu, Nepal", "lat": 27.71, "lon": 85.31, "exact": True}
    sent = fake["calls"][0]
    assert "test-key" not in str(sent.url) and sent.headers["x-goog-api-key"] == "test-key"
    raw = photo_place.base64.b64decode(json.loads(sent.content)["contents"][0]["parts"][0]["inlineData"]["data"])
    with Image.open(io.BytesIO(raw)) as image:
        assert max(image.size) == 1600 and not image.getexif()


def test_nothing_is_sent_without_agreement_or_a_key(fake, monkeypatch):
    assert locate(agreed="false").status_code == 422
    monkeypatch.setattr(settings, "gemini_api_key", "")
    assert locate().status_code == 503
    assert client.get("/api/photo/status").json() == {"search": False}
    assert fake["calls"] == []


@pytest.mark.parametrize("status,expected", [(403, 503), (429, 429), (500, 502), (503, 503)])
def test_service_refusals_are_reported(fake, status, expected):
    fake["status"] = status
    reply = locate()
    assert reply.status_code == expected and "test-key" not in reply.text


def test_another_model_answers_when_the_first_is_overloaded(fake):
    fake["overloaded"] = (photo_place.FAST_MODEL, settings.gemini_model)
    assert locate().json()["place"] == "Salon de Kathmandu"
    assert photo_place.LAST_MODEL in fake["calls"][2].url.path


def test_a_refused_key_is_not_tried_again(fake):
    fake["status"] = 403
    locate()
    assert len(fake["calls"]) == 1


def test_unusable_answers_are_not_shown(fake):
    fake["guess"] = "I think it is Paris"
    assert locate().status_code == 502
    fake["guess"] = {**GUESS, "confidence": "certain"}
    assert locate().status_code == 502


def test_unknown_name_gets_no_position(fake):
    fake["places"] = []
    assert locate().json()["map"] is None
    fake["guess"] = {"place": "", "city": "", "country": "", "confidence": "low", "clues": []}
    before = len(fake["calls"])
    assert locate().json()["map"] is None
    assert len(fake["calls"]) == before + 1  # nothing to look up


def test_only_pictures(fake):
    assert locate(data=b"<svg></svg>").status_code == 422
    assert fake["calls"] == []


def test_address(fake):
    ask = lambda **body: client.post("/api/photo/address", json=body)  # noqa: E731
    assert ask(lat=27.7044, lon=85.3069).json() == {"address": "Durbar Marg, Kathmandu"}
    assert ask(lat=27.7044, lon=85.3069).status_code == 200
    assert len(fake["calls"]) == 1  # the second came from memory
    assert ask(lat=91, lon=0).status_code == 422
