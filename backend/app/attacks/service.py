"""Attack simulation logic (tampering + replay).

The attacker never gets the HMAC key. Tampering re-uses the original stored
signature against modified business fields, and the backend recomputes both
the SHA-256 hash and the expected HMAC-SHA256 to detect the mismatch. Replay
keeps the original message (signature still valid) but the transaction id/nonce
is already in the processed registry, so the attempt is rejected with 409.

Every attempt is written to ``security_events`` for the dashboard/audit trail.
The signed fields of the stored transaction are never modified; only its
status flags reflect the detected attack.
"""

from __future__ import annotations

import hmac
import json
import secrets
from datetime import datetime, timezone
from typing import Any

from ..config import settings
from ..crypto import (
    canonical_bytes,
    canonical_payload,
    sha256_hex,
    sign_message,
    verify_signature,
)
from ..transactions import repository as transactions_repository
from . import repository as attacks_repository
from .schemas import TamperAttackRequest

MODIFIABLE_FIELDS: tuple[str, ...] = ("sender", "receiver", "amount", "description")


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _snapshot(record: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": record["id"],
        "sender": record["sender"],
        "receiver": record["receiver"],
        "amount": record["amount"],
        "description": record["description"],
        "created_at": record["created_at"],
    }


def _field_changes(
    original: dict[str, Any], modified: dict[str, Any]
) -> list[dict[str, str]]:
    return [
        {
            "field": field,
            "original": str(original[field]),
            "modified": str(modified[field]),
        }
        for field in MODIFIABLE_FIELDS
    ]


def tamper(transaction_id: str, payload: TamperAttackRequest) -> dict[str, Any] | None:
    """Apply attacker edits to a copy of the record, keeping its old signature."""
    raw = transactions_repository.get_raw_transaction(transaction_id)
    if raw is None:
        return None

    candidate = dict(raw)
    for field in MODIFIABLE_FIELDS:
        override = getattr(payload, field)
        if override is not None:
            candidate[field] = override

    if candidate["sender"].casefold() == candidate["receiver"].casefold():
        raise ValueError("Người nhận phải khác người gửi")

    secret = settings.hmac_secret
    canonical = canonical_bytes(canonical_payload(candidate))
    recomputed_hash = sha256_hex(canonical)
    expected_signature = sign_message(canonical, secret)

    stored_hash = raw.get("payload_hash")
    stored_signature = raw.get("signature")
    signed = bool(stored_hash) and bool(stored_signature)

    if signed:
        hash_matches = hmac.compare_digest(stored_hash, recomputed_hash)
        signature_valid = verify_signature(canonical, stored_signature, secret)
    else:
        hash_matches = False
        signature_valid = False

    verified = signed and hash_matches and signature_valid
    fields = _field_changes(raw, candidate)
    changed_fields = [item["field"] for item in fields if item["original"] != item["modified"]]

    if not signed:
        explanation = (
            "Bản ghi gốc chưa được ký (dữ liệu Phase 2) nên không thể xác thực "
            "hash hay chữ ký HMAC-SHA256."
        )
    elif verified:
        explanation = (
            "Dữ liệu gửi đi khớp bản gốc: hash SHA-256 và chữ ký HMAC-SHA256 đều hợp lệ."
        )
    else:
        explanation = (
            f"Dữ liệu đã bị sửa ({', '.join(changed_fields)}) nhưng vẫn giữ chữ ký gốc. "
            "Hash SHA-256 tính lại không khớp hash gốc và HMAC-SHA256 tính lại bằng khoá "
            "backend không khớp chữ ký gốc, nên giao dịch bị từ chối."
        )

    now = _utc_now()
    created_at = now.isoformat(timespec="seconds")

    if verified:
        security_status = raw["security_status"]
        transaction_status = raw["transaction_status"]
    else:
        updated = transactions_repository.update_status(
            transaction_id,
            security_status="tampered",
            transaction_status="rejected",
        )
        assert updated is not None
        security_status = updated["security_status"]
        transaction_status = updated["transaction_status"]

    attack_id = f"EV-{now.year}-{secrets.token_hex(4).upper()}"
    result: dict[str, Any] = {
        "attack_id": attack_id,
        "transaction_id": transaction_id,
        "attack": "tampering",
        "outcome": "pass" if verified else "fail",
        "verified": verified,
        "hash_matches": hash_matches,
        "signature_valid": signature_valid,
        "original_hash": stored_hash,
        "recomputed_hash": recomputed_hash,
        "original_signature": stored_signature,
        "expected_signature": expected_signature,
        "original_data": _snapshot(raw),
        "modified_data": _snapshot(candidate),
        "fields": fields,
        "explanation": explanation,
        "security_status": security_status,
        "transaction_status": transaction_status,
    }

    if verified:
        title = "Dữ liệu không bị thay đổi"
        detail = f"{transaction_id}: dữ liệu khớp bản gốc, hash và HMAC-SHA256 hợp lệ."
    else:
        title = "Phát hiện sửa đổi giao dịch"
        detail = (
            f"{transaction_id}: đã sửa {', '.join(changed_fields)}; "
            "hash và HMAC-SHA256 không còn khớp."
        )

    # Reuse attack_id as event id so response and audit log stay linked.
    event_id = attacks_repository.insert_event(
        {
            "id": attack_id,
            "kind": "tampering",
            "transaction_id": transaction_id,
            "title": title,
            "detail": detail,
            "outcome": result["outcome"],
            "report_json": json.dumps(result, ensure_ascii=False),
            "created_at": created_at,
        }
    )["id"]
    result["attack_id"] = event_id
    return result


