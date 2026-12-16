"""Phase 6 integration tests: the full acceptance flow over HTTP.

These tests exercise every API endpoint in one realistic journey (create →
list/detail → verify → tamper → replay → security events → stored report),
check persistence across an application restart, verify that all documented
routes are exposed, that CORS only allows configured origins, that the legacy
schema is backfilled, and that the HMAC secret never appears in any response.
"""

from __future__ import annotations

import re
import sqlite3
from contextlib import closing
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.crypto import (
    canonical_bytes,
    canonical_payload,
    sha256_hex,
    sign_message,
)
from app.db import connect, init_db

pytestmark = pytest.mark.usefixtures("empty_transactions")

VALID_PAYLOAD = {
    "sender": "Nguyễn An",
    "receiver": "Trần Bình",
    "amount": 250_000,
    "description": "Học phí lớp an toàn thông tin",
}

HEX64 = re.compile(r"^[0-9a-f]{64}$")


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


# ---------------------------------------------------------------------------
# Acceptance flow across all endpoints
# ---------------------------------------------------------------------------


def test_complete_acceptance_flow_over_all_endpoints(client):
    secret = settings.hmac_secret.decode("utf-8")
    responses = []

    def record(response):
        responses.append(response)
        return response

    # 1. Health check
    health = record(client.get("/api/health"))
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert health.json()["database"]["ok"] is True

    # 2. Create two fictional transactions
    first = record(client.post("/api/transactions", json=VALID_PAYLOAD)).json()
    second = record(
        client.post(
            "/api/transactions",
            json={
                **VALID_PAYLOAD,
                "sender": "Lê Chi",
                "receiver": "Phạm Dũng",
                "amount": 1_500_000,
                "description": "Đặt cọc thuê trọ (hư cấu)",
            },
        )
    ).json()

    assert first["security_status"] == "verified"
    assert first["transaction_status"] == "accepted"
    assert second["security_status"] == "verified"
    assert second["transaction_status"] == "accepted"

    # 3. List and detail endpoints return the same persisted records
    listing = record(client.get("/api/transactions")).json()
    assert listing["total"] == 2
    assert {item["id"] for item in listing["items"]} == {first["id"], second["id"]}

    detail = record(client.get(f"/api/transactions/{first['id']}")).json()
    assert detail == first

    # 4. Independent recomputation confirms SHA-256 + HMAC-SHA256 correctness
    raw = fetch_raw(first["id"])
    canonical = canonical_bytes(canonical_payload(raw))
    expected_hash = sha256_hex(canonical)
    expected_signature = sign_message(canonical, settings.hmac_secret)
    assert raw["payload_hash"] == expected_hash
    assert raw["signature"] == expected_signature

    # 5. Valid transaction passes verification with backend-computed artefacts
    verify = record(client.get(f"/api/transactions/{first['id']}/verify")).json()
    assert verify["verified"] is True
    assert verify["hash_matches"] is True
    assert verify["signature_valid"] is True
    assert verify["original_hash"] == expected_hash
    assert verify["recomputed_hash"] == expected_hash
    assert verify["original_signature"] == expected_signature
    assert HEX64.match(verify["original_hash"])
    assert HEX64.match(verify["original_signature"])
    assert verify["security_status"] == "verified"
    assert verify["transaction_status"] == "accepted"

    # 6. Tampering with the amount fails verification and flags the record
    tamper_response = record(
        client.post(
            "/api/attacks/tamper",
            json={"transaction_id": first["id"], "amount": 999_999},
        )
    )
    assert tamper_response.status_code == 200
    tampered = tamper_response.json()
    assert tampered["outcome"] == "fail"
    assert tampered["verified"] is False
    assert tampered["hash_matches"] is False
    assert tampered["signature_valid"] is False
    assert tampered["original_hash"] == expected_hash
    assert tampered["original_signature"] == expected_signature
    assert tampered["recomputed_hash"] != expected_hash
    assert tampered["expected_signature"] != expected_signature
    assert tampered["original_data"]["amount"] == 250_000
    assert tampered["modified_data"]["amount"] == 999_999
    assert tampered["security_status"] == "tampered"
    assert tampered["transaction_status"] == "rejected"

    # Stored signed fields stay intact; the original still verifies PASS.
    after_tamper = fetch_raw(first["id"])
    for field in ("id", "sender", "receiver", "amount", "description", "nonce",
                  "payload_hash", "signature", "created_at"):
        assert after_tamper[field] == raw[field]
    reverify = record(client.get(f"/api/transactions/{first['id']}/verify")).json()
    assert reverify["verified"] is True
    assert reverify["security_status"] == "tampered"
    assert reverify["transaction_status"] == "rejected"

    # 7. Replay is rejected with 409 even though the signature is still valid
    replay_response = record(
        client.post("/api/attacks/replay", json={"transaction_id": second["id"]})
    )
    assert replay_response.status_code == 409
    replayed = replay_response.json()
    assert replayed["outcome"] == "fail"
    assert replayed["replayed"] is True
    assert replayed["signature_valid"] is True
    assert replayed["hash_matches"] is True
    assert replayed["security_status"] == "replayed"
    assert replayed["transaction_status"] == "rejected"

    second_detail = record(client.get(f"/api/transactions/{second['id']}")).json()
    assert second_detail["security_status"] == "replayed"
    assert second_detail["transaction_status"] == "rejected"
    assert client.get("/api/transactions").json()["total"] == 2

    # 8. Security events record both attacks, newest first
    events_response = record(client.get("/api/attacks/events"))
    events = events_response.json()
    assert events["total"] == 2
    assert [item["kind"] for item in events["items"]] == ["replay", "tampering"]
    assert [item["id"] for item in events["items"]] == [
        replayed["attack_id"],
        tampered["attack_id"],
    ]

    # 9. Event detail returns the full stored report for each event
    tamper_event = record(
        client.get(f"/api/attacks/events/{tampered['attack_id']}")
    ).json()
    assert tamper_event["kind"] == "tampering"
    assert tamper_event["report"]["attack"] == "tampering"
    assert tamper_event["report"]["recomputed_hash"] == tampered["recomputed_hash"]
    assert tamper_event["report"]["modified_data"]["amount"] == 999_999

    replay_event = record(
        client.get(f"/api/attacks/events/{replayed['attack_id']}")
    ).json()
    assert replay_event["kind"] == "replay"
    assert replay_event["report"]["attack"] == "replay"
    assert replay_event["report"]["signature_valid"] is True
    assert replay_event["report"]["explanation"] == replayed["explanation"]

    # 10. No response ever contains the HMAC secret or key field name
    for response in responses:
        assert secret not in response.text
        assert "hmac_secret" not in response.text


