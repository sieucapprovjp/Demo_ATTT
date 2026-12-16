"""Transaction service: signing on create and verification on read.

All security decisions live here on the backend. A newly created transaction
is hashed, signed and immediately verified before it is accepted; the
verification endpoint recomputes both values from the stored row, so a
modified record shows up as a mismatch instead of being trusted.
"""

from __future__ import annotations

import hmac
import secrets
from datetime import datetime, timezone
from typing import Any

from ..config import settings
from ..crypto import (
    canonical_bytes,
    canonical_payload,
    sha256_hex,
    transaction_hash,
    transaction_signature,
    verify_signature,
)
from . import repository
from .schemas import TransactionCreate


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _new_id(now: datetime) -> str:
    """Human-readable, collision-resistant identifier."""
    return f"TX-{now.year}-{secrets.token_hex(4).upper()}"


def create_transaction(payload: TransactionCreate) -> dict[str, Any]:
    """Build, hash, sign, verify and persist a new transaction."""
    now = _utc_now()
    base = {
        "id": _new_id(now),
        "sender": payload.sender,
        "receiver": payload.receiver,
        "amount": payload.amount,
        "description": payload.description,
        "nonce": secrets.token_hex(16),
        "created_at": now.isoformat(timespec="seconds"),
    }

    secret = settings.hmac_secret
    payload_hash = transaction_hash(base)
    signature = transaction_signature(base, secret)

    # Never mark a record verified unless the signature actually checks out.
    if not verify_signature(canonical_bytes(canonical_payload(base)), signature, secret):
        raise RuntimeError("transaction signature self-check failed")  # pragma: no cover

    record = {
        **base,
        "payload_hash": payload_hash,
        "signature": signature,
        "security_status": "verified",
        "transaction_status": "accepted",
    }
    return repository.insert_transaction(record)


def _explanation(*, verified: bool, hash_matches: bool, signature_valid: bool, signed: bool) -> str:
    if not signed:
        return (
            "Giao dịch chưa có hash/chữ ký (bản ghi từ Phase 2 trước khi bật mã hoá). "
            "Không thể xác thực toàn vẹn hay nguồn gốc."
        )
    if verified:
        return (
            "Chữ ký HMAC-SHA256 hợp lệ và hash SHA-256 khớp với dữ liệu gốc. "
            "Giao dịch toàn vẹn và có nguồn gốc xác thực."
        )
    if not signature_valid and not hash_matches:
        return (
            "Sai lệch cả hash SHA-256 lẫn chữ ký HMAC-SHA256: dữ liệu giao dịch "
            "đã bị thay đổi sau khi ký."
        )
    if not signature_valid:
        return (
            "Hash khớp nhưng chữ ký HMAC-SHA256 không hợp lệ: chữ ký bị thay đổi "
            "hoặc không được tạo bằng khoá của hệ thống."
        )
    return (
        "Chữ ký khớp với dữ liệu hiện tại nhưng hash lưu trữ không khớp giá trị "
        "tính lại: trường hash đã bị sửa đổi."
    )


def verify_transaction(transaction_id: str) -> dict[str, Any] | None:
    """Recompute hash and verify HMAC for a stored transaction."""
    raw = repository.get_raw_transaction(transaction_id)
    if raw is None:
        return None

    payload = canonical_payload(raw)
    canonical = canonical_bytes(payload)
    canonical_text = canonical.decode("utf-8")
    recomputed_hash = sha256_hex(canonical)

    stored_hash = raw.get("payload_hash")
    stored_signature = raw.get("signature")
    signed = bool(stored_hash) and bool(stored_signature)

    if signed:
        signature_valid = verify_signature(canonical, stored_signature, settings.hmac_secret)
        hash_matches = hmac.compare_digest(stored_hash, recomputed_hash)
    else:
        signature_valid = False
        hash_matches = False

    verified = signed and hash_matches and signature_valid
    return {
        "transaction_id": raw["id"],
        "verified": verified,
        "hash_matches": hash_matches,
        "signature_valid": signature_valid,
        "original_hash": stored_hash,
        "recomputed_hash": recomputed_hash,
        "original_signature": stored_signature,
        "canonical_payload": canonical_text,
        "explanation": _explanation(
            verified=verified,
            hash_matches=hash_matches,
            signature_valid=signature_valid,
            signed=signed,
        ),
        "security_status": raw["security_status"],
        "transaction_status": raw["transaction_status"],
    }
