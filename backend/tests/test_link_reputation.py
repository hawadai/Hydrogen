"""Online link checks with stand-in replies: no network."""
import base64
import hashlib
import json
import struct
import time

import httpx
import pytest

from test_api import client, reset_limits  # noqa: F401  (also sets the isolated environment)

from app.services import link_reputation as rep


def scan(client, url, **extra):
    response = client.post("/api/scan/url", json={"url": url, **extra})
    assert response.status_code == 200, response.text
    return response.json()


def codes(result):
    return {item["code"] for item in result["indicators"]}


def online(listed=(), age=900, exists=True, down=()):
    names = [*rep.FILTERS, "OpenPhish"]
    return {"sources": [{"source": n, "state": "unavailable" if n in down else "listed" if n in listed else "not_listed"}
                        for n in names], "age_days": age, "exists": exists}


@pytest.fixture
def answers(monkeypatch):
    asked, reply = [], {}

    def check(host, domain, path):
        asked.append((host, domain, path))
        return reply["value"]

    monkeypatch.setattr(rep, "check", check)
    reply["value"] = online()
    return asked, reply


def test_nothing_is_sent_without_consent(client, answers):
    scan(client, "https://shop.example.org/a?token=1")
    assert answers[0] == []


def test_flagged_by_a_service(client, answers):
    answers[1]["value"] = online(listed=["Quad9"])
    result = scan(client, "https://shop.example.org/a", online_check=True)
    assert "listed_online" in codes(result) and result["risk_level"] == "high"
    assert "Quad9" in str(result["indicators"])


def test_new_and_missing_domains(client, answers):
    answers[1]["value"] = online(age=4)
    assert "new_domain" in codes(scan(client, "https://fresh.example.org", online_check=True))
    answers[1]["value"] = online(exists=False, age=None)
    assert "domain_not_found" in codes(scan(client, "https://gone.example.org", online_check=True))


def test_official_site_is_not_flagged_by_a_community_list(client, answers):
    answers[1]["value"] = online(listed=["OpenPhish"])
    result = scan(client, "https://esewa.com.np/", online_check=True)
    assert "listed_online" not in codes(result)


def test_ip_addresses_are_not_sent(client, answers):
    scan(client, "http://203.0.113.9/login", online_check=True)
    assert answers[0] == []


@pytest.mark.parametrize(("host", "expected"), [
    ("Example.ORG", "example.org"), ("नेपाल.com", "xn--l2bey1c2b.com"), ("203.0.113.9", None),
    ("localhost", None), ("a b.com", None), ("x.com/../y", None), ("bad)(.com", None),
])
def test_only_real_website_names_are_looked_up(host, expected):
    assert rep.hostname(host) == expected


def test_one_bad_page_does_not_flag_a_shared_site():
    listed = "https://sites.example.com/bad-page"
    assert rep._same_page(listed, "sites.example.com", "/bad-page/")
    assert not rep._same_page(listed, "sites.example.com", "/good-page")
    assert rep._same_page("https://evil.example/", "evil.example", "/anything")


def message(code, *addresses):
    body = struct.pack(">6H", 0, 0x8180 | code, 1, len(addresses), 0, 0) + b"\x01a\x03org\0" + struct.pack(">2H", 1, 1)
    for address in addresses:
        body += b"\xc0\x0c" + struct.pack(">HHIH", 1, 1, 60, 4) + bytes(map(int, address.split(".")))
    return body


@pytest.mark.parametrize(("filtered", "plain", "blocked"), [
    (message(0, "0.0.0.0"), None, True),
    (message(3), message(0, "192.0.2.1"), True),
    (message(3), message(3), False),
    (message(0, "192.0.2.1"), None, False),
])
def test_reading_filter_answers(monkeypatch, filtered, plain, blocked):
    def get(url, **_):
        return httpx.Response(200, content=plain if url == rep.PLAIN_DNS else filtered, request=httpx.Request("GET", url))

    monkeypatch.setattr(rep, "_get", get)
    assert rep._blocked("https://filter.invalid/dns-query", "a.org") is blocked


def test_failing_services_are_unavailable_not_clean(monkeypatch):
    def fail(*_, **__):
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(rep, "_get", fail)
    monkeypatch.setattr(rep, "_feeds", {})
    result = rep.check("a.example.org", "example.org", "/")
    assert {entry["state"] for entry in result["sources"]} == {"unavailable"}
    assert result["age_days"] is None and result["exists"] is None


def steps(client, url, **extra):
    response = client.post("/api/scan/url/steps", json={"url": url, **extra})
    assert response.status_code == 200, response.text
    return [json.loads(line) for line in response.text.splitlines()]


def replies(listed=(), age=900):
    def ask(host, domain, path):
        for name in reversed(rep.SERVICES):
            yield name, name in listed, 12
        yield rep.EXISTS, True, 5
        yield rep.AGE, age, 40
    return ask


def test_steps_end_with_the_same_result(client, monkeypatch):
    monkeypatch.setattr(rep, "ask", replies(listed=["Quad9"]))
    lines = steps(client, "http://esewa-login.example.org/a.apk", online_check=True)
    assert [x["step"] for x in lines] == ["read", *["service"] * len(rep.SERVICES), "result"]
    first, last = lines[0], lines[-1]["result"]
    assert {x["source"] for x in lines[1:-1]} == set(first["services"]) == set(rep.SERVICES)
    assert next(x for x in lines[1:-1] if x["source"] == "Quad9") == {"step": "service", "source": "Quad9", "state": "listed", "ms": 12}
    flagged = {x["code"] for x in first["tests"] if x["state"] == "flagged"}
    assert {"brand_impersonation", "download_link", "no_https"} <= flagged <= codes(last)
    plain = scan(client, "http://esewa-login.example.org/a.apk", online_check=True)
    assert plain == last


