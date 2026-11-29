// Lantern Duel — the hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ to /output and writes
// /output/dossier.json with the kit's vendored library, so the judge reads
// exactly the game and screenshots in this repository.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function mustExist(path, what) {
  if (!existsSync(path)) {
    console.error(`main.ts: ${what} is missing at ${path}`);
    process.exitCode = 1;
    return false;
  }
  return true;
}

mkdirSync(out, { recursive: true });
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');
if (!mustExist(gameDir, 'game/') || !mustExist(shotsDir, 'screenshots/')) process.exit(1);

cpSync(gameDir, join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

const shots = readdirSync(join(out, 'screenshots'))
  .filter((n) => !n.startsWith('.') && statSync(join(out, 'screenshots', n)).isFile())
  .sort();
console.log(`main.ts: handing in ${shots.length} screenshot(s): ${shots.join(', ')}`);

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`main.ts: wrote ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
