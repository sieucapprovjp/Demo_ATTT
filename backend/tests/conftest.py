"""Pytest configuration and shared fixtures.

The database path is redirected to a temporary directory *before* the
application package is imported, so tests never touch the real database.
"""

from __future__ import annotations

import os
import tempfile
from contextlib import closing
from pathlib import Path

import pytest

TEST_DATA_DIR = Path(tempfile.mkdtemp(prefix="psl-tests-"))
os.environ["PSL_DATABASE_PATH"] = str(TEST_DATA_DIR / "test.db")
# Fixed HMAC key for deterministic tests; set before the app package is imported.
TEST_HMAC_SECRET = "psl-test-hmac-secret-do-not-use-in-production-2026"
os.environ["PSL_HMAC_SECRET"] = TEST_HMAC_SECRET


@pytest.fixture()
def client():
    """FastAPI test client with the app lifespan (and DB init) running."""
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def empty_transactions():
    """Start each test from an empty transactions table."""
    from app.db import connect, init_db

    init_db()
    with closing(connect()) as conn:
        conn.execute("DELETE FROM security_events")
        conn.execute("DELETE FROM processed_nonces")
        conn.execute("DELETE FROM transactions")
    yield
