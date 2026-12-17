# Deployment progress (Docker, EC2, GitHub Actions)

Last updated: 2026-12-17 (mid step 4). Branch: `feature/github-workflows`.

This file is for picking up work in a new Claude Code session. Read it first, then continue from **Next step**.

## Goal

Deploy CricPulse to an AWS EC2 server and automate it with GitHub Actions:

- **CI:** on every pull request into `main`, run pytest, build the Docker image, start the container and check `/api/health`.
- **CD:** after a merge to `main`, SSH into EC2, run `git pull` and `docker compose up -d --build`, then check `/api/health`.

Setup:

- Repo: https://github.com/vvmanjithkumarreddy/Cric_Pulse (public).
- Server: EC2 Ubuntu 24.04, t3.micro.
- Domain: a DuckDNS subdomain.
- Docker Desktop is installed on the Mac.
- `gh` CLI is not installed.

## How to work with the user

- This is their first end-to-end project and their first deployment. They want to learn so they can do it alone next time.
- **They write the files** (Dockerfile, compose file, workflows). Claude explains each section first, then reviews and tests what they wrote.
- Keep explanations short and clear. When something needs changing, give numbered, exact before/after edits. Tables, small diagrams and analogies work well.
- `docs/` stays in git.
- Commit only when the user asks.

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

### Concepts already explained

Don't repeat these unless the user asks:

- Dockerfile vs image vs container, and why layers are cached.
- Build context, `.dockerignore` and `-t`.
- RUN vs CMD.
- WORKDIR and COPY paths.
- Port mapping `host:container`, and where 8001 comes from.
- `--rm`, `--env-file`, and `host.docker.internal`.
- Why a successful build does not prove the app starts, hence the smoke test.
- What `docker-compose.yml` is.

### Gotchas found

- `docker run --env-file` keeps quotes as part of the value, so `ADMIN_PASSWORD_HASH='...'` breaks the admin login. Compose strips the quotes, so test the admin login with Compose.
- With `--rm`, a container that crashes deletes its own logs. Rerun without `--rm` and use `docker logs`.

## Not committed yet

These changes are not committed yet. The user commits them when ready:

- `.gitignore`
- the staged removal of `.mcp.json` and `tools/`
- `health.py`, `main.py` and `test_health.py`
- `api-contract.md`
- `Dockerfile` and `.dockerignore`
- `docker-compose.yml` (half written) and `DB_PASSWORD` in `.env.example`
- this file

## Next step

**Step 4: `docker-compose.yml`, in progress.** The user writes it and Claude guides them.

### How to guide this step (user feedback, 2026-12-16)

The first full explanation, with a table of all the keys and the whole skeleton at once, **overwhelmed the user**. What works instead:

