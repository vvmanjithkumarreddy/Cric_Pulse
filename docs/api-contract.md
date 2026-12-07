# API contract

Base URL: `http://localhost:8000`. All responses are JSON.

## GET /api/teams (built)

Returns all teams, ordered by name. Status `200`.

```json
[{ "id": 4, "name": "Desert Falcons", "short_name": "DF" }]
```

## POST /api/teams (built)

Creates a team. Request body:

```json
{ "name": "Coastal Kings", "short_name": "CK" }
```

- `201` with the new team: `{ "id": 5, "name": "Coastal Kings", "short_name": "CK" }`
- `409` if the name or short name is taken: `{ "detail": "Team name or short name already exists" }`
- `422` if `name` is empty or `short_name` is not 2 to 5 characters.

## GET /api/teams/{team_id} (built)

- `200` with one team, in the same shape as above.
- `404`: `{ "detail": "Team not found" }`

## PUT /api/teams/{team_id} (built)

Replaces the name and short name. Same request body as POST.

- `200` with the updated team.
- `404`, `409` and `422` as above.

## DELETE /api/teams/{team_id} (built)

- `204` with no body.
- `404`: `{ "detail": "Team not found" }`
- `409` if the team still has players or matches: `{ "detail": "Team is in use" }`

## GET /api/teams/{team_id}/players (built)

Returns the team's players, ordered by id. Status `200`.

```json
[{ "id": 1, "team_id": 1, "name": "Arjun Vale", "role": "batter" }]
```

- `role` is `batter`, `bowler`, `all_rounder` or `wicket_keeper`.
- `404` if the team does not exist: `{ "detail": "Team not found" }`
- `422` if `team_id` is not a number. FastAPI does this for you.

## POST /api/players (built)

Creates a player. Request body:

```json
{ "team_id": 1, "name": "Ravi Kumar", "role": "batter" }
```

- `201` with the new player: `{ "id": 45, "team_id": 1, "name": "Ravi Kumar", "role": "batter" }`
- `404` if the team does not exist: `{ "detail": "Team not found" }`
- `409` if the team already has a player with that name: `{ "detail": "Player already exists in this team" }`
- `422` if `name` is empty or only spaces, or `role` is not one of the four roles. Spaces around `name` are removed.

## GET /api/players/{player_id} (built)

- `200` with one player, in the same shape as above.
- `404`: `{ "detail": "Player not found" }`

## PUT /api/players/{player_id} (built)

Replaces the team, name and role. Same request body as POST.

- `200` with the updated player.
- `404` if the player or the team does not exist, with the matching message. The player is checked first.
- `409` and `422` as for POST.

## DELETE /api/players/{player_id} (built)

- `204` with no body.
- `404`: `{ "detail": "Player not found" }`
- `409` if the player appears in any delivery: `{ "detail": "Player is in use" }`
