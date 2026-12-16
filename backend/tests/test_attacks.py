"""Phase 4 tests: tampering, replay protection and security event log."""

from __future__ import annotations

from contextlib import closing

import pytest

from app.db import connect

pytestmark = pytest.mark.usefixtures("empty_transactions")

VALID_PAYLOAD = {
    "sender": "Nguyễn An",
    "receiver": "Trần Bình",
    "amount": 250_000,
    "description": "Học phí lớp an toàn thông tin",
}


def create(client, **overrides):
    response = client.post("/api/transactions", json={**VALID_PAYLOAD, **overrides})
    assert response.status_code == 201
    return response.json()


def fetch_raw(transaction_id):
    with closing(connect()) as conn:
        row = conn.execute(
            "SELECT * FROM transactions WHERE id = ?", (transaction_id,)
        ).fetchone()
    return dict(row) if row is not None else None


def tamper(client, transaction_id, **fields):
    return client.post(
        "/api/attacks/tamper",
        json={"transaction_id": transaction_id, **fields},
    )


def replay(client, transaction_id):
    return client.post("/api/attacks/replay", json={"transaction_id": transaction_id})


# ---------------------------------------------------------------------------
# Tampering
# ---------------------------------------------------------------------------


def test_tampering_amount_fails_verification_and_returns_report(client):
    created = create(client)
    original = fetch_raw(created["id"])

    response = tamper(client, created["id"], amount=999_999)

    assert response.status_code == 200
    body = response.json()
    assert body["transaction_id"] == created["id"]
    assert body["attack"] == "tampering"
    assert body["outcome"] == "fail"
    assert body["verified"] is False
    assert body["hash_matches"] is False
    assert body["signature_valid"] is False
    assert body["original_hash"] == original["payload_hash"]
    assert body["recomputed_hash"] != body["original_hash"]
    assert body["original_signature"] == original["signature"]
    assert body["expected_signature"] != body["original_signature"]
    assert body["original_data"]["amount"] == 250_000
    assert body["modified_data"]["amount"] == 999_999
    changes = {item["field"]: item for item in body["fields"]}
    assert changes["amount"] == {"field": "amount", "original": "250000", "modified": "999999"}
    assert body["security_status"] == "tampered"
    assert body["transaction_status"] == "rejected"
    assert "bị sửa" in body["explanation"]


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("sender", "Kẻ Tấn Công"),
        ("receiver", "Tài Khoản Lạ"),
        ("description", "Nội dung bị sửa"),
    ],
)
def test_tampering_other_business_fields_is_detected(client, field, value):
    created = create(client)

    response = tamper(client, created["id"], **{field: value})

    assert response.status_code == 200
    body = response.json()
    assert body["verified"] is False
    assert body["hash_matches"] is False
    assert body["signature_valid"] is False
    assert body["modified_data"][field] == value
    assert body["original_data"][field] != value
    assert field in body["explanation"]


def test_tampering_does_not_modify_stored_signed_fields(client):
    created = create(client)
    before = fetch_raw(created["id"])

    tamper(client, created["id"], amount=1, receiver="Tài Khoản Lạ")

    after = fetch_raw(created["id"])
    for field in ("id", "sender", "receiver", "amount", "description", "nonce",
                  "payload_hash", "signature", "created_at"):
        assert after[field] == before[field]
    assert after["security_status"] == "tampered"
    assert after["transaction_status"] == "rejected"

    # The original signed record still verifies cryptographically.
    verify = client.get(f"/api/transactions/{created['id']}/verify").json()
    assert verify["verified"] is True

    detail = client.get(f"/api/transactions/{created['id']}").json()
    assert detail["security_status"] == "tampered"
    assert detail["transaction_status"] == "rejected"


def test_tampering_with_original_values_passes(client):
    created = create(client)
    before = fetch_raw(created["id"])

    response = tamper(
        client,
        created["id"],
        amount=VALID_PAYLOAD["amount"],
        receiver=VALID_PAYLOAD["receiver"],
    )

    assert response.status_code == 200
    body = response.json()
    assert body["verified"] is True
    assert body["hash_matches"] is True
    assert body["signature_valid"] is True
    assert body["outcome"] == "pass"
    assert body["original_hash"] == body["recomputed_hash"]
    assert body["expected_signature"] == body["original_signature"]
    assert body["security_status"] == "verified"
    assert body["transaction_status"] == "accepted"
    assert fetch_raw(created["id"]) == before


def test_tampering_requires_at_least_one_field(client):
    created = create(client)

    response = client.post("/api/attacks/tamper", json={"transaction_id": created["id"]})

    assert response.status_code == 422


