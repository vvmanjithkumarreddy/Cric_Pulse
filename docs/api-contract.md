# API contract

Base URL: `http://localhost:8000`. All responses are JSON.

## Authentication

There is one admin account, set in `.env`. There is no sign-up. Every GET is public. Routes marked **Admin only** need this header:

```
Authorization: Bearer <access_token>
```

Without a valid token they return `401` before anything else is checked: `{ "detail": "Not authenticated" }` when the header is missing, or `{ "detail": "Could not validate credentials" }` when the token is wrong, tampered with or expired. Every `401` has the header `WWW-Authenticate: Bearer`.

## GET /api/health (built)

Says whether the API process is running. It needs no token and does not touch the database, so it still answers while Postgres is down. Docker and the deploy workflow call it to check that a new version started.

- `200`: `{ "status": "ok" }`

## POST /api/auth/login (built)

Logs the admin in. The body is **form data** (`application/x-www-form-urlencoded`), not JSON, as the OAuth2 password flow requires:

```
username=admin&password=...
```

- `200` with a token that expires after `TOKEN_EXPIRE_MINUTES` (default 60):
  `{ "access_token": "eyJhbGciOi...", "token_type": "bearer" }`
- `401` for a wrong username or password, with the same message for both: `{ "detail": "Incorrect username or password" }`
- `422` if `username` or `password` is missing or empty, or the body is JSON.

## GET /api/auth/me (built, Admin only)

Checks whether a token is still valid.

- `200`: `{ "username": "admin" }`
- `401` as described under Authentication.

## GET /api/teams (built)

Returns all teams, ordered by name. Status `200`.

```json
[{ "id": 1, "name": "Banjara Hills Blazers", "short_name": "BHB", "home_ground": "LB Stadium, Basheerbagh" }]
```

## POST /api/teams (built, Admin only)

Creates a team. Request body:

```json
{ "name": "Coastal Kings", "short_name": "CK", "home_ground": "Harbour Oval" }
```

- `201` with the new team: `{ "id": 5, "name": "Coastal Kings", "short_name": "CK", "home_ground": "Harbour Oval" }`
- `409` if the name or short name is taken: `{ "detail": "Team name or short name already exists" }`
- `home_ground` is optional; left out or `null` means not known.
- `422` if `name` is empty, `short_name` is not 2 to 5 characters, or `home_ground` is empty or only spaces. Spaces around it are removed.

## GET /api/teams/{team_id} (built)

- `200` with one team, in the same shape as above.
- `404`: `{ "detail": "Team not found" }`

## PUT /api/teams/{team_id} (built, Admin only)

Replaces the name, short name and home ground. Same request body as POST. A `home_ground` that is left out becomes `null`.

- `200` with the updated team.
- `404`, `409` and `422` as above.

## DELETE /api/teams/{team_id} (built, Admin only)

- `204` with no body.
- `404`: `{ "detail": "Team not found" }`
- `409` if the team still has players or matches: `{ "detail": "Team is in use" }`

## GET /api/teams/{team_id}/players (built)

Returns the team's players, ordered by id. Status `200`.

```json
[{ "id": 1, "team_id": 1, "name": "Arjun Vale", "role": "batter", "date_of_birth": "1991-05-01", "birth_place": "Guntur", "country": "India" }]
```

- `date_of_birth` (`"YYYY-MM-DD"`), `birth_place` and `country` are `null` when not known.
- `role` is `batter`, `bowler`, `all_rounder` or `wicket_keeper`.
- `404` if the team does not exist: `{ "detail": "Team not found" }`
- `422` if `team_id` is not a number. FastAPI does this for you.

## POST /api/players (built, Admin only)

Creates a player. Request body:

```json
{ "team_id": 1, "name": "Ravi Kumar", "role": "batter", "date_of_birth": "1991-05-01", "birth_place": "Guntur", "country": "India" }
```

- `date_of_birth`, `birth_place` and `country` are optional; left out or `null` means not known.
- `201` with the new player: `{ "id": 45, "team_id": 1, "name": "Ravi Kumar", "role": "batter", "date_of_birth": "1991-05-01", "birth_place": "Guntur", "country": "India" }`
- `404` if the team does not exist: `{ "detail": "Team not found" }`
- `409` if the team already has a player with that name: `{ "detail": "Player already exists in this team" }`
- `422` if `name` is empty or only spaces, or `role` is not one of the four roles. Spaces around `name` are removed.
- `422` if `date_of_birth` is not a real date or is in the future (`"Value error, Player Date of Birth cannot be in the future"`), or `birth_place` or `country` is empty or only spaces. Spaces around both are removed.

