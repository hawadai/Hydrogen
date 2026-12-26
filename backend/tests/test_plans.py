"""Plans: daily limits, what the free plan hides, and that only a confirmed payment switches a plan on."""
import base64
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import httpx
import pytest
from sqlalchemy import select, update

from test_api import client  # noqa: F401  (sets the test environment first)

from app.config import settings
from app.database import SessionLocal
from app.middleware.security import limiter
from app.models import utcnow
from app.models.plans import DailyUse, PlanKey, PlanPayment
from app.services import breach_sources, plans

VISITOR = {"X-Visitor": "a-test-browser-0001"}
MESSAGE = {"text": "Send me the OTP to claim your prize"}


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    limiter.hits.clear()
    monkeypatch.setitem(plans.LIMITS, "free", 3)
    monkeypatch.setitem(plans.LIMITS, "standard", 5)
    monkeypatch.setattr(settings, "esewa_code", "")
    with SessionLocal() as db:
        db.query(DailyUse).delete()
        db.commit()


@pytest.fixture
def esewa(monkeypatch):
    """Replaces eSewa. Set `answer` to what its status service says, or None when it is down."""
    monkeypatch.setattr(settings, "esewa_code", "SHOP1")
    monkeypatch.setattr(settings, "esewa_secret", "shop-secret")
    monkeypatch.setenv("SITE_URL", "https://site.example")
    state = {"answer": {"status": "COMPLETE"}, "calls": 0}

    def get(url, params, timeout):
        state["calls"] += 1
        if state["answer"] is None:
            raise httpx.ConnectError("down")
        body = {"total_amount": float(params["total_amount"]), "transaction_uuid": params["transaction_uuid"],
                "product_code": params["product_code"], "ref_id": "0007ABC", **state["answer"]}
        return httpx.Response(200, json=body, request=httpx.Request("GET", url))

    monkeypatch.setattr(plans.httpx, "get", get)
    return state


def order(client, plan="standard", headers=VISITOR):  # noqa: F811
    return client.post("/api/plans/order", json={"plan": plan}, headers=headers)


def confirm(client, made, headers, data=""):  # noqa: F811
    return client.post("/api/plans/confirm", json={"order": made["order"], "data": data}, headers=headers)


def buy(client, plan="standard", headers=None):  # noqa: F811
    limiter.hits.clear()
    made = order(client, plan, headers or VISITOR).json()
    headers = headers or {**VISITOR, "X-Plan-Key": made["key"]}
    assert confirm(client, made, headers).status_code == 200
    return headers


def me(client, headers=VISITOR):  # noqa: F811
    return client.get("/api/plans/me", headers=headers).json()


def scan(client, headers=VISITOR, **body):  # noqa: F811
    return client.post("/api/scan/message", json={**MESSAGE, **body}, headers=headers)


def days_left(client, headers):  # noqa: F811
    with SessionLocal() as db:
        return (plans.find(db, headers["X-Plan-Key"]).expires_at - utcnow()) / timedelta(days=1)


def test_free_visitors_get_a_few_checks_a_day(client):  # noqa: F811
    assert [scan(client).status_code for _ in range(4)] == [200, 200, 200, 402]
    assert scan(client).json()["error"]["code"] == "DAILY_LIMIT"
    assert me(client)["used"] == 3 and me(client)["left"] == 0
    assert scan(client, {"X-Visitor": "another-browser-0002"}).status_code == 200  # same address, other person


def test_new_browser_names_do_not_give_endless_checks(client, monkeypatch):  # noqa: F811
    monkeypatch.setattr(plans, "SHARED", 2)
    codes = [scan(client, {"X-Visitor": f"made-up-browser-{n:04}"}).status_code for n in range(8)]
    assert codes == [200] * 6 + [402] * 2


def test_checks_sent_together_cannot_pass_the_limit(client):  # noqa: F811
    with ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda _: scan(client).status_code, range(12)))
    assert codes.count(200) == 3 and codes.count(402) == 9


def test_failed_checks_are_not_counted(client):  # noqa: F811
    assert client.post("/api/scan/url", json={"url": "http://0123456789/"}, headers=VISITOR).status_code == 422
    assert client.post("/api/scan/url", json={"nothing": 1}, headers=VISITOR).status_code == 422
    assert me(client)["used"] == 0 and me(client)["left"] == 3


def test_standard_has_a_higher_limit_and_premium_none(client):  # noqa: F811
    standard, premium = buy(client), buy(client, "premium")
    assert [scan(client, standard).status_code for _ in range(6)] == [200] * 5 + [402]
    assert [scan(client, premium).status_code for _ in range(8)] == [200] * 8
    seen = me(client, premium)
    assert seen["plan"] == "premium" and seen["limit"] is None and seen["left"] is None


