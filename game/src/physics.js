// Senja Strikers — ball and player movement, no DOM, no decisions.
// One job: integrate positions, resolve the ball's flight and the pitch bounds.

import { PITCH, GOAL, BALL, PLAYER } from './config.js';

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function makeBall(x, y) {
  return { x, y, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: null };
}

export function makePlayer(team, idx, x, y) {
  return {
    team, idx, x, y, vx: 0, vy: 0,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    tackleTimer: 0,
    homeX: x, homeY: y, // formation anchor, drifted by match.js
  };
}

// A player's current top speed: tired legs are slower legs.
export function playerTopSpeed(p, sprinting) {
  const base = sprinting ? PLAYER.sprintSpeed : PLAYER.baseSpeed;
  if (p.stamina >= PLAYER.tiredBelow) return base;
  const f = 0.55 + 0.45 * (p.stamina / PLAYER.tiredBelow);
  return base * f;
}

// Steer a player toward (tx, ty) at its top speed. Returns nothing; mutates p.
// `speedMul` slows a ball carrier down a touch — dribbling is slower than running.
// `arrive` damps speed near the target for a soft stop; chasers pass false,
// so a presser never slows down just as it reaches the carrier.
export function steerPlayer(p, tx, ty, dt, sprinting, speedMul = 1, arrive = true) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  const damp = arrive && d < 50 ? 0.35 + 0.65 * (d / 50) : 1;
  const top = playerTopSpeed(p, sprinting) * speedMul * damp;
  p.sprinting = sprinting && d > 4;
  if (d < 2) {
    p.vx *= Math.max(0, 1 - 8 * dt);
    p.vy *= Math.max(0, 1 - 8 * dt);
  } else {
    const want = top / d;
    p.vx += (dx * want - p.vx) * Math.min(1, PLAYER.accel * dt / top);
    p.vy += (dy * want - p.vy) * Math.min(1, PLAYER.accel * dt / top);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.x - GOAL.depth - 4, PITCH.x + PITCH.w + GOAL.depth + 4);
  p.y = clamp(p.y, PITCH.y - 6, PITCH.y + PITCH.h + 6);
}

// Drain or refill stamina. Sprinting only counts while actually moving fast.
export function updateStamina(p, dt) {
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
  else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
}

// Advance the ball one step. A shot rises (z) and falls back under gravity;
// the shadow stays on the ground, so a rising ball reads at speed.
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const keep = Math.pow(BALL.friction, dt);
  ball.vx *= keep;
  ball.vy *= keep;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }
}

// Is the ball inside a goal mouth (between the posts, on the line)?
// Returns 'home' when the ball crossed the home (left) goal line, 'away'
// for the right one, null otherwise. Callers own the score.
export function goalCrossed(ball) {
  const cy = PITCH.y + PITCH.h / 2;
  if (Math.abs(ball.y - cy) > GOAL.halfWidth) return null;
  if (ball.x < PITCH.x - GOAL.depth * 0.6) return 'home';
  if (ball.x > PITCH.x + PITCH.w + GOAL.depth * 0.6) return 'away';
  return null;
}

// Keep the ball inside the pitch unless it is inside a goal mouth.
export function bounceBallOffBounds(ball) {
  const cy = PITCH.y + PITCH.h / 2;
  const inMouth = Math.abs(ball.y - cy) <= GOAL.halfWidth;
  if (!inMouth) {
    if (ball.x < PITCH.x + BALL.radius) { ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.55; }
    if (ball.x > PITCH.x + PITCH.w - BALL.radius) { ball.x = PITCH.x + PITCH.w - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.55; }
  }
  if (ball.y < PITCH.y + BALL.radius) { ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.55; }
  if (ball.y > PITCH.y + PITCH.h - BALL.radius) { ball.y = PITCH.y + PITCH.h - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.55; }
}

// Kick the ball toward a target point. `power` 0..1 scales speed; `lift`
// 0..1 raises it into the air (a shot that rises).
export function kickBall(ball, tx, ty, power, lift, rng) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = BALL.passSpeed + power * (BALL.shotSpeedMax - BALL.passSpeed);
  const wobble = (rng ? (rng() - 0.5) * 0.05 : 0) * (1 - power * 0.5);
  const ang = Math.atan2(dy, dx) + wobble;
  ball.vx = Math.cos(ang) * speed;
  ball.vy = Math.sin(ang) * speed;
  ball.vz = lift * 620;
  if (ball.vz > 0) ball.z = Math.max(ball.z, 2);
  ball.owner = null;
}

// Kick the ball toward a target point at an exact speed (for passes, which
// must arrive slow enough to trap). No wobble: a pass goes where it is aimed.
export function kickBallTo(ball, tx, ty, speed, rng) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = 0;
  ball.owner = null;
}