## GET /api/players/{player_id} (built)

- `200` with one player, in the same shape as above.
- `404`: `{ "detail": "Player not found" }`

## GET /api/players/{player_id}/profile (built)

The player profile page: the player with their team, career batting, career bowling and the last 5 matches. Everything is calculated from `deliveries` with the SQL in `db/queries/player_batting_career.sql`, `player_bowling_career.sql` and `player_recent_matches.sql`. No token needed. Status `200`.

```json
{
  "player": {
    "id": 10, "name": "Zaid Ansari", "date_of_birth": "1998-03-14", "birth_place": "Warangal", "role": "bowler",
    "team": { "id": 1, "name": "Banjara Hills Blazers", "short_name": "BHB", "home_ground": "LB Stadium, Basheerbagh" },
    "country": "India", "age": 28
  },
  "batting": {
    "matches": 3, "innings": 3, "runs": 11, "balls": 12, "not_outs": 3,
    "highest": 9, "highest_not_out": true, "average": null, "strike_rate": 91.67,
    "fours": 1, "sixes": 0, "fifties": 0, "hundreds": 0
  },
  "bowling": {
    "matches": 3, "innings": 3, "overs": "8.0", "runs": 72, "wickets": 2,
    "best_wickets": 2, "best_runs": 29, "average": 36.0, "economy": 9.0
  },
  "recent": [
    {
      "match_id": 9, "start_time": "2026-12-08T14:00:00Z", "status": "completed", "opponent": "KPK",
      "runs": 0, "balls": 2, "out": false,
      "wickets": 0, "runs_conceded": 25, "overs": "3.0"
    }
  ]
}
```

- `age` is whole years, worked out from `date_of_birth` on each request (not stored): `null` when `date_of_birth` is `null`.
- A match or innings counts when the player batted (striker or non-striker on any ball) or bowled. Players who only fielded aren't counted, because playing XIs aren't stored. Live matches count.
- `average` (batting) is runs per dismissal: `null` until the player is out once. `average` (bowling) is runs per wicket: `null` with no wickets. `strike_rate` and `economy` are `null` with no balls.
- `highest`, `highest_not_out`, `best_wickets` and `best_runs` are `null` when the player hasn't batted or bowled. Best figures are the most wickets, then the fewest runs.
- A player with no balls at all still gets `200`: counts are `0`, `overs` is `"0.0"`, and `recent` is `[]`.
- `recent` is newest first, at most 5. In each item, `runs`, `balls` and `out` are `null` if the player didn't bat in that match; `wickets`, `runs_conceded` and `overs` are `null` if they didn't bowl.
- `404`: `{ "detail": "Player not found" }`
- `422` if `player_id` is not a number. FastAPI does this for you.

## PUT /api/players/{player_id} (built, Admin only)

Replaces the team, name, role, date of birth, birth place and country. Same request body as POST. A bio field left out becomes `null`, so send all three every time (the admin form does).

- `200` with the updated player.
- `404` if the player or the team does not exist, with the matching message. The player is checked first.
- `409` and `422` as for POST.

## DELETE /api/players/{player_id} (built, Admin only)

- `204` with no body.
- `404`: `{ "detail": "Player not found" }`
- `409` if the player appears in any delivery: `{ "detail": "Player is in use" }`

## GET /api/matches (built)

Returns matches ordered by `start_time`, earliest first. Status `200`.

Optional query parameter `status`: `upcoming`, `live` or `completed`. Example: `/api/matches?status=live`.

```json
[
  {
    "id": 11,
    "team1": { "id": 3, "name": "Gachibowli Gladiators", "short_name": "GBG", "home_ground": "Gachibowli Cricket Ground" },
    "team2": { "id": 6, "name": "Jubilee Hills Jaguars", "short_name": "JHJ", "home_ground": "Jubilee Hills Cricket Ground" },
    "venue": "Gachibowli Cricket Ground",
    "start_time": "2026-12-08T10:20:00Z",
    "overs_limit": 20,
    "status": "live",
    "result_text": null
  }
]
```

