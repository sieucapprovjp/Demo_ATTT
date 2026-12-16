"""SQLite access layer.

The project uses the standard library ``sqlite3`` driver on purpose: the
educational goal is to keep the storage layer small and transparent.

One connection is created per unit of work and always closed by the caller
(``with closing(connect()) as conn``).
"""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from collections.abc import Iterator
from pathlib import Path

from .config import settings

SCHEMA_VERSION = 3

# Schema history:
#   v1 - schema_meta only (Phase 0 bootstrap)
#   v2 - transactions table (Phase 2 payment engine). Since Phase 3 the
#        service layer fills payload_hash / signature on create and marks the
#        record verified/accepted; legacy rows may still have NULL crypto
#        columns.
#   v3 - processed_nonces registry (replay protection) and security_events
#        (attack/verification audit log), both added in Phase 4.
_SCHEMA = """
CREATE TABLE IF NOT EXISTS schema_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
    id                 TEXT PRIMARY KEY,
    sender             TEXT NOT NULL,
    receiver           TEXT NOT NULL,
    amount             INTEGER NOT NULL CHECK (amount > 0 AND amount <= 100000000),
    description        TEXT NOT NULL,
    nonce              TEXT NOT NULL UNIQUE,
    payload_hash       TEXT,
    signature          TEXT,
    security_status    TEXT NOT NULL DEFAULT 'pending'
                       CHECK (security_status IN ('pending', 'verified', 'tampered', 'replayed')),
    transaction_status TEXT NOT NULL DEFAULT 'pending'
                       CHECK (transaction_status IN ('pending', 'accepted', 'rejected')),
    created_at         TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_transactions_created_at
    ON transactions (created_at DESC);

CREATE TABLE IF NOT EXISTS processed_nonces (
    nonce          TEXT PRIMARY KEY,
    transaction_id TEXT NOT NULL UNIQUE REFERENCES transactions(id),
    processed_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS security_events (
    id             TEXT PRIMARY KEY,
    kind           TEXT NOT NULL CHECK (kind IN ('tampering', 'replay', 'verify')),
    transaction_id TEXT NOT NULL,
    title          TEXT NOT NULL,
    detail         TEXT NOT NULL,
    outcome        TEXT NOT NULL CHECK (outcome IN ('pass', 'fail')),
    report_json    TEXT,
    created_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_security_events_created_at
    ON security_events (created_at DESC);
"""


def connect(path: Path | None = None) -> sqlite3.Connection:
    """Open a connection with sane defaults."""
    db_path = path or settings.database_path
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


@contextmanager
def session() -> Iterator[sqlite3.Connection]:
    """Context manager that commits on success and always closes."""
    conn = connect()
    try:
        conn.execute("BEGIN")
        yield conn
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()


def init_db(path: Path | None = None) -> None:
    """Create the database file and the base schema if missing.

    The statements are idempotent (``IF NOT EXISTS``), so upgrading an existing
    v1 database only adds what is missing.
    """
    conn = connect(path)
    try:
        conn.executescript(_SCHEMA)
        # Backfill the replay registry for transactions created before v3.
        conn.execute(
            """
            INSERT OR IGNORE INTO processed_nonces (nonce, transaction_id, processed_at)
            SELECT nonce, id, created_at FROM transactions
            """
        )
        conn.execute(
            "INSERT INTO schema_meta (key, value) VALUES ('schema_version', ?) "
            "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (str(SCHEMA_VERSION),),
        )
    finally:
        conn.close()


def healthcheck() -> tuple[bool, str | None]:
    """Return (ok, error message) for the health endpoint."""
    try:
        conn = connect()
        try:
            row = conn.execute("SELECT value FROM schema_meta WHERE key = 'schema_version'").fetchone()
            if row is None:
                return False, "schema not initialised"
            return True, None
        finally:
            conn.close()
    except sqlite3.Error as exc:  # pragma: no cover - defensive
        return False, str(exc)
