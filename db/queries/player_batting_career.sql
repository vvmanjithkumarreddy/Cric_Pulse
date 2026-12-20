-- Career batting for one player. Parameter is player_id. Always returns one row.
-- An innings counts as batted if the player was the striker or the non-striker on any ball,
-- so a non-striker who never faced a ball still has an innings (0 not out, or run out).
-- A wide is not a ball faced, as in batting_scorecard.sql.
WITH batted AS (
    SELECT DISTINCT innings_id
    FROM deliveries
    WHERE :player_id IN (striker_id, non_striker_id)
),
per_innings AS (
    SELECT i.id AS innings_id,
           i.match_id,
           coalesce(sum(d.runs_batter) FILTER (WHERE d.striker_id = :player_id), 0) AS runs,
           count(*) FILTER (WHERE d.striker_id = :player_id AND d.extra_type IS DISTINCT FROM 'wide') AS balls,
           count(*) FILTER (WHERE d.striker_id = :player_id AND d.runs_batter = 4) AS fours,
           count(*) FILTER (WHERE d.striker_id = :player_id AND d.runs_batter = 6) AS sixes,
           count(*) FILTER (WHERE d.player_out_id = :player_id) > 0 AS is_out
    FROM batted b
    JOIN innings i ON i.id = b.innings_id
    JOIN deliveries d ON d.innings_id = b.innings_id
    GROUP BY i.id, i.match_id
)
-- With no innings, the aggregates still give one row: counts are 0, max() is null.
SELECT count(DISTINCT match_id)                AS matches,
       count(*)                                AS innings,
       coalesce(sum(runs), 0)                  AS runs,
       coalesce(sum(balls), 0)                 AS balls,
       count(*) FILTER (WHERE NOT is_out)      AS not_outs,
       max(runs)                               AS highest,
       -- If the best score was made twice, out and not out, show it as not out (false sorts first).
       (array_agg(NOT is_out ORDER BY runs DESC, is_out))[1] AS highest_not_out,
       -- Average is runs per dismissal, so it stays null until the player is out once.
       round(sum(runs) * 1.0 / nullif(count(*) FILTER (WHERE is_out), 0), 2) AS average,
       round(sum(runs) * 100.0 / nullif(sum(balls), 0), 2)                   AS strike_rate,
       coalesce(sum(fours), 0)                 AS fours,
       coalesce(sum(sixes), 0)                 AS sixes,
       count(*) FILTER (WHERE runs BETWEEN 50 AND 99) AS fifties,
       count(*) FILTER (WHERE runs >= 100)     AS hundreds
FROM per_innings;
