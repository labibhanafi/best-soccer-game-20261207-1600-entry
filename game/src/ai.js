// Senja Strikers — team brains: pressing, runs, keeper, pass and shot picks.
// One job: decide what every player who is NOT the human's controlled
// player should do. Pure functions over the match state; no DOM, no drawing.

import { PITCH, GOAL, FORMATION, AI, TEAMS } from './config.js';
import { dist, clamp } from './physics.js';

export function goalCentre(teamKey) {
  const cy = PITCH.y + PITCH.h / 2;
  return teamKey === 'home'
    ? { x: PITCH.x + PITCH.w, y: cy } // home attacks right
    : { x: PITCH.x, y: cy }; // away attacks left
}

export function ownGoalCentre(teamKey) {
  const cy = PITCH.y + PITCH.h / 2;
  return teamKey === 'home'
    ? { x: PITCH.x, y: cy }
    : { x: PITCH.x + PITCH.w, y: cy };
}

// Where a player stands when the ball is dead-centre: its formation slot,
// mirrored for the away team (they attack the other way).
export function formationSpot(state, p) {
  const slot = FORMATION[p.idx];
  const team = TEAMS[p.team];
  const fx = team.attackDir === 1 ? slot.x : 1 - slot.x;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + slot.y * PITCH.h,
  };
}

// The whole team shape leans toward the ball: attack leans forward,
// defence drops goal-side. Returns the spot an outfield player should run to.
export function shapeSpot(state, p) {
  const base = formationSpot(state, p);
  const ball = state.ball;
  const lean = (ball.x - (PITCH.x + PITCH.w / 2)) / PITCH.w; // -0.5..0.5
  const teamHasBall = state.possession === p.team;
  const dir = TEAMS[p.team].attackDir;
  let x = base.x + lean * 170 * (teamHasBall ? 1 : 0.55) * dir;
  // When defending, stay goal-side of the ball.
  if (!teamHasBall) {
    const gx = ownGoalCentre(p.team).x;
    x = dir === 1 ? Math.min(x, ball.x - 30) : Math.max(x, ball.x + 30);
    x = clamp(x, Math.min(gx, PITCH.x + PITCH.w) - 260, Math.max(gx, PITCH.x) + 260);
    if (dir === 1) x = Math.max(x, PITCH.x + 40);
    else x = Math.min(x, PITCH.x + PITCH.w - 40);
  }
  const y = base.y + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.22;
  return { x: clamp(x, PITCH.x + 10, PITCH.x + PITCH.w - 10), y: clamp(y, PITCH.y + 10, PITCH.y + PITCH.h - 10) };
}

// Keeper: stand on the line between the goal centre and the ball, a few
// steps off the line, shading toward the ball's side — and rush out to
// meet a ball flying at the goal.
export function keeperSpot(state, p) {
  const g = ownGoalCentre(p.team);
  const ball = state.ball;
  const incoming = ball.owner === null
    && ((p.team === 'home' && ball.vx < -120) || (p.team === 'away' && ball.vx > 120));
  const dir = p.team === 'home' ? 1 : -1;
  return {
    x: g.x + dir * AI.gkLine * 0.4 + (ball.x - g.x) * (incoming ? 0.16 : 0.08),
    y: clamp(g.y + (ball.y - g.y) * (incoming ? 0.62 : 0.42), g.y - GOAL.halfWidth - 30, g.y + GOAL.halfWidth + 30),
  };
}

// How open is a teammate: distance to the nearest opponent.
export function openness(state, p) {
  let best = Infinity;
  for (const o of state.players) {
    if (o.team === p.team) continue;
    best = Math.min(best, dist(p.x, p.y, o.x, o.y));
  }
  return best;
}