- `team1` and `team2` have the same shape as a team from `GET /api/teams`.
- `start_time` is an ISO 8601 date and time, including the time zone.
- `result_text` is `null` until the match is completed.
- `422` if `status` is not one of the three values.
- No scores here: they come from the scorecard endpoint.

## GET /api/matches/{match_id} (built)

One match, in the same shape as a list item, plus its innings ordered by `innings_number`. Status `200`.

```json
{
  "id": 1,
  "team1": { "id": 1, "name": "Banjara Hills Blazers", "short_name": "BHB", "home_ground": "LB Stadium, Basheerbagh" },
  "team2": { "id": 2, "name": "Charminar Chargers", "short_name": "CMC", "home_ground": "Quli Qutb Shah Stadium, Charminar" },
  "venue": "Rajiv Gandhi Stadium, Uppal",
  "start_time": "2026-12-06T11:00:00Z",
  "overs_limit": 20,
  "status": "completed",
  "result_text": "Charminar Chargers won by 8 wickets",
  "innings": [
    {
      "id": 1,
      "innings_number": 1,
      "batting_team": { "id": 1, "name": "Banjara Hills Blazers", "short_name": "BHB", "home_ground": "LB Stadium, Basheerbagh" },
      "bowling_team": {
        "id": 2,
        "name": "Charminar Chargers",
        "short_name": "CMC",
        "home_ground": "Quli Qutb Shah Stadium, Charminar"
      }
    },
    {
      "id": 2,
      "innings_number": 2,
      "batting_team": {
        "id": 2,
        "name": "Charminar Chargers",
        "short_name": "CMC",
        "home_ground": "Quli Qutb Shah Stadium, Charminar"
      },
      "bowling_team": { "id": 1, "name": "Banjara Hills Blazers", "short_name": "BHB", "home_ground": "LB Stadium, Basheerbagh" }
    }
  ]
}
```

- `innings` is `[]` for a match that has not started.
- `404`: `{ "detail": "Match not found" }`

## POST /api/matches (built, Admin only)

Creates a match. It always starts as `upcoming` with no result. Request body:

```json
{
  "team1_id": 1,
  "team2_id": 2,
  "venue": "Rajiv Gandhi Stadium, Uppal",
  "start_time": "2026-12-20T14:00:00+05:30",
  "overs_limit": 20
}
```

- `overs_limit` is optional and defaults to `20`.
- `201` with the new match, in the same shape as an item from `GET /api/matches`: `status` is `upcoming` and `result_text` is `null`. `start_time` comes back in UTC, ending in `Z`.
- `404` if either team does not exist: `{ "detail": "Team not found" }`
- `422` if:
  - `team1_id` and `team2_id` are the same
  - `venue` is empty or only spaces (spaces around it are removed)
  - `overs_limit` is not 1 to 50
  - `start_time` has no time zone, such as `"2026-12-20T14:00:00"`

The client cannot send `status` or `result_text` here. Use the status endpoint below.

## PUT /api/matches/{match_id} (built, Admin only)

Replaces a match's details. Same request body as POST, so `overs_limit` falls back to `20` if left out. Only an `upcoming` match can be edited: after it starts, changing the teams or overs would make the recorded balls wrong.

- `200` with the updated match.
- `404` if the match does not exist (`"Match not found"`) or a team does not exist (`"Team not found"`). The match is checked first.
- `409` if the match is `live` or `completed`: `{ "detail": "Only upcoming matches can be edited" }`
- `422` as for POST.

## PATCH /api/matches/{match_id}/status (built, Admin only)

Moves a match to the next stage. A match only moves forward, one step at a time: `upcoming` → `live` → `completed`.

Starting a match:

```json
{ "status": "live" }
```

Finishing a match:

```json
{ "status": "completed", "result_text": "Charminar Chargers won by 8 wickets" }
```

- `200` with the updated match.
- `404`: `{ "detail": "Match not found" }`
- `409` for any other change, including back to the same status: `{ "detail": "Cannot change status from completed to live" }`. The message names the current status and the requested one.
- `422` if:
  - `status` is not `live` or `completed`. A match cannot be moved back to `upcoming`.
  - `status` is `completed` and `result_text` is missing, empty or only spaces
  - `status` is `live` and `result_text` is sent

## DELETE /api/matches/{match_id} (built, Admin only)

Deletes a match that has not started.

