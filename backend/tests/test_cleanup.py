import json
import sqlite3
from datetime import timedelta

import pytest
from test_api import client, reset_limits  # noqa: F401

from app.config import settings
from app.database import SessionLocal
from app.main import app
from app.middleware.security import limiter
from app.models import utcnow
from app.models.cleanup import CleanupSession, CleanupUser, RemovalRequest
from app.services import cleanup, plans, removal_registry

FINDINGS = {"breaches": [
    {"name": "example-shop.com", "date": "2024", "data": ["Email addresses", "Passwords", "IP addresses"]},
    {"name": "other-site.com", "date": "2021", "data": ["Phone numbers", "Names"]},
]}
SESSION = {**FINDINGS, "masked_email": "ab***@example.com", "consent": True}


@pytest.fixture(autouse=True)
def subscribed():
    """Privacy Cleanup is part of the paid plans; test_plans.py checks the lock itself."""
    app.dependency_overrides[plans.paid_plan] = lambda: "standard"
    yield
    app.dependency_overrides.pop(plans.paid_plan, None)


def auth(client):
    limiter.hits.clear()
    return {"Authorization": f"Bearer {client.post('/api/cleanup/workspace').json()['key']}"}


def saved(client, headers, **extra):
    return client.post("/api/cleanup/sessions", json={**SESSION, **extra}, headers=headers).json()


def add(client, headers, provider="hibp_optout", request_type="opt_out", target="", consent=True):
    body = {"consent": consent, "items": [{"provider_id": provider, "request_type": request_type, "target": target}]}
    return client.post("/api/cleanup/requests", json=body, headers=headers)


def patch(client, headers, request_id, **body):
    return client.patch(f"/api/cleanup/requests/{request_id}", json=body, headers=headers)


@pytest.mark.parametrize("label,category", [
    ("Email addresses", "email"), ("IP addresses", "ip"), ("Physical addresses", "address"), ("Passwords", "password"),
    ("password", "password"), ("Password hints", "other"), ("Phone numbers", "phone"), ("Usernames", "username"),
    ("Names", "name"), ("first_name", "name"), ("Dates of birth", "dob"), ("dob", "dob"), ("Credit cards", "financial"),
    ("Bank account numbers", "financial"), ("Social security numbers", "government_id"), ("ssn", "government_id"),
    ("Passport numbers", "government_id"), ("Genders", "other"),
])
def test_data_types_are_classified(label, category):
    assert cleanup.classify(label) == category


@pytest.mark.parametrize("categories,count,level,reason", [
    ([], 0, "low", "no_breaches"), (["email"], 1, "low", "basic"), ([], 1, "low", "unknown_data"),
    (["email"], 6, "medium", "many_breaches"), (["email", "phone"], 1, "medium", "phone"),
    (["password"], 1, "high", "password"), (["phone", "dob"], 1, "high", "identity_combo"),
    (["financial", "password"], 1, "critical", "financial"), (["government_id"], 1, "critical", "government_id"),
])
def test_severity_and_its_reason(categories, count, level, reason):
    got, reasons = cleanup.severity(categories, count)
    assert got == level and reason in reasons


def test_recommendations_follow_what_was_exposed():
    keys = [a["key"] for a in cleanup.recommend(["email", "password"], 1)]
    assert keys[0] == "change_compromised" and "enable_2fa" in keys and "phishing_protection" in keys
    assert "sim_swap" not in keys and "contact_bank" not in keys
    assert "search_yourself" in [a["key"] for a in cleanup.recommend([], 0)]
    assert "review_accounts" in [a["key"] for a in cleanup.recommend([], 1)]  # nothing is invented


def test_analysis_stores_nothing(client):
    body = client.post("/api/cleanup/analyse", json=FINDINGS).json()
    assert (body["breach_count"], body["severity"]) == (2, "high")
    with SessionLocal() as db:
        assert db.query(CleanupSession).count() == 0