# ---------------------------------------------------------------------------
# Persistence, API surface, CORS, schema upgrade
# ---------------------------------------------------------------------------


def test_state_persists_across_application_restart():
    from app.main import app

    with TestClient(app) as first_client:
        created = create(first_client)
        tampered = first_client.post(
            "/api/attacks/tamper",
            json={"transaction_id": created["id"], "amount": 1},
        ).json()
        second = create(first_client, sender="Lê Chi", receiver="Phạm Dũng")
        replayed = first_client.post(
            "/api/attacks/replay", json={"transaction_id": second["id"]}
        ).json()

    # A brand-new app lifespan simulates a browser reload / backend restart.
    with TestClient(app) as restarted:
        listing = restarted.get("/api/transactions").json()
        assert listing["total"] == 2
        statuses = {item["id"]: item for item in listing["items"]}
        assert statuses[created["id"]]["security_status"] == "tampered"
        assert statuses[created["id"]]["transaction_status"] == "rejected"
        assert statuses[second["id"]]["security_status"] == "replayed"
        assert statuses[second["id"]]["transaction_status"] == "rejected"

        # The signed payload still verifies after restart because the test env
        # keeps a stable PSL_HMAC_SECRET.
        verify = restarted.get(f"/api/transactions/{created['id']}/verify").json()
        assert verify["verified"] is True

        events = restarted.get("/api/attacks/events").json()
        assert events["total"] == 2
        assert {item["id"] for item in events["items"]} == {
            tampered["attack_id"],
            replayed["attack_id"],
        }
        detail = restarted.get(
            f"/api/attacks/events/{tampered['attack_id']}"
        ).json()
        assert detail["report"]["attack"] == "tampering"


