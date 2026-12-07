// Senja Strikers — everything the eye sees, drawn on one canvas.
// One job: turn the match state into a picture. No decisions here, only
// drawing: pitch, crowd, players, ball, scoreboard, banners.

import { VIEW, PITCH, GOAL, TEAMS, MATCH, CROWD } from './config.js';
import { makeRng, range } from './rng.js';
import { matchMinute, halfLabel } from './match.js';

const NUMBERS = ['1', '2', '3', '8', '9'];

// Crowd dots are laid out once, from a fixed seed, so every render agrees.
function buildCrowd() {
  const rng = makeRng(20261207);
  const dots = [];
  const band = (x0, y0, x1, y1, n) => {
    for (let i = 0; i < n; i++) {
      dots.push({
        x: range(rng, x0, x1), y: range(rng, y0, y1),
        c: ['#ffd166', '#f4f1de', '#e07a5f', '#81b29a', '#8ecae6', '#f2cc8f'][Math.floor(rng() * 6)],
        r: range(rng, 2.2, 3.6), ph: rng() * Math.PI * 2, sp: range(rng, 6, 11),
      });
    }
  };
  band(8, 62, 1272, 102, 260); // top stand
  band(10, 112, 140, 728, 240); // left stand
  band(1140, 112, 1270, 728, 240); // right stand
  band(8, 738, 1272, 792, 220); // bottom stand
  return dots;
}

