"""Phase 3 API tests: signing on create and verification of stored records.

The verification endpoint must recompute everything on the backend, detect any
change to signed fields or to the stored hash/signature, handle legacy unsigned
rows without pretending they are valid, and never leak the HMAC secret.
"""

from __future__ import annotations

from contextlib import closing

import pytest

from app.config import settings
from app.crypto import canonical_bytes, canonical_payload, sha256_hex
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


def fetch_raw(transaction_id):
    with closing(connect()) as conn:
        row = conn.execute(
            "SELECT * FROM transactions WHERE id = ?", (transaction_id,)
        ).fetchone()
    return dict(row)


def test_created_transaction_stores_real_hash_and_signature(client):
    created = create(client).json()
    raw = fetch_raw(created["id"])

    expected_hash = sha256_hex(canonical_bytes(canonical_payload(raw)))
    assert raw["payload_hash"] == expected_hash
    assert len(raw["signature"]) == 64
    assert raw["security_status"] == "verified"
    assert raw["transaction_status"] == "accepted"


def test_verify_endpoint_reports_valid_signature(client):
    created = create(client).json()

    response = client.get(f"/api/transactions/{created['id']}/verify")

    assert response.status_code == 200
    body = response.json()
    assert body["transaction_id"] == created["id"]
    assert body["verified"] is True
    assert body["hash_matches"] is True
    assert body["signature_valid"] is True
    assert body["original_hash"] == body["recomputed_hash"]
    assert len(body["original_signature"]) == 64
    assert "HMAC-SHA256" in body["explanation"]
    assert "toàn vẹn" in body["explanation"]
    assert "Nguyễn An" in body["canonical_payload"]


def test_verify_endpoint_does_not_expose_secret_or_mutate(client):
    created = create(client).json()
    before = fetch_raw(created["id"])

    response = client.get(f"/api/transactions/{created['id']}/verify")

    assert settings.hmac_secret.decode("utf-8") not in response.text
    assert "hmac_secret" not in response.text
    after = fetch_raw(created["id"])
    assert after == before


def test_verify_unknown_transaction_returns_404(client):
    response = client.get("/api/transactions/TX-2026-DOESNOTEXIST/verify")

    assert response.status_code == 404
    assert response.json()["detail"] == "Không tìm thấy giao dịch"


@pytest.mark.parametrize(
    ("field", "tampered_value"),
    [
        ("sender", "Kẻ Tấn Công"),
        ("receiver", "Tài Khoản Lạ"),
        ("amount", 999_999),
        ("description", "Đã bị sửa"),
        ("nonce", "f" * 32),
        ("created_at", "2020-01-01T00:00:00+00:00"),
    ],
)
def test_tampered_signed_field_fails_verification(client, field, tampered_value):
    created = create(client).json()
    original = fetch_raw(created["id"])

    with closing(connect()) as conn:
        conn.execute(
            f"UPDATE transactions SET {field} = ? WHERE id = ?",
            (tampered_value, created["id"]),
        )

    # The record may have been renamed by the id tamper; locate it via nonce.
    lookup_id = tampered_value if field == "id" else original["id"]
    body = client.get(f"/api/transactions/{lookup_id}/verify").json()

    assert body["verified"] is False
    assert body["hash_matches"] is False
    assert body["signature_valid"] is False
    assert body["original_hash"] == original["payload_hash"]
    assert body["recomputed_hash"] != body["original_hash"]
    assert "thay đổi" in body["explanation"]


def test_tampered_signature_fails_verification(client):
    created = create(client).json()
    original = fetch_raw(created["id"])
    forged_signature = "0" * 64

    with closing(connect()) as conn:
        conn.execute(
            "UPDATE transactions SET signature = ? WHERE id = ?",
            (forged_signature, created["id"]),
        )

    body = client.get(f"/api/transactions/{created['id']}/verify").json()

    assert body["verified"] is False
    assert body["hash_matches"] is True
    assert body["signature_valid"] is False
    assert body["original_signature"] == forged_signature
    assert original["signature"] != forged_signature
    assert "chữ ký" in body["explanation"].lower()


def test_tampered_stored_hash_fails_verification(client):
    created = create(client).json()

    with closing(connect()) as conn:
        conn.execute(
            "UPDATE transactions SET payload_hash = ? WHERE id = ?",
            ("0" * 64, created["id"]),
        )

    body = client.get(f"/api/transactions/{created['id']}/verify").json()

    assert body["verified"] is False
    assert body["hash_matches"] is False
    assert body["signature_valid"] is True
    assert "hash" in body["explanation"].lower()


def test_unsigned_legacy_record_is_not_reported_as_verified(client):
    with closing(connect()) as conn:
        conn.execute(
            """
            INSERT INTO transactions (
                id, sender, receiver, amount, description, nonce,
                payload_hash, signature,
                security_status, transaction_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, 'pending', 'pending', ?)
            """,
            (
                "TX-2026-LEGACY01",
                "Nguyễn An",
                "Trần Bình",
                250_000,
                "Bản ghi cũ",
                "a" * 32,
                "2026-01-01T00:00:00+00:00",
            ),
        )

    body = client.get("/api/transactions/TX-2026-LEGACY01/verify").json()

    assert body["verified"] is False
    assert body["hash_matches"] is False
    assert body["signature_valid"] is False
    assert body["original_hash"] is None
    assert body["original_signature"] is None
    assert len(body["recomputed_hash"]) == 64
    assert "chưa có hash/chữ ký" in body["explanation"]


def test_two_transactions_with_identical_fields_have_distinct_signatures(client):
    first = fetch_raw(create(client).json()["id"])
    second = fetch_raw(create(client).json()["id"])

    # Distinct id/nonce/timestamp are part of the signed payload.
    assert first["payload_hash"] != second["payload_hash"]
    assert first["signature"] != second["signature"]
