"""SQLite persistence for transactions.

Nothing here knows about HTTP. The router validates input through Pydantic and
hands over a ``TransactionCreate``; the repository owns identifiers, nonces and
timestamps so a client can never choose them.
"""

from __future__ import annotations

import secrets
import sqlite3
from datetime import datetime, timezone
from typing import Any

from ..db import session
from .schemas import TransactionCreate

_PUBLIC_COLUMNS = (
    "id, sender, receiver, amount, description, "
    "security_status, transaction_status, created_at"
)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _new_id(now: datetime) -> str:
    """Human-readable, collision-resistant identifier.

    A random suffix avoids a shared counter (and the locking that would come
    with it) while still sorting visually by year.
    """
    return f"TX-{now.year}-{secrets.token_hex(4).upper()}"


def create_transaction(payload: TransactionCreate) -> dict[str, Any]:
    """Insert a new transaction and return its public representation.

    ``security_status``/``transaction_status`` start as ``pending``: Phase 3
    signs the record and moves it to ``verified``/``accepted``. Phase 2 must not
    claim a verification it has not performed.
    """
    now = _utc_now()
    transaction_id = _new_id(now)
    nonce = secrets.token_hex(16)
    created_at = now.isoformat(timespec="seconds")

    with session() as conn:
        conn.execute(
            """
            INSERT INTO transactions (
                id, sender, receiver, amount, description, nonce,
                security_status, transaction_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'pending', 'pending', ?)
            """,
            (
                transaction_id,
                payload.sender,
                payload.receiver,
                payload.amount,
                payload.description,
                nonce,
                created_at,
            ),
        )
        row = conn.execute(
            f"SELECT {_PUBLIC_COLUMNS} FROM transactions WHERE id = ?",
            (transaction_id,),
        ).fetchone()

    if row is None:  # pragma: no cover - insert just succeeded
        raise sqlite3.DatabaseError("transaction disappeared after insert")
    return dict(row)


def get_transaction(transaction_id: str) -> dict[str, Any] | None:
    """Return one transaction or ``None`` when the id is unknown."""
    with session() as conn:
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
