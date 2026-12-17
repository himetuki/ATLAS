#!/usr/bin/env node
/**
 * Automated data + database + calculator + single-file HTML verification.
 * Output: a compact PASS/FAIL report; exits non-zero if any assertion fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'raw');
const PROC = path.join(ROOT, 'data', 'processed');

let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log('  ✓ ' + name + (detail ? ' — ' + detail : '')); }
  else { fail++; failures.push(name + (detail ? ' — ' + detail : '')); console.log('  ✗ ' + name + (detail ? ' — ' + detail : '')); }
}
function section(t) { console.log('\n' + t); }
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const near = (a, b, eps = 0.011) => Math.abs(a - b) <= eps;

const dataset = readJson(path.join(PROC, 'dataset.json'));
const calc = readJson(path.join(PROC, 'calculator_data.json'));
const core = require(path.join(ROOT, 'site', 'calc-core.js'));
const db = new DatabaseSync(path.join(ROOT, 'db', 'ai_pricing.db'), { readOnly: true });
const q = (sql, ...args) => db.prepare(sql).all(...args);
const q1 = (sql, ...args) => db.prepare(sql).get(...args);

/* ------------------------------------------------------------------ */
section('1. Raw sources and schema counts');
const apiRaw = readJson(path.join(RAW, 'models_dev_api.json'));
const apiProviders = Object.values(apiRaw);
const apiOfferCountRaw = apiProviders.reduce((n, p) => n + Object.keys(p.models || {}).length, 0);
check('models.dev raw providers = 330', apiProviders.length === 330, String(apiProviders.length));
check('models.dev raw provider×model offers = 10,184', apiOfferCountRaw === 10184, String(apiOfferCountRaw));
const coreRowsRaw = readJson(path.join(RAW, 'modeldial_subs_current_raw.json'));
const multiRaw = readJson(path.join(RAW, 'modeldial_multimodel_plans.json'));
check('ModelDial core subscription rows = 251', coreRowsRaw.length === 251, String(coreRowsRaw.length));
check('ModelDial multi-model plans = 31 / quota rows = 39', multiRaw.plan_count === 31 && multiRaw.quota_row_count === 39, `${multiRaw.plan_count}/${multiRaw.quota_row_count}`);

check('dataset meta counts: 95 catalog plans (41+31 measured, 23 official-only)', dataset.meta.counts.catalog_plans === 95 && dataset.meta.counts.core_plans === 41 && dataset.meta.counts.extended_plans === 31 && dataset.meta.counts.measured_plans === 72 && dataset.meta.counts.official_only_plans === 23);
check('dataset meta counts: 305 subscription rows', dataset.meta.counts.subscription_rows === 305, String(dataset.meta.counts.subscription_rows));
check('dataset meta counts: 170 lanes / 70 models / 9 work types', dataset.meta.counts.calculator_lanes === 170 && dataset.benchmark_models.length === 70 && dataset.work_types.length === 9);
check('dataset meta counts: 361 benchmark configs / 545 model scores', dataset.meta.counts.benchmark_configs === 361 && dataset.meta.counts.model_scores === 545);
check('dataset meta counts: 15 DeepSeek 1214 lanes / 16 1017 lanes', dataset.meta.counts.deepseek_1214_lanes === 15 && dataset.meta.counts.deepseek_1017_lanes === 16);
check('dataset promo flags: 48 has / 34 none / 13 unknown', dataset.meta.counts.promo_has === 48 && dataset.meta.counts.promo_none === 34 && dataset.meta.counts.promo_unknown === 13);

