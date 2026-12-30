from datetime import date, timedelta

import pytest

RAVI = {"team_id": 1, "name": "Ravi Kumar", "role": "batter"}
# What the API returns for a player created without bio details: both are null.
NO_BIO = {"date_of_birth": None, "birth_place": None, "country": None}


@pytest.fixture
def team_client(client):
    """A client whose database already has two teams, with ids 1 and 2."""
    client.post("/api/teams", json={"name": "Coastal Kings", "short_name": "CK"})
    client.post("/api/teams", json={"name": "Harbour Hawks", "short_name": "HH"})
    return client


def test_create_player(team_client):
    response = team_client.post("/api/players", json=RAVI)
    assert response.status_code == 201
    assert response.json() == {"id": 1, **RAVI, **NO_BIO}
    assert team_client.get("/api/teams/1/players").json() == [{"id": 1, **RAVI, **NO_BIO}]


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


# ---------- Bio details: date_of_birth, birth_place, country, age ----------

def years_before(day, years):
    """The same day and month, `years` earlier. 29 February becomes 28 February in a non-leap year."""
    try:
        return day.replace(year=day.year - years)
    except ValueError:
        return day.replace(year=day.year - years, day=28)


def test_create_player_with_bio(team_client):
    body = {**RAVI, "date_of_birth": "1991-05-01", "birth_place": "  Guntur  ", "country": "  India  "}
    response = team_client.post("/api/players", json=body)
    assert response.status_code == 201
    # Spaces are trimmed by str_strip_whitespace; the date comes back as ISO text.
    assert response.json() == {
        "id": 1, **RAVI, "date_of_birth": "1991-05-01", "birth_place": "Guntur", "country": "India",
    }
    assert team_client.get("/api/players/1").json() == response.json()


def test_date_of_birth_in_future_is_422(team_client):
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    response = team_client.post("/api/players", json={**RAVI, "date_of_birth": tomorrow})
    assert response.status_code == 422
    assert "cannot be in the future" in response.json()["detail"][0]["msg"]
    # Today itself is allowed (not in the future).
    today = date.today().isoformat()
    assert team_client.post("/api/players", json={**RAVI, "date_of_birth": today}).status_code == 201


@pytest.mark.parametrize("change", [
    {"birth_place": "   "},           # blank after trimming
    {"country": "   "},
    {"date_of_birth": "not-a-date"},
    {"date_of_birth": "1991-02-30"},  # no such day
])
def test_invalid_bio_is_422(team_client, change):
    assert team_client.post("/api/players", json={**RAVI, **change}).status_code == 422


def test_put_sets_and_clears_bio(team_client):
    team_client.post("/api/players", json=RAVI)
    with_bio = {**RAVI, "date_of_birth": "2000-01-15", "birth_place": "Warangal", "country": "India"}
    response = team_client.put("/api/players/1", json=with_bio)
    assert response.status_code == 200
    assert response.json() == {"id": 1, **with_bio}
    # PUT replaces the whole player: leaving the bio fields out sets them back to null.
    # That is why the admin form always sends all of them.
    assert team_client.put("/api/players/1", json=RAVI).json() == {"id": 1, **RAVI, **NO_BIO}
    assert team_client.get("/api/players/1").json() == {"id": 1, **RAVI, **NO_BIO}


@pytest.mark.parametrize("birthday, age", [
    (years_before(date.today() + timedelta(days=1), 20), 19),   # 20th birthday is tomorrow
    (years_before(date.today(), 20), 20),                      # 20th birthday is today
    (years_before(date.today() - timedelta(days=1), 20), 20),  # 20th birthday was yesterday
])
def test_profile_shows_bio_and_age(team_client, birthday, age):
    bio = {"date_of_birth": birthday.isoformat(), "birth_place": "Guntur", "country": "India"}
    team_client.post("/api/players", json={**RAVI, **bio})
    player = team_client.get("/api/players/1/profile").json()["player"]
    assert player["date_of_birth"] == birthday.isoformat()
    assert player["birth_place"] == "Guntur"
    assert player["country"] == "India"
    assert player["age"] == age


# ---------- GET /api/players/{player_id}/profile ----------

def test_profile_of_missing_player_is_404(client):
    response = client.get("/api/players/999/profile")
    assert response.status_code == 404
    assert response.json() == {"detail": "Player not found"}


