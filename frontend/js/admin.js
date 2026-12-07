import {
  getTeams, createTeam, updateTeam, deleteTeam,
  getTeamPlayers, createPlayer, updatePlayer, deletePlayer,
} from "./api.js";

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
  teamFormHeading.textContent = team ? `Edit ${team.name}` : "Create a team";
  teamSubmit.textContent = team ? "Save changes" : "Create team";
  teamCancel.hidden = !team;
}

function makeTeamRow(team) {
  return makeRow(
    [["row-name", `${team.name} (${team.short_name})`]],
    team.name,
    () => {
      setTeamFormMode(team);
      showStatus(teamFormStatus, "");
      teamForm.elements.name.focus();
    },
    (button) => removeTeam(team, button),
  );
}

// Reloads the team list and the two team dropdowns in the players part.
async function loadTeams() {
  try {
    const teams = await getTeams();
    teamList.replaceChildren(...teams.map(makeTeamRow));
    fillTeamSelects(teams);
    await loadPlayers();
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
  const data = { name: teamForm.elements.name.value, short_name: teamForm.elements.short_name.value };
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

loadTeams().then((loaded) => { if (loaded) showStatus(teamListStatus, ""); });
