# Senja Strikers — an entry for make.fun's best-soccer-game-20261207-1600

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/labibhanafi/best-soccer-game-20261207-1600-entry/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/labibhanafi/best-soccer-game-20261207-1600-entry/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

**Senja Strikers** is a complete 5-a-side dusk-derby soccer game that runs
entirely from static files in `game/` — no build step, no network request.
You play Ember FC (red) against Tide FC (teal) on a marked pitch under the
floodlights, with a live scoreboard, match clock, stamina, passing, shooting,
pressing, a reacting crowd, and a full-time whistle.

## How to play

Serve `game/` with any static server and open `game/index.html` in desktop
Chrome (or run `node serve.ts` and open http://localhost:8080):

- **Move** — WASD or arrow keys (you control the Ember player nearest the ball)
- **Pass** — Space / Z, or click anywhere on the pitch to pass toward it
- **Shoot** — X / Enter, or click close to the opponent goal to shoot at it
- **Sprint** — hold Shift (drains stamina; tired players pass and shoot worse)
- **Pause** — P · **Restart match** — R

Build the attack: short passes pull Tide's press out of shape, sprint only
into space, and shoot from inside the box. A match lasts 90 in-game minutes
(90 seconds of play), two halves, then full time.

## How it is built

Plain canvas 2D, no library, no assets: every pixel is drawn in code
(`game/src/render.js`), every sound is synthesized with WebAudio
(`game/src/audio.js`). The match itself is pure logic with no DOM dependency
(`game/src/match.js`, `ai.js`, `physics.js`), so the same code that runs in
the browser also runs headless in Node for bot-vs-bot strength checks.

```
game/
  index.html        page + HUD shell
  src/config.js     pitch, teams, tuning
  src/rng.js        seeded random
  src/physics.js    ball + player movement, shots that rise
  src/ai.js         pressing, runs, goalkeeper
  src/match.js      clock, goals, stamina, match states
  src/autopilot.js  bot that plays Ember like a human would
  src/render.js     pitch, crowd, players, ball, scoreboard
  src/audio.js      whistle, kick, crowd cheer (synthesized)
  src/input.js      keyboard + mouse
  src/main.js       game loop, scene presets, boot
```

## Handing it in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` with the kit's
`vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.
