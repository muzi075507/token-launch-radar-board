// Token Launch Radar entry: reads the sealed snapshot, scores every protocol
// with lib/model.ts, writes board.json, copies dashboard/ + screenshots/ to
// the output, generates dashboard/data.js from the same board, and writes
// dossier.json with the vendored make.fun library.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildBoard, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find(a => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const rows = buildBoard(snapshot);
const issue = boardIssue(rows, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: board refused by gate shape: ${issue}\n`);
  process.exit(1);
}

mkdirSync(join(out, 'dashboard'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
writeFileSync(join(out, 'board.json'), JSON.stringify({ as_of: snapshot.as_of, rows }, null, 1));
for (const f of readdirSync(join(here, 'dashboard'))) {
  copyFileSync(join(here, 'dashboard', f), join(out, 'dashboard', f));
}
writeFileSync(join(out, 'dashboard', 'data.js'),
  'window.RADAR = ' + JSON.stringify({ as_of: snapshot.as_of, rows }) + ';\n');
for (const f of readdirSync(join(here, 'screenshots'))) {
  copyFileSync(join(here, 'screenshots', f), join(out, 'screenshots', f));
}
const dossier = buildDossier(out, { text_max_bytes: 65536, screenshot_caps: { max: 4, max_bytes: 524288 } });
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`token radar: ${rows.length} rows, top pre-token ${rows.find(r => !r.has_token)?.name}`);