def replay(transaction_id: str) -> dict[str, Any] | None:
    """Attempt to submit an already-stored transaction again."""
    raw = transactions_repository.get_raw_transaction(transaction_id)
    if raw is None:
        return None

    # Replay protection: transaction id and nonce must not have been
    # processed before (registry check + stored row fallback for legacy data).
    already_processed = attacks_repository.is_already_processed(raw["id"], raw["nonce"])

    secret = settings.hmac_secret
    canonical = canonical_bytes(canonical_payload(raw))
    recomputed_hash = sha256_hex(canonical)
    expected_signature = sign_message(canonical, secret)
    stored_hash = raw.get("payload_hash")
    stored_signature = raw.get("signature")
    signed = bool(stored_hash) and bool(stored_signature)

    if signed:
        hash_matches = hmac.compare_digest(stored_hash, recomputed_hash)
        signature_valid = verify_signature(canonical, stored_signature, secret)
    else:
        hash_matches = False
        signature_valid = False

    if not already_processed:  # pragma: no cover - a stored id is always processed
        return None

    updated = transactions_repository.update_status(
        transaction_id,
        security_status="replayed",
        transaction_status="rejected",
    )
    assert updated is not None

    if signature_valid and hash_matches:
        explanation = (
            "Chữ ký HMAC-SHA256 và hash SHA-256 của bản tin vẫn hợp lệ, nhưng "
            "transaction_id/nonce đã nằm trong danh sách đã xử lý nên giao dịch bị "
            "từ chối để chống replay."
        )
    else:
        explanation = (
            "Giao dịch đã được xử lý trước đó nên bị từ chối (replay); ngoài ra "
            "chữ ký hoặc hash của bản ghi cũng không hợp lệ."
        )

    now = _utc_now()
    created_at = now.isoformat(timespec="seconds")
    attack_id = f"EV-{now.year}-{secrets.token_hex(4).upper()}"
    detail_text = f"{transaction_id}: transaction_id/nonce đã được xử lý trước đó, bị từ chối."

    result: dict[str, Any] = {
        "attack_id": attack_id,
        "transaction_id": transaction_id,
        "attack": "replay",
        "detail": "Giao dịch đã được xử lý trước đó (replay bị từ chối)",
        "outcome": "fail",
        "replayed": True,
        "signature_valid": signature_valid,
        "hash_matches": hash_matches,
        "original_hash": stored_hash,
        "recomputed_hash": recomputed_hash,
        "original_signature": stored_signature,
        "expected_signature": expected_signature,
        "explanation": explanation,
        "security_status": updated["security_status"],
        "transaction_status": updated["transaction_status"],
    }

    attacks_repository.insert_event(
        {
            "id": attack_id,
            "kind": "replay",
            "transaction_id": transaction_id,
            "title": "Từ chối giao dịch replay",
            "detail": detail_text,
            "outcome": "fail",
            "report_json": json.dumps(result, ensure_ascii=False),
            "created_at": created_at,
        }
    )
    return result


def list_events(*, limit: int, offset: int) -> tuple[list[dict[str, Any]], int]:
    return attacks_repository.list_events(limit=limit, offset=offset)


def get_event(event_id: str) -> dict[str, Any] | None:
    """Return one event summary with its parsed stored report."""
    row = attacks_repository.get_event(event_id)
    if row is None:
        return None
    raw_report = row.pop("report_json", None)
    report: dict[str, Any] | None = None
    if raw_report:
        try:
            parsed = json.loads(raw_report)
        except json.JSONDecodeError:  # pragma: no cover - defensive
            parsed = None
        if isinstance(parsed, dict):
            report = parsed
    row["report"] = report
    return row
