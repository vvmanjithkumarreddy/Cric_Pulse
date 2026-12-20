-- The last 5 matches one player batted or bowled in, newest first. Parameter is player_id.
-- Batting columns are null if the player didn't bat in that match; bowling columns are null
-- if they didn't bowl. The opponent comes from the innings, not from players.team_id,
-- so it stays right if the player later moves to another team.
WITH player_balls AS (
    SELECT i.match_id,
           d.striker_id, d.non_striker_id, d.bowler_id, d.player_out_id,
           d.runs_batter, d.extra_type, d.wicket_type,
           d.runs_batter + CASE WHEN d.extra_type IN ('wide', 'no_ball') THEN d.runs_extras ELSE 0 END AS conceded,
           d.extra_type IS NULL OR d.extra_type IN ('bye', 'leg_bye') AS is_legal,
           CASE WHEN d.bowler_id = :player_id THEN i.batting_team_id ELSE i.bowling_team_id END AS opponent_id
    FROM deliveries d
    JOIN innings i ON i.id = d.innings_id
    WHERE :player_id IN (d.striker_id, d.non_striker_id, d.bowler_id)
),
per_match AS (
    SELECT match_id,
           min(opponent_id) AS opponent_id,
           bool_or(:player_id IN (striker_id, non_striker_id)) AS batted,
           coalesce(sum(runs_batter) FILTER (WHERE striker_id = :player_id), 0) AS runs,
           count(*) FILTER (WHERE striker_id = :player_id AND extra_type IS DISTINCT FROM 'wide') AS balls,
           count(*) FILTER (WHERE player_out_id = :player_id) > 0 AS is_out,
           bool_or(bowler_id = :player_id) AS bowled,
           count(*) FILTER (WHERE bowler_id = :player_id AND wicket_type <> 'run_out') AS wickets,
           coalesce(sum(conceded) FILTER (WHERE bowler_id = :player_id), 0) AS runs_conceded,
           count(*) FILTER (WHERE bowler_id = :player_id AND is_legal) AS legal_balls
    FROM player_balls
    GROUP BY match_id
)
SELECT m.id AS match_id,
       m.start_time,
       m.status,
       t.short_name AS opponent,
       CASE WHEN pm.batted THEN pm.runs   END AS runs,
       CASE WHEN pm.batted THEN pm.balls  END AS balls,
       CASE WHEN pm.batted THEN pm.is_out END AS out,
       CASE WHEN pm.bowled THEN pm.wickets       END AS wickets,
       CASE WHEN pm.bowled THEN pm.runs_conceded END AS runs_conceded,
       CASE WHEN pm.bowled THEN concat(div(pm.legal_balls, 6), '.', mod(pm.legal_balls, 6)) END AS overs
FROM per_match pm
JOIN matches m ON m.id = pm.match_id
JOIN teams t ON t.id = pm.opponent_id
ORDER BY m.start_time DESC, m.id DESC
LIMIT 5;
