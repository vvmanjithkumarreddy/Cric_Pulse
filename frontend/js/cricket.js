// Small cricket helpers shared by the admin scoring panel and the public match page.

// A legal ball counts towards the over. Wides and no-balls are bowled again.
export const isLegal = (ball) =>
  ball.extra_type === null || ball.extra_type === "bye" || ball.extra_type === "leg_bye";

// "19.4" (the overs text from the scorecard) → 118 legal balls.
export function legalBalls(overs) {
  const [whole, balls] = overs.split(".");
  return Number(whole) * 6 + Number(balls);
}

// How one ball is shown in a recent-balls strip: 4, W, Wd, 2Lb, 6Nb, 1+W...
export function ballLabel(ball) {
  let label;
  switch (ball.extra_type) {
    case "wide": label = ball.runs_extras === 1 ? "Wd" : `${ball.runs_extras}Wd`; break;
    case "no_ball": label = ball.runs_batter ? `${ball.runs_batter}Nb` : "Nb"; break;
    case "bye": label = `${ball.runs_extras}B`; break;
    case "leg_bye": label = `${ball.runs_extras}Lb`; break;
    default: label = String(ball.runs_batter);
  }
  if (ball.wicket_type) label = label === "0" ? "W" : `${label}+W`;
  return label;
}

// One round "chip" for a ball, coloured by what happened (the text always says it too).
export function ballChip(ball) {
  const chip = document.createElement("span");
  chip.className = "ball-chip";
  if (ball.wicket_type) chip.classList.add("wicket");
  else if (ball.extra_type === "wide" || ball.extra_type === "no_ball") chip.classList.add("extra");
  else if (ball.runs_batter >= 4) chip.classList.add("boundary");
  chip.textContent = ballLabel(ball);
  chip.title = `Over ${ball.over_number}.${ball.ball_number}`;
  return chip;
}
