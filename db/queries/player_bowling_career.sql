-- Career bowling for one player. Parameter is player_id. Always returns one row.
-- Same rules as bowling_scorecard.sql: byes and leg byes are not charged to the bowler,
-- and run outs are not bowler wickets.
WITH balls AS (
    SELECT d.innings_id,
           i.match_id,
           d.wicket_type,
           d.runs_batter + CASE WHEN d.extra_type IN ('wide', 'no_ball') THEN d.runs_extras ELSE 0 END AS conceded,
           d.extra_type IS NULL OR d.extra_type IN ('bye', 'leg_bye') AS is_legal
    FROM deliveries d
    JOIN innings i ON i.id = d.innings_id
    WHERE d.bowler_id = :player_id
),
per_innings AS (
    SELECT innings_id,
           match_id,
           sum(conceded)                                  AS runs,
           count(*) FILTER (WHERE is_legal)               AS legal_balls,
           count(*) FILTER (WHERE wicket_type <> 'run_out') AS wickets
    FROM balls
    GROUP BY innings_id, match_id
)
-- With no innings, the aggregates still give one row: counts are 0, best and averages are null.
SELECT count(DISTINCT match_id) AS matches,
       count(*)                 AS innings,
       concat(div(coalesce(sum(legal_balls), 0), 6), '.', mod(coalesce(sum(legal_balls), 0), 6)) AS overs,
       coalesce(sum(runs), 0)    AS runs,
       coalesce(sum(wickets), 0) AS wickets,
       -- Best figures: most wickets, then fewest runs.
       (array_agg(wickets ORDER BY wickets DESC, runs))[1] AS best_wickets,
       (array_agg(runs    ORDER BY wickets DESC, runs))[1] AS best_runs,
       round(sum(runs) * 1.0 / nullif(sum(wickets), 0), 2)     AS average,
       round(sum(runs) * 6.0 / nullif(sum(legal_balls), 0), 2) AS economy
FROM per_innings;