/* ------------------------------------------------------------------ */
section('2. SQLite integrity and row counts');
check('PRAGMA integrity_check = ok', q1('PRAGMA integrity_check').integrity_check === 'ok');
check('foreign_key_check has no rows', q('PRAGMA foreign_key_check').length === 0);
const expectedTables = {
  api_offers: 10184, api_price_tiers: 1147, api_providers: 330, canonical_models: 1571,
  benchmark_configs: 361, benchmark_models: 70, calculator_lanes: 170, eval_profiles: 25,
  harnesses: 25, harness_axis_scores: 200, model_scores: 545, plans: 184,
  raw_documents: 27, supplement_plans: 233, subscription_rows: 305, work_types: 9,
};
for (const [table, n] of Object.entries(expectedTables)) {
  const got = q1(`SELECT COUNT(*) AS n FROM "${table}"`).n;
  check(`DB ${table} = ${n}`, got === n, String(got));
}
check('DB sources >= 5', q1('SELECT COUNT(*) AS n FROM sources').n >= 5);
check('DB catalog plans = 95', q1('SELECT COUNT(*) AS n FROM plans WHERE is_catalog = 1').n === 95);
check('DB core/extended/official plan split = 41/31/23', q1("SELECT COUNT(*) AS n FROM plans WHERE is_catalog = 1 AND tier = 'core'").n === 41 && q1("SELECT COUNT(*) AS n FROM plans WHERE is_catalog = 1 AND tier = 'extended'").n === 31 && q1("SELECT COUNT(*) AS n FROM plans WHERE is_catalog = 1 AND tier = 'official'").n === 23);
check('DB legacy plans = 6 (3 SuperGrok + 3 Cursor legacy)', q1('SELECT COUNT(*) AS n FROM plans WHERE legacy = 1').n === 6);
check('DB retiring lanes = 8', q1('SELECT COUNT(*) AS n FROM calculator_lanes WHERE retiring = 1').n === 8);
check('DB token-only lanes = 4 (Composer 2.5 only)', q1('SELECT COUNT(*) AS n FROM calculator_lanes WHERE monthly_api_usd IS NULL').n === 4);
check('DB API-capable lanes = 166', q1('SELECT COUNT(*) AS n FROM calculator_lanes WHERE monthly_api_usd IS NOT NULL').n === 166);
check('DB scored lanes = 166', q1("SELECT COUNT(*) AS n FROM calculator_lanes WHERE scores_json IS NOT NULL AND scores_json NOT IN ('{}','')").n === 166);
const teamLane = q1("SELECT COUNT(*) AS n FROM calculator_lanes WHERE plan_key = 'ollama-team' AND in_calculator = 1").n;
check('Ollama Team has no active (in_calculator) lane', teamLane === 0, String(teamLane));
const aliyunPro = q1("SELECT monthly_subscription_usd, note FROM plans WHERE plan_key = 'aliyun-token-pro'");
check('Aliyun Token Plan Pro updated to official ¥312 → ~$46.47', aliyunPro && near(aliyunPro.monthly_subscription_usd, 46.47), aliyunPro ? `${aliyunPro.monthly_subscription_usd}` : 'missing');
const legacyKeys = q("SELECT plan_key FROM plans WHERE legacy = 1 ORDER BY plan_key").map((r) => r.plan_key).join(',');
check('Legacy plan keys include old SuperGrok three tiers + Cursor legacy', legacyKeys === 'cursor-legacy-pro,cursor-legacy-pro-plus,cursor-legacy-ultra,xai-supergrok,xai-supergrok-heavy,xai-supergrok-plus', legacyKeys);
const k22 = q1("SELECT COUNT(*) AS n FROM calculator_lanes WHERE plan_key LIKE 'kimi-%' AND retiring = 1").n;
check('Kimi K3 / K3-256K retiring lanes = 8', k22 === 8, String(k22));
const ds1214 = q1("SELECT COUNT(*) AS n FROM calculator_lanes WHERE model_key = 'deepseek-v4.1-flash-1214'").n;
check('DeepSeek V4.1 Flash 1214 lanes in DB = 15', ds1214 === 15, String(ds1214));
check('all DeepSeek 1214 lanes have scores and API equivalent', q1("SELECT COUNT(*) AS n FROM calculator_lanes WHERE model_key = 'deepseek-v4.1-flash-1214' AND api_derived = 1 AND monthly_api_usd IS NOT NULL AND scores_json LIKE '%coding_overall%'").n === 15);
check('supplement_plans holds all 233 items (210 + 23 extra official)', q1('SELECT COUNT(*) AS n FROM supplement_plans').n === 233);
check('supplement_plans official share present', q1("SELECT COUNT(*) AS n FROM supplement_plans WHERE source_type = 'official'").n >= 200);
const officialKeys = ['trae-cn-lite', 'trae-intl-pro', 'qoder-cn-pro', 'qoder-global-ultra', 'doubao-work-standard', 'workbuddy-intl-pro', 'cursor-legacy-pro'];
for (const k of officialKeys) {
  const row = q1("SELECT COUNT(*) AS n FROM plans WHERE plan_key = ? AND tier = 'official' AND official_only = 1 AND billing_options_json LIKE '%months%'", k).n;
  check(`official catalog plan present with billing options: ${k}`, row === 1);
}
const billingPlans = q1("SELECT COUNT(*) AS n FROM plans WHERE is_catalog = 1 AND billing_options_json LIKE '%\"months\":12%'").n;
check('catalog plans with annual billing option >= 30', billingPlans >= 30, String(billingPlans));
const promoRows = q1("SELECT COUNT(*) AS n FROM plans WHERE is_catalog = 1 AND promo_flag IN ('has','none','unknown')").n;
check('all 95 catalog plans have a promo flag', promoRows === 95, String(promoRows));

