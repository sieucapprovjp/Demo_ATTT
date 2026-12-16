"""Phase 2 tests: transaction creation, validation and persistence.

These cover the security-relevant rules of the payment engine:

* clients may only send business fields (no hash/signature/status/nonce/id);
* amounts and party names are validated on the backend, not just in the UI;
* a created transaction is really stored in SQLite and can be read back;
* new records are signed and verified in Phase 3 (``verified/accepted``);
* nonces are backend-generated, unique and never returned by the API;
* hash and signature are stored but not leaked through list/detail responses.
"""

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
    return client.post("/api/transactions", json={**VALID_PAYLOAD, **overrides})


def test_create_returns_a_verified_transaction(client):
    response = create(client)

    assert response.status_code == 201
    body = response.json()

    assert body["id"].startswith("TX-")
    assert body["sender"] == VALID_PAYLOAD["sender"]
    assert body["receiver"] == VALID_PAYLOAD["receiver"]
    assert body["amount"] == VALID_PAYLOAD["amount"]
    assert body["description"] == VALID_PAYLOAD["description"]
    # Phase 3 hashes, signs and verifies before accepting the record.
    assert body["security_status"] == "verified"
    assert body["transaction_status"] == "accepted"
    # Server-owned fields never travel to the client.
    assert "nonce" not in body
    assert "signature" not in body
    assert "payload_hash" not in body


def test_created_transaction_is_persisted_and_readable(client):
    created = create(client).json()

    listing = client.get("/api/transactions")
    assert listing.status_code == 200
    payload = listing.json()
    assert payload["total"] == 1
    assert [item["id"] for item in payload["items"]] == [created["id"]]

    detail = client.get(f"/api/transactions/{created['id']}")
    assert detail.status_code == 200
    assert detail.json() == created


def test_unknown_transaction_returns_404(client):
    response = client.get("/api/transactions/TX-2026-DOESNOTEXIST")

    assert response.status_code == 404
    assert response.json()["detail"] == "Không tìm thấy giao dịch"


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("sender", ""),
        ("sender", "   "),
        ("sender", "A" * 81),
        ("receiver", ""),
        ("receiver", "B" * 81),
        ("description", ""),
        ("description", "X" * 121),
        ("amount", 0),
        ("amount", -1),
        ("amount", 100_000_001),
        ("amount", 10.5),
    ],
)
def test_rejects_invalid_business_fields(client, field, value):
    response = create(client, **{field: value})

    assert response.status_code == 422


def test_rejects_identical_sender_and_receiver(client):
    response = create(client, sender="Nguyễn An", receiver="Nguyễn An")

    assert response.status_code == 422
    assert "khác người gửi" in str(response.json()["detail"])


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("id", "TX-2026-ATTACKER"),
        ("nonce", "attacker-chosen-nonce"),
        ("hash", "0" * 64),
        ("payload_hash", "0" * 64),
        ("signature", "0" * 64),
        ("security_status", "verified"),
        ("transaction_status", "accepted"),
        ("created_at", "2020-01-01T00:00:00+00:00"),
    ],
)
def test_rejects_client_supplied_security_fields(client, field, value):
    """Server-owned fields are rejected outright instead of silently ignored."""
    response = create(client, **{field: value})

    assert response.status_code == 422
    assert client.get("/api/transactions").json()["total"] == 0


def test_nonce_is_generated_server_side_and_unique(client):
    first = create(client).json()
    second = create(client, description="Giao dịch thứ hai").json()

    with closing(connect()) as conn:
        rows = conn.execute(
            "SELECT id, nonce, payload_hash, signature FROM transactions"
        ).fetchall()

    nonces = {row["nonce"] for row in rows}
    assert len(rows) == 2
    assert len(nonces) == 2
    assert all(len(nonce) == 32 for nonce in nonces)
    # Phase 3 populates both crypto columns with 64-char lowercase hex.
    for row in rows:
        assert len(row["payload_hash"]) == 64 and row["payload_hash"] == row["payload_hash"].lower()
        assert len(row["signature"]) == 64 and row["signature"] == row["signature"].lower()
    assert {row["id"] for row in rows} == {first["id"], second["id"]}


def test_list_supports_pagination(client):
    for index in range(3):
        create(client, description=f"Giao dịch {index}")

    page = client.get("/api/transactions", params={"limit": 2, "offset": 0}).json()
    assert page["total"] == 3
    assert page["limit"] == 2
    assert page["offset"] == 0
    assert len(page["items"]) == 2

    last = client.get("/api/transactions", params={"limit": 2, "offset": 2}).json()
    assert len(last["items"]) == 1

    page_ids = {item["id"] for item in page["items"]}
    last_ids = {item["id"] for item in last["items"]}
    assert len(page_ids | last_ids) == 3


@pytest.mark.parametrize(
    "params",
    [{"limit": 0}, {"limit": 201}, {"offset": -1}],
)
def test_list_rejects_out_of_range_pagination(client, params):
    response = client.get("/api/transactions", params=params)

    assert response.status_code == 422
