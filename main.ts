// Senja Strikers — the hand-in program (Node 22, standard library only).
// Copies this repository's game/ and screenshots/ to the output directory
// and writes /output/dossier.json with the kit's vendored library, so the
// grader can check the entry and the judge can read it. Run it as:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the gate enforces, so a local run refuses exactly what the
// grader would refuse instead of handing in a broken entry.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const line of checkEntry(out)) console.error(`  ${line}`);
  process.exitCode = 1;
}

// A plain-English pass over the entry, naming every cap it breaks, so the
// builder sees all the problems at once instead of one at a time.
function checkEntry(dir) {
  const found = [];
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  const stack = [gameDir];
  while (stack.length > 0) {
    const d = stack.pop();
    let listing;
    try {
      listing = readdirSync(d, { withFileTypes: true });
    } catch {
      found.push(`game/ cannot be read at ${d}`);
      continue;
    }
    for (const e of listing) {
      entries++;
      const p = join(d, e.name);
      const st = lstatSync(p);
      if (st.isDirectory()) stack.push(p);
      else if (st.isFile()) bytes += st.size;
      else found.push(`game/${p.slice(gameDir.length + 1)} is not a plain file`);
    }
  }
  if (entries > caps.game_max_files) found.push(`game/ has ${entries} entries (max ${caps.game_max_files})`);
  if (bytes > caps.game_max_bytes) found.push(`game/ is ${bytes} bytes (max ${caps.game_max_bytes})`);
  const index = join(gameDir, 'index.html');
  if (!existsSync(index)) found.push('game/index.html is missing');
  else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) found.push('game/index.html is over 1 MiB');
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) found.push('screenshots/ holds no image');
    if (shots.length > Math.min(caps.screenshots.max, DOSSIER_MAX_IMAGES)) {
      found.push(`screenshots/ has ${shots.length} files (max 4)`);
    }
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > Math.min(caps.screenshots.max_bytes, DOSSIER_MAX_BYTES)) {
        found.push(`screenshots/${name} is ${size} bytes (max 256 KiB)`);
      }
    }
  }
  return found;
}
