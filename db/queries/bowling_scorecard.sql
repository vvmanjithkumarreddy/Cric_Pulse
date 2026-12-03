-- Bowling card for one innings. Parameter is innings_id.
-- Byes and leg byes are not charged to the bowler. Run outs are not bowler wickets.
WITH balls AS (
    SELECT bowler_id, over_number, seq, extra_type, wicket_type,
           runs_batter + CASE WHEN extra_type IN ('wide', 'no_ball') THEN runs_extras ELSE 0 END AS conceded,
           extra_type IS NULL OR extra_type IN ('bye', 'leg_bye') AS is_legal
    FROM deliveries
    WHERE innings_id = :innings_id
),
overs AS (
    SELECT bowler_id, over_number,
           min(seq) AS first_seq,
           sum(conceded) AS conceded,
           count(*) FILTER (WHERE is_legal) AS legal_balls,
           count(*) FILTER (WHERE wicket_type <> 'run_out') AS wickets,
           count(*) FILTER (WHERE extra_type = 'wide') AS wides,
           count(*) FILTER (WHERE extra_type = 'no_ball') AS no_balls
    FROM balls
    GROUP BY bowler_id, over_number
)
SELECT p.id AS player_id,
       p.name,
       concat(div(sum(o.legal_balls), 6), '.', mod(sum(o.legal_balls), 6)) AS overs,
       count(*) FILTER (WHERE o.legal_balls = 6 AND o.conceded = 0) AS maidens,
       sum(o.conceded) AS runs,
       sum(o.wickets) AS wickets,
       round(sum(o.conceded) * 6.0 / nullif(sum(o.legal_balls), 0), 2) AS economy,
       sum(o.wides) AS wides,
       sum(o.no_balls) AS no_balls
FROM overs o
JOIN players p ON p.id = o.bowler_id
GROUP BY p.id, p.name
ORDER BY min(o.first_seq);
