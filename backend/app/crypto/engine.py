"""SHA-256 hashing and HMAC-SHA256 signing/verification.

Signature comparison always goes through ``hmac.compare_digest()`` to avoid
timing side channels. The secret key is passed in explicitly and never logged.
"""

from __future__ import annotations

import hashlib
import hmac
from collections.abc import Mapping
from typing import Any

from .canonical import canonical_bytes, canonical_payload


def sha256_hex(data: bytes) -> str:
    """Return the lowercase hexadecimal SHA-256 digest of ``data``."""
    return hashlib.sha256(data).hexdigest()


def sign_message(message: bytes, secret: bytes) -> str:
    """Return the lowercase hexadecimal HMAC-SHA256 of ``message``."""
    return hmac.new(secret, message, hashlib.sha256).hexdigest()


def verify_signature(message: bytes, signature: str, secret: bytes) -> bool:
    """Verify an HMAC-SHA256 signature in constant time."""
    if not isinstance(signature, str) or not signature:
        return False
    expected = sign_message(message, secret)
    return hmac.compare_digest(expected, signature)


def transaction_hash(record: Mapping[str, Any]) -> str:
    """SHA-256 of the canonical transaction payload."""
    return sha256_hex(canonical_bytes(canonical_payload(record)))


def transaction_signature(record: Mapping[str, Any], secret: bytes) -> str:
    """HMAC-SHA256 of the canonical transaction payload."""
    return sign_message(canonical_bytes(canonical_payload(record)), secret)
