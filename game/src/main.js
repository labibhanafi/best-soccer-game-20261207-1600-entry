// Senja Strikers — boot and game loop.
// One job: wire input, match, render and audio together, run the frames,
// and offer deterministic scene presets (for screenshots) and bot modes
// (for headless play-testing) through the URL query string.

import { VIEW, PITCH, GOAL } from './config.js';
import { createMatch, startMatch, stepMatch, placeKickoff, matchMinute } from './match.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { autopilotIntent, idleIntent } from './autopilot.js';
import { TEAMS } from './config.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
canvas.width = VIEW.w;
canvas.height = VIEW.h;

const audio = createAudio();
const renderer = createRenderer(canvas);

let seed = Number(params.get('seed') || (Date.now() % 2147483647));
let state = createMatch(seed);
let paused = false;
let frames = 0;
let lastEvents = 0;
let lastPhase = state.phase;
let lastScoreHome = 0;
let lastScoreAway = 0;

const botMode = params.get('bot') || ''; // 'home' | 'idle' | ''
const ff = Math.max(1, Math.min(32, Number(params.get('ff') || 1)));
const scene = params.get('scene') || '';
const frozen = params.has('freeze'); // hold the scene still for screenshots

const input = createInput(canvas, {
  onConfirm() {
    audio.unlock();
    if (state.phase === 'title') startMatch(state);
    else if (state.phase === 'fulltime') restart();
  },
  onPause() { if (state.phase === 'play') paused = !paused; },
  onRestart() { restart(); },
  onMute() { audio.setEnabled(false); },
  onUnlockAudio() { audio.unlock(); },
});

function restart() {
  seed = (seed + 7919) % 2147483647;
  state = createMatch(seed);
  paused = false;
  lastEvents = 0;
  lastPhase = state.phase;
  applyScene();
  if (botMode && state.phase === 'title') startMatch(state);
}

// --- deterministic scene presets, for screenshots taken of this code ---
function attackShape() {
  // A mid-attack frame: Ember pressing the Tide box, ball at the forward.
  const s = state;
  const spots = {
    home: [[185, 420], [520, 220], [520, 540], [680, 400], [930, 380]],
    away: [[1095, 420], [860, 280], [860, 540], [720, 350], [800, 480]],
  };
  for (const p of s.players) {
    const [x, y] = spots[p.team][p.idx];
    p.x = x; p.y = y; p.vx = 0; p.vy = 0;
  }
  const fw = s.players.find((p) => p.team === 'home' && p.idx === 4);
  s.ball.x = fw.x + 16;
  s.ball.y = fw.y;
  s.ball.vx = 0; s.ball.vy = 0; s.ball.z = 0;
  s.ball.owner = fw;
  s.ball.lastTouch = fw;
  s.possession = 'home';
  s.controlled = fw;
}

function applyScene() {
  if (!scene) return;
  if (scene === 'kickoff') {
    startMatch(state);
    return;
  }
  if (scene === 'play') {
    startMatch(state);
    state.phase = 'play';
    state.phaseT = 0;
    state.clock = 12;
    attackShape();
    state.clock = 12;
    return;
  }
  if (scene === 'cover') {
    startMatch(state);
    state.phase = 'play';
    state.phaseT = 0;
    state.half = 2;
    state.clock = 66; // 67th minute, second half
    state.score = { home: 1, away: 0 };
    state.crowd = 0.7;
    state.stats.shots = { home: 9, away: 6 };
    state.stats.onTarget = { home: 5, away: 3 };
    state.stats.passes = { home: 96, away: 84 };
    state.stats.possessionTime = { home: 38, away: 28 };
    attackShape();
    return;
  }
  if (scene === 'goal') {
    startMatch(state);
    state.phase = 'goal';
    state.phaseT = 0.6;
    state.half = 2;
    state.clock = 78;
    state.score = { home: 2, away: 1 };
    state.crowd = 1;
    state.banner = 'GOAL!';
    state.bannerT = 2.6;
    state.lastGoal = { team: 'home' };
    state.stats.shots = { home: 11, away: 7 };
    state.stats.onTarget = { home: 6, away: 3 };
    state.stats.passes = { home: 118, away: 104 };
    state.stats.possessionTime = { home: 46, away: 32 };
    attackShape();
    const fw = state.players.find((p) => p.team === 'home' && p.idx === 4);
    state.ball.owner = null;
    state.ball.x = PITCH.x + PITCH.w + 16;
    state.ball.y = PITCH.y + PITCH.h / 2 - 10;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0;
    // Celebrating cluster near the goal.
    const mf = state.players.find((p) => p.team === 'home' && p.idx === 3);
    mf.x = fw.x - 40; mf.y = fw.y + 46;
    return;
  }
  if (scene === 'fulltime') {
    startMatch(state);
    state.phase = 'fulltime';
    state.phaseT = 0;
    state.clock = 90;
    state.score = { home: 2, away: 1 };
    state.banner = 'FULL TIME';
    state.bannerT = 999;
    state.stats.shots = { home: 11, away: 7 };
    state.stats.onTarget = { home: 6, away: 3 };
    state.stats.passes = { home: 142, away: 118 };
    state.stats.tackles = { home: 14, away: 11 };
    state.stats.saves = { home: 2, away: 4 };
    state.stats.possessionTime = { home: 52, away: 38 };
    attackShape();
    return;
  }
}

applyScene();

// A bot-driven run skips the title screen: the match starts itself.
if (botMode && state.phase === 'title') startMatch(state);

let last = performance.now();
function frame(now) {
  const rawDt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  frames++;

  // Sound cues follow the match events.
  if (state.events.length !== lastEvents) {
    const ev = state.events[state.events.length - 1];
    if (ev.type === 'shot') audio.kick();
    else if (ev.type === 'goal') { audio.cheer(); audio.whistle(1); }
    else if (ev.type === 'save') audio.save();
    else if (ev.type === 'whistle') audio.whistle(state.phase === 'fulltime' ? 3 : 2);
    lastEvents = state.events.length;
  }
  if (state.phase !== lastPhase) {
    if (state.phase === 'play' && lastPhase === 'kickoff') audio.whistle(1);
    lastPhase = state.phase;
  }
  if (state.score.home !== lastScoreHome || state.score.away !== lastScoreAway) {
    lastScoreHome = state.score.home;
    lastScoreAway = state.score.away;
  }

  if (!paused && !frozen) {
    // The autopilot decides in match time, not wall time: under
    // fast-forward a frame covers ff/60 match-seconds.
    const intent = botMode === 'home'
      ? autopilotIntent(state, (1 / 60) * ff)
      : botMode === 'idle'
        ? idleIntent()
        : input.read();
    for (let i = 0; i < ff; i++) stepMatch(state, intent, 1 / 60);
    // Pass/shoot flags are one-shot: clear them after the first step so a
    // fast-forward frame does not fire the same pass thirty-two times.
    intent.pass = false;
    intent.shoot = false;
  }
  renderer.render(state, rawDt);
  if (frames === 40) window.__shotReady = true;
  requestAnimationFrame(frame);
}

// Test hooks: the headless driver reads these, never the player.
window.__game = {
  get state() { return state; },
  get phase() { return state.phase; },
  get score() { return { ...state.score }; },
  get clock() { return state.clock; },
  get minute() { return matchMinute(state); },
  get events() { return state.events.map((e) => ({ ...e })); },
  get stats() { return JSON.parse(JSON.stringify(state.stats)); },
  restart,
};
window.__shotReady = false;

requestAnimationFrame(frame);
