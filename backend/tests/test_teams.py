import psycopg
import pytest

from tests.conftest import TEST_DB

KINGS = {"name": "Coastal Kings", "short_name": "CK", "home_ground": "Harbour Oval"}


def test_create_team(client):
    response = client.post("/api/teams", json=KINGS)
    assert response.status_code == 201
    assert response.json() == {"id": 1, **KINGS}
    assert client.get("/api/teams").json() == [{"id": 1, **KINGS}]


def test_create_team_removes_outer_spaces(client):
    response = client.post("/api/teams", json={"name": "  Coastal Kings ", "short_name": " CK ", "home_ground": " Harbour Oval "})
    assert response.json() == {"id": 1, **KINGS}


def test_home_ground_is_optional(client):
    response = client.post("/api/teams", json={"name": "Coastal Kings", "short_name": "CK"})
    assert response.status_code == 201
    assert response.json()["home_ground"] is None


def test_update_without_home_ground_clears_it(client):
    """PUT replaces the whole team, so a ground that is left out becomes null."""
    client.post("/api/teams", json=KINGS)
    client.put("/api/teams/1", json={"name": "Coastal Kings", "short_name": "CK"})
    assert client.get("/api/teams/1").json()["home_ground"] is None


@pytest.mark.parametrize("change", [{"name": "Other"}, {"short_name": "OT"}])
def test_duplicate_team_is_409(client, change):
    client.post("/api/teams", json=KINGS)
    response = client.post("/api/teams", json={**KINGS, **change})
    assert response.status_code == 409
    assert len(client.get("/api/teams").json()) == 1


@pytest.mark.parametrize("change", [{"name": "   "}, {"short_name": "C"}, {"short_name": "TOOLONG"},
                                    {"home_ground": ""}, {"home_ground": "   "}])
def test_invalid_team_is_422(client, change):
    assert client.post("/api/teams", json={**KINGS, **change}).status_code == 422


def test_players_of_new_team_and_missing_team(client):
    client.post("/api/teams", json=KINGS)
    assert client.get("/api/teams/1/players").json() == []
    assert client.get("/api/teams/999/players").status_code == 404


def test_update_team(client):
    client.post("/api/teams", json=KINGS)
    queens = {"name": "Coastal Queens", "short_name": "CQ", "home_ground": "Queens Park"}
    response = client.put("/api/teams/1", json=queens)
    assert response.status_code == 200
    assert response.json() == {"id": 1, **queens}
    assert client.get("/api/teams/1").json() == {"id": 1, **queens}


def test_update_to_invalid_team_is_422(client):
    client.post("/api/teams", json=KINGS)
    assert client.put("/api/teams/1", json={"name": "", "short_name": "X"}).status_code == 422


def test_update_to_taken_name_is_409(client):
    client.post("/api/teams", json=KINGS)
    client.post("/api/teams", json={"name": "Harbour Hawks", "short_name": "HH"})
    response = client.put("/api/teams/1", json={"name": "Harbour Hawks", "short_name": "CK"})
    assert response.status_code == 409
    assert client.get("/api/teams/1").json() == {"id": 1, **KINGS}


def test_delete_team(client):
    client.post("/api/teams", json=KINGS)
    response = client.delete("/api/teams/1")
    assert response.status_code == 204
    assert response.content == b""
    assert client.get("/api/teams/1").status_code == 404


@pytest.mark.parametrize("sql", [
    "INSERT INTO players (team_id, name, role) VALUES (1, 'Test Player', 'batter')",
    "INSERT INTO matches (team1_id, team2_id, venue, start_time) VALUES (1, 2, 'Test Ground', now())",
])
def test_delete_team_in_use_is_409(client, sql):
    client.post("/api/teams", json=KINGS)
    client.post("/api/teams", json={"name": "Harbour Hawks", "short_name": "HH"})
    with psycopg.connect(TEST_DB) as conn:
        conn.execute(sql)
    response = client.delete("/api/teams/1")
    assert response.status_code == 409
    assert response.json() == {"detail": "Team is in use"}
    assert client.get("/api/teams/1").status_code == 200


@pytest.mark.parametrize("method, path", [
    ("GET", "/api/teams/999"),
    ("PUT", "/api/teams/999"),
    ("DELETE", "/api/teams/999"),
    ("GET", "/api/teams/999/players"),
])
def test_missing_team_is_404(client, method, path):
    response = client.request(method, path, json=KINGS if method == "PUT" else None)
    assert response.status_code == 404
    assert response.json() == {"detail": "Team not found"}
