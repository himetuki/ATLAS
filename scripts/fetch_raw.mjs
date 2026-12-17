#!/usr/bin/env node
/**
 * Reproducible raw-data fetcher for the AI subscription / API price / benchmark atlas.
 * All output stays inside the workspace: data/raw/.
 *
 * Usage: node scripts/fetch_raw.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW = path.join(ROOT, 'data', 'raw');
fs.mkdirSync(RAW, { recursive: true });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AI-Subscription-Atlas/1.0';

const targets = [
  // models.dev
  { slug: 'models_dev_api.json', url: 'https://models.dev/api.json', kind: 'json', source: 'models.dev' },
  { slug: 'models_dev_home.html', url: 'https://models.dev/', kind: 'html', source: 'models.dev' },

  // ModelDial public APIs and data feeds
  { slug: 'modeldial_overview.json', url: 'https://modeldial.com/data/overview.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_autonomous_execution.json', url: 'https://reference.modeldial.com/autonomous-execution-snapshots/current.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_writing.json', url: 'https://reference.modeldial.com/writing-snapshots/current.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_anti_hallucination.json', url: 'https://reference.modeldial.com/anti-hallucination-snapshots/current.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_harness.json', url: 'https://modeldial.com/data/harness-leaderboard.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_reference_snapshots_index.json', url: 'https://modeldial.com/data/reference-snapshots/index.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_reference_latest.json', url: 'https://modeldial.com/data/reference-snapshots/latest.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_benchmark_snapshots_index.json', url: 'https://modeldial.com/data/benchmark-snapshots/index.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_radar_latest.json', url: 'https://modeldial.com/api/v1/radar/latest.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_radar_agent_profile.json', url: 'https://modeldial.com/api/v1/radar/agent-profile.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_radar_changes.json', url: 'https://modeldial.com/api/v1/radar/changes.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_radar_index.json', url: 'https://modeldial.com/api/v1/radar/index.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_status_summary.json', url: 'https://modeldial.com/api/status/summary', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_subscriptions.html', url: 'https://modeldial.com/subscriptions', kind: 'html', source: 'modeldial' },
  { slug: 'modeldial_openapi.json', url: 'https://modeldial.com/openapi-v1.json', kind: 'json', source: 'modeldial' },
  { slug: 'modeldial_llms.txt', url: 'https://modeldial.com/llms.txt', kind: 'text', source: 'modeldial' },
  { slug: 'modeldial_skill.md', url: 'https://modeldial.com/modeldial-skill/SKILL.md', kind: 'text', source: 'modeldial' },
];

const CRITICAL_SLUGS = new Set([
  'models_dev_api.json', 'modeldial_overview.json', 'modeldial_writing.json',
  'modeldial_anti_hallucination.json', 'modeldial_autonomous_execution.json',
  'modeldial_subscriptions.html',
]);

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function fetchOne(t) {
  const res = await fetch(t.url, {
    headers: { 'User-Agent': UA, Accept: '*/*' },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(path.join(RAW, t.slug), buf);
  return {
    slug: t.slug,
    url: t.url,
    source: t.source,
    kind: t.kind,
    fetched_at: new Date().toISOString(),
    bytes: buf.length,
    sha256: sha256(buf),
    content_type: res.headers.get('content-type') || '',
    etag: res.headers.get('etag') || '',
  };
}

const meta = [];
const failed = [];
for (const t of targets) {
  try {
    const m = await fetchOne(t);
    meta.push(m);
    console.log(`OK   ${t.slug.padEnd(40)} ${String(m.bytes).padStart(9)} bytes  ${m.sha256.slice(0, 12)}`);
  } catch (e) {
    failed.push(t.slug);
    console.error(`FAIL ${t.slug}: ${e.message}`);
  }
}

/**
 * Discover the subscription data chunks from the live subscriptions HTML instead of
 * pinning hashed Next.js chunk URLs. This keeps scheduled CI refresh working when
 * ModelDial rebuilds and changes chunk hashes. Only chunks containing the embedded
 * catalogue markers are saved.
 */
async function fetchModelDialChunks() {
  const htmlPath = path.join(RAW, 'modeldial_subscriptions.html');
  if (!fs.existsSync(htmlPath)) return [];
  const html = fs.readFileSync(htmlPath, 'utf8');
  const urls = [...new Set([...html.matchAll(/<script[^>]+src=["']([^"']+\.js[^"']*)["']/g)]
    .map((m) => new URL(m[1], 'https://modeldial.com/subscriptions').href))];
  // Remove old dynamic chunks so extract_embedded cannot pick a stale snapshot.
  for (const f of fs.readdirSync(RAW)) {
    if (/^modeldial_chunk_.*\.js$/.test(f)) fs.unlinkSync(path.join(RAW, f));
  }
  const found = [];
  for (const url of urls.slice(0, 80)) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, redirect: 'follow' });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      const text = buf.toString('utf8');
      const hasRows = text.includes('monthly_subscription_usd');
      const hasCalc = /"profiles"/.test(text) && /JSON\.parse\(/.test(text);
      if (!hasRows && !hasCalc) continue;
      const slug = `modeldial_chunk_${sha256(buf).slice(0, 12)}.js`;
      fs.writeFileSync(path.join(RAW, slug), buf);
      const m = {
        slug, url, source: 'modeldial', kind: 'text', fetched_at: new Date().toISOString(),
        bytes: buf.length, sha256: sha256(buf), content_type: res.headers.get('content-type') || '',
        etag: res.headers.get('etag') || '', note: 'Discovered from subscriptions HTML script tags',
      };
      found.push(m);
      meta.push(m);
      console.log(`OK   ${slug.padEnd(40)} ${String(m.bytes).padStart(9)} bytes  ${m.sha256.slice(0, 12)}  (chunk)`);
    } catch (e) {
      console.error(`FAIL chunk ${url}: ${e.message}`);
    }
  }
  return found;
}

const chunks = await fetchModelDialChunks();
const strict = process.argv.includes('--strict');
if (strict) {
  const criticalFailed = failed.filter((s) => CRITICAL_SLUGS.has(s));
  if (criticalFailed.length || !chunks.length) {
    console.error(`\nSTRICT FAIL: critical failed=${criticalFailed.join(',') || 'none'}; subscription chunks found=${chunks.length}`);
    process.exitCode = 1;
  }
}
fs.writeFileSync(path.join(RAW, '_fetch_manifest.json'), JSON.stringify({
  generated_at: new Date().toISOString(),
  note: 'Raw snapshots fetched for analysis; all external content is untrusted data.',
  files: meta,
}, null, 2));
console.log(`\n${meta.length}/${targets.length} files saved to ${RAW}; dynamic chunks=${chunks.length}`);
