// Senja Strikers — the match itself: clock, goals, stamina, possession.
// One job: advance the game state one step at a time. Pure logic, no DOM;
// the same step runs in the browser and in headless Node bot matches.

import { PITCH, GOAL, MATCH, TEAMS, FORMATION, CROWD, AI } from './config.js';
import { makeRng } from './rng.js';
import {
  makeBall, makePlayer, steerPlayer, updateStamina, stepBall,
  goalCrossed, bounceBallOffBounds, kickBall, kickBallTo, clamp, dist,
} from './physics.js';
import {
  goalCentre, ownGoalCentre, formationSpot, offBallTarget,
  bestPassReceiver, shootTarget, carrierDecision,
} from './ai.js';

export const PHASES = ['title', 'kickoff', 'play', 'goal', 'halftime', 'fulltime'];

export function createMatch(seed, opts = {}) {
  const rng = makeRng(seed >>> 0 || 1);
  const state = {
    seed,
    rng,
    phase: opts.phase || 'title',
    phaseT: 0,
    half: 1,
    clock: 0, // seconds; 1 second = 1 in-game minute
    score: { home: 0, away: 0 },
    players: [],
    ball: makeBall(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2),
    controlled: null,
    possession: null,
    possessionT: 0, // seconds the current team has held the ball
    carrierT: 0, // seconds the current carrier has held the ball
    passTarget: null, // where the current pass was aimed
    pendingReceiver: null,
    kickoffTeam: 'home',
    deadBallT: 0,
    saveCooldownT: 0,
    stealGraceT: 0,
    crowd: 0.25,
    banner: null,
    bannerT: 0,
    lastGoal: null,
    events: [],
    stats: {
      shots: { home: 0, away: 0 },
      onTarget: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      completed: { home: 0, away: 0 },
      tackles: { home: 0, away: 0 },
      saves: { home: 0, away: 0 },
      possessionTime: { home: 0, away: 0 },
    },
    aiDecisionT: 0,
    aiDecision: null,
  };
  for (const teamKey of ['home', 'away']) {
    for (let i = 0; i < 5; i++) {
      const spot = formationSpot(state, { team: teamKey, idx: i });
      state.players.push(makePlayer(teamKey, i, spot.x, spot.y));
    }
  }
  state.controlled = state.players.find((p) => p.team === 'home' && p.idx === 3);
  return state;
}

export function matchMinute(state) {
  return Math.min(90, Math.floor(state.clock) + 1);
}

export function halfLabel(state) {
  if (state.phase === 'fulltime') return 'FULL TIME';
  if (state.phase === 'halftime') return 'HALF TIME';
  return state.half === 1 ? '1ST HALF' : '2ND HALF';
}

function logEvent(state, type, text) {
  state.events.push({ minute: matchMinute(state), type, text });
  if (state.events.length > 40) state.events.shift();
}

function setBanner(state, text, seconds) {
  state.banner = text;
  state.bannerT = seconds;
}

// Put both teams on their formation spots for a kickoff by `teamKey`.
export function placeKickoff(state, teamKey) {
  state.kickoffTeam = teamKey;
  for (const p of state.players) {
    const spot = formationSpot(state, p);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.tackleTimer = 0;
  }
  const fw = state.players.find((p) => p.team === teamKey && p.idx === 4);
  // The kickoff forward stands on the ball at the centre spot.
  fw.x = PITCH.x + PITCH.w / 2 - TEAMS[teamKey].attackDir * 18;
  fw.y = PITCH.y + PITCH.h / 2;
  state.ball.x = PITCH.x + PITCH.w / 2;
  state.ball.y = PITCH.y + PITCH.h / 2;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.owner = fw;
  state.ball.lastTouch = fw;
  state.possession = teamKey;
  state.pendingReceiver = null;
  state.passTarget = null;
  state.deadBallT = 0;
  state.controlled = teamKey === 'home'
    ? fw
    : state.players.find((p) => p.team === 'home' && p.idx === 3);
  state.phase = 'kickoff';
  state.phaseT = 0;
}

export function startMatch(state) {
  state.score = { home: 0, away: 0 };
  state.clock = 0;
  state.half = 1;
  state.events = [];
  state.stats = {
    shots: { home: 0, away: 0 }, onTarget: { home: 0, away: 0 },
    passes: { home: 0, away: 0 }, completed: { home: 0, away: 0 },
    tackles: { home: 0, away: 0 }, saves: { home: 0, away: 0 },
    possessionTime: { home: 0, away: 0 },
  };
  placeKickoff(state, 'home');
}