@pytest.mark.parametrize("method,path", [
    ("get", "/api/cleanup/workspace"), ("get", "/api/cleanup/export"), ("delete", "/api/cleanup/workspace"),
    ("patch", "/api/cleanup/actions/x"), ("patch", "/api/cleanup/requests/x"),
])
def test_a_key_is_required(client, method, path):
    body = {"json": {"status": "done"}} if method == "patch" else {}
    assert getattr(client, method)(path, **body).status_code == 401
    assert getattr(client, method)(path, headers={"Authorization": "Bearer " + "x" * 43}, **body).status_code == 401


def test_consent_is_enforced(client):
    headers = auth(client)
    assert client.post("/api/cleanup/sessions", json={**SESSION, "consent": False}, headers=headers).status_code == 422
    assert add(client, headers, consent=False).status_code == 422
    assert client.get("/api/cleanup/workspace", headers=headers).json()["requests"] == []


def test_a_full_email_or_extra_fields_are_refused(client):
    headers = auth(client)
    for bad in ({"masked_email": "someone@example.com"}, {"password": "hunter2"}):
        assert client.post("/api/cleanup/sessions", json={**SESSION, **bad}, headers=headers).status_code == 422


def test_saved_check_and_repeat_save(client):
    headers = auth(client)
    first = saved(client, headers)
    again = saved(client, headers)
    assert first["session"]["severity"] == "high" and first["session"]["breach_count"] == 2
    assert len([h for h in again["history"] if h["type"] == "check"]) == 1
    assert len(again["actions"]) == len(first["actions"]) > 5
    assert "google_results_about_you" in first["suggested_providers"]
    assert "spokeo" not in first["suggested_providers"]  # US only
    us = client.patch("/api/cleanup/preferences", json={"region": "US"}, headers=headers).json()
    assert "spokeo" in us["suggested_providers"] and "california_drop" not in us["suggested_providers"]


def test_duplicates_are_refused_until_closed(client):
    headers = auth(client)
    one = add(client, headers).json()["results"][0]
    two = add(client, headers).json()["results"][0]
    assert (one["outcome"], two["outcome"], two["id"]) == ("created", "exists", one["id"])
    assert add(client, headers, "site_account_deletion", "account_deletion", "a.com").json()["results"][0]["outcome"] == "created"
    assert add(client, headers, "site_account_deletion", "account_deletion", "b.com").json()["results"][0]["outcome"] == "created"
    assert add(client, headers, "no_such_provider").json()["results"][0]["outcome"] == "unknown_provider"
    patch(client, headers, one["id"], status="cancelled")
    assert add(client, headers).json()["results"][0]["outcome"] == "created"
    assert patch(client, headers, one["id"], status="not_started").status_code == 409  # the new one is open


def test_status_steps_evidence_and_retry(client):
    headers = auth(client)
    rid = add(client, headers).json()["results"][0]["id"]
    assert patch(client, headers, rid, status="confirmed").status_code == 409
    assert patch(client, headers, rid, status="submitted").json()["requests"][0]["submitted_at"]
    assert patch(client, headers, rid, status="confirmed").status_code == 422  # no evidence
    failed = patch(client, headers, rid, status="failed").json()
    assert failed["progress"]["failed"] == 1 and failed["progress"]["confirmed"] == 0
    assert patch(client, headers, rid, status="in_progress").status_code == 200  # retry
    patch(client, headers, rid, status="submitted")
    done = patch(client, headers, rid, status="confirmed", evidence="Email 'Opt-out complete', 26 Dec").json()
    request = done["requests"][0]
    assert request["status"] == "confirmed" and request["verification"] == "user_reported"
    assert [e["to"] for e in request["timeline"]][:2] == ["not_started", "submitted"]


