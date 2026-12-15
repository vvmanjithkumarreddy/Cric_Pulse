import { getMatches, getMatch, getScorecard } from "./api.js";

const stripList = document.querySelector("#strip-list");
const stripStatus = document.querySelector("#strip-status");

function showStatus(message, isError = false) {
  stripStatus.textContent = message;
  stripStatus.classList.toggle("error", isError);
  stripStatus.hidden = !message;
}

// textContent (not innerHTML) so text from the database can never run as code.
function make(tag, className, text = "") {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// GET /api/matches has no scores, so ask for the match (to get its innings ids),
// then each innings' scorecard, at the same time.
async function withScores(match) {
  const detail = await getMatch(match.id);
  const cards = await Promise.all(detail.innings.map((innings) => getScorecard(innings.id)));
  return { ...detail, scores: detail.innings.map((innings, i) => ({ teamId: innings.batting_team.id, total: cards[i].total })) };
}

// The line under a live match, e.g. "GLG need 24 runs from 46 balls".
function liveLine(match) {
  const team = (id) => (id === match.team1.id ? match.team1 : match.team2);
  if (match.scores.length < 2) {
    return match.scores.length ? `${team(match.scores[0].teamId).short_name} batting first` : "Starting soon";
  }
  const [first, second] = match.scores;
  const need = first.total.runs + 1 - second.total.runs;
  const [overs, balls] = second.total.overs.split(".").map(Number);   // "12.2" -> 12 overs, 2 balls
  const ballsLeft = match.overs_limit * 6 - (overs * 6 + balls);
  return `${team(second.teamId).short_name} need ${need} run${need === 1 ? "" : "s"} from ${ballsLeft} ball${ballsLeft === 1 ? "" : "s"}`;
}

function teamRow(team, match) {
  const row = make("div", "box-team");
  row.append(make("span", "box-badge", team.short_name), make("span", "box-name", team.name));
  const score = match.scores.find((s) => s.teamId === team.id);
  if (score) {
    const { runs, wickets, overs } = score.total;
    const text = make("span", "box-score", `${runs}/${wickets}`);
    text.append(make("small", "", ` (${overs})`));
    row.append(text);
  }
  return row;
}

function matchBox(match) {
  const link = make("a", `match-box ${match.status}`);
  link.href = `match.html?id=${match.id}`;

  const top = make("div", "box-top");
  top.append(make("span", `status-pill ${match.status}`, match.status), make("span", "box-venue", match.venue));
  link.append(top, teamRow(match.team1, match), teamRow(match.team2, match));

  link.append(make("p", "box-note live", liveLine(match)));

  const item = document.createElement("li");
  item.append(link);
  return item;
}

async function showStrip() {
  try {
    const live = await getMatches("live");
    const boxes = await Promise.all(live.map(withScores));
    stripList.replaceChildren(...boxes.map(matchBox));
    showStatus(boxes.length ? "" : "No live matches right now.");
  } catch (error) {
    showStatus(error.message, true);
  }
}

showStrip();