def test_openapi_exposes_every_documented_endpoint_and_no_secret(client):
    response = client.get("/openapi.json")

    assert response.status_code == 200
    document = response.json()
    paths = document["paths"]
    expected = {
        "/api/health": {"get"},
        "/api/transactions": {"get", "post"},
        "/api/transactions/{transaction_id}": {"get"},
        "/api/transactions/{transaction_id}/verify": {"get"},
        "/api/attacks/tamper": {"post"},
        "/api/attacks/replay": {"post"},
        "/api/attacks/events": {"get"},
        "/api/attacks/events/{event_id}": {"get"},
    }
    for path, methods in expected.items():
        assert path in paths, f"missing path {path}"
        assert methods <= set(paths[path]), f"missing method on {path}"

    assert settings.hmac_secret.decode("utf-8") not in response.text
    assert "hmac_secret" not in response.text


def test_cors_allows_configured_origin_and_rejects_others(client):
    allowed_origin = settings.cors_origins[0]
    allowed = client.options(
        "/api/transactions",
        headers={
            "Origin": allowed_origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-origin"] == allowed_origin

    denied = client.options(
        "/api/transactions",
        headers={
            "Origin": "http://evil.example",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert denied.headers.get("access-control-allow-origin") is None


def test_init_db_backfills_processed_nonces_for_legacy_rows(tmp_path: Path):
    db_file = tmp_path / "legacy.db"
    init_db(db_file)

    legacy_id = "TX-2025-LEGACY01"
    legacy_nonce = "b" * 32
    with closing(sqlite3.connect(db_file)) as conn:
        conn.execute("DELETE FROM processed_nonces")
        conn.execute(
            """
            INSERT INTO transactions (
                id, sender, receiver, amount, description, nonce,
                payload_hash, signature,
                security_status, transaction_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, 'pending', 'pending', ?)
            """,
            (
                legacy_id,
                "Nguyễn An",
                "Trần Bình",
                250_000,
                "Bản ghi cũ",
                legacy_nonce,
                "2025-12-31T23:59:59+00:00",
            ),
        )
        conn.commit()

    # Running init_db again must backfill the replay registry without touching
    # the legacy row or duplicating entries on repeated boots.
    init_db(db_file)
    init_db(db_file)

    with closing(sqlite3.connect(db_file)) as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT nonce, transaction_id FROM processed_nonces"
        ).fetchall()
        version = conn.execute(
            "SELECT value FROM schema_meta WHERE key = 'schema_version'"
        ).fetchone()["value"]

    assert [(row["nonce"], row["transaction_id"]) for row in rows] == [
        (legacy_nonce, legacy_id)
    ]
    assert version == "3"


def test_legacy_unsigned_record_through_attack_endpoints(client):
    legacy_id = "TX-2025-UNSIGNED"
    legacy_nonce = "c" * 32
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
                legacy_id,
                "Nguyễn An",
                "Trần Bình",
                250_000,
                "Bản ghi cũ",
                legacy_nonce,
                "2025-12-31T23:59:59+00:00",
            ),
        )

    tampered = client.post(
        "/api/attacks/tamper", json={"transaction_id": legacy_id, "amount": 1}
    )
    assert tampered.status_code == 200
    body = tampered.json()
    assert body["outcome"] == "fail"
    assert body["hash_matches"] is False
    assert body["signature_valid"] is False
    assert body["original_hash"] is None
    assert body["original_signature"] is None
    assert "chưa được ký" in body["explanation"]

    replayed = client.post("/api/attacks/replay", json={"transaction_id": legacy_id})
    assert replayed.status_code == 409
    replay_body = replayed.json()
    assert replay_body["replayed"] is True
    assert replay_body["signature_valid"] is False
    assert replay_body["hash_matches"] is False
    assert "không hợp lệ" in replay_body["explanation"]
