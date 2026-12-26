#!/usr/bin/env node
/**
 * Inline everything into one self-contained, offline HTML file: site/index.html
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');
const PROC = path.join(ROOT, 'data', 'processed');
const RAW = path.join(ROOT, 'data', 'raw');

const read = (p) => fs.readFileSync(p, 'utf8');
const readJson = (p) => JSON.parse(read(p));
const readOptionalJson = (p) => fs.existsSync(p) ? readJson(p) : null;

const template = read(path.join(SITE, 'index.template.html'));
const styles = read(path.join(SITE, 'styles.css'));
const core = read(path.join(SITE, 'calc-core.js'));
const app = read(path.join(SITE, 'app.js'));
const calc = readJson(path.join(PROC, 'calculator_data.json'));
const dataset = readJson(path.join(PROC, 'dataset.json'));
const dbSummary = readJson(path.join(PROC, 'db_summary.json'));
const apiOffers = read(path.join(PROC, 'api_offers.ndjson')).split('\n').filter(Boolean).map(JSON.parse);

// Provider index used by the compact API table
const providerIndex = new Map();
const providers = dataset.api_providers.map((p, i) => { providerIndex.set(p.provider_id, i); return [p.provider_id, p.name]; });
const providerOfferCounts = new Array(providers.length).fill(0);
const compactOffers = apiOffers.map((o) => {
  const pi = providerIndex.get(o.provider_id);
  if (pi == null) throw new Error('unknown provider ' + o.provider_id);
  providerOfferCounts[pi]++;
  return [
    pi, o.name, o.model_id, o.canonical_model_id,
    o.cost_input, o.cost_output, o.cost_cache_read, o.cost_cache_write,
    o.limit_context, o.limit_output, o.status, o.type,
  ];
});

let supplement = null;
const suppPath = path.join(ROOT, 'data', 'supplement', 'supplement_merged.json');
if (fs.existsSync(suppPath)) {
  supplement = readJson(suppPath);
}

const siteData = {
  generated_at: new Date().toISOString(),
  calculator: calc,
  providers,
  provider_offer_counts: providerOfferCounts,
  api_offers: compactOffers,
  harnesses: dataset.harnesses
    .slice()
    .sort((a, b) => a.rank - b.rank)
    .map((h) => ({ id: h.harness_id, name: h.name, rank: h.rank, score: h.score })),
  db_summary: dbSummary,
  sources: dataset.sources,
  supplement,
  api_regional_prices: readOptionalJson(path.join(ROOT, 'data', 'supplement', 'api_regional_prices.json')),
  api_channel_metrics: readOptionalJson(path.join(ROOT, 'data', 'supplement', 'api_channel_metrics.json')),
  free_channels: readOptionalJson(path.join(ROOT, 'data', 'supplement', 'free_channels.json')),
};

const safeJson = JSON.stringify(siteData).replace(/</g, '\\u003c');
const dataScript = 'window.__ATLAS_DATA__=' + safeJson + ';';

for (const [name, content] of [['styles', styles], ['core', core], ['app', app]]) {
  if (/<\/script/i.test(content)) throw new Error(`${name} contains a closing script tag literal`);
}

let html = template;
html = html.replace('/*__STYLES__*/', () => styles);
html = html.replace('/*__DATA__*/', () => dataScript);
html = html.replace('/*__CORE__*/', () => core);
html = html.replace('/*__APP__*/', () => app);

const out = path.join(SITE, 'index.html');
fs.writeFileSync(out, html);
const stats = {
  built_at: new Date().toISOString(),
  output: 'site/index.html',
  bytes: Buffer.byteLength(html),
  offer_count: compactOffers.length,
  provider_count: providers.length,
  supplement_items: supplement ? (supplement.items || []).length : 0,
  inline: { styles: styles.length, core: core.length, app: app.length, data: dataScript.length },
};
fs.writeFileSync(path.join(PROC, 'site_build.json'), JSON.stringify(stats, null, 2));
console.log(JSON.stringify(stats, null, 2));
