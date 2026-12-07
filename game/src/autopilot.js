// Senja Strikers — the autopilot: plays the home team the way a decent
// human would, so the game can be measured bot-vs-bot. One job: turn the
// match state into the same intent object a keyboard produces. The away
// team is driven by match.js itself, so this bot is only ever the home side.

import { PITCH, GOAL } from './config.js';
import { dist, clamp } from './physics.js';
import { goalCentre, carrierDecision } from './ai.js';

// Decide once per tick and hold the decision briefly, so the bot commits
// to a dribble or a pass instead of flip-flopping every frame.
export function autopilotIntent(state, dt) {
  const ball = state.ball;
  const me = state.controlled;
  const intent = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, tx: 0, ty: 0 };
  if (!me || state.phase !== 'play') return intent;

  // A decision belongs to one carrier: when the ball changes feet, the
  // old plan dies with it — otherwise a stale 'pass' fires the instant
  // a new carrier takes his first touch.
  state.botT = (state.botT || 0) - dt;
  const carrier = ball.owner;
  if (state.botCarrier !== carrier) {
    state.botCarrier = carrier;
    state.botT = 0;
    state.botDecision = null;
  }
  if (carrier && carrier.team === 'home' && carrier === me) {
    if (state.botT <= 0 || !state.botDecision) {
      state.botT = 0.28;
      state.botDecision = carrierDecision(state, carrier, state.rng);
    }
    const d = state.botDecision;
    if (d.type === 'shoot') {
      intent.shoot = true;
      return intent;
    }
    if (d.type === 'pass') {
      intent.pass = true;
      const g = goalCentre('home');
      intent.tx = g.x;
      intent.ty = g.y;
      return intent;
    }
    // Dribble into space toward the goal.
    const dx = d.x - me.x;
    const dy = d.y - me.y;
    const len = Math.hypot(dx, dy) || 1;
    intent.mx = dx / len;
    intent.my = dy / len;
    intent.sprint = !!d.sprint;
    return intent;
  }

  // No ball: chase it. Sprint when it is far away.
  const dBall = dist(ball.x, ball.y, me.x, me.y);
  if (dBall > 6) {
    intent.mx = (ball.x - me.x) / dBall;
    intent.my = (ball.y - me.y) / dBall;
    intent.sprint = dBall > 160 && me.stamina > 35;
  }
  return intent;
}

// A deliberately passive bot: stands still and never touches the ball.
// Used to verify the lose path — the away team should beat it.
export function idleIntent() {
  return { mx: 0, my: 0, sprint: false, pass: false, shoot: false, tx: 0, ty: 0 };
}
