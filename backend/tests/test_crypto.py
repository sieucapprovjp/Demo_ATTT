"""Phase 3 unit tests: canonicalization, SHA-256 and HMAC-SHA256.

Known-answer vectors come from NIST (SHA-256) and RFC 4231 (HMAC-SHA256) so
the tests fail if the primitives or their parameters ever change.
"""

from __future__ import annotations

import json

import pytest

from app.config import settings
from app.crypto import (
    SIGNED_FIELDS,
    canonical_bytes,
    canonical_payload,
    sha256_hex,
    sign_message,
    transaction_hash,
    transaction_signature,
    verify_signature,
)

SECRET = b"unit-test-secret"
SAMPLE_RECORD = {
    "id": "TX-2026-ABCD1234",
    "sender": "Nguyễn An",
    "receiver": "Trần Bình",
    "amount": 250_000,
    "description": "Học phí lớp an toàn thông tin",
    "nonce": "0123456789abcdef0123456789abcdef",
    "created_at": "2026-12-16T08:00:00+00:00",
    "payload_hash": "ignored",
    "signature": "ignored",
    "security_status": "pending",
    "transaction_status": "pending",
}


def test_sha256_matches_nist_vector_for_abc():
    assert sha256_hex(b"abc") == (
        "ba7816bf8f01cfea414140de5dae2223"
        "b00361a396177a9cb410ff61f20015ad"
    )


def test_sha256_matches_nist_vector_for_empty_input():
    assert sha256_hex(b"") == (
        "e3b0c44298fc1c149afbf4c8996fb924"
        "27ae41e4649b934ca495991b7852b855"
    )


def test_hmac_sha256_matches_rfc4231_case_1():
    key = b"\x0b" * 20
    assert sign_message(b"Hi There", key) == (
        "b0344c61d8db38535ca8afceaf0bf12b"
        "881dc200c9833da726e9376c2e32cff7"
    )


def test_verify_signature_accepts_valid_and_rejects_changes():
    message = b"payload"
    signature = sign_message(message, SECRET)

    assert verify_signature(message, signature, SECRET) is True
    assert verify_signature(b"tampered", signature, SECRET) is False
    assert verify_signature(message, signature, b"other-secret") is False
    assert verify_signature(message, "", SECRET) is False
    assert verify_signature(message, "not-hex", SECRET) is False


def test_canonical_bytes_are_compact_sorted_and_keep_unicode():
    payload = canonical_payload(SAMPLE_RECORD)
    encoded = canonical_bytes(payload).decode("utf-8")

    assert encoded.startswith('{"amount":250000,"created_at":')
    assert "Nguyễn An" in encoded  # ensure_ascii=False
    assert ", " not in encoded and ": " not in encoded
    assert json.loads(encoded) == payload


def test_canonical_payload_only_covers_signed_fields():
    payload = canonical_payload(SAMPLE_RECORD)

    assert tuple(payload.keys()) == SIGNED_FIELDS
    for excluded in ("payload_hash", "signature", "security_status", "transaction_status"):
        assert excluded not in payload


def test_canonical_serialization_is_order_independent():
    reordered = dict(reversed(list(SAMPLE_RECORD.items())))
    assert canonical_bytes(canonical_payload(reordered)) == canonical_bytes(
        canonical_payload(SAMPLE_RECORD)
    )


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("sender", "Kẻ Tấn Công"),
        ("receiver", "Trần Bình Khác"),
        ("amount", 250_001),
        ("description", "Học phí"),
        ("nonce", "f" * 32),
        ("id", "TX-2026-00000000"),
        ("created_at", "2026-12-16T08:00:01+00:00"),
    ],
)
def test_hash_and_signature_change_when_a_signed_field_changes(field, value):
    modified = {**SAMPLE_RECORD, field: value}

    assert transaction_hash(modified) != transaction_hash(SAMPLE_RECORD)
    assert transaction_signature(modified, SECRET) != transaction_signature(SAMPLE_RECORD, SECRET)


def test_hash_and_signature_ignore_unsigned_fields():
    modified = {
        **SAMPLE_RECORD,
        "payload_hash": "different",
        "signature": "different",
        "security_status": "tampered",
        "transaction_status": "rejected",
    }

    assert transaction_hash(modified) == transaction_hash(SAMPLE_RECORD)
    assert transaction_signature(modified, SECRET) == transaction_signature(SAMPLE_RECORD, SECRET)


def test_secret_key_is_hidden_from_settings_repr():
    assert settings.hmac_secret
    assert settings.hmac_secret.decode("utf-8") not in repr(settings)
    assert "hmac_secret" not in repr(settings)