const CROWD_DOTS = buildCrowd();

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const trail = [];
  let time = 0;

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    g.addColorStop(0, '#0b1026');
    g.addColorStop(1, '#131c3a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    // Floodlight glow from the top corners.
    for (const lx of [90, 1190]) {
      const rg = ctx.createRadialGradient(lx, 20, 10, lx, 20, 320);
      rg.addColorStop(0, 'rgba(255,244,200,0.20)');
      rg.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(lx - 320, 0, 640, 340);
    }
  }

  function drawCrowd(state, dt) {
    time += dt;
    const ex = state.crowd;
    for (const d of CROWD_DOTS) {
      const jump = Math.max(0, Math.sin(time * d.sp + d.ph)) * 7 * ex;
      ctx.fillStyle = d.c;
      ctx.globalAlpha = 0.55 + 0.45 * ex;
      ctx.beginPath();
      ctx.arc(d.x, d.y - jump, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Stand rails.
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 58, 1272, 48);
    ctx.strokeRect(4, 106, 142, 628);
    ctx.strokeRect(1134, 106, 142, 628);
    ctx.strokeRect(4, 734, 1272, 62);
  }

  function drawPitch() {
    const { x, y, w, h } = PITCH;
    // Mowing stripes.
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8a3e';
      ctx.fillRect(x + (w / 10) * i, y, w / 10, h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    // Halfway line + centre circle.
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Boxes, arcs, spots, corners — both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + w;
      const dir = side === 0 ? 1 : -1;
      const cy = y + h / 2;
      ctx.strokeRect(Math.min(gx, gx + dir * 150), cy - 190, 150, 380); // penalty box
      ctx.strokeRect(Math.min(gx, gx + dir * 62), cy - 110, 62, 220); // six-yard box
      ctx.beginPath();
      ctx.arc(gx + dir * 108, cy, 4, 0, Math.PI * 2);
      ctx.fill(); // penalty spot
      ctx.beginPath();
      ctx.arc(gx + dir * 108, cy, 62, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
      ctx.stroke(); // penalty arc
      for (const cornerY of [y, y + h]) {
        ctx.beginPath();
        ctx.arc(gx, cornerY, 14, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
        ctx.stroke();
      }
    }
    drawGoal(-1);
    drawGoal(1);
  }

  function drawGoal(side) {
    const cy = PITCH.y + PITCH.h / 2;
    const gx = side === -1 ? PITCH.x : PITCH.x + PITCH.w;
    const x0 = side === -1 ? gx - GOAL.depth : gx;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x0, cy - GOAL.halfWidth, GOAL.depth, GOAL.halfWidth * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x0 + (GOAL.depth / 4) * i, cy - GOAL.halfWidth);
      ctx.lineTo(x0 + (GOAL.depth / 4) * i, cy + GOAL.halfWidth);
      ctx.stroke();
    }
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(x0, cy - GOAL.halfWidth + (GOAL.halfWidth * 2 / 5) * i);
      ctx.lineTo(x0 + GOAL.depth, cy - GOAL.halfWidth + (GOAL.halfWidth * 2 / 5) * i);
      ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 3, cy - GOAL.halfWidth - 3, 6, 8);
    ctx.fillRect(gx - 3, cy + GOAL.halfWidth - 5, 6, 8);
  }

  function drawPlayer(p, state) {
    const team = TEAMS[p.team];
    const isControlled = state.controlled === p;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 4, 13, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isControlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
      ctx.stroke();
      // Little marker above the controlled player.
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 26);
      ctx.lineTo(p.x - 6, p.y - 36);
      ctx.lineTo(p.x + 6, p.y - 36);
      ctx.closePath();
      ctx.fill();
    }
    // Shirt.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.shirtTrim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(NUMBERS[p.idx], p.x, p.y + 0.5);
    // Stamina arc under a tired player.
    if (p.stamina < 35) {
      ctx.strokeStyle = 'rgba(255,209,102,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.stamina / 100));
      ctx.stroke();
    }
  }

  function drawBall(state) {
    const b = state.ball;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 240 && !b.owner) {
      trail.push({ x: b.x, y: b.y, a: 0.5 });
      if (trail.length > 7) trail.shift();
    } else if (trail.length > 0) {
      trail.shift();
    }
    for (const t of trail) {
      ctx.fillStyle = `rgba(255,255,255,${t.a * 0.35})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
      ctx.fill();
      t.a *= 0.8;
    }
    const lift = b.z;
    const scale = 1 + lift / 160;
    // Shadow stays on the grass; the ball rises above it.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(b.x + 2, b.y + 4, 8, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = b.y - lift;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, by, 7 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#22223b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(b.x, by, 7 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#22223b';
    ctx.beginPath();
    ctx.arc(b.x, by, 2.2 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state) {
    const cx = VIEW.w / 2;
    const w = 560;
    const h = 48;
    const x = cx - w / 2;
    const y = 8;
    ctx.fillStyle = 'rgba(8,10,24,0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textBaseline = 'middle';
    // Team names flank the score; clock + half share the right end, so
    // nothing ever overlaps at the judging width.
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = TEAMS.home.shirt;
    ctx.fillText('EMBER', x + 95, y + h / 2 + 1);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(`${state.score.home}  –  ${state.score.away}`, cx, y + h / 2 + 1);
    ctx.fillStyle = TEAMS.away.shirt;
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('TIDE', x + w - 165, y + h / 2 + 1);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${matchMinute(state)}'`, x + w - 88, y + h / 2 + 1);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '13px sans-serif';
    ctx.fillText(halfLabel(state), x + w - 14, y + h / 2 + 1);
  }

  function drawHud(state) {
    // Controls hint, top left — kept short so it never runs under the scoreboard.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD move · SPACE pass · X shoot · SHIFT sprint', 14, 26);
    // Stamina pill, top right.
    const p = state.controlled;
    if (p) {
      const x = VIEW.w - 218;
      const y = 14;
      ctx.fillStyle = 'rgba(8,10,24,0.85)';
      ctx.beginPath();
      ctx.roundRect(x, y, 204, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('STAMINA', x + 10, y + 13.5);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(x + 74, y + 8, 120, 10);
      ctx.fillStyle = p.stamina > 50 ? '#80ed99' : p.stamina > 30 ? '#ffd166' : '#ef476f';
      ctx.fillRect(x + 74, y + 8, 120 * (p.stamina / 100), 10);
    }
    // Possession + shots strip, bottom centre over the stand.
    ctx.fillStyle = 'rgba(8,10,24,0.8)';
    ctx.beginPath();
    ctx.roundRect(VIEW.w / 2 - 190, 748, 380, 34, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    const s = state.stats;
    const posH = Math.round((s.possessionTime.home / Math.max(1, s.possessionTime.home + s.possessionTime.away)) * 100);
    ctx.fillText(
      `Shots ${s.shots.home}–${s.shots.away}   ·   Possession ${posH}%–${100 - posH}%   ·   ${TEAMS[state.possession || 'home'].name} ball`,
      VIEW.w / 2, 765,
    );
  }

  function drawBanner(state) {
    if (!state.banner || state.bannerT <= 0) return;
    const big = state.banner === 'GOAL!';
    const scale = big ? 1 + 0.25 * Math.max(0, Math.sin(time * 6)) : 1;
    ctx.save();
    ctx.translate(VIEW.w / 2, 300);
    ctx.scale(scale, scale);
    ctx.font = big ? 'bold 92px sans-serif' : 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(state.banner, 0, 0);
    ctx.fillStyle = big ? '#ffd166' : '#ffffff';
    ctx.fillText(state.banner, 0, 0);
    ctx.restore();
    if (big && state.lastGoal) {
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(
        `${TEAMS[state.lastGoal.team].fullName} — ${state.score.home} : ${state.score.away}`,
        VIEW.w / 2, 360,
      );
    }
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(5,8,20,0.72)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText('SENJA STRIKERS', VIEW.w / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = '28px sans-serif';
    ctx.fillText('Dusk Derby Football  ·  Ember FC vs Tide FC', VIEW.w / 2, 310);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('WASD / arrows — move     SPACE — pass     X — shoot     SHIFT — sprint', VIEW.w / 2, 380);
    ctx.fillText('Click the pitch to pass there — click near their goal to shoot', VIEW.w / 2, 412);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 26px sans-serif';
    const blink = Math.sin(time * 4) > -0.2;
    if (blink) ctx.fillText('Press ENTER to kick off', VIEW.w / 2, 480);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '16px sans-serif';
    ctx.fillText('90 in-game minutes · two halves · full time decides it', VIEW.w / 2, 540);
  }

  function drawFullTime(state) {
    ctx.fillStyle = 'rgba(5,8,20,0.78)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    const s = state.stats;
    const winner = state.score.home > state.score.away ? 'home'
      : state.score.away > state.score.home ? 'away' : null;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('FULL TIME', VIEW.w / 2, 210);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(`EMBER ${state.score.home}  –  ${state.score.away} TIDE`, VIEW.w / 2, 290);
    ctx.font = '26px sans-serif';
    ctx.fillText(
      winner ? `${TEAMS[winner].fullName} win the Dusk Derby!` : 'Honours even at dusk.',
      VIEW.w / 2, 350,
    );
    ctx.font = '20px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const posH = Math.round((s.possessionTime.home / Math.max(1, s.possessionTime.home + s.possessionTime.away)) * 100);
    ctx.fillText(`Shots ${s.shots.home}–${s.shots.away}   ·   On target ${s.onTarget.home}–${s.onTarget.away}   ·   Possession ${posH}%–${100 - posH}%`, VIEW.w / 2, 410);
    ctx.fillText(`Passes ${s.passes.home}–${s.passes.away}   ·   Tackles ${s.tackles.home}–${s.tackles.away}   ·   Saves ${s.saves.home}–${s.saves.away}`, VIEW.w / 2, 444);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 22px sans-serif';
    if (Math.sin(time * 4) > -0.2) ctx.fillText('Press R to play again', VIEW.w / 2, 510);
  }

  function render(state, dt) {
    drawBackground();
    drawCrowd(state, dt);
    drawPitch();
    // Players sorted so the ball carrier draws on top.
    const ordered = [...state.players].sort((a, b) => (a === state.ball.owner ? 1 : 0) - (b === state.ball.owner ? 1 : 0));
    for (const p of ordered) drawPlayer(p, state);
    drawBall(state);
    drawScoreboard(state);
    drawHud(state);
    if (state.phase !== 'fulltime') drawBanner(state);
    if (state.phase === 'title') drawTitle(state);
    if (state.phase === 'fulltime') drawFullTime(state);
  }

  return { render };
}
