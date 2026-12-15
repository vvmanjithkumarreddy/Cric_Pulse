import os
from pathlib import Path

# Must be set before the app is imported. It takes priority over .env,
# so tests never touch the real cricbuzz database.
TEST_DB = "postgresql://cricket_dev@localhost:5432/cricbuzz_test"
os.environ["DATABASE_URL"] = TEST_DB.replace("postgresql://", "postgresql+psycopg://")
os.environ["SQL_ECHO"] = "false"

import psycopg
import pytest
from fastapi.testclient import TestClient
from app.security import require_admin

from app.main import app

SCHEMA = Path(__file__).resolve().parents[2] / "db" / "schema.sql"
TABLES = "deliveries, innings, matches, players, teams"


@pytest.fixture(scope="session", autouse=True)
def build_tables():
    with psycopg.connect(TEST_DB) as conn:
        conn.execute(f"DROP TABLE IF EXISTS {TABLES} CASCADE")
        conn.execute(SCHEMA.read_text())


@pytest.fixture
def client():
    """A test client that starts with empty tables."""
    with psycopg.connect(TEST_DB) as conn:
        conn.execute(f"TRUNCATE {TABLES} RESTART IDENTITY CASCADE")
    app.dependency_overrides[require_admin] = lambda: "admin"
    return TestClient(app)
