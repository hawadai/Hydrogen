import io

from PIL import Image
from PIL.PngImagePlugin import PngInfo
from test_api import client, reset_limits  # noqa: F401

from app.services import link_reputation

SCAM = "Your eSewa wallet will be blocked today. Send the OTP at http://esewa-verify.example.xyz/login"
RECEIPT = "Payment successful Rs 5,000 Transaction ID 8823AB Thank you"


def png(software: str | None = None) -> bytes:
    info = PngInfo()
    if software:
        info.add_text("Software", software)
    out = io.BytesIO()
    Image.new("RGB", (60, 40), "white").save(out, "PNG", pnginfo=info)
    return out.getvalue()


def post(client, text="", image=None, online=False):
    files = {"file": ("shot.png", image, "image/png")} if image else None
    return client.post("/api/scan/screenshot", data={"text": text, "online_check": str(online).lower()}, files=files)


def test_scam_text_is_flagged_and_shared_copy_is_redacted(client):
    body = post(client, SCAM + " call 9812345678", png()).json()
    assert body["risk_level"] == "high"
    assert "9812345678" not in body["details"]["shareable"]
    assert "/login" not in body["details"]["shareable"]


def test_online_services_are_asked_only_when_allowed(client, monkeypatch):
    asked = []

    def fake(host, domain, path):
        asked.append(host)
        return {"sources": [{"source": "Quad9", "state": "listed"}], "age_days": None, "exists": True}

    monkeypatch.setattr(link_reputation, "check", fake)
    post(client, SCAM)
    assert asked == []
    body = post(client, SCAM, online=True).json()
    assert asked == ["esewa-verify.example.xyz"]
    assert "listed_online" in [item["code"] for item in body["indicators"]]


def test_receipt_gets_wallet_advice_and_editing_counts(client):
    body = post(client, RECEIPT, png("Adobe Photoshop 25.0")).json()
    assert body["details"]["payment"] is True
    assert "own wallet or bank app" in body["recommendations"][0]
    assert "editing_software" in [item["code"] for item in body["indicators"]]


def test_a_clean_looking_receipt_is_not_called_low_risk(client):
    body = post(client, RECEIPT, png()).json()
    assert (body["risk_level"], body["risk_score"]) == ("unknown", None)


def test_editing_a_normal_chat_is_shown_but_not_scored(client):
    body = post(client, "See you at five near the library tomorrow", png("Adobe Photoshop 25.0")).json()
    assert body["details"]["image"]["findings"][0]["code"] == "editing_software"
    assert body["indicators"] == []


def test_nothing_or_a_non_image_is_refused(client):
    assert post(client).status_code == 422
    assert post(client, "hello", b"not a picture").status_code == 422
