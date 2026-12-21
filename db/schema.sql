-- Source of truth for the cricbuzz database. Run as cricket_dev on an empty database.

-- One-time database settings, run once per database (they are kept as comments
-- because the tests run this file, and the database name differs between the two):
--   ALTER DATABASE cricbuzz      SET timezone TO 'UTC';
--   ALTER DATABASE cricbuzz_test SET timezone TO 'UTC';
-- This makes Postgres send every timestamptz in UTC, so the API returns times ending in Z.
-- It applies to new connections only: restart uvicorn after running it.

CREATE TABLE teams (
    id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        text NOT NULL UNIQUE CHECK (btrim(name) <> ''),
    short_name  text NOT NULL UNIQUE CHECK (char_length(short_name) BETWEEN 2 AND 5)
);

CREATE TABLE players (
    id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    team_id  integer NOT NULL REFERENCES teams (id),
    name     text NOT NULL CHECK (btrim(name) <> ''),
    role     text NOT NULL CHECK (role IN ('batter', 'bowler', 'all_rounder', 'wicket_keeper')),
    -- Bio details (added 2026-12-21). Nullable: a player can be added before these are known.
    -- Age is not stored; it is worked out from date_of_birth. "Not in the future" is checked in Pydantic,
    -- because a CHECK using current_date would only be tested when a row is written.
    date_of_birth date CHECK (date_of_birth >= DATE '1900-01-01'),
    birth_place   text CHECK (btrim(birth_place) <> ''),
    UNIQUE (team_id, name)
);

CREATE TABLE matches (
    id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    team1_id     integer NOT NULL REFERENCES teams (id),
    team2_id     integer NOT NULL REFERENCES teams (id),
    venue        text NOT NULL,
    start_time   timestamptz NOT NULL,
    overs_limit  integer NOT NULL DEFAULT 20 CHECK (overs_limit BETWEEN 1 AND 50),
    status       text NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'live', 'completed')),
    result_text  text,
    CHECK (team1_id <> team2_id)
);

-- The backend checks that both teams belong to the match.
CREATE TABLE innings (
    id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    match_id         integer NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
    innings_number   integer NOT NULL CHECK (innings_number IN (1, 2)),
    batting_team_id  integer NOT NULL REFERENCES teams (id),
    bowling_team_id  integer NOT NULL REFERENCES teams (id),
    UNIQUE (match_id, innings_number),
    CHECK (batting_team_id <> bowling_team_id)
);

-- One row per ball bowled. Totals are calculated from here, never stored.
-- The backend checks that players belong to the right team.
CREATE TABLE deliveries (
    id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    innings_id      integer NOT NULL REFERENCES innings (id) ON DELETE CASCADE,
    seq             integer NOT NULL CHECK (seq >= 1),          -- 1, 2, 3... counts every ball
    over_number     integer NOT NULL CHECK (over_number >= 0),  -- 0 is the first over
    ball_number     integer NOT NULL CHECK (ball_number BETWEEN 1 AND 6),  -- repeats after a wide or no-ball
    striker_id      integer NOT NULL REFERENCES players (id),
    non_striker_id  integer NOT NULL REFERENCES players (id),
    bowler_id       integer NOT NULL REFERENCES players (id),
    runs_batter     integer NOT NULL DEFAULT 0 CHECK (runs_batter BETWEEN 0 AND 6),
    runs_extras     integer NOT NULL DEFAULT 0 CHECK (runs_extras >= 0),
    extra_type      text CHECK (extra_type IN ('wide', 'no_ball', 'bye', 'leg_bye')),
    wicket_type     text CHECK (wicket_type IN ('bowled', 'caught', 'lbw', 'run_out', 'stumped', 'hit_wicket')),
    player_out_id   integer REFERENCES players (id),
    UNIQUE (innings_id, seq),
    CHECK (striker_id <> non_striker_id),
    CHECK ((extra_type IS NULL) = (runs_extras = 0)),
    CHECK (extra_type IS NULL OR extra_type = 'no_ball' OR runs_batter = 0),
    CHECK ((wicket_type IS NULL) = (player_out_id IS NULL)),
    CHECK (player_out_id IN (striker_id, non_striker_id))
);

-- Primary keys and UNIQUE constraints already cover the other common lookups.
CREATE INDEX matches_status_start_idx ON matches (status, start_time);
