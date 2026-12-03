# API contract

Base URL: `http://localhost:8000`. All responses are JSON.

## GET /api/teams (built)

Returns all teams, ordered by name. Status `200`.

```json
[{ "id": 4, "name": "Desert Falcons", "short_name": "DF" }]
```

## GET /api/teams/{team_id}/players (built)

Returns the team's players, ordered by id. Status `200`.

```json
[{ "id": 1, "team_id": 1, "name": "Arjun Vale", "role": "batter" }]
```

- `role` is `batter`, `bowler`, `all_rounder` or `wicket_keeper`.
- `404` if the team does not exist: `{ "detail": "Team not found" }`
- `422` if `team_id` is not a number. FastAPI does this for you.
