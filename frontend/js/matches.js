import { getMatches } from "./api.js";

const matchList = document.querySelector("#matches");
const matchStatus = document.querySelector("#match-status");
const tabs = document.querySelectorAll(".filter-tabs button");
let currentStatus = "";

function showStatus(message, isError = false) {
  matchStatus.textContent = message;
  matchStatus.classList.toggle("error", isError);
  matchStatus.hidden = !message;
}

// textContent (not innerHTML) so text from the database can never run as code.
function make(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// start_time arrives as an ISO string such as "2026-12-06T11:00:00-05:00".
// new Date() reads it, and toLocaleString shows it in the viewer's own time zone.
function formatStart(isoText) {
  return new Date(isoText).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function matchCard(match) {
  const link = make("a", "match-card");
  link.href = `match.html?id=${match.id}`;

  const top = make("div", "match-top");
  top.append(
    make("span", `status-pill ${match.status}`, match.status),
    make("span", "match-meta", `${match.venue} · ${formatStart(match.start_time)} · ${match.overs_limit} overs`),
  );

  // Badge and name share one element so they wrap onto a new line together.
  const teamLabel = (team) => {
    const label = make("span", "match-team");
    label.append(make("span", "badge", team.short_name), make("span", "team-name", team.name));
    return label;
  };
  const teams = make("div", "match-teams");
  teams.append(teamLabel(match.team1), make("span", "versus", "vs"), teamLabel(match.team2));

  link.append(top, teams);
  if (match.result_text) link.append(make("p", "result", match.result_text));

  const item = document.createElement("li");
  item.append(link);
  return item;
}

async function showMatches(status) {
  currentStatus = status;
  tabs.forEach((tab) => tab.setAttribute("aria-pressed", String(tab.dataset.status === status)));
  showStatus("Loading matches...");
  try {
    const matches = await getMatches(status);
    if (currentStatus !== status) return; // another tab was clicked meanwhile
    matchList.replaceChildren(...matches.map(matchCard));
    showStatus(matches.length ? "" : (status ? `No ${status} matches.` : "No matches yet."));
  } catch (error) {
    if (currentStatus !== status) return;
    matchList.replaceChildren();
    showStatus(error.message, true);
  }
}

tabs.forEach((tab) => tab.addEventListener("click", () => showMatches(tab.dataset.status)));
showMatches("");