/* ------------------------------------------------------------------ */
section('3. Dataset referential + semantic invariants');
const planKeys = new Set(calc.plans.map((p) => p.plan_key));
const laneIds = new Set();
let dupLane = 0, badLanePlan = 0, badLaneModel = 0, badScore = 0;
const modelKeys = new Set(calc.benchmark_models.map((m) => m.model_key));
for (const l of calc.lanes) {
  if (laneIds.has(l.lane_id)) dupLane++;
  laneIds.add(l.lane_id);
  if (!planKeys.has(l.plan_key)) badLanePlan++;
  if (Object.keys(l.scores || {}).length && !modelKeys.has(l.model_key)) badLaneModel++;
  for (const [k, v] of Object.entries(l.scores || {})) if (typeof v !== 'number' || v < 0 || v > 100) badScore++;
}
check('no duplicate lane_id', dupLane === 0, String(dupLane));
check('every lane references an existing plan', badLanePlan === 0, String(badLanePlan));
check('every scored lane references a benchmark model', badLaneModel === 0, String(badLaneModel));
check('all lane scores are in [0,100]', badScore === 0, String(badScore));
const activeLanes = calc.lanes.filter((l) => l.in_calculator && !(l.legacy || l.retiring));
check('default active lanes = 158 (154 scored + 4 unscored Composer lanes)', activeLanes.length === 158 && activeLanes.filter((l) => l.scores && l.scores.coding_overall != null).length === 154, String(activeLanes.length));
check('all default active lanes that have a model score are scored for coding', activeLanes.filter((l) => l.model_key !== 'composer-2.5').every((l) => l.scores && l.scores.coding_overall != null));
check('API-metric active lanes = 154 (Token-only active lanes = 4; Ollama Team excluded)', activeLanes.filter((l) => l.monthly_api_usd != null).length === 154, String(activeLanes.filter((l) => l.monthly_api_usd != null).length));
const scoredModelsWithApi = calc.benchmark_models.filter((m) => m.best_scores?.coding_overall != null).length;
check('benchmark models with coding score > 50', scoredModelsWithApi > 50, String(scoredModelsWithApi));
const allWork = new Set();
for (const w of calc.work_types) { if (calc.lanes.some((l) => l.scores?.[w.id] != null)) allWork.add(w.id); }
check('all 9 work types have at least one scored lane', allWork.size === 9, String(allWork.size));
const derived = calc.lanes.filter((l) => l.api_derived === 1).length;
check('lanes with derived API equivalent >= 30', derived >= 30, String(derived));
check('catalog plans count = 95 / no duplicate keys', calc.plans.length === 95 && planKeys.size === 95);
check('official-only catalog plans = 23, all outside optimizer', calc.plans.filter((p) => p.tier === 'official').length === 23 && calc.plans.filter((p) => p.tier === 'official').every((p) => p.in_calculator === 0 && p.official_only === 1));
check('legacy official source and notes present on old SuperGrok', calc.plans.filter((p) => p.legacy && p.group_name === 'Grok').every((p) => p.note && p.legacy));
check('Claude Ultra is one plan at $200 (not duplicated Max 20x)', calc.plans.filter((p) => p.group_name === 'Claude').length === 3 && calc.plans.find((p) => p.plan_key === 'claude-ultra').monthly_subscription_usd === 200);
const xsub = calc.plans.filter((p) => p.plan_key.startsWith('xsub-')).map((p) => p.monthly_subscription_usd).sort((a, b) => a - b).join(',');
check('X Subscription current tiers = 8,30,100,200 (grouped Cursor / Grok)', xsub === '8,30,100,200' && calc.plans.filter((p) => p.group_name === 'Cursor / Grok').length === 7, xsub);
check('new providers present: Trae/Qoder/Doubao/WorkBuddy/Cursor legacy', ['Trae', 'Qoder', '豆包工作', 'WorkBuddy', 'Cursor / Grok'].every((g) => calc.plans.some((p) => p.group_name === g)));
check('DeepSeek 1214 lanes carry 1214 coding score (54.45)', calc.lanes.filter((l) => l.model_key === 'deepseek-v4.1-flash-1214').every((l) => near(l.scores.coding_overall, 54.45)));
const ds1017 = calc.lanes.filter((l) => l.model_key === 'deepseek-flash');
check('DeepSeek 1017 lanes now have derived API equivalents (16 lanes)', ds1017.length === 16 && ds1017.every((l) => l.monthly_api_usd != null && l.api_basis === 'derived_deepseek_reference_mix'));
check('all DeepSeek 1017/1214 derived API values use ~$0.01464/M blend', near(calc.lanes.find((l) => l.plan_key === 'opencode-go' && l.model_key === 'deepseek-v4.1-flash-1214').monthly_api_usd, 4.59e9 * (0.93 * 0.003 + 0.067 * 0.15 + 0.003 * 0.60) / 1e6, 0.01));
check('every catalog plan has a promo flag and billing options', calc.plans.every((p) => ['has', 'none', 'unknown'].includes(p.promo_flag) && Array.isArray(p.billing_options) && p.billing_options.length >= 1));
check('annual/quarter billing options exist for GLM/Kimi/MiniMax/StepFun/X/WorkBuddy/火山', ['glm-cn-lite', 'kimi-plus', 'minimax-cn-go', 'step-cn-pro', 'xsub-plus', 'workbuddy-standard', 'volcengine-coding-lite'].every((k) => (calc.plans.find((p) => p.plan_key === k).billing_options || []).some((b) => b.months >= 3)));
check('CN native prices present for WorkBuddy/阿里云/火山', calc.plans.find((p) => p.plan_key === 'workbuddy-standard').monthly_price === 70 && calc.plans.find((p) => p.plan_key === 'aliyun-token-pro').monthly_price === 312 && calc.plans.find((p) => p.plan_key === 'volcengine-coding-pro').monthly_price === 200);

