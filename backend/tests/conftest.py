import os
from pathlib import Path

# Must be set before the app is imported. It takes priority over .env,
# so tests never touch the real cricbuzz database.
TEST_DB = "postgresql://cricket_dev@localhost:5432/cricbuzz_test"
os.environ["DATABASE_URL"] = TEST_DB.replace("postgresql://", "postgresql+psycopg://")
os.environ["SQL_ECHO"] = "false"

import psycopg
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from app.security import require_admin

from app.main import app

ALEMBIC_INI = Path(__file__).resolve().parents[1] / "alembic.ini"
TABLES = "deliveries, innings, matches, players, teams"


@pytest.fixture(scope="session", autouse=True)
def build_tables():
    """Drop everything, then build the tables the way production does: alembic upgrade head."""
    with psycopg.connect(TEST_DB) as conn:
        # alembic_version goes too, or Alembic would think the revisions are already applied.
        conn.execute(f"DROP TABLE IF EXISTS {TABLES}, alembic_version CASCADE")
    # migrations/env.py reads DATABASE_URL from settings, which is the test database (set above).
    command.upgrade(Config(ALEMBIC_INI), "head")


@pytest.fixture
def client():
    """A test client that starts with empty tables."""
    with psycopg.connect(TEST_DB) as conn:
        conn.execute(f"TRUNCATE {TABLES} RESTART IDENTITY CASCADE")
    app.dependency_overrides[require_admin] = lambda: "admin"
    return TestClient(app)
