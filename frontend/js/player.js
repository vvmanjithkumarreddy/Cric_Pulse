import { getPlayerProfile } from "./api.js";

// The player profile page: player.html?id=7.
// One request (GET /api/players/7/profile) brings everything the page shows.
// The page doesn't poll: career numbers only change when a ball is bowled, and a reload is enough.

const pageStatus = document.querySelector("#page-status");
const header = document.querySelector("#profile-header");
const cards = document.querySelector("#profile-cards");

function showStatus(message, isError = false) {
  pageStatus.textContent = message;
  pageStatus.classList.toggle("error", isError);
  pageStatus.hidden = !message;
}

// textContent (not innerHTML) so text from the database can never run as code.
function make(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// null means "can't be calculated yet" (never out, no balls, no wickets): shown as a dash.
const dash = "–";
const decimal = (value) => (value === null ? dash : Number(value).toFixed(2));
const highScore = (b) => (b.highest === null ? dash : `${b.highest}${b.highest_not_out ? "*" : ""}`);
const bestFigures = (b) => (b.best_wickets === null ? dash : `${b.best_wickets}/${b.best_runs}`);

const shortDate = (isoText) =>
  new Date(isoText).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// columns: [heading, (row) => text or an element, CSS class ("num" right-aligns numbers)]
function makeTable(caption, columns, rows) {
  const table = make("table", "scorecard");
  if (caption) table.append(make("caption", "", caption));

  const headRow = document.createElement("tr");
  for (const [heading, , className = ""] of columns) {
    const th = make("th", className, heading);
    th.scope = "col";
    headRow.append(th);
  }
  const thead = document.createElement("thead");
  thead.append(headRow);

  const tbody = document.createElement("tbody");
  for (const row of rows) {
    const tr = document.createElement("tr");
    for (const [, cell, className = ""] of columns) {
      const td = make("td", className);
      td.append(cell(row));
      tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(thead, tbody);

  // The wrapper lets a wide table scroll sideways on a phone instead of breaking the page.
  const wrap = make("div", "table-wrap");
  wrap.append(table);
  return wrap;
}

// One white card with a heading, and either a table or a short note.
function card(title, emptyNote, isEmpty, buildTable) {
  const section = make("section", "innings-card stats-card");
  section.append(make("h2", "", title));
  section.append(isEmpty ? make("p", "status", emptyNote) : buildTable());
  return section;
}

const n = (key) => (row) => String(row[key]);

function battingCard(b) {
  return card("Batting Career Summary", "Hasn't batted yet.", b.innings === 0, () => makeTable("", [
    ["Mat", n("matches"), "num"],
    ["Inns", n("innings"), "num"],
    ["NO", n("not_outs"), "num"],
    ["Runs", n("runs"), "num"],
    ["Balls", n("balls"), "num"],
    ["HS", highScore, "num"],
    ["Avg", (row) => decimal(row.average), "num"],
    ["SR", (row) => decimal(row.strike_rate), "num"],
    ["4s", n("fours"), "num"],
    ["6s", n("sixes"), "num"],
    ["50s", n("fifties"), "num"],
    ["100s", n("hundreds"), "num"],
  ], [b]));
}

function bowlingCard(b) {
  return card("Bowling Career Summary", "Hasn't bowled yet.", b.innings === 0, () => makeTable("", [
    ["Mat", n("matches"), "num"],
    ["Inns", n("innings"), "num"],
    ["Overs", n("overs"), "num"],
    ["Runs", n("runs"), "num"],
    ["Wkts", n("wickets"), "num"],
    ["Best", bestFigures, "num"],
    ["Avg", (row) => decimal(row.average), "num"],
    ["Econ", (row) => decimal(row.economy), "num"],
  ], [b]));
}

// In a recent match: "45 (31)", "12* (9)" when not out, or a dash if they didn't bat.
const matchBatting = (m) => (m.runs === null ? dash : `${m.runs}${m.out ? "" : "*"} (${m.balls})`);
// "2/24 (4.0)": wickets/runs (overs), or a dash if they didn't bowl.
const matchBowling = (m) => (m.wickets === null ? dash : `${m.wickets}/${m.runs_conceded} (${m.overs})`);

function matchLink(m) {
  const link = document.createElement("a");
  link.href = `match.html?id=${encodeURIComponent(m.match_id)}`;
  link.textContent = `vs ${m.opponent}${m.status === "live" ? " (live)" : ""}`;
  return link;
}

function recentCard(recent) {
  return card("Recent matches", "No matches yet.", recent.length === 0, () => makeTable("", [
    ["Match", matchLink],
    ["Date", (m) => shortDate(m.start_time)],
    ["Batting", matchBatting, "num"],
    ["Bowling", matchBowling, "num"],
  ], recent));
}

// date_of_birth arrives as "1991-05-01". Read as UTC midnight and shown in UTC,
// so the day can't shift by one in a time zone behind UTC.
const birthDate = (isoText) =>
  new Date(isoText).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// "1 May 1991 (35 years)". age is worked out by the backend from date_of_birth, not stored.
function bornText(player) {
  if (!player.date_of_birth) return "Not known";
  const age = player.age === null || player.age === undefined ? "" : ` (${player.age} years)`;
  return birthDate(player.date_of_birth) + age;
}

function showProfile({ player, batting, bowling, recent }) {
  document.title = `${player.name} | CricPulse`;
  document.querySelector("#player-name").textContent = player.name;

  // The team name opens that team on the Teams page.
  const teamLink = document.createElement("a");
  teamLink.href = `teams.html?team=${encodeURIComponent(player.team.id)}`;
  teamLink.textContent = player.team.name;

  // A <dl> (description list) holds label/value pairs: <dt> is the label, <dd> the value.
  const details = [
    ["Born", bornText(player)],
    ["Birth place", player.birth_place || "Not known"],
    ["Country", player.country || "Not known"],
    ["Role", make("span", "role", player.role.replaceAll("_", " "))],
    ["Team", teamLink],
  ];
  const list = document.querySelector("#player-details");
  list.replaceChildren();
  for (const [label, value] of details) {
    const dd = make("dd", "");
    dd.append(value);
    list.append(make("dt", "", label), dd);
  }

  header.hidden = false;
  cards.replaceChildren(battingCard(batting), bowlingCard(bowling), recentCard(recent));
  showStatus("");
}

async function start() {
  // URLSearchParams reads the ?id=7 part of the address.
  const id = new URLSearchParams(window.location.search).get("id");
  if (!id || !/^\d+$/.test(id)) {
    showStatus("No player chosen. Open a player from a team or a scorecard.", true);
    return;
  }
  try {
    showProfile(await getPlayerProfile(id));
  } catch (error) {
    showStatus(error.message, true); // e.g. "Player not found" from the 404
  }
}

start();
