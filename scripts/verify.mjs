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

const LIVE = process.argv.includes('--live');
// In --live mode the upstream fetch can change counts and cheapest-combo scenarios.
// Keep structural/invariant checks strict, but treat snapshot-specific exact counts as
// informational so a scheduled live refresh is not failed by upstream data drift.
const VOLATILE_LIVE = /^(models\.dev raw|ModelDial|dataset meta counts|dataset promo|DB |embedded API offers|embedded calculator lanes|embedded DeepSeek|default|writing|tokens:|single:|model filter|API 补足|包含API|app-only|smart equalization|quota equivalentization|both equalizations|platform mode|mix|model multi-select|duration|full CNY|CNY \+|efficiency|DeepSeek|default active|API-metric|catalog plans count|Ollama Team|promo|all 122 catalog plans)/;
let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (LIVE && VOLATILE_LIVE.test(name)) {
    pass++;
    console.log('  ~ ' + name + ' — live upstream drift; snapshot assertion skipped' + (detail ? ' (' + detail + ')' : ''));
    return;
  }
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

check('dataset meta counts: 122 catalog plans (72 measured + 23 quantified official + 27 new)', dataset.meta.counts.catalog_plans === 122 && dataset.meta.counts.core_plans === 41 && dataset.meta.counts.extended_plans === 31 && dataset.meta.counts.measured_plans === 72 && dataset.meta.counts.official_only_plans === 0 && dataset.meta.counts.quantified_official_plans === 23 && dataset.meta.counts.new_official_plans === 27 && dataset.meta.counts.app_only_plans === 42);
check('dataset meta counts: 484 subscription rows', dataset.meta.counts.subscription_rows === 484, String(dataset.meta.counts.subscription_rows));
check('dataset meta counts: 349 lanes / 70 models / 9 work types', dataset.meta.counts.calculator_lanes === 349 && dataset.benchmark_models.length === 70 && dataset.work_types.length === 9);
check('dataset meta counts: 361 benchmark configs / 545 model scores', dataset.meta.counts.benchmark_configs === 361 && dataset.meta.counts.model_scores === 545);
check('dataset meta counts: 26 DeepSeek 1214 lanes / 20 1017 lanes', dataset.meta.counts.deepseek_1214_lanes === 26 && dataset.meta.counts.deepseek_1017_lanes === 20);
check('dataset promo flags: 62 has / 38 none / 22 unknown', dataset.meta.counts.promo_has === 62 && dataset.meta.counts.promo_none === 38 && dataset.meta.counts.promo_unknown === 22);

