import {
  getToken, getMe, logout,
  getTeams, createTeam, updateTeam, deleteTeam,
  getTeamPlayers, createPlayer, updatePlayer, deletePlayer,
  getMatches, getMatch, createMatch, updateMatch, changeMatchStatus, deleteMatch, startInnings,
} from "./api.js";
import { openScoring, refreshScoring, resumeScoring } from "./scoring.js";

// ---------- Shared helpers ----------

function showStatus(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error", isError);
}

function makeButton(text, label, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "secondary";
  button.textContent = text;
  button.setAttribute("aria-label", label);
  button.addEventListener("click", () => onClick(button));
  return button;
}

// One list row: some text spans, then Edit and Delete buttons.
// textContent (not innerHTML) so text from the database can never run as code.
function makeRow(texts, itemName, onEdit, onDelete) {
  const row = document.createElement("li");
  for (const [className, text] of texts) {
    const span = document.createElement("span");
    span.className = className;
    span.textContent = text;
    row.append(span);
  }
  row.append(
    makeButton("Edit", `Edit ${itemName}`, onEdit),
    makeButton("Delete", `Delete ${itemName}`, onDelete),
  );
  return row;
}

// ---------- Teams ----------

const teamForm = document.querySelector("#team-form");
const teamFormHeading = document.querySelector("#team-form-heading");
const teamFormStatus = document.querySelector("#team-form-status");
const teamSubmit = document.querySelector("#team-submit");
const teamCancel = document.querySelector("#team-cancel");
const teamList = document.querySelector("#team-list");
const teamListStatus = document.querySelector("#team-list-status");
let editingTeamId = null; // null: the form creates a team. A number: it updates that team.

function setTeamFormMode(team) {
  editingTeamId = team ? team.id : null;
  teamForm.elements.name.value = team ? team.name : "";
  teamForm.elements.short_name.value = team ? team.short_name : "";
  teamForm.elements.home_ground.value = team?.home_ground ?? "";
  teamFormHeading.textContent = team ? `Edit ${team.name}` : "Create a team";
  teamSubmit.textContent = team ? "Save changes" : "Create team";
  teamCancel.hidden = !team;
}

function makeTeamRow(team) {
  return makeRow(
    [["row-name", `${team.name} (${team.short_name})`], ["row-ground", team.home_ground ?? "No home ground"]],
    team.name,
    () => {
      setTeamFormMode(team);
      showStatus(teamFormStatus, "");
      teamForm.elements.name.focus();
    },
    (button) => removeTeam(team, button),
  );
}

// Reloads the team list, every team dropdown, the players and the matches
// (a renamed team shows its new name in the match list too).
async function loadTeams() {
  try {
    const teams = await getTeams();
    teamList.replaceChildren(...teams.map(makeTeamRow));
    fillTeamSelects(teams);
    fillMatchTeamSelects(teams);
    await Promise.all([loadPlayers(), loadMatches()]);
    return true;
  } catch (error) {
    showStatus(teamListStatus, error.message, true);
    return false;
  }
}

async function removeTeam(team, button) {
  if (!confirm(`Delete ${team.name}? This cannot be undone.`)) return;
  button.disabled = true;
  try {
    await deleteTeam(team.id);
    if (editingTeamId === team.id) setTeamFormMode(null);
    if (await loadTeams()) showStatus(teamListStatus, `Deleted ${team.name}.`);
  } catch (error) {
    showStatus(teamListStatus, `${team.name}: ${error.message}`, true);
    button.disabled = false;
  }
}

teamForm.addEventListener("submit", async (event) => {
  event.preventDefault(); // stop the browser from reloading the page
  const data = {
    name: teamForm.elements.name.value,
    short_name: teamForm.elements.short_name.value,
    home_ground: teamForm.elements.home_ground.value.trim() || null,
  };
  const id = editingTeamId;
  teamSubmit.disabled = true;
  showStatus(teamFormStatus, "Saving...");
  try {
    const team = id === null ? await createTeam(data) : await updateTeam(id, data);
    if (editingTeamId === id) setTeamFormMode(null);
    showStatus(teamFormStatus, `${id === null ? "Created" : "Updated"} ${team.name} (id ${team.id}).`);
    await loadTeams();
  } catch (error) {
    showStatus(teamFormStatus, error.message, true);
  } finally {
    teamSubmit.disabled = false;
  }
});

