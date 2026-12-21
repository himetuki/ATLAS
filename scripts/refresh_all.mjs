#!/usr/bin/env node
/**
 * Full refresh orchestrator (Node.js).
 *
 * Why this exists: a static HTML page can fetch CORS-enabled public JSON at runtime
 * (models.dev API + ModelDial reference feeds), but the subscription quota catalogue,
 * official pricing catalogue and ModelDial main-site JSON endpoints are not CORS-readable
 * (and some are embedded in HTML/Next.js chunks). Those need a server-side fetch + rebuild.
 *
 * Usage (from ai-subscription-lab/):
 *   node scripts/refresh_all.mjs                # fetch + extract + rebuild DB/HTML + verify
 *   node scripts/refresh_all.mjs --no-fetch     # rebuild from current data/raw
 *   node scripts/refresh_all.mjs --skip-verify  # skip verify.mjs
 *   PYTHON=python node scripts/refresh_all.mjs  # override Python executable
 *
 * Notes:
 * - ModelDial's chunk URLs are pinned in scripts/fetch_raw.mjs; if the site rebuilds
 *   and changes chunk hashes, fetch/extract may fail until those URLs are updated.
 * - Everything is written inside this project workspace.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
if (args.has('--help') || args.has('-h')) {
  console.log(`Usage: node scripts/refresh_all.mjs [--no-fetch] [--skip-verify] [--live]
Environment: PYTHON (default: python)`);
  process.exit(0);
}
const noFetch = args.has('--no-fetch');
const skipVerify = args.has('--skip-verify');
const live = args.has('--live');
const PYTHON = process.env.PYTHON || 'python';

const steps = [
  { name: 'fetch public snapshots', cmd: process.execPath, args: ['scripts/fetch_raw.mjs', '--strict'], skip: noFetch },
  { name: 'decode ModelDial embedded subscriptions', cmd: process.execPath, args: ['scripts/extract_embedded.mjs'] },
  { name: 'parse ModelDial multi-model sections', cmd: PYTHON, args: ['scripts/extract_multimodel.py'] },
  { name: 'author official extra catalogue', cmd: process.execPath, args: ['scripts/build_extra_plans.mjs'] },
  { name: 'refresh multi-model coverage', cmd: process.execPath, args: ['scripts/build_model_coverage.mjs', ...(noFetch ? ['--offline'] : [])] },
  { name: 'merge official supplement', cmd: process.execPath, args: ['scripts/merge_supplement.mjs'] },
  { name: 'build normalized dataset', cmd: process.execPath, args: ['scripts/build_dataset.mjs'] },
  { name: 'build SQLite database', cmd: process.execPath, args: ['scripts/build_db.mjs'] },
  { name: 'build single-file HTML', cmd: process.execPath, args: ['scripts/build_site.mjs'] },
  { name: 'verify data / DB / HTML / calculator', cmd: process.execPath, args: ['scripts/verify.mjs', ...(live ? ['--live'] : [])], skip: skipVerify },
];

const started = Date.now();
for (const step of steps) {
  if (step.skip) {
    console.log(`SKIP ${step.name}`);
    continue;
  }
  console.log(`\n== ${step.name} ==`);
  const r = spawnSync(step.cmd, step.args, { cwd: ROOT, stdio: 'inherit', windowsHide: true });
  if (r.error) {
    console.error(`FAILED to start ${step.name}: ${r.error.message}`);
    process.exit(1);
  }
  if (r.status !== 0) {
    console.error(`FAILED ${step.name} (exit ${r.status})`);
    process.exit(r.status || 1);
  }
}
console.log(`\nRefresh complete in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
console.log('Note: runtime browser refresh covers models.dev API + ModelDial reference feeds;');
console.log('subscription quota catalogue and official pricing require this full rebuild.');
