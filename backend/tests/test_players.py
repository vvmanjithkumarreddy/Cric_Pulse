import pytest

RAVI = {"team_id": 1, "name": "Ravi Kumar", "role": "batter"}


@pytest.fixture
def team_client(client):
    """A client whose database already has two teams, with ids 1 and 2."""
    client.post("/api/teams", json={"name": "Coastal Kings", "short_name": "CK"})
    client.post("/api/teams", json={"name": "Harbour Hawks", "short_name": "HH"})
    return client


def test_create_player(team_client):
    response = team_client.post("/api/players", json=RAVI)
    assert response.status_code == 201
    assert response.json() == {"id": 1, **RAVI}
    assert team_client.get("/api/teams/1/players").json() == [{"id": 1, **RAVI}]


def test_create_player_in_missing_team_is_404(team_client):
    response = team_client.post("/api/players", json={**RAVI, "team_id": 999})
    assert response.status_code == 404
    assert response.json() == {"detail": "Team not found"}


def test_duplicate_player_in_same_team_is_409(team_client):
    team_client.post("/api/players", json=RAVI)
    response = team_client.post("/api/players", json=RAVI)
    assert response.status_code == 409
    assert response.json() == {"detail": "Player already exists in this team"}


def test_same_player_name_in_another_team_is_allowed(team_client):
    team_client.post("/api/players", json=RAVI)
    assert team_client.post("/api/players", json={**RAVI, "team_id": 2}).status_code == 201


@pytest.mark.parametrize("change", [{"name": "  "}, {"role": "captain"}])
def test_invalid_player_is_422(team_client, change):
    assert team_client.post("/api/players", json={**RAVI, **change}).status_code == 422