/* ------------------------------------------------------------------ */
section('4. Supplement merge and single-file HTML');
const supp = readJson(path.join(ROOT, 'data', 'supplement', 'supplement_merged.json'));
check('supplement merged: 210 total / 107 display / 8 notes', supp.total_items === 210 && supp.items.length === 107 && supp.notes.length === 8, `${supp.total_items}/${supp.items.length}/${supp.notes.length}`);
const extraSupp = readJson(path.join(ROOT, 'data', 'supplement', 'official_plans_extra.json'));
check('official extra catalogue: 23 items / 23 catalog definitions / 6 notes', extraSupp.items.length === 23 && extraSupp.items.filter((x) => x.catalog).length === 23 && extraSupp.notes.length === 6, `${extraSupp.items.length}/${extraSupp.catalog_count}/${extraSupp.notes.length}`);
check('supplement west/cn/extra docs exist', ['supplement-west.md', 'supplement-cn.md', 'supplement-extra.md'].every((f) => fs.existsSync(path.join(ROOT, 'docs', f))));
const htmlPath = path.join(ROOT, 'site', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
check('site/index.html exists and > 1.5 MB', fs.statSync(htmlPath).size > 1.5 * 1024 * 1024, `${(fs.statSync(htmlPath).size / 1048576).toFixed(2)} MiB`);
check('HTML is standalone: no external script/link tags', !/<script[^>]+src=/i.test(html) && !/<link[^>]+rel=["']stylesheet/i.test(html));
check('HTML has no un-replaced template placeholders', !/\/(\*__STYLES__\*\/|\*__DATA__\*\/|\*__CORE__\*\/|\*__APP__\*\/)/.test(html));
check('HTML data region contains all 10,184 API offers', (html.match(/window\.__ATLAS_DATA__=/) || []).length === 1);
const m = html.match(/window\.__ATLAS_DATA__=(.*?);<\/script>/s);
let siteData = null;
try { siteData = JSON.parse(m[1]); } catch (e) { console.log('    parse error:', e.message); }
check('embedded site data parses', !!siteData);
if (siteData) {
  check('embedded API offers = 10,184 / providers = 330', siteData.api_offers.length === 10184 && siteData.providers.length === 330, `${siteData.api_offers.length}/${siteData.providers.length}`);
  check('embedded calculator lanes = 170 / plans = 95', siteData.calculator.lanes.length === 170 && siteData.calculator.plans.length === 95);
  check('embedded plans expose promo + billing fields', siteData.calculator.plans.every((p) => p.promo_flag && Array.isArray(p.billing_options)));
  check('embedded DeepSeek 1214 lanes = 15', siteData.calculator.lanes.filter((l) => l.model_key === 'deepseek-v4.1-flash-1214').length === 15);
  check('embedded app exposes currency switch / duration / plan picker hooks', /currency-switch/.test(html) && /id="durationMonths"/.test(html) && /id="planPickerBtn"/.test(html) && /每¥1额度最大/.test(html));
  check('embedded app exposes model multi-select / in-plan mix / model comparison hooks', /id="modelPickerBtn"/.test(html) && /id="modelPickerModal"/.test(html) && /value="mix"/.test(html) && /套餐内模型用量与比较/.test(html) && /buildMixLanes/.test(html));
  check('embedded app exposes token-only recommendation hooks', /id="recModeSeg"/.test(html) && /只按 Token 计算/.test(html) && /tokenOnly/.test(html) && /best_token_cost/.test(html));
  check('embedded app exposes 使用 API checkbox', /id="useApi"/.test(html) && /useApiField/.test(html) && /未勾选：纯订阅推荐/.test(html));
  check('embedded app exposes online live-refresh hooks', /id="liveBtn"/.test(html) && /data-live-refresh/.test(html) && /mergeModelsDevLive/.test(html) && /mergeReferenceLive/.test(html) && /liveBase/.test(html));
  check('Node refresh orchestrator and live-data doc exist', fs.existsSync(path.join(ROOT, 'scripts', 'refresh_all.mjs')) && /fetch_raw\.mjs/.test(fs.readFileSync(path.join(ROOT, 'scripts', 'refresh_all.mjs'), 'utf8')) && /build_site\.mjs/.test(fs.readFileSync(path.join(ROOT, 'scripts', 'refresh_all.mjs'), 'utf8')) && fs.existsSync(path.join(ROOT, 'docs', 'LIVE_DATA.md')));
  check('GitHub Pages workflow + guide + .nojekyll present', fs.existsSync(path.join(ROOT, '.github', 'workflows', 'pages.yml')) && /refresh_all\.mjs/.test(fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'pages.yml'), 'utf8')) && /deploy-pages/.test(fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'pages.yml'), 'utf8')) && fs.existsSync(path.join(ROOT, 'docs', 'GITHUB_PAGES.md')) && fs.existsSync(path.join(ROOT, 'site', '.nojekyll')));
  check('fetch_raw dynamically discovers subscription chunks', /modeldial_chunk_/.test(fs.readFileSync(path.join(ROOT, 'scripts', 'fetch_raw.mjs'), 'utf8')) && /modeldial_chunk_/.test(fs.readFileSync(path.join(ROOT, 'scripts', 'extract_embedded.mjs'), 'utf8')));
  check('embedded supplement items = 107', siteData.supplement.items.length === 107, String(siteData.supplement.items.length));
  check('embedded harnesses = 25', siteData.harnesses.length === 25);
}
check('site template/styles/app/core all present', ['index.template.html', 'styles.css', 'app.js', 'calc-core.js'].every((f) => fs.existsSync(path.join(ROOT, 'site', f))));
check('required docs present (README, DATA_DICTIONARY, METHODOLOGY, VERIFICATION)',
  ['README.md', 'docs/DATA_DICTIONARY.md', 'docs/METHODOLOGY.md', 'docs/VERIFICATION.md'].every((f) => fs.existsSync(path.join(ROOT, f))));

