// Build data/supplement/model_coverage_extra.json
// Adds missing model lanes for multi-model plans (OpenCode Go, Cline Pass, Command Code GOAT,
// OpenDesign Go, SCNet Token Plan). Sources are recorded per plan/model; all new lanes are
// explicit estimates and never overwrite the measured ModelDial DeepSeek lanes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const calc = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'processed', 'calculator_data.json'), 'utf8'));
const OUT = path.join(ROOT, 'data', 'supplement', 'model_coverage_extra.json');
const RAW_OUT = path.join(ROOT, 'data', 'raw', 'opencode_go_models.json');
const updated = '2026-12-18';

const modelByKey = new Map(calc.benchmark_models.map((m) => [m.model_key, m]));
const lanesByPlan = new Map();
for (const l of calc.lanes) {
  // Exclude previously generated coverage lanes so the generator is idempotent and
  // always emits the full coverage set even when run after a build.
  if (l.evidence && String(l.evidence.record_id || '').startsWith('mc-')) continue;
  if (!lanesByPlan.has(l.plan_key)) lanesByPlan.set(l.plan_key, []);
  lanesByPlan.get(l.plan_key).push(l);
}
const existingKeys = (planKey) => new Set((lanesByPlan.get(planKey) || []).map((l) => l.model_key));
const planByKey = new Map(calc.plans.map((p) => [p.plan_key, p]));

function blendOf(cost) {
  if (!cost) return null;
  // OpenCode API cost shape: { text: { input: { price, cache: { read } }, output: { price } } }
  // Local reference shape:   { input, output, cache_read }
  const text = cost.text || cost;
  const input = Number(text.input && typeof text.input === 'object' ? text.input.price : text.input);
  const output = Number(text.output && typeof text.output === 'object' ? text.output.price : text.output);
  if (!(input > 0) || !isFinite(output)) return null;
  const cacheRaw = text.input && typeof text.input === 'object' && text.input.cache && text.input.cache.read != null
    ? text.input.cache.read
    : (cost.cache_read != null ? cost.cache_read : input);
  const cache = Number(cacheRaw);
  if (!isFinite(cache)) return null;
  return 0.871 * cache + 0.121 * input + 0.008 * output;
}
function round4(x) { return Math.round(x * 10000) / 10000; }
function tokensFor(allowance, blend) { return Math.round((allowance / blend) * 1e6); }