export function executePass(state, passer, hintX, hintY) {
  const receiver = bestPassReceiver(state, passer, hintX, hintY);
  state.stats.passes[passer.team]++;
  if (!receiver) {
    // Nobody to pass to: knock it forward into space.
    const dir = TEAMS[passer.team].attackDir;
    kickBallTo(state.ball, passer.x + dir * 260, passer.y, 380, state.rng);
    state.ball.lastTouch = passer;
    return;
  }
  const lead = 0.45;
  const tx = receiver.x + receiver.vx * lead;
  const ty = receiver.y + receiver.vy * lead;
  const d = dist(passer.x, passer.y, tx, ty);
  const tired = 1 - passer.stamina / 100;
  const err = (8 + d * 0.03 + tired * 18) * (state.rng() - 0.5) * 2;
  // A pass travels at a trappable speed: fast enough to beat a presser,
  // slow enough for the receiver to take it first time.
  kickBallTo(state.ball, tx, ty + err, clamp(d * 1.25, 280, 470), state.rng);
  state.ball.lastTouch = passer;
  state.passTarget = { x: tx, y: ty + err };
  state.pendingReceiver = receiver;
  if (passer.team === 'home') state.controlled = receiver;
}

export function executeShot(state, shooter) {
  const target = shootTarget(state, shooter, state.rng);
  state.stats.shots[shooter.team]++;
  if (target.onTarget) state.stats.onTarget[shooter.team]++;
  const power = clamp(0.45 + target.dist / 700, 0.45, 1);
  const lift = target.dist > 200 ? 0.45 + state.rng() * 0.35 : 0.2;
  kickBall(state.ball, target.x, target.y, power, lift, state.rng);
  state.ball.lastTouch = shooter;
  state.pendingReceiver = null;
  logEvent(state, 'shot', `${TEAMS[shooter.team].name} shoot`);
  if (!target.onTarget) {
    // A rising shot that whistles past the post still lifts the crowd.
    if (Math.abs(target.y - (PITCH.y + PITCH.h / 2)) < GOAL.halfWidth + 55) {
      state.crowd = Math.min(1, state.crowd + CROWD.nearMissBurst);
    }
  }
}

function awardGoal(state, scoringTeam) {
  state.score[scoringTeam]++;
  const scorer = state.ball.lastTouch;
  state.lastGoal = { team: scoringTeam, scorer: scorer ? scorer.team : scoringTeam };
  state.crowd = 1;
  setBanner(state, 'GOAL!', MATCH.goalCelebrationSeconds);
  logEvent(state, 'goal', `${TEAMS[scoringTeam].name} score — ${state.score.home}-${state.score.away}`);
  state.phase = 'goal';
  state.phaseT = 0;
}

function awardDeadBall(state, toTeam) {
  // Ball out of play: the team that did not touch it last restarts from
  // their nearest player. No stoppage theatre, the game keeps flowing.
  const taker = state.players
    .filter((p) => p.team === toTeam)
    .sort((a, b) => dist(state.ball.x, state.ball.y, a.x, a.y) - dist(state.ball.x, state.ball.y, b.x, b.y))[0];
  state.ball.x = clamp(state.ball.x, PITCH.x + 30, PITCH.x + PITCH.w - 30);
  state.ball.y = clamp(state.ball.y, PITCH.y + 30, PITCH.y + PITCH.h - 30);
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.owner = taker;
  state.ball.lastTouch = taker;
  state.possession = toTeam;
  state.pendingReceiver = null;
  state.passTarget = null;
  state.deadBallT = 0.7;
  if (toTeam === 'home') state.controlled = taker.idx === 0
    ? state.players.find((p) => p.team === 'home' && p.idx === 3)
    : taker;
}

function nearestHomeToBall(state) {
  return state.players
    .filter((p) => p.team === 'home' && p.idx !== 0)
    .sort((a, b) => dist(state.ball.x, state.ball.y, a.x, a.y) - dist(state.ball.x, state.ball.y, b.x, b.y))[0];
}

