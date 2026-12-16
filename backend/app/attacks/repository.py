"""SQLite access for security events and the processed-nonce registry."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from ..db import session

_EVENT_COLUMNS = "id, kind, transaction_id, title, detail, outcome, created_at"


def insert_event(event: Mapping[str, Any]) -> dict[str, Any]:
    """Store one security event and return its public summary."""
    with session() as conn:
        conn.execute(
            """
            INSERT INTO security_events (
                id, kind, transaction_id, title, detail, outcome, report_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event["id"],
                event["kind"],
                event["transaction_id"],
                event["title"],
                event["detail"],
                event["outcome"],
                event.get("report_json"),
                event["created_at"],
            ),
        )
        row = conn.execute(
            f"SELECT {_EVENT_COLUMNS} FROM security_events WHERE id = ?",
            (event["id"],),
        ).fetchone()

    if row is None:  # pragma: no cover - insert just succeeded
        raise RuntimeError("security event disappeared after insert")
    return dict(row)


def list_events(*, limit: int, offset: int) -> tuple[list[dict[str, Any]], int]:
    """Return a page of security events (newest first) and the total count."""
    with session() as conn:
        rows = conn.execute(
            f"SELECT {_EVENT_COLUMNS} FROM security_events "
            "ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?",
            (limit, offset),
        ).fetchall()
        total = conn.execute("SELECT COUNT(*) AS total FROM security_events").fetchone()["total"]
    return [dict(row) for row in rows], int(total)


def get_event(event_id: str) -> dict[str, Any] | None:
    """Return one security event including its stored report (if any)."""
    with session() as conn:
        row = conn.execute(
            f"SELECT {_EVENT_COLUMNS}, report_json FROM security_events WHERE id = ?",
            (event_id,),
        ).fetchone()
    return dict(row) if row is not None else None


def is_already_processed(transaction_id: str, nonce: str) -> bool:
    """Replay check by transaction identifier and nonce.

    A match in the processed-nonce registry or an existing transaction row
    with the same id/nonce both mean the message was already handled (the
    second condition also covers legacy rows created before the registry).
    """
    with session() as conn:
        registered = conn.execute(
            "SELECT 1 FROM processed_nonces WHERE transaction_id = ? OR nonce = ?",
            (transaction_id, nonce),
        ).fetchone()
        if registered is not None:
            return True
        stored = conn.execute(
            "SELECT 1 FROM transactions WHERE id = ? OR nonce = ?",
            (transaction_id, nonce),
        ).fetchone()
    return stored is not None