def test_tampering_unknown_transaction_returns_404(client):
    response = tamper(client, "TX-2026-DOESNOTEXIST", amount=1)

    assert response.status_code == 404
    assert response.json()["detail"] == "Không tìm thấy giao dịch"


@pytest.mark.parametrize(
    "overrides",
    [
        {"amount": 0},
        {"amount": -5},
        {"amount": 100_000_001},
        {"amount": 10.5},
        {"sender": ""},
        {"sender": "A" * 81},
        {"receiver": ""},
        {"description": ""},
        {"description": "X" * 121},
    ],
)
def test_tampering_rejects_invalid_field_values(client, overrides):
    created = create(client)

    response = tamper(client, created["id"], **overrides)

    assert response.status_code == 422
    assert fetch_raw(created["id"])["security_status"] == "verified"


def test_tampering_rejects_identical_parties_after_merge(client):
    created = create(client)

    response = tamper(client, created["id"], receiver=VALID_PAYLOAD["sender"])

    assert response.status_code == 422
    assert "khác người gửi" in response.json()["detail"]


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("hash", "0" * 64),
        ("payload_hash", "0" * 64),
        ("signature", "0" * 64),
        ("nonce", "attacker-nonce"),
        ("security_status", "verified"),
        ("transaction_status", "accepted"),
        ("verified", True),
        ("signature_valid", True),
    ],
)
def test_tampering_rejects_client_supplied_security_fields(client, field, value):
    created = create(client)

    response = tamper(client, created["id"], amount=1, **{field: value})

    assert response.status_code == 422
    assert fetch_raw(created["id"])["security_status"] == "verified"


def test_tampering_records_a_security_event(client):
    created = create(client)
    response = tamper(client, created["id"], amount=999_999).json()

    events = client.get("/api/attacks/events").json()
    assert events["total"] == 1
    event = events["items"][0]
    assert event["id"] == response["attack_id"]
    assert event["kind"] == "tampering"
    assert event["transaction_id"] == created["id"]
    assert event["outcome"] == "fail"
    assert "sửa đổi" in event["title"]
    assert "amount" in event["detail"]


def test_tampering_never_leaks_the_hmac_secret(client):
    from app.config import settings

    created = create(client)
    response = tamper(client, created["id"], amount=1)

    assert settings.hmac_secret.decode("utf-8") not in response.text

    events = client.get("/api/attacks/events")
    assert settings.hmac_secret.decode("utf-8") not in events.text


# ---------------------------------------------------------------------------
# Replay
# ---------------------------------------------------------------------------


def test_replay_is_rejected_with_409_even_though_signature_is_valid(client):
    created = create(client)
    before = fetch_raw(created["id"])

    response = replay(client, created["id"])

    assert response.status_code == 409
    body = response.json()
    assert body["transaction_id"] == created["id"]
    assert body["attack"] == "replay"
    assert body["detail"] == "Giao dịch đã được xử lý trước đó (replay bị từ chối)"
    assert body["replayed"] is True
    assert body["outcome"] == "fail"
    assert body["signature_valid"] is True
    assert body["hash_matches"] is True
    assert body["original_signature"] == before["signature"]
    assert body["expected_signature"] == before["signature"]
    assert body["security_status"] == "replayed"
    assert body["transaction_status"] == "rejected"
    assert "replay" in body["explanation"].lower()

    after = fetch_raw(created["id"])
    for field in ("id", "sender", "receiver", "amount", "description", "nonce",
                  "payload_hash", "signature", "created_at"):
        assert after[field] == before[field]
    assert after["security_status"] == "replayed"
    assert after["transaction_status"] == "rejected"


def test_replay_does_not_create_a_duplicate_transaction(client):
    created = create(client)

    first = replay(client, created["id"])
    second = replay(client, created["id"])

    assert first.status_code == 409
    assert second.status_code == 409
    listing = client.get("/api/transactions").json()
    assert listing["total"] == 1
    assert [item["id"] for item in listing["items"]] == [created["id"]]


def test_replay_unknown_transaction_returns_404(client):
    response = replay(client, "TX-2026-DOESNOTEXIST")

    assert response.status_code == 404
    assert response.json()["detail"] == "Không tìm thấy giao dịch"


@pytest.mark.parametrize(
    "extra",
    [
        {"nonce": "attacker"},
        {"signature": "0" * 64},
        {"amount": 1},
    ],
)
def test_replay_rejects_extra_fields(client, extra):
    created = create(client)

    response = client.post(
        "/api/attacks/replay",
        json={"transaction_id": created["id"], **extra},
    )

    assert response.status_code == 422


