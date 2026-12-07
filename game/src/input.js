// Senja Strikers — keyboard and mouse input.
// One job: turn key presses and clicks into one intent object per frame.
// Pass and shoot are edge-triggered: a press fires once, then clears.

import { VIEW } from './config.js';

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas, hooks) {
  const keys = new Set();
  const intent = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, tx: 0, ty: 0 };
  let click = null; // {x, y} in canvas pixels, consumed once

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space' || e.code === 'KeyZ') intent.pass = true;
    if (e.code === 'KeyX' || e.code === 'Enter' || e.code === 'NumpadEnter') intent.shoot = true;
    if (e.code === 'Enter') hooks.onConfirm();
    if (e.code === 'KeyP') hooks.onPause();
    if (e.code === 'KeyR') hooks.onRestart();
    if (e.code === 'KeyM') hooks.onMute();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = VIEW.w / rect.width;
    const sy = VIEW.h / rect.height;
    click = { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
    hooks.onUnlockAudio();
  });

  // Read the current intent and clear the one-shot flags.
  function read() {
    let mx = 0;
    let my = 0;
    for (const code of keys) {
      const d = MOVE_KEYS[code];
      if (d) { mx += d[0]; my += d[1]; }
    }
    const len = Math.hypot(mx, my);
    if (len > 0) { mx /= len; my /= len; }
    intent.mx = mx;
    intent.my = my;
    intent.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    // A click becomes a pass toward the point — or a shot when the click
    // lands close to the opponent goal.
    if (click) {
      intent.tx = click.x;
      intent.ty = click.y;
      const nearGoal = click.x > 960;
      if (nearGoal) intent.shoot = true;
      else intent.pass = true;
      click = null;
    }
    const out = { ...intent };
    intent.pass = false;
    intent.shoot = false;
    return out;
  }

  return { read };
}