def test_free_breach_check_says_that_but_not_where(client, monkeypatch):  # noqa: F811
    found = {"rows": [{"name": "secret-shop", "domain": "secret-shop.com", "date": "2021", "data": ["Passwords"], "details": "secret-shop lost data"}],
             "flagged": True}
    monkeypatch.setattr(breach_sources, "check", lambda *_: found)

    def check(headers):
        ticket = client.post("/api/breach/start", json={"email": "a@example.com"}, headers=headers).json()
        return ticket, client.post("/api/breach/leakcheck", json={"email": "a@example.com", "ticket": ticket["ticket"]}, headers=headers)

    ticket, reply = check(VISITOR)
    assert reply.json() == {"rows": [], "locked": 1, "kinds": ["Passwords"], "flagged": True}
    assert "secret-shop" not in reply.text and ticket["full"] is False
    assert me(client)["used"] == 1  # one check, however many sources are asked
    raised = ticket["ticket"].replace("part", "full")
    for bad in (raised, "", "1.full.x", "a.b.c"):
        assert client.post("/api/breach/leakcheck", json={"email": "a@example.com", "ticket": bad}).status_code == 403
    assert client.post("/api/breach/leakcheck", json={"email": "b@example.com", "ticket": ticket["ticket"]}).status_code == 403
    assert check(buy(client))[1].json() == found


def test_cleanup_is_locked_but_own_data_is_never_kept_back(client):  # noqa: F811
    paid = buy(client)
    workspace = client.post("/api/cleanup/workspace", json={}, headers=paid).json()["key"]
    owner = {**VISITOR, "Authorization": f"Bearer {workspace}"}
    assert client.get("/api/cleanup/workspace", headers={**paid, **owner}).status_code == 200
    locked = client.get("/api/cleanup/workspace", headers=owner)  # the plan has ended
    assert locked.status_code == 402 and locked.json()["error"]["code"] == "PLAN_NEEDED"
    assert client.post("/api/cleanup/workspace", json={}, headers=VISITOR).status_code == 402
    assert client.get("/api/cleanup/export", headers=owner).status_code == 200
    assert client.delete("/api/cleanup/workspace", headers=owner).status_code == 200


def test_plan_ends_by_itself(client):  # noqa: F811
    headers = buy(client)
    with SessionLocal() as db:
        db.execute(update(PlanKey).values(expires_at=utcnow() - timedelta(minutes=1)))
        db.commit()
    seen = me(client, headers)
    assert seen["plan"] == "free" and seen["expired"] and seen["limit"] == 3


def test_paying_again_adds_days_and_upgrading_keeps_the_value(client):  # noqa: F811
    headers = buy(client)
    buy(client, "standard", headers)
    assert 59.9 < days_left(client, headers) <= 60
    late = order(client, "standard", headers).json()
    buy(client, "premium", headers)
    assert me(client, headers)["plan"] == "premium"
    assert days_left(client, headers) == pytest.approx(30 + 60 * 499 / 1099, abs=0.1)
    assert order(client, "standard", headers).status_code == 409
    confirm(client, late, headers)  # an older Standard order must not add 30 Premium days
    assert days_left(client, headers) == pytest.approx(30 + 90 * 499 / 1099, abs=0.1)


def test_order_belongs_to_its_key(client):  # noqa: F811
    made = order(client).json()
    assert confirm(client, made, VISITOR).status_code == 404
    assert confirm(client, made, buy(client)).status_code == 404


def test_esewa_order_is_signed_and_opens_only_after_payment(client, esewa):  # noqa: F811
    made = order(client, "premium").json()
    fields, headers = made["checkout"]["fields"], {**VISITOR, "X-Plan-Key": made["key"]}
    assert made["checkout"]["url"].startswith("https://epay.esewa.com.np/") and fields["total_amount"] == "1099"
    assert fields["success_url"] == "https://site.example/plans/paid" and "shop-secret" not in json.dumps(made)
    message = f"total_amount=1099,transaction_uuid={made['order']},product_code=SHOP1"
    assert fields["signature"] == plans._seal(message, "esewa")
    for answer in ({"status": "PENDING"}, {"total_amount": 1.0}, {"transaction_uuid": "other"}, {"product_code": "OTHER"}):
        esewa["answer"] = {"status": "COMPLETE", **answer}
        assert confirm(client, made, headers).status_code == 409
    assert me(client, headers)["plan"] == "free" and me(client, headers)["waiting"] == [made["order"]]
    esewa["answer"] = {"status": "COMPLETE"}
    assert confirm(client, made, headers).json()["plan"] == "premium"
    confirm(client, made, headers)  # a reload adds nothing
    assert days_left(client, headers) <= 30
    with SessionLocal() as db:
        assert db.scalar(select(PlanPayment.reference).where(PlanPayment.id == made["order"])) == "0007ABC"