- One **small piece** at a time: a short plain-English explanation, the exact lines to type, then "say done". Check the file, confirm, then give the next piece.
- Give the big picture in plain words when asked: Dockerfile = recipe for one box; compose = start the app box and the Postgres box together and connect them; one `docker compose up -d` on EC2. The restaurant analogy (recipe vs the whole table's order) landed well.
- Explain any command before asking them to run it. They asked what `secrets.token_hex(16)` does: random, and hex so it is safe inside the `DATABASE_URL`.
- Don't read `.env` values. To check `DB_PASSWORD` without printing it, the user can run:
  `awk '/^DB_PASSWORD=/{v=substr($0,13); print "length:", length(v), (v ~ /^[0-9a-f]+$/ ? "hex-only" : "NOT hex-only")}' .env`
  (should print `length: 32 hex-only`). The user ran it on 2026-12-16: `length: 32 hex-only`, so DB_PASSWORD is correct.

### Where the file is now

`docker-compose.yml` exists in the project root. The user pasted in the full skeleton with `???` blanks and is filling them in **top to bottom, one piece at a time**.

| Piece | What | Status |
|---|---|---|
| 1 | `db`: `image: postgres:16` (plus `restart: unless-stopped`, already in the skeleton) | ✅ done |
| 2 | `db`: `environment:` with `POSTGRES_DB: cricbuzz`, `POSTGRES_USER: cricket_dev`, `POSTGRES_PASSWORD: ${DB_PASSWORD}`. `DB_PASSWORD` is in `.env` (32 hex characters, checked with awk) and in `.env.example` as `change-me`. | ✅ done |
| 3 | **Data volume:** replace the first `???` under `db` → `volumes:` with `- pgdata:/var/lib/postgresql/data`, and at the bottom of the file replace `???:` with `pgdata:`. Already explained (container is disposable, volume = USB drive that outlives it; bottom section declares it, the line under `db` uses it). Done 2026-12-17. | ✅ done |
| 4 | SQL init files: `./db/schema.sql:/docker-entrypoint-initdb.d/1-schema.sql:ro` and `./db/seed.sql:/docker-entrypoint-initdb.d/2-seed.sql:ro`. They run only when the volume is empty, and `down -v` resets it. Done 2026-12-17; the "you did this by hand with psql in Phase 1" framing made it click. | ✅ done |
| 5 | Healthcheck blanks: `-U cricket_dev -d cricbuzz`. Explain why `-h localhost`: the temporary server used during init only listens on the socket. Done 2026-12-17. | ✅ done |
| 6 | `api`: `build: .`, `env_file: .env`, `DATABASE_URL: postgresql+psycopg://cricket_dev:${DB_PASSWORD}@db:5432/cricbuzz` (the service name is the hostname, and `environment` overrides `env_file`), ports `"127.0.0.1:8001:8000"`, `condition: service_healthy`. Split into 6a (`build`, `env_file`), 6b (`DATABASE_URL`), 6c (`ports`, `condition`), because it has 5 blanks. All done 2026-12-17. `docker compose config --quiet` passes (it validates without printing secrets). | ✅ done |
| 7 | Test: `docker compose config` (prints secrets, don't share), `up -d --build`, `ps` (db healthy), health, `/api/teams`, the **admin login**, then `down` without `-v`. 7a done 2026-12-17: `up -d --build` worked, db healthy, `/api/teams` and `/api/health` return 200 on 8001. Vocabulary given: "bringing up the stack". Admin login through Compose returns a token (2026-12-17), so the quotes gotcha is solved. Last: `docker compose down` without `-v`. | 👈 **resume here** (down) |

Also mention: no `version:` key is needed, and keep the single quotes around `ADMIN_PASSWORD_HASH` in `.env` (its `$` signs would otherwise be read as variables).

### Original plan for this step (reference)

- **`db` service**
  - `postgres:16` with `POSTGRES_DB=cricbuzz`, `POSTGRES_USER=cricket_dev` and `POSTGRES_PASSWORD=${DB_PASSWORD}`.
  - Named volume `pgdata:/var/lib/postgresql/data`.
  - Mount `db/schema.sql` and `db/seed.sql` into `/docker-entrypoint-initdb.d/`, numbered `1-` and `2-` so they run in order. They run only on first initialization.
  - **No `ports`**, so the database is never reachable from outside.
- **`api` service**
  - `build: .`
  - `env_file: .env`
  - ports `127.0.0.1:8000:8000`. Locally, use `127.0.0.1:8001:8000` or stop local uvicorn.
  - `depends_on: db`, ideally with a healthcheck.
  - `DATABASE_URL` host must be `db`: `postgresql+psycopg://cricket_dev:PASSWORD@db:5432/cricbuzz`.
- Add `DB_PASSWORD` to `.env` and `.env.example`.
- Test locally with `docker compose up -d --build`. Check health, `/api/teams` and the **admin login**. Finish with `docker compose down`.

## Remaining plan

**Part B: server**

5. Elastic IP. Security group: port 22 from the user's IP only, 80 and 443 open, **never** 8000 or 5432.
6. Point the DuckDNS subdomain at the Elastic IP.
7. Install Docker, the compose plugin, nginx and certbot. Add a 2 GB swap file, because a t3.micro has 1 GB of RAM.
8. `git clone` the repo. Create a production `.env` with a **new** `JWT_SECRET`, admin password hash and DB password.
9. `docker compose up -d --build`, then `curl 127.0.0.1:8000/api/health`.
10. nginx serves `frontend/` and proxies `/api/` to `127.0.0.1:8000`.
11. `certbot --nginx` for HTTPS. Add nginx `limit_req` on `/api/auth/login`. Set `CORS_ORIGINS` if needed. The admin login must not go live before HTTPS and rate limiting are in place.

**Part C: GitHub Actions**

12. `.github/workflows/ci.yml` runs on pull requests to `main`.
    - Postgres service container matching conftest: `cricket_dev@localhost:5432/cricbuzz_test` with trust auth.
    - Dummy env vars: `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `JWT_SECRET`, `DATABASE_URL`.
    - Run `uv run pytest`.
    - `docker build`, run the container in the background, `curl /api/health`.
13. `.github/workflows/cd.yml` runs on push to `main`.
    - SSH to EC2, using the key and host from GitHub Secrets.
    - `git pull && docker compose up -d --build`.
    - Health check.
