"""The ScannerKit checks as the website uses them. Stand-in lists; no network."""
import io
import socket
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from unittest.mock import patch

import pytest
import zxingcpp
from PIL import Image

from test_api import client, reset_limits  # noqa: F401  (also sets the isolated environment)

from app.scannerkit import reputation
from app.services import list_updater

TODAY = datetime.now(timezone.utc).date().isoformat()


@pytest.fixture(autouse=True)
def lists(tmp_path, monkeypatch):
    monkeypatch.setattr(reputation, "ROOT", tmp_path)
    reputation.save_index("domains", ["flagged.example"])
    reputation.save_index("phones", ["+12015550123"], [TODAY])

    def refuse(*_, **__):
        raise AssertionError("a scan must not use the network")

    monkeypatch.setattr(socket, "getaddrinfo", refuse)


def codes(result):
    return {item["code"] for item in result["indicators"]}


def post(client, path, **kwargs):
    response = client.post(f"/api/scan/{path}", **kwargs)
    assert response.status_code == 200, response.text
    return response.json()


def qr_png(text):
    image = zxingcpp.write_barcode_to_image(zxingcpp.create_barcode(text, zxingcpp.QRCode), scale=5)
    pixels = memoryview(image)  # grey, one byte per pixel
    height, width = pixels.shape[:2]
    out = io.BytesIO()
    Image.frombytes("L", (width, height), pixels.tobytes()).save(out, format="PNG")
    return out.getvalue()


@pytest.mark.parametrize(("path", "body"), [
    ("url", {"url": "https://flagged.example/a"}),
    ("message", {"text": "Please look at flagged.example today"}),
    ("email", {"sender": "a@flagged.example", "body": "hello there friend"}),
    ("qr", {"content": "https://flagged.example"}),
])
def test_listed_domain_reaches_every_scanner(client, path, body):
    assert "listed_phishing" in codes(post(client, path, json=body))


def test_out_of_date_list_is_weaker_evidence(client):
    later = (datetime.now(timezone.utc) + timedelta(days=5)).timestamp()
    with patch("app.scannerkit.reputation.time.time", return_value=later):
        result = post(client, "url", json={"url": "https://flagged.example"})
    assert "listed_stale" in codes(result) and "listed_phishing" not in codes(result)
    assert any("out of date" in note for note in result["limitations"])


def test_without_any_list_a_link_is_not_called_low_risk(client, monkeypatch, tmp_path):
    monkeypatch.setattr(reputation, "ROOT", tmp_path / "empty")
    result = post(client, "url", json={"url": "https://unremarkable.example.org"})
    assert result["risk_level"] == "unknown" and result["risk_score"] is None
    assert sum("not available" in note for note in result["limitations"]) == 2


@pytest.mark.parametrize(("text", "code"), [
    ("Buy two gift cards today and send me the numbers", "gift_cards"),
    ("My love, please send money for my ticket", "romance_money"),
    ("Keep this between us and tell nobody", "secrecy"),
])
def test_extra_english_rules(client, text, code):
    assert code in codes(post(client, "message", json={"text": text}))


def test_safety_advice_is_not_flagged(client):
    result = post(client, "message", json={"text": "We will never ask you to share your verification code."})
    assert "otp_request" not in codes(result)


def test_us_complaint_number(client):
    result = post(client, "phone", json={"number": "2015550123", "country_code": "+1"})
    assert "reported_call" in codes(result) and result["risk_level"] == "moderate"
    assert result["details"]["ftc"]["match"] is True


def test_nepali_number_has_no_complaint_lookup(client):
    result = post(client, "phone", json={"number": "9841000000", "language": "ne"})
    assert result["details"]["ftc"] is None and result["details"]["number_type"] == "MOBILE"


def test_eml_headers_links_and_attachments(client):
    mail = EmailMessage()
    mail["From"] = "eSewa <help@gmail.com>"
    mail["Reply-To"] = "someone@example.net"
    mail["Subject"] = "Reminder"
    mail.set_content('<p>Send your OTP now</p><a href="https://flagged.example/x">https://esewa.com.np</a>', subtype="html")
    mail.add_attachment(b"x", maintype="application", subtype="octet-stream", filename="statement.pdf.exe")
    result = post(client, "email/file", files={"file": ("m.eml", mail.as_bytes())})
    assert {"otp_request", "free_mail_brand", "reply_domain", "misleading_anchor", "listed_phishing",
            "double_extension"} <= codes(result)
    assert result["details"]["attachments"] == 1


def test_bad_and_oversized_email_files(client):
    assert client.post("/api/scan/email/file", files={"file": ("m.eml", b"not mail")}).status_code == 422
    big = b"Subject: x\n\n" + b"a" * (2 * 1024 * 1024)
    assert client.post("/api/scan/email/file", files={"file": ("m.eml", big)}).status_code == 413


def test_qr_picture(client):
    result = post(client, "qr/image", files={"file": ("q.png", qr_png("https://flagged.example"))})
    assert "listed_phishing" in codes(result) and result["details"]["content"] == "https://flagged.example"


def test_wifi_password_is_never_returned(client):
    secret = "WIFI:T:WPA;S:house;P:hunter2secret;;"
    for result in (post(client, "qr/image", files={"file": ("q.png", qr_png(secret))}),
                   post(client, "qr", json={"content": secret})):
        assert "hunter2secret" not in str(result)


def test_unreadable_qr_picture(client):
    assert client.post("/api/scan/qr/image", files={"file": ("q.png", b"nope")}).status_code == 422


def test_capabilities(client):
    data = client.get("/api/scan/capabilities").json()
    assert data["requires_api_keys"] is False and data["lists"]["domains"]["state"] == "ready"


def test_only_old_lists_are_refreshed(monkeypatch):
    calls = []
    monkeypatch.setattr(list_updater.update_lists, "main", lambda args: calls.append(args[1]) or 0)
    monkeypatch.setattr(list_updater.phishing_list, "refresh", lambda: calls.append("phishing"))
    list_updater.refresh_old_lists()
    assert "domains" not in calls and "phones" not in calls
    calls.clear()
    monkeypatch.setattr(list_updater, "is_old", lambda _: True)
    list_updater.refresh_old_lists()
    assert {"domains", "phones"} <= set(calls)


def test_listed_domain_with_an_unusual_ending_is_found_in_a_message(client):
    reputation.save_index("domains", ["prize-desk.fun"])
    assert "listed_phishing" in codes(post(client, "message", json={"text": "see prize-desk.fun before noon"}))
    assert "listed_phishing" not in codes(post(client, "message", json={"text": "see other-desk.fun before noon"}))