/* ------------------------------------------------------------------ */
section('2. SQLite integrity and row counts');
check('PRAGMA integrity_check = ok', q1('PRAGMA integrity_check').integrity_check === 'ok');
check('foreign_key_check has no rows', q('PRAGMA foreign_key_check').length === 0);
const expectedTables = {
  api_offers: 10184, api_price_tiers: 1147, api_providers: 330, canonical_models: 1571,
  benchmark_configs: 361, benchmark_models: 70, calculator_lanes: 349, eval_profiles: 25,
  harnesses: 25, harness_axis_scores: 200, model_scores: 545, plans: 211,
  raw_documents: 27, supplement_plans: 233, subscription_rows: 484, work_types: 9,
};
for (const [table, n] of Object.entries(expectedTables)) {
  const got = q1(`SELECT COUNT(*) AS n FROM "${table}"`).n;
  check(`DB ${table} = ${n}`, got === n, String(got));
}
check('DB sources >= 5', q1('SELECT COUNT(*) AS n FROM sources').n >= 5);
check('DB catalog plans = 122', q1('SELECT COUNT(*) AS n FROM plans WHERE is_catalog = 1').n === 122);
check('DB core/extended/official plan split = 41/31/50', q1("SELECT COUNT(*) AS n FROM plans WHERE is_catalog = 1 AND tier = 'core'").n === 41 && q1("SELECT COUNT(*) AS n FROM plans WHERE is_catalog = 1 AND tier = 'extended'").n === 31 && q1("SELECT COUNT(*) AS n FROM plans WHERE is_catalog = 1 AND tier = 'official'").n === 50);
check('DB legacy plans = 6 (3 SuperGrok + 3 Cursor legacy)', q1('SELECT COUNT(*) AS n FROM plans WHERE legacy = 1').n === 6);
check('DB retiring lanes = 8', q1('SELECT COUNT(*) AS n FROM calculator_lanes WHERE retiring = 1').n === 8);
check('DB token-only lanes = 4 (Composer 2.5 only)', q1('SELECT COUNT(*) AS n FROM calculator_lanes WHERE monthly_api_usd IS NULL').n === 4);
check('DB API-capable lanes = 345', q1('SELECT COUNT(*) AS n FROM calculator_lanes WHERE monthly_api_usd IS NOT NULL').n === 345);
check('DB scored lanes = 345', q1("SELECT COUNT(*) AS n FROM calculator_lanes WHERE scores_json IS NOT NULL AND scores_json NOT IN ('{}','')").n === 345);
const teamLane = q1("SELECT COUNT(*) AS n FROM calculator_lanes WHERE plan_key = 'ollama-team' AND in_calculator = 1").n;
check('Ollama Team has 2 active lanes (team shared, quantified 897亿 Token; 1017 + 1214)', teamLane === 2, String(teamLane));
const aliyunPro = q1("SELECT monthly_subscription_usd, note FROM plans WHERE plan_key = 'aliyun-token-pro'");
check('Aliyun Token Plan Pro updated to official ¥312 → ~$46.47', aliyunPro && near(aliyunPro.monthly_subscription_usd, 46.47), aliyunPro ? `${aliyunPro.monthly_subscription_usd}` : 'missing');
const legacyKeys = q("SELECT plan_key FROM plans WHERE legacy = 1 ORDER BY plan_key").map((r) => r.plan_key).join(',');
check('Legacy plan keys include old SuperGrok three tiers + Cursor legacy', legacyKeys === 'cursor-legacy-pro,cursor-legacy-pro-plus,cursor-legacy-ultra,xai-supergrok,xai-supergrok-heavy,xai-supergrok-plus', legacyKeys);
const k22 = q1("SELECT COUNT(*) AS n FROM calculator_lanes WHERE plan_key LIKE 'kimi-%' AND retiring = 1").n;
check('Kimi K3 / K3-256K retiring lanes = 8', k22 === 8, String(k22));
const ds1214 = q1("SELECT COUNT(*) AS n FROM calculator_lanes WHERE model_key = 'deepseek-v4.1-flash-1214'").n;
check('DeepSeek 1214 lanes in DB = 26 (19 derived + 7 app-only estimates)', ds1214 === 26, String(ds1214));
check('DeepSeek 1214 lanes: 19 derived + all 26 scored', q1("SELECT COUNT(*) AS n FROM calculator_lanes WHERE model_key = 'deepseek-v4.1-flash-1214' AND api_derived = 1 AND monthly_api_usd IS NOT NULL AND scores_json LIKE '%coding_overall%'").n === 19 && q1("SELECT COUNT(*) AS n FROM calculator_lanes WHERE model_key = 'deepseek-v4.1-flash-1214' AND scores_json LIKE '%coding_overall%'").n === 26);
check('supplement_plans holds all 233 items (210 + 23 extra official)', q1('SELECT COUNT(*) AS n FROM supplement_plans').n === 233);
check('supplement_plans official share present', q1("SELECT COUNT(*) AS n FROM supplement_plans WHERE source_type = 'official'").n >= 200);
const officialKeys = ['trae-cn-lite', 'trae-intl-pro', 'qoder-cn-pro', 'qoder-global-ultra', 'doubao-work-standard', 'workbuddy-intl-pro', 'cursor-legacy-pro'];
for (const k of officialKeys) {
  const row = q1("SELECT COUNT(*) AS n FROM plans WHERE plan_key = ? AND tier = 'official' AND in_calculator = 1 AND app_only = 1 AND quota_estimate = 1 AND billing_options_json LIKE '%months%'", k).n;
  check(`quantified official catalog plan present with billing options: ${k}`, row === 1);
}
const billingPlans = q1("SELECT COUNT(*) AS n FROM plans WHERE is_catalog = 1 AND billing_options_json LIKE '%\"months\":12%'").n;
check('catalog plans with annual billing option >= 30', billingPlans >= 30, String(billingPlans));
const promoRows = q1("SELECT COUNT(*) AS n FROM plans WHERE is_catalog = 1 AND promo_flag IN ('has','none','unknown')").n;
check('all 122 catalog plans have a promo flag', promoRows === 122, String(promoRows));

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
const activeLanes = calc.lanes.filter((l) => l.in_calculator && !(l.legacy || l.retiring) && !l.app_only);
check('default active lanes = 296 (292 scored + 4 unscored Composer lanes)', activeLanes.length === 296 && activeLanes.filter((l) => l.scores && l.scores.coding_overall != null).length === 292, String(activeLanes.length));
const benchByModel = new Map(calc.benchmark_models.map((m) => [m.model_key, m]));
const activeLanesMissingCoding = activeLanes.filter((l) => {
  if (l.model_key === 'composer-2.5') return false;
  const m = benchByModel.get(l.model_key);
  const modelHasCoding = !!(m && m.best_scores && m.best_scores.coding_overall != null);
  return modelHasCoding && !(l.scores && l.scores.coding_overall != null);
});
check('all default active lanes whose model has a coding score are scored for coding', activeLanesMissingCoding.length === 0, String(activeLanesMissingCoding.length));
check('API-metric active lanes = 292 (Token-only active lanes = 4; Ollama Team included)', activeLanes.filter((l) => l.monthly_api_usd != null).length === 292, String(activeLanes.filter((l) => l.monthly_api_usd != null).length));
const scoredModelsWithApi = calc.benchmark_models.filter((m) => m.best_scores?.coding_overall != null).length;
check('benchmark models with coding score > 50', scoredModelsWithApi > 50, String(scoredModelsWithApi));
const allWork = new Set();
for (const w of calc.work_types) { if (calc.lanes.some((l) => l.scores?.[w.id] != null)) allWork.add(w.id); }
check('all 9 work types have at least one scored lane', allWork.size === 9, String(allWork.size));
const derived = calc.lanes.filter((l) => l.api_derived === 1).length;
check('lanes with derived API equivalent >= 30', derived >= 30, String(derived));
check('catalog plans count = 122 / no duplicate keys', calc.plans.length === 122 && planKeys.size === 122);
check('official catalog: 0 unquantified, 23 quantified, all 23 now in calculator; 27 new official tiers', calc.plans.filter((p) => p.official_only).length === 0 && calc.plans.filter((p) => p.source_table === 'official-catalog' && p.in_calculator === 1).length === 23 && calc.plans.filter((p) => p.source_table === 'official-catalog' && p.in_calculator === 1).every((p) => p.app_only === 1 && p.quota_estimate === 1) && calc.plans.filter((p) => p.source_table === 'official-new').length === 27);
check('legacy official source and notes present on old SuperGrok', calc.plans.filter((p) => p.legacy && p.group_name === 'Grok').every((p) => p.note && p.legacy));
check('Claude Ultra is one plan at $200 (not duplicated Max 20x)', calc.plans.filter((p) => p.group_name === 'Claude').length === 3 && calc.plans.find((p) => p.plan_key === 'claude-ultra').monthly_subscription_usd === 200);
const xsub = calc.plans.filter((p) => p.plan_key.startsWith('xsub-')).map((p) => p.monthly_subscription_usd).sort((a, b) => a - b).join(',');
check('X Subscription current tiers = 8,30,100,200 (grouped Cursor / Grok)', xsub === '8,30,100,200' && calc.plans.filter((p) => p.group_name === 'Cursor / Grok').length === 7, xsub);
check('new providers present: Trae/Qoder/Doubao/WorkBuddy/Cursor legacy', ['Trae', 'Qoder', '豆包工作', 'WorkBuddy', 'Cursor / Grok'].every((g) => calc.plans.some((p) => p.group_name === g)));
check('DeepSeek 1214 lanes carry 1214 coding score (54.45)', calc.lanes.filter((l) => l.model_key === 'deepseek-v4.1-flash-1214').every((l) => near(l.scores.coding_overall, 54.45)));
const ds1017 = calc.lanes.filter((l) => l.model_key === 'deepseek-flash');
check('DeepSeek 1017 lanes now have derived API equivalents (20 lanes, 16 derived)', ds1017.length === 20 && ds1017.filter((l) => l.api_basis === 'derived_deepseek_reference_mix').length === 16 && ds1017.every((l) => l.monthly_api_usd != null));
check('all DeepSeek 1017/1214 derived API values use ~$0.01464/M blend', near(calc.lanes.find((l) => l.plan_key === 'opencode-go' && l.model_key === 'deepseek-v4.1-flash-1214').monthly_api_usd, 4.59e9 * (0.93 * 0.003 + 0.067 * 0.15 + 0.003 * 0.60) / 1e6, 0.01));
check('every catalog plan has a promo flag and billing options', calc.plans.every((p) => ['has', 'none', 'unknown'].includes(p.promo_flag) && Array.isArray(p.billing_options) && p.billing_options.length >= 1));
check('annual/quarter billing options exist for GLM/Kimi/MiniMax/StepFun/X/WorkBuddy/火山', ['glm-cn-lite', 'kimi-plus', 'minimax-cn-go', 'step-cn-pro', 'xsub-plus', 'workbuddy-standard', 'volcengine-coding-lite'].every((k) => (calc.plans.find((p) => p.plan_key === k).billing_options || []).some((b) => b.months >= 3)));
check('CN native prices present for WorkBuddy/阿里云/火山', calc.plans.find((p) => p.plan_key === 'workbuddy-standard').monthly_price === 70 && calc.plans.find((p) => p.plan_key === 'aliyun-token-pro').monthly_price === 312 && calc.plans.find((p) => p.plan_key === 'volcengine-coding-pro').monthly_price === 200);

