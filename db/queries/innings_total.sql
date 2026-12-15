-- Total for one innings. Parameter is innings_id. Always returns exactly one row,
-- with zeros when the innings has no deliveries yet.
-- Wickets include run outs. Wides and no-balls are not legal balls, so they don't count toward overs.
SELECT coalesce(sum(runs_batter + runs_extras), 0) AS runs,
       count(wicket_type) AS wickets,
       concat(div(count(*) FILTER (WHERE extra_type IS NULL OR extra_type IN ('bye', 'leg_bye')), 6), '.',
              mod(count(*) FILTER (WHERE extra_type IS NULL OR extra_type IN ('bye', 'leg_bye')), 6)) AS overs,
       coalesce(sum(runs_extras), 0) AS extras,
       coalesce(sum(runs_extras) FILTER (WHERE extra_type = 'wide'), 0)    AS wides,
       coalesce(sum(runs_extras) FILTER (WHERE extra_type = 'no_ball'), 0) AS no_balls,
       coalesce(sum(runs_extras) FILTER (WHERE extra_type = 'bye'), 0)     AS byes,
       coalesce(sum(runs_extras) FILTER (WHERE extra_type = 'leg_bye'), 0) AS leg_byes
FROM deliveries
WHERE innings_id = :innings_id;
