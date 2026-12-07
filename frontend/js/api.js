// Every call from the frontend to the backend lives in this file.

const API_BASE = "http://localhost:8000";

// FastAPI puts the reason for an error in "detail":
// plain text for our own errors (404, 409), a list for validation errors (422).
function errorMessage(body, fallback) {
  if (typeof body?.detail === "string") return body.detail;
  if (Array.isArray(body?.detail)) {
    return body.detail.map((item) => `${item.loc.at(-1)}: ${item.msg}`).join(". ");
  }
  return fallback;
}

async function request(path, { method = "GET", data } = {}) {
  const options = { method };
  if (data !== undefined) {
    // Sending data: turn the JavaScript object into JSON text,
    // and tell the backend that the body is JSON.
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(data);
  }

  let response;
  try {
    // 1. Send the HTTP request and wait for the response.
    response = await fetch(API_BASE + path, options);
  } catch {
    // fetch() only throws when there is no readable response:
    // the backend is down, or the browser blocked it because of CORS.
    throw new Error("Could not read a response from the backend. Is it running? Check the browser console for a CORS error.");
  }

  // 2. A 404, 409 or 500 does not throw, so check the status ourselves.
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(errorMessage(body, `${method} ${path} failed with status ${response.status}`));
  }

  // 3. Turn the JSON text into JavaScript objects (204 means there is no body).
  return response.status === 204 ? null : response.json();
}

export const getTeams = () => request("/api/teams");
export const getTeamPlayers = (teamId) => request(`/api/teams/${teamId}/players`);
export const createTeam = (team) => request("/api/teams", { method: "POST", data: team });
export const updateTeam = (teamId, team) => request(`/api/teams/${teamId}`, { method: "PUT", data: team });
export const deleteTeam = (teamId) => request(`/api/teams/${teamId}`, { method: "DELETE" });

export const createPlayer = (player) => request("/api/players", { method: "POST", data: player });
export const updatePlayer = (playerId, player) => request(`/api/players/${playerId}`, { method: "PUT", data: player });
export const deletePlayer = (playerId) => request(`/api/players/${playerId}`, { method: "DELETE" });
