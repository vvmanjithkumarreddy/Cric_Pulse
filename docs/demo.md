# Demo script

A walkthrough of CricPulse in about 10 minutes, for showing the project to someone. Each step says what to do, then what to point out. The match numbers are those of a fresh setup (see "Reset the sample data" in the [README](../README.md)).

## Before you start

- Start both servers, as in the README: the backend on port 8000 and `serve.py` on port 5500.
- Log out of the admin page, so the demo starts from the login screen.
- Arrange two browser windows side by side: the **admin page** on the left, the **public pages** on the right.
- In the right-hand window, open the developer tools on the **Network** tab, filtered to **Fetch/XHR**.

## 1. The public site (2 min)

1. Open the **home page**. The strip shows the two live matches with their scores.
2. Open **Matches**, then click the **Completed** filter. In the Network tab, point out the request `GET /api/matches?status=completed` and its JSON answer.
3. Open match **1** (a completed match) to see the full scorecard: batting, bowling, extras.

**Point out:** no score is stored anywhere. The database holds one row per ball (2,290 of them), and the three SQL files in `db/queries/` add them up each time a scorecard is asked for. The page makes three requests in parallel: the match, then both innings' scorecards at the same time.

## 2. The API on its own (1 min)

1. Open <http://localhost:8000/docs>. Every endpoint is listed, with its request and response shapes.
2. Expand `GET /api/teams`, click **Try it out**, then **Execute**. It's the same JSON the Teams page uses.
3. Expand `POST /api/teams` and try it without logging in: the answer is `401 Not authenticated`.

**Point out:** the frontend is just one client of this API. All its `fetch()` calls are in one file, `frontend/js/api.js`. Reading is public; every write needs the admin's token.

## 3. Logging in (1 min)

1. In the left window, open **Admin**. With no token, it sends you to the login page.
2. Try a wrong password first, to show the error, then log in properly.

**Point out:** the password is never stored, only its Argon2 hash in `.env`. The server answers a correct login with a signed JWT. The page keeps it in `sessionStorage` and sends it as an `Authorization: Bearer ...` header on every request. When the token expires, the page sends you back to the login screen.

## 4. Setting up a match (1 min)

1. In **Create a match**, choose the same team twice and submit. The backend answers `422`, and the form shows its message.
2. Fix it: two different teams, any venue, a start time, and **2** overs. Create it.
3. In the match list, click **Start match**, then **Innings 1: … bats** for one of the teams.

**Point out:** the rules about what is allowed when come from the backend, not the page. A live match can't be edited or deleted, and innings 2 can only be started by the other team.

## 5. Live scoring (3 min)

1. Click **Score innings 1** on the new match. Pick the striker, non-striker and bowler.
2. In the right window, open the new match's page. It shows "Live: updated …".
3. Record a few balls and watch the right-hand page catch up within 10 seconds:
   - **4**: a boundary
   - **1**: the batters swap ends, and the panel swaps the striker for you
   - **Extra: Wide**, then **0**: the next ball has the same over and ball number, because a wide is bowled again
   - **Wicket: Caught**: only **0** can be tapped now, because no runs are scored on a catch. Record it, then choose the new batter.
4. Finish the over. The panel swaps the batters and clears the bowler, so you pick a new one.
5. Click **Undo last ball** and confirm. The ball disappears, the score goes back, and the players return to where they were.

**Point out:**
- The browser only sends who batted, who bowled and what happened. The server works out where the ball goes.
- The panel doesn't remember who's on strike in memory. It works it out from the last ball in the database, which is why a page reload or an undo can't confuse it.
- The match page polls: every 10 seconds it asks again, because HTTP can't push to the browser. It pauses when the tab is hidden and stops once the match is completed.

## 6. The backend protects the data (1 min)

The panel stops honest mistakes, but the API is what really guards the data. Show it in `/docs`:

1. Click **Authorize** at the top and log in with the admin account.
2. Run `GET /api/matches/{match_id}` for the new match and note the innings `id`.
3. Run `POST /api/innings/{innings_id}/deliveries` with a ball that can't happen. Use real player ids from the match's two teams, and use your current striker and non-striker:

   ```json
   { "striker_id": 23, "non_striker_id": 24, "bowler_id": 34,
     "runs_batter": 4, "wicket_type": "bowled", "player_out_id": 23 }
   ```

   The answer is `422`: "No runs can be scored on a wicket that isn't a run out".
4. Send a ball with the batter who was caught in step 5 as the striker. The answer is `409`: "A batter in this delivery is already out".

**Point out:** there are three layers of checks. A `422` comes from the Pydantic schema, for a request that makes no sense on its own. A `409` comes from the endpoint, for a request that clashes with what's already in the database. PostgreSQL `CHECK` constraints sit underneath both.

## 7. Ending the innings and the match (1 min)

1. Keep scoring until the 2 overs are bowled. The run buttons are disabled and the panel says "The innings is over".
2. Back in the match list, start innings 2 and score a ball or two. The match page now shows "Target …: need … runs from … balls".
3. Click **End match** and type a result. The public page shows the result and stops polling.

## 8. The tests (30 s)

```bash
cd backend && uv run pytest
```

**Point out:** the tests use their own database, `cricbuzz_test`. They rebuild it with `alembic upgrade head`, the same command each deploy runs on the live database.

## After the demo

The demo match stays in the database. To go back to the sample data, follow "Reset the sample data" in the README.