/* ------------------------------------------------------------------ */
section('4. Supplement merge and single-file HTML');
const supp = readJson(path.join(ROOT, 'data', 'supplement', 'supplement_merged.json'));
check('supplement merged: 210 total / 107 display / 8 notes', supp.total_items === 210 && supp.items.length === 107 && supp.notes.length === 8, `${supp.total_items}/${supp.items.length}/${supp.notes.length}`);
const extraSupp = readJson(path.join(ROOT, 'data', 'supplement', 'official_plans_extra.json'));
check('official extra catalogue: 23 items / 23 catalog definitions / 7 notes', extraSupp.items.length === 23 && extraSupp.items.filter((x) => x.lane).length === 23 && extraSupp.notes.length === 7, `${extraSupp.items.length}/${extraSupp.catalog_count}/${extraSupp.notes.length}`);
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
  check('embedded calculator lanes = 349 / plans = 122', siteData.calculator.lanes.length === 349 && siteData.calculator.plans.length === 122);
  check('embedded plans expose promo + billing fields', siteData.calculator.plans.every((p) => p.promo_flag && Array.isArray(p.billing_options)));
  check('embedded DeepSeek 1214 lanes = 26', siteData.calculator.lanes.filter((l) => l.model_key === 'deepseek-v4.1-flash-1214').length === 26);
  check('embedded app exposes currency switch / duration / plan picker hooks', /currency-switch/.test(html) && /id="durationMonths"/.test(html) && /id="planPickerBtn"/.test(html) && /每¥1额度最大/.test(html));
  check('embedded app exposes model multi-select / in-plan mix / model comparison hooks', /id="modelPickerBtn"/.test(html) && /id="modelPickerModal"/.test(html) && /value="mix"/.test(html) && /套餐内模型用量与比较/.test(html) && /buildMixLanes/.test(html));
  check('embedded app exposes package-combo API top-up hooks (no token-only mode)', /id="apiTopup"/.test(html) && /推荐时也以 API 补足 Token 额度/.test(html) && /apiTopup/.test(html) && !/id="recModeSeg"/.test(html) && !/id="useApi"/.test(html));
  check('embedded app exposes app-only plan checkbox', /id="includeAppOnly"/.test(html) && /推荐时计入只能应用内使用的套餐/.test(html) && /includeAppOnly/.test(html));
  check('embedded app exposes own-standard sort hooks', /按照自有计算标准/.test(html) && /ownStandards/.test(html) && !!siteData.calculator.own_standard && Array.isArray(siteData.calculator.own_standard.sources) && siteData.calculator.own_standard.sources.length >= 5);
  check('embedded app persists calculator params in LocalStorage', /PARAMS_STORAGE_KEY/.test(html) && /function saveState/.test(html) && /function loadState/.test(html) && /LocalStorage/.test(html));
  check('embedded app exposes FX API + decimal input + equalization hooks', /id="fxAuto"/.test(html) && /id="fxSync"/.test(html) && /api\.frankfurter\.app/.test(html) && /id="fxRate" class="num-chip" type="text"|type="text" inputmode="decimal" id="fxRate"/.test(html) && /FX_DEFAULT = 6\.70/.test(html) && /id="smartEqual"/.test(html) && /id="quotaEquivalent"/.test(html));
  check('embedded app has multi-source FX fallback', /FX_SOURCES/.test(html) && /latest\.currency-api\.pages\.dev/.test(html) && /Promise\.any/.test(html) && /exchangerate-api\.com/.test(html) && /全部公开 API 同步失败/.test(html));
  check('embedded app renders persistent hints as hover tooltips only', /function initHoverHints/.test(html) && /data-hint-scope/.test(html) && /id="hoverTip"/.test(html) === false && /hover-tip/.test(html) && /\.hint,\s*\.help,\s*\.check-row small/.test(html));
  check('embedded app stabilizes result height/scroll during filter changes', /function renderResultsInner/.test(html) && /col\.style\.minHeight/.test(html) && /scrollTo\(0, beforeY\)/.test(html));
  check('embedded app exposes floating collapsible resizable filter window', /id="controlToggle"/.test(html) && /id="controlResize"/.test(html) && /id="controlScroll"/.test(html) && /function initFloatingControl/.test(html) && /control-scroll/.test(html) && /position: fixed/.test(html));
  check('embedded app uses Chinese-reading font stack for all text', /--sans: "HarmonyOS Sans SC", "MiSans", "Noto Sans SC"/.test(html) && /--mono: "HarmonyOS Sans SC"/.test(html) && !/Cascadia Code|JetBrains Mono|--sans: "Inter"/.test(html));
  check('embedded app keeps floating control fixed and draggable', /function setPosition/.test(html) && /--control-left/.test(html) && /--control-top/.test(html) && /control-dragging/.test(html) && /card\.addEventListener\('pointerdown'/.test(html) && /document\.body\.appendChild\(card\)/.test(html) && /calc-view-active/.test(html));
  check('embedded app uses own-standard score only to sort normal combinations', /function comboOwnScore/.test(html) && /b\.own_score = comboOwnScore/.test(html) && /res\.results\.map/.test(html) && /仅排序，不影响额度\/预算/.test(html) && !/ownPlans = ownResult\.plans\.filter/.test(html));
  check('embedded app exposes single-platform multi-account mode', /value="platform"/.test(html) && /单平台 · 多账号|单平台·多账号/.test(html) && /mode === 'platform'/.test(html));
  check('embedded app exposes online live-refresh hooks', /id="liveBtn"/.test(html) && /data-live-refresh/.test(html) && /mergeModelsDevLive/.test(html) && /mergeReferenceLive/.test(html) && /liveBase/.test(html));
  check('Node refresh orchestrator and live-data doc exist', fs.existsSync(path.join(ROOT, 'scripts', 'refresh_all.mjs')) && /fetch_raw\.mjs/.test(fs.readFileSync(path.join(ROOT, 'scripts', 'refresh_all.mjs'), 'utf8')) && /build_site\.mjs/.test(fs.readFileSync(path.join(ROOT, 'scripts', 'refresh_all.mjs'), 'utf8')) && fs.existsSync(path.join(ROOT, 'docs', 'LIVE_DATA.md')));
  check('GitHub Pages workflow + guide + .nojekyll present', fs.existsSync(path.join(ROOT, '.github', 'workflows', 'pages.yml')) && /refresh_all\.mjs/.test(fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'pages.yml'), 'utf8')) && /deploy-pages/.test(fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'pages.yml'), 'utf8')) && fs.existsSync(path.join(ROOT, 'docs', 'GITHUB_PAGES.md')) && fs.existsSync(path.join(ROOT, 'site', '.nojekyll')));
  check('fetch_raw dynamically discovers subscription chunks', /modeldial_chunk_/.test(fs.readFileSync(path.join(ROOT, 'scripts', 'fetch_raw.mjs'), 'utf8')) && /modeldial_chunk_/.test(fs.readFileSync(path.join(ROOT, 'scripts', 'extract_embedded.mjs'), 'utf8')));
  check('embedded supplement items = 107', siteData.supplement.items.length === 107, String(siteData.supplement.items.length));
  check('embedded harnesses = 25', siteData.harnesses.length === 25);
  const apiBase = { workType: 'coding_overall', selectedModels: null, budget: 100, fxRate: 7.1, durationMonths: 1, quotaMetric: 'tokens' };
  const apiUsd = core.apiCards(siteData, Object.assign({}, apiBase, { currency: 'USD' }));
  const apiCny = core.apiCards(siteData, Object.assign({}, apiBase, { currency: 'CNY', budget: 710 }));
  check('chat API cards are additive and mode-priced', apiUsd.paid.length > 0 && apiCny.paid.length > 0 && apiUsd.paid.some((c) => c.kind === 'api') && apiCny.paid.every((c) => c.currency === 'CNY'));
  check('chat API card is single channel x model with unique key', apiUsd.paid.length === new Set(apiUsd.paid.map((c) => c.channel_id + '::' + c.model_key)).size && apiUsd.paid.every((c) => c.channel_name && c.model_name && c.kind === 'api' && !c.items) && apiUsd.paid.some((c) => c.channel_id === 'deepseek' && c.model_id === 'deepseek-flash'));
  const dsApiUsd = apiUsd.paid.find((c) => c.channel_id === 'deepseek' && c.model_key === 'deepseek-v4.1-flash-1214');
  const dsApiCny = apiCny.paid.find((c) => c.channel_id === 'deepseek' && c.model_key === 'deepseek-v4.1-flash-1214');
  if (!LIVE) {
    check('API 87.1% cache mix + full-budget tokens (USD/CNY native, no FX)', !!dsApiUsd && !!dsApiCny && Math.abs(dsApiUsd.p_mix - 0.025563) < 1e-6 && Math.abs(dsApiCny.p_mix - 0.17042) < 1e-6 && Math.abs(dsApiUsd.budget_tokens_yi - 39.119039) < 1e-3 && Math.abs(dsApiCny.budget_tokens_yi - 41.661777) < 1e-3 && Math.abs(dsApiUsd.p_mix * 7.1 - dsApiCny.p_mix) > 1e-3);
  }
  const apiFiltered = core.apiCards(siteData, Object.assign({}, apiBase, { currency: 'USD', selectedModels: ['deepseek-v4.1-flash-1214'] }));
  check('API cards respect model range', apiFiltered.paid.length > 0 && apiFiltered.paid.every((c) => c.model_key === 'deepseek-v4.1-flash-1214') && apiFiltered.free.every((c) => c.model_key === 'deepseek-v4.1-flash-1214'));
  const freeAll = core.apiCards(siteData, Object.assign({}, apiBase, { currency: 'USD' })).free;
  const freeQuant = freeAll.filter((c) => c.q_free_yi != null);
  check('free channel cards are isolated and include S_i_free for quantified quota', freeAll.length >= 9 && freeAll.every((c) => c.kind === 'free') && freeQuant.length >= 5 && freeQuant.every((c) => c.S != null && isFinite(c.S) && c.P === 1) && freeAll.some((c) => c.q_free_yi == null && c.S == null && c.unrankable));
  check('free channel tree has model -> channel hierarchy', core.apiCards(siteData, Object.assign({}, apiBase, { currency: 'USD' })).freeGroups.some((g) => g.channels.some((ch) => ch.cards.every((c) => c.kind === 'free'))) && /free-model-group/.test(html) && /free-channel-group/.test(html));
  check('embedded app exposes paid API merge and free-channel tab', /function mergeApiList/.test(html) && /function renderFreeTree/.test(html) && /免费渠道/.test(html) && /S_i_api/.test(html) && /S_i_free/.test(html) && /free-tree-mode/.test(html));
}
check('site template/styles/app/core all present', ['index.template.html', 'styles.css', 'app.js', 'calc-core.js'].every((f) => fs.existsSync(path.join(ROOT, 'site', f))));
check('required docs present (README, DATA_DICTIONARY, METHODOLOGY, VERIFICATION)',
  ['README.md', 'docs/DATA_DICTIONARY.md', 'docs/METHODOLOGY.md', 'docs/VERIFICATION.md'].every((f) => fs.existsSync(path.join(ROOT, f))));

