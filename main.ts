// Entrypoint for token-radar-01 (Node 22+, standard library only, no network).
//
// Reads a sealed DefiLlama snapshot from /input/snapshot.json (or --input <file|dir>), scores
// rankable pre-token protocols with the radar-2 model in lib/model.ts, validates gate invariants,
// writes board.json and data.js into /output (or MAKEFUN_OUTPUT_DIR / --output), mirrors
// dashboard/ and screenshots/, and emits dossier.json via vendor/makefun-board.ts.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, MODEL_VERSION, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function readArg(flag: string, fallback: string): string {
  const idx = process.argv.indexOf(`--${flag}`);
  if (idx >= 0 && idx + 1 < process.argv.length) return process.argv[idx + 1]!;
  const prefix = `--${flag}=`;
  const match = process.argv.find((a) => a.startsWith(prefix));
  return match === undefined ? fallback : match.slice(prefix.length);
}

/** Recursively copy regular files (skipping dot-entries) in deterministic code-unit order. */
function syncDirectory(from: string, to: string): string[] {
  rmSync(to, { recursive: true, force: true });
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];

  function walk(rel: string): void {
    const srcDir = rel === '' ? from : join(from, rel);
    const entries = readdirSync(srcDir, { withFileTypes: true }).sort((a, b) => byCodeUnit(a.name, b.name));
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const nextRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      const srcPath = join(from, nextRel);
      const dstPath = join(to, nextRel);
      if (entry.isDirectory()) {
        mkdirSync(dstPath, { recursive: true });
        walk(nextRel);
      } else if (entry.isFile()) {
        copyFileSync(srcPath, dstPath);
        copied.push(nextRel);
      }
    }
  }

  walk('');
  return copied;
}

function main(): void {
  const inputArg = readArg('input', '/input');
  const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
  if (!existsSync(inputFile) || !statSync(inputFile).isFile()) {
    process.stderr.write(`token radar (${MODEL_VERSION}): snapshot not found at ${inputFile}\n`);
    process.exit(2);
  }

  const outDir = readArg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
  const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
  const { board, radar } = buildRadar(snapshot);

  const issue = boardIssue(board, snapshot);
  if (issue !== null) {
    process.stderr.write(`token radar (${MODEL_VERSION}): gate validation failed: ${issue}\n`);
    process.exit(1);
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
  writeFileSync(join(outDir, 'data.js'), dataScript(radar));

  process.stdout.write(
    `token radar (${MODEL_VERSION}): ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} watchlist, ` +
      `${board.length} board rows (${radar.early_size} early below $${(snapshot.floor_usd / 1_000_000).toFixed(0)}M, ` +
      `${radar.live_size} live separated); boardIssue=none\n`,
  );

  const dashFiles = syncDirectory(join(ROOT_DIR, 'dashboard'), join(outDir, 'dashboard'));
  if (!dashFiles.includes('index.html')) {
    process.stderr.write(`token radar (${MODEL_VERSION}): dashboard/index.html missing; skipping dossier.json\n`);
    process.exit(1);
  }

  const shotFiles = syncDirectory(join(ROOT_DIR, 'screenshots'), join(outDir, 'screenshots'));
  if (shotFiles.length < 3 || shotFiles.length > SCREENSHOT_CAPS.max) {
    process.stderr.write(
      `token radar (${MODEL_VERSION}): screenshots/ has ${shotFiles.length} file(s); need 3 to ${SCREENSHOT_CAPS.max} images for dossier.json\n`,
    );
    process.exit(1);
  }
  for (const name of shotFiles) {
    if (!PLAIN_NAME.test(name)) {
      process.stderr.write(`token radar (${MODEL_VERSION}): invalid screenshot filename screenshots/${name}\n`);
      process.exit(1);
    }
  }

  const dossier = buildDossier(outDir, {
    text_max_bytes: TEXT_MAX_BYTES,
    screenshots: SCREENSHOT_CAPS,
    dashboard: DASHBOARD_CAPS,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  process.stdout.write(
    `token radar (${MODEL_VERSION}): wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ` +
      `${join(outDir, 'dashboard')} (${dashFiles.length} files), ${join(outDir, 'screenshots')} (${shotFiles.length} images), ` +
      `and ${join(outDir, 'dossier.json')} (${dossier.length} bytes)\n`,
  );
}

main();
