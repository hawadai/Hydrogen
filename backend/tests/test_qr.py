"""What a QR code really does. Nothing is opened."""
import io

import pytest
from PIL import Image

from app.detectors.qr import analyse_qr, checksum_ok
from test_api import client  # noqa: F401
from test_kit import qr_png


def codes(text):
    found, details = analyse_qr(text)
    return {item.code for item in found}, details


# The sample merchant code printed in the EMVCo specification
EMV = "00020101021229300012D156000000000510A93FO3230Q31280012D15600000001030812345678520441115802CN5914BEST TRANSPORT6007BEIJING64200002ZH0104最佳运输0202北京540523.7253031565502016233030412340603***0708A60086670902ME91320016A0112233449988770708123456786304A13A"


def test_payment_code_and_its_control_number():
    assert checksum_ok(EMV) is True and checksum_ok(EMV.replace("23.72", "99.72")) is False
    found, details = codes(EMV)
    assert "qr_checksum" not in found and "qr_amount_set" in found
    assert (details["merchant"], details["city"], details["amount"]) == ("BEST TRANSPORT", "BEIJING", "23.72")
    assert "qr_checksum" in codes(EMV.replace("BEST", "FAKE"))[0]


def test_wallet_codes_show_who_gets_the_money():
    assert codes('{"eSewa_id":"9800000000","name":"Ram Stores"}')[1] == {
        "kind": "payment", "app": "eSewa", "receiver": "9800000000", "merchant": "Ram Stores"}
    assert codes("upi://pay?pa=ram@bank&pn=Ram&am=500")[1]["receiver"] == "ram@bank"
    assert "crypto_payment" in codes("bitcoin:1BoatSLRHtKNngkdXEeobR76b53LETtpyT")[0]
    assert codes('{"eSewa_id": [1]}')[1]["kind"] == "text"


@pytest.mark.parametrize("text", ["tg://login?token=AAAA", "sgnl://linkdevice?uuid=x&pub_key=y", "2@" + "aB3" * 20 + "," + "cD4" * 15 + "=,xyz=",
                                  "https://discord.com/ra/abcdef"])
def test_sign_in_codes_are_dangerous_and_not_repeated(text):
    found, details = analyse_qr(text)
    assert [item.code for item in found] == ["login_qr"] and details == {"kind": "login"} and not found[0].evidence


def test_wifi_says_how_well_it_is_protected_but_not_the_password():
    found, details = analyse_qr(r"WIFI:T:WPA;S:Cafe\;Nepal;P:hunter2;;")
    assert details == {"kind": "wifi", "network": "Cafe;Nepal", "security": "WPA"} and "hunter2" not in str(found)
    assert "open_wifi" in codes("WIFI:S:Free;;")[0]


def test_codes_that_write_call_or_open_apps():
    assert codes("smsto:9812345678:WIN")[1] == {"kind": "smsto", "number": "9812345678", "message": "WIN"}
    assert "app_link" in codes("intent://scan/#Intent;scheme=x;end")[0] and "app_link" in codes("market://details?id=a.b")[0]
    assert codes("BEGIN:VCARD\nFN:Ram Thapa\nTEL;CELL:9800000000\nEND:VCARD")[1]["name"] == "Ram Thapa"


def picture(*texts):
    images = [Image.open(io.BytesIO(qr_png(text))) for text in texts]
    sheet = Image.new("RGB", (400 * len(images), 400), "white")
    for at, image in enumerate(images):
        sheet.paste(image, (400 * at + 50, 50))
    out = io.BytesIO()
    sheet.save(out, "PNG")
    return out.getvalue()


def test_the_worst_of_several_codes_is_shown(client):  # noqa: F811
    raw = picture("https://example.org", "http://esewa-login.example.top/a.apk")
    body = client.post("/api/scan/qr/image", files={"file": ("q.png", raw)}).json()
    assert body["risk_level"] == "high" and "esewa" in body["details"]["content"] and body["details"]["codes"] == 2


def test_links_are_checked_online_only_when_allowed(client, monkeypatch):  # noqa: F811
    from app.services import link_reputation as rep
    asked = []

    def check(host, domain, path):
        asked.append(host)
        return {"sources": [{"source": "Quad9", "state": "listed", "ms": 1}], "age_days": None, "exists": True}

    monkeypatch.setattr(rep, "check", check)
    client.post("/api/scan/qr", json={"content": "https://shop.example.org"})
    assert asked == []
    body = client.post("/api/scan/qr", json={"content": "https://shop.example.org", "online_check": True}).json()
    assert asked == ["shop.example.org"] and body["risk_level"] == "high"


def test_only_approved_reports_count_against_a_link(client):  # noqa: F811
    from sqlalchemy import delete, select

    from app.database import SessionLocal
    from app.models import ScamReport
    from app.models.dashboard import ReportDetail
    from test_api import send_report

    send_report(client, description="Fictional test report about a shop that never sends anything", identifier="https://www.reported-shop.org/", identifier_type="url")

    def seen(url):
        body = client.post("/api/scan/url", json={"url": url}).json()
        return "reported_link" in {item["code"] for item in body["indicators"]}

    assert not seen("https://reported-shop.org/buy?x=1")
    with SessionLocal() as db:
        report = db.scalar(select(ScamReport).order_by(ScamReport.id.desc()).limit(1))
        db.scalar(select(ReportDetail).where(ReportDetail.report_id == report.id)).moderation_status = "approved"
        db.commit()
        assert seen("https://reported-shop.org/buy?x=1") and seen("reported-shop.org") and not seen("https://other-shop.org/")
        db.execute(delete(ReportDetail).where(ReportDetail.report_id == report.id))
        db.delete(report)
        db.commit()