teamCancel.addEventListener("click", () => {
  setTeamFormMode(null);
  showStatus(teamFormStatus, "");
});

// ---------- Players ----------

const playerForm = document.querySelector("#player-form");
const playerFormHeading = document.querySelector("#player-form-heading");
const playerFormStatus = document.querySelector("#player-form-status");
const playerSubmit = document.querySelector("#player-submit");
const playerCancel = document.querySelector("#player-cancel");
const playerListTeam = document.querySelector("#player-list-team");
const playerList = document.querySelector("#player-list");
const playerListStatus = document.querySelector("#player-list-status");
let editingPlayerId = null; // null: the form adds a player. A number: it updates that player.

const roleLabel = (role) => role.replaceAll("_", " ");

// Both dropdowns list every team. Keep the current choice if that team still exists.
function fillTeamSelects(teams) {
  for (const select of [playerForm.elements.team_id, playerListTeam]) {
    const previous = select.value;
    select.replaceChildren(...teams.map((team) => new Option(`${team.name} (${team.short_name})`, team.id)));
    if (teams.some((team) => String(team.id) === previous)) select.value = previous;
  }
}

function setPlayerFormMode(player) {
  editingPlayerId = player ? player.id : null;
  playerForm.elements.team_id.value = String(player ? player.team_id : playerListTeam.value);
  playerForm.elements.name.value = player ? player.name : "";
  playerForm.elements.role.value = player ? player.role : "";
  // A date input reads and writes "YYYY-MM-DD", the same text the API uses.
  playerForm.elements.date_of_birth.value = player?.date_of_birth ?? "";
  playerForm.elements.birth_place.value = player?.birth_place ?? "";
  playerForm.elements.country.value = player?.country ?? "";
  playerFormHeading.textContent = player ? `Edit ${player.name}` : "Add a player";
  playerSubmit.textContent = player ? "Save changes" : "Add player";
  playerCancel.hidden = !player;
}

function makePlayerRow(player) {
  return makeRow(
    [["row-name", player.name], ["role", roleLabel(player.role)]],
    player.name,
    () => {
      setPlayerFormMode(player);
      showStatus(playerFormStatus, "");
      playerForm.elements.name.focus();
    },
    (button) => removePlayer(player, button),
  );
}

// Shows the players of the team chosen in "Show players for".
async function loadPlayers() {
  const teamId = playerListTeam.value;
  if (!teamId) {
    playerList.replaceChildren();
    showStatus(playerListStatus, "Create a team first.");
    return true;
  }
  try {
    const players = await getTeamPlayers(teamId);
    if (playerListTeam.value !== teamId) return false; // another team was picked meanwhile
    playerList.replaceChildren(...players.map(makePlayerRow));
    showStatus(playerListStatus, players.length ? "" : "This team has no players yet.");
    return true;
  } catch (error) {
    showStatus(playerListStatus, error.message, true);
    return false;
  }
}

async function removePlayer(player, button) {
  if (!confirm(`Delete ${player.name}? This cannot be undone.`)) return;
  button.disabled = true;
  try {
    await deletePlayer(player.id);
    if (editingPlayerId === player.id) setPlayerFormMode(null);
    if (await loadPlayers()) showStatus(playerListStatus, `Deleted ${player.name}.`);
  } catch (error) {
    showStatus(playerListStatus, `${player.name}: ${error.message}`, true);
    button.disabled = false;
  }
}

playerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  // The <select> gives text ("3"); the API expects a number, so convert it.
  // No team chosen sends null, and the backend answers with a 422.
  const data = {
    team_id: playerForm.elements.team_id.value ? Number(playerForm.elements.team_id.value) : null,
    name: playerForm.elements.name.value,
    role: playerForm.elements.role.value,
    // Always sent, even when empty: PUT replaces the whole player, so a missing field would become null.
    // An empty box means "not known" and is sent as null.
    date_of_birth: playerForm.elements.date_of_birth.value || null,
    birth_place: playerForm.elements.birth_place.value.trim() || null,
    country: playerForm.elements.country.value.trim() || null,
  };
  const id = editingPlayerId;
  playerSubmit.disabled = true;
  showStatus(playerFormStatus, "Saving...");
  try {
    const player = id === null ? await createPlayer(data) : await updatePlayer(id, data);
    if (editingPlayerId === id) setPlayerFormMode(null);
    showStatus(playerFormStatus, `${id === null ? "Added" : "Updated"} ${player.name} (id ${player.id}).`);
    // Show the team the player is now in, so the change is visible in the list.
    playerListTeam.value = String(player.team_id);
    if (editingPlayerId === null) playerForm.elements.team_id.value = String(player.team_id);
    await loadPlayers();
  } catch (error) {
    showStatus(playerFormStatus, error.message, true);
  } finally {
    playerSubmit.disabled = false;
  }
});

