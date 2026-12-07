// Senja Strikers — pitch, teams and tuning constants.
// One job: every number the rest of the game agrees on lives here.

export const VIEW = { w: 1280, h: 800 };

// Pitch rectangle (canvas pixels). The crowd ring sits around it.
export const PITCH = { x: 150, y: 110, w: 980, h: 620 };
export const GOAL = { halfWidth: 62, depth: 30 }; // mouth half-width, net depth

export const MATCH = {
  halfSeconds: 45, // one half = 45 real seconds (90 in-game minutes)
  halves: 2,
  goalCelebrationSeconds: 3.2,
  halftimeSeconds: 4,
  kickoffSeconds: 1.2,
};

export const TEAMS = {
  home: {
    key: 'home',
    name: 'EMBER',
    fullName: 'Ember FC',
    shirt: '#e4572e',
    shirtTrim: '#ffd166',
    shorts: '#2b2d42',
    socks: '#e4572e',
    attackDir: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'TIDE',
    fullName: 'Tide FC',
    shirt: '#17838f',
    shirtTrim: '#8ecae6',
    shorts: '#ffffff',
    socks: '#17838f',
    attackDir: -1, // attacks the left-hand goal
  },
};

// Formation slots as fractions of pitch (x along attack direction, y across).
// Roles: GK, DF, DF, MF, FW — five a side.
export const FORMATION = [
  { role: 'GK', x: 0.06, y: 0.5 },
  { role: 'DF', x: 0.28, y: 0.28 },
  { role: 'DF', x: 0.28, y: 0.72 },
  { role: 'MF', x: 0.55, y: 0.5 },
  { role: 'FW', x: 0.78, y: 0.5 },
];

export const PLAYER = {
  radius: 12,
  baseSpeed: 168, // px per second, jogging
  sprintSpeed: 232,
  accel: 900,
  staminaMax: 100,
  sprintDrain: 26, // stamina per second while sprinting
  staminaRegen: 9, // per second while not sprinting
  tiredBelow: 30, // below this, speed and accuracy fall off
};

export const BALL = {
  radius: 7,
  friction: 0.62, // velocity kept per second (exponential)
  stopSpeed: 12,
  gravity: 1500, // px/s^2 pulling the ball's height back down
  passSpeed: 390,
  passLead: 0.45, // seconds of receiver movement to lead
  shotSpeedMin: 540,
  shotSpeedMax: 760,
  maxHeight: 46, // how high a rising shot can climb (px of lift)
};

export const AI = {
  pressRadius: 150, // away press triggers inside this distance to carrier
  shootRange: 260, // px from goal centre inside which AI shoots
  passWhenPressed: 90, // px: defender this close forces a pass
  tackleHold: 0.35, // seconds a defender must stay glued to steal
  gkLine: 26, // px off the goal line where the keeper stands
  reaction: 0.12, // seconds of decision lag, simulated in match step
};

export const CROWD = {
  rows: 3,
  excitementDecay: 0.25, // excitement per second back toward calm
  goalBurst: 1.0,
  nearMissBurst: 0.45,
};
