// Every call from the frontend to the backend lives in this file.

const API_BASE = "http://localhost:8000";

async function request(path) {
  let response;
  try {
    // 1. Send the HTTP request and wait for the response.
    response = await fetch(API_BASE + path);
  } catch {
    // fetch() only throws when there is no readable response:
    // the backend is down, or the browser blocked it because of CORS.
    throw new Error("Could not read a response from the backend. Is it running? Check the browser console for a CORS error.");
  }

  // 2. A 404 or 500 does not throw, so check the status ourselves.
  if (!response.ok) {
    throw new Error(`GET ${path} failed with status ${response.status}`);
  }

  // 3. Turn the JSON text into JavaScript objects.
  return response.json();
}

export const getTeams = () => request("/api/teams");
export const getTeamPlayers = (teamId) => request(`/api/teams/${teamId}/players`);
