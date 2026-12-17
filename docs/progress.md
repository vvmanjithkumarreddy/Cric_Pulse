# Deployment progress (Docker, EC2, GitHub Actions)

Last updated: 2026-12-17 (**CI done**). Merged to `main`: PR #1 (steps 1–4), PR #2 (CI `test` job), PR #3 (CI `docker` job).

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

### 4. `docker-compose.yml` (project root)

The user wrote it piece by piece (2026-12-17). Merged to `main` in PR #1.

- `db`: `postgres:16`, env from `${DB_PASSWORD}`, `pgdata` volume, `schema.sql` / `seed.sql` mounted read-only into `/docker-entrypoint-initdb.d/` as `1-` and `2-`, healthcheck `pg_isready -h localhost -U cricket_dev -d cricbuzz`, no published ports.
- `api`: `build: .`, `env_file: .env`, `DATABASE_URL` overridden to host `db`, ports `127.0.0.1:8001:8000`, `depends_on: db: condition: service_healthy`.
- Tested: `docker compose config --quiet` passes; `up -d --build` gives db healthy; `/api/health`, `/api/teams` and the **admin login** all work through Compose.
- Vocabulary given for their notes: service, container, stack, "bring up / bring down".
- Explanations that landed: initdb.d = "the image's drop box", the same as running `psql -f` by hand in Phase 1; `localhost` inside a box means the box itself.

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
- Right after `docker run -d`, Docker's port forwarder accepts the connection before uvicorn is listening, so `curl` gets `(52) Empty reply from server`. Plain `--retry` / `--retry-connrefused` doesn't retry that; use `--retry-all-errors`. Found by simulating the CI docker job locally on 2026-12-17.
- With `--rm`, a container that crashes deletes its own logs. Rerun without `--rm` and use `docker logs`.


## Order changed (2026-12-17)

The user asked when CI is normally created. Answer: ideally early, as soon as there is a test, but adding it later is normal. CI only checks future PRs. **The user chose CI first**, because CI doesn't need the server, and the PR that adds `ci.yml` gets checked by it straight away. New order: CI (was step 12), then the server (steps 5–11), then CD (step 13). Branch protection ("require status checks to pass") is mentioned as a follow-up after CI works.

## How to guide (user feedback, 2026-12-16 and 2026-12-17)

The first full explanation for compose, with a table of all the keys and the whole skeleton at once, **overwhelmed the user**. What works instead:

The first full explanation, with a table of all the keys and the whole skeleton at once, **overwhelmed the user**. What works instead:

