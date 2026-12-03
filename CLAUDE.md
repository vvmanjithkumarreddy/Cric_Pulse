# Cricket score app (Cricbuzz-style POC)

A local, simplified cricket score site. It is a learning project: the user wants to understand the database, the backend, and how the frontend connects to the backend. They do not want to learn how to build the frontend.

## Who writes what

- **Frontend:** Claude writes all of it.
- **Backend:** shared. Claude builds one worked example per new concept; the user writes the rest and Claude reviews it. Do not write the user's endpoints or models unless they ask.
- **Database:** Claude drafts SQL, the user reviews it, then Claude applies it.
- **Scorecard SQL:** Claude writes it, in `db/queries/`. The user focuses on the backend and REST APIs.
- The user knows SQL, Python and intermediate FastAPI with SQLAlchemy, and basic HTML and CSS. Explain web concepts (HTTP, CORS, fetch, JSON) as they come up.

## Stack

- PostgreSQL 14 (Postgres.app) on `localhost:5432`, database `cricbuzz`, role `cricket_dev`
- FastAPI, SQLAlchemy 2.0 ORM (sync), psycopg 3, Pydantic; Python managed with `uv`
- HTML, CSS and plain JS with no build step

## Rules

- `db/schema.sql` and `db/seed.sql` are the source of truth. Save every table change there, including changes made through MCP. Models mirror the schema; never use `create_all()`.
- Use the ORM for CRUD and `text()` with bound parameters for scorecard totals. Never build SQL by joining strings with user input.
- Calculate scores from `deliveries`; do not store totals.
- All `fetch()` calls live in `frontend/js/api.js`.
- Keep `docs/api-contract.md` in step with the endpoints.
- Only touch the `cricbuzz` and `cricbuzz_test` databases. Never touch `dvdrental`, `superstore` or `Temp`.
- Admin has no login, so bind servers to localhost only.
- Use our own name and styling, not Cricbuzz branding or logos.
- Keep passwords in `.env`, which is never committed.
- Commit only when the user asks.

## Commands

`psql` is not on the PATH: `/Applications/Postgres.app/Contents/Versions/latest/bin/psql`

Once the backend and frontend exist:

```
cd backend  && uv run uvicorn app.main:app --reload --port 8000
cd frontend && python3 -m http.server 5500 --bind 127.0.0.1
cd backend  && uv run pytest
```

## Phases

0. Postgres and MCP
1. Schema and sample data
2. First full slice: `GET /api/teams` and the Teams page
3. CRUD
4. Match page
5. Live scoring
6. README and demo
