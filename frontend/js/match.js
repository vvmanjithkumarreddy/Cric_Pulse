import { getMatch, getScorecard, getDeliveries } from "./api.js";
import { legalBalls, ballChipsByOver, playerLink } from "./cricket.js";

// ---------- Polling ----------
// HTTP only works one way: the browser asks, the server answers. The server cannot
// tell the page "a ball was just bowled". So while a match is live, the page simply
// asks again every few seconds. That is called polling.
const LIVE_EVERY_MS = 10_000; // live: every 10 seconds
const UPCOMING_EVERY_MS = 60_000; // upcoming: once a minute, to notice when it starts
// completed: never, nothing can change any more

const pageStatus = document.querySelector("#page-status");
const inningsList = document.querySelector("#innings-list");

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

function formatStart(isoText) {
  return new Date(isoText).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

// The API sends the wicket type and the bowler; this turns them into scorecard text.
function dismissal(batter) {
  const bowler = batter.out_to_bowler;
  switch (batter.how_out) {
    case "not out": return "not out";
    case "run_out": return "run out";
    case "bowled": return `b ${bowler}`;
    case "lbw": return `lbw b ${bowler}`;
    case "caught": return `caught, b ${bowler}`;
    case "stumped": return `stumped, b ${bowler}`;
    case "hit_wicket": return `hit wicket b ${bowler}`;
    default: return batter.how_out;
  }
}

// Strike rate and economy: always two decimals (140 -> "140.00").
// null means "can't be calculated" (no balls faced or bowled), shown as a dash.
const rate = (value) => (value === null ? "–" : value.toFixed(2));

// columns: [heading, (row) => cell text or an element (a link), CSS class ("num" right-aligns numbers)]
function makeTable(caption, columns, rows) {
  const table = make("table", "scorecard");
  table.append(make("caption", "", caption));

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
      // append() takes text or an element; text is added as plain text, never as HTML.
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

// live (optional, only for the innings being played now):
// { chase: "Need 12 runs from 18 balls" or null, recent: the last few deliveries }
function inningsCard(innings, card, live = null) {
  const { total, batting, bowling } = card;
  const section = make("section", "innings-card");

  const heading = make("div", "innings-heading");
  heading.append(
    make("h2", "", `${innings.batting_team.name} innings`),
    make("span", "innings-score", `${total.runs}/${total.wickets} (${total.overs} ov)`),
  );
  section.append(heading);

  if (live?.chase) section.append(make("p", "chase-line", live.chase));
  if (live?.recent.length) {
    const recent = make("div", "recent-balls");
    recent.append(make("span", "recent-label", "Recent"), ...ballChipsByOver(live.recent));
    section.append(recent);
  }

  if (batting.length === 0) {
    section.append(make("p", "status", "No balls bowled yet."));
    return section;
  }

  section.append(makeTable("Batting", [
    ["Batter", (b) => playerLink(b.player_id, b.name)],
    ["", (b) => dismissal(b), "dismissal"],
    ["R", (b) => String(b.runs), "num"],
    ["B", (b) => String(b.balls), "num"],
    ["4s", (b) => String(b.fours), "num"],
    ["6s", (b) => String(b.sixes), "num"],
    ["SR", (b) => rate(b.strike_rate), "num"],
  ], batting));

  const extras = make("p", "innings-line");
  extras.append(
    make("strong", "", `Extras ${total.extras}`),
    ` (w ${total.wides}, nb ${total.no_balls}, b ${total.byes}, lb ${total.leg_byes})`,
  );
  const totalLine = make("p", "innings-line");
  totalLine.append(make("strong", "", `Total ${total.runs}/${total.wickets}`), ` (${total.overs} overs)`);
  section.append(extras, totalLine);

  section.append(makeTable(`${innings.bowling_team.name} bowling`, [
    ["Bowler", (b) => playerLink(b.player_id, b.name)],
    ["O", (b) => b.overs, "num"],
    ["M", (b) => String(b.maidens), "num"],
    ["R", (b) => String(b.runs), "num"],
    ["W", (b) => String(b.wickets), "num"],
    ["Econ", (b) => rate(b.economy), "num"],
    ["WD", (b) => String(b.wides), "num"],
    ["NB", (b) => String(b.no_balls), "num"],
  ], bowling));

  return section;
}

function showHeader(match) {
  document.title = `${match.team1.short_name} vs ${match.team2.short_name} | CricPulse`;
  const pill = document.querySelector("#match-pill");
  pill.textContent = match.status;
  pill.className = `status-pill ${match.status}`; // replace, not add: the status can change while polling
  document.querySelector("#match-meta").textContent =
    `${match.venue} · ${formatStart(match.start_time)} · ${match.overs_limit} overs`;
  document.querySelector("#match-title").textContent = `${match.team1.name} vs ${match.team2.name}`;
  const result = document.querySelector("#match-result");
  result.textContent = match.result_text ?? "";
  result.hidden = !match.result_text;
  document.querySelector("#match-header").hidden = false;
}

const liveNote = document.querySelector("#live-note");
const liveNoteText = document.querySelector("#live-note-text");
const matchId = new URLSearchParams(location.search).get("id"); // from the address bar: match.html?id=1
let timer = null; // the pending setTimeout, so it can be cancelled
let lastStatus = null; // the match status from the last successful load

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// For the innings being played now: the chase line (innings 2) and the last 12 balls.
async function liveExtras(match, cards) {
  const index = match.innings.length - 1;
  const innings = match.innings[index];
  const recent = (await getDeliveries(innings.id)).slice(-12);
  let chase = null;
  if (innings.innings_number === 2) {
    const target = cards[0].total.runs + 1;
    const need = target - cards[index].total.runs;
    const ballsLeft = match.overs_limit * 6 - legalBalls(cards[index].total.overs);
    if (need > 0 && ballsLeft > 0) chase = `Target ${target}: need ${plural(need, "run")} from ${plural(ballsLeft, "ball")}`;
  }
  return { index, extras: { chase, recent } };
}

// first: the first load shows "Loading..." messages. Later loads (polling) update quietly,
// and if one fails, the scorecard already on screen stays there.
async function loadMatch(first) {
  try {
    // Request 1: the match and its list of innings.
    const match = await getMatch(matchId);
    showHeader(match);

    if (match.innings.length === 0) {
      inningsList.replaceChildren();
      showStatus(match.status === "upcoming" ? "This match hasn't started yet." : "No innings have been played.");
    } else {
      // One scorecard per innings. Promise.all sends the requests at the same time and
      // waits for all of them, instead of waiting for one before sending the next.
      if (first) showStatus("Loading scorecards...");
      const cards = await Promise.all(match.innings.map((innings) => getScorecard(innings.id)));
      const live = match.status === "live" ? await liveExtras(match, cards) : null;
      inningsList.replaceChildren(...match.innings.map((innings, i) =>
        inningsCard(innings, cards[i], live?.index === i ? live.extras : null)));
      showStatus("");
    }
    lastStatus = match.status;
    scheduleNext(match.status, null);
  } catch (error) {
    if (first) showStatus(error.message, true);
    scheduleNext(lastStatus, error); // keep trying: the backend may only be restarting
  }
}

// Waits, then loads again. setTimeout (once) rather than setInterval (forever):
// the next request is only planned after the last one has finished, so slow answers never pile up.
function scheduleNext(status, error) {
  clearTimeout(timer);
  timer = null;
  const delay = status === "live" ? LIVE_EVERY_MS : status === "upcoming" ? UPCOMING_EVERY_MS : null;
  liveNote.hidden = delay === null;
  liveNote.classList.toggle("error", Boolean(error));
  if (delay === null) return; // completed (or never loaded): stop polling

  const seconds = delay / 1000;
  const time = new Date().toLocaleTimeString(undefined, { timeStyle: "medium" });
  liveNoteText.textContent = error
    ? `Couldn't refresh (${error.message}). Trying again in ${seconds} s.`
    : `${status === "live" ? "Live" : "Waiting for the start"}: updated ${time}, refreshes every ${seconds} s`;

  // A hidden tab (another tab is in front, or the laptop is asleep) doesn't need updates.
  // The visibilitychange listener below starts again when the page is visible.
  if (document.visibilityState === "visible") timer = setTimeout(() => loadMatch(false), delay);
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    clearTimeout(timer);
    timer = null;
  } else if (lastStatus === "live" || lastStatus === "upcoming") {
    loadMatch(false); // back on the page: update straight away, then the timer carries on
  }
});

if (matchId) {
  loadMatch(true);
} else {
  showStatus("No match chosen. Go back to the matches list and pick one.", true);
}
