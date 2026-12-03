-- Batting card for one innings. Parameter is innings_id.
WITH appearances AS (
    -- Everyone who batted, including a non-striker who never faced a ball.
    -- The striker sorts just before the non-striker on the same ball.
    SELECT striker_id AS player_id, seq * 2 AS position
    FROM deliveries WHERE innings_id = :innings_id
    UNION ALL
    SELECT non_striker_id, seq * 2 + 1
    FROM deliveries WHERE innings_id = :innings_id
),
batters AS (
    SELECT player_id, min(position) AS first_position
    FROM appearances
    GROUP BY player_id
),
scores AS (
    SELECT striker_id AS player_id,
           sum(runs_batter) AS runs,
           count(*) FILTER (WHERE extra_type IS DISTINCT FROM 'wide') AS balls,
           count(*) FILTER (WHERE runs_batter = 4) AS fours,
           count(*) FILTER (WHERE runs_batter = 6) AS sixes
    FROM deliveries
    WHERE innings_id = :innings_id
    GROUP BY striker_id
)
SELECT p.id AS player_id,
       p.name,
       coalesce(s.runs, 0)  AS runs,
       coalesce(s.balls, 0) AS balls,
       coalesce(s.fours, 0) AS fours,
       coalesce(s.sixes, 0) AS sixes,
       round(s.runs * 100.0 / nullif(s.balls, 0), 2) AS strike_rate,
       coalesce(w.wicket_type, 'not out') AS how_out,
       CASE WHEN w.wicket_type <> 'run_out' THEN b.name END AS out_to_bowler
FROM batters bt
JOIN players p ON p.id = bt.player_id
LEFT JOIN scores s ON s.player_id = bt.player_id
LEFT JOIN deliveries w ON w.innings_id = :innings_id AND w.player_out_id = bt.player_id
LEFT JOIN players b ON b.id = w.bowler_id
ORDER BY bt.first_position;