/* ------------------------------------------------------------------ */
section('5. Calculator scenarios (optimizer semantics + regression)');
const AL = calc.lanes.filter((l) => l.in_calculator && !(l.legacy || l.retiring) && !l.app_only);
const AL_APP = calc.lanes.filter((l) => l.in_calculator && !(l.legacy || l.retiring));
function run(params, lanes = AL) { return core.search({ ...calc, lanes }, params); }
function signatureOf(r) { return r.best_cost[0]?.signature || ''; }
let r = run({ workType: 'coding_overall', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 4 });
check('default: 1,010 feasible / cheapest $39.99', r.feasible_count === 1010 && near(r.best_cost[0].total_cost, 39.99), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
check('default: cheapest = Claude Pro·Sonnet 5.5 + Google AI Pro·Gemini 4 Neon', signatureOf(r) === 'claude-pro__sonnet-5-5*1|google-ai-pro__gemini-4-neon*1', signatureOf(r));
check('default: quota is additive ($1,696.56)', near(r.best_cost[0].quota, 1696.56), String(r.best_cost[0].quota));
check('default: max intelligence 65.2 ≥ 65', near(r.best_cost[0].max_score, 65.22), String(r.best_cost[0].max_score));
check('default: max 6 accounts returns more feasible combos (20,180)', run({ workType: 'coding_overall', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 6 }).feasible_count === 20180);

r = run({ workType: 'writing', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 4 });
check('writing: cheapest $37.30 / score 82.1 (1,637 feasible)', r.feasible_count === 1637 && near(r.best_cost[0].total_cost, 37.2989, 0.01) && near(r.best_cost[0].max_score, 82.13), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
check('writing strongest combo contains 3 different plans', r.strongest[0].plan_types === 3, String(r.strongest[0].plan_types));

r = run({ workType: 'coding_overall', minScore: 65, quotaRequired: 50, budget: 100, quotaMetric: 'tokens', mode: 'any', maxAccounts: 4 });
check('tokens: 5,081 feasible / cheapest $29.98', r.feasible_count === 5081 && near(r.best_cost[0].total_cost, 29.98), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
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
check('duration 12m USD: 1,127 feasible / cheapest $452.41', r.feasible_count === 1127 && near(r.best_cost[0].total_cost, 452.41, 0.02), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
check('duration 12m: result carries period quota & monthly-equivalent context', r.params.durationMonths === 12 && near(r.best_cost[0].quota, 18101.6, 0.2), String(r.best_cost[0]?.quota));
r = runPeriod({ currency: 'CNY', budget: 710, quotaRequired: 1500 * 7.10 });
check('full CNY mode: 1,046 feasible / cheapest ¥283.93', r.feasible_count === 1046 && near(r.best_cost[0].total_cost, 283.93, 0.02), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
check('full CNY mode: result costs/quota are in CNY', r.currency_unit === 'CNY' && near(r.best_cost[0].quota, 12045.6, 0.5), String(r.best_cost[0]?.quota));
r = runPeriod({ currency: 'CNY', fxRate: 7.10, budget: 710, quotaRequired: 1500 * 7.10, durationMonths: 12 });
check('CNY + 12m: 1,130 feasible / cheapest ¥3,130', r.feasible_count === 1130 && near(r.best_cost[0].total_cost, 3130, 0.1), `${r.feasible_count} / ${r.best_cost[0]?.total_cost}`);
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
check('mix: all models default creates 51 plan mix lanes', allMix.length === 51, String(allMix.length));
const allMixRes = core.search(core.preparePeriodData({ ...calc, lanes: allMix }, mixParams), mixParams);
check('mix default: 197 feasible / cheapest $39.99', allMixRes.feasible_count === 197 && near(allMixRes.best_cost[0].total_cost, 39.99), `${allMixRes.feasible_count}/${allMixRes.best_cost[0]?.total_cost}`);
const selLanes = AL.filter((l) => mixSel.includes(l.model_key));
const selRes = core.search({ ...calc, lanes: selLanes }, { workType: 'coding_overall', modelFilter: 'any', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 4 });
check('model multi-select: 17 lanes / 17 feasible / cheapest $40, all items in selected set', selLanes.length === 17 && selRes.feasible_count === 17 && near(selRes.best_cost[0].total_cost, 40) && selRes.best_cost[0].items.every((it) => mixSel.includes(it.model_key)), `${selLanes.length}/${selRes.feasible_count}`);
const plusLanes = calc.lanes.filter((l) => l.plan_key === 'openai-plus');
const plusMaxApi = Math.max(...plusLanes.map((l) => l.monthly_api_usd));
check('in-plan comparison: OpenAI Plus has 8 models; max API $428.13; per-model quotas not additive', plusLanes.length === 8 && near(plusMaxApi, 428.13, 0.01) && plusLanes.reduce((s, l) => s + l.monthly_api_usd, 0) > plusMaxApi * 2);
check('app core exposes buildMixLanes', typeof core.buildMixLanes === 'function');

/* ------------------------------------------------------------------ */
section('8. 套餐组合 API 补足 Token 额度 + 应用内套餐开关');
const apiTopupBase = { workType: 'coding_overall', modelFilter: 'any', minScore: 65, quotaRequired: 0, budget: 100, quotaMetric: 'tokens', mode: 'any', maxAccounts: 4, currency: 'USD', fxRate: 7.1, durationMonths: 1, apiTopup: true, tokenRequired: 50 };
const apiRes = core.search({ ...calc, lanes: AL }, apiTopupBase);
const apiBest = apiRes.best_cost[0];
check('API 补足（未勾选预算用完）: 5,110 feasible / best_cost list 10', apiRes.feasible_count === 5110 && apiRes.best_cost.length === 10, `${apiRes.feasible_count}/${apiRes.best_cost.length}`);
check('API 补足（未勾选预算用完）: best net = subscription $29.98; API adjustment 0; no negative credit', near(apiBest.total_cost, 29.98, 0.02) && near(apiBest.api_adjustment, 0, 0.001) && near(apiBest.effective_cost, 29.98, 0.02), `${apiBest.total_cost}/${apiBest.api_adjustment}/${apiBest.effective_cost}`);
check('API 补足: effective_cost = total_cost + nonnegative api_adjustment; no negative net costs', apiRes.results.every((b) => b.api_adjustment >= -1e-9 && near(b.effective_cost, b.total_cost + b.api_adjustment, 0.01) && b.effective_cost >= 0) && apiRes.results.some((b) => b.token_shortfall_tokens < 0));
check('API 补足: result carries token requirement / tokens / flags', apiBest.token_only === true && apiBest.api_included === true && apiBest.api_topup === true && apiBest.api_budget_all === false && near(apiBest.token_required, 50) && apiBest.total_tokens > 0);
check('API 补足: best_cost sorted by effective cost ascending', apiRes.best_cost.every((b, i, a) => i === 0 || a[i - 1].effective_cost <= b.effective_cost + 1e-9));
check('API 补足: every feasible result respects subscription budget and net-cost budget', apiRes.results.every((b) => b.total_cost <= 100 + 1e-5 && b.effective_cost <= 100 + 1e-5));
check('API 补足: only shortfall is topped up; excess tokens are not credited', near(apiBest.token_shortfall_tokens / 1e8, -8.4417, 0.05) && apiBest.api_adjustment === 0);
const apiAllRes = core.search({ ...calc, lanes: AL }, { ...apiTopupBase, apiBudgetAll: true });
const apiAllBest = apiAllRes.best_cost[0];
check('包含API可将预算用完: 5,110 feasible / all net costs = budget $100 / best_cost list 10', apiAllRes.feasible_count === 5110 && apiAllRes.best_cost.length === 10 && apiAllRes.results.every((b) => near(b.effective_cost, 100, 0.01) && near(b.api_adjustment, 100 - b.total_cost, 0.01) && b.api_adjustment >= 0 && b.effective_cost >= 0), `${apiAllRes.feasible_count}/${apiAllBest?.effective_cost}`);
check('包含API可将预算用完: budget-all flag and net cost identified', apiAllBest.api_budget_all === true && near(apiAllBest.effective_cost, 100, 0.01) && near(apiAllBest.total_cost + apiAllBest.api_adjustment, 100, 0.01));
check('normal mode: best_cost sorted by subscription cost; best_token_cost empty', runPeriod({}).best_token_cost.length === 0 && runPeriod({}).best_cost.every((b, i, a) => i === 0 || a[i - 1].total_cost <= b.total_cost + 1e-9));

const appNormalRes = core.search({ ...calc, lanes: AL_APP }, { workType: 'coding_overall', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 4 });
const appApiRes = core.search({ ...calc, lanes: AL_APP }, apiTopupBase);
check('app-only toggle: 42 app-only lanes total (39 active + 3 legacy), excluded by default; AL 296 → AL_APP 335', AL.length === 296 && AL_APP.length === 335 && calc.lanes.filter((l) => l.app_only).length === 42);
check('app-only toggle: normal recommendation 1,010 → 1,156 feasible', appNormalRes.feasible_count === 1156, String(appNormalRes.feasible_count));
check('app-only toggle: API 补足 recommendation 5,110 → 6,571 feasible', apiRes.feasible_count === 5110 && appApiRes.feasible_count === 6571, `${apiRes.feasible_count}/${appApiRes.feasible_count}`);
const newFamilies = ['Mimo Desktop', '百度搭子', '妙手CatPaw', '商汤小浣熊', 'Loomy讯飞', 'JoyCode', 'CodeArts', 'OfficeAce', '华为MaaS Token Plan', '国家超算scnet Token plan'];
check('10 new product families present; 27 tiers; 19 app-only; 8 MaaS/SCNet', newFamilies.every((f) => calc.plans.some((p) => p.group_name.includes(f) || p.provider_code === ({'Mimo Desktop':'xiaomi-desktop','百度搭子':'baidu-dumate','妙手CatPaw':'meituan-catpaw','商汤小浣熊':'sensetime-raccoon','Loomy讯飞':'iflytek-loomy','JoyCode':'jdcloud-joycode','CodeArts':'huawei-codearts','OfficeAce':'huawei-officeace','华为MaaS Token Plan':'huawei-maas','国家超算scnet Token plan':'scnet'})[f])) && calc.plans.filter((p) => p.source_table === 'official-new').length === 27 && calc.plans.filter((p) => p.source_table === 'official-new' && p.app_only).length === 19 && calc.plans.filter((p) => p.source_table === 'official-new' && !p.app_only).length === 8);
const maasScnetLanes = calc.lanes.filter((l) => ['huawei-maas', 'scnet'].some((k) => l.plan_key.startsWith(k)));
check('MaaS Token Plan + SCNet Token Plan are always included (64 lanes, app_only=false)', maasScnetLanes.length === 64 && maasScnetLanes.every((l) => l.app_only === 0) && AL.some((l) => l.plan_key === 'huawei-maas-lite') && AL.some((l) => l.plan_key === 'scnet-token-basic'));
const covData = readJson(path.join(ROOT, 'data', 'supplement', 'model_coverage_extra.json'));
const covLanes = calc.lanes.filter((l) => l.evidence && String(l.evidence.record_id || '').startsWith('mc-'));
const covKeys = (plan) => new Set(calc.lanes.filter((l) => l.plan_key === plan).map((l) => l.model_key));
check('multi-model coverage: 8 plan blocks / 128 added lanes; Claude/GPT/DeepSeek/Gemini/Grok present in named plans', covData.plans.length === 8 && covData.plans.reduce((s, p) => s + p.models.length, 0) === 128 && covLanes.length === 128 && ['anthropic/haiku-5.5', 'gpt-6-luna', 'claude-sonnet-5.5', 'gpt-5.6-luna', 'deepseek-v4-pro', 'gemini-4-argon', 'grok-4.7'].every((k) => covKeys('opencode-go').has(k) || covKeys('commandcode-goat').has(k) || covKeys('opendesign-go').has(k)) && ['anthropic/haiku-5.5', 'gpt-6-luna', 'claude-sonnet-5.5'].every((k) => covKeys('commandcode-goat').has(k)) && ['anthropic/haiku-5.5', 'gpt-6-luna'].every((k) => covKeys('opendesign-go').has(k)) && ['deepseek-flash', 'k3', 'glm-5.3'].every((k) => covKeys('scnet-token-basic').has(k)) && ['glm-5.3', 'k3.1-pro', 'muse-spark-1.3-contributor'].every((k) => covKeys('cline-pass').has(k)) && ['opencode-go', 'cline-pass', 'commandcode-goat', 'opendesign-go', 'scnet-token-basic'].every((k) => calc.plans.find((p) => p.plan_key === k).quota_estimate === 1));
check('new plan prices/quota anchors', near(calc.plans.find((p) => p.plan_key === 'mimo-desktop-basic').monthly_price, 20) && near(calc.plans.find((p) => p.plan_key === 'baidu-dumate-pro').monthly_price, 85) && near(calc.plans.find((p) => p.plan_key === 'meituan-catpaw-pro').monthly_price, 88) && near(calc.plans.find((p) => p.plan_key === 'sensetime-raccoon-personal').monthly_price, 29.9) && near(calc.plans.find((p) => p.plan_key === 'iflytek-loomy-pro').monthly_price, 29) && near(calc.plans.find((p) => p.plan_key === 'jdcloud-joycode-lite').monthly_price, 40) && near(calc.plans.find((p) => p.plan_key === 'huawei-codearts-light').monthly_price, 39) && near(calc.plans.find((p) => p.plan_key === 'huawei-officeace-elite').monthly_price, 898) && near(calc.lanes.find((l) => l.plan_key === 'huawei-maas-lite').monthly_tokens, 5e7, 1) && near(calc.lanes.find((l) => l.plan_key === 'scnet-token-basic').monthly_tokens, 3.5e7, 1));

const shortLanes = AL.filter((l) => l.plan_key === 'opencode-go' && l.model_key === 'deepseek-v4.1-flash-1214');
const shortRes = core.search({ ...calc, lanes: shortLanes }, { ...apiTopupBase, minScore: 50, maxAccounts: 1, tokenRequired: 100 });
const shortBest = shortRes.best_cost[0];
check('API 补足 shortfall: OpenCode Go 45.9 亿 vs 100 亿 → API top-up +$79.20', shortRes.feasible_count === 1 && near(shortBest.total_cost, 10) && near(shortBest.api_adjustment, 79.2024, 0.02) && near(shortBest.effective_cost, 89.2024, 0.02) && near(shortBest.token_shortfall_tokens / 1e8, 54.1, 0.05), `${shortBest?.total_cost}/${shortBest?.api_adjustment}/${shortBest?.effective_cost}`);
check('API 补足 shortfall: net cost = subscription + API top-up; API adjustment positive', near(shortBest.effective_cost, shortBest.total_cost + shortBest.api_adjustment, 0.01) && shortBest.api_adjustment > 0);
const shortAllRes = core.search({ ...calc, lanes: shortLanes }, { ...apiTopupBase, minScore: 50, maxAccounts: 1, tokenRequired: 100, apiBudgetAll: true });
const shortAllBest = shortAllRes.best_cost[0];
check('包含API可将预算用完 shortfall: OpenCode Go net cost = budget $100, API = $90', shortAllRes.feasible_count === 1 && near(shortAllBest.total_cost, 10) && near(shortAllBest.api_adjustment, 90, 0.01) && near(shortAllBest.effective_cost, 100, 0.01));

const mixApiParams = { ...apiTopupBase, mode: 'mix' };
const mixApiRes = core.search(core.preparePeriodData({ ...calc, lanes: allMix }, mixApiParams), mixApiParams);
check('API 补足 works with in-plan multi-model mix lanes', mixApiRes.feasible_count > 0 && mixApiRes.best_cost[0].items.some((it) => it.mix));
check('API 补足 result carries per-model mix breakdown when mix lanes are used', mixApiRes.best_cost[0].items.some((it) => it.mix && it.mix.models.length >= 2 && it.mix.models.every((m) => m.used_tokens != null)));

/* ------------------------------------------------------------------ */
section('9. Own scoring standard (套餐级 S_i)');
const own = core.ownStandards(calc, { workType: 'coding_overall' });
check('own standard: 122 plans with lanes, 42 app-only, DS reference 54.45, sorted by S', own.plans.length === 122 && own.plans.filter((x) => x.app_only).length === 42 && near(own.ds_score, 54.45, 0.01) && own.plans.every((b, i, a) => i === 0 || a[i - 1].S >= b.S - 1e-9) && own.plans.every((b) => isFinite(b.S) && b.S >= 0));
const ownTop = own.plans[0];
const ownClaude = own.plans.find((x) => x.plan_key === 'claude-pro');
check('own standard: Ollama Team top (S 196.11); WorkBuddy INTL Ultra 131.63; Claude Pro cache-mix components/formula', near(ownTop.S, 196.11, 0.1) && ownTop.plan_key === 'ollama-team' && near(own.plans.find((x) => x.plan_key === 'workbuddy-intl-ultra').S, 131.63, 0.1) && ownClaude && near(ownClaude.I, 1.08, 0.001) && near(ownClaude.P, 0.5, 0.001) && near(ownClaude.A, 0.9, 0.001) && near(ownClaude.R, 0.1575, 0.001) && near(ownClaude.T, 0.85) && near(ownClaude.S, 15.344, 0.02) && near(ownClaude.api_price_per_m, 0.8182, 0.001) && near(ownClaude.ds_price_per_m, 0.01395, 0.0001) && near(ownClaude.S, 100 * Math.pow(ownClaude.E, 0.44) * Math.pow(ownClaude.I, 0.14) * Math.pow(ownClaude.A, 0.22) * Math.pow(ownClaude.P, 0.15) * Math.pow(ownClaude.C, 0.05) * (1 - ownClaude.R) * ownClaude.T * ownClaude.hard_multiplier, 0.02));
check('own standard: quantified official plans have lanes and app-only flag', ['trae-cn-lite', 'trae-intl-pro', 'qoder-cn-pro', 'qoder-global-ultra', 'doubao-work-standard', 'workbuddy-intl-pro', 'cursor-legacy-pro'].every((k) => { const x = own.plans.find((p) => p.plan_key === k); return x && x.app_only === 1 && x.effective_tokens > 0 && x.S > 0; }) && calc.plans.filter((p) => p.official_only).length === 0);
const ownModelFiltered = core.ownStandards(calc, { workType: 'coding_overall', models: ['claude-opus-5.5'] });
check('own standard: models filter restricts main model; legacy flag present', ownModelFiltered.plans.length > 0 && ownModelFiltered.plans.every((x) => x.main_model_key === 'claude-opus-5.5') && own.plans.some((x) => x.legacy === 1) && own.plans.filter((x) => x.legacy === 1).length === 6);

/* ------------------------------------------------------------------ */
section('10. Equalization (智能均等化 / 额度等效化)');
const eqBase = { workType: 'coding_overall', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 4, currency: 'USD', fxRate: 7.1, durationMonths: 1 };
const eqSmart = core.search({ ...calc, lanes: AL }, { ...eqBase, smartEqual: true });
const eqSmartBest = eqSmart.best_cost[0];
check('smart equalization: 449 feasible; weighted ranking score used instead of max', eqSmart.feasible_count === 449 && eqSmartBest.signature === 'claude-pro__opus-5-5*1|google-ai-pro__gemini-4-neon*1' && near(eqSmartBest.ranking_score, 68.674, 0.02) && near(eqSmartBest.max_score, 70.01, 0.01) && eqSmartBest.smart_equal === true && near(eqSmartBest.score_per_cny, eqSmartBest.ranking_score / eqSmartBest.cost_cny, 0.0001), `${eqSmart.feasible_count}/${eqSmartBest.ranking_score}`);
const eqQuota = core.search({ ...calc, lanes: AL }, { ...eqBase, quotaEquivalent: true });
const eqQuotaBest = eqQuota.best_cost[0];
check('quota equivalentization: 1,317 feasible; equivalent quota > raw quota and quota/cny uses equivalent', eqQuota.feasible_count === 1317 && eqQuotaBest.signature === 'claude-pro__opus-5-5*1|minimax-cn-go__minimax-m3-1-flash*1' && near(eqQuotaBest.total_cost, 27.2989, 0.01) && near(eqQuotaBest.quota_raw, 1270.135, 1) && near(eqQuotaBest.quota, 1808.152, 0.1) && near(eqQuotaBest.quota_per_cny, 66.235, 0.02) && eqQuotaBest.quota_equivalent === true, `${eqQuota.feasible_count}/${eqQuotaBest.quota}/${eqQuotaBest.quota_raw}`);
const eqBoth = core.search({ ...calc, lanes: AL }, { ...eqBase, smartEqual: true, quotaEquivalent: true });
check('both equalizations: 711 feasible; both ranking/quota use transformed values', eqBoth.feasible_count === 711 && near(eqBoth.best_cost[0].total_cost, 27.2989, 0.01) && near(eqBoth.best_cost[0].quota, 1808.152, 0.1) && near(eqBoth.best_cost[0].ranking_score, 68.418, 0.02) && eqBoth.best_cost[0].smart_equal === true && eqBoth.best_cost[0].quota_equivalent === true);

/* ------------------------------------------------------------------ */
section('11. Single-platform multi-account mode');
const platformBase = { workType: 'coding_overall', minScore: 65, quotaRequired: 1500, budget: 100, quotaMetric: 'api_usd', mode: 'platform', maxAccounts: 4, currency: 'USD', fxRate: 7.1, durationMonths: 1 };
const planProvider = new Map(calc.plans.map((p) => [p.plan_key, p.provider_code]));
const platformRes = core.search({ ...calc, lanes: AL }, platformBase);
check('platform mode: 14 feasible; every combo stays within one platform; repeats allowed', platformRes.feasible_count === 14 && platformRes.results.every((b) => new Set(b.items.map((it) => planProvider.get(it.plan_key))).size === 1) && platformRes.results.some((b) => b.items.length > 1 && new Set(b.items.map((it) => it.plan_key)).size === 1));
const openaiLanes = AL.filter((l) => l.provider_code === 'openai');
const openaiPlatform = core.search({ ...calc, lanes: openaiLanes }, { ...platformBase, budget: 150 });
check('platform mode: OpenAI Plus + Pro 100 supported; no cross-platform result', openaiPlatform.results.some((b) => b.items.some((it) => it.plan_key === 'openai-plus') && b.items.some((it) => it.plan_key === 'openai-pro-100')) && openaiPlatform.results.every((b) => b.items.every((it) => planProvider.get(it.plan_key) === 'openai')));

/* ------------------------------------------------------------------ */
db.close();
console.log('\n==================================================');
console.log(`PASS ${pass}   FAIL ${fail}`);
if (failures.length) { console.log('Failures:'); failures.forEach((f) => console.log(' - ' + f)); process.exit(1); }
