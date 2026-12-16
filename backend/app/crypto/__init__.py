"""Cryptographic engine (Phase 3).

Small, transparent wrappers around the standard library:

* ``canonical`` – deterministic transaction serialization before hashing/signing.
* ``engine``    – SHA-256 hashing, HMAC-SHA256 signing and constant-time verify.
"""

from .canonical import SIGNED_FIELDS, canonical_bytes, canonical_payload
from .engine import (
    sha256_hex,
    sign_message,
    transaction_hash,
    transaction_signature,
    verify_signature,
)

__all__ = [
    "SIGNED_FIELDS",
    "canonical_bytes",
    "canonical_payload",
    "sha256_hex",
    "sign_message",
    "transaction_hash",
    "transaction_signature",
    "verify_signature",
]
