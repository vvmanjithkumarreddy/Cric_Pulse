// The live scoring panel on the admin page.
//
// The backend stores balls and checks them. The browser only does what the backend
// deliberately leaves out: remembering who is on strike and who is bowling.
// We never keep that in a variable that a page reload would lose. Instead, after every
// change we reload the innings' balls and work the next striker, non-striker and bowler
// out from the LAST ball (see nextPlayers). So a reload, or an undo, puts the panel
// back exactly where the database says the innings is.

import {
  getMatch, getTeamPlayers, getScorecard,
  getDeliveries, recordDelivery, undoLastDelivery,
} from "./api.js";
import { isLegal, legalBalls, ballLabel, ballChip } from "./cricket.js";

const OPEN_KEY = "cricpulse.scoringMatch"; // sessionStorage: reopen the panel after a reload

const panel = document.querySelector("#scoring");
const title = document.querySelector("#scoring-title");
const scoreLine = document.querySelector("#scoring-score");
const chaseLine = document.querySelector("#scoring-chase");
const controls = document.querySelector("#scoring-controls");
const strikerSelect = document.querySelector("#score-striker");
const nonStrikerSelect = document.querySelector("#score-non-striker");
const bowlerSelect = document.querySelector("#score-bowler");
const figuresLine = document.querySelector("#scoring-figures");
const extraSelect = document.querySelector("#score-extra");
const wicketSelect = document.querySelector("#score-wicket");
const outSelect = document.querySelector("#score-out");
const runsLabel = document.querySelector("#score-runs-label");
const runsPad = document.querySelector("#score-runs");
const undoButton = document.querySelector("#score-undo");
const statusLine = document.querySelector("#scoring-status");
const oversBox = document.querySelector("#scoring-overs");

// What the panel is showing. null while closed.
// { match, innings, players: Map(id → player), deliveries, card, over }
let current = null;
let loadCounter = 0; // the latest load wins, if two overlap
let busy = false; // true while a ball or an undo is being sent: stops double taps
let inningsOver = false; // set by render(): no more balls can be recorded

function showStatus(message, isError = false) {
  statusLine.textContent = message;
  statusLine.classList.toggle("error", isError);
}

// ---------- Cricket rules the browser needs ----------

// How many runs the batters actually ran (odd means they swapped ends).
// A wide's runs_extras includes the 1-run penalty, which nobody ran.
function runsRan(ball) {
  switch (ball.extra_type) {
    case "wide": return ball.runs_extras - 1;
    case "bye":
    case "leg_bye": return ball.runs_extras;
    default: return ball.runs_batter; // no extra, or a no-ball: runs off the bat
  }
}

// Strike rotation: who should face the next ball, and who bowls it.
// "" means "the scorer must choose" (a new batter after a wicket, a new bowler after an over).
function nextPlayers(last) {
  if (!last) return { striker: "", nonStriker: "", bowler: "" };
  let striker = last.striker_id;
  let nonStriker = last.non_striker_id;
  if (runsRan(last) % 2 === 1) [striker, nonStriker] = [nonStriker, striker]; // they crossed
  const overEnded = isLegal(last) && last.ball_number === 6;
  if (overEnded) [striker, nonStriker] = [nonStriker, striker]; // the next over starts from the other end
  // The batter who is out leaves; the new batter takes their place, at that end.
  if (last.player_out_id === striker) striker = "";
  if (last.player_out_id === nonStriker) nonStriker = "";
  return { striker, nonStriker, bowler: overEnded ? "" : last.bowler_id };
}

// ---------- Loading ----------