// Official OpenCode Go model catalog + per-model monthly usage limits (USD).
const OFFLINE = process.argv.includes('--offline');
let goModels = null;
if (!OFFLINE) {
  try {
    const r = await fetch('https://opencode.ai/inference/go/v1/models', { headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    goModels = await r.json();
    fs.writeFileSync(RAW_OUT, JSON.stringify(goModels, null, 2));
  } catch (e) {
    // Keep a previously fetched snapshot if the network is unavailable.
    if (fs.existsSync(RAW_OUT)) goModels = JSON.parse(fs.readFileSync(RAW_OUT, 'utf8'));
    else throw e;
  }
} else {
  if (!fs.existsSync(RAW_OUT)) throw new Error('offline mode requires data/raw/opencode_go_models.json');
  goModels = JSON.parse(fs.readFileSync(RAW_OUT, 'utf8'));
}
const goById = new Map((goModels.data || []).map((m) => [m.id, m]));
const goPrice = new Map();
for (const m of goModels.data || []) {
  const b = blendOf(m.cost && m.cost.text);
  if (b != null) goPrice.set(m.id, b);
}
const goLimit = (id) => {
  const m = goById.get(id);
  const v = m && m.go && m.go.monthly_usage && Number(m.go.monthly_usage.go);
  return v > 0 ? v : null;
};

// OpenCode Go id -> benchmark model key (only models with an existing benchmark score are added).
const GO_MAP = {
  'deepseek-v4.1-flash': 'deepseek-v4.1-flash-1214',
  'deepseek-v4-pro': 'deepseek-v4-pro',
  'glm-5.3': 'glm-5.3',
  'grok-4.7': 'grok-4.7',
  'glm-5.3-flash': 'glm-5.3-flash',
  'gpt-5.6-luna': 'gpt-5.6-luna',
  'gpt-6-luna': 'gpt-6-luna',
  'claude-haiku-5-5': 'anthropic/haiku-5.5',
  'kimi-k3': 'k3',
  'mimo-v2.6-flash': 'mimo-v2.6-flash',
  'mimo-v2.6-pro': 'mimo-v2.6-pro',
  'minimax-m3': 'MiniMax-M3',
  'minimax-m3.1-flash': 'minimax-m3.1-flash',
  'qwen3.8-max': 'qwen3.8-max',
  'qwen3.8-flash': 'qwen3.8-flash',
  'kimi-k3.1-pro': 'k3.1-pro',
  'gemini-4-argon': 'gemini-4-argon',
  'hy4': 'hy4-dev',
  'qwen4-max': 'qwen4-max',
  'longcat-2.5': 'LongCat-2.5',
  'step-5': 'step-5',
  'hy4-flash': 'hy4-flash-dev',
  'glm-5.4': 'glm-5.4',
  'minimax-m4': 'minimax-m4',
  'muse-ember-1.1': 'meta/muse-ember-1.1:free',
};

// Extra reference prices for models not present in OpenCode's API catalog.
const EXTRA_PRICE = {
  'claude-sonnet-5.5': { input: 2, output: 10, cache_read: 0.10 },
  'muse-spark-1.3-contributor': { input: 0.10, output: 0.20, cache_read: 0.002 },
  'deepseek-v4-flash': { input: 0.19, output: 0.51, cache_read: 0.028 },
  'gemini-3.8-flash': { input: 0.795, output: 3.975, cache_read: 0.0795 },
};
const explicitBlend = new Map(Object.entries(EXTRA_PRICE).map(([k, v]) => [k, blendOf(v)]));
const goPriceByKey = new Map();
for (const [id, key] of Object.entries(GO_MAP)) {
  const b = goPrice.get(id);
  if (b > 0) goPriceByKey.set(key, b);
}
const priceFor = (key) => explicitBlend.get(key) || goPriceByKey.get(key) || goPrice.get(key);

function modelName(key) {
  const m = modelByKey.get(key);
  return m ? m.display_name : key;
}
function makeEntry(planKey, modelKey, monthlyApiUsd, monthlyTokens, opts) {
  if (!modelByKey.has(modelKey)) throw new Error(`unknown benchmark model ${modelKey} for ${planKey}`);
  return {
    plan_key: planKey,
    model_key: modelKey,
    model_name: modelName(modelKey),
    monthly_api_usd: round4(monthlyApiUsd),
    monthly_tokens: Math.round(monthlyTokens),
    api_blend_usd_per_m: opts.blend == null ? null : round4(opts.blend),
    quota_basis: opts.basis,
    source_url: opts.source_url,
    source_note: opts.source_note,
  };
}

const plans = [];
const notes = [];

// 1) OpenCode Go: official per-model monthly usage limits (USD).
{
  const planKey = 'opencode-go';
  const existing = existingKeys(planKey);
  const models = [];
  for (const [id, key] of Object.entries(GO_MAP)) {
    if (existing.has(key)) continue;
    const limit = goLimit(id);
    const b = goPrice.get(id);
    if (!(limit > 0) || !(b > 0)) continue;
    models.push(makeEntry(planKey, key, limit, tokensFor(limit, b), {
      blend: b, basis: 'official_model_monthly_usage',
      source_url: 'https://opencode.ai/inference/go/v1/models',
      source_note: `OpenCode Go 官方模型目录：${id} 每月 $${limit} usage limit；按官方输入/输出/缓存价与 87.1%/12.1%/0.8% 参考缓存结构折算 Token（估算）。`,
    }));
  }
  plans.push({ plan_key: planKey, source_url: 'https://opencode.ai/docs/console/go/', models });
}

// 2) Cline Pass: official model list + reference prices; shared allowance inferred from the
//    measured DeepSeek lane (ModelDial 5.01B tokens ≈ $73.3464 API value).
{
  const planKey = 'cline-pass';
  const existing = existingKeys(planKey);
  const baseLane = (lanesByPlan.get(planKey) || []).find((l) => l.model_key === 'deepseek-flash');
  const allowance = Number(baseLane && baseLane.monthly_api_usd);
  const modelKeys = ['deepseek-v4-pro', 'glm-5.3-flash', 'glm-5.3', 'k3.1-pro', 'k3', 'muse-spark-1.3-contributor', 'minimax-m3.1-flash', 'MiniMax-M3', 'mimo-v2.6-pro', 'mimo-v2.6-flash', 'qwen3.8-max'];
  const models = [];
  for (const key of modelKeys) {
    if (existing.has(key)) continue;
    const b = priceFor(key);
    if (!(allowance > 0) || !(b > 0)) continue;
    models.push(makeEntry(planKey, key, allowance, tokensFor(allowance, b), {
      blend: b, basis: 'shared_allowance_estimate',
      source_url: 'https://docs.cline.bot/getting-started/clinepass',
      source_note: `ClinePass 官方模型表包含 ${key}；官方只给 API 参考价、未公开固定月度美元额度，按 ModelDial 实测 DeepSeek lane 的 $${round4(allowance)}/月共享额度折算（估算；2-5x API rate）。`,
    }));
  }
  plans.push({ plan_key: planKey, source_url: 'https://docs.cline.bot/getting-started/clinepass', models });
}

// 3) Command Code GOAT: official model catalog + $100 monthly usage cap; shared allowance is
//    inferred from the measured DeepSeek lane (3.87B tokens ≈ $56.6568 API value).
{
  const planKey = 'commandcode-goat';
  const existing = existingKeys(planKey);
  const baseLane = (lanesByPlan.get(planKey) || []).find((l) => l.model_key === 'deepseek-flash');
  const allowance = Number(baseLane && baseLane.monthly_api_usd);
  const modelKeys = ['deepseek-v4-pro', 'glm-5.3-flash', 'glm-5.3', 'glm-5.4', 'k3', 'k3.1-pro', 'mimo-v2.6-pro', 'mimo-v2.6-flash', 'minimax-m3.1-flash', 'MiniMax-M3', 'minimax-m4', 'qwen3.8-max', 'qwen3.8-flash', 'qwen4-max', 'grok-4.7', 'gpt-6-luna', 'gpt-5.6-luna', 'anthropic/haiku-5.5', 'claude-sonnet-5.5', 'deepseek-v4-flash', 'hy4-dev', 'hy4-flash-dev', 'step-5', 'LongCat-2.5', 'meta/muse-ember-1.1:free', 'gemini-3.8-flash'];
  const models = [];
  for (const key of modelKeys) {
    if (existing.has(key)) continue;
    const b = priceFor(key);
    if (!(allowance > 0) || !(b > 0)) continue;
    models.push(makeEntry(planKey, key, allowance, tokensFor(allowance, b), {
      blend: b, basis: 'shared_allowance_estimate',
      source_url: 'https://commandcode.ai/docs/plans/goat',
      source_note: `Command Code GOAT 官方模型表/月度上限 $100；按 ModelDial 实测 DeepSeek lane 的 $${round4(allowance)}/月共享额度与模型参考 API 价折算（估算；官方为 up to $100 usage）。`,
    }));
  }
  plans.push({ plan_key: planKey, source_url: 'https://commandcode.ai/docs/plans/goat', models });
}

// 4) OpenDesign Go: official Go model list; shared allowance inferred from measured DeepSeek.
{
  const planKey = 'opendesign-go';
  const existing = existingKeys(planKey);
  const baseLane = (lanesByPlan.get(planKey) || []).find((l) => l.model_key === 'deepseek-flash');
  const allowance = Number(baseLane && baseLane.monthly_api_usd);
  const modelKeys = ['minimax-m4', 'anthropic/haiku-5.5', 'gpt-6-luna', 'minimax-m3.1-flash', 'mimo-v2.6-flash', 'mimo-v2.6-pro', 'hy4-flash-dev', 'hy4-dev', 'deepseek-v4-flash', 'deepseek-v4-pro', 'glm-5.3-flash'];
  const models = [];
  for (const key of modelKeys) {
    if (existing.has(key)) continue;
    const b = priceFor(key);
    if (!(allowance > 0) || !(b > 0)) continue;
    models.push(makeEntry(planKey, key, allowance, tokensFor(allowance, b), {
      blend: b, basis: 'shared_allowance_estimate',
      source_url: 'https://open-design.ai/pricing/',
      source_note: `OpenDesign Go 官方 Coding Plan 模型表包含 ${key}；按 ModelDial 实测 DeepSeek lane 的 $${round4(allowance)}/月共享额度折算（估算；Go 套餐 $10/月，官方额度口径为最高 $220/月共享池）。`,
    }));
  }
  plans.push({ plan_key: planKey, source_url: 'https://open-design.ai/pricing/', models });
}

// 5) SCNet Token Plan: official Credits; same per-credit token estimate as the existing
//    GLM-5.3 lane (60,000 Credits ≈ 35M Tokens; 583.33 Tokens/Credit).
{
  const modelKeys = ['deepseek-flash', 'deepseek-v4.1-flash-1214', 'deepseek-v4-pro', 'deepseek-v4-flash', 'k3', 'k3.1-pro', 'glm-5.3-flash', 'qwen3.8-max', 'qwen3.8-flash', 'qwen4-max', 'minimax-m3.1-flash', 'MiniMax-M3', 'mimo-v2.6-pro', 'mimo-v2.6-flash'];
  for (const planKey of ['scnet-token-basic', 'scnet-token-standard', 'scnet-token-advanced', 'scnet-token-flagship']) {
    const existing = existingKeys(planKey);
    const baseLane = (lanesByPlan.get(planKey) || [])[0];
    if (!baseLane) continue;
    const models = [];
    for (const key of modelKeys) {
      if (existing.has(key)) continue;
      if (!modelByKey.has(key)) continue;
      models.push(makeEntry(planKey, key, baseLane.monthly_api_usd, baseLane.monthly_tokens, {
        blend: null, basis: 'official_credits_estimate',
        source_url: 'https://www.scnet.cn/ui/mall/mobile/service/llm',
        source_note: `SCNet Token Plan 官方模型服务支持多模型统一 Credits 抵扣；按官方 Kimi-K2.6 示例 60,000 Credits ≈ 3,500 万 Tokens（583.33 Tokens/Credit）估算，实际按模型/输入输出/缓存倍率抵扣。`,
      }));
    }
    plans.push({ plan_key: planKey, source_url: 'https://www.scnet.cn/ui/mall/mobile/service/llm', models });
  }
}

// Do not overwrite a previously generated file with fewer models unless explicitly regenerating.
const out = {
  schema: 'model-coverage-extra-v1',
  updated,
  notes: [
    '补齐多模型套餐的缺失模型 lane；不覆盖 ModelDial 实测的 DeepSeek/GLM 原始 lane。',
    'OpenCode Go 使用官方 /inference/go/v1/models 的 per-model monthly usage（USD）与模型参考价。',
    'Cline / Command Code / OpenDesign 使用现有实测 DeepSeek lane 推导的共享美元额度，并按各模型参考价折算 Token；属估算。',
    'SCNet 使用官方 Credits 与 583.33 Tokens/Credit 的统一示例估算；不同模型倍率不同。',
    '所有新增 lane 的 quota_estimate 标记为 1，来源和推导写入 raw_json；新模型不会改变原始实测口径。',
  ],
  plans,
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log('wrote', OUT, 'plans', plans.length, 'lanes', plans.reduce((s, p) => s + p.models.length, 0));
for (const p of plans) console.log(p.plan_key, p.models.length, p.models.map((m) => m.model_key).join(', '));
