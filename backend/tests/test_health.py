"""Phase 0 smoke tests: application boots and the database is reachable."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client():
    with TestClient(app) as test_client:
        yield test_client


def test_health_endpoint_reports_ok(client):
    response = client.get("/api/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == {"ok": True, "error": None}


def test_database_file_is_created(tmp_path):
    from app.db import init_db

    db_file = tmp_path / "nested" / "lab.db"
    init_db(db_file)

    assert db_file.exists()


def test_health_exposes_no_secret_material(client):
    body = client.get("/api/health").json()
    serialised = str(body).lower()

    assert "secret" not in serialised
    assert "hmac" not in serialised
