"""Deterministic transaction serialization.

Both the SHA-256 hash and the HMAC signature are computed over the same
canonical byte string. Rules:

* only the business fields plus server-owned identity fields are signed
  (``SIGNED_FIELDS``); derived artefacts (hash, signature) and statuses are not;
* keys are sorted, separators are compact, no trailing whitespace;
* UTF-8 with ``ensure_ascii=False`` so Vietnamese names stay readable and the
  bytes are identical regardless of how the record was assembled.
"""

from __future__ import annotations

import json
from collections.abc import Mapping
from typing import Any

SIGNED_FIELDS: tuple[str, ...] = (
    "id",
    "sender",
    "receiver",
    "amount",
    "description",
    "nonce",
    "created_at",
)


def canonical_payload(record: Mapping[str, Any]) -> dict[str, Any]:
    """Pick exactly the fields that are covered by hash and signature."""
    return {field: record[field] for field in SIGNED_FIELDS}


def canonical_bytes(payload: Mapping[str, Any]) -> bytes:
    """Serialize a payload mapping to deterministic UTF-8 JSON bytes."""
    return json.dumps(
        payload,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    ).encode("utf-8")
