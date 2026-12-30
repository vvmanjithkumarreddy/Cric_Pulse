# Deployment progress (Docker, EC2, GitHub Actions)

Last updated: 2026-12-30. **Production uses AWS RDS (since 2026-12-29, PR #12), and Alembic migrations run on it during each deploy (since 2026-12-30, PR #15, `sha-744a402`). Current work: `players.country`, revision `0003`, built and tested but not committed yet.** The site is live at https://cricpulse.duckdns.org. Deploys are automated with an approval gate: a merge to `main` runs CD, `build-and-push` → `deploy` waits for the user's approval → `deploy.sh` on the server. PRs #1–#15 merged. Next: step 13 (rollback drill).

This file is for picking up work in a new Claude Code session. Read it first, then continue from **Next step**.

## Goal and scope

Deploy CricPulse to AWS EC2 the way the user's startup does it, following **"CI/CD Pipeline: End-to-End Guide" v1.0**, the PDF the user shared on 2026-12-18. **Target: live within 1–2 days (by 2026-12-20).**

The pipeline: feature branch → PR → CI → merge to protected `main` → CD builds the image and pushes it to **ghcr.io** with a `sha-xxxxxxx` tag → the deploy job SSHes into EC2 and runs `./deploy.sh sha-xxxxxxx` → the server pulls the image, restarts, health-checks, and rolls back if the check fails.

**Scope (user, 2026-12-18): the guide is a reference, not a script. Follow most of it, sized for this project, and get deployed first; extra security comes later if needed.** Don't propose extra services or tools (S3/CloudFront, OIDC, Kubernetes, a second image, etc.). Anything not in "Must do" waits until after go-live, and only if the user asks.

Decisions (2026-12-18):

| Topic | Decision |
|---|---|
| Database | **Changed by the user 2026-12-29: production moves to AWS RDS for PostgreSQL.** Switched 2026-12-29: instance `cricpulse-db`, database `cricpulse`, user `cricket_dev`. The old `cricpulse_pgdata` volume is kept on EC2 for now. Local development and the tests don't change. |
| Frontend | **FastAPI serves `frontend/` from the same image** (`StaticFiles`). One app container, the same shape as the guide. One image tag covers API and frontend, so rollback covers both. `api.js` already uses `""` as the API base off port 5500, so no CORS is needed. |
| Image | `ghcr.io/vvmanjithkumarreddy/cric_pulse` (**lowercase**; the repo name `Cric_Pulse` isn't). Make the package **public** (the repo is public and the image has no secrets), so the server needs no ghcr login or PAT. |
| Server layout | `/opt/cricpulse/` owned by a new `deploy` user (docker group, no sudo): `docker-compose.yml`, `deploy.sh`, `.env`, `.current_tag`, `.previous_tag`, `db/schema.sql`, `db/seed.sql`. No git clone; `/srv/cricpulse` is removed after the first deploy works. |
| SSH from GitHub | The guide's way (§9.5): the deploy job SSHes in as `deploy`. Secrets in a GitHub Environment `production`. Port 22 must be opened to `0.0.0.0/0` in the security group (step 12), because GitHub's runners use changing IPs. Login stays key-only (the Ubuntu EC2 default). |
| Security | **Deploy first, extra hardening later** (user, 2026-12-18). Keep what exists: AWS security group, key-only SSH, containers bound to `127.0.0.1`, `.env` `chmod 600`, non-root container user, plus nginx `server_tokens off`, login `limit_req` and HTTPS. No ufw, no fail2ban for now. |
| Ports | api `127.0.0.1:8001:8000`; host nginx proxies everything to 8001. Health URL `http://127.0.0.1:8001/api/health`. |
| Health check in the container | `python:3.12-slim` has no `wget`/`curl`, so use `python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"` |
| Branch protection | Keep 0 approvals (solo). Keep CI job names `test` and `docker` (they are the required checks). |

Setup: repo https://github.com/vvmanjithkumarreddy/Cric_Pulse (public). EC2 Ubuntu 24.04, t3.micro (amd64), Elastic IP **54.206.1.7**, **cricpulse.duckdns.org**, `ssh cricpulse` from the Mac. Docker Desktop on the Mac; no `gh` CLI.

## How to work with the user

- This is their first end-to-end project and their first deployment. They want to learn so they can do it alone next time, and do it the company's way.
- **They write the files** (Dockerfile, compose files, workflows, `deploy.sh`, nginx config). Claude explains each section first, then reviews and tests what they wrote.
- Keep explanations short and clear. When something needs changing, give numbered, exact before/after edits. Tables and small diagrams work well. **Never use analogies** (user, 2026-12-17: they dislike them). Explain the real thing directly.
- When a step comes from the guide, say which section (e.g. "guide §9.2"), so they can read along in the PDF.
- `docs/` stays in git.
- Commit only when the user asks.

### How to guide (user feedback, 2026-12-16 and 2026-12-17)

The first full explanation for compose, with a table of all the keys and the whole skeleton at once, **overwhelmed the user**. What works instead:

- One **small piece** at a time: a short plain-English explanation, the exact lines to type, then "say done". Check the file, confirm, then give the next piece.
- Split anything with more than about 3 blanks into sub-pieces (as with 6a/6b/6c in compose).
- Give the big picture in plain words when asked: Dockerfile = recipe for one image; compose = start the app container and the Postgres container together and connect them.
- Explain any command before asking them to run it. They asked what `secrets.token_hex(16)` does: random, and hex so it is safe inside the `DATABASE_URL`.
- Don't read `.env` values. Validate with commands that don't print secrets, e.g. `docker compose config --quiet`. To check `DB_PASSWORD` without printing it:
  `awk '/^DB_PASSWORD=/{v=substr($0,13); print "length:", length(v), (v ~ /^[0-9a-f]+$/ ? "hex-only" : "NOT hex-only")}' .env`
  (should print `length: 32 hex-only`; it did on 2026-12-16).


## Feature work: player profile (branch `feature/player-profile`, 2026-12-20)

A new page, `player.html`: a player with their team, career batting, career bowling and their last 5 matches, all calculated from `deliveries`. **Merged and live 2026-12-20** (PR #9, `f068270`, deployed by the CD deploy job after the user's approval).

| Part | Who | Status |
|---|---|---|
| SQL: `db/queries/player_batting_career.sql`, `player_bowling_career.sql`, `player_recent_matches.sql` | Claude | ✅ |
| Contract: `GET /api/players/{player_id}/profile` in `docs/api-contract.md`, marked **(built)** | Claude | ✅ |
| Schemas in `backend/app/schemas.py`: `BattingCareer`, `BowlingCareer`, `RecentMatch`, `PlayerWithTeam` (nests `TeamRead`), `PlayerProfile` (`recent: list[RecentMatch]`) | user | ✅ |
| Endpoint `show_player_profile` in `backend/app/routers/players.py`: the 3 SQL files loaded once with `text()`, `db.get(Player, ...)` + 404 first, `.one()` for the two career queries, `.all()` for recent | user | ✅ |
| Tests: 5 profile tests + `scored_client` fixture in `backend/tests/test_players.py` (4 balls: a four, a six, a wide, bowled). Suite: **31 passed** | Claude | ✅ |
| Frontend: `frontend/player.html`, `js/player.js`, `getPlayerProfile` in `js/api.js`, `playerLink` in `js/cricket.js`, player links from `teams.js` and `match.js`, styles in `style.css` | Claude | ✅ written |

Checked on the real `cricbuzz` data with FastAPI's TestClient: player 10 matches the contract example field for field; ids 1–99 give only 200 or 404; `9999` → 404 `Player not found`; `abc` → 422.

**Next for this feature:**
1. ✅ The user opened a player page in the browser (2026-12-20). Card headings renamed at their request to "Batting Career Summary" and "Bowling Career Summary" ("Recent matches" unchanged).
2. ✅ Committed (`27d568b`), PR #9 merged, deployed by CD with approval (2026-12-20). Checked live: `/player.html` 200, `/api/players/10/profile` 200, admin sidebar present.
3. Optional cleanup in `schemas.py`: `model_config = ConfigDict(from_attributes=True)` on `PlayerProfile` isn't needed (it's built from a dict, not an ORM object). Harmless.

### Future task: player bio details (planned 2026-12-20, maybe 2026-12-21)

The user wants the top of the player page to show: full name, date of birth with age, birth place, role, team; then the Batting Career Summary, Bowling Career Summary and Recent matches cards (unchanged). Role and team are already shown; the 3 SQL files don't change. Estimate: **2–3 hours** in total.

**Decided 2026-12-21:** keep `players.name` as the full name (no `full_name` column); only `date_of_birth` + `birth_place` (no batting/bowling style); made-up plausible values for the 88 seeded players (born 1990–2006, Telangana/nearby towns, `bio_rng = Random(1221)` in `generate_seed.py`, separate from the match RNG so matches are unchanged).
**SQL drafted 2026-12-21, waiting for the user's review:** `db/schema.sql` (2 nullable columns + CHECKs), `db/generate_seed.py` → `db/seed.sql` (only the players rows changed), and `db/migrations/2026-12-21_player_bio.sql` (`ALTER ... IF NOT EXISTS` + `UPDATE` ids 1–88, for local `cricbuzz` and production; `cricbuzz_test` is rebuilt from `schema.sql` by conftest). **Applied to local `cricbuzz` 2026-12-21** (88/88 rows filled; re-run is a no-op; blank birth_place rejected by the CHECK; pytest 31 passed). Production: applied (the live API returned the bio fields on 2026-12-29). Age test case: player 34 Joel D'Souza, born 2006-12-25, is 19 until 2026-12-25 (birthday not reached yet this year).

**Player page header built 2026-12-21 (Claude, frontend only):** the user's order is name (h1), then a `<dl class="profile-details">`: Born "1 May 1991 (35 years)", Birth place, Role, Team (link), then the Batting, Bowling and Recent matches cards. `js/player.js` reads `player.date_of_birth`, `player.age`, `player.birth_place` from `GET /api/players/{id}/profile` → **the backend must use exactly these names in `PlayerWithTeam`**. Missing or null values show "Not known", so the page already works before the backend part.

**Backend done 2026-12-21 (user), reviewed:** `Player` model fields, `PlayerCreate` (optional, `check_dob` field validator), `PlayerRead`, `PlayerWithTeam` with `age` as `@computed_field`, router create/update. **Claude:** 9 new tests + 2 updated in `tests/test_players.py` (pytest 40 passed), admin player form has Date of birth + Birth place (always sent, empty → null), `api-contract.md` updated. **Left:** the user checks the pages in the browser; then branch/commit/PR when asked; on production run `db/migrations/2026-12-21_player_bio.sql` **before** approving the deploy.

| Part | Who |
|---|---|
| `ALTER TABLE players ADD date_of_birth date, ADD birth_place text` (nullable, because 88 rows exist) + seed data: draft → user reviews → apply to `cricbuzz` and `cricbuzz_test`, save in `schema.sql` / `seed.sql` | Claude drafts, user reviews |
| `models.py` `Player`: 2 new `Mapped[... \| None]` fields | user |
| `schemas.py`: new fields in `PlayerCreate` (validate: date of birth not in the future), `PlayerRead`, `PlayerWithTeam`; **age** as a Pydantic `@computed_field` on `PlayerWithTeam` (new concept: explain and give hints) | user |
| `routers/players.py`: `create_player` and `update_player` copy fields one by one, so each needs 2 more lines. `show_player_profile` needs no change. Gotcha: PUT reuses `PlayerCreate`, so a client that leaves out the optional fields sets them to NULL; the admin form must always send them | user |
| Tests (new fields, future date of birth → 422, age, PUT keeps the fields), admin player form fields, details block on `player.html`, `api-contract.md` | Claude |
| **Production:** run the same `ALTER TABLE` by hand on the EC2 Postgres **before** deploying the new image (initdb only runs on an empty volume). Never `down -v` | together |

**Frontend UI changes (2026-12-20, Claude, uncommitted on the same branch):** the "Admin" nav link is gone from all 7 pages; a round account icon (`a.account`, inline SVG) sits at the far right of the header and opens `admin.html`, which redirects to `login.html` when there's no token.
Admin page split into sections: a left menu (`nav.admin-side`) with Teams / Players / Matches; one `#panel-…` shown at a time, chosen by the URL hash (`admin.html#players`) in `showSection()` in `js/admin.js`. The scoring panel lives in the Matches section; after a reload that reopens it, the page switches to `#matches`. Below 720 px the menu becomes a row of tabs.
Admin match list: the filter defaults to **Live** (options: Live, Upcoming, Completed, All matches); after creating a match the filter switches to Upcoming so the new match shows.
Public Matches page, **All** tab: frontend only (no backend change), one `GET /api/matches` call grouped in `matchGroups()` in `js/matches.js`: all Live, then the 5 latest completed (by `start_time`, newest first), then the next 5 upcoming (soonest first); below each of those two groups an "All completed matches →" / "All upcoming matches →" link (no counts) opens that tab. The other tabs are unchanged.
Match page "Recent" balls strip: a thin vertical line (`span.over-break`) wherever `over_number` changes, from `ballChipsByOver()` in `js/cricket.js` (used by `match.js`; the admin scoring panel already shows one row per over).

**Who writes tests changed on 2026-12-20:** Claude writes the pytest tests for each endpoint the user finishes (CLAUDE.md updated).

**Method taught for choosing types and `None` in Read schemas** (the user wants to reuse it):
- Raw SQL (`text()`): open the `.sql` file in the pgAdmin Query Tool on `cricbuzz`, replace `:player_id` with a number (don't save the file), run it. The column headers show each type; `[null]` cells show NULLs. Run it for an id with no data and for one with data. Then read each expression in the final `SELECT`: `count()` and `coalesce()` are never NULL; `sum()`, `max()`, `min()`, `array_agg(...)[1]`, `x / nullif(y, 0)`, `LEFT JOIN` columns and `CASE` without `ELSE` can be NULL. Reading the SQL decides; the sample rows only confirm.
- ORM: the table's NOT NULL settings decide (pgAdmin: table → Columns → Properties → Constraints, or Scripts → CREATE Script).
- One aggregate row with no `GROUP BY` → one object and `.one()`; anything else → `list[...]` and `.all()`, empty list for no rows.

**Concepts explained in this work:** `response_model` filters the output (that's why `team_id` doesn't appear in `player`); `db.get()` needs the class `Player`, not an instance; `.one()` vs `.all()`; FastAPI's generic `{"detail":"Not Found"}` means no route matched (a typo in the path), not your own 404.

## Current work: Alembic migrations (started 2026-12-29)

**Why:** the user's manager asked for automated schema changes, as in a real production project. Until now, each change was SQL run by hand over SSH.

**Goal:** a schema change is a revision file in the same PR as the code. CI tests it, and after approval `deploy.sh` runs `alembic upgrade head` on RDS **before** it starts the new app. Production data is kept throughout.

**Decided 2026-12-29:** adopt Alembic on the current tables with a baseline revision and `alembic stamp`. No reset of RDS, and no rebuilding of the seed from live data (`seed.sql` is demo data for local use only).

| # | Step | Status |
|---|---|---|
| A1 | **Install:** in `backend/`, `uv add alembic` (a normal dependency, because the server runs it), then `uv run alembic init migrations`. **Done 2026-12-29** (Alembic 1.20.1) | ✅ |
| A2 | **Connect:** in `migrations/env.py`, take the URL from `app.config.settings` and set `target_metadata = Base.metadata`. No database URL in `alembic.ini`. **Done 2026-12-29** | ✅ |
| A3 | **Make `models.py` match the tables** (user; list below). **Done 2026-12-29:** `alembic check` reports no new operations, 40 tests pass | ✅ |
| A4 | **Baseline revision `0001`** from the current tables, including the `CHECK` rules. Test it by building the empty `cricbuzz_test` and comparing it with `schema.sql`. Written 2026-12-29 with the 23 `CHECK` rules added by hand; checked on `cricbuzz_test`: identical to local `cricbuzz`, downgrade works, `seed.sql` loads. **Done 2026-12-29** | ✅ |
| A5 | **Use it everywhere:** tests (`conftest.py`, Claude), `Dockerfile` (copy `alembic.ini` and `migrations/`), `deploy.sh` (run the upgrade after `pull`, before `up -d`), local `docker-compose.yml`. Then delete `db/schema.sql` and `db/migrations/`, and update CLAUDE.md, README and `docs/demo.md` (CLAUDE.md still says Postgres is a container on EC2). **Tests and `Dockerfile` done 2026-12-29:** the image ran `alembic upgrade head` on a temporary Postgres 18, and stamping existing tables kept their data. `deploy.sh` done too (simulated: a failed migration stops before `up`, so the old app keeps running). Local `docker-compose.yml`, the docs and the removal of the old files done too | ✅ |
| A6 | **Stamp `0001`** on local `cricbuzz` and on RDS, because both already have the tables. On RDS: check that its tables match `0001`, confirm backups are on, and stamp with the new image **before approving** that deploy. **Done:** local 2026-12-29, RDS 2026-12-30. `sha-65b1770` deployed; its log shows the migration step with nothing to run | ✅ |
| A7 | **First real change, `0002`:** `teams.home_ground` (nullable) with values for the existing teams, plus model, schemas, endpoints, tests and frontend. The pipeline applies it. Branch `feature/home-ground`. **Built and tested 2026-12-30** (local `cricbuzz` is on `0002`, 44 tests pass, pages checked). **Live 2026-12-30:** PR #15, `sha-744a402`; the deploy log shows `Running upgrade 0001 -> 0002`, and all 10 live teams have a ground | ✅ |

**A6 on RDS: ✅ finished 2026-12-30.** Kept as a record; don't repeat it.

On the server: `ssh cricpulse` → `sudo -iu deploy` → `cd /opt/cricpulse`.

1. **Compare RDS with `0001`** (only reads). Open `psql` with the command under "Production database" below, then paste:
```sql
SELECT count(*) AS items, md5(string_agg(x, '|' ORDER BY x COLLATE "C")) AS fingerprint FROM (
  SELECT conrelid::regclass::text || ' ' || conname || ' ' || pg_get_constraintdef(oid) AS x
    FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND contype <> 'n'
  UNION ALL
  SELECT table_name || ' ' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '-') || ' ' || is_identity
    FROM information_schema.columns WHERE table_schema = 'public'
  UNION ALL
  SELECT indexdef FROM pg_indexes WHERE schemaname = 'public'
) t WHERE x NOT LIKE '%alembic_version%';
```
   ✅ **Done 2026-12-30: RDS matches `0001`.** It must return **90** and **`f885f226cccca3e2aa8ea62caf5ce506`** (worked out on Postgres 18 from `0001`, and the same for a copy moved from 16 to 18). If it differs, stop and find the difference first.
2. **Stamp** (records `0001`, changes no data):
```
docker run --rm --env-file .env ghcr.io/vvmanjithkumarreddy/cric_pulse:sha-65b1770 alembic stamp 0001
```
3. **Confirm:** the same command ending in `alembic current` shows `0001 (head)`, and ending in `alembic check` shows `No new upgrade operations detected.`
4. **Approve the deploy** on GitHub. The log should show "Running database migrations..." with no `Running upgrade` line. Then check `/api/teams` and the site.

**A3, what `models.py` was missing** (all added 2026-12-29). Alembic would have tried to remove or change these:
- `text` columns: plain `Mapped[str]` means `VARCHAR`. Fix once with `type_annotation_map` in `Base`.
- Unique rules: `players (team_id, name)`, `innings (match_id, innings_number)`, `deliveries (innings_id, seq)`.
- Index `matches_status_start_idx` on `matches (status, start_time)`.
- `ON DELETE CASCADE` on `innings.match_id` and `deliveries.innings_id`.

**Know before starting:**
- Local `cricbuzz` matches `0001` exactly (2026-12-29). RDS matches it too (compared 2026-12-30).
- Before each commit, run `git add -A` from the project folder and read `git status`: PR #13 had only the `backend/` files, and PR #14 added the rest.
- Autogenerate can miss `CHECK` rules and sees a renamed column as a drop plus an add, so always review the revision.
- If A6 is skipped on RDS, `0001` fails there with "table already exists". `deploy.sh` then stops (`set -e`) and the old app keeps running.
- `./deploy.sh <older tag>` will fail at the Alembic step if that image lacks the revision the database is on (images before A5 have no Alembic at all). To go back by hand, skip it: `export TAG=<older tag>; docker compose up -d`. The automatic rollback in `deploy.sh` doesn't run Alembic, so it isn't affected. Use this in the step 13 drill.
- Rolling back the image doesn't undo a migration, so prefer changes the old code can tolerate, such as a nullable column.

## Production database: AWS RDS (switched 2026-12-29, PR #12, `sha-2926973`)

The data was copied from the old `db` container with `pg_dump`; the user confirmed that the row counts match, then edited a team and scored deliveries on the live site. Normal deploys now replace only the `api` container.

| | |
|---|---|
| Instance | `cricpulse-db`, PostgreSQL 18.3, linked to EC2 with the console's "Set up EC2 connection" |
| Database and user | `cricpulse`, owned by `cricket_dev`. The local databases are still `cricbuzz` and `cricbuzz_test` |
| App connection | `DATABASE_URL` in `/opt/cricpulse/.env`, with `sslmode=require` |
| Access | Only from the EC2 instance. pgAdmin on the Mac connects through an SSH tunnel (`ubuntu@54.206.1.7`) |

`psql` on production (server, as `deploy`). **This is live data:**
```
docker run --rm -it postgres:16 psql "host=<RDS-ENDPOINT> user=cricket_dev dbname=cricpulse sslmode=require"
```
Use `postgres:18` for `pg_dump`, which refuses to export from a server newer than itself.

- **Never put the RDS password in git, in this file or in the chat.**
- `/api/health` doesn't query the database, so a green deploy doesn't prove the database works. Open `/api/teams` too.
- The old `cricpulse_pgdata` volume doesn't have anything written since the switch, so don't go back to it.

**Still to confirm with the user:**
- ✅ RDS console, confirmed 2026-12-29: public access is No; automated backups are on, kept for 1 day.
- ⬜ Old files removed from the server: `cricpulse_pgdata` volume, `/home/deploy/cricbuzz.sql`, `/opt/cricpulse/db/`, `DB_PASSWORD` in `.env`. Commands were given on 2026-12-29; the result wasn't reported.

## Next step

### 👉 Start of next session

1. **Alembic is finished (A1–A7).** For the next table change: new branch → edit `models.py` → `alembic revision --autogenerate` → review it → `upgrade head` locally → tests → PR → approve.
2. **Current: `players.country`, revision `0003`**, branch `feature/player-country`. Built and tested 2026-12-30: the user wrote the model, revision, schemas and endpoints; Claude the tests, admin form, profile page and API docs. Local `cricbuzz` is on `0003`. The revision only adds the column, so existing players have no country until it is set on the admin page. Left: commit, PR, approve the deploy, check the live site.
3. Then **step 13, the rollback drill** (below).
4. The user's own login is `ssh cricpulse` = `ubuntu` with `~/.ssh/cricpulse_keypair.pem` (their only copy; told to back it up). GitHub keeps the deploy key in the `SSH_PRIVATE_KEY` secret. For `psql` on production, use the command in "Production database" above.

## Must do (follows the guide), in order

Status: ⬜ to do, 👈 current, ✅ done.

### Day 1: code changes and server prep

| # | What | Guide | Status |
|---|---|---|---|
| 1 | **Merge the pending notes.** On `feature/server`: the unpushed commit `cbbe08a` + edits to this file. Commit (when the user says), push, PR, CI green, merge. **Done 2026-12-18: PR #4, merge commit `aaadab8`; local `main` synced, `feature/server` deleted.** | §5, §7 | ✅ |
| 2 | **Frontend inside the image** (new branch `feature/frontend-in-image`, one PR). (a) User adds to `backend/app/main.py`, **after** all `include_router` lines: `app.mount("/", StaticFiles(directory=<repo root>/frontend, html=True), name="frontend")`, with the path built from `Path(__file__).resolve().parents[2]` like `config.py`. Routes registered first win, so `/api/...` still reaches the routers. (b) Dockerfile: `COPY frontend /app/frontend`. (c) `.dockerignore`: remove the `frontend` line (keep `frontend/serve.py` out if wanted). Test locally: `docker compose up -d --build`, open `http://127.0.0.1:8001/`, check pages, login, a match page. pytest still passes. Hint: `config.py` already has `PROJECT_ROOT` (`parents[2]`), which is `/app` in the image, so `PROJECT_ROOT / "frontend"` works locally and in the image. **Done 2026-12-18: PR #5 (`4394d9a`). Checked: pytest 26 passed; in Docker `/`, `/api/teams`, `/css/style.css`, `/match.html` all 200, unknown `/api/nope` 404.** | §3, §4 | ✅ |
| 3 | **`deploy` user and folder.** `sudo adduser --disabled-password --gecos "" deploy`, `sudo usermod -aG docker deploy`. `sudo mkdir -p /opt/cricpulse/db`, move `/srv/cricpulse/.env` there, copy `db/schema.sql` + `db/seed.sql` into `/opt/cricpulse/db/`, `sudo chown -R deploy:deploy /opt/cricpulse`, check `.env` is still `-rw-------`. **Done 2026-12-18:** `docker ps -a` and `docker volume ls` were empty (old step 9 never ran, so the first deploy creates a fresh `cricpulse_pgdata`). `deploy` = uid 1001, groups deploy, users, docker. `/opt/cricpulse`: `.env` `-rw------- deploy deploy` (262 bytes), `db/schema.sql` + `db/seed.sql` owned by deploy. | §2.3 | ✅ |
| 4 | **Actions deploy key.** On the Mac: `ssh-keygen -t ed25519 -f ./actions_deploy_key -C "github-actions-deploy" -N ""`. Put the `.pub` line in `/home/deploy/.ssh/authorized_keys` (dir `700`, file `600`, owner `deploy`). Test: `ssh -i ./actions_deploy_key deploy@54.206.1.7 "docker ps"`. (Generated in `~/.ssh/` on the Mac, outside the repo, so it can never be committed; deleted after step 12 works.) **Done 2026-12-18:** key at `~/.ssh/actions_deploy_key`, public key in `/home/deploy/.ssh/authorized_keys` (700/600, owner deploy); `ssh -i ... -o IdentitiesOnly=yes deploy@54.206.1.7 "whoami; docker ps"` → `deploy` + empty table. | §2.4 | ✅ |
| 5 | **GitHub secrets.** Settings → Environments → new **`production`**; secrets `SSH_HOST` = 54.206.1.7, `SSH_USER` = deploy, `SSH_PRIVATE_KEY` = whole private key file. Copy the key with `pbcopy < ~/.ssh/actions_deploy_key` (never printed), clear the clipboard after. Delete the local key files **after step 12 works** (so a bad paste can be fixed without making a new key). **Done 2026-12-18:** environment `production` with `SSH_HOST`, `SSH_USER`, `SSH_PRIVATE_KEY`. | §2.5 | ✅ |
| 6 | **`cd.yml`, build-and-push job only** (branch `feature/cd`). Guide §8 file, first job: `on: push: branches: [main]` + `workflow_dispatch`; `concurrency: production-deploy`, `cancel-in-progress: false`; `permissions: contents: read, packages: write`; checkout `@v7`; short-SHA output `image_tag`; buildx; `docker/login-action` with `GITHUB_TOKEN`; `docker/metadata-action` (`type=sha,format=short` + `latest`); `docker/build-push-action` with `push: true`. Merge → check GitHub → Packages for `sha-xxxxxxx` and `latest` → set the package to **public**. Latest majors checked 2026-12-18 via the GitHub API: `actions/checkout@v7`, `docker/setup-buildx-action@v4`, `docker/login-action@v4`, `docker/metadata-action@v6`, `docker/build-push-action@v7`, `appleboy/ssh-action@v1` (the guide shows older majors). **Done 2026-12-18:** PR #6 (`3de8d4d`), CD green, package public; anonymous ghcr.io token lists tags `latest`, `sha-3de8d4d`. | §8 | ✅ |

### Day 2: deploy and automate

| # | What | Guide | Status |
|---|---|---|---|
| 7 | **Production compose file, kept in the repo** (decided 2026-12-18: the user wants it versioned and copied automatically, not hand-edited on the server). Branch `feature/deploy-files`, file **`deploy/docker-compose.yml`**: the dev compose with `name: cricpulse`; api `image: ghcr.io/vvmanjithkumarreddy/cric_pulse:${TAG:-latest}` instead of `build: .`; api Python `healthcheck:`; api `logging:` json-file 10m × 3. Its `./db/...` mounts resolve on the server to `/opt/cricpulse/db/`. **Done 2026-12-18:** `/srv/cricpulse` deleted. The user first edited the root compose; Claude moved it to `deploy/` and restored the root file (the root file stays the dev file with `build: .` and the `cric_pulse_pgdata` local volume). Validated with a dummy `.env` in a scratch folder, because `env_file: .env` resolves next to the compose file (`deploy/.env` doesn't exist on the Mac; on the server it's `/opt/cricpulse/.env`). | §9.1 | ✅ |
| 8 | **`deploy/deploy.sh`** in the repo, from guide §9.2 with `APP_DIR=/opt/cricpulse`, `HEALTH_URL=http://127.0.0.1:8001/api/health`; committed as executable (`chmod +x` before `git add`). PR, merge. Then copy both files to the server once by hand from the Mac: `scp -i ~/.ssh/actions_deploy_key -o IdentitiesOnly=yes deploy/docker-compose.yml deploy/deploy.sh deploy@54.206.1.7:/opt/cricpulse/`. **(ours)** on failure it also prints `docker compose logs --tail 50 api` before rolling back. **Done 2026-12-18:** PR #7 (`21b9e0c`), `deploy.sh` stored as `100755`; CD pushed `sha-21b9e0c`. | §9.2 | ✅ |
| 9 | **First deploy by hand** as `deploy`: `./deploy.sh sha-xxxxxxx`; `docker compose ps` (both healthy); `curl -i 127.0.0.1:8001/api/health`, `/api/teams`, `/` (HTML). **Done 2026-12-18:** `sha-21b9e0c` deployed, api + db healthy, `/api/health` ok, `/` 200, `/api/teams` returns seed teams; `.current_tag` = sha-21b9e0c, `.previous_tag` = latest. Note: as `ubuntu`, `docker compose ps` fails with `.env: permission denied` (correct, `.env` is deploy-only); run compose commands after `sudo -iu deploy`, or use `docker ps`. | §9.3 | ✅ |
| 10 | **nginx** site `/etc/nginx/sites-available/cricpulse`: guide §9.4 block with `server_name cricpulse.duckdns.org`, `location /` → `proxy_pass http://127.0.0.1:8001` + the four `proxy_set_header` lines; plus `server_tokens off;` and a `limit_req` zone on `location /api/auth/login`. Link it, remove `sites-enabled/default`, `sudo nginx -t && sudo systemctl reload nginx`. **Decided 2026-12-18:** the file lives in the repo at `deploy/nginx/cricpulse.conf` (created by Claude at the user's request); installed with `scp deploy/nginx/cricpulse.conf cricpulse:/tmp/` + `sudo install -m 644 /tmp/cricpulse.conf /etc/nginx/sites-available/cricpulse`. Not copied by CD (needs sudo; `deploy` has none). After certbot edits it in step 11, copy the server version back into the repo, then one PR for both. **Merged in PR #8 (`cbbbc28`, 2026-12-18).** **Done 2026-12-18:** http://cricpulse.duckdns.org serves CricPulse, `Server: nginx` (no version), `/api/health` ok through nginx; only `cricpulse` in sites-enabled. Gotcha: the user ran the sudo commands inside the `deploy` shell; `deploy` has no sudo and no password, and pasted lines were eaten as password attempts. Use `ubuntu@` for sudo work, `deploy@` for compose/deploy.sh. | §9.4 | ✅ |
| 11 | **HTTPS:** `sudo certbot --nginx -d cricpulse.duckdns.org`. Check `https://cricpulse.duckdns.org` in the browser and the admin login. Don't use the admin login before 10 and 11 are done. **Done 2026-12-18:** Let's Encrypt cert (issuer YE1, expires 2027-03-18), http → 301 → https, `/api/health` ok over https, `certbot renew --dry-run` succeeded. Certbot's edited file copied back to `deploy/nginx/cricpulse.conf`; `server_tokens off;` moved to the top of the file (http level), because certbot's new port-80 redirect block still showed `nginx/1.24.0 (Ubuntu)`. | §9.4 | ✅ |
| 12 | **Deploy job** in `cd.yml`: `needs: build-and-push`, `environment: production`, `appleboy/ssh-action@v1` with host/username/key from secrets, script `cd /opt/cricpulse && ./deploy.sh ${{ needs.build-and-push.outputs.image_tag }}`. Before the ssh step, an `appleboy/scp-action` step copies `deploy/docker-compose.yml` and `deploy/deploy.sh` to `/opt/cricpulse` (`strip_components: 1`), so every deploy uses the files from the merged commit. **First** change the security group's SSH rule source from My IP to `0.0.0.0/0` (Anywhere-IPv4), or the job times out. Prove it with one small visible change through the whole flow (guide §11). **Done 2026-12-20:** PR #10 (`6c232c0`), security group SSH source = `0.0.0.0/0`; first run deployed with no pause because the reviewer rule hadn't been saved (only the branch rule). Log quirk: step names show `***` because the `SSH_USER` secret is `deploy` and GitHub masks secret values everywhere; harmless (optional: make it `vars.SSH_USER`). `deploy/deploy.sh` is mode 100755 in git, so `./deploy.sh` runs after scp. | §8, §11 | ✅ |
| 12b | **Approval before going live** (decided 2026-12-20): GitHub → Settings → Environments → `production` → **Required reviewers** = the user ("Prevent self-review" off, because they're the only reviewer); **Deployment branches** = `main` only. Move `concurrency:` from the top of `cd.yml` onto the `deploy` job, so a run waiting for approval doesn't hold up the next build. The deploy job then waits until the user clicks **Review deployments → Approve and deploy** on the Actions run. **Done 2026-12-20:** environment rules `branch_policy` + `required_reviewers` (checked via the API). Proved with PR #9: run 50634990153, `deploy` approved by the user, deployed `sha-f068270`. | §8 | ✅ |
| 13 | **Rollback drill once:** `./deploy.sh $(cat .previous_tag)`, check the site, then redeploy the current tag. Tick the guide's go-live checklist (§14.2) for what applies. | §10.2 | 👈 next. `sha-65b1770` doesn't have revision `0002`, so `deploy.sh` would stop at its Alembic step: use the manual command from "Know before starting" |

## After go-live (only if the user asks)

From the guide, not needed to be live: ufw firewall, fail2ban + an `sshd -T` check, CI lint step, `permissions`/`concurrency` in `ci.yml`, PR template, squash-only + auto-delete branches, Dockerfile `HEALTHCHECK`, host-key `fingerprint:` pinning, a `pg_dump` backup cron, an uptime check, Dependabot, ghcr cleanup. Schema changes later: Postgres only runs `db/*.sql` on an empty volume, so until Alembic is in place (A6), apply changes to production by hand, before the deploy that needs them.

## Done

### 1. Repo review and `.gitignore`

- Rewrote `.gitignore`. It ignores `.env` and `.env.*` but keeps `.env.example`, plus Python caches, logs, editor files, `CLAUDE.md`, `.mcp.json` and `tools/`.
- Ran `git rm -r --cached .mcp.json tools/`. They are staged as deleted from git but still exist on disk.
- Checked that `.env` was never committed.
- `frontend/js/api.js` is already production-ready: it uses `""` as the API base when it is not on port 5500.

### 2. Health endpoint

- `backend/app/routers/health.py`: `GET /api/health` returns `{"status": "ok"}`. It needs no token and does not touch the database. The user wrote it.
- Registered in `backend/app/main.py`.
- `backend/tests/test_health.py`: two tests. pytest now shows 26 passed.
- Documented in `docs/api-contract.md`.

### 3. Dockerfile and `.dockerignore` (project root)

The user wrote both. The image builds and runs.

- Base image `python:3.12-slim`, uv `0.13.9`, `uv sync --frozen --no-dev --no-install-project`.
- The image mirrors the repo layout:
  - `WORKDIR /app/backend`
  - code in `/app/backend/app`
  - `COPY db/queries /app/db/queries`

  This matters because `config.py` uses `parents[2]` and `innings.py` reads `db/queries` at import time.
- Runs as the non-root `appuser`. Starts with `uvicorn app.main:app --host 0.0.0.0 --port 8000`.
- `.dockerignore` excludes `.git`, `.env*`, `.venv`, caches, `docs`, `frontend`, `backend/tests`, `backend/scripts` and local tooling files.
- Tested locally against Postgres.app. Health, `/api/teams` and the scorecard all return 200:

  ```bash
  docker build -t cricpulse-api .
  docker run --rm --name cricpulse-test -p 127.0.0.1:8001:8000 --env-file .env \
    -e DATABASE_URL=postgresql+psycopg://cricket_dev:PASSWORD@host.docker.internal:5432/cricbuzz \
    cricpulse-api
  curl http://127.0.0.1:8001/api/health
  ```

  Use port 8001 for container tests, because the user's local uvicorn runs on 8000.

### 4. `docker-compose.yml` (project root)

The user wrote it piece by piece (2026-12-17). Merged to `main` in PR #1. It stays the **local** compose file (`build: .`); the server gets its own file, `deploy/docker-compose.yml` (step 7).

- `db`: `postgres:16`, env from `${DB_PASSWORD}`, `pgdata` volume, `schema.sql` / `seed.sql` mounted read-only into `/docker-entrypoint-initdb.d/` as `1-` and `2-`, healthcheck `pg_isready -h localhost -U cricket_dev -d cricbuzz`, no published ports.
- `api`: `build: .`, `env_file: .env`, `DATABASE_URL` overridden to host `db`, ports `127.0.0.1:8001:8000`, `depends_on: db: condition: service_healthy`.
- Tested: `docker compose config --quiet` passes; `up -d --build` gives db healthy; `/api/health`, `/api/teams` and the **admin login** all work through Compose.
- Vocabulary given for their notes: service, container, stack, "bring up / bring down".

### 5–8. Server (2026-12-17)

- **5. Network.** 5a Elastic IP **54.206.1.7** (ap-southeast-2, Sydney). 5b security group: 22 from "My IP", 80 and 443 from anywhere, nothing else (8000 and 5432 closed; checked with `nc -z -G 3`). 5c key moved to `~/.ssh/cricpulse_keypair.pem`, `chmod 400` (ssh rejects `-rw-r--r--`); first login worked (`ubuntu@ip-172-31-46-64`, the private-IP hostname 172.31.46.64; the Elastic IP lives on AWS's edge). Finder: ⌘⇧G `~/.ssh`, or ⌘⇧. for hidden files.
- **6. DNS.** **cricpulse.duckdns.org** → 54.206.1.7, set by hand on duckdns.org (it first held the home IP), checked with `dig +short`.
- **7. Software.** 7a 2 GB swap file (`fallocate`, `chmod 600`, `mkswap`, `swapon`, `/etc/fstab`). 7b `apt update && apt upgrade -y` (no reboot needed); Docker 29.10.2 + Compose v5.8.1 from Docker's apt repo; `ubuntu` in the `docker` group, `hello-world` ran without sudo (amd64). 7c nginx 1.24.0 + certbot + python3-certbot-nginx; `http://cricpulse.duckdns.org` serves "Welcome to nginx!". The `Server: nginx/1.24.0 (Ubuntu)` header shows the version, hence `server_tokens off;` in step 10.
- **Disk.** The 6.7 GB root was too small; EBS grown to 20 GB (EC2 → Volumes → Modify, then `growpart /dev/nvme0n1 1` + `resize2fs /dev/nvme0n1p1`). `df -h /`: 19G, 4.7G used, 14G free. Ignore the "New release 26.04" message; stay on 24.04 LTS.
- **8. Code and `.env`.** Cloned to `/srv/cricpulse` at `99ec635` (not `~/`, because Ubuntu 24.04 home folders are mode 750 and nginx's `www-data` couldn't read them). **This clone is superseded by `/opt/cricpulse` (step 3).** Production `.env` created with `umask 077` + heredoc, `-rw-------`, 4 values: `ADMIN_USERNAME=admin`, `JWT_SECRET` (64 hex), `DB_PASSWORD` (32 hex), and a new admin password hash made on the Mac with `backend/scripts/hash_password.py`, pasted in single quotes (length 99, checked). Values were generated on the server and never shown. `DATABASE_URL` comes from compose; `CORS_ORIGINS` isn't needed (same origin through nginx).
- **SSH alias.** SSH froze when idle (`Broken pipe`), fixed with a `Host cricpulse` block in the Mac's `~/.ssh/config` (HostName 54.206.1.7, User ubuntu, IdentityFile `~/.ssh/cricpulse_keypair.pem`, `ServerAliveInterval 60`, `ServerAliveCountMax 3`). Escape a frozen session with Enter `~` `.`.

### 12. CI (`.github/workflows/ci.yml`) and branch protection (2026-12-17)

The user chose CI before the server, because CI doesn't need the server and the PR that adds `ci.yml` gets checked by it straight away.

| Piece | What |
|---|---|
| 0 | `git switch -c feature/ci` from an up-to-date `main` |
| 1 | `name: CI`; `on: pull_request: branches: [main]` |
| 2 | `jobs:` → `test:`, `runs-on: ubuntu-latest` |
| 3 | `services: postgres:`: `postgres:16`, `POSTGRES_USER: cricket_dev`, `POSTGRES_DB: cricbuzz_test`, `POSTGRES_HOST_AUTH_METHOD: trust` (conftest's `TEST_DB` has no password), ports `5432:5432` (pytest runs on the runner, not in a container, so it needs `localhost`), health flags in `options: >-` |
| 4 | Job-level `env:` with fake `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `JWT_SECRET`. Settings requires them and there's no `.env`; no test logs in for real, because conftest overrides `require_admin`. `DATABASE_URL` comes from conftest. |
| 5 | Steps: `actions/checkout@v7`, `astral-sh/setup-uv@v7` with `version: "0.13.9"` (the same as the Dockerfile), then `uv sync --frozen --python 3.12` and `uv run pytest`, both with `working-directory: backend` |
| 6 | Second job `docker` with `needs: test`. Steps: checkout, `docker build -t cricpulse-api .`, `docker run -d --name cricpulse-test -p 127.0.0.1:8000:8000` with fake `-e` values and a dummy `DATABASE_URL` (fine because `create_engine` is lazy and `/api/health` skips the DB), `curl --fail --silent --show-error --retry 10 --retry-all-errors --retry-delay 2`, then `docker logs cricpulse-test` with `if: failure()` (so no `--rm`) |
| 7 | PR #2 merged after only the `test` job; the `docker` commit was pushed afterwards with no PR. Explained that pushing never creates a PR and a merged PR ignores later pushes. PR #3 then ran both jobs green on `52382bc` and was merged. |

Branch protection: ruleset **`protect_main`** (id 29553783) is **active** on the default branch. It blocks deletion and force pushes, requires a PR (0 approvals), and requires the checks `test` and `docker` from GitHub Actions (integration 15368). Direct pushes to `main` are rejected. Check with `curl -s https://api.github.com/repos/vvmanjithkumarreddy/Cric_Pulse/rulesets/29553783` (public, no token).

## Concepts already explained

Don't repeat these unless the user asks:

- Dockerfile vs image vs container, and why layers are cached.
- Build context, `.dockerignore` and `-t`. `.gitignore` (what goes into git) vs `.dockerignore` (what goes into the image).
- RUN vs CMD. WORKDIR and COPY paths.
- Port mapping `host:container`, and where 8001 comes from. `localhost` inside a container means the container itself.
- `--rm`, `--env-file`, and `host.docker.internal`.
- Why a successful build does not prove the app starts, hence the smoke test.
- What `docker-compose.yml` is; initdb.d runs the SQL files once, like running `psql -f` by hand in Phase 1.
- CI clones the PR's code onto a fresh machine and runs the usual commands; the **exit code** decides ✅/❌.
- Job = one machine; jobs run in parallel unless `needs:`; each job checks out the code again.
- `uses:` (a ready-made action) vs `run:` (a shell command); `with:` = inputs to an action; `@v7` pins the major version.
- A service container vs compose's `db`; `env:` at service level vs job level; why `trust` is fine in CI but not in production.
- Never put real secrets in a workflow file; CD's SSH key goes into GitHub Secrets.
- The check name is the job name; "GitHub Actions" is the source app that reports it.
- SSH key pairs, the host-key fingerprint prompt, why `chmod 400`.

New concepts to explain as they come up (from the guide): registry and image tags (immutable `sha-` vs moving `latest`), `GITHUB_TOKEN` and `permissions:`, job `outputs:` passed through `needs.<job>.outputs`, GitHub Environments, `concurrency`, a non-root deploy user, host-key pinning, `set -euo pipefail`, health-gated rollback, reverse proxy headers, TLS certificates.

## Gotchas found

- `docker run --env-file` keeps quotes as part of the value, so `ADMIN_PASSWORD_HASH='...'` breaks the admin login. Compose strips the quotes, so test the admin login with Compose.
- Right after `docker run -d`, Docker's port forwarder accepts the connection before uvicorn is listening, so `curl` gets `(52) Empty reply from server`. Plain `--retry` / `--retry-connrefused` doesn't retry that; use `--retry-all-errors`. `deploy.sh`'s loop (15 tries × 4 s) handles it the same way.
- With `--rm`, a container that crashes deletes its own logs. Rerun without `--rm` and use `docker logs`.
- `awk -F=` misreports the hash length because the hash contains `=`; use `substr($0, index($0,"=")+1)`.
- ghcr.io image names must be lowercase: `cric_pulse`, not `Cric_Pulse`.
- `ufw enable` without `ufw allow OpenSSH` first locks you out of SSH.
- Postgres init scripts only run on an empty volume; `docker compose down -v` deletes the volume and **all production data**. Never use `-v` on the server.