def test_replay_records_a_security_event(client):
    created = create(client)
    response = replay(client, created["id"]).json()

    events = client.get("/api/attacks/events").json()
    assert events["total"] == 1
    event = events["items"][0]
    assert event["id"] == response["attack_id"]
    assert event["kind"] == "replay"
    assert event["transaction_id"] == created["id"]
    assert event["outcome"] == "fail"
    assert "replay" in event["title"].lower()
    assert "nonce" in event["detail"]


# ---------------------------------------------------------------------------
# Nonce registry + event listing
# ---------------------------------------------------------------------------


def test_creating_transaction_registers_nonce_for_replay_detection(client):
    created = create(client)
    raw = fetch_raw(created["id"])

    with closing(connect()) as conn:
        rows = conn.execute(
            "SELECT nonce, transaction_id FROM processed_nonces"
        ).fetchall()

    assert len(rows) == 1
    assert rows[0]["nonce"] == raw["nonce"]
    assert rows[0]["transaction_id"] == created["id"]


def test_events_list_is_empty_initially_and_supports_pagination(client):
    empty = client.get("/api/attacks/events").json()
    assert empty == {"items": [], "total": 0, "limit": 50, "offset": 0}

    first = create(client, description="Giao dịch 1")
    second = create(client, description="Giao dịch 2")
    tamper(client, first["id"], amount=1)
    replay(client, second["id"])

    page = client.get("/api/attacks/events", params={"limit": 1, "offset": 0}).json()
    assert page["total"] == 2
    assert len(page["items"]) == 1
    # Both events happened in the same second; newest insert comes first.
    assert page["items"][0]["kind"] == "replay"

    last = client.get("/api/attacks/events", params={"limit": 1, "offset": 1}).json()
    assert len(last["items"]) == 1
    assert last["items"][0]["kind"] == "tampering"

    ids = {page["items"][0]["id"], last["items"][0]["id"]}
    assert len(ids) == 2


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 201}, {"offset": -1}])
def test_events_list_rejects_out_of_range_pagination(client, params):
    response = client.get("/api/attacks/events", params=params)

    assert response.status_code == 422


def test_events_persist_report_json_for_audit(client):
    created = create(client)
    response = tamper(client, created["id"], amount=999_999).json()

    with closing(connect()) as conn:
        row = conn.execute(
            "SELECT report_json FROM security_events WHERE id = ?",
            (response["attack_id"],),
        ).fetchone()

    assert row is not None
    assert '"recomputed_hash"' in row["report_json"]
    assert '"modified_data"' in row["report_json"]


def test_event_detail_returns_stored_report_for_tampering(client):
    created = create(client)
    tampered = tamper(client, created["id"], amount=999_999).json()

    response = client.get(f"/api/attacks/events/{tampered['attack_id']}")

    assert response.status_code == 200
    detail = response.json()
    assert detail["id"] == tampered["attack_id"]
    assert detail["kind"] == "tampering"
    assert detail["outcome"] == "fail"
    assert detail["report"]["attack"] == "tampering"
    assert detail["report"]["transaction_id"] == created["id"]
    assert detail["report"]["original_data"]["amount"] == 250_000
    assert detail["report"]["modified_data"]["amount"] == 999_999
    assert detail["report"]["recomputed_hash"] == tampered["recomputed_hash"]
    assert detail["report"]["security_status"] == "tampered"
    assert detail["report"]["transaction_status"] == "rejected"


def test_event_detail_returns_stored_report_for_replay(client):
    created = create(client)
    replayed = replay(client, created["id"]).json()

    response = client.get(f"/api/attacks/events/{replayed['attack_id']}")

    assert response.status_code == 200
    detail = response.json()
    assert detail["kind"] == "replay"
    assert detail["report"]["attack"] == "replay"
    assert detail["report"]["replayed"] is True
    assert detail["report"]["signature_valid"] is True
    assert detail["report"]["explanation"] == replayed["explanation"]


def test_event_detail_returns_404_for_unknown_event(client):
    response = client.get("/api/attacks/events/EV-2026-MISSING")

    assert response.status_code == 404
    assert response.json()["detail"] == "Không tìm thấy sự kiện bảo mật"


def test_event_detail_never_exposes_hmac_secret(client):
    from app.config import settings

    created = create(client)
    tampered = tamper(client, created["id"], amount=1).json()

    response = client.get(f"/api/attacks/events/{tampered['attack_id']}")

    assert response.status_code == 200
    assert settings.hmac_secret.decode("utf-8") not in response.text