// Opens the panel for a live match and scores its latest innings.
export async function openScoring(matchId) {
  sessionStorage.setItem(OPEN_KEY, String(matchId));
  panel.hidden = false;
  showStatus("Loading...");
  await loadScoring(matchId, { resetChoices: true });
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

// Called by admin.js after a match changes (innings started, match ended).
export async function refreshScoring() {
  if (current) await loadScoring(current.match.id, { resetChoices: true });
}

// Called once when the admin page starts: reopen the panel if it was open before a reload.
export async function resumeScoring() {
  const matchId = sessionStorage.getItem(OPEN_KEY);
  if (matchId) {
    panel.hidden = false;
    await loadScoring(Number(matchId), { resetChoices: true });
  }
}

function closeScoring() {
  sessionStorage.removeItem(OPEN_KEY);
  current = null;
  panel.hidden = true;
}

// Fetches everything the panel shows. resetChoices: also set the players from the last ball
// (after a ball or undo). Without it, the scorer's own choices in the dropdowns are kept.
async function loadScoring(matchId, { resetChoices = false } = {}) {
  const thisLoad = ++loadCounter;
  try {
    const match = await getMatch(matchId);
    const innings = match.innings.at(-1); // only the latest innings can be scored
    if (match.status !== "live" || !innings) {
      if (thisLoad !== loadCounter) return;
      current = null;
      sessionStorage.setItem(OPEN_KEY, String(matchId));
      title.textContent = `Live scoring: ${match.team1.short_name} vs ${match.team2.short_name}`;
      scoreLine.textContent = "";
      chaseLine.textContent = "";
      oversBox.replaceChildren();
      controls.hidden = true;
      showStatus(match.status !== "live"
        ? `This match is ${match.status}, so there is nothing to score.`
        : "Start innings 1 in the Matches list above, by choosing who bats.");
      return;
    }

    // Promise.all sends these requests at the same time and waits for all of them.
    const [batters, bowlers, deliveries, card, firstCard] = await Promise.all([
      getTeamPlayers(innings.batting_team.id),
      getTeamPlayers(innings.bowling_team.id),
      getDeliveries(innings.id),
      getScorecard(innings.id),
      innings.innings_number === 2 ? getScorecard(match.innings[0].id) : null,
    ]);
    if (thisLoad !== loadCounter) return; // a newer load has started meanwhile

    const players = new Map([...batters, ...bowlers].map((p) => [p.id, p]));
    current = { match, innings, players, batters, bowlers, deliveries, card, firstCard };
    render(resetChoices);
  } catch (error) {
    if (thisLoad === loadCounter) showStatus(error.message, true);
  }
}

// ---------- Drawing the panel ----------

// Fills a player dropdown. Batters who are out are listed but cannot be picked.
function fillPlayerSelect(select, list, placeholder, outIds = new Set()) {
  const previous = select.value;
  const options = list.map((player) => {
    const option = new Option(outIds.has(player.id) ? `${player.name} (out)` : player.name, player.id);
    option.disabled = outIds.has(player.id);
    return option;
  });
  select.replaceChildren(new Option(placeholder, ""), ...options);
  select.value = previous;
  if (select.selectedIndex === -1 || select.selectedOptions[0]?.disabled) select.value = "";
}

function render(resetChoices) {
  const { match, innings, deliveries, card, firstCard } = current;
  const total = card.total;
  title.textContent =
    `Live scoring: ${match.team1.short_name} vs ${match.team2.short_name}, innings ${innings.innings_number} (${innings.batting_team.short_name} batting)`;
  scoreLine.textContent = `${innings.batting_team.short_name} ${total.runs}/${total.wickets}  (${total.overs} of ${match.overs_limit} overs)`;

  // The same three rules as the backend's "The innings is over" check.
  const ballsLeft = match.overs_limit * 6 - legalBalls(total.overs);
  let over = ballsLeft <= 0 || total.wickets >= 10;
  if (firstCard) {
    const target = firstCard.total.runs + 1;
    const need = target - total.runs;
    over ||= need <= 0;
    chaseLine.textContent = need > 0
      ? `Target ${target}: need ${need} from ${ballsLeft} balls`
      : `Target ${target} reached`;
  } else {
    chaseLine.textContent = "";
  }

  const outIds = new Set(deliveries.filter((d) => d.player_out_id).map((d) => d.player_out_id));
  fillPlayerSelect(strikerSelect, current.batters, "Choose the striker", outIds);
  fillPlayerSelect(nonStrikerSelect, current.batters, "Choose the non-striker", outIds);
  fillPlayerSelect(bowlerSelect, current.bowlers, "Choose the bowler");

  if (resetChoices) {
    const next = nextPlayers(deliveries.at(-1));
    strikerSelect.value = String(next.striker);
    nonStrikerSelect.value = String(next.nonStriker);
    bowlerSelect.value = String(next.bowler);
    extraSelect.value = "";
    wicketSelect.value = "";
    updateBallOptions();
  }

  controls.hidden = false;
  inningsOver = over;
  updateRunsPad();
  undoButton.disabled = deliveries.length === 0;
  if (over) {
    showStatus("The innings is over. Start the next innings or end the match in the Matches list above. Undo still works.");
  } else if (resetChoices) {
    showStatus(whatToChoose(deliveries.at(-1)));
  }
  renderFigures();
  renderOvers();
}

// A hint after the last ball: what the scorer has to pick before the next one.
function whatToChoose(last) {
  const missing = [];
  if (!strikerSelect.value || !nonStrikerSelect.value) missing.push(last?.wicket_type ? "the new batter" : "both batters");
  if (!bowlerSelect.value) missing.push(last ? "the bowler for the next over" : "the bowler");
  return missing.length ? `Choose ${missing.join(" and ")}.` : "";
}

// "Asha 23 (15)*  ·  Ravi 4 (6)  ·  Bowling: Kiran 2.3-0-14-1" from the scorecard.
function renderFigures() {
  if (!current) return;
  const { card, players } = current;
  const batterText = (select, star) => {
    const id = Number(select.value);
    if (!id) return null;
    const row = card.batting.find((r) => r.player_id === id);
    const name = players.get(id)?.name ?? `#${id}`;
    return row ? `${name} ${row.runs} (${row.balls})${star}` : `${name} 0 (0)${star}`;
  };
  const bowlerId = Number(bowlerSelect.value);
  const bowlerRow = card.bowling.find((r) => r.player_id === bowlerId);
  const bowlerText = bowlerId
    ? `Bowling: ${players.get(bowlerId)?.name} ${bowlerRow ? `${bowlerRow.overs}-${bowlerRow.maidens}-${bowlerRow.runs}-${bowlerRow.wickets}` : "0-0-0-0"}`
    : null;
  figuresLine.textContent = [batterText(strikerSelect, "*"), batterText(nonStrikerSelect, ""), bowlerText]
    .filter(Boolean).join("   ·   ");
}

// The last two overs, ball by ball. "Over 3" holds balls 2.1 to 2.6.
function renderOvers() {
  const byOver = new Map();
  for (const ball of current.deliveries) {
    if (!byOver.has(ball.over_number)) byOver.set(ball.over_number, []);
    byOver.get(ball.over_number).push(ball);
  }
  const rows = [...byOver.entries()].slice(-2).reverse().map(([overNumber, balls]) => {
    const row = document.createElement("div");
    row.className = "over-row";
    const label = document.createElement("span");
    label.className = "over-label";
    const runs = balls.reduce((sum, b) => sum + b.runs_batter + b.runs_extras, 0);
    label.textContent = `Over ${overNumber + 1} (${runs})`;
    row.append(label);
    row.append(...balls.map(ballChip));
    return row;
  });
  oversBox.replaceChildren(...rows);
}

// The run buttons mean something different for each extra, so the label says which.
const RUNS_MEANING = {
  "": "Runs off the bat",
  wide: "Runs they ran on the wide (1 wide is added)",
  no_ball: "Runs off the bat on the no-ball (1 no-ball is added)",
  bye: "Byes they ran",
  leg_bye: "Leg byes they ran",
};

// Bowled, caught, LBW, stumped and hit wicket end the ball: no runs are scored.
// Only a run out can happen while the batters are running, so only it allows runs.
const zeroRunsOnly = () => wicketSelect.value !== "" && wicketSelect.value !== "run_out";

function updateBallOptions() {
  if (zeroRunsOnly()) {
    const wicket = wicketSelect.selectedOptions[0].textContent;
    const wide = extraSelect.value === "wide" ? " (1 wide is added)" : "";
    runsLabel.textContent = `${wicket}: no runs are scored, so tap 0 to record the wicket${wide}`;
  } else {
    runsLabel.textContent = `${RUNS_MEANING[extraSelect.value]}: tap a number to record the ball`;
  }
  // Only a run out can dismiss the non-striker, so "Who is out" matters only then.
  outSelect.disabled = wicketSelect.value !== "run_out";
  if (outSelect.disabled) outSelect.value = "striker";
  updateRunsPad();
}

// Which run buttons can be tapped: none once the innings is over, only 0 for most wickets.
function updateRunsPad() {
  for (const button of runsPad.children) {
    button.disabled = inningsOver || (zeroRunsOnly() && button.dataset.runs !== "0");
  }
}

// ---------- Recording and undoing ----------

// Turns the panel's choices plus the tapped number into the JSON body for POST.
// Empty dropdowns are sent as null on purpose: the backend's 422 explains what's missing.
function buildBall(runs) {
  const id = (select) => (select.value ? Number(select.value) : null);
  const ball = {
    striker_id: id(strikerSelect),
    non_striker_id: id(nonStrikerSelect),
    bowler_id: id(bowlerSelect),
    runs_batter: 0,
    extra_type: extraSelect.value || null,
    runs_extras: 0,
    wicket_type: wicketSelect.value || null,
    player_out_id: null,
  };
  switch (ball.extra_type) {
    case null: ball.runs_batter = runs; break;
    case "wide": ball.runs_extras = 1 + runs; break;
    case "no_ball": ball.runs_batter = runs; ball.runs_extras = 1; break;
    default: ball.runs_extras = runs; // bye, leg_bye
  }
  if (ball.wicket_type) {
    ball.player_out_id = outSelect.value === "non_striker" ? ball.non_striker_id : ball.striker_id;
  }
  return ball;
}

async function recordBall(runs) {
  if (!current || busy) return;
  busy = true;
  runsPad.classList.add("sending");
  const inningsId = current.innings.id;
  try {
    const saved = await recordDelivery(inningsId, buildBall(runs));
    await loadScoring(current.match.id, { resetChoices: true });
    // Keep the "choose the new batter" hint, but lead with what was saved.
    const hint = statusLine.classList.contains("error") ? "" : statusLine.textContent;
    showStatus(`Recorded ${saved.over_number}.${saved.ball_number}: ${ballLabel(saved)}. ${hint}`.trim());
  } catch (error) {
    showStatus(error.message, true); // e.g. 409 "A batter in this delivery is already out"
  } finally {
    busy = false;
    runsPad.classList.remove("sending");
  }
}

async function undoBall() {
  if (!current || busy) return;
  const last = current.deliveries.at(-1);
  if (!last) return;
  const name = current.players.get(last.striker_id)?.name ?? "the batter";
  if (!confirm(`Undo ball ${last.over_number}.${last.ball_number} (${ballLabel(last)}, ${name} on strike)?`)) return;
  busy = true;
  undoButton.disabled = true;
  try {
    await undoLastDelivery(current.innings.id);
    // The players go back to how they were before that ball, because they are
    // worked out from the new last ball.
    await loadScoring(current.match.id, { resetChoices: true });
    if (!statusLine.classList.contains("error")) {
      showStatus(`Undid ${last.over_number}.${last.ball_number}. ${statusLine.textContent}`.trim());
    }
  } catch (error) {
    showStatus(error.message, true);
    undoButton.disabled = false;
  } finally {
    busy = false;
  }
}

// ---------- Wiring up the buttons ----------

for (const runs of [0, 1, 2, 3, 4, 5, 6]) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = String(runs);
  button.dataset.runs = String(runs);
  if (runs === 4 || runs === 6) button.classList.add("boundary");
  button.addEventListener("click", () => recordBall(runs));
  runsPad.append(button);
}

document.querySelector("#score-swap").addEventListener("click", () => {
  [strikerSelect.value, nonStrikerSelect.value] = [nonStrikerSelect.value, strikerSelect.value];
  renderFigures();
});
for (const select of [strikerSelect, nonStrikerSelect, bowlerSelect]) {
  select.addEventListener("change", () => {
    renderFigures();
    if (current) showStatus(whatToChoose(current.deliveries.at(-1)));
  });
}
extraSelect.addEventListener("change", updateBallOptions);
wicketSelect.addEventListener("change", updateBallOptions);
undoButton.addEventListener("click", undoBall);
document.querySelector("#scoring-close").addEventListener("click", closeScoring);
updateBallOptions();
