"""Online link checks with stand-in replies: no network."""
import struct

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
    names = [*rep.FILTERS, "PhishStats"]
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
    answers[1]["value"] = online(listed=["PhishStats"])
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
    monkeypatch.setitem(rep._feed, "until", 0.0)
    result = rep.check("a.example.org", "example.org", "/")
    assert {entry["state"] for entry in result["sources"]} == {"unavailable"}
    assert result["age_days"] is None and result["exists"] is None