playerCancel.addEventListener("click", () => {
  setPlayerFormMode(null);
  showStatus(playerFormStatus, "");
});

// Picking a team in the list also makes it the default team for a new player.
playerListTeam.addEventListener("change", () => {
  if (editingPlayerId === null) playerForm.elements.team_id.value = playerListTeam.value;
  loadPlayers();
});

// ---------- Matches ----------

const matchForm = document.querySelector("#match-form");
const matchFormHeading = document.querySelector("#match-form-heading");
const matchFormStatus = document.querySelector("#match-form-status");
const matchSubmit = document.querySelector("#match-submit");
const matchCancel = document.querySelector("#match-cancel");
const matchListFilter = document.querySelector("#match-list-filter");
const matchList = document.querySelector("#match-list");
const matchListStatus = document.querySelector("#match-list-status");
let editingMatchId = null; // null: the form creates a match. A number: it updates that match.

// The API speaks ISO 8601 with a time zone ("2026-12-20T08:30:00Z").
// <input type="datetime-local"> speaks local time with no zone ("2026-12-20T14:00").

// Local input → ISO in UTC. new Date() reads the input as the browser's local time,
// and toISOString() writes it in UTC with a Z, so the backend's AwareDatetime accepts it.
// An empty input is sent as "" so you can see the backend's 422.
const localInputToIso = (value) => (value ? new Date(value).toISOString() : "");