def test_progress_counts_sent_and_confirmed_apart(client):
    headers = auth(client)
    work = saved(client, headers)
    total = work["progress"]["security_total"]
    rid = add(client, headers).json()["results"][0]["id"]
    after = patch(client, headers, rid, status="submitted").json()["progress"]
    assert (after["submitted"], after["confirmed"], after["total"]) == (1, 0, total + 1)
    assert after["percent"] == round(100 / (total + 1))
    action = work["actions"][0]["id"]
    one = client.patch(f"/api/cleanup/actions/{action}", json={"status": "done"}, headers=headers).json()["progress"]
    assert one["security_done"] == 1
    skipped = client.patch(f"/api/cleanup/actions/{action}", json={"status": "not_applicable"}, headers=headers).json()
    assert skipped["progress"]["security_total"] == total - 1


def test_one_user_cannot_reach_another(client):
    mine, theirs = auth(client), auth(client)
    work = saved(client, mine)
    rid = add(client, mine).json()["results"][0]["id"]
    assert patch(client, theirs, rid, status="submitted").status_code == 404
    assert client.patch(f"/api/cleanup/actions/{work['actions'][0]['id']}", json={"status": "done"}, headers=theirs).status_code == 404
    other = client.get("/api/cleanup/export", headers=theirs).json()
    assert other["requests"] == [] and other["actions"] == [] and other["session"] is None
    body = {"consent": True, "session_id": work["session"]["id"], "items": [{"provider_id": "hibp_optout", "request_type": "opt_out"}]}
    assert client.post("/api/cleanup/requests", json=body, headers=theirs).status_code == 404


def test_sensitive_text_is_encrypted_and_codes_are_removed(client):
    headers = auth(client)
    saved(client, headers)
    rid = add(client, headers).json()["results"][0]["id"]
    request = patch(client, headers, rid, notes="my password: Secret123 and ref 99").json()["requests"][0]
    assert "Secret123" not in request["notes"]
    raw = sqlite3.connect(settings.database_url.removeprefix("sqlite:///"))
    stored = " ".join(str(v) for table in ("cleanup_sessions", "removal_requests")
                      for row in raw.execute(f"select * from {table}") for v in row)
    raw.close()
    assert "example-shop.com" not in stored and "ab***" not in stored and "ref 99" not in stored


def test_delete_removes_everything(client):
    headers = auth(client)
    saved(client, headers)
    add(client, headers)
    assert client.delete("/api/cleanup/workspace", headers=headers).status_code == 200
    assert client.get("/api/cleanup/workspace", headers=headers).status_code == 401


def test_old_records_are_removed_after_the_chosen_period(client):
    headers = auth(client)
    saved(client, headers)
    rid = add(client, headers).json()["results"][0]["id"]
    patch(client, headers, rid, status="cancelled")
    with SessionLocal() as db:
        for model in (CleanupSession, RemovalRequest):
            for row in db.query(model).all():
                row.created_at = row.updated_at = utcnow() - timedelta(days=100) if model is RemovalRequest else utcnow() - timedelta(days=100)
        db.commit()
    body = client.patch("/api/cleanup/preferences", json={"retention_days": 30}, headers=headers).json()
    assert body["session"] is None and body["requests"] == []
    with SessionLocal() as db:
        for user in db.query(CleanupUser).all():
            user.last_seen_at = utcnow() - timedelta(days=400)
        db.commit()
        assert cleanup.purge_inactive(db, 365) > 0
        assert db.query(CleanupUser).count() == 0


def test_provider_links_are_trusted_and_translated(client):
    english = client.get("/api/cleanup/providers").json()["providers"]
    nepali = client.get("/api/cleanup/providers?language=ne").json()["providers"]
    assert len(english) == len(json.loads(removal_registry.DEFAULT_FILE.read_text(encoding="utf-8"))["providers"])
    assert all(removal_registry.trusted(p["removal_url"]) and p["automation"] == "none" for p in english)
    assert english[0]["steps"] != nepali[0]["steps"]
    assert not removal_registry.trusted("http://haveibeenpwned.com/")
    assert not removal_registry.trusted("https://haveibeenpwned.com.evil.example/")


def test_workspace_creation_is_rate_limited(client):
    limiter.hits.clear()
    codes = [client.post("/api/cleanup/workspace").status_code for _ in range(7)]
    assert codes[:5] == [201] * 5 and codes[-1] == 429