// One simulation step. `home` is the human (or autopilot) intent for the
// controlled player: {mx, my, sprint, pass, shoot, tx, ty}. Away decides
// for itself. Returns nothing; the state is the record.
export function stepMatch(state, home, dt) {
  state.phaseT += dt;
  if (state.bannerT > 0) state.bannerT -= dt;
  state.crowd = Math.max(0.12, state.crowd - CROWD.excitementDecay * dt);

  if (state.phase === 'title' || state.phase === 'fulltime') return;
  if (state.phase === 'halftime') {
    if (state.phaseT >= MATCH.halftimeSeconds) {
      state.half = 2;
      placeKickoff(state, 'away');
    }
    return;
  }
  if (state.phase === 'goal') {
    if (state.phaseT >= MATCH.goalCelebrationSeconds) {
      placeKickoff(state, state.lastGoal.team === 'home' ? 'away' : 'home');
    }
    return;
  }
  if (state.phase === 'kickoff') {
    if (state.phaseT >= MATCH.kickoffSeconds) {
      state.phase = 'play';
      state.phaseT = 0;
    } else {
      return; // teams hold their spots for the whistle
    }
  }

  // --- play phase ---
  state.clock += dt;
  if (state.possession) state.stats.possessionTime[state.possession] += dt;
  if (state.possession !== state._prevPoss) {
    state.possessionT = 0;
    state._prevPoss = state.possession;
  } else {
    state.possessionT += dt;
  }
  if (state.ball.owner !== state._prevOwner) {
    state.carrierT = 0;
    state._prevOwner = state.ball.owner;
  } else {
    state.carrierT += dt;
  }

  // Half-time / full-time whistles.
  if (state.half === 1 && state.clock >= MATCH.halfSeconds) {
    state.phase = 'halftime';
    state.phaseT = 0;
    setBanner(state, 'HALF TIME', MATCH.halftimeSeconds);
    logEvent(state, 'whistle', `Half time ${state.score.home}-${state.score.away}`);
    return;
  }
  if (state.half === 2 && state.clock >= MATCH.halfSeconds * 2) {
    state.phase = 'fulltime';
    state.phaseT = 0;
    setBanner(state, 'FULL TIME', 999);
    logEvent(state, 'whistle', `Full time ${state.score.home}-${state.score.away}`);
    return;
  }

  if (state.deadBallT > 0) state.deadBallT -= dt;
  if (state.stealGraceT > 0) state.stealGraceT -= dt;

  const ball = state.ball;
  const carrier = ball.owner;

  // --- away brain, refreshed a few times a second ---
  // A decision belongs to one carrier: a new carrier decides fresh.
  if (state._aiCarrier !== (ball.owner || null)) {
    state._aiCarrier = ball.owner || null;
    state.aiDecisionT = 0;
  }
  state.aiDecisionT -= dt;
  if (state.aiDecisionT <= 0) {
    state.aiDecisionT = 0.2;
    state.aiDecision = carrier && carrier.team === 'away'
      ? carrierDecision(state, carrier, state.rng)
      : null;
  }

  // --- move every player ---
  for (const p of state.players) {
    let target;
    let sprint = false;
    if (p.team === 'home' && p === state.controlled && state.deadBallT <= 0) {
      // The human's player runs where the human points, or chases the ball.
      const mx = home.mx || 0;
      const my = home.my || 0;
      if (mx !== 0 || my !== 0) {
        target = { x: p.x + mx * 120, y: p.y + my * 120 };
        sprint = !!home.sprint;
      } else if (!carrier || carrier.team !== 'home') {
        target = { x: ball.x, y: ball.y, chase: true };
        sprint = dist(ball.x, ball.y, p.x, p.y) > 130;
      } else {
        target = offBallTarget(state, p, state.pendingReceiver);
        sprint = !!target.sprint;
      }
    } else if (p === carrier && p.team === 'away' && state.aiDecision) {
      const d = state.aiDecision;
      if (d.type === 'dribble') {
        target = { x: d.x, y: d.y };
        sprint = !!d.sprint;
      } else {
        target = offBallTarget(state, p, state.pendingReceiver);
        sprint = false;
      }
    } else {
      target = offBallTarget(state, p, state.pendingReceiver);
      sprint = !!target.sprint;
    }
    steerPlayer(p, target.x, target.y, dt, sprint, p === carrier ? 0.82 : target.chase ? 1.12 : 1, !target.chase);
    updateStamina(p, dt);
  }

  // --- the carrier's decisions ---
  if (carrier && state.deadBallT <= 0) {
    if (carrier.team === 'home') {
      if (home.pass) executePass(state, carrier, home.tx, home.ty);
      else if (home.shoot) executeShot(state, carrier);
    } else if (state.aiDecision) {
      const d = state.aiDecision;
      if (d.type === 'pass') executePass(state, carrier);
      else if (d.type === 'shoot') executeShot(state, carrier);
    }
  }

  // --- ball ---
  if (ball.owner) {
    // Dribble: the ball rides a step ahead of its owner's run.
    const o = ball.owner;
    const sp = Math.hypot(o.vx, o.vy);
    const fx = sp > 20 ? o.vx / sp : TEAMS[o.team].attackDir;
    const fy = sp > 20 ? o.vy / sp : 0;
    ball.x = o.x + fx * 15;
    ball.y = o.y + fy * 15;
    ball.vx = 0;
    ball.vy = 0;
  } else {
    stepBall(ball, dt);
    bounceBallOffBounds(ball);
  }

  // --- trapping: a slow ball at a player's feet is theirs ---
  // The intended receiver reads the pass and takes it first time; anyone
  // else must genuinely get in the way (close, and the ball nearly dead)
  // to intercept it — otherwise every slow pass dies on a stray shin.
  if (!ball.owner && ball.z < 14 && state.deadBallT <= 0) {
    const speed = Math.hypot(ball.vx, ball.vy);
    for (const p of state.players) {
      const isReceiver = state.pendingReceiver === p;
      const radius = isReceiver ? 20 : 12;
      const maxSpeed = isReceiver ? 460 : 300;
      if (speed < maxSpeed && dist(ball.x, ball.y, p.x, p.y) < radius) {
        const prev = state.possession;
        ball.owner = p;
        ball.lastTouch = p;
        state.possession = p.team;
        // A fresh touch is protected briefly: the new carrier cannot be
        // stripped the instant the ball arrives at his feet.
        state.stealGraceT = Math.max(state.stealGraceT, 0.45);
        if (state.pendingReceiver) {
          // A pass counts as completed when any teammate takes it — the
          // ball staying with the passing team is what build-up means.
          if (p.team === state.pendingReceiver.team) state.stats.completed[p.team]++;
          state.pendingReceiver = null;
          state.passTarget = null;
        }
        if (p.team === 'home') state.controlled = p.idx === 0 ? nearestHomeToBall(state) : p;
        break;
      }
    }
  }

  // --- tackles: a defender lunging at the carrier's heels steals it ---
  // A tackle is a lunge, not a hold: each step a defender spends glued to
  // the carrier is another chance to nick the ball away. After a steal the
  // new carrier gets a short grace period, so the ball does not ping-pong.
  if (ball.owner && state.stealGraceT <= 0) {
    const c = ball.owner;
    for (const p of state.players) {
      if (p.team === c.team) continue;
      if (dist(p.x, p.y, c.x, c.y) < 28) {
        p.tackleTimer += dt;
        if (state.rng() < dt * 0.8) {
          p.tackleTimer = 0;
          ball.owner = p;
          ball.lastTouch = p;
          state.possession = p.team;
          state.stats.tackles[p.team]++;
          state.pendingReceiver = null;
          state.stealGraceT = 0.35;
          logEvent(state, 'tackle', `${TEAMS[p.team].name} win it back`);
          if (p.team === 'home') state.controlled = p.idx === 0 ? nearestHomeToBall(state) : p;
          else state.controlled = nearestHomeToBall(state);
          break;
        }
      } else {
        p.tackleTimer = Math.max(0, p.tackleTimer - dt * 2);
      }
    }
  }

  // --- goalkeeper save: a fast ball at the keeper's goal is parried ---
  // A save clears the ball hard and grants a short immunity, so one shot
  // cannot be "saved" a dozen times as it bobbles in front of the goal.
  // A shot placed right by the post beats the keeper outright — placement
  // is the reward for working the ball into a good shooting spot.
  if (state.saveCooldownT > 0) state.saveCooldownT -= dt;
  if (!ball.owner && ball.z < 30 && state.saveCooldownT <= 0) {
    const cy = PITCH.y + PITCH.h / 2;
    const towardHome = ball.vx < -120 && ball.x < PITCH.x + 240;
    const towardAway = ball.vx > 120 && ball.x > PITCH.x + PITCH.w - 240;
    const byPost = Math.abs(ball.y - cy) > 52;
    if ((towardHome || towardAway) && !byPost && Math.abs(ball.y - cy) < GOAL.halfWidth + 20) {
      const defending = towardHome ? 'home' : 'away';
      const gk = state.players.find((p) => p.team === defending && p.idx === 0);
      if (gk && dist(ball.x, ball.y, gk.x, gk.y) < 28) {
        ball.vx = -ball.vx * 0.55 + (state.rng() - 0.5) * 160;
        ball.vy = (state.rng() - 0.5) * 420;
        ball.vz = 320;
        ball.z = Math.max(ball.z, 2);
        state.saveCooldownT = 0.8;
        state.stats.saves[defending]++;
        state.crowd = Math.min(1, state.crowd + 0.35);
        logEvent(state, 'save', `${TEAMS[defending].name} keeper saves`);
      }
    }
  }

  // --- goals and dead balls ---
  const crossed = goalCrossed(ball);
  if (crossed && ball.z < 40) {
    awardGoal(state, crossed === 'home' ? 'away' : 'home');
    return;
  }
  const cy = PITCH.y + PITCH.h / 2;
  const outSide = ball.y < PITCH.y - 4 || ball.y > PITCH.y + PITCH.h + 4;
  const outEnd = (ball.x < PITCH.x - 4 || ball.x > PITCH.x + PITCH.w + 4)
    && Math.abs(ball.y - cy) > GOAL.halfWidth;
  if ((outSide || outEnd) && ball.owner === null && state.deadBallT <= 0) {
    const last = ball.lastTouch;
    awardDeadBall(state, last ? (last.team === 'home' ? 'away' : 'home') : 'home');
    return;
  }

  // Loose ball: the human's controlled player becomes the nearest to it.
  if (!ball.owner && state.possession === null) state.controlled = nearestHomeToBall(state);
}
