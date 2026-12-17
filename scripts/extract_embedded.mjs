#!/usr/bin/env node
/**
 * ModelDial's subscription page is a client component whose catalogue data is embedded
 * in a Next.js chunk as JSON.parse('...') string literals. This script extracts only
 * those string literals (evaluated as plain strings in an isolated VM, never executed)
 * and writes them to data/raw/.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'raw');
const dynamicChunks = fs.readdirSync(RAW).filter((f) => /^modeldial_chunk_.*\.js$/.test(f));
const bundleFiles = dynamicChunks.length
  ? dynamicChunks
  : ['modeldial_subs_bundle.js', 'modeldial_calc_bundle.js'];
const datasets = [];
for (const file of bundleFiles) {
  const src = fs.readFileSync(path.join(RAW, file), 'utf8');
  const re = /JSON\.parse\(('(?:\\.|[^'\\])*')\)/g;
  let m;
  while ((m = re.exec(src))) {
    try {
      const literal = vm.runInNewContext(m[1], Object.create(null), { timeout: 1000 });
      const obj = JSON.parse(literal);
      datasets.push({ file, at: m.index, length: literal.length, obj });
    } catch (e) {
      console.warn('skip non-JSON literal', file, 'at', m.index, e.message);
    }
  }
}

const rows = datasets.find((d) => Array.isArray(d.obj) && d.obj.length > 200 && d.obj[0]?.monthly_subscription_usd !== undefined);
const calc = datasets.find((d) => d.obj && !Array.isArray(d.obj) && Array.isArray(d.obj.plans) && Array.isArray(d.obj.profiles));
const profiles = datasets.find((d) => d.obj && !Array.isArray(d.obj) && Array.isArray(d.obj.profiles) && d.obj.schemaVersion === 1);

if (!rows) throw new Error('subscription rows dataset not found');
if (!calc) throw new Error('calculator dataset not found');

fs.writeFileSync(path.join(RAW, 'modeldial_subs_current_raw.json'), JSON.stringify(rows.obj, null, 2));
fs.writeFileSync(path.join(RAW, 'modeldial_subs_calc_raw.json'), JSON.stringify(calc.obj, null, 2));
if (profiles) fs.writeFileSync(path.join(RAW, 'modeldial_workload_profiles_raw.json'), JSON.stringify(profiles.obj, null, 2));

console.log(JSON.stringify({
  extracted_at: new Date().toISOString(),
  bundle: 'modeldial_subs_bundle.js',
  datasets: datasets.map((d) => ({ at: d.at, length: d.length, type: Array.isArray(d.obj) ? `array[${d.obj.length}]` : `object{${Object.keys(d.obj).slice(0, 6).join(',')}}` })),
  rows: rows.obj.length,
  calc_plans: calc.obj.plans.length,
  workload_profiles: profiles?.obj?.profiles?.length || 0,
}, null, 2));