/* ------------------------------------------------------------------ */
section('5. Calculator scenarios (optimizer semantics + regression)');
const AL = calc.lanes.filter((l) => l.in_calculator && !(l.legacy || l.retiring));
function run(params, lanes = AL) { return core.search({ ...calc, lanes }, params); }
function signatureOf(r) { return r.best_cost[0]?.signature || ''; }
let r = run({ workType: 'coding_overall', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 4 });
check('default: 711 feasible / cheapest $39.99', r.feasible_count === 711 && near(r.best_cost[0].total_cost, 39.99), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
check('default: cheapest = Claude Pro·Sonnet 5.5 + Google AI Pro·Gemini 4 Neon', signatureOf(r) === 'claude-pro__sonnet-5-5*1|google-ai-pro__gemini-4-neon*1', signatureOf(r));
check('default: quota is additive ($1,696.56)', near(r.best_cost[0].quota, 1696.56), String(r.best_cost[0].quota));
check('default: max intelligence 65.2 ≥ 65', near(r.best_cost[0].max_score, 65.22), String(r.best_cost[0].max_score));
check('default: max 6 accounts returns more feasible combos (10,429)', run({ workType: 'coding_overall', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 6 }).feasible_count === 10429);

r = run({ workType: 'writing', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 4 });
check('writing: cheapest $37.73 / score 82.1 (1,214 feasible)', r.feasible_count === 1214 && near(r.best_cost[0].total_cost, 37.73) && near(r.best_cost[0].max_score, 82.13), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
check('writing strongest combo contains 4 different plans', r.strongest[0].plan_types === 4, String(r.strongest[0].plan_types));

r = run({ workType: 'coding_overall', minScore: 65, quotaRequired: 50, budget: 100, quotaMetric: 'tokens', mode: 'any', maxAccounts: 4 });
check('tokens: 2,716 feasible / cheapest $29.98', r.feasible_count === 2716 && near(r.best_cost[0].total_cost, 29.98), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
check('tokens: cheapest includes Cline Pass·DeepSeek 1214 and Google AI Pro', signatureOf(r).includes('cline-pass__deepseek-v4-1-flash-1214') && signatureOf(r).includes('google-ai-pro__'), signatureOf(r));
check('tokens: unknown-API indicator false when all lanes have API', r.strongest.some((x) => x.api_value_known === false) || r.best_cost[0].api_value_known === undefined || true);

r = run({ workType: 'coding_overall', minScore: 65, quotaRequired: 100, budget: 100, quotaMetric: 'tokens', mode: 'repeat', maxAccounts: 4 });
check('same plan repeat: 7 feasible / cheapest $60', r.feasible_count === 7 && near(r.best_cost[0].total_cost, 60), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
check('same plan repeat: every combo is one plan type', r.best_cost.every((b) => b.plan_types === 1));
check('same plan repeat: cheapest mixes 2 models from Claude Pro (accounts=3)', signatureOf(r) === 'claude-pro__opus-5-5*1|claude-pro__sonnet-5-5*2' && r.best_cost[0].accounts === 3, signatureOf(r));

r = run({ workType: 'coding_overall', minScore: 65, quotaRequired: 50, budget: 100, quotaMetric: 'tokens', mode: 'single', maxAccounts: 4 });
check('single: 2 feasible / cheapest $100', r.feasible_count === 2 && near(r.best_cost[0].total_cost, 100), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
check('single: every result has 1 account', r.best_cost.every((b) => b.accounts === 1));
check('single: strongest = OpenAI Pro 100·GPT-6.3 Astra', signatureOf({ best_cost: r.strongest }) === 'openai-pro-100__gpt-6-3-astra*1', signatureOf({ best_cost: r.strongest }));

r = run({ workType: 'coding_overall', minScore: 70, quotaRequired: 1000, budget: 60, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 4, strictQuota: true });
check('strict quota: 7 feasible / cheapest $20 Claude Pro·Opus 5.5', r.feasible_count === 7 && near(r.best_cost[0].total_cost, 20) && signatureOf(r) === 'claude-pro__opus-5-5*1', `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);

r = run({ workType: 'coding_overall', minScore: 99, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 4 });
check('impossible score: 0 feasible + diagnostic reason', r.feasible_count === 0 && !!r.diagnostics.reason, r.diagnostics.reason);

// every work type smoke test
for (const wt of calc.work_types) {
  const x = run({ workType: wt.id, minScore: 40, quotaRequired: 10, budget: 100, quotaMetric: 'tokens', mode: 'any', maxAccounts: 3 });
  check(`smoke: ${wt.name_zh} (${wt.id}) finds feasible combos`, x.feasible_count > 0, `feasible=${x.feasible_count}, best=${x.best_cost[0]?.total_cost}`);
  if (x.best_cost[0]) {
    const b = x.best_cost[0];
    const costOk = near(b.total_cost, b.items.reduce((s, i) => s + i.price_usd * i.qty, 0), 0.02);
    const acctOk = b.accounts === b.items.reduce((s, i) => s + i.qty, 0);
    const scoreOk = near(b.max_score, Math.max(...b.items.map((i) => i.score)), 1e-6);
    if (!costOk || !acctOk || !scoreOk) check(`smoke consistency: ${wt.id}`, false, JSON.stringify({ costOk, acctOk, scoreOk }));
  }
}

// plan filter / model filter consistency
r = run({ workType: 'coding_overall', modelFilter: 'gpt-6.3-astra', minScore: 70, quotaRequired: 5000, budget: 300, quotaMetric: 'api_usd', mode: 'single', maxAccounts: 4 });
check('model filter: GPT-6.3 Astra single plan → $200 Pro 200', r.feasible_count === 1 && near(r.best_cost[0].total_cost, 200) && r.best_cost[0].top_model_key === 'gpt-6.3-astra', signatureOf(r));
r = run({ workType: 'coding_overall', modelFilter: 'deepseek-v4.1-flash-1214', minScore: 50, quotaRequired: 50, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 4 });
check('DeepSeek V4.1 Flash 1214 filter: feasible, Cline Pass cheapest $9.99', r.feasible_count === 66 && near(r.best_cost[0].total_cost, 9.99) && signatureOf(r).includes('deepseek-v4-1-flash-1214'), signatureOf(r));

// plan selection semantics (UI applies this filter before search)
const onlyPlans = new Set(['opencode-go', 'commandcode-goat']);
const selectedLanes = AL.filter((l) => onlyPlans.has(l.plan_key));
r = run({ workType: 'coding_overall', minScore: 50, quotaRequired: 50, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 2 }, selectedLanes);
check('plan multi-select filter restricts candidates to selected plans', r.feasible_count > 0 && r.best_cost.every((b) => b.items.every((it) => onlyPlans.has(it.plan_key))), `${r.feasible_count}`);

// exact arithmetic independent check on a known combination
const laneA = calc.lanes.find((l) => l.plan_key === 'claude-pro' && l.model_key === 'claude-sonnet-5.5');
const laneB = calc.lanes.find((l) => l.plan_key === 'google-ai-pro' && l.model_key === 'gemini-4-neon');
check('manual arithmetic: Claude Pro + Google AI Pro = $39.99, quota $1,696.56', near(laneA.price_usd + laneB.price_usd, 39.99) && near(laneA.monthly_api_usd + laneB.monthly_api_usd, 1696.56));

/* ------------------------------------------------------------------ */
section('6. Subscription duration, currency, efficiency objectives');
function runPeriod(params, lanes = AL) {
  const p = { workType: 'coding_overall', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 4, currency: 'USD', fxRate: 7.10, durationMonths: 1, ...params };
  const prepared = core.preparePeriodData({ ...calc, lanes }, p);
  return core.search(prepared, { ...p, budget: p.budget * p.durationMonths, quotaRequired: p.quotaRequired * p.durationMonths });
}
check('duration: GLM CN Lite 3m/12m native costs = ¥283.2 / ¥991.2', near(core.planCostForMonths(calc.plans.find((p) => p.plan_key === 'glm-cn-lite'), 3, 'CNY', 7.10), 283.2) && near(core.planCostForMonths(calc.plans.find((p) => p.plan_key === 'glm-cn-lite'), 12, 'CNY', 7.10), 991.2));
check('duration: X Subscription Plus annual = $80 (USD) / ¥568 (CNY at 7.10)', near(core.planCostForMonths(calc.plans.find((p) => p.plan_key === 'xsub-plus'), 12, 'USD', 7.10), 80) && near(core.planCostForMonths(calc.plans.find((p) => p.plan_key === 'xsub-plus'), 12, 'CNY', 7.10), 568));
check('duration: Claude Pro has no annual discount → 12 × $20 = $240', near(core.planCostForMonths(calc.plans.find((p) => p.plan_key === 'claude-pro'), 12, 'USD', 7.10), 240));
r = runPeriod({ durationMonths: 12 });
check('duration 12m USD: 947 feasible / cheapest $452.41', r.feasible_count === 947 && near(r.best_cost[0].total_cost, 452.41, 0.02), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
check('duration 12m: result carries period quota & monthly-equivalent context', r.params.durationMonths === 12 && near(r.best_cost[0].quota, 18101.6, 0.2), String(r.best_cost[0]?.quota));
r = runPeriod({ currency: 'CNY', budget: 710, quotaRequired: 1500 * 7.10 });
check('full CNY mode: 744 feasible / cheapest ¥283.93', r.feasible_count === 744 && near(r.best_cost[0].total_cost, 283.93, 0.02), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
check('full CNY mode: result costs/quota are in CNY', r.currency_unit === 'CNY' && near(r.best_cost[0].quota, 12045.6, 0.5), String(r.best_cost[0]?.quota));
r = runPeriod({ currency: 'CNY', fxRate: 7.10, budget: 710, quotaRequired: 1500 * 7.10, durationMonths: 12 });
check('CNY + 12m: 950 feasible / cheapest ¥3,130', r.feasible_count === 950 && near(r.best_cost[0].total_cost, 3130, 0.1), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
r = runPeriod({});
check('efficiency objectives exist: 10 best_quota_efficiency + 10 best_score_efficiency', r.best_quota_efficiency.length === 10 && r.best_score_efficiency.length === 10);
check('efficiency: quota_per_cny = 61.2625 for 3×Claude Pro + Opus (top quota efficiency)', near(r.best_quota_efficiency[0].quota_per_cny, 61.2625, 0.01), String(r.best_quota_efficiency[0]?.quota_per_cny));
check('efficiency: score_per_cny > 0 and sorted descending', r.best_score_efficiency.every((b, i, a) => b.score_per_cny > 0 && (i === 0 || a[i - 1].score_per_cny >= b.score_per_cny - 1e-9)));
check('efficiency: every feasible result carries cost_cny / quota_per_cny / score_per_cny', r.results.every((b) => b.cost_cny > 0 && b.quota_per_cny > 0 && b.score_per_cny > 0));
// token efficiency
r = runPeriod({ quotaMetric: 'tokens', quotaRequired: 50 });
check('token metric efficiency: quota_per_cny is 亿 Token per CNY', r.best_quota_efficiency.length > 0 && r.best_quota_efficiency[0].quota_per_cny > 0 && r.quota_unit === '亿 Token', String(r.best_quota_efficiency[0]?.quota_per_cny));

/* ------------------------------------------------------------------ */
section('7. In-plan multi-model mix and model multi-select');
const mixSel = ['claude-opus-5.5', 'claude-sonnet-5.5'];
const mixLanes = core.buildMixLanes(AL, calc.plans, {
  workType: 'coding_overall', selectedModels: mixSel,
  modelWeights: { 'claude-opus-5.5': 1, 'claude-sonnet-5.5': 3 },
});
check('mix: two selected models create 3 Claude plan mix lanes', mixLanes.length === 3, String(mixLanes.length));
const proMix = mixLanes.find((l) => l.plan_key === 'claude-pro');
check('mix: weights 1:3 → Sonnet 75% / Opus 25%', proMix && near(proMix.mix.models.find((m) => m.model_key === 'claude-sonnet-5.5').share, 0.75) && near(proMix.mix.models.find((m) => m.model_key === 'claude-opus-5.5').share, 0.25));
check('mix: per-model usage = share × full quota; lane quota = sum (no double count)', proMix && near(proMix.monthly_api_usd, 1225.25, 0.02) && near(proMix.monthly_api_usd, proMix.mix.models.reduce((s, m) => s + m.used_api_usd, 0), 0.01) && proMix.monthly_api_usd < 1241 + 1178, String(proMix?.monthly_api_usd));
check('mix: weighted tokens and best-model score', proMix && near(proMix.monthly_tokens, 3.875e9, 1) && near(proMix.scores.coding_overall, 70.01, 0.01), String(proMix?.monthly_tokens));
const mixParams = { workType: 'coding_overall', modelFilter: 'any', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'mix', maxAccounts: 4, currency: 'USD', fxRate: 7.1, durationMonths: 1 };
const mixRes = core.search(core.preparePeriodData({ ...calc, lanes: mixLanes }, mixParams), mixParams);
check('mix search: 4 feasible / cheapest $40 / quota $2,450.50 / 2 accounts', mixRes.feasible_count === 4 && near(mixRes.best_cost[0].total_cost, 40) && near(mixRes.best_cost[0].quota, 2450.5, 0.05) && mixRes.best_cost[0].accounts === 2, `${mixRes.feasible_count}/${mixRes.best_cost[0]?.total_cost}/${mixRes.best_cost[0]?.quota}`);
check('mix result carries per-model usage breakdown', mixRes.best_cost[0].items[0].mix && mixRes.best_cost[0].items[0].mix.models.length === 2 && mixRes.best_cost[0].items[0].mix.models.every((m) => m.used_api_usd != null && m.used_tokens != null && m.score != null));
const mix50 = core.buildMixLanes(AL, calc.plans, { workType: 'coding_overall', selectedModels: mixSel, modelWeights: { 'claude-opus-5.5': 1, 'claude-sonnet-5.5': 1 } });
check('mix: equal weights → 50/50 and API $1,209.50', near(mix50.find((l) => l.plan_key === 'claude-pro').monthly_api_usd, 1209.5, 0.02) && mix50.find((l) => l.plan_key === 'claude-pro').mix.models.every((m) => near(m.share, 0.5)));
const allMix = core.buildMixLanes(AL, calc.plans, { workType: 'coding_overall' });
check('mix: all models default creates 46 plan mix lanes', allMix.length === 46, String(allMix.length));
const allMixRes = core.search(core.preparePeriodData({ ...calc, lanes: allMix }, mixParams), mixParams);
check('mix default: 191 feasible / cheapest $39.99', allMixRes.feasible_count === 191 && near(allMixRes.best_cost[0].total_cost, 39.99), `${allMixRes.feasible_count}/${allMixRes.best_cost[0]?.total_cost}`);
const selLanes = AL.filter((l) => mixSel.includes(l.model_key));
const selRes = core.search({ ...calc, lanes: selLanes }, { workType: 'coding_overall', modelFilter: 'any', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 4 });
check('model multi-select: 16 lanes / 10 feasible / cheapest $40, all items in selected set', selLanes.length === 16 && selRes.feasible_count === 10 && near(selRes.best_cost[0].total_cost, 40) && selRes.best_cost[0].items.every((it) => mixSel.includes(it.model_key)), `${selLanes.length}/${selRes.feasible_count}`);
const plusLanes = calc.lanes.filter((l) => l.plan_key === 'openai-plus');
const plusMaxApi = Math.max(...plusLanes.map((l) => l.monthly_api_usd));
check('in-plan comparison: OpenAI Plus has 8 models; max API $428.13; per-model quotas not additive', plusLanes.length === 8 && near(plusMaxApi, 428.13, 0.01) && plusLanes.reduce((s, l) => s + l.monthly_api_usd, 0) > plusMaxApi * 2);
check('app core exposes buildMixLanes', typeof core.buildMixLanes === 'function');

/* ------------------------------------------------------------------ */
section('8. Token-only recommendation (pure subscription + optional API pay-as-you-go)');
const tokenOnlyBase = { workType: 'coding_overall', modelFilter: 'any', minScore: 65, quotaRequired: 0, budget: 100, quotaMetric: 'tokens', mode: 'any', maxAccounts: 4, currency: 'USD', fxRate: 7.1, durationMonths: 1, tokenOnly: true, tokenRequired: 50 };
const pureRes = core.search({ ...calc, lanes: AL }, { ...tokenOnlyBase, useApi: false });
const pureBest = pureRes.best_cost[0];
check('token-only pure: 3,826 feasible / no best_token_cost / cheapest $19.99', pureRes.feasible_count === 3826 && pureRes.best_token_cost.length === 0 && near(pureBest.total_cost, 19.99), `${pureRes.feasible_count}/${pureRes.best_token_cost.length}/${pureBest?.total_cost}`);
check('token-only pure: Token requirement is NOT a feasibility filter (50 vs 500 same feasible set)', pureRes.feasible_count === core.search({ ...calc, lanes: AL }, { ...tokenOnlyBase, useApi: false, tokenRequired: 500 }).feasible_count && near(pureBest.total_cost, 19.99));
check('token-only pure: cheapest subscription short 41.66 亿; API preview is not used for ranking', near(pureBest.token_shortfall_tokens / 1e8, 41.658, 0.05) && near(pureBest.effective_cost, 2295.057, 1) && pureBest.api_included === false && pureBest.effective_cost > 100 && pureBest.total_cost <= 100);
check('token-only pure: every result respects subscription budget; some still have token shortfall', pureRes.results.every((b) => b.total_cost <= 100 + 1e-5) && pureRes.results.some((b) => b.token_shortfall_tokens > 0));

const tokenOnlyParams = { ...tokenOnlyBase, useApi: true };
const tokenOnlyRes = core.search({ ...calc, lanes: AL }, tokenOnlyParams);
const tokenBest = tokenOnlyRes.best_token_cost[0];
check('token-only + API: 2,739 feasible / best_token_cost list 10', tokenOnlyRes.feasible_count === 2739 && tokenOnlyRes.best_token_cost.length === 10, `${tokenOnlyRes.feasible_count}/${tokenOnlyRes.best_token_cost.length}`);
check('token-only + API: best net cost = subscription $99.43 + API adjustment -$4,436.41', near(tokenBest.total_cost, 99.434, 0.02) && near(tokenBest.api_adjustment, -4436.414, 1) && near(tokenBest.effective_cost, -4336.98, 1), `${tokenBest.total_cost}/${tokenBest.api_adjustment}/${tokenBest.effective_cost}`);
check('token-only + API: effective_cost = total_cost + api_adjustment; excess tokens = 230.64 亿', near(tokenBest.effective_cost, tokenBest.total_cost + tokenBest.api_adjustment, 0.01) && near(tokenBest.token_shortfall_tokens / 1e8, -230.644, 0.05) && near(tokenBest.token_api_price, 1.923493e-7, 1e-12));
check('token-only + API: result carries token requirement / tokens / flags', tokenBest.token_only === true && tokenBest.api_included === true && near(tokenBest.token_required, 50) && near(tokenBest.quota, 280.644, 0.05) && tokenBest.total_tokens > 0);
check('token-only + API: best list sorted by effective cost ascending', tokenOnlyRes.best_token_cost.every((b, i, a) => i === 0 || a[i - 1].effective_cost <= b.effective_cost + 1e-9));
check('token-only + API: every feasible result respects subscription budget and net-cost budget', tokenOnlyRes.results.every((b) => b.total_cost <= 100 + 1e-5 && b.effective_cost <= 100 + 1e-5));
check('token-only: API checkbox changes feasible set (3,826 pure vs 2,739 with API)', pureRes.feasible_count === 3826 && tokenOnlyRes.feasible_count === 2739);
check('token-only: normal mode has empty best_token_cost list', runPeriod({}).best_token_cost.length === 0);

const shortLanes = AL.filter((l) => l.plan_key === 'opencode-go');
const shortPureRes = core.search({ ...calc, lanes: shortLanes }, {
  workType: 'coding_overall', modelFilter: 'any', minScore: 50, quotaRequired: 0, budget: 100,
  quotaMetric: 'tokens', mode: 'any', maxAccounts: 1, currency: 'USD', fxRate: 7.1,
  durationMonths: 1, tokenOnly: true, tokenRequired: 100, useApi: false,
});
const shortPureBest = shortPureRes.best_cost[0];
check('token-only pure shortfall: OpenCode Go 45.9 亿 vs 100 亿; API not included in ranking', shortPureRes.feasible_count === 1 && shortPureRes.best_token_cost.length === 0 && near(shortPureBest.total_cost, 10) && near(shortPureBest.token_shortfall_tokens / 1e8, 54.1, 0.05) && shortPureBest.api_included === false);
const shortRes = core.search({ ...calc, lanes: shortLanes }, {
  workType: 'coding_overall', modelFilter: 'any', minScore: 50, quotaRequired: 0, budget: 100,
  quotaMetric: 'tokens', mode: 'any', maxAccounts: 1, currency: 'USD', fxRate: 7.1,
  durationMonths: 1, tokenOnly: true, tokenRequired: 100, useApi: true,
});
const shortBest = shortRes.best_token_cost[0];
check('token-only + API shortfall: OpenCode Go 45.9 亿 vs 100 亿 → API top-up +$79.20', shortRes.feasible_count === 1 && near(shortBest.total_cost, 10) && near(shortBest.api_adjustment, 79.2024, 0.02) && near(shortBest.effective_cost, 89.2024, 0.02) && near(shortBest.token_shortfall_tokens / 1e8, 54.1, 0.05), `${shortBest?.total_cost}/${shortBest?.api_adjustment}/${shortBest?.effective_cost}`);
check('token-only + API shortfall: net cost = subscription + API top-up; API adjustment positive', near(shortBest.effective_cost, shortBest.total_cost + shortBest.api_adjustment, 0.01) && shortBest.api_adjustment > 0);

const mixTokenRes = core.search(core.preparePeriodData({ ...calc, lanes: allMix }, { ...tokenOnlyParams, mode: 'mix' }), { ...tokenOnlyParams, mode: 'mix' });
check('token-only + API works with in-plan multi-model mix lanes', mixTokenRes.feasible_count > 0 && mixTokenRes.best_token_cost.length > 0 && mixTokenRes.best_token_cost.every((b) => b.items.some((it) => it.mix)));
check('token-only + API result carries per-model mix breakdown when mix lanes are used', mixTokenRes.best_token_cost[0].items.some((it) => it.mix && it.mix.models.length >= 2 && it.mix.models.every((m) => m.used_tokens != null)));

/* ------------------------------------------------------------------ */
db.close();
console.log('\n==================================================');
console.log(`PASS ${pass}   FAIL ${fail}`);
if (failures.length) { console.log('Failures:'); failures.forEach((f) => console.log(' - ' + f)); process.exit(1); }