// Pick the pass receiver: most open teammate, weighted toward the hint
// direction and toward forward progress.
export function bestPassReceiver(state, carrier, hintX, hintY) {
  const mates = state.players.filter((p) => p.team === carrier.team && p !== carrier && p.idx !== 0);
  if (mates.length === 0) return null;
  const dir = TEAMS[carrier.team].attackDir;
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const open = openness(state, m);
    const fwd = (m.x - carrier.x) * dir;
    let align = 0;
    if (hintX !== undefined) {
      const hx = hintX - carrier.x;
      const hy = hintY - carrier.y;
      const mx = m.x - carrier.x;
      const my = m.y - carrier.y;
      const hl = Math.hypot(hx, hy) || 1;
      const ml = Math.hypot(mx, my) || 1;
      align = (hx * mx + hy * my) / (hl * ml); // 1 = straight at the hint
    }
    const score = open * 0.8 + fwd * 1.6 + align * 120 - dist(carrier.x, carrier.y, m.x, m.y) * 0.18;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

// Where to aim a shot: the far corner from the keeper, with error that
// grows with distance and tired legs. Returns {x, y, onTarget}.
export function shootTarget(state, carrier, rng) {
  const g = goalCentre(carrier.team);
  const gk = state.players.find((p) => p.team !== carrier.team && p.idx === 0);
  const farY = gk.y > g.y ? g.y - GOAL.halfWidth + 14 : g.y + GOAL.halfWidth - 14;
  const d = dist(carrier.x, carrier.y, g.x, g.y);
  const tired = 1 - carrier.stamina / 100;
  const err = 14 + d * 0.10 + tired * 30;
  const y = farY + (rng() - 0.5) * 2 * err;
  const onTarget = Math.abs(y - g.y) <= GOAL.halfWidth - 4;
  return { x: g.x, y, onTarget, dist: d };
}

// What the away carrier does with the ball: shoot in range, pass when
// pressed, otherwise dribble into space toward the goal.
export function carrierDecision(state, carrier, rng) {
  const g = goalCentre(carrier.team);
  const dGoal = dist(carrier.x, carrier.y, g.x, g.y);
  const nearestFoe = Math.min(
    ...state.players.filter((p) => p.team !== carrier.team).map((p) => dist(carrier.x, carrier.y, p.x, p.y)),
  );
  const pressured = nearestFoe < 65;
  // Shoot only from a real chance: close enough, a sight of goal (not
  // from a tight angle), and a touch taken first — winning the ball high
  // and blasting instantly is not build-up, it is a lottery. A marker
  // tight on the carrier lowers the odds of pulling the trigger, it
  // never forbids the shot outright.
  const cy = PITCH.y + PITCH.h / 2;
  const angleOk = Math.abs(carrier.y - cy) < 210 || dGoal < 130;
  if (dGoal < 260 && angleOk && state.carrierT > 0.25) {
    const chance = clamp(0.9 - (dGoal / 260) * 0.6 - (nearestFoe < 55 ? 0.12 : 0), 0.25, 0.85);
    if (rng() < chance) return { type: 'shoot' };
  }
  if (pressured) {
    // Pass only when the press is real and there is somewhere to go:
    // a genuinely open teammate, or a defender right on top of him.
    // A carrier holds the ball a beat after receiving it — instant
    // pass-ping-pong is not soccer.
    const openest = Math.max(
      ...state.players
        .filter((p) => p.team === carrier.team && p !== carrier && p.idx !== 0)
        .map((p) => openness(state, p)),
    );
    if ((openest > 55 || nearestFoe < 55) && (state.carrierT > 1.2 || nearestFoe < 42) && rng() < 0.3) {
      return { type: 'pass' };
    }
  }
  // Dribble: toward the goal, bending away from the nearest defender.
  const foe = state.players
    .filter((p) => p.team !== carrier.team)
    .sort((a, b) => dist(carrier.x, carrier.y, a.x, a.y) - dist(carrier.x, carrier.y, b.x, b.y))[0];
  let tx = carrier.x + (g.x - carrier.x) * 0.5;
  let ty = carrier.y + (g.y - carrier.y) * 0.45;
  if (foe) {
    tx += (carrier.x - foe.x) * 0.5;
    ty += (carrier.y - foe.y) * 0.5;
  }
  return {
    type: 'dribble',
    x: clamp(tx, PITCH.x + 20, PITCH.x + PITCH.w - 20),
    y: clamp(ty, PITCH.y + 20, PITCH.y + PITCH.h - 20),
    sprint: dGoal < 420 && carrier.stamina > 45,
  };
}

// Target point for a player without the ball.
export function offBallTarget(state, p, pendingReceiver) {
  if (pendingReceiver === p) {
    // Run onto the pass: meet the ball at the spot it was aimed at.
    // (Chasing the ball's extrapolated point diverges from where the
    // pass is actually going, so passes sailed past their receiver.)
    const b = state.ball;
    const t = state.passTarget;
    if (t && dist(b.x, b.y, p.x, p.y) > 70) {
      return { x: clamp(t.x, PITCH.x, PITCH.x + PITCH.w), y: clamp(t.y, PITCH.y, PITCH.y + PITCH.h), sprint: true };
    }
    return { x: b.x, y: b.y, sprint: true, chase: true };
  }
  if (p.idx === 0) return keeperSpot(state, p);
  const carrier = state.ball.owner;
  if (!carrier) {
    // Loose ball: the closest outfield player of each team chases it,
    // the rest hold their shape. Without this, one side always wins
    // every loose ball unopposed.
    const mates = state.players.filter((q) => q.team === p.team && q.idx !== 0);
    const closest = mates.sort((a, b) => dist(state.ball.x, state.ball.y, a.x, a.y) - dist(state.ball.x, state.ball.y, b.x, b.y))[0];
    if (closest === p) {
      return { x: state.ball.x, y: state.ball.y, sprint: true, chase: true };
    }
    const s = shapeSpot(state, p);
    return { ...s, sprint: false };
  }
  const teamHasBall = state.possession === p.team;
  if (teamHasBall && carrier && carrier !== p) {
    // Attack: the forward makes a run beyond the defence, the midfield
    // supports, the defence holds its shape.
    const slot = FORMATION[p.idx];
    if (slot.role === 'FW') {
      const g = goalCentre(p.team);
      return {
        x: clamp(carrier.x + TEAMS[p.team].attackDir * 150, PITCH.x + 30, PITCH.x + PITCH.w - 30),
        y: clamp(g.y + (p.y - g.y) * 0.4, PITCH.y + 30, PITCH.y + PITCH.h - 30),
        sprint: dist(carrier.x, carrier.y, p.x, p.y) > 200,
      };
    }
    const s = shapeSpot(state, p);
    return { ...s, sprint: false };
  }
  if (!teamHasBall && carrier) {
    // Defend: the two closest outfield players press — the nearest sprints
    // to the carrier, the second cuts the passing lane — the rest stay
    // goal-side and hold the shape.
    const mates = state.players.filter((q) => q.team === p.team && q.idx !== 0);
    const sorted = mates.sort((a, b) => dist(carrier.x, carrier.y, a.x, a.y) - dist(carrier.x, carrier.y, b.x, b.y));
    if (sorted[0] === p) {
      const d = dist(carrier.x, carrier.y, p.x, p.y);
      // Chase the carrier's lead point, not its heels, so the press
      // intercepts instead of trailing forever.
      return { x: carrier.x + carrier.vx * 0.25, y: carrier.y + carrier.vy * 0.25, sprint: d < 260, chase: true };
    }
    if (sorted[1] === p) {
      // Second defender: press in a pair — but only near his own goal.
      // Up the pitch he holds the lane, so a high press is one chaser,
      // not a swarm, and the other team can still build out.
      const g = goalCentre(p.team);
      const nearOwnBox = dist(carrier.x, carrier.y, ownGoalCentre(p.team).x, ownGoalCentre(p.team).y) < 380;
      const controlledChasing = p.team === 'home' && state.controlled
        && state.controlled !== carrier
        && dist(carrier.x, carrier.y, state.controlled.x, state.controlled.y) < 250;
      if (nearOwnBox && !controlledChasing) {
        return { x: carrier.x + carrier.vx * 0.25, y: carrier.y + carrier.vy * 0.25, sprint: true, chase: true };
      }
      return {
        x: clamp(carrier.x + (g.x - carrier.x) * 0.35, PITCH.x + 20, PITCH.x + PITCH.w - 20),
        y: clamp(carrier.y + (g.y - carrier.y) * 0.3, PITCH.y + 20, PITCH.y + PITCH.h - 20),
        sprint: false,
      };
    }
    const s = shapeSpot(state, p);
    return { ...s, sprint: false };
  }
  const s = shapeSpot(state, p);
  return { ...s, sprint: false };
}
