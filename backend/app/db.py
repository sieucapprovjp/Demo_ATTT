"""SQLite access layer.

The project uses the standard library ``sqlite3`` driver on purpose: the
educational goal is to keep the storage layer small and transparent.

One connection is created per unit of work and always closed by the caller
(``with closing(connect()) as conn``). Tables for transactions and security
events are added in Phase 2.
"""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from collections.abc import Iterator
from pathlib import Path

from .config import settings

SCHEMA_VERSION = 1

_SCHEMA = """
CREATE TABLE IF NOT EXISTS schema_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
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
    """Create the database file and the base schema if missing."""
    conn = connect(path)
    try:
        conn.executescript(_SCHEMA)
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
