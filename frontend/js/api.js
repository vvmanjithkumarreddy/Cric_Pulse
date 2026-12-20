// Every call from the frontend to the backend lives in this file.

// Locally the pages come from serve.py on port 5500 and the API runs on port 8000:
// two different origins, so we give the full address (and CORS allows it).
// On the server, nginx serves the pages and the API from the same domain, so
// an empty base makes fetch("/api/teams") go to that same domain. No CORS needed.
const API_BASE = location.port === "5500" ? "http://localhost:8000" : "";

// FastAPI puts the reason for an error in "detail":
// plain text for our own errors (404, 409), a list for validation errors (422).
function errorMessage(body, fallback) {
  if (typeof body?.detail === "string") return body.detail;
  if (Array.isArray(body?.detail)) {
    return body.detail.map((item) => `${item.loc.at(-1)}: ${item.msg}`).join(". ");
  }
  return fallback;
}

// ---------- The admin's login token ----------
// sessionStorage keeps a value for this browser tab only: closing the tab logs you out.
// It is readable by any script on this site, which is why the token expires after a while.
const TOKEN_KEY = "cricpulse.adminToken";
const LOGIN_PATH = "/api/auth/login";

export const getToken = () => sessionStorage.getItem(TOKEN_KEY);
const saveToken = (token) => sessionStorage.setItem(TOKEN_KEY, token);
const clearToken = () => sessionStorage.removeItem(TOKEN_KEY);

// data: a JavaScript object sent as JSON (most endpoints).
// form: an object sent as form data, like an HTML <form> (the OAuth2 login needs this).
async function request(path, { method = "GET", data, form } = {}) {
  const options = { method, headers: {} };
  if (data !== undefined) {
    // Sending data: turn the JavaScript object into JSON text,
    // and tell the backend that the body is JSON.
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(data);
  } else if (form !== undefined) {
    // URLSearchParams turns { username: "admin" } into "username=admin".
    // fetch() then sets Content-Type: application/x-www-form-urlencoded for us.
    options.body = new URLSearchParams(form);
  }

  // Logged in? Show the token on every request. The backend ignores it on public
  // GETs and requires it on POST, PUT and DELETE.
  const token = getToken();
  if (token) options.headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    // 1. Send the HTTP request and wait for the response.
    response = await fetch(API_BASE + path, options);
  } catch {
    // fetch() only throws when there is no readable response:
    // the backend is down, or the browser blocked it because of CORS.
    throw new Error("Could not read a response from the backend. Is it running? Check the browser console for a CORS error.");
  }

  // 401 means "log in first": no token, or it expired or was changed.
  // Forget the token and go to the login page. Not for the login request itself:
  // there a 401 just means a wrong password, which the login page shows.
  if (response.status === 401 && path !== LOGIN_PATH) {
    clearToken();
    window.location.replace(token ? "login.html?reason=expired" : "login.html");
    throw new Error("Please log in.");
  }

  // 2. A 404, 409 or 500 does not throw, so check the status ourselves.
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(errorMessage(body, `${method} ${path} failed with status ${response.status}`));
  }

  // 3. Turn the JSON text into JavaScript objects (204 means there is no body).
  return response.status === 204 ? null : response.json();
}

// ---------- Admin login ----------
// The backend returns { access_token, token_type }. We keep the token for later requests.
export async function login(username, password) {
  const result = await request(LOGIN_PATH, { method: "POST", form: { username, password } });
  saveToken(result.access_token);
}
export const getMe = () => request("/api/auth/me");
// A JWT cannot be "switched off" on the server, so logging out means forgetting it here.
export const logout = () => clearToken();

export const getTeams = () => request("/api/teams");
export const getTeamPlayers = (teamId) => request(`/api/teams/${teamId}/players`);
export const createTeam = (team) => request("/api/teams", { method: "POST", data: team });
export const updateTeam = (teamId, team) => request(`/api/teams/${teamId}`, { method: "PUT", data: team });
export const deleteTeam = (teamId) => request(`/api/teams/${teamId}`, { method: "DELETE" });

export const createPlayer = (player) => request("/api/players", { method: "POST", data: player });
export const updatePlayer = (playerId, player) => request(`/api/players/${playerId}`, { method: "PUT", data: player });
export const deletePlayer = (playerId) => request(`/api/players/${playerId}`, { method: "DELETE" });
// Profile page: the player and their team, career batting and bowling, and the last 5 matches.
export const getPlayerProfile = (playerId) => request(`/api/players/${encodeURIComponent(playerId)}/profile`);

// status is optional. With a value it becomes a query string: /api/matches?status=live
export function getMatches(status) {
  const query = status ? `?${new URLSearchParams({ status })}` : "";
  return request(`/api/matches${query}`);
}
export const getMatch = (matchId) => request(`/api/matches/${encodeURIComponent(matchId)}`);
export const createMatch = (match) => request("/api/matches", { method: "POST", data: match });
export const updateMatch = (matchId, match) => request(`/api/matches/${matchId}`, { method: "PUT", data: match });
// PATCH changes only part of the match: here just its status (and the result when finishing).
// change: { status: "live" } or { status: "completed", result_text: "..." }
export const changeMatchStatus = (matchId, change) =>
  request(`/api/matches/${matchId}/status`, { method: "PATCH", data: change });
export const deleteMatch = (matchId) => request(`/api/matches/${matchId}`, { method: "DELETE" });
// The server works out the innings number and the bowling team; we only say who bats.
export const startInnings = (matchId, battingTeamId) =>
  request(`/api/matches/${matchId}/innings`, { method: "POST", data: { batting_team_id: battingTeamId } });
export const getScorecard = (inningsId) => request(`/api/innings/${inningsId}/scorecard`);

// ---------- Live scoring (one ball at a time) ----------
// Every ball of an innings, ordered by seq. The scoring panel works out who is on strike from these.
export const getDeliveries = (inningsId) => request(`/api/innings/${inningsId}/deliveries`);
// ball: { striker_id, non_striker_id, bowler_id, runs_batter, extra_type, runs_extras, wicket_type, player_out_id }
// The server works out seq, over_number and ball_number, and returns the saved ball (201).
export const recordDelivery = (inningsId, ball) =>
  request(`/api/innings/${inningsId}/deliveries`, { method: "POST", data: ball });
// Deletes the ball with the highest seq. 204: no body, so request() returns null.
export const undoLastDelivery = (inningsId) =>
  request(`/api/innings/${inningsId}/deliveries/last`, { method: "DELETE" });