def test_profile_of_player_with_no_balls(team_client):
    # The career queries still return one row: counts are 0 and the rest is null.
    team_client.post("/api/players", json=RAVI)
    response = team_client.get("/api/players/1/profile")
    assert response.status_code == 200
    assert response.json() == {
        # No team_id here: response_model only keeps the fields PlayerWithTeam declares.
        "player": {
            "id": 1, "name": "Ravi Kumar", "role": "batter", **NO_BIO, "age": None,
            "team": {"id": 1, "name": "Coastal Kings", "short_name": "CK", "home_ground": None},
        },
        "batting": {
            "matches": 0, "innings": 0, "runs": 0, "balls": 0, "not_outs": 0,
            "highest": None, "highest_not_out": None, "average": None, "strike_rate": None,
            "fours": 0, "sixes": 0, "fifties": 0, "hundreds": 0,
        },
        "bowling": {
            "matches": 0, "innings": 0, "overs": "0.0", "runs": 0, "wickets": 0,
            "best_wickets": None, "best_runs": None, "average": None, "economy": None,
        },
        "recent": [],
    }


@pytest.fixture
def scored_client(team_client):
    """One live match, CK bat. Ravi (1) faces 4 balls with Sam (2) at the other end,
    bowled by Omar (3) of HH: a four, a six, a wide, then Ravi is bowled."""
    team_client.post("/api/players", json=RAVI)
    team_client.post("/api/players", json={"team_id": 1, "name": "Sam Joseph", "role": "batter"})
    team_client.post("/api/players", json={"team_id": 2, "name": "Omar Shaikh", "role": "bowler"})
    team_client.post("/api/matches", json={
        "team1_id": 1, "team2_id": 2, "venue": "Harbour Ground",
        "start_time": "2026-12-20T14:00:00+05:30",
    })
    team_client.patch("/api/matches/1/status", json={"status": "live"})
    team_client.post("/api/matches/1/innings", json={"batting_team_id": 1})
    ball = {"striker_id": 1, "non_striker_id": 2, "bowler_id": 3}
    for extra in [
        {"runs_batter": 4},
        {"runs_batter": 6},
        {"extra_type": "wide", "runs_extras": 1},
        {"wicket_type": "bowled", "player_out_id": 1},
    ]:
        assert team_client.post("/api/innings/1/deliveries", json={**ball, **extra}).status_code == 201
    return team_client


def test_profile_batting_and_recent_for_batter(scored_client):
    body = scored_client.get("/api/players/1/profile").json()
    # 3 balls faced, because a wide is not a ball faced. Strike rate 10 * 100 / 3.
    assert body["batting"] == {
        "matches": 1, "innings": 1, "runs": 10, "balls": 3, "not_outs": 0,
        "highest": 10, "highest_not_out": False, "average": 10.0, "strike_rate": 333.33,
        "fours": 1, "sixes": 1, "fifties": 0, "hundreds": 0,
    }
    assert body["bowling"]["matches"] == 0
    # He batted but didn't bowl, so the bowling columns of the match are null.
    assert body["recent"] == [{
        "match_id": 1, "start_time": "2026-12-20T08:30:00Z", "status": "live", "opponent": "HH",
        "runs": 10, "balls": 3, "out": True,
        "wickets": None, "runs_conceded": None, "overs": None,
    }]


def test_non_striker_who_never_faced_has_an_innings_not_out(scored_client):
    batting = scored_client.get("/api/players/2/profile").json()["batting"]
    assert batting["innings"] == 1
    assert batting["not_outs"] == 1
    assert (batting["highest"], batting["highest_not_out"]) == (0, True)
    # Never out, so no average. No balls faced, so no strike rate.
    assert (batting["average"], batting["strike_rate"]) == (None, None)


def test_profile_bowling_and_recent_for_bowler(scored_client):
    body = scored_client.get("/api/players/3/profile").json()
    # 3 legal balls ("0.3" overs), 11 runs conceded including the wide. Economy 11 * 6 / 3.
    assert body["bowling"] == {
        "matches": 1, "innings": 1, "overs": "0.3", "runs": 11, "wickets": 1,
        "best_wickets": 1, "best_runs": 11, "average": 11.0, "economy": 22.0,
    }
    assert body["batting"]["innings"] == 0
    # He bowled but didn't bat, so the batting columns of the match are null.
    assert body["recent"] == [{
        "match_id": 1, "start_time": "2026-12-20T08:30:00Z", "status": "live", "opponent": "CK",
        "runs": None, "balls": None, "out": None,
        "wickets": 1, "runs_conceded": 11, "overs": "0.3",
    }]
