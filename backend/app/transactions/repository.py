"""SQLite persistence for transactions.

Nothing here knows about HTTP or cryptography. The service layer builds the
record (identifiers, nonce, timestamp, hash, signature) and the repository only
inserts and reads rows.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from ..db import session

_PUBLIC_COLUMNS = (
    "id, sender, receiver, amount, description, "
    "security_status, transaction_status, created_at"
)

_RAW_COLUMNS = (
    "id, sender, receiver, amount, description, nonce, "
    "payload_hash, signature, security_status, transaction_status, created_at"
)


def insert_transaction(record: Mapping[str, Any]) -> dict[str, Any]:
    """Insert a fully-signed transaction and return its public representation."""
    with session() as conn:
        conn.execute(
            """
            INSERT INTO transactions (
                id, sender, receiver, amount, description, nonce,
                payload_hash, signature,
                security_status, transaction_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record["id"],
                record["sender"],
                record["receiver"],
                record["amount"],
                record["description"],
                record["nonce"],
                record["payload_hash"],
                record["signature"],
                record["security_status"],
                record["transaction_status"],
                record["created_at"],
            ),
        )
        # Register the nonce atomically with the transaction so replay
        # detection can never see a stored transaction without its nonce.
        conn.execute(
            "INSERT INTO processed_nonces (nonce, transaction_id, processed_at) "
            "VALUES (?, ?, ?)",
            (record["nonce"], record["id"], record["created_at"]),
        )
        row = conn.execute(
            f"SELECT {_PUBLIC_COLUMNS} FROM transactions WHERE id = ?",
            (record["id"],),
        ).fetchone()

    if row is None:  # pragma: no cover - insert just succeeded
        raise RuntimeError("transaction disappeared after insert")
    return dict(row)


def get_transaction(transaction_id: str) -> dict[str, Any] | None:
    """Return one public transaction or ``None`` when the id is unknown."""
    with session() as conn:
        row = conn.execute(
            f"SELECT {_PUBLIC_COLUMNS} FROM transactions WHERE id = ?",
            (transaction_id,),
        ).fetchone()
    return dict(row) if row is not None else None


def get_raw_transaction(transaction_id: str) -> dict[str, Any] | None:
    """Return the full row (nonce, hash, signature) for verification."""
    with session() as conn:
        row = conn.execute(
            f"SELECT {_RAW_COLUMNS} FROM transactions WHERE id = ?",
            (transaction_id,),
        ).fetchone()
    return dict(row) if row is not None else None


def update_status(
    transaction_id: str,
    *,
    security_status: str,
    transaction_status: str,
) -> dict[str, Any] | None:
    """Update attack outcome flags without touching the signed fields."""
    with session() as conn:
        conn.execute(
            "UPDATE transactions SET security_status = ?, transaction_status = ? WHERE id = ?",
            (security_status, transaction_status, transaction_id),
        )
        row = conn.execute(
            f"SELECT {_PUBLIC_COLUMNS} FROM transactions WHERE id = ?",
            (transaction_id,),
        ).fetchone()
    return dict(row) if row is not None else None


def list_transactions(*, limit: int, offset: int) -> tuple[list[dict[str, Any]], int]:
    """Return a page of transactions (newest first) and the total count."""
    with session() as conn:
        rows = conn.execute(
            f"SELECT {_PUBLIC_COLUMNS} FROM transactions "
            "ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
            (limit, offset),
        ).fetchall()
        total = conn.execute("SELECT COUNT(*) AS total FROM transactions").fetchone()["total"]

    return [dict(row) for row in rows], int(total)
