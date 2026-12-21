#!/usr/bin/env node
/**
 * Build the SQLite database from the normalised dataset + raw snapshots.
 * Output: db/ai_pricing.db
 * Uses Node 24's built-in node:sqlite (no external dependency).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'raw');
const PROC = path.join(ROOT, 'data', 'processed');
const DB = path.join(ROOT, 'db', 'ai_pricing.db');
fs.mkdirSync(path.dirname(DB), { recursive: true });
if (fs.existsSync(DB)) fs.unlinkSync(DB);

const dataset = JSON.parse(fs.readFileSync(path.join(PROC, 'dataset.json'), 'utf8'));
const apiOffers = fs.readFileSync(path.join(PROC, 'api_offers.ndjson'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const priceTiers = fs.readFileSync(path.join(PROC, 'api_price_tiers.ndjson'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
const manifest = JSON.parse(fs.readFileSync(path.join(RAW, '_fetch_manifest.json'), 'utf8'));
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const db = new DatabaseSync(DB);
db.exec('PRAGMA foreign_keys = ON; PRAGMA synchronous = OFF; PRAGMA journal_mode = MEMORY;');
db.exec(`
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE sources (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  publisher TEXT,
  url TEXT,
  homepage TEXT,
  license TEXT,
  fetched_at TEXT,
  sha256 TEXT,
  notes TEXT
);

CREATE TABLE raw_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  source_slug TEXT,
  url TEXT,
  kind TEXT,
  fetched_at TEXT,
  sha256 TEXT,
  bytes INTEGER,
  content_type TEXT,
  body TEXT NOT NULL
);

CREATE TABLE api_providers (
  provider_id TEXT PRIMARY KEY,
  name TEXT,
  api_base TEXT,
  doc_url TEXT,
  npm TEXT,
  env_json TEXT,
  model_count INTEGER
);

CREATE TABLE canonical_models (
  canonical_model_id TEXT PRIMARY KEY,
  name TEXT,
  lab TEXT,
  family TEXT,
  description TEXT,
  reasoning INTEGER,
  reasoning_options_json TEXT,
  tool_call INTEGER,
  attachment INTEGER,
  structured_output INTEGER,
  temperature INTEGER,
  modalities_input_json TEXT,
  modalities_output_json TEXT,
  open_weights INTEGER,
  knowledge_cutoff TEXT,
  release_date TEXT,
  last_updated TEXT,
  limit_context INTEGER,
  limit_output INTEGER,
  context_max INTEGER,
  output_max INTEGER,
  offer_count INTEGER,
  provider_count INTEGER,
  priced_offer_count INTEGER,
  price_input_min REAL,
  price_input_max REAL,
  price_output_min REAL,
  price_output_max REAL,
  direct_provider_id TEXT,
  direct_model_id TEXT,
  direct_input REAL,
  direct_output REAL,
  direct_cache_read REAL,
  direct_cache_write REAL,
  direct_context INTEGER,
  direct_limit_output INTEGER
);

CREATE TABLE api_offers (
  provider_id TEXT NOT NULL,
  model_id TEXT NOT NULL,
  canonical_model_id TEXT NOT NULL,
  name TEXT,
  description TEXT,
  family TEXT,
  release_date TEXT,
  last_updated TEXT,
  knowledge_cutoff TEXT,
  attachment INTEGER,
  reasoning INTEGER,
  reasoning_options_json TEXT,
  tool_call INTEGER,
  interleaved_json TEXT,
  structured_output INTEGER,
  temperature INTEGER,
  modalities_input_json TEXT,
  modalities_output_json TEXT,
  open_weights INTEGER,
  limit_context INTEGER,
  limit_input INTEGER,
  limit_output INTEGER,
  cost_input REAL,
  cost_output REAL,
  cost_cache_read REAL,
  cost_cache_write REAL,
  cost_reasoning REAL,
  cost_input_audio REAL,
  cost_output_audio REAL,
  cost_tiers_json TEXT,
  cost_context_over_200k_json TEXT,
  status TEXT,
  type TEXT,
  experimental TEXT,
  provider_obj_json TEXT,
  raw_json TEXT,
  api_base TEXT,
  provider_doc_url TEXT,
  provider_name TEXT,
  PRIMARY KEY (provider_id, model_id),
  FOREIGN KEY (provider_id) REFERENCES api_providers(provider_id)
);
CREATE INDEX idx_api_offers_canonical ON api_offers(canonical_model_id);
CREATE INDEX idx_api_offers_status ON api_offers(status);
CREATE INDEX idx_api_offers_cost ON api_offers(cost_input, cost_output);

CREATE TABLE api_price_tiers (
  provider_id TEXT NOT NULL,
  model_id TEXT NOT NULL,
  canonical_model_id TEXT,
  tier_index INTEGER NOT NULL,
  tier_type TEXT,
  tier_size INTEGER,
  cost_input REAL,
  cost_output REAL,
  cost_cache_read REAL,
  cost_cache_write REAL,
  raw_json TEXT,
  PRIMARY KEY (provider_id, model_id, tier_index)
);
CREATE INDEX idx_api_tiers_canonical ON api_price_tiers(canonical_model_id);

CREATE TABLE benchmark_models (
  model_key TEXT PRIMARY KEY,
  display_name TEXT,
  aliases_json TEXT,
  models_dev_canonical_id TEXT,
  models_dev_name TEXT,
  api_direct_provider_id TEXT,
  api_direct_input REAL,
  api_direct_output REAL,
  api_direct_cache_read REAL,
  api_direct_cache_write REAL,
  api_context_limit INTEGER,
  api_output_limit INTEGER,
  api_offer_count INTEGER,
  api_cheapest_input_provider TEXT,
  api_cheapest_input REAL,
  api_cheapest_input_output REAL,
  best_scores_json TEXT
);

CREATE TABLE work_types (
  work_type TEXT PRIMARY KEY,
  name_zh TEXT NOT NULL,
  name_en TEXT,
  group_name TEXT,
  board TEXT,
  field TEXT,
  scale_max REAL,
  description TEXT,
  source_url TEXT
);

CREATE TABLE model_scores (
  model_key TEXT NOT NULL,
  work_type TEXT NOT NULL,
  score REAL NOT NULL,
  board TEXT,
  record_id TEXT,
  configuration_id TEXT,
  effort TEXT,
  connection TEXT,
  display_name TEXT,
  published_at TEXT,
  source_url TEXT,
  PRIMARY KEY (model_key, work_type),
  FOREIGN KEY (model_key) REFERENCES benchmark_models(model_key),
  FOREIGN KEY (work_type) REFERENCES work_types(work_type)
);
CREATE INDEX idx_model_scores_work ON model_scores(work_type, score DESC);

CREATE TABLE benchmark_configs (
  record_id TEXT PRIMARY KEY,
  board TEXT NOT NULL,
  configuration_id TEXT,
  model_key TEXT,
  raw_model_id TEXT,
  display_name TEXT,
  effort TEXT,
  connection TEXT,
  hidden INTEGER,
  scores_json TEXT,
  raw_json TEXT,
  published_at TEXT,
  source_url TEXT
);
CREATE INDEX idx_bench_configs_board ON benchmark_configs(board);
CREATE INDEX idx_bench_configs_model ON benchmark_configs(model_key);

CREATE TABLE harness_axes (
  axis_key TEXT PRIMARY KEY,
  name_zh TEXT,
  name_en TEXT,
  weight REAL,
  description_json TEXT
);

CREATE TABLE harnesses (
  harness_id TEXT PRIMARY KEY,
  name TEXT,
  rank INTEGER,
  score REAL,
  scores_json TEXT,
  missing_source_weight_percent REAL,
  logo TEXT,
  raw_json TEXT
);

CREATE TABLE harness_axis_scores (
  harness_id TEXT NOT NULL,
  axis_key TEXT NOT NULL,
  score REAL,
  PRIMARY KEY (harness_id, axis_key),
  FOREIGN KEY (harness_id) REFERENCES harnesses(harness_id)
);

CREATE TABLE eval_profiles (
  profile_id TEXT PRIMARY KEY,
  group_name TEXT,
  model_id TEXT,
  task TEXT,
  effort TEXT,
  api_dollars REAL,
  duration_ms REAL,
  sample_count INTEGER,
  duration_basis TEXT,
  evidence_hash TEXT,
  call_set_hash TEXT,
  result_id TEXT,
  source_snapshot_hash TEXT,
  raw_json TEXT
);

CREATE TABLE plans (
  plan_key TEXT PRIMARY KEY,
  group_name TEXT,
  provider_code TEXT,
  raw_plan_label TEXT,
  plan_name TEXT,
  region TEXT,
  note TEXT,
  price_note TEXT,
  recommended INTEGER,
  catalog_order INTEGER,
  is_catalog INTEGER NOT NULL DEFAULT 0,
  tier TEXT,
  legacy INTEGER NOT NULL DEFAULT 0,
  legacy_note TEXT,
  in_calculator INTEGER NOT NULL DEFAULT 1,
  source_table TEXT,
  monthly_price REAL,
  currency TEXT,
  monthly_subscription_usd REAL,
  cny_monthly_price REAL,
  promo_flag TEXT,
  promo_note TEXT,
  billing_options_json TEXT,
  official_only INTEGER DEFAULT 0,
  app_only INTEGER DEFAULT 0,
  quota_estimate INTEGER DEFAULT 0,
  quota_note TEXT,
  status TEXT,
  latest_source_date TEXT,
  source_urls_json TEXT,
  raw_plan_keys_json TEXT
);
CREATE INDEX idx_plans_catalog ON plans(is_catalog, catalog_order);

CREATE TABLE subscription_rows (
  record_id TEXT PRIMARY KEY,
  plan_key TEXT NOT NULL,
  group_name TEXT,
  provider_code TEXT,
  raw_plan_label TEXT,
  plan_label_zh TEXT,
  plan_label_en TEXT,
  model_name_zh TEXT,
  model_name_en TEXT,
  model_key TEXT,
  monthly_price REAL,
  currency TEXT,
  monthly_subscription_usd REAL,
  monthly_api_equivalent_usd REAL,
  monthly_tokens REAL,
  weekly_tokens REAL,
  weekly_tokens_high REAL,
  weekly_api_equivalent_usd REAL,
  five_hour_tokens REAL,
  five_hour_api_equivalent_usd REAL,
  record_status TEXT,
  archive INTEGER,
  conflict INTEGER,
  kind TEXT,
  source_date TEXT,
  checked_at TEXT,
  api_prices_checked_at TEXT,
  source_url TEXT,
  token_source_url TEXT,
  usage_source_url TEXT,
  dollar_basis TEXT,
  token_basis TEXT,
  token_bound TEXT,
  evidence_type TEXT,
  source_note TEXT,
  calc_active INTEGER,
  calc_eligible INTEGER,
  calc_historical INTEGER,
  calc_period TEXT,
  calc_work_time INTEGER,
  work_time_supported INTEGER,
  recommendation_supported INTEGER,
  in_catalog INTEGER,
  is_current INTEGER,
  in_calculator INTEGER,
  retiring INTEGER NOT NULL DEFAULT 0,
  raw_json TEXT,
  FOREIGN KEY (plan_key) REFERENCES plans(plan_key)
);
CREATE INDEX idx_sub_rows_plan ON subscription_rows(plan_key);
CREATE INDEX idx_sub_rows_model ON subscription_rows(model_key);
CREATE INDEX idx_sub_rows_status ON subscription_rows(record_status);

CREATE TABLE supplement_plans (
  supplement_id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT,
  plan_name TEXT,
  region TEXT,
  price REAL,
  currency TEXT,
  billing_period TEXT,
  price_note TEXT,
  models_json TEXT,
  quota_note TEXT,
  features_json TEXT,
  status TEXT,
  source_url TEXT,
  source_type TEXT,
  verified_at TEXT,
  confidence TEXT,
  raw_json TEXT
);
CREATE INDEX idx_supplement_provider ON supplement_plans(provider, status);

CREATE TABLE calculator_lanes (
  lane_id TEXT PRIMARY KEY,
  plan_key TEXT NOT NULL,
  plan_name TEXT,
  group_name TEXT,
  provider_code TEXT,
  region TEXT,
  plan_order INTEGER,
  tier TEXT,
  legacy INTEGER DEFAULT 0,
  retiring INTEGER DEFAULT 0,
  in_calculator INTEGER DEFAULT 1,
  app_only INTEGER DEFAULT 0,
  quota_estimate INTEGER DEFAULT 0,
  quota_basis TEXT,
  quota_note TEXT,
  api_derived INTEGER DEFAULT 0,
  api_basis TEXT,
  model_key TEXT,
  model_name TEXT,
  price_usd REAL,
  native_price REAL,
  currency TEXT,
  monthly_api_usd REAL,
  monthly_tokens REAL,
  weekly_tokens REAL,
  five_hour_tokens REAL,
  scores_json TEXT,
  api_ref_json TEXT,
  evidence_json TEXT,
  plan_note TEXT,
  plan_promo_flag TEXT,
  plan_promo_note TEXT,
  evidence_record_id TEXT,
  FOREIGN KEY (plan_key) REFERENCES plans(plan_key)
);
CREATE INDEX idx_lanes_plan ON calculator_lanes(plan_key);
CREATE INDEX idx_lanes_model ON calculator_lanes(model_key);

CREATE VIEW v_plan_model_scores AS
SELECT l.lane_id, l.plan_key, l.plan_name, l.group_name, l.region, l.model_key, l.model_name,
       l.price_usd, l.native_price, l.currency, l.monthly_api_usd, l.monthly_tokens,
       s.work_type, s.score, s.effort, s.connection
FROM calculator_lanes l
JOIN model_scores s ON s.model_key = l.model_key;

CREATE VIEW v_api_offers_labeled AS
SELECT o.*, p.name AS provider_name_clean
FROM api_offers o JOIN api_providers p ON p.provider_id = o.provider_id;
`);

const insertMany = (table, cols, rows) => {
  const sql = `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`;
  const stmt = db.prepare(sql);
  for (const r of rows) {
    stmt.run(...cols.map((c) => {
      const v = r[c];
      if (v === undefined || v === null) return null;
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v === 'object') return JSON.stringify(v);
      return v;
    }));
  }
};

db.exec('BEGIN');
try {
  // meta
  for (const [k, v] of Object.entries({
    dataset_name: dataset.meta.name,
    dataset_version: dataset.meta.version,
    built_at: new Date().toISOString(),
    source_data_as_of: JSON.stringify(dataset.meta.data_as_of),
    counts: JSON.stringify(dataset.meta.counts),
    notes: JSON.stringify(dataset.meta.notes),
    weights: JSON.stringify(dataset.meta.weights),
    schema_version: '1.0',
  })) {
    db.prepare('INSERT INTO meta(key,value) VALUES (?,?)').run(k, v);
  }

  // sources
  insertMany('sources', ['slug', 'name', 'publisher', 'url', 'homepage', 'license', 'fetched_at', 'sha256', 'notes'],
    dataset.sources.map((s) => ({ ...s, homepage: s.homepage || null })));

  // raw documents: fetched files + generated embedded extracts
  const extraRaw = [
    { slug: 'modeldial_subs_current_raw.json', source: 'modeldial', kind: 'json', note: 'Extracted from modeldial_subs_bundle.js', dir: RAW },
    { slug: 'modeldial_subs_calc_raw.json', source: 'modeldial', kind: 'json', note: 'Extracted from modeldial_calc_bundle.js', dir: RAW },
    { slug: 'modeldial_workload_profiles_raw.json', source: 'modeldial', kind: 'json', note: 'Extracted from modeldial_subs_bundle.js', dir: RAW },
    { slug: 'modeldial_multimodel_plans.json', source: 'modeldial', kind: 'json', note: 'Extracted from server-rendered multi-model sections of subscriptions HTML', dir: RAW },
    { slug: 'official_plans_west.json', source: 'official-supplement-west', kind: 'json', note: 'Official pricing research snapshot (2026-12-17)', dir: path.join(ROOT, 'data', 'supplement') },
    { slug: 'official_plans_cn.json', source: 'official-supplement-cn', kind: 'json', note: 'Official pricing research snapshot (2026-12-17)', dir: path.join(ROOT, 'data', 'supplement') },
    { slug: 'official_plans_extra.json', source: 'official-supplement-extra', kind: 'json', note: 'Extra official catalogue: Trae, Qoder, Doubao Work, WorkBuddy INTL, Cursor legacy', dir: path.join(ROOT, 'data', 'supplement') },
  ];
  const manifestMap = new Map(manifest.files.map((f) => [f.slug, f]));
  const rawList = manifest.files.map((f) => ({ ...f, source_slug: f.source, dir: RAW }))
    .concat(extraRaw.map((e) => {
      const buf = fs.readFileSync(path.join(e.dir, e.slug));
      return { slug: e.slug, url: 'embedded in modeldial page/bundle', source_slug: e.source, kind: e.kind, fetched_at: new Date().toISOString(), bytes: buf.length, sha256: sha256(buf), content_type: 'application/json', note: e.note, dir: e.dir };
    }));
  for (const f of rawList) {
    const body = fs.readFileSync(path.join(f.dir, f.slug), 'utf8');
    db.prepare(`INSERT INTO raw_documents(slug,source_slug,url,kind,fetched_at,sha256,bytes,content_type,body) VALUES (?,?,?,?,?,?,?,?,?)`)
      .run(f.slug, f.source_slug, f.url, f.kind, f.fetched_at, f.sha256, f.bytes, f.content_type || '', body);
  }

  insertMany('api_providers', ['provider_id', 'name', 'api_base', 'doc_url', 'npm', 'env_json', 'model_count'], dataset.api_providers);
  insertMany('canonical_models', [
    'canonical_model_id', 'name', 'lab', 'family', 'description', 'reasoning', 'reasoning_options_json',
    'tool_call', 'attachment', 'structured_output', 'temperature', 'modalities_input_json', 'modalities_output_json',
    'open_weights', 'knowledge_cutoff', 'release_date', 'last_updated', 'limit_context', 'limit_output',
    'context_max', 'output_max', 'offer_count', 'provider_count', 'priced_offer_count',
    'price_input_min', 'price_input_max', 'price_output_min', 'price_output_max',
    'direct_provider_id', 'direct_model_id', 'direct_input', 'direct_output', 'direct_cache_read',
    'direct_cache_write', 'direct_context', 'direct_limit_output',
  ], dataset.api_canonical_models);
  insertMany('api_offers', [
    'provider_id', 'model_id', 'canonical_model_id', 'name', 'description', 'family', 'release_date', 'last_updated',
    'knowledge_cutoff', 'attachment', 'reasoning', 'reasoning_options_json', 'tool_call', 'interleaved_json',
    'structured_output', 'temperature', 'modalities_input_json', 'modalities_output_json', 'open_weights',
    'limit_context', 'limit_input', 'limit_output', 'cost_input', 'cost_output', 'cost_cache_read', 'cost_cache_write',
    'cost_reasoning', 'cost_input_audio', 'cost_output_audio', 'cost_tiers_json', 'cost_context_over_200k_json',
    'status', 'type', 'experimental', 'provider_obj_json', 'raw_json', 'api_base', 'provider_doc_url', 'provider_name',
  ], apiOffers);
  insertMany('api_price_tiers', ['provider_id', 'model_id', 'canonical_model_id', 'tier_index', 'tier_type', 'tier_size', 'cost_input', 'cost_output', 'cost_cache_read', 'cost_cache_write', 'raw_json'], priceTiers);

  insertMany('benchmark_models', [
    'model_key', 'display_name', 'aliases_json', 'models_dev_canonical_id', 'models_dev_name', 'api_direct_provider_id',
    'api_direct_input', 'api_direct_output', 'api_direct_cache_read', 'api_direct_cache_write', 'api_context_limit',
    'api_output_limit', 'api_offer_count', 'api_cheapest_input_provider', 'api_cheapest_input', 'api_cheapest_input_output',
  ], dataset.benchmark_models.map((m) => ({ ...m, best_scores_json: JSON.stringify(m.best_scores || {}) })));
  insertMany('work_types', ['work_type', 'name_zh', 'name_en', 'group_name', 'board', 'field', 'scale_max', 'description', 'source_url'],
    dataset.work_types.map((w) => ({ work_type: w.id, ...w })));
  insertMany('model_scores', ['model_key', 'work_type', 'score', 'board', 'record_id', 'configuration_id', 'effort', 'connection', 'display_name', 'published_at', 'source_url'], dataset.model_scores);
  insertMany('benchmark_configs', ['record_id', 'board', 'configuration_id', 'model_key', 'raw_model_id', 'display_name', 'effort', 'connection', 'hidden', 'scores_json', 'raw_json', 'published_at', 'source_url'],
    dataset.benchmark_configs.map((c) => ({
      ...c,
      hidden: c.hidden ? 1 : 0,
      scores_json: JSON.stringify(c.scores),
      raw_json: c.raw_json || null,
    })));

  insertMany('harness_axes', ['axis_key', 'name_zh', 'name_en', 'weight', 'description_json'],
    dataset.harness_axes.map((a) => ({ axis_key: a.key, name_zh: a.zh, name_en: a.en, weight: a.weight, description_json: JSON.stringify(a.description || {}) })));
  insertMany('harnesses', ['harness_id', 'name', 'rank', 'score', 'scores_json', 'missing_source_weight_percent', 'logo', 'raw_json'], dataset.harnesses);
  const harnessAxisRows = [];
  for (const h of dataset.harnesses) {
    const scores = JSON.parse(h.scores_json || '{}');
    for (const [k, v] of Object.entries(scores)) harnessAxisRows.push({ harness_id: h.harness_id, axis_key: k, score: v });
  }
  insertMany('harness_axis_scores', ['harness_id', 'axis_key', 'score'], harnessAxisRows);

  insertMany('eval_profiles', ['profile_id', 'group_name', 'model_id', 'task', 'effort', 'api_dollars', 'duration_ms', 'sample_count', 'duration_basis', 'evidence_hash', 'call_set_hash', 'result_id', 'source_snapshot_hash', 'raw_json'], dataset.eval_profiles);

  insertMany('plans', ['plan_key', 'group_name', 'provider_code', 'raw_plan_label', 'plan_name', 'region', 'note', 'price_note', 'recommended', 'catalog_order', 'is_catalog', 'tier', 'legacy', 'legacy_note', 'in_calculator', 'source_table', 'monthly_price', 'currency', 'monthly_subscription_usd', 'cny_monthly_price', 'promo_flag', 'promo_note', 'billing_options_json', 'official_only', 'app_only', 'quota_estimate', 'quota_note', 'status', 'latest_source_date', 'source_urls_json', 'raw_plan_keys_json'],
    dataset.plans.map((p) => ({ ...p, recommended: p.recommended ? 1 : 0, is_catalog: p.is_catalog ? 1 : 0, legacy: p.legacy ? 1 : 0, in_calculator: p.in_calculator === 0 ? 0 : 1, official_only: p.official_only ? 1 : 0, app_only: p.app_only ? 1 : 0, quota_estimate: p.quota_estimate ? 1 : 0 })));

  insertMany('subscription_rows', [
    'record_id', 'plan_key', 'group_name', 'provider_code', 'raw_plan_label', 'plan_label_zh', 'plan_label_en',
    'model_name_zh', 'model_name_en', 'model_key', 'monthly_price', 'currency', 'monthly_subscription_usd',
    'monthly_api_equivalent_usd', 'monthly_tokens', 'weekly_tokens', 'weekly_tokens_high', 'weekly_api_equivalent_usd',
    'five_hour_tokens', 'five_hour_api_equivalent_usd', 'record_status', 'archive', 'conflict', 'kind', 'source_date',
    'checked_at', 'api_prices_checked_at', 'source_url', 'token_source_url', 'usage_source_url', 'dollar_basis',
    'token_basis', 'token_bound', 'evidence_type', 'source_note', 'calc_active', 'calc_eligible', 'calc_historical',
    'calc_period', 'calc_work_time', 'work_time_supported', 'recommendation_supported', 'in_catalog', 'is_current',
    'in_calculator', 'retiring', 'raw_json',
  ], dataset.subscription_rows);

  const calcLanes = JSON.parse(fs.readFileSync(path.join(PROC, 'calculator_data.json'), 'utf8')).lanes;
  insertMany('calculator_lanes', [
    'lane_id', 'plan_key', 'plan_name', 'group_name', 'provider_code', 'region', 'plan_order',
    'tier', 'legacy', 'retiring', 'in_calculator', 'app_only', 'quota_estimate', 'quota_basis', 'quota_note', 'api_derived', 'api_basis', 'model_key', 'model_name',
    'price_usd', 'native_price', 'currency', 'monthly_api_usd', 'monthly_tokens', 'weekly_tokens', 'five_hour_tokens',
    'scores_json', 'api_ref_json', 'evidence_json', 'plan_note', 'plan_promo_flag', 'plan_promo_note', 'evidence_record_id',
  ], calcLanes.map((l) => ({
    ...l,
    app_only: l.app_only ? 1 : 0,
    quota_estimate: l.quota_estimate ? 1 : 0,
    scores_json: JSON.stringify(l.scores),
    api_ref_json: JSON.stringify(l.api_ref),
    evidence_json: JSON.stringify(l.evidence),
    evidence_record_id: l.evidence?.record_id,
  })));

  // Official pricing supplement (all 210 collected items, including quarterly/yearly/legacy variants)
  const supplementRows = [];
  for (const sf of ['official_plans_west.json', 'official_plans_cn.json', 'official_plans_extra.json']) {
    const fp = path.join(ROOT, 'data', 'supplement', sf);
    if (!fs.existsSync(fp)) continue;
    const j = JSON.parse(fs.readFileSync(fp, 'utf8'));
    for (const it of j.items || []) {
      supplementRows.push({
        provider: it.provider, plan_name: it.plan_name, region: it.region,
        price: typeof it.price === 'number' ? it.price : null, currency: it.currency,
        billing_period: it.billing_period, price_note: it.price_note,
        models_json: JSON.stringify(it.models || []), quota_note: it.quota_note,
        features_json: JSON.stringify(it.features || []), status: it.status,
        source_url: it.source_url, source_type: it.source_type,
        verified_at: it.verified_at, confidence: it.confidence, raw_json: JSON.stringify(it),
      });
    }
  }
  insertMany('supplement_plans', ['provider', 'plan_name', 'region', 'price', 'currency', 'billing_period', 'price_note', 'models_json', 'quota_note', 'features_json', 'status', 'source_url', 'source_type', 'verified_at', 'confidence', 'raw_json'], supplementRows);

  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}

// Record post-build integrity checks
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((r) => r.name);
const tableCounts = {};
for (const t of tables) tableCounts[t] = db.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get().n;
console.log('DB tables:', JSON.stringify(tableCounts, null, 2));
console.log('integrity_check:', JSON.stringify(db.prepare('PRAGMA integrity_check').get()));
console.log('foreign_key_check rows:', db.prepare('PRAGMA foreign_key_check').all().length);
db.exec('PRAGMA optimize; VACUUM;');
db.close();
const size = fs.statSync(DB).size;
fs.writeFileSync(path.join(PROC, 'db_summary.json'), JSON.stringify({
  built_at: new Date().toISOString(),
  database: 'db/ai_pricing.db',
  bytes: size,
  tables: tableCounts,
  integrity: 'checked',
}, null, 2));
console.log(`DB written: ${DB} (${(size / 1024 / 1024).toFixed(2)} MiB)`);
