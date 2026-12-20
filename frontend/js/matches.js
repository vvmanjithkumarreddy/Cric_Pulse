import { getMatches } from "./api.js";

const matchArea = document.querySelector("#matches");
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

function matchList(matches) {
  const list = make("ul", "match-list");
  list.append(...matches.map(matchCard));
  return list;
}

const SHOWN_PER_GROUP = 5;
const byStart = (a, b) => new Date(a.start_time) - new Date(b.start_time);

// A button that switches to one of the tabs, e.g. "All completed matches →".
function tabLink(text, status) {
  const button = make("button", "link-button", text);
  button.type = "button";
  button.addEventListener("click", () => showMatches(status));
  return button;
}

// The "All" view: every live match, then the 5 latest completed, then the next 5 upcoming,
// each of the last two with a link to its own tab.
// There's no "finished at" time, so "latest completed" means the latest start time.
function matchGroups(matches) {
  const live = matches.filter((m) => m.status === "live");
  const completed = matches.filter((m) => m.status === "completed").sort(byStart).reverse();
  const upcoming = matches.filter((m) => m.status === "upcoming").sort(byStart);

  const group = (title, items, link) => {
    const section = make("section", "match-group");
    section.append(make("h2", "", title), matchList(items));
    if (link) section.append(link);
    return section;
  };

  const groups = [];
  if (live.length) groups.push(group("Live", live));
  if (completed.length) {
    groups.push(group("Recently completed", completed.slice(0, SHOWN_PER_GROUP),
      tabLink("All completed matches →", "completed")));
  }
  if (upcoming.length) {
    groups.push(group("Upcoming", upcoming.slice(0, SHOWN_PER_GROUP),
      tabLink("All upcoming matches →", "upcoming")));
  }
  return groups;
}

async function showMatches(status) {
  currentStatus = status;
  tabs.forEach((tab) => tab.setAttribute("aria-pressed", String(tab.dataset.status === status)));
  showStatus("Loading matches...");
  try {
    const matches = await getMatches(status);
    if (currentStatus !== status) return; // another tab was clicked meanwhile
    if (status) matchArea.replaceChildren(matchList(matches));
    else matchArea.replaceChildren(...matchGroups(matches));
    showStatus(matches.length ? "" : (status ? `No ${status} matches.` : "No matches yet."));
  } catch (error) {
    if (currentStatus !== status) return;
    matchArea.replaceChildren();
    showStatus(error.message, true);
  }
}

tabs.forEach((tab) => tab.addEventListener("click", () => showMatches(tab.dataset.status)));
showMatches("");