def test_steps_ask_nobody_without_consent_or_a_name(client, monkeypatch):
    def never(*_):
        raise AssertionError("asked")

    monkeypatch.setattr(rep, "ask", never)
    for url, extra in (("https://shop.example.org", {}), ("http://203.0.113.9/", {"online_check": True})):
        lines = steps(client, url, **extra)
        assert [x["step"] for x in lines] == ["read", "result"] and lines[0]["services"] == []


def test_tests_that_do_not_apply_are_skipped(client):
    states = {x["code"]: x["state"] for x in steps(client, "203.0.113.9/login")[0]["tests"]}
    assert states["ip_host"] == "flagged" and states["shortener"] == "skipped" and states["no_https"] == "skipped"
    assert states["odd_port"] == "clear"


def test_steps_refuse_a_bad_address_and_do_not_flag_official_sites(client, monkeypatch):
    assert client.post("/api/scan/url/steps", json={"url": "not a link"}).status_code == 422
    monkeypatch.setattr(rep, "ask", replies(listed=["OpenPhish"]))
    lines = steps(client, "https://esewa.com.np/", online_check=True)
    assert all(x["state"] != "listed" for x in lines[1:-1]) and "listed_online" not in codes(lines[-1]["result"])


def test_slow_services_are_reported_as_no_answer(monkeypatch):
    monkeypatch.setattr(rep, "DEADLINE", 0.2)
    monkeypatch.setattr(rep, "_get", lambda *_, **__: time.sleep(0.6))
    got = {name: (answer, ms) for name, answer, ms in rep.ask("a.example.org", "example.org", "/")}
    assert set(got) == {*rep.SERVICES, rep.AGE, rep.EXISTS} and set(got.values()) == {(None, None)}


def test_a_listed_website_covers_the_names_under_it(monkeypatch):
    monkeypatch.setattr(rep, "_feeds", {})
    monkeypatch.setattr(rep, "_get", lambda url, **_: httpx.Response(200, text="bad.example\nother.example\n", request=httpx.Request("GET", url)))
    assert rep._cert_pl("bad.example") and rep._cert_pl("login.bad.example")
    assert not rep._cert_pl("notbad.example") and not rep._cert_pl("example")


def test_google_addresses_follow_its_published_examples():
    def made(url):
        return set(rep.expressions(*url))
    assert made(("a.b.com", "b.com", "/1/2.html")) == {f"{h}{p}" for h in ("a.b.com", "b.com") for p in ("/1/2.html", "/", "/1/")}
    assert made(("a.b.c.d.e.f.com", "f.com", "/1.html")) == {
        f"{h}{p}" for h in ("a.b.c.d.e.f.com", "c.d.e.f.com", "d.e.f.com", "e.f.com", "f.com") for p in ("/1.html", "/")}
    assert made(("x.com", "x.com", "/a/../b/%2e%2e/c//d/")) == {"x.com/c/d/", "x.com/", "x.com/c/"}


@pytest.mark.parametrize("detail,expected", [
    ({"threatType": "SOCIAL_ENGINEERING"}, True), ({"threatType": "SOCIAL_ENGINEERING", "attributes": ["CANARY"]}, False),
    ({"threatType": "SOMETHING_NEW"}, False)])
def test_google_gets_only_short_codes(monkeypatch, detail, expected):
    asked = {}
    full = hashlib.sha256(b"bad.example/").digest()

    def get(url, **kwargs):
        asked.update(url=url, **kwargs)
        other = {"fullHash": base64.b64encode(full[:4] + bytes(28)).decode(), "fullHashDetails": [{"threatType": "MALWARE"}]}
        return httpx.Response(200, json={"fullHashes": [other, {"fullHash": base64.b64encode(full).decode(), "fullHashDetails": [detail]}]},
                              request=httpx.Request("GET", url))

    monkeypatch.setattr(rep.settings, "safe_browsing_key", "test-key")
    monkeypatch.setattr(rep, "_get", get)
    assert rep._google("bad.example", "bad.example", "/secret-page") is expected
    assert all(len(base64.b64decode(p)) == 4 for p in asked["params"]["hashPrefixes"])
    assert "bad.example" not in str(asked) and "secret-page" not in str(asked) and "test-key" not in str(asked["params"])


def test_google_without_a_match(monkeypatch):
    monkeypatch.setattr(rep, "_get", lambda url, **_: httpx.Response(200, json={}, request=httpx.Request("GET", url)))
    assert rep._google("good.example", "good.example", "/") is False


@pytest.mark.parametrize("url", ["https://googleapis.com", "https://dns.google", "https://amazon.de", "https://amazon.com.tr", "https://primepay.com",
                                 "https://9to5google.com", "https://finance.com", "https://apply.com"])
def test_real_names_with_a_brand_word_are_not_flagged(client, url):
    assert scan(client, url)["risk_level"] == "low"


@pytest.mark.parametrize("url", ["https://netflix-billing.example.top", "https://esewa-login.vercel.app", "https://paypal.xyz", "https://connectips-kyc.web.app"])
def test_fake_names_are_flagged(client, url):
    assert scan(client, url)["risk_level"] in ("moderate", "high")


def test_free_addresses_are_judged_by_their_own_name():
    from app.detectors.url import registrable_domain
    assert registrable_domain("a.shop.vercel.app") == "shop.vercel.app" and registrable_domain("www.google.com.hk") == "google.com.hk"