// ISO from the API → local input value: shift by the browser's offset, keep "YYYY-MM-DDTHH:MM".
function isoToLocalInput(isoText) {
  const date = new Date(isoText);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

const formatStart = (isoText) =>
  new Date(isoText).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

// Both match dropdowns start with "Choose a team", sent as null (backend answers 422).
function fillMatchTeamSelects(teams) {
  for (const select of [matchForm.elements.team1_id, matchForm.elements.team2_id]) {
    const previous = select.value;
    select.replaceChildren(
      new Option("Choose a team", ""),
      ...teams.map((team) => new Option(`${team.name} (${team.short_name})`, team.id)),
    );
    if (teams.some((team) => String(team.id) === previous)) select.value = previous;
  }
}

function setMatchFormMode(match) {
  editingMatchId = match ? match.id : null;
  const fields = matchForm.elements;
  fields.team1_id.value = match ? String(match.team1.id) : "";
  fields.team2_id.value = match ? String(match.team2.id) : "";
  fields.venue.value = match ? match.venue : "";
  fields.start_time.value = match ? isoToLocalInput(match.start_time) : "";
  fields.overs_limit.value = match ? String(match.overs_limit) : "20";
  matchFormHeading.textContent = match
    ? `Edit ${match.team1.short_name} vs ${match.team2.short_name}`
    : "Create a match";
  matchSubmit.textContent = match ? "Save changes" : "Create match";
  matchCancel.hidden = !match;
}

// The buttons depend on the status, following the backend's rules:
// upcoming → Edit, Start, Delete.  live → End match.  completed → nothing.
function makeMatchRow(match) {
  const name = `${match.team1.short_name} vs ${match.team2.short_name}`;
  const row = document.createElement("li");

  const info = document.createElement("div");
  info.className = "match-info";
  const title = document.createElement("a");
  title.className = "row-title";
  title.href = `match.html?id=${match.id}`;
  const pill = document.createElement("span");
  pill.className = `status-pill ${match.status}`;
  pill.textContent = match.status;
  const teams = document.createElement("span");
  teams.className = "row-teams";
  teams.textContent = `${match.team1.name} vs ${match.team2.name}`;
  title.append(pill, teams);
  const meta = document.createElement("span");
  meta.className = "match-meta";
  meta.textContent = `#${match.id} · ${match.venue} · ${formatStart(match.start_time)} · ${match.overs_limit} overs`;
  info.append(title, meta);
  if (match.result_text) {
    const result = document.createElement("span");
    result.className = "row-result";
    result.textContent = match.result_text;
    info.append(result);
  }
  row.append(info);

  if (match.status === "upcoming") {
    const start = makeButton("Start match", `Start ${name}`, (button) => startMatch(match, name, button));
    start.classList.add("start");
    row.append(
      makeButton("Edit", `Edit ${name}`, () => {
        setMatchFormMode(match);
        showStatus(matchFormStatus, "");
        matchForm.elements.team1_id.focus();
      }),
      start,
      makeButton("Delete", `Delete ${name}`, (button) => removeMatch(match, name, button)),
    );
  } else if (match.status === "live") {
    // Score the latest innings in the scoring panel (js/scoring.js).
    if (match.innings?.length) {
      const score = makeButton(`Score innings ${match.innings.length}`, `Score ${name}`, () => openScoring(match.id));
      score.classList.add("start");
      row.append(score);
    }
    row.append(...inningsButtons(match, name));
    const end = makeButton("End match", `End ${name}`, (button) => endMatch(match, name, button));
    end.classList.add("start");
    row.append(end);
  }
  return row;
}

// Live matches only. match.innings comes from GET /api/matches/{id} (see loadMatches).
// No innings yet: one button per team ("GBG bats").
// Innings 1 started: one button for the other team. Both started: nothing to add.
function inningsButtons(match, name) {
  const innings = match.innings ?? [];
  if (innings.length >= 2) return [];
  const teams = innings.length === 0
    ? [match.team1, match.team2]
    : [match.team1.id === innings[0].batting_team.id ? match.team2 : match.team1];
  const number = innings.length + 1;
  return teams.map((team) => makeButton(
    `Innings ${number}: ${team.short_name} bats`,
    `Start innings ${number} of ${name} with ${team.name} batting`,
    (button) => beginInnings(match, team, number, button),
  ));
}

let matchRequest = 0; // the latest load wins, if the filter changes while one is loading

async function loadMatches() {
  const status = matchListFilter.value;
  const thisRequest = ++matchRequest;
  try {
    const matches = await getMatches(status);
    // The list has no innings, so ask for the details of each live match (usually few).
    // Promise.all sends those requests at the same time.
    await Promise.all(matches.filter((m) => m.status === "live").map(async (m) => {
      m.innings = (await getMatch(m.id)).innings;
    }));
    if (thisRequest !== matchRequest) return false;
    matchList.replaceChildren(...matches.map(makeMatchRow));
    showStatus(matchListStatus, matches.length ? "" : (status ? `No ${status} matches.` : "No matches yet."));
    return true;
  } catch (error) {
    if (thisRequest === matchRequest) showStatus(matchListStatus, error.message, true);
    return false;
  }
}

// One helper for the three row actions: disable the button, call the API,
// reload the list, and show what happened (or the backend's error).
async function matchAction(button, apiCall, doneMessage, errorPrefix) {
  button.disabled = true;
  try {
    await apiCall();
    if (await loadMatches()) showStatus(matchListStatus, doneMessage);
    await refreshScoring(); // a new innings or an ended match changes what the panel shows
  } catch (error) {
    showStatus(matchListStatus, `${errorPrefix}: ${error.message}`, true);
    button.disabled = false;
  }
}

function startMatch(match, name, button) {
  if (!confirm(`Start ${name}? A live match can no longer be edited or deleted.`)) return;
  // PATCH /api/matches/{id}/status with { status: "live" }
  matchAction(button, () => changeMatchStatus(match.id, { status: "live" }), `${name} is now live.`, name);
}

function beginInnings(match, team, number, button) {
  const name = `${match.team1.short_name} vs ${match.team2.short_name}`;
  if (!confirm(`Start innings ${number} of ${name} with ${team.name} batting?`)) return;
  // POST /api/matches/{id}/innings with { batting_team_id }
  matchAction(button, () => startInnings(match.id, team.id), `Innings ${number} started: ${team.name} batting.`, name);
}

function endMatch(match, name, button) {
  // prompt() returns null on Cancel. An empty answer is still sent: the backend's 422 explains why.
  const resultText = prompt(`Result of ${name}, e.g. "${match.team1.name} won by 5 runs":`);
  if (resultText === null) return;
  matchAction(
    button,
    () => changeMatchStatus(match.id, { status: "completed", result_text: resultText }),
    `${name} is completed.`,
    name,
  );
}

function removeMatch(match, name, button) {
  if (!confirm(`Delete ${name} (match #${match.id})? This cannot be undone.`)) return;
  if (editingMatchId === match.id) setMatchFormMode(null);
  matchAction(button, () => deleteMatch(match.id), `Deleted ${name}.`, name);
}

matchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const fields = matchForm.elements;
  // <select> and number inputs give text; the API expects numbers.
  // Left empty: teams are sent as null (422), overs are left out so the backend uses 20.
  const data = {
    team1_id: fields.team1_id.value ? Number(fields.team1_id.value) : null,
    team2_id: fields.team2_id.value ? Number(fields.team2_id.value) : null,
    venue: fields.venue.value,
    start_time: localInputToIso(fields.start_time.value),
  };
  if (fields.overs_limit.value !== "") data.overs_limit = Number(fields.overs_limit.value);

  const id = editingMatchId;
  matchSubmit.disabled = true;
  showStatus(matchFormStatus, "Saving...");
  try {
    const match = id === null ? await createMatch(data) : await updateMatch(id, data);
    if (editingMatchId === id) setMatchFormMode(null);
    // A new match is upcoming; switch the list so it shows (the default is Live).
    if (id === null && !["", "upcoming"].includes(matchListFilter.value)) matchListFilter.value = "upcoming";
    showStatus(
      matchFormStatus,
      `${id === null ? "Created" : "Updated"} ${match.team1.short_name} vs ${match.team2.short_name} (match #${match.id}).`,
    );
    await loadMatches();
  } catch (error) {
    showStatus(matchFormStatus, error.message, true);
  } finally {
    matchSubmit.disabled = false;
  }
});

