"""Nepal Scam Dashboard: privacy, counting, moderation, access control and imports."""
import io
import json
from datetime import timedelta

import pytest
from PIL import Image
from sqlalchemy import delete, select

from test_api import client, send_report  # noqa: F401  (sets the test environment first)

from app.database import SessionLocal
from app.middleware.security import limiter
from app.models import ScamReport, utcnow
from app.models import dashboard as models
from app.services import dashboard_notify, dashboard_privacy as privacy, dashboard_sources, dashboard_stats as stats

PASSWORD = "correct-horse-battery"


@pytest.fixture(autouse=True)
def clean():
    limiter.hits.clear()


@pytest.fixture(scope="module", autouse=True)
def empty(client):  # noqa: F811
    with SessionLocal() as db:
        for model in (models.Evidence, models.ReportDetail, models.MessagePattern, models.Warning_, models.ExternalItem, ScamReport):
            db.execute(delete(model))
        db.commit()


@pytest.fixture(scope="module")
def staff(client, empty):  # noqa: F811
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("ADMIN_SETUP_KEY", "setup-key-for-tests")
        limiter.hits.clear()
        body = {"username": "boss", "password": PASSWORD, "setup_key": "wrong"}
        assert client.post("/api/admin/setup", json=body).status_code == 403
        assert client.post("/api/admin/setup", json={**body, "setup_key": "setup-key-for-tests"}).status_code == 201
        assert client.post("/api/admin/setup", json={**body, "username": "second", "setup_key": "setup-key-for-tests"}).status_code == 403
    token = client.post("/api/admin/login", json={"username": "boss", "password": PASSWORD}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


def data(client, **params):  # noqa: F811
    return client.get("/api/dashboard/data", params=params).json()


def add(client, number, **fields):  # noqa: F811
    limiter.hits.clear()
    return send_report(client, description=f"Fictional dashboard test report number {number} about a scam", **fields)


def test_empty_dashboard_shows_nothing_invented(client, empty):  # noqa: F811
    d = data(client)
    assert d["cards"]["total"] == 0 and d["cards"]["loss"] == 0 and d["categories"] == []
    assert d["cards"]["change"] is None and d["last_sync"] is None and d["high_risk_warnings"] == 0
    assert client.get("/api/dashboard/feed").json()["items"] == []
    assert client.get("/api/dashboard/messages").json()["items"] == []
    assert client.get("/api/dashboard/warnings").json()["items"] == []


def test_messages_are_redacted():
    text = privacy.scrub("Dear Ram Bahadur, send OTP 123456 to 9812345678 or a@b.com, txn ABC123XY9, @badguy http://evil.example/x")
    for secret in ("Ram", "123456", "9812345678", "a@b.com", "ABC123XY9", "@badguy", "http://"):
        assert secret not in text, secret
    assert "[name]" in text and "[link: evil[.]example]" in text
    assert privacy.language_of("तपाईंले पुरस्कार जित्नुभयो") == "ne"
    assert privacy.language_of("tapai ko khata bata paisa pathau") == "rn"
    spans, reasons = privacy.analyse_message("Congratulations! Send your OTP immediately")
    assert spans and len(reasons) >= 3


def test_counting_and_province_suppression(client, empty, staff):  # noqa: F811
    message = "Congratulations you won a cashback prize, send your OTP now to claim it"
    for i in range(6):
        assert add(client, i, category="wallet_reward", province="bagmati", amount_npr=1000, brand="esewa",
                   message=f"{message} {i}").status_code == 201
    for i in range(6, 8):
        add(client, i, category="phishing", province="koshi", amount_npr=500)
    d = data(client)
    assert d["cards"]["total"] == 8 and d["cards"]["today"] == 8 and d["cards"]["loss"] == 7000
    assert d["cards"]["unconfirmed"] == 8 and d["cards"]["verified"] == 0 and d["cards"]["awaiting"] == 8
    assert d["categories"][0] == {"key": "wallet_reward", "count": 6, "percent": 75.0, "change": None, "previous": 0}
    provinces = {p["key"]: p for p in d["provinces"]}
    assert provinces["koshi"]["suppressed"] and provinces["koshi"]["count"] is None
    # only one province was below five, so a second one is hidden to stop subtraction
    assert provinces["bagmati"]["suppressed"] or sum(p["suppressed"] for p in d["provinces"]) >= 2
    narrowed = data(client, province="koshi")
    assert narrowed["suppressed"] and narrowed["cards"] is None
    assert data(client, province="bagmati", range="7d")["suppressed"]
    assert data(client, range="7d")["provinces"] is None
    loss = data(client, loss_min=400, loss_max=600)
    assert loss["suppressed"] and loss["categories"] == []


def test_province_figures_cannot_be_worked_out_by_subtraction():
    from types import SimpleNamespace as R

    def rows(**per_province):
        return [R(province=p, amount_npr=None, verification_status="unverified", scam_category="otp")
                for p, n in per_province.items() for _ in range(n)]

    shown = {p["key"]: p["count"] for p in stats.provinces(rows(bagmati=10, koshi=6, gandaki=5, lumbini=2))}
    # 23 - 16 = 7 hidden reports, spread over two or more provinces
    assert shown["lumbini"] is None and shown["gandaki"] is None and shown["koshi"] == 6 and shown["bagmati"] == 10


def test_scheduled_jobs_need_the_secret(client, monkeypatch):
    from app.services import dashboard_jobs

    ran = []
    monkeypatch.setattr(dashboard_jobs, "sync_sources", lambda: ran.append("sync") or {"ok": 0, "failed": 0})
    monkeypatch.delenv("CRON_SECRET", raising=False)
    assert client.get("/api/jobs/sync").status_code == 401
    assert client.get("/api/jobs/sync", headers={"Authorization": "Bearer "}).status_code == 401
    monkeypatch.setenv("CRON_SECRET", "test-only-secret-value")
    assert client.get("/api/jobs/sync", headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert client.get("/api/jobs/daily").status_code == 401
    assert not ran
    assert client.get("/api/jobs/sync", headers={"Authorization": "Bearer test-only-secret-value"}).status_code == 200
    assert ran == ["sync"]
    assert client.get("/api/jobs/daily", headers={"Authorization": "Bearer test-only-secret-value"}).status_code == 200


def test_two_first_visitors_share_one_alert_key(client):
    from app.database import SessionLocal
    from app.models.dashboard import State
    from app.services import dashboard_notify

    with SessionLocal() as db:
        db.query(State).filter(State.key == "vapid").delete()
        db.commit()
    with SessionLocal() as late:
        real_get = late.get
        answers = []

        def get_after_the_other_visitor(model, key):
            if not answers:  # looks first, finds nothing, then the other visitor saves their keys
                answers.append(None)
                with SessionLocal() as early:
                    answers.append(dashboard_notify.vapid_keys(early))
                return None
            return real_get(model, key)

        late.get = get_after_the_other_visitor
        assert dashboard_notify.vapid_keys(late) == answers[1]


def test_news_is_grouped_by_scam_type():
    from app.services.dashboard_news import kind_of

    assert kind_of("Cyber Bureau warns ConnectIPS users against phishing links") == "phishing"
    assert kind_of("Ncell Warns Customers Against Fake Anniversary Prize Offers") == "lottery"
    assert kind_of("नेपालमा अनलाइन ठगी बढ्यो") == "other"
    assert kind_of("Police launch fraud investigation against a named person in Nepal", "online") is None
    assert kind_of("Former minister released in Nepal worker fraud case", "online") is None
    assert kind_of("Nepal consumers left vulnerable to gold fraud") is None
    assert kind_of("Google testing in-call scam alert") is None  # nothing to do with Nepal
    assert kind_of("Nepal banks add QR payments for travellers") is None  # not about a scam


def test_latest_shows_real_stories_newest_first(client):
    from app.database import SessionLocal
    from app.services import dashboard_sources as sources
    from app.models.dashboard import ExternalItem, Source

    with SessionLocal() as db:
        source = db.get(Source, "onlinekhabar_en")
        categories, brands = sources.keyword_map(db)
        sources.store_items(db, source, [
            {"title": "Nepal job scam on WhatsApp asks for a fee", "url": "https://example.com/2026/01/05/a/", "excerpt": "", "published_at": None},
            {"title": "OTP scam calls rise in Kathmandu", "url": "https://example.com/2026/03/09/b/", "excerpt": "", "published_at": None},
        ], categories, brands)
        db.commit()
    body = client.get("/api/dashboard/latest").json()
    titles = [s["title"] for s in body["stories"]]
    assert titles.index("OTP scam calls rise in Kathmandu") < titles.index("Nepal job scam on WhatsApp asks for a fee")
    assert {"otp", "employment"} <= {k["kind"] for k in body["kinds"]}
    with SessionLocal() as db:  # the test database is shared
        db.query(ExternalItem).filter(ExternalItem.url.like("https://example.com/2026/%")).delete(synchronize_session=False)
        db.commit()


def test_wordpress_api_replies_are_read():
    from app.services.dashboard_sources import Blocked, parse_wordpress

    body = json.dumps([{"id": 1, "date_gmt": "2026-03-01T10:00:00", "title": {"rendered": "OTP scam &#8217;rises&#8217;"},
                        "link": "https://example.com/a"}, {"title": {"rendered": "no link"}}]).encode()
    [item] = parse_wordpress(body)
    assert item["title"] == "OTP scam ’rises’" and item["published_at"].year == 2026
    with pytest.raises(Blocked):
        parse_wordpress(b"<html>not json</html>")


def test_one_event_told_twice_is_counted_once():
    from datetime import datetime

    from app.services.dashboard_news import same_event, words

    story = lambda title: {"_when": datetime(2026, 1, 5), "_words": words(title)}
    assert same_event(story("41 Chinese nationals arrested over suspected online fraud"),
                      story("Police arrest 41 in raid on Chinese-run scam centre in Kathmandu"))
    assert not same_event(story("Nepal job scam asks for a fee"), story("OTP scam calls rise in Kathmandu"))


def test_stand_in_feeds_wait_until_needed(client, monkeypatch):
    from app.database import SessionLocal
    from app.models.dashboard import Source
    from app.services import dashboard_sources as sources

    asked = []
    monkeypatch.setattr(sources, "fetch", lambda url, cache=None: asked.append(url) or None)  # "nothing changed"
    keep = ("status", "next_due_at", "last_attempt_at", "last_success_at")
    with SessionLocal() as db:
        before = {row.id: [getattr(row, k) for k in keep] for row in db.query(Source)}
        for row in db.query(Source):
            row.next_due_at = None
        db.commit()
        sources.sync_due(db)
        assert db.get(Source, "okh_rss_fraud").status == "standby"
        assert db.get(Source, "gnews_en").status == "permission_required"
    assert not any("news.google.com" in u or u.endswith("feed?s=online%20fraud") for u in asked)
    with SessionLocal() as db:  # the test database is shared
        for row in db.query(Source):
            for key, value in zip(keep, before[row.id]):
                setattr(row, key, value)
        db.commit()


def test_message_library_groups_and_needs_approval(client, staff):  # noqa: F811
    assert client.get("/api/dashboard/messages").json()["total"] == 0
    pending = client.get("/api/admin/patterns", headers=staff).json()["items"]
    assert len(pending) == 1 and pending[0]["count"] == 6 and pending[0]["verification"] == "unconfirmed"
    client.patch(f"/api/admin/patterns/{pending[0]['id']}", json={"status": "approved"}, headers=staff)
    shown = client.get("/api/dashboard/messages").json()["items"]
    assert shown[0]["count"] == 6 and shown[0]["status"] == "unconfirmed" and shown[0]["highlights"] and shown[0]["reasons"]


def test_same_words_from_another_person_are_not_counted_twice(client, staff):  # noqa: F811
    before = data(client)["cards"]["total"]
    assert add(client, 0, category="wallet_reward").status_code == 409  # same sender
    with SessionLocal() as db:
        for row in db.scalars(select(ScamReport)):
            row.reporter_hash = "someone-else"
        db.commit()
    assert add(client, 0, category="wallet_reward").status_code == 201
    assert data(client)["cards"]["total"] == before


def test_feed_shows_only_reviewed_summaries(client, staff):  # noqa: F811
    assert client.get("/api/dashboard/feed").json()["items"] == []
    items = client.get("/api/admin/reports", headers=staff).json()["items"]
    koshi = next(r for r in items if r["province"] == "koshi")
    bagmati = next(r for r in items if r["province"] == "bagmati")
    for row in (koshi, bagmati):
        client.patch(f"/api/admin/reports/{row['id']}", headers=staff,
                     json={"moderation": "approved", "public_summary": "A reviewed summary, call 9812345678."})
    feed = client.get("/api/dashboard/feed").json()["items"]
    assert len(feed) == 2 and all(i["status"] == "unverified" and "9812345678" not in i["summary"] for i in feed)
    assert {i["province"] for i in feed} == {"bagmati", None}  # koshi has too few reports to be named
    client.patch(f"/api/admin/reports/{koshi['id']}", headers=staff, json={"moderation": "fraudulent"})
    assert len(client.get("/api/dashboard/feed").json()["items"]) == 1
    assert data(client)["cards"]["total"] == 7


def test_form_rules(client):  # noqa: F811
    limiter.hits.clear()
    assert send_report(client, consent=False).status_code == 422
    assert send_report(client, category="nope", description="Fictional report with an unknown category").status_code == 422
    assert send_report(client, incident_date=(stats.today() + timedelta(days=2)).isoformat()).status_code == 422
    assert send_report(client, challenge="1.2.3", description="Fictional report with a forged ticket here").status_code == 400
    limiter.hits.clear()
    bot = send_report(client, website="http://spam.example", description="A bot filled in the hidden field of the form")
    assert bot.status_code == 201
    assert client.get(f"/api/dashboard/report/{bot.json()['reference']}").status_code == 404


def test_reference_and_evidence_are_private(client, staff):  # noqa: F811
    limiter.hits.clear()
    ticket = client.get("/api/dashboard/challenge").json()["token"]
    import itertools
    from app.services import challenge

    nonce = next(str(n) for n in itertools.count() if challenge.solved(ticket, str(n)))
    picture = io.BytesIO()
    exif = Image.Exif()
    exif[0x010F] = "SecretPhoneMaker"
    Image.new("RGB", (40, 40), "white").save(picture, "JPEG", exif=exif)
    body = {"category": "phishing", "description": "Fictional report that carries a screenshot file", "consent": True,
            "challenge": ticket, "nonce": nonce}
    sent = client.post("/api/dashboard/report", data={"data": json.dumps(body)},
                       files={"screenshot": ("s.jpg", picture.getvalue(), "image/jpeg")})
    assert sent.status_code == 201
    status = client.get(f"/api/dashboard/report/{sent.json()['reference']}").json()
    assert status["status"] == "unverified" and status["moderation"] == "pending" and "description" not in status
    report = next(r for r in client.get("/api/admin/reports", headers=staff).json()["items"] if r["evidence"])
    assert client.get(f"/api/admin/reports/{report['id']}/evidence").status_code == 401
    stored = client.get(f"/api/admin/reports/{report['id']}/evidence", headers=staff)
    assert stored.status_code == 200 and b"SecretPhoneMaker" not in stored.content
    with SessionLocal() as db:
        assert db.scalar(select(models.Evidence.data))[:5] == b"gAAAA"  # encrypted at rest
    limiter.hits.clear()
    bad = client.post("/api/dashboard/report", data={"data": "{}"}, files={"screenshot": ("x.exe", b"MZ", "image/png")})
    assert bad.status_code == 422


@pytest.mark.parametrize("path", ["overview", "reports", "patterns", "warnings", "sources", "categories", "logs", "users", "export", "corrections"])
def test_admin_needs_sign_in(client, path):  # noqa: F811
    assert client.get(f"/api/admin/{path}").status_code == 401
    assert client.get(f"/api/admin/{path}", headers={"Authorization": "Bearer made-up"}).status_code == 401


def test_roles_and_lockout(client, staff):  # noqa: F811
    made = client.post("/api/admin/users", headers=staff, json={"username": "helper", "password": PASSWORD, "role": "moderator"})
    assert made.status_code == 201
    token = client.post("/api/admin/login", json={"username": "helper", "password": PASSWORD}).json()["token"]
    helper = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/admin/reports", headers=helper).status_code == 200
    assert client.get("/api/admin/users", headers=helper).status_code == 403
    assert client.delete("/api/admin/reports/1", headers=helper).status_code == 403
    limiter.hits.clear()
    for _ in range(5):
        assert client.post("/api/admin/login", json={"username": "helper", "password": "wrong-password"}).status_code == 401
    assert client.post("/api/admin/login", json={"username": "helper", "password": PASSWORD}).status_code == 401
    assert client.post("/api/admin/logout", headers=helper, json={}).status_code == 200
    assert client.get("/api/admin/reports", headers=helper).status_code == 401
    with SessionLocal() as db:
        assert PASSWORD not in db.scalar(select(models.AdminUser.password_hash))


def test_warnings_publish_and_stay_separate_from_counts(client, staff):  # noqa: F811
    total = data(client)["cards"]["total"]
    warning = {"title": "Fictional test warning", "description": "A fictional warning for the tests.", "category": "phishing",
               "risk": "critical", "status": "official_advisory", "source_name": "Test source"}
    assert client.post("/api/admin/warnings", headers=staff, json=warning).status_code == 422  # advisory needs a link
    made = client.post("/api/admin/warnings", headers=staff, json={**warning, "source_url": "https://example.org/a"})
    assert made.status_code == 201
    d = data(client)
    assert d["high_risk_warnings"] == 1 and d["cards"]["total"] == total
    assert client.get("/api/dashboard/warnings").json()["items"][0]["risk"] == "critical"
    client.put(f"/api/admin/warnings/{made.json()['id']}", headers=staff,
               json={**warning, "source_url": "https://example.org/a", "lifecycle": "archived"})
    assert client.get("/api/dashboard/warnings").json()["items"] == []


FEED = b"""<?xml version="1.0"?><rss version="2.0"><channel>
<item><title>Police warn of new eSewa phishing scam</title><link>https://news.example/a</link>
<description>&lt;p&gt;Fraudsters send links.&lt;/p&gt;</description><pubDate>Mon, 21 Dec 2026 10:00:00 +0545</pubDate></item>
<item><title>Football results</title><link>https://news.example/b</link><description>Sport.</description></item>
</channel></rss>"""


def test_feeds_import_once_and_never_count_as_incidents(client, staff, monkeypatch):  # noqa: F811
    total = data(client)["cards"]["total"]
    monkeypatch.setattr(dashboard_sources, "fetch", lambda url, cache=None: FEED)
    for _ in range(2):
        assert client.post("/api/admin/sources/nrb/refresh", headers=staff, json={}).json()["ok"]
    items = client.get("/api/dashboard/articles").json()["items"]
    assert len(items) == 1 and items[0]["brand"] == "esewa" and "<p>" not in items[0]["excerpt"]
    assert data(client)["cards"]["total"] == total
    source = next(s for s in client.get("/api/dashboard/sources").json()["items"] if s["id"] == "nrb")
    assert source["status"] == "connected" and source["imported"] == 1 and source["last_success_at"]


def test_failed_source_is_reported_and_keeps_old_items(client, staff, monkeypatch):  # noqa: F811
    def broken(url, cache=None):
        raise dashboard_sources.Blocked("The site answered 503.")

    monkeypatch.setattr(dashboard_sources, "fetch", broken)
    result = client.post("/api/admin/sources/nrb/refresh", headers=staff, json={}).json()
    assert not result["ok"] and result["status"] == "connection_failed"
    source = next(s for s in client.get("/api/dashboard/sources").json()["items"] if s["id"] == "nrb")
    assert source["last_success_at"] and source["failed"] == 1
    assert client.get("/api/dashboard/articles").json()["total"] == 1
    assert data(client)["failing_sources"] == 1


def test_unfetched_sources_are_never_shown_as_connected(client):  # noqa: F811
    sources = {s["id"]: s for s in client.get("/api/dashboard/sources").json()["items"]}
    assert sources["police_cyber"]["status"] == "no_public_api" and sources["safebrowsing"]["status"] == "api_key_required"
    assert sources["kathmandupost"]["status"] == "waiting"


@pytest.mark.parametrize("address", ["http://example.org/feed", "https://127.0.0.1/feed", "https://169.254.169.254/x",
                                     "https://[::1]/feed", "https://10.0.0.5/feed", "file:///etc/passwd"])
def test_private_addresses_are_refused(address):
    with pytest.raises(dashboard_sources.Blocked):
        dashboard_sources.check_url(address)


def test_hostile_xml_is_rejected():
    bomb = b'<?xml version="1.0"?><!DOCTYPE r [<!ENTITY a "aaaa">]><rss><item><title>&a;</title></item></rss>'
    with pytest.raises(Exception):
        dashboard_sources.parse_feed(bomb)


def test_undeclared_prefix_does_not_lose_a_feed():
    body = b'<rss version="2.0"><channel><item><title>Cyber scam</title><link>https://a.example/1</link><media:thumbnail url="x"/></item></channel></rss>'
    assert dashboard_sources.parse_feed(body)[0]["title"] == "Cyber scam"


def test_imports(client, staff):  # noqa: F811
    rows = "category,description,province,amount_npr\nphishing,A fictional imported incident for testing,bagmati,100\nbad,short,,\n"
    body = {"kind": "incidents", "format": "csv", "content": rows, "confirm": True}
    first = client.post("/api/admin/import", headers=staff, json=body).json()
    assert first["imported"] == 1 and len(first["errors"]) == 1
    assert client.post("/api/admin/import", headers=staff, json=body).json()["skipped"] == 1
    advisory = {"kind": "advisories", "format": "json", "source_id": "police_cyber", "confirm": True,
                "content": json.dumps([{"url": "https://cyberbureau.nepalpolice.gov.np/x", "title": "Fictional advisory title"}])}
    assert client.post("/api/admin/import", headers=staff, json=advisory).json()["imported"] == 1
    assert client.post("/api/admin/import", headers=staff, json=advisory).json()["skipped"] == 1
    assert client.post("/api/admin/import", headers=staff, json={**body, "format": "json", "content": "{"}).status_code == 422


def test_notifications_only_go_to_real_push_services(client):  # noqa: F811
    keys = {"p256dh": "x", "auth": "y"}
    body = {"topics": ["verified"], "consent": True, "push": {"endpoint": "https://internal.example/push", "keys": keys}}
    assert client.post("/api/dashboard/subscribe", json=body).status_code == 422
    endpoint = "https://fcm.googleapis.com/fcm/send/abc"
    ok = client.post("/api/dashboard/subscribe", json={**body, "push": {"endpoint": endpoint, "keys": keys}})
    assert ok.status_code == 201
    assert client.post("/api/dashboard/subscribe", json={**body, "consent": False}).status_code == 422
    assert client.post("/api/dashboard/unsubscribe", json={"endpoint": endpoint}).status_code == 200
    with SessionLocal() as db:
        assert db.scalar(select(models.Subscription)) is None
    assert not dashboard_notify.allowed_endpoint("https://fcm.googleapis.com.evil.example/x")


def test_export_leaves_out_small_groups(client, staff):  # noqa: F811
    text = client.get("/api/admin/export", headers=staff).text
    assert "wallet_reward,bagmati,6" in text and "koshi" not in text


def test_live_stream_and_history(client, staff):  # noqa: F811
    stream = client.get("/api/dashboard/stream", params={"once": True})
    assert stream.headers["content-type"].startswith("text/event-stream") and "event: revision" in stream.text
    logs = client.get("/api/admin/logs", headers=staff).json()["items"]
    assert {"moderate_report", "publish_warning", "view_evidence"} <= {x["action"] for x in logs}


def test_old_reports_fall_outside_short_ranges(client, staff):  # noqa: F811
    with SessionLocal() as db:
        for row in db.scalars(select(ScamReport)):
            row.created_at = utcnow() - timedelta(days=40)
        db.commit()
    assert data(client, range="30d")["cards"]["total"] == 0
    wider = data(client, range="90d")
    assert wider["cards"]["total"] > 0 and data(client, range="all")["cards"]["total"] == wider["cards"]["total"]
    assert data(client, range="30d")["cards"]["change"] == -100.0
    assert client.get("/api/dashboard/data", params={"range": "custom", "start": "2026-12-20", "end": "2026-12-01"}).status_code == 422


def test_provinces_named_in_a_story():
    from app.services.places import provinces_in

    assert provinces_in("Two held in Pokhara for online fraud") == ["gandaki"]
    assert provinces_in("झापामा अनलाइन ठगी") == ["koshi"]
    # the newsroom's dateline is not where it happened
    assert provinces_in("अनलाइन ठगी गर्ने पक्राउ", "काठमाडौं । बुटवलबाट एक जना पक्राउ परेका छन्।") == ["lumbini"]
    assert provinces_in("Police warn of OTP scam", "KATHMANDU, Dec 25: Callers ask for codes.") == []
    assert provinces_in("Centre to open", "Kathmandu, November 4 Nepal will open a centre.") == []
    assert provinces_in("Bank issues notice", "28th July 2026, Kathmandu The bank has warned people.") == []
    # a place name inside a longer word does not count
    assert provinces_in("Gorkhapatra warns of fraud") == []
    assert provinces_in("बाराम्बार आउने सन्देश ठगी") == []


def test_admin_queue_counts_search_and_public_result(client, staff):  # noqa: F811
    limiter.hits.clear()
    assert send_report(client, description="Fictional queue report about a zebra parcel fee", category="phishing").status_code == 201
    before = client.get("/api/admin/overview", headers=staff).json()
    found = client.get("/api/admin/reports", params={"q": "ZEBRA parcel"}, headers=staff).json()
    assert found["total"] == 1 and before["pending"] >= 1 and before["reports"]["pending"] == before["pending"]
    row = found["items"][0]
    assert client.get("/api/admin/reports", params={"q": f"#{row['id']}"}, headers=staff).json()["items"][0]["id"] == row["id"]
    assert client.get("/api/admin/reports", params={"q": "%"}, headers=staff).json()["total"] == 0  # not a wildcard

    def public():
        limiter.hits.clear()
        return client.get("/api/reports", params={"q": "zebra"}).json()["items"]

    def change(**body):
        assert client.patch(f"/api/admin/reports/{row['id']}", headers=staff, json=body).status_code == 200

    counted = lambda: client.get("/api/reports/stats").json()["total"]
    assert public() == [] and (unseen := counted()) is not None
    change(moderation="approved", status="verified")
    assert counted() == unseen + 1  # a waiting report is not in the public charts
    assert [x["verification_status"] for x in public()] == ["verified"]
    after = client.get("/api/admin/overview", headers=staff).json()
    assert after["pending"] == before["pending"] - 1 and after["verified"] == before["verified"] + 1 and after["total"] == before["total"]
    change(status="archived")
    assert public() == []
    change(moderation="approved", status="unverified")
    assert [x["verification_status"] for x in public()] == ["unverified"]
    change(moderation="rejected")
    assert public() == []
    change(moderation="pending", status="unverified")
    assert public() == [] and client.get("/api/admin/overview", headers=staff).json()["pending"] == before["pending"]


def test_passwords_can_be_changed(client, staff):  # noqa: F811
    def sign_in(password):
        limiter.hits.clear()
        answer = client.post("/api/admin/login", json={"username": "changer", "password": password})
        return {"Authorization": f"Bearer {answer.json()['token']}"} if answer.status_code == 200 else None

    second, third = PASSWORD + "-two", PASSWORD + "-three"
    client.post("/api/admin/users", headers=staff, json={"username": "changer", "password": PASSWORD, "role": "moderator"})
    here, elsewhere = sign_in(PASSWORD), sign_in(PASSWORD)
    change = lambda headers, current, new: client.post("/api/admin/password", headers=headers, json={"current": current, "new": new}).status_code
    assert change({}, PASSWORD, second) == 401
    assert change(here, "wrong-password", second) == 403
    assert change(here, PASSWORD, "short") == 422
    assert change(here, PASSWORD, second) == 200
    assert client.get("/api/admin/overview", headers=here).status_code == 200
    assert "plans" not in client.get("/api/admin/overview", headers=here).json()
    assert client.get("/api/admin/overview", headers=elsewhere).status_code == 401
    assert sign_in(PASSWORD) is None and (here := sign_in(second))
    uid = next(u["id"] for u in client.get("/api/admin/users", headers=staff).json()["items"] if u["username"] == "changer")
    assert client.patch(f"/api/admin/users/{uid}", headers=here, json={"password": third}).status_code == 403
    assert client.patch(f"/api/admin/users/{uid}", headers=staff, json={"password": third}).status_code == 200
    assert client.get("/api/admin/overview", headers=here).status_code == 401
    assert sign_in(second) is None and sign_in(third)
    log = str(client.get("/api/admin/logs", headers=staff).json()["items"])
    assert "change_password" in log and second not in log and third not in log


# ---------------------------------------------------------------- demonstration case desk
def test_a_report_reaches_the_admin_and_the_demo_desk_at_once(client, staff):  # noqa: F811
    limiter.hits.clear()
    assert client.get("/api/desk/cases").status_code == 401
    assert send_report(client, description="Fictional desk report about a walrus lottery", category="phishing").status_code == 201
    find = lambda url: client.get(url, params={"q": "walrus"}, headers=staff).json()["items"]
    case = find("/api/desk/cases")[0]
    assert (case["state"], case["checked"]) == ("new", "waiting") and find("/api/admin/reports")[0]["id"] == case["id"]

    body = {"username": "deskofficer", "password": PASSWORD, "role": "officer"}
    assert client.post("/api/admin/users", json=body, headers=staff).status_code == 201
    token = client.post("/api/admin/login", json={"username": "deskofficer", "password": PASSWORD}).json()["token"]
    officer = {"Authorization": f"Bearer {token}"}
    # An officer works on cases and can open nothing else.
    for path in ("overview", "reports", "patterns", "warnings", "corrections", "logs", "users", "export", f"reports/{case['id']}/evidence"):
        assert client.get(f"/api/admin/{path}", headers=officer).status_code == 403, path
    assert client.patch(f"/api/admin/reports/{case['id']}", json={"moderation": "approved"}, headers=officer).status_code == 403
    url = f"/api/desk/cases/{case['id']}"
    changed = client.patch(url, json={"state": "investigating", "note": "Called 9812345678 about it"}, headers=officer).json()["case"]
    assert changed["state"] == "investigating" and changed["updated_by"] == "deskofficer" and "9812345678" not in changed["note"]
    assert client.patch(url, json={"state": "arrested"}, headers=officer).status_code == 422
    assert find("/api/admin/reports")[0]["desk"] == "investigating"
    listed = client.get("/api/desk/cases", params={"state": "investigating"}, headers=officer).json()
    assert [c["id"] for c in listed["items"]] == [case["id"]] and listed["counts"]["investigating"] == 1

    # Nothing about the desk is public, and a rejected report leaves it.
    assert "investigating" not in client.get("/api/reports").text
    client.patch(f"/api/admin/reports/{case['id']}", json={"moderation": "rejected"}, headers=staff)
    assert not find("/api/desk/cases") and client.patch(url, json={"state": "closed"}, headers=officer).status_code == 404
    assert client.delete(f"/api/admin/reports/{case['id']}", headers=staff).status_code == 200
    with SessionLocal() as db:
        assert db.get(models.DeskCase, case["id"]) is None
    assert client.post("/api/admin/logout", headers=officer).status_code == 200
    assert client.get("/api/desk/cases", headers=officer).status_code == 401
