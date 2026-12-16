from __future__ import annotations

import pytest
from conftest import KEY, STAFF, START, login


def waiter_login(client, name="Mei", pin="1234"):
    created = client.post("/api/staff/waiters", headers=STAFF, json={"name": name, "pin": pin})
    assert created.status_code == 200, created.text
    result = client.post("/api/waiter/login", json={"name": name, "pin": pin})
    assert result.status_code == 200, result.text
    return {"X-Waiter-Token": result.json()["token"]}


def test_table_links_create_customer_qr_and_enforce_waiter_table_lock(client):
    links = client.get("/api/staff/table-links", headers=STAFF)
    assert links.status_code == 200
    t1 = next(item for item in links.json()["tables"] if item["table_id"] == "T1")
    assert t1["customer_url"].endswith("/checkin?table=T1")
    assert "#/waiter?table=T1&link=" in t1["waiter_url"]
    assert client.get(t1["customer_qr_url"].replace("http://testserver", "")).headers["content-type"] == "image/png"

    waiter = waiter_login(client)
    link_token = t1["waiter_url"].split("link=", 1)[1]
    headers = {**waiter, "X-Table-Link-Token": link_token}
    info = client.get(f"/api/waiter/link/{link_token}", headers=waiter)
    assert info.status_code == 200 and info.json()["table_id"] == "T1"
    me = client.get("/api/waiter/me", headers=headers)
    assert me.status_code == 200 and [t["id"] for t in me.json()["tables"]] == ["T1"]
    assert me.json()["table_lock"] == "T1"
    assert client.post("/api/waiter/logs", headers=headers,
                       json={"table_id": "T2", "duties": [1]}).status_code == 403
    assert client.post("/api/waiter/logs", headers=headers,
                       json={"table_id": "T1", "duties": [1]}).status_code == 200


def test_admin_nfc_uid_binding_and_waiter_link_rotation(client):
    bind = client.post("/api/staff/table-links/T1/nfc", headers=STAFF, json={"nfc_uid": "04:AA:BB"})
    assert bind.status_code == 200 and bind.json()["nfc_uid"] == "04:AA:BB"
    duplicate = client.post("/api/staff/table-links/T2/nfc", headers=STAFF, json={"nfc_uid": "04-Aa-bB"})
    assert duplicate.status_code == 409

    waiter = waiter_login(client)
    links = client.get("/api/staff/table-links", headers=STAFF).json()["tables"]
    t1 = next(item for item in links if item["table_id"] == "T1")
    token = t1["waiter_url"].split("link=", 1)[1]
    locked = {**waiter, "X-Table-Link-Token": token}
    mismatch = client.post("/api/waiter/logs", headers=locked, json={
        "table_id": "T1", "duties": [2], "nfc_uid": "wrong", "nfc_source": "web_nfc"})
    assert mismatch.status_code == 403
    good = client.post("/api/waiter/logs", headers=locked, json={
        "table_id": "T1", "duties": [2], "nfc_uid": "04 AA BB", "nfc_source": "web_nfc"})
    assert good.status_code == 200
    rotated = client.post("/api/staff/table-links/T1/regenerate", headers=STAFF)
    assert rotated.status_code == 200 and rotated.json()["nfc_uid"] == "04:AA:BB"
    assert client.get(f"/api/waiter/link/{token}", headers=waiter).status_code == 404