- `204` with no body.
- `404`: `{ "detail": "Match not found" }`
- `409` if the match is `live` or `completed`: `{ "detail": "The match is live and cannot be deleted" }`. The message names the current status. This protects the recorded balls, which would otherwise be deleted with the match by `ON DELETE CASCADE`.

## POST /api/matches/{match_id}/innings (built, Admin only)

Starts the next innings of a live match. The client only says who bats. The server works out the rest: `innings_number` is `1` for the first innings and `2` for the second, and the bowling team is the match's other team. Request body:

```json
{ "batting_team_id": 3 }
```

- `201` with the new innings, in the same shape as an item of `innings` in `GET /api/matches/{match_id}`:

```json
{
  "id": 31,
  "innings_number": 1,
  "batting_team": { "id": 3, "name": "Gachibowli Gladiators", "short_name": "GBG", "home_ground": "Gachibowli Cricket Ground" },
  "bowling_team": { "id": 4, "name": "Secunderabad Sentinels", "short_name": "SCS", "home_ground": "Gymkhana Ground, Secunderabad" }
}
```

Errors, checked in this order:

- `404`: `{ "detail": "Match not found" }`
- `409` if the match is not live: `{ "detail": "The match is not live so cannot create innings" }`
- `422` if `batting_team_id` is missing or not a number.
- `422` if the team is not one of the match's two teams: `{ "detail": "The batting team is not playing in this match" }`. This request can never succeed for this match, whatever happens next, so it is a `422` and not a `409`.
- `409` if the match already has two innings: `{ "detail": "The match already has two innings" }`
- `409` if this team already batted in innings 1: `{ "detail": "The team has already batted in innings 1" }`

The server does not yet check that innings 1 is over before innings 2 starts. That comes with recording balls, which knows the overs and wickets.

## POST /api/innings/{innings_id}/deliveries (built, Admin only)

Records one ball. The client says who batted and bowled and what happened. The server works out where the ball goes: `seq`, `over_number` and `ball_number`. Request body:

```json
{
  "striker_id": 23,
  "non_striker_id": 24,
  "bowler_id": 34,
  "runs_batter": 4,
  "extra_type": null,
  "runs_extras": 0,
  "wicket_type": null,
  "player_out_id": null
}
```

- Only the three player ids are required. `runs_batter` and `runs_extras` default to `0`, and the other fields default to `null`.
- `extra_type` is `null` or one of `wide`, `no_ball`, `bye`, `leg_bye`.
- `wicket_type` is `null` or one of `bowled`, `caught`, `lbw`, `run_out`, `stumped`, `hit_wicket`.

How extras are recorded (the same rules the seed data and the scorecard queries use):

| Ball | `runs_batter` | `extra_type` | `runs_extras` |
|---|---|---|---|
| A four off the bat | 4 | `null` | 0 |
| A wide | 0 | `wide` | 1, or more if they also ran: a wide that goes for four byes is 5 |
| A no-ball hit for 6 | 6 | `no_ball` | 1 |
| 2 leg byes | 0 | `leg_bye` | 2 |

- `201` with the saved delivery:

```json
{
  "id": 1201,
  "innings_id": 23,
  "seq": 14,
  "over_number": 2,
  "ball_number": 1,
  "striker_id": 23,
  "non_striker_id": 24,
  "bowler_id": 34,
  "runs_batter": 4,
  "extra_type": null,
  "runs_extras": 0,
  "wicket_type": null,
  "player_out_id": null
}
```

How the server works out the position, from the innings' last delivery (the one with the highest `seq`):

| Last delivery | Next `seq` | Next `over_number` | Next `ball_number` |
|---|---|---|---|
| none (first ball of the innings) | 1 | 0 | 1 |
| a wide or no-ball | last + 1 | same | same: the ball is bowled again |
| a legal ball 6 | last + 1 | last + 1 | 1 |
| any other legal ball | last + 1 | same | last + 1 |

A legal ball is one with no extra, a bye or a leg bye. `over_number` starts at 0, so `over_number: 2, ball_number: 1` is shown as over 2.1.

`422` when the request makes no sense on its own (the schema checks these, with no database):

