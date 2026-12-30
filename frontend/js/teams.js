import { getTeams, getTeamPlayers } from "./api.js";
import { playerLink } from "./cricket.js";

const teamList = document.querySelector("#teams");
const teamStatus = document.querySelector("#team-status");
const playerSection = document.querySelector("#players-section");
const playerHeading = document.querySelector("#players-heading");
const playerList = document.querySelector("#players");
const playerStatus = document.querySelector("#player-status");
let selectedTeamId = null;

function showStatus(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error", isError);
  element.hidden = !message;
}

// textContent (not innerHTML) so text from the database can never run as code.
function make(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

async function showPlayers(team, button) {
  selectedTeamId = team.id;
  teamList.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
  playerSection.hidden = false;
  playerHeading.textContent = `${team.name} players`;
  playerList.replaceChildren();
  showStatus(playerStatus, "Loading players...");
  try {
    const players = await getTeamPlayers(team.id);
    if (selectedTeamId !== team.id) return; // another team was clicked meanwhile
    playerList.replaceChildren(...players.map((player) => {
      const item = make("li", "player", "");
      item.append(playerLink(player.id, player.name), make("span", "role", player.role.replaceAll("_", " ")));
      return item;
    }));
    showStatus(playerStatus, players.length ? "" : "This team has no players yet.");
  } catch (error) {
    if (selectedTeamId === team.id) showStatus(playerStatus, error.message, true);
  }
}

async function showTeams() {
  try {
    const teams = await getTeams();
    // teams.html?team=3 opens that team's players straight away (the profile page links here).
    const wantedId = Number(new URLSearchParams(window.location.search).get("team"));
    let wanted = null;
    teamList.replaceChildren(...teams.map((team) => {
      const button = make("button", "team-card", "");
      button.type = "button";
      button.setAttribute("aria-pressed", "false");
      const text = make("span", "team-text", "");
      text.append(make("span", "team-name", team.name));
      if (team.home_ground) text.append(make("span", "team-ground", team.home_ground));
      button.append(make("span", "badge", team.short_name), text);
      button.addEventListener("click", () => showPlayers(team, button));
      if (team.id === wantedId) wanted = { team, button };
      return button;
    }));
    showStatus(teamStatus, teams.length ? "" : "No teams yet.");
    if (wanted) showPlayers(wanted.team, wanted.button);
  } catch (error) {
    showStatus(teamStatus, error.message, true);
  }
}

showTeams();
