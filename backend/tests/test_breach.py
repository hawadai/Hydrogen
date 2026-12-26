"""The server-side breach sources. Replies are stand-ins: no network."""
import hashlib
import logging

import httpx
import pytest

from test_api import client, reset_limits  # noqa: F401  (also sets the isolated environment)

from app.services import breach_sources, plans

EMAIL = "someone@example.com"


@pytest.fixture
def replies(monkeypatch):
    """Queue replies per host; records every request that would have left the server."""
    queued, sent = {}, []

    def request(method, url, **kwargs):
        sent.append((url, kwargs))
        status, body = queued[url.split("/")[2]].pop(0)
        return httpx.Response(status, json=body, request=httpx.Request(method, url))

    monkeypatch.setattr(breach_sources.httpx, "request", request)
    monkeypatch.setitem(breach_sources._info, "until", 0.0)
    return queued, sent


def post(client, source, email=EMAIL):
    return client.post(f"/api/breach/{source}", json={"email": email, "ticket": plans.breach_ticket(email, full=True)})


def test_leakcheck_sends_only_part_of_a_hash(client, replies):
    queued, sent = replies
    queued["leakcheck.io"] = [(200, {"success": True, "found": 1, "fields": ["first_name"],
                                     "sources": [{"name": "Shop.com", "date": "2025-01"}]})]
    body = post(client, "leakcheck").json()
    assert body == {"rows": [{"name": "Shop.com", "date": "2025-01"}], "fields": ["First name"]}
    assert sent[0][1]["params"] == {"check": hashlib.sha256(EMAIL.encode()).hexdigest()[:24]}
    assert EMAIL not in str(sent)


def test_leakcheck_not_found(client, replies):
    replies[0]["leakcheck.io"] = [(200, {"success": False, "error": "Not found"})]
    assert post(client, "leakcheck").json() == {"rows": []}


def test_orelys_rows(client, replies):
    replies[0]["api.orelys.io"] = [(200, {"found": True, "count": 1, "hidden": 2, "breaches": [
        {"name": "Shop", "breach_date": "2025-01-02", "found_types": ["pass", "email"], "unverified": True, "summary": "x"}]})]
    body = post(client, "orelys").json()
    assert body["hidden"] == 2 and body["rows"][0]["data"] == ["Password", "Email address"]
    assert body["rows"][0]["unverified"] is True


def test_sample_records_are_never_passed_on(client, replies):
    replies[0]["api.projectdiscovery.io"] = [(200, {
        "leak_user_count": [{"user": 2}], "leak_devices_count": [{"devices": 0}],
        "combolist_exposure": [{"combolist_exposure": 0}], "user_sample_data": [{"password": "hunter2secret"}]})]
    response = post(client, "projectdiscovery")
    assert response.json() == {"rows": [], "flagged": True}


@pytest.mark.parametrize("source", ["leakcheck", "orelys", "projectdiscovery"])
@pytest.mark.parametrize("reply", [(200, {"unexpected": 1}), (200, [1]), (500, {}), (302, {})])
def test_a_reply_we_do_not_understand_is_a_failure(client, replies, source, reply):
    queued, _ = replies
    for host in ("leakcheck.io", "api.orelys.io", "api.projectdiscovery.io"):
        queued[host] = [reply]
    assert post(client, source).status_code == 502


def test_upstream_limit_is_reported_as_a_limit(client, replies):
    replies[0]["leakcheck.io"] = [(429, {})]
    assert post(client, "leakcheck").status_code == 429


def test_offline_service_never_receives_the_address(client, replies):
    queued, sent = replies
    queued["api.infosearch.io"] = [(502, {})]
    assert post(client, "infosearch").json() == {"rows": [], "skipped": True}
    assert post(client, "infosearch").json()["skipped"] is True  # remembered, not probed again
    assert len(sent) == 1 and EMAIL not in str(sent)


def test_bad_address_is_refused_and_not_repeated_back(client, replies):
    response = post(client, "orelys", "not an address secret-text")
    assert response.status_code == 422 and "secret-text" not in response.text
    assert replies[1] == []


def test_unknown_source(client):
    assert post(client, "somewhere").status_code == 422


def test_lookups_are_rate_limited(client, replies):
    replies[0]["leakcheck.io"] = [(200, {"success": False, "error": "Not found"})] * 40
    codes = [post(client, "leakcheck").status_code for _ in range(26)]
    assert codes[:25] == [200] * 25 and codes[25] == 429


def test_request_addresses_are_not_logged():
    assert logging.getLogger("httpx").level >= logging.WARNING