- `striker_id` and `non_striker_id` are the same
- `runs_batter` is not 0 to 6, or `runs_extras` is below 0
- `extra_type` is set but `runs_extras` is 0, or `extra_type` is `null` but `runs_extras` is above 0
- `runs_batter` is above 0 on a `wide`, `bye` or `leg_bye`. Only a no-ball can have runs off the bat as well.
- `wicket_type` is set without `player_out_id`, or `player_out_id` without `wicket_type`
- `player_out_id` is not the striker or the non-striker
- The wicket is not a `run_out` but `player_out_id` is not the striker. Only a run out can dismiss the non-striker.
- A wicket on a `no_ball` that is not a `run_out`, or on a `wide` that is not a `run_out` or `stumped`
- Runs on a wicket that is not a `run_out`: `runs_batter` must be 0, and `runs_extras` must be 0, or exactly 1 for a stumping off a wide

Errors that need the database, checked in this order:

- `404`: `{ "detail": "Innings not found" }`
- `409` if the match is not live: `{ "detail": "The match is not live so cannot record a ball" }`
- `409` if a later innings has started: `{ "detail": "Only the latest innings can be scored" }`
- `409` if the innings is over: `{ "detail": "The innings is over" }`. An innings is over when it has `overs_limit × 6` legal balls, or 10 wickets, or, in innings 2, more runs than innings 1.
- `422` if the striker or non-striker is not in the batting team: `{ "detail": "Batters must be from the batting team" }`
- `422` if the bowler is not in the bowling team: `{ "detail": "Bowler must be from the bowling team" }`
- `409` if the striker or non-striker was already out earlier in this innings: `{ "detail": "A batter in this delivery is already out" }`

Not checked, to keep this project small: a bowler bowling two overs in a row, the maximum overs per bowler, and which batter is on strike. The admin scoring panel keeps track of the strike.

## GET /api/innings/{innings_id}/deliveries (built)

Every ball of one innings, ordered by `seq`, each in the same shape as the `201` response above. Status `200`. The scoring panel uses it to pick up where it left off after a page reload, and it can later show ball-by-ball commentary.

- `[]` for an innings with no balls yet.
- `404`: `{ "detail": "Innings not found" }`

## DELETE /api/innings/{innings_id}/deliveries/last (built, Admin only)

Undoes the last ball: deletes the delivery with the highest `seq`. The totals correct themselves, because they are always calculated from `deliveries`.

- `204` with no body.
- `404`: `{ "detail": "Innings not found" }`
- `409` if the match is not live: `{ "detail": "The match is not live so cannot undo a ball" }`
- `409` if the innings has no balls: `{ "detail": "This innings has no deliveries" }`

## GET /api/innings/{innings_id}/scorecard (built)

The total, batting card and bowling card for one innings. Status `200`. Calculated from `deliveries` with the three queries in `db/queries/`.

```json
{
  "innings_id": 2,
  "total": {
    "runs": 49,
    "wickets": 2,
    "overs": "4.1",
    "extras": 8,
    "wides": 3,
    "no_balls": 1,
    "byes": 3,
    "leg_byes": 1
  },
  "batting": [
    {
      "player_id": 12,
      "name": "Aditya Crane",
      "runs": 14,
      "balls": 10,
      "fours": 0,
      "sixes": 1,
      "strike_rate": 140.0,
      "how_out": "not out",
      "out_to_bowler": null
    },
    {
      "player_id": 13,
      "name": "Ben Mistry",
      "runs": 17,
      "balls": 9,
      "fours": 3,
      "sixes": 0,
      "strike_rate": 188.89,
      "how_out": "bowled",
      "out_to_bowler": "Omar Reed"
    }
  ],
  "bowling": [
    {
      "player_id": 11,
      "name": "Jay Whitlock",
      "overs": "1.0",
      "maidens": 0,
      "runs": 8,
      "wickets": 1,
      "economy": 8.0,
      "wides": 1,
      "no_balls": 1
    }
  ]
}
```

- `overs` is a string such as `"4.1"`, meaning 4 overs and 1 ball. It is not a decimal number.
- `batting` is in batting order and `bowling` is in the order the bowlers first bowled.
- `how_out` is `not out` or a wicket type: `bowled`, `caught`, `lbw`, `run_out`, `stumped` or `hit_wicket`.
- `out_to_bowler` is `null` for `not out` and `run_out`.
- `strike_rate` is `null` for a batter who faced no balls. `economy` is `null` for a bowler with no legal balls.
- An innings with no deliveries returns zeros in `total` and empty `batting` and `bowling` lists.
- `404`: `{ "detail": "Innings not found" }`