def test_signed_note_is_used_only_when_esewa_is_down(client, esewa):  # noqa: F811
    esewa["answer"] = None
    made = order(client).json()
    headers = {**VISITOR, "X-Plan-Key": made["key"]}

    def note(secret_ok=True, **change):
        body = {"transaction_code": "0007XYZ", "status": "COMPLETE", "total_amount": "499.0", "transaction_uuid": made["order"],
                "product_code": "SHOP1", "signed_field_names": "transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names", **change}
        text = ",".join(f"{name}={body[name]}" for name in body["signed_field_names"].split(","))
        body["signature"] = plans._seal(text, "esewa") if secret_ok else "wrong"
        return base64.b64encode(json.dumps(body).encode()).decode()

    for bad in ("", "nonsense", note(secret_ok=False), note(signed_field_names="transaction_code")):
        assert confirm(client, made, headers, bad).status_code == 503
    assert confirm(client, made, headers, note(status="PENDING")).status_code == 409
    assert confirm(client, made, headers, note(transaction_uuid="other")).status_code == 409
    assert confirm(client, made, headers, note()).json()["plan"] == "standard"


def test_demo_orders_do_not_count_once_real_payments_are_on(client, monkeypatch):  # noqa: F811
    made = order(client).json()
    assert made["mode"] == "demo" and made["checkout"] is None
    monkeypatch.setattr(settings, "esewa_code", "SHOP1")
    assert confirm(client, made, {**VISITOR, "X-Plan-Key": made["key"]}).status_code == 409


# ---------------------------------------------------------------- family
def add(client, headers, name="Mum"):  # noqa: F811
    limiter.hits.clear()
    return client.post("/api/plans/family", json={"name": name}, headers=headers)


def test_premium_owner_shares_with_five_people(client):  # noqa: F811
    owner = buy(client, "premium")
    made = [add(client, owner, f"Person {n}") for n in range(6)]
    assert [r.status_code for r in made] == [201] * 5 + [409]
    listed = client.get("/api/plans/family", headers=owner)
    assert [m["name"] for m in listed.json()["members"]] == [f"Person {n}" for n in range(5)]
    assert not any(r.json()["key"] in listed.text for r in made[:5])  # a key is shown once only

    member = {"X-Visitor": "family-browser-0003", "X-Plan-Key": made[0].json()["key"]}
    mine = me(client, member)
    assert (mine["plan"], mine["family"], mine["left"], mine["waiting"]) == ("premium", "member", None, [])
    assert me(client, owner)["family"] == "owner"
    assert [scan(client, member).status_code for _ in range(5)] == [200] * 5
    assert client.post("/api/breach/start", json={"email": "a@example.com"}, headers=member).json()["full"] is True
    # A member can use the plan, but not manage it or buy on the owner's behalf.
    assert client.get("/api/plans/family", headers=member).status_code == 402
    assert add(client, member).status_code == 402
    assert order(client, "premium", member).status_code == 409

    first = listed.json()["members"][0]["id"]
    stranger = buy(client, "premium")
    assert client.delete(f"/api/plans/family/{first}", headers=stranger).status_code == 404
    assert client.delete(f"/api/plans/family/{first}", headers=owner).status_code == 204
    assert me(client, member)["plan"] == "free" and me(client, member)["known"] is False
    assert add(client, owner, "Next").status_code == 201


def test_family_ends_with_the_owners_plan(client):  # noqa: F811
    assert add(client, VISITOR).status_code == add(client, buy(client, "standard")).status_code == 402
    owner = buy(client, "premium")
    member = {"X-Visitor": "family-browser-0004", "X-Plan-Key": add(client, owner).json()["key"]}
    assert add(client, owner, "   ").status_code == 422 and add(client, owner, "x" * 31).status_code == 422
    with SessionLocal() as db:
        plans.find(db, owner["X-Plan-Key"]).expires_at = utcnow() - timedelta(minutes=1)
        db.commit()
    ended = me(client, member)
    assert (ended["plan"], ended["known"], ended["expired"]) == ("free", True, True)
    assert client.get("/api/plans/family", headers=owner).status_code == 402
    assert order(client, "standard", member).json()["key"]  # free again, so they can buy their own


def test_only_free_breach_checks_wait(client):  # noqa: F811
    start = lambda headers: client.post("/api/breach/start", json={"email": "a@example.com"}, headers=headers).json()["wait"]
    assert start(VISITOR) == plans.FREE_WAIT
    assert start(buy(client, "standard")) == start(buy(client, "premium")) == 0


def test_site_names_the_visitor_on_every_counted_check():
    """Without the visitor and plan key, a whole network shares one free allowance and paid plans are ignored."""
    import re
    from pathlib import Path

    from app.routes import photo, scan
    from app.services.plans import one_check

    source = (Path(__file__).parents[2] / "frontend/src/services/api.ts").read_text(encoding="utf-8")
    counted = re.compile(re.search(r"const COUNTED = /(.+)/;", source)[1].replace("\\/", "/"))
    paths = [route.path for module in (photo, scan) for route in module.router.routes
             if any(d.call is one_check for d in route.dependant.dependencies)]
    missing = [p for p in paths if not counted.match(p.removeprefix("/api"))]
    assert len(paths) > 8 and not missing, missing