def test_customer_order_profile_and_order_aware_checkout(client):
    auth = login(client, "order@example.com")
    session = client.post("/api/checkin", headers=auth, json={"table_id": "T1", "party_size": 1})
    assert session.status_code == 200
    session_id = session.json()["session"]["id"]

    menu = client.get("/api/menu").json()["items"]
    assert {item["id"] for item in menu} >= {"coffee", "cake"}
    order = client.post(f"/api/sessions/{session_id}/orders", headers=auth,
                        json={"items": [{"item_id": "coffee", "quantity": 2}, {"item_id": "cake", "quantity": 1}]})
    assert order.status_code == 200 and order.json()["order"]["total_twd"] == 300
    suggestion = client.get(f"/api/sessions/{session_id}/tip", headers=auth)
    assert suggestion.status_code == 200
    assert suggestion.json()["bill_hint_twd"] == 300
    assert suggestion.json()["orders"][0]["items"][0]["quantity"] == 2
    assert client.get("/api/me", headers=auth).json()["orders"][0]["total_twd"] == 300

    updated = client.patch("/api/me", headers=auth, json={"name": "  Alex Chen  "})
    assert updated.status_code == 200 and updated.json()["customer"]["name"] == "Alex Chen"
    assert client.post(f"/api/sessions/{session_id}/orders", headers=auth,
                       json={"items": [{"item_id": "not-on-menu", "quantity": 1}]}).status_code == 400
    waiter = waiter_login(client, "Mei", "1234")
    visit = client.post("/api/device/waiter-visit", headers=KEY, json={
        "table_id": "T1", "started_at": START.isoformat(), "uid": "camera-visit"})
    assert visit.status_code == 200
    duty = client.post("/api/waiter/logs", headers=waiter, json={"table_id": "T1", "duties": [1]})
    assert duty.status_code == 200 and duty.json()["status"] == "confirmed"
    checkout = client.post(f"/api/sessions/{session_id}/checkout", headers=auth,
                           json={"bill_twd": 300, "tip_pct": 10, "stars": 5})
    assert checkout.status_code == 200, checkout.text
    assert checkout.json()["checkout"]["tip_twd"] == 30
    waiter_card = client.get("/api/waiter/me", headers=waiter).json()
    assert waiter_card["tips_all_time_twd"] == 30
    assert waiter_card["tip_details"][0]["table_id"] == "T1"
    assert client.get(f"/api/sessions/{session_id}/orders", headers=auth).status_code == 200
    assert client.post(f"/api/sessions/{session_id}/orders", headers=auth,
                       json={"items": [{"item_id": "tea", "quantity": 1}]}).status_code == 409


def test_admin_can_process_customer_orders(client):
    auth = login(client, "admin-orders@example.com")
    session = client.post("/api/checkin", headers=auth, json={"table_id": "T1"}).json()["session"]
    order = client.post(f"/api/sessions/{session['id']}/orders", headers=auth,
                        json={"items": [{"item_id": "tea", "quantity": 1}]})
    order_id = order.json()["order"]["id"]
    listed = client.get("/api/staff/orders", headers=STAFF)
    assert listed.status_code == 200
    assert any(x["id"] == order_id and x["total_twd"] == 80 for x in listed.json()["orders"])
    changed = client.patch(f"/api/staff/orders/{order_id}/status", headers=STAFF, json={"status": "preparing"})
    assert changed.status_code == 200 and changed.json()["status"] == "preparing"
    assert client.patch(f"/api/staff/orders/{order_id}/status", headers=STAFF,
                        json={"status": "unknown"}).status_code == 400


@pytest.mark.parametrize(("setting", "value", "message"), [
    ("staff_password", "admin", "unique STAFF_PASSWORD"),
    ("device_key", "short-key", "unique DEVICE_API_KEY"),
    ("public_base_url", "http://seats.example.com", "HTTPS"),
    ("dev_show_codes", True, "disable DEV_SHOW_CODES"),
    ("cors_origins", ["*"], "Wildcard CORS"),
])
def test_production_startup_rejects_unsafe_settings(monkeypatch, setting, value, message):
    from fastapi.testclient import TestClient

    from app.config import settings
    from app.main import app

    for key, safe_value in {
        "app_env": "production",
        "staff_password": "a-unique-production-password",
        "device_key": "a-unique-device-key-with-at-least-32-characters",
        "public_base_url": "https://seats.example.com",
        "cors_origins": [],
        "dev_show_codes": False,
        "code_login": False,
    }.items():
        monkeypatch.setattr(settings, key, safe_value)
    monkeypatch.setattr(settings, setting, value)
    with pytest.raises(RuntimeError, match=message):
        with TestClient(app):
            pass