matchCancel.addEventListener("click", () => {
  setMatchFormMode(null);
  showStatus(matchFormStatus, "");
});

matchListFilter.addEventListener("change", () => {
  showStatus(matchListStatus, "Loading matches...");
  loadMatches();
});

// ---------- Sections (left menu) ----------

// The URL's #part names the section to show: admin.html#players. Changing it
// doesn't reload the page, and a reload keeps you in the same section.
const SECTIONS = ["teams", "players", "matches"];
const sideLinks = document.querySelectorAll(".admin-side a");

function showSection(name) {
  if (!SECTIONS.includes(name)) name = "teams";
  for (const section of SECTIONS) {
    document.querySelector(`#panel-${section}`).hidden = section !== name;
  }
  for (const link of sideLinks) {
    if (link.dataset.section === name) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

window.addEventListener("hashchange", () => showSection(location.hash.slice(1)));
showSection(location.hash.slice(1));

// ---------- Login check ----------

const authStatus = document.querySelector("#auth-status");
const adminContent = document.querySelector("#admin-content");
const adminUser = document.querySelector("#admin-user");
const logoutButton = document.querySelector("#logout");

logoutButton.addEventListener("click", () => {
  logout();
  window.location.replace("login.html?reason=logged_out");
});

// Ask the backend whether our token is still good before showing anything.
// No token: go to the login page. Expired or bad token: getMe() gets a 401,
// and api.js sends us to the login page.
async function start() {
  if (!getToken()) {
    window.location.replace("login.html");
    return;
  }
  try {
    const me = await getMe();
    adminUser.textContent = `Logged in as ${me.username}`;
    adminUser.hidden = false;
    logoutButton.hidden = false;
    authStatus.hidden = true;
    adminContent.hidden = false;
    if (await loadTeams()) showStatus(teamListStatus, "");
    await resumeScoring(); // reopen the scoring panel if it was open before a reload
    // The scoring panel lives in the Matches section, so show that section if it reopened.
    if (!document.querySelector("#scoring").hidden) location.hash = "matches";
  } catch (error) {
    showStatus(authStatus, error.message, true); // e.g. the backend is not running
  }
}

start();
