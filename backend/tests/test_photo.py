"""Photo Privacy Scanner: the optional online part. No test calls a real service."""
import io
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

import test_api  # noqa: F401  (sets the isolated environment first)

from app.config import settings
from app.database import Base, engine
from app.main import app
from app.middleware.security import limiter
from app.services import photo_place

client = TestClient(app)
Base.metadata.create_all(engine)  # the daily count needs its table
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
    monkeypatch.setattr(photo_place, "PAUSE", 0.0)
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
    fake["overloaded"] = (photo_place.FAST_MODEL, photo_place.SECOND_MODEL, settings.gemini_model)
    assert locate().json()["place"] == "Salon de Kathmandu"
    assert photo_place.LAST_MODEL in fake["calls"][3].url.path
    assert "thinkingConfig" not in fake["calls"][0].content.decode() and "thinkingConfig" in fake["calls"][3].content.decode()


def test_an_overload_that_passes_is_not_shown(fake, monkeypatch):
    """What visitors met on the live site: every model refused for a second or two, and the page gave up at once."""
    fake["overloaded"] = ("gemini",)
    pause = photo_place.asyncio.sleep

    async def passes(seconds):
        if fake["calls"]:
            fake["overloaded"] = ()
        await pause(0)

    monkeypatch.setattr(photo_place.asyncio, "sleep", passes)
    assert locate().json()["place"] == "Salon de Kathmandu"
    assert len([c for c in fake["calls"] if "gemini" in c.url.path]) == 6


def test_an_overload_that_stays_is_said_and_used_up_models_are_not_asked_twice(fake):
    fake["overloaded"] = ("gemini",)
    assert locate().status_code == 503 and len(fake["calls"]) == 10
    fake["calls"].clear()
    fake.update(overloaded=(), status=429)
    assert locate().status_code == 429 and len(fake["calls"]) == 5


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


PROFILE = {"learn": [{"topic": "food", "fact": " You eat momo. ", "clue": "A plate of momo"}, {"topic": "home", "fact": "  ", "clue": "x"}],
           "ads": [{"ad": "Food delivery", "why": "Restaurant food"}] * 9}


def profile(agreed="true"):
    return client.post("/api/photo/profile", files={"file": ("x.jpg", picture(), "image/jpeg")}, data={"agreed": agreed})


def test_profile_asks_only_after_consent_and_hides_the_details(fake):
    fake["guess"] = PROFILE
    assert profile(agreed="false").status_code == 422 and fake["calls"] == []
    reply = profile().json()
    assert reply["learn"] == [{"topic": "food", "fact": "You eat momo.", "clue": "A plate of momo"}] and len(reply["ads"]) == 5
    assert len(fake["calls"]) == 1 and b"SecretCamera" not in fake["calls"][0].content


def test_profile_refuses_an_answer_in_the_wrong_shape(fake):
    fake["guess"] = {"learn": [{"topic": "religion", "fact": "x"}], "ads": []}
    assert profile().status_code == 502


def opinion(**data):
    return client.post("/api/photo/opinion", data={"agreed": "true", **data})


ANSWER = {"verdict": "scam", "kind": "Fake reward", "signs": [{"quote": "claim now", "why": "Rushes you"}], "steps": ["Do not reply"]}


def test_second_opinion_sends_cleaned_words(fake):
    fake["guess"] = ANSWER
    body = opinion(text="Claim now! Call 9812345678 or mail ram@example.com, code 445566").json()
    assert body == ANSWER
    sent = json.loads(fake["calls"][0].content)["contents"][0]["parts"]
    assert len(sent) == 1 and not any(secret in sent[0]["text"] for secret in ("9812345678", "ram@example.com", "445566"))


def test_second_opinion_needs_agreement_and_something_to_read(fake):
    assert client.post("/api/photo/opinion", data={"text": "Claim your prize"}).status_code == 422
    assert opinion().status_code == 422 and fake["calls"] == []


def test_second_opinion_refuses_an_answer_in_the_wrong_shape(fake):
    fake["guess"] = {**ANSWER, "verdict": "100% safe"}
    assert opinion(text="Claim your prize").status_code == 502


def test_second_opinion_reads_a_screenshot_without_its_hidden_details(fake):
    fake["guess"] = ANSWER
    response = client.post("/api/photo/opinion", files={"file": ("x.jpg", picture(), "image/jpeg")}, data={"agreed": "true"})
    parts = json.loads(fake["calls"][0].content)["contents"][0]["parts"]
    assert response.status_code == 200 and b"SecretCamera" not in photo_place.base64.b64decode(parts[0]["inlineData"]["data"])


def test_real_photos_fit_through_every_upload(fake):
    """The size rule is kept per address. One that is missing there refuses every picture over 128 KB."""
    from app.middleware.security import MAX_JSON_BODY, UPLOAD_LIMITS

    paths = {path for path, item in app.openapi()["paths"].items() if "multipart/form-data" in item.get("post", {}).get("requestBody", {}).get("content", {})}
    assert "/api/photo/risks" in paths and paths <= set(UPLOAD_LIMITS)
    out = io.BytesIO()
    Image.effect_noise((1600, 1200), 80).convert("RGB").save(out, "JPEG", quality=85)
    assert len(out.getvalue()) > 4 * MAX_JSON_BODY
    fake["guess"] = {"risks": []}
    for path, answer in (("risks", {"risks": []}), ("opinion", ANSWER), ("profile", PROFILE), ("locate", GUESS)):
        fake["guess"] = answer
        reply = client.post(f"/api/photo/{path}", files={"file": ("x.jpg", out.getvalue(), "image/jpeg")}, data={"agreed": "true"})
        assert reply.status_code == 200, (path, reply.text)


def test_risks_in_a_photo(fake):
    risk = {"kind": "number_plate", "where": "Bottom left", "why": "Shows whose car it is", "fix": "Blur it"}
    fake["guess"] = {"risks": [risk] * 9}
    body = client.post("/api/photo/risks", files={"file": ("x.jpg", picture(), "image/jpeg")}, data={"agreed": "true"}).json()
    assert body == {"risks": [risk] * 6}
    assert client.post("/api/photo/risks", files={"file": ("x.jpg", picture(), "image/jpeg")}).status_code == 422