- One **small piece** at a time: a short plain-English explanation, the exact lines to type, then "say done". Check the file, confirm, then give the next piece.
- Give the big picture in plain words when asked: Dockerfile = recipe for one box; compose = start the app box and the Postgres box together and connect them; one `docker compose up -d` on EC2. The restaurant analogy (recipe vs the whole table's order) landed well.
- Explain any command before asking them to run it. They asked what `secrets.token_hex(16)` does: random, and hex so it is safe inside the `DATABASE_URL`.
- Don't read `.env` values. To check `DB_PASSWORD` without printing it, the user can run:
  `awk '/^DB_PASSWORD=/{v=substr($0,13); print "length:", length(v), (v ~ /^[0-9a-f]+$/ ? "hex-only" : "NOT hex-only")}' .env`
  (should print `length: 32 hex-only`). The user ran it on 2026-12-16: `length: 32 hex-only`, so DB_PASSWORD is correct.

- Split anything with more than about 3 blanks into sub-pieces (as with 6a/6b/6c in compose).
- Validate files with commands that don't print secrets, e.g. `docker compose config --quiet`.

## Next step

**CI (step 12) is done ✅.** PR #3 (`feature/ci` → `main`) ran both jobs on `52382bc`. **CI / test** and **CI / docker** were both green, confirmed through the public API, and it was merged on 2026-12-17.

What happened with the PRs (for context): PR #2 was merged after only the `test` job, and the `docker` commit was pushed afterwards, so it had no PR and no CI run. The user couldn't find a PR (it was under *Closed*). Explained that pushing a branch never creates a PR, and that a merged PR ignores later pushes. The user then opened PR #3.

### 👉 Resume here

1. **Housekeeping: done 2026-12-17.** Local `main` is in sync with `origin/main` (`99ec635`). The user hit "local changes would be overwritten" on `git switch main`; that was fixed with `git stash` / `switch` / `pull` / `stash pop`. `docs/progress.md` was **still uncommitted** at the last check.
2. **Branch protection: needs fixing.** The user said it was on, but GitHub's public API shows ruleset **`protect_main`** (id 29553783, made 2026-12-15, before CI existed) with:
   - target `~DEFAULT_BRANCH` ✅; rules: block deletion ✅, block force push ✅, require a PR (0 approvals, fine for a solo repo) ✅;
   - **`enforcement: disabled`** ❌, so nothing is enforced (`/branches/main` says `protected: false`);
   - **no "require status checks" rule** ❌, so CI wouldn't block a merge even if it were active.

   Fix in GitHub → Settings → Rules → Rulesets → `protect_main`: set Enforcement status to **Active**; tick **Require status checks to pass** and add `test` and `docker` (GitHub Actions); save. Once active, with an empty bypass list, **direct pushes to `main` are blocked**, so push the progress notes first or send them through a PR. Verify with `curl -s https://api.github.com/repos/vvmanjithkumarreddy/Cric_Pulse/rulesets/29553783` (public, no token needed).
   - **Second check, 2026-12-17:** a `required_status_checks` rule now exists, but only with `test` (integration 15368 = GitHub Actions); **`docker` is missing**, and **enforcement is still `disabled`**. The notes were still not pushed. The user asked why the checks show "GitHub Actions": the check name is the job name, and GitHub Actions is the *source* (the app that reports the result); see the explanation in chat.
3. **Part B (server), steps 5–11.**

## CI (`.github/workflows/ci.yml`), reference

### How the file was built (all done 2026-12-17)

| Piece | What |
|---|---|
| 0 | `git switch -c feature/ci` from an up-to-date `main` |
| 1 | `name: CI`; `on: pull_request: branches: [main]` |
| 2 | `jobs:` → `test:`, `runs-on: ubuntu-latest` |
| 3 | `services: postgres:`: `postgres:16`, `POSTGRES_USER: cricket_dev`, `POSTGRES_DB: cricbuzz_test`, `POSTGRES_HOST_AUTH_METHOD: trust` (conftest's `TEST_DB` has no password), ports `5432:5432` (pytest runs on the machine, not in a box, so it needs `localhost`), health flags in `options: >-` |
| 4 | Job-level `env:` with fake `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `JWT_SECRET`. Settings requires them and there's no `.env`; no test logs in for real, because conftest overrides `require_admin`. `DATABASE_URL` comes from conftest. |
| 5 | Steps: `actions/checkout@v7`, `astral-sh/setup-uv@v7` with `version: "0.13.9"` (the same as the Dockerfile; v7 is the latest major tag of both), then `uv sync --frozen --python 3.12` and `uv run pytest`, both with `working-directory: backend` |
| 6 | Second job `docker` with `needs: test` (the user's idea: why build the image if the tests fail; `needs:` comes back in CD). Steps: checkout, `docker build -t cricpulse-api .`, `docker run -d --name cricpulse-test -p 127.0.0.1:8000:8000` with fake `-e` values and a dummy `DATABASE_URL` (fine because `create_engine` is lazy and `/api/health` skips the DB), `curl --fail --silent --show-error --retry 10 --retry-all-errors --retry-delay 2`, then `docker logs cricpulse-test` with `if: failure()` (so no `--rm`) |
| 7 | Pushed and opened the PR **before** piece 6, because the big picture was still "not clear but better" and seeing a real run helps. Piece 6 went in as a second commit, which shows CI re-running on every push to the PR. |

### CI concepts already explained

Don't repeat these unless asked:

- CI doesn't test anything itself: it clones the PR's code onto a fresh machine and runs the user's usual commands. The **exit code** (0 or not) decides ✅/❌. A table comparing "you on your Mac" with "the robot" helped.
- `.gitignore` (what goes into git) vs `.dockerignore` (what goes into the image). The user thought the tests weren't committed; they are.
- Job = one machine; jobs run in parallel unless `needs:`. Each job has to check out the code again.
- `uses:` (a ready-made action, like a library function) vs `run:` (a shell command); `with:` = inputs to an action; `@v7` pins the major version.
- A service container vs compose's `db`; `env:` at service level vs job level; why `trust` is fine in CI but not in production.
- Never put real secrets in a workflow file; the real SSH key for CD goes into GitHub Secrets.
- Parallel jobs vs `needs:`: trade-offs (speed and seeing all failures at once, vs a pipeline and saved minutes).

## Remaining plan

**Part B: server**

5. Elastic IP. Security group: port 22 from the user's IP only, 80 and 443 open, **never** 8000 or 5432.
6. Point the DuckDNS subdomain at the Elastic IP.
7. Install Docker, the compose plugin, nginx and certbot. Add a 2 GB swap file, because a t3.micro has 1 GB of RAM.
8. `git clone` the repo. Create a production `.env` with a **new** `JWT_SECRET`, admin password hash and DB password.
9. `docker compose up -d --build`, then `curl 127.0.0.1:8000/api/health`.
10. nginx serves `frontend/` and proxies `/api/` to `127.0.0.1:8000`.
11. `certbot --nginx` for HTTPS. Add nginx `limit_req` on `/api/auth/login`. Set `CORS_ORIGINS` if needed. The admin login must not go live before HTTPS and rate limiting are in place.

**Part C: GitHub Actions.** Step 12 (CI) was moved first and is written; see **Next step** above. Only step 13 (CD) is left.

12. `.github/workflows/ci.yml` runs on pull requests to `main`.
    - Postgres service container matching conftest: `cricket_dev@localhost:5432/cricbuzz_test` with trust auth.
    - Dummy env vars: `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `JWT_SECRET`, `DATABASE_URL`.
    - Run `uv run pytest`.
    - `docker build`, run the container in the background, `curl /api/health`.
13. `.github/workflows/cd.yml` runs on push to `main`.
    - SSH to EC2, using the key and host from GitHub Secrets.
    - `git pull && docker compose up -d --build`.
    - Health check.
