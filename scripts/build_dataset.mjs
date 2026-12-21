#!/usr/bin/env node
/**
 * Normalise the raw ModelDial + models.dev snapshots into one analysis-ready dataset.
 * Inputs : data/raw/*
 * Outputs: data/processed/dataset.json, data/processed/calculator_data.json
 *
 * Design notes
 * - Raw documents are preserved separately; this is the derived, queryable layer.
 * - ModelDial's current Coding leaderboard v3 uses 25% backend + 20% frontend +
 *   25% autonomy (mainline closure) + 15% aesthetics + 15% maintainability.
 *   It is read from overview.snapshot.entries[].overall_score, not from the older
 *   qualityScores policy (which used a different 30/15/25/15/15 rubric).
 * - Subscription quota rows are evidence estimates, not invoices.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'raw');
const OUT = path.join(ROOT, 'data', 'processed');
fs.mkdirSync(OUT, { recursive: true });

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(RAW, name), 'utf8'));
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const uniq = (arr) => [...new Set(arr)];
const round = (v, d = 4) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const fetchedAt = new Date().toISOString();
const fetchManifest = readJson('_fetch_manifest.json');
const manifestBySlug = Object.fromEntries(fetchManifest.files.map((f) => [f.slug, f]));

// Display/calculation constants
const FX_CNY_PER_USD = 7.10; // default display conversion; UI lets the user adjust it
// DeepSeek API equivalent: direct 1214 list prices (input $0.15 / output $0.60 / cache-read $0.003
// per 1M tokens) with a reference coding-agent workload mix of 93% cache-read, 6.7% uncached
// input, 0.3% output (same style as ModelDial's Kimi/MiMo reference mix). Result: $0.01464 / 1M.
const DEEPSEEK_REF_MIX = { cache_read: 0.93, uncached_input: 0.067, output: 0.003 };
const DEEPSEEK_BLEND_PER_TOKEN = (0.93 * 0.003 + 0.067 * 0.15 + 0.003 * 0.60) / 1e6; // USD per token
const DEEPSEEK_BLEND_USD_PER_MTOK = DEEPSEEK_BLEND_PER_TOKEN * 1e6;

/* ------------------------------------------------------------------ */
/* 1. Work types                                                      */
/* ------------------------------------------------------------------ */
const workTypes = [
  {
    id: 'coding_overall', name_zh: '编程综合', name_en: 'Coding (overall)', group: '编程',
    board: 'coding', field: 'overall_score', scale_max: 100,
    description: 'ModelDial 编程能力榜 v3 综合分：后端 25% + 前端 20% + 自主交付 25% + 视觉审美 15% + 可维护性 15%。',
    source_url: 'https://modeldial.com/data/overview.json',
  },
  {
    id: 'backend', name_zh: '后端工程', name_en: 'Backend engineering', group: '编程',
    board: 'coding', field: 'backend_score', scale_max: 100,
    description: '编程榜五轴之一：业务逻辑、数据处理、边界异常、状态一致性、依赖与调度。',
    source_url: 'https://modeldial.com/data/overview.json',
  },
  {
    id: 'frontend', name_zh: '前端工程', name_en: 'Frontend engineering', group: '编程',
    board: 'coding', field: 'frontend_score', scale_max: 100,
    description: '编程榜五轴之一：交互控制、状态一致性、容错恢复、可访问性与反馈。',
    source_url: 'https://modeldial.com/data/overview.json',
  },
  {
    id: 'autonomy', name_zh: '自主交付', name_en: 'Autonomous delivery', group: '编程',
    board: 'coding', field: 'mainline_closure_score', scale_max: 100,
    description: '编程榜五轴之一：功能交付、变更与故障恢复、自测与抗干扰、执行步数控制。',
    source_url: 'https://modeldial.com/data/overview.json',
  },
  {
    id: 'aesthetic', name_zh: '视觉审美', name_en: 'Visual aesthetics', group: '编程',
    board: 'coding', field: 'aesthetic_score', scale_max: 100,
    description: '编程榜五轴之一：内容层次、空间组织、多端适配、控件工艺与状态表达。',
    source_url: 'https://modeldial.com/data/overview.json',
  },
  {
    id: 'maintainability', name_zh: '可维护性', name_en: 'Maintainability', group: '编程',
    board: 'coding', field: 'maintainability_score', scale_max: 100,
    description: '编程榜五轴之一：责任边界、变更隔离、状态与生命周期、机制必要性、诊断验证。',
    source_url: 'https://modeldial.com/data/overview.json',
  },
  {
    id: 'writing', name_zh: '文本写作', name_en: 'Writing', group: '内容与可靠性',
    board: 'writing', field: 'score', scale_max: 100,
    description: '统一中文题集：理解、材料综合、结构、中文表达、文体适配与语义事实。',
    source_url: 'https://reference.modeldial.com/writing-snapshots/current.json',
  },
  {
    id: 'anti_hallucination', name_zh: '抗幻觉', name_en: 'Anti-hallucination', group: '内容与可靠性',
    board: 'anti-hallucination', field: 'score', scale_max: 100,
    description: '约束遵循 30% + 执行验证 40% + 来源忠实 30%，覆盖工程实测与文本事实。',
    source_url: 'https://reference.modeldial.com/anti-hallucination-snapshots/current.json',
  },
  {
    id: 'autonomous_execution', name_zh: '自主执行', name_en: 'Autonomous execution', group: '智能体',
    board: 'autonomous-execution', field: 'score', scale_max: 100,
    description: '多轮模拟工程统筹：目标达成、变化应对、验证把关、主动排险、步数控制。',
    source_url: 'https://reference.modeldial.com/autonomous-execution-snapshots/current.json',
  },
];

/* ------------------------------------------------------------------ */
/* 2. models.dev API offers + canonical models                        */
/* ------------------------------------------------------------------ */
const modelsDevRaw = readJson('models_dev_api.json');
const apiProviders = [];
const apiOffers = [];
const priceTiers = [];
const canonicalBuckets = new Map();

for (const [pid, p] of Object.entries(modelsDevRaw)) {
  const models = Object.entries(p.models || {});
  apiProviders.push({
    provider_id: pid,
    name: p.name ?? pid,
    api_base: p.api ?? null,
    doc_url: p.doc ?? null,
    npm: p.npm ?? null,
    env_json: JSON.stringify(p.env ?? []),
    model_count: models.length,
  });

  for (const [mid, m] of models) {
    const canonicalId = m.canonical_model_id || (m.id.includes('/') ? m.id : `${pid}/${m.id}`);
    const cost = m.cost || null;
    const limit = m.limit || {};
    const offer = {
      provider_id: pid,
      model_id: mid,
      canonical_model_id: canonicalId,
      name: m.name ?? mid,
      description: m.description ?? null,
      family: m.family ?? null,
      release_date: m.release_date ?? null,
      last_updated: m.last_updated ?? null,
      knowledge_cutoff: m.knowledge ?? null,
      attachment: m.attachment ?? null,
      reasoning: m.reasoning ?? null,
      reasoning_options_json: m.reasoning_options ? JSON.stringify(m.reasoning_options) : null,
      tool_call: m.tool_call ?? null,
      interleaved_json: m.interleaved != null ? JSON.stringify(m.interleaved) : null,
      structured_output: m.structured_output ?? null,
      temperature: m.temperature ?? null,
      modalities_input_json: JSON.stringify(m.modalities?.input ?? []),
      modalities_output_json: JSON.stringify(m.modalities?.output ?? []),
      open_weights: m.open_weights ?? null,
      limit_context: num(limit.context),
      limit_input: num(limit.input),
      limit_output: num(limit.output),
      cost_input: num(cost?.input),
      cost_output: num(cost?.output),
      cost_cache_read: num(cost?.cache_read),
      cost_cache_write: num(cost?.cache_write),
      cost_reasoning: num(cost?.reasoning),
      cost_input_audio: num(cost?.input_audio),
      cost_output_audio: num(cost?.output_audio),
      cost_tiers_json: cost?.tiers ? JSON.stringify(cost.tiers) : null,
      cost_context_over_200k_json: cost?.context_over_200k ? JSON.stringify(cost.context_over_200k) : null,
      status: m.status ?? null,
      type: m.type ?? null,
      experimental: m.experimental ?? null,
      provider_obj_json: m.provider ? JSON.stringify(m.provider) : null,
      raw_json: JSON.stringify(m),
      api_base: p.api ?? null,
      provider_doc_url: p.doc ?? null,
      provider_name: p.name ?? pid,
    };
    apiOffers.push(offer);

    if (Array.isArray(cost?.tiers)) {
      cost.tiers.forEach((t, idx) => {
        priceTiers.push({
          provider_id: pid,
          model_id: mid,
          canonical_model_id: canonicalId,
          tier_index: idx,
          tier_type: t.tier?.type ?? null,
          tier_size: num(t.tier?.size),
          cost_input: num(t.input),
          cost_output: num(t.output),
          cost_cache_read: num(t.cache_read),
          cost_cache_write: num(t.cache_write),
          raw_json: JSON.stringify(t),
        });
      });
    }

    if (!canonicalBuckets.has(canonicalId)) canonicalBuckets.set(canonicalId, []);
    canonicalBuckets.get(canonicalId).push(offer);
  }
}

const canonicalModels = [];
for (const [cid, offers] of canonicalBuckets) {
  const lab = cid.split('/')[0];
  let direct = offers.filter((o) => o.provider_id === lab);
  let rep = direct[0] || offers.find((o) => o.status !== 'deprecated') || offers[0];
  if (direct.length > 1 && rep) {
    // Prefer the canonical-name offer when a provider publishes variants under one canonical id.
    const exact = direct.find((o) => o.model_id === cid.split('/').slice(1).join('/'));
    if (exact) rep = exact;
  }
  const priced = offers.filter((o) => o.cost_input != null || o.cost_output != null);
  const inputs = priced.map((o) => o.cost_input).filter((v) => v != null);
  const outputs = priced.map((o) => o.cost_output).filter((v) => v != null);
  const contexts = offers.map((o) => o.limit_context).filter((v) => v != null);
  const outputsLimit = offers.map((o) => o.limit_output).filter((v) => v != null);
  const directOffer = direct.find((o) => o.model_id === cid.split('/').slice(1).join('/')) || direct[0] || null;
  canonicalModels.push({
    canonical_model_id: cid,
    name: directOffer?.name || rep?.name || cid,
    lab,
    family: rep?.family ?? null,
    description: directOffer?.description || rep?.description || null,
    reasoning: rep?.reasoning ?? null,
    reasoning_options_json: rep?.reasoning_options_json ?? null,
    tool_call: rep?.tool_call ?? null,
    attachment: rep?.attachment ?? null,
    structured_output: rep?.structured_output ?? null,
    temperature: rep?.temperature ?? null,
    modalities_input_json: rep?.modalities_input_json ?? null,
    modalities_output_json: rep?.modalities_output_json ?? null,
    open_weights: rep?.open_weights ?? null,
    knowledge_cutoff: rep?.knowledge_cutoff ?? null,
    release_date: rep?.release_date ?? null,
    last_updated: rep?.last_updated ?? null,
    limit_context: rep?.limit_context ?? null,
    limit_output: rep?.limit_output ?? null,
    context_max: contexts.length ? Math.max(...contexts) : null,
    output_max: outputsLimit.length ? Math.max(...outputsLimit) : null,
    offer_count: offers.length,
    provider_count: new Set(offers.map((o) => o.provider_id)).size,
    priced_offer_count: priced.length,
    price_input_min: inputs.length ? Math.min(...inputs) : null,
    price_input_max: inputs.length ? Math.max(...inputs) : null,
    price_output_min: outputs.length ? Math.min(...outputs) : null,
    price_output_max: outputs.length ? Math.max(...outputs) : null,
    direct_provider_id: directOffer?.provider_id ?? null,
    direct_model_id: directOffer?.model_id ?? null,
    direct_input: directOffer?.cost_input ?? null,
    direct_output: directOffer?.cost_output ?? null,
    direct_cache_read: directOffer?.cost_cache_read ?? null,
    direct_cache_write: directOffer?.cost_cache_write ?? null,
    direct_context: directOffer?.limit_context ?? null,
    direct_limit_output: directOffer?.limit_output ?? null,
  });
}

const canonicalById = new Map(canonicalModels.map((m) => [m.canonical_model_id, m]));
const offersByCanonical = new Map();
for (const o of apiOffers) {
  if (!offersByCanonical.has(o.canonical_model_id)) offersByCanonical.set(o.canonical_model_id, []);
  offersByCanonical.get(o.canonical_model_id).push(o);
}

/* ------------------------------------------------------------------ */
/* 3. Benchmarks: working types, configs, per-model best scores       */
/* ------------------------------------------------------------------ */
const overview = readJson('modeldial_overview.json');
const writing = readJson('modeldial_writing.json');
const anti = readJson('modeldial_anti_hallucination.json');
const autoExec = readJson('modeldial_autonomous_execution.json');
const harness = readJson('modeldial_harness.json');

const modelAlias = {
  'claude-fable-5-2': 'claude-fable-5.2',
  'claude-fable-5-1': 'claude-fable-5.1',
  'claude-sonnet-5-5': 'claude-sonnet-5.5',
  'claude-opus-5-5': 'claude-opus-5.5',
  'anthropic/claude-fable-5.2': 'claude-fable-5.2',
  'anthropic/claude-fable-5-1': 'claude-fable-5.1',
  'anthropic/claude-sonnet-5.5': 'claude-sonnet-5.5',
  'anthropic/claude-opus-5.5': 'claude-opus-5.5',
  'anthropic/claude-opus-5': 'claude-opus-5',
  'google/gemini-4-neon': 'gemini-4-neon',
  'google/gemini-4-hydrogen': 'gemini-4-hydrogen',
  'google/gemini-4-carbon': 'gemini-4-carbon',
  'google/gemini-4-argon': 'gemini-4-argon',
  'gemini-3-8-flash': 'gemini-3.8-flash',
  'gemini-3.8-flash-high': 'gemini-3.8-flash',
  'mimo-v2-6-flash': 'mimo-v2.6-flash',
  'mimo-v2.6-flash': 'mimo-v2.6-flash',
  'mimo-v2.6-pro': 'mimo-v2.6-pro',
  'MiniMax-M78': 'minimax-m4',
  'MiniMax-M3.1-Flash': 'minimax-m3.1-flash',
  'minimax-m4': 'minimax-m4',
  'minimax-m3.1-flash': 'minimax-m3.1-flash',
  'k3.1-pro': 'k3.1-pro',
  'k3': 'k3',
  'step-5': 'step-5',
  'glm-5.4': 'glm-5.4',
  'glm-5.3': 'glm-5.3',
  'glm-5.3-flash': 'glm-5.3-flash',
  'grok-4.7': 'grok-4.7',
  'gpt-6.3-astra': 'gpt-6.3-astra',
  'gpt-6.2-astra': 'gpt-6.2-astra',
  'gpt-6.2-sol': 'gpt-6.2-sol',
  'gpt-6.1-sol': 'gpt-6.1-sol',
  'gpt-6.1-terra': 'gpt-6.1-terra',
  'gpt-6-astra': 'gpt-6-astra',
  'gpt-6-sol': 'gpt-6-sol',
  'gpt-5.6-sol': 'gpt-5.6-sol',
  'gpt-5.6-terra': 'gpt-5.6-terra',
  'gpt-6.2-astra-healthcare': 'gpt-6.2-astra',
  'gpt-6.2-sol-healthcare': 'gpt-6.2-sol',
  'gpt-6.1-sol-healthcare': 'gpt-6.1-sol',
  'gpt-6.1-terra-healthcare': 'gpt-6.1-terra',
  'gpt-6-astra-healthcare': 'gpt-6-astra',
};
const canonicalKey = (id) => {
  if (modelAlias[id]) return modelAlias[id];
  return id;
};

const hiddenSet = new Set(overview.hiddenModelIds || []);
const benchmarkConfigs = [];
const addConfig = (c) => {
  const recordId = `${c.board}::${c.configuration_id}`;
  c.record_id = recordId;
  benchmarkConfigs.push(c);
};

for (const e of overview.snapshot.entries) {
  const modelKey = canonicalKey(e.model_id);
  const displayName = overview.displayNames?.[e.model_id] || e.model_id;
  const scores = {
    coding_overall: num(e.overall_score),
    backend: num(e.backend_score),
    frontend: num(e.frontend_score),
    autonomy: num(e.mainline_closure_score),
    aesthetic: num(e.aesthetic_score),
    maintainability: num(e.maintainability_score),
  };
  if (Object.values(scores).every((v) => v == null)) continue;
  addConfig({
    board: 'coding',
    configuration_id: e.candidate_id,
    model_key: modelKey,
    raw_model_id: e.model_id,
    display_name: displayName,
    effort: e.reasoning_effort ?? null,
    connection: e.connection_id ?? null,
    hidden: hiddenSet.has(e.model_id) || hiddenSet.has(e.candidate_id),
    scores,
    raw_json: JSON.stringify(e),
    published_at: overview.snapshot.published_at || null,
    source_url: 'https://modeldial.com/data/overview.json',
  });
}
for (const r of writing.rows) {
  addConfig({
    board: 'writing',
    configuration_id: r.configuration_id || r.result_id,
    model_key: canonicalKey(r.model_id),
    raw_model_id: r.model_id,
    display_name: r.display_name || r.model_id,
    effort: r.reasoning_effort ?? null,
    connection: null,
    hidden: false,
    scores: { writing: num(r.summary?.score) },
    raw_json: JSON.stringify(r),
    published_at: writing.published_at || null,
    source_url: 'https://reference.modeldial.com/writing-snapshots/current.json',
  });
}
for (const r of anti.rows) {
  addConfig({
    board: 'anti-hallucination',
    configuration_id: `anti:${r.model_id}`,
    model_key: canonicalKey(r.model_id),
    raw_model_id: r.model_id,
    display_name: r.display_name || r.model_id,
    effort: null,
    connection: null,
    hidden: false,
    scores: { anti_hallucination: num(r.score) },
    raw_json: JSON.stringify(r),
    published_at: anti.published_at || null,
    source_url: 'https://reference.modeldial.com/anti-hallucination-snapshots/current.json',
  });
}
for (const r of autoExec.rows) {
  addConfig({
    board: 'autonomous-execution',
    configuration_id: r.candidate_id || r.configuration_id,
    model_key: canonicalKey(r.model_id),
    raw_model_id: r.model_id,
    display_name: r.display_name || r.model_id,
    effort: r.reasoning_effort ?? null,
    connection: r.connection_id ?? null,
    hidden: hiddenSet.has(r.model_id) || hiddenSet.has(r.candidate_id),
    scores: { autonomous_execution: num(r.summary?.score) },
    raw_json: JSON.stringify(r),
    published_at: autoExec.published_at || null,
    source_url: 'https://reference.modeldial.com/autonomous-execution-snapshots/current.json',
  });
}

// de-dupe config record IDs (keep the first, merge nothing)
const seenConfig = new Set();
const uniqueConfigs = [];
for (const c of benchmarkConfigs) {
  let rid = c.record_id;
  let n = 1;
  while (seenConfig.has(rid)) rid = `${c.record_id}#${n++}`;
  seenConfig.add(rid);
  c.record_id = rid;
  uniqueConfigs.push(c);
}

const boardFields = {
  coding: ['coding_overall', 'backend', 'frontend', 'autonomy', 'aesthetic', 'maintainability'],
  writing: ['writing'],
  'anti-hallucination': ['anti_hallucination'],
  'autonomous-execution': ['autonomous_execution'],
};

const modelScores = [];
const bestByModel = new Map(); // model_key -> work_type -> row
const modelRawIds = new Map();
const modelAliases = new Map();
for (const c of uniqueConfigs) {
  if (!modelRawIds.has(c.model_key)) modelRawIds.set(c.model_key, new Set());
  modelRawIds.get(c.model_key).add(c.raw_model_id);
  if (c.raw_model_id !== c.model_key) {
    if (!modelAliases.has(c.model_key)) modelAliases.set(c.model_key, new Set());
    modelAliases.get(c.model_key).add(c.raw_model_id);
  }
  if (c.hidden) continue;
  for (const wt of boardFields[c.board] || []) {
    const v = c.scores[wt];
    if (v == null) continue;
    if (!bestByModel.has(c.model_key)) bestByModel.set(c.model_key, {});
    const prev = bestByModel.get(c.model_key)[wt];
    if (!prev || v > prev.score) {
      bestByModel.get(c.model_key)[wt] = {
        model_key: c.model_key,
        work_type: wt,
        score: v,
        board: c.board,
        configuration_id: c.configuration_id,
        record_id: c.record_id,
        effort: c.effort,
        connection: c.connection,
        display_name: c.display_name,
        published_at: c.published_at,
        source_url: c.source_url,
      };
    }
  }
}
for (const byWt of bestByModel.values()) {
  for (const row of Object.values(byWt)) modelScores.push(row);
}

const modelsDevCanonicalMap = {
  'gpt-6.3-astra': 'openai/gpt-6.3-astra',
  'gpt-6.2-astra': 'openai/gpt-6.2-astra',
  'gpt-6.2-sol': 'openai/gpt-6.2-sol',
  'gpt-6.1-sol': 'openai/gpt-6.1-sol',
  'gpt-6.1-terra': 'openai/gpt-6.1-terra',
  'gpt-6-astra': 'openai/gpt-6-astra',
  'gpt-6-sol': 'openai/gpt-6-sol',
  'gpt-5.6-sol': 'openai/gpt-5.6-sol',
  'gpt-5.6-terra': 'openai/gpt-5.6-terra',
  'claude-fable-5.2': 'anthropic/claude-fable-5-2',
  'claude-fable-5.1': 'anthropic/claude-fable-5-1',
  'claude-opus-5.5': 'anthropic/claude-opus-5-5',
  'claude-sonnet-5.5': 'anthropic/claude-sonnet-5-5',
  'claude-opus-5': 'anthropic/claude-opus-5',
  'gemini-4-neon': 'google/gemini-4-neon',
  'gemini-4-hydrogen': 'google/gemini-4-hydrogen',
  'gemini-4-carbon': 'google/gemini-4-carbon',
  'gemini-4-argon': 'google/gemini-4-argon',
  'gemini-3.8-flash': 'google/gemini-3.8-flash',
  'glm-5.4': 'zhipuai/glm-5.4',
  'glm-5.3': 'zhipuai/glm-5.3',
  'glm-5.3-flash': 'zhipuai/glm-5.3-flash',
  'k3.1-pro': 'moonshotai/kimi-k3.1-pro',
  'k3': 'moonshotai/kimi-k3',
  'minimax-m4': 'minimax/MiniMax-M4',
  'minimax-m3.1-flash': 'minimax/MiniMax-M3.1-Flash',
  'step-5': 'stepfun/step-5',
  'mimo-v2.6-flash': 'xiaomi/mimo-v2.6-flash',
  'mimo-v2.6-pro': 'xiaomi/mimo-v2.6-pro',
  'grok-4.7': 'xai/grok-4.7',
  'qwen4-max': 'alibaba/qwen4-max',
  'qwen4-max-preview': 'alibaba/qwen4-max',
  'deepseek-v4.1-flash-1214': 'deepseek/deepseek-v4.1-flash-1214',
  'deepseek-v4.1-flash-1017': 'deepseek/deepseek-v4.1-flash-1017',
  'deepseek-flash': 'deepseek/deepseek-v4.1-flash-1017',
};
// Resolve a few non-explicit IDs by exact canonical slug where unambiguous.
for (const cid of canonicalBuckets.keys()) {
  const tail = cid.split('/').slice(1).join('/');
  for (const [k, mapped] of Object.entries(modelsDevCanonicalMap)) {
    if (mapped === cid) continue;
    const mappedTail = mapped.split('/').slice(1).join('/');
    if (!modelsDevCanonicalMap[k] && mappedTail === tail) modelsDevCanonicalMap[k] = cid;
  }
}

const benchmarkModels = [...bestByModel.keys()].map((key) => {
  const rows = modelScores.filter((r) => r.model_key === key);
  const names = uniqueConfigs.filter((c) => c.model_key === key && c.display_name).map((c) => c.display_name);
  const displayName = names.sort((a, b) => b.length - a.length)[0] || key;
  const mdId = modelsDevCanonicalMap[key] || null;
  const cm = mdId ? canonicalById.get(mdId) : null;
  const offers = mdId ? (offersByCanonical.get(mdId) || []) : [];
  const direct = cm?.direct_provider_id || null;
  const sortedByInput = offers.filter((o) => o.cost_input != null).sort((a, b) => a.cost_input - b.cost_input);
  const cheapestInput = sortedByInput[0] || null;
  return {
    model_key: key,
    display_name: displayName,
    aliases_json: JSON.stringify(uniq([...(modelAliases.get(key) || []), ...(modelRawIds.get(key) || [])])),
    models_dev_canonical_id: mdId,
    models_dev_name: cm?.name ?? null,
    api_direct_provider_id: direct,
    api_direct_input: cm?.direct_input ?? null,
    api_direct_output: cm?.direct_output ?? null,
    api_direct_cache_read: cm?.direct_cache_read ?? null,
    api_direct_cache_write: cm?.direct_cache_write ?? null,
    api_context_limit: cm?.direct_context ?? cm?.limit_context ?? null,
    api_output_limit: cm?.direct_limit_output ?? cm?.limit_output ?? null,
    api_offer_count: offers.length,
    api_cheapest_input_provider: cheapestInput?.provider_id ?? null,
    api_cheapest_input: cheapestInput?.cost_input ?? null,
    api_cheapest_input_output: cheapestInput?.cost_output ?? null,
    scoring: Object.fromEntries(rows.map((r) => [r.work_type, { score: r.score, effort: r.effort, connection: r.connection, board: r.board, published_at: r.published_at }])),
    best_scores: Object.fromEntries(rows.map((r) => [r.work_type, r.score])),
  };
}).sort((a, b) => (b.best_scores.coding_overall ?? -1) - (a.best_scores.coding_overall ?? -1));

const benchmarkModelByKey = new Map(benchmarkModels.map((m) => [m.model_key, m]));

// Harness leaderboard: scores are for coding-agent harnesses, not foundation models.
const harnessRows = (harness.rows || []).map((r) => ({
  harness_id: r.id,
  name: r.name,
  rank: r.rank,
  score: r.score,
  scores_json: JSON.stringify(r.scores || {}),
  missing_source_weight_percent: r.missingSourceWeightPercent ?? null,
  logo: r.logo ?? null,
  raw_json: JSON.stringify(r),
}));

// Workload cost profiles: 25 configuration profiles (API $ and duration for backend etc.)
const profilesRaw = readJson('modeldial_workload_profiles_raw.json');
const evalProfiles = (profilesRaw.profiles || []).map((p) => ({
  profile_id: p.id,
  group_name: p.group ?? null,
  model_id: p.modelId ?? null,
  task: p.task ?? null,
  effort: p.effort ?? null,
  api_dollars: num(p.apiDollars),
  duration_ms: p.durationMs ?? null,
  sample_count: p.sampleCount ?? null,
  duration_basis: p.durationBasis ?? null,
  evidence_hash: p.evidenceHash ?? null,
  call_set_hash: p.callSetHash ?? null,
  result_id: p.resultId ?? null,
  source_snapshot_hash: p.sourceSnapshotHash ?? null,
  raw_json: JSON.stringify(p),
}));

/* ------------------------------------------------------------------ */
/* 4. Subscriptions: 41 main plans + 31 multi-model plans + history   */
/* ------------------------------------------------------------------ */
const subRowsRaw = readJson('modeldial_subs_current_raw.json');
const calcRaw = readJson('modeldial_subs_calc_raw.json');
const calcById = new Map((calcRaw.plans || []).map((p) => [p.id, p]));
const multimodelRaw = readJson('modeldial_multimodel_plans.json');

// Official verification snapshots from the two research passes (if present).
let supplementItemsAll = [];
for (const sf of ['official_plans_west.json', 'official_plans_cn.json']) {
  try {
    const sj = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'supplement', sf), 'utf8'));
    supplementItemsAll = supplementItemsAll.concat(sj.items || []);
  } catch (e) { /* optional before research returns */ }
}
let extraPlanData = { items: [], notes: [] };
try {
  extraPlanData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'supplement', 'official_plans_extra.json'), 'utf8'));
  supplementItemsAll = supplementItemsAll.concat(extraPlanData.items || []);
} catch (e) { /* optional */ }
let newPlanData = { items: [], notes: [] };
try {
  newPlanData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'supplement', 'official_plans_new.json'), 'utf8'));
  supplementItemsAll = supplementItemsAll.concat(newPlanData.items || []);
} catch (e) { /* optional */ }
let ownStandardData = {};
try {
  ownStandardData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'supplement', 'own_standard.json'), 'utf8'));
} catch (e) { /* optional */ }
let modelCoverageData = { plans: [] };
try {
  modelCoverageData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'supplement', 'model_coverage_extra.json'), 'utf8'));
} catch (e) { /* optional */ }

const CURRENCY_PERIOD_LABEL = { month: '月付', quarter: '季付', year: '年付' };
/** Normalise a billing cycle into {months, period, native_price, native_currency, price_usd, cny_price}. */
function normalizeBillingCycle(b, nativeCurrency, impliedRate = null) {
  const native = Number(b.price);
  const rate = impliedRate || (nativeCurrency === 'CNY' ? 1 / FX_CNY_PER_USD : 1);
  const usd = nativeCurrency === 'USD' ? native : native * rate;
  const cny = nativeCurrency === 'CNY' ? native : native * FX_CNY_PER_USD;
  return {
    months: b.months, period: b.period,
    native_price: round(native, 4), native_currency: nativeCurrency,
    price_usd: round(usd, 4), cny_price: round(cny, 2),
    label: `${b.months} 个月 · ${CURRENCY_PERIOD_LABEL[b.period] || b.period}`,
  };
}
const officialUrlFor = (re) => {
  const it = supplementItemsAll.find((x) => x.status === 'current' && x.source_type === 'official' && re.test(x.provider || ''));
  return it ? it.source_url : null;
};

// Exact raw label -> curated catalogue plan. Display names mirror the live subscriptions page.
const CORE_CATALOG = [
  // OpenAI
  ['openai-plus', 'OpenAI', 'openai', 'Plus', 'Plus', 'GLOBAL', null, false],
  ['openai-pro-100', 'OpenAI', 'openai', 'Pro 100', 'Pro 100', 'GLOBAL', null, false],
  ['openai-pro-200', 'OpenAI', 'openai', 'Pro 200', 'Pro 200', 'GLOBAL', null, false],
  ['openai-pro-500', 'OpenAI', 'openai', 'Pro 500', 'Pro 500', 'GLOBAL', null, true],
  // Anthropic
  ['claude-pro', 'Claude', 'anthropic', 'Pro · Oct 2026', 'Pro', 'GLOBAL', null, true],
  ['claude-max', 'Claude', 'anthropic', 'Max 5x · Oct 2026', 'Max', 'GLOBAL', '官方口径为 Max；含 5× Pro 额度 + $100/月 API credits。', false],
  ['claude-ultra', 'Claude', 'anthropic', 'Max 20x · Oct 2026', 'Ultra', 'GLOBAL', '官方已把 Max 20x 更名 Ultra：每周 10× Pro 额度 + $200/月 API credits；原 Max 20x 记录与 Ultra 为同一档，不重复计费。', true],
  // xAI — old SuperGrok plans (kept for reference, excluded by default in the calculator)
  ['xai-supergrok', 'Grok', 'xai', 'SuperGrok', 'SuperGrok', 'GLOBAL', '旧订阅：xAI 与 Cursor 已合并为 The X Subscription，新客请选 X Subscription 四档。', false],
  ['xai-supergrok-plus', 'Grok', 'xai', 'SuperGrok Plus', 'SuperGrok Plus', 'GLOBAL', '旧订阅：仅存量保留；新客在售为 The X Subscription。', false],
  ['xai-supergrok-heavy', 'Grok', 'xai', 'SuperGrok Heavy', 'SuperGrok Heavy', 'GLOBAL', '旧订阅：仅存量保留；新客在售为 The X Subscription。', false],
  // Google
  ['google-ai-pro', 'Google', 'google', 'AI Pro · Antigravity', 'AI Pro · Antigravity', 'GLOBAL', null, false],
  ['google-ai-ultra-5x', 'Google', 'google', 'AI Ultra 5×', 'AI Ultra 5×', 'GLOBAL', null, false],
  ['google-ai-ultra-20x', 'Google', 'google', 'AI Ultra 20×', 'AI Ultra 20×', 'GLOBAL', null, false],
  // GLM / Z.ai
  ['glm-cn-lite', 'GLM', 'zhipu', 'Lite · China', '国内 · Lite', 'CN', null, false],
  ['glm-cn-pro', 'GLM', 'zhipu', 'Pro · China', '国内 · Pro', 'CN', null, false],
  ['glm-cn-max', 'GLM', 'zhipu', 'Max · China', '国内 · Max', 'CN', null, false],
  ['glm-intl-lite', 'GLM', 'zhipu', 'Lite · International', '国际 · Lite', 'INTL', null, false],
  ['glm-intl-pro', 'GLM', 'zhipu', 'Pro · International', '国际 · Pro', 'INTL', null, false],
  ['glm-intl-max', 'GLM', 'zhipu', 'Max · International', '国际 · Max', 'INTL', null, false],
  // Kimi — K3 / K3-256K lanes are marked "retiring" (official notice: removed 2026-12-18 20:00 UTC+8)
  ['kimi-plus', 'Kimi', 'moonshot', 'Plus', 'Plus', 'CN', '官方公告：K3 与 K3-256K 将于 2026-12-18 20:00（UTC+8）从 Kimi Code Plan 下线，建议以 K3.1 Pro 评估。', true],
  ['kimi-pro', 'Kimi', 'moonshot', 'Pro', 'Pro', 'CN', '官方公告：K3 与 K3-256K 即将下线；此档保留 K3.1 Pro / Highspeed。', false],
  ['kimi-max', 'Kimi', 'moonshot', 'Max', 'Max', 'CN', null, true],
  ['kimi-ultra', 'Kimi', 'moonshot', 'Ultra', 'Ultra', 'CN', null, false],
  // MiMo
  ['mimo-cn-lite', 'MiMo', 'xiaomi', 'CN Lite', '国内 · Lite', 'CN', null, false],
  ['mimo-cn-standard', 'MiMo', 'xiaomi', 'CN Standard', '国内 · Standard', 'CN', null, false],
  ['mimo-cn-pro', 'MiMo', 'xiaomi', 'CN Pro', '国内 · Pro', 'CN', null, false],
  ['mimo-cn-max', 'MiMo', 'xiaomi', 'CN Max', '国内 · Max', 'CN', null, false],
  ['mimo-intl-lite', 'MiMo', 'xiaomi', 'Lite', '国际 · Lite', 'INTL', null, false],
  ['mimo-intl-standard', 'MiMo', 'xiaomi', 'Standard', '国际 · Standard', 'INTL', null, false],
  ['mimo-intl-pro', 'MiMo', 'xiaomi', 'Pro', '国际 · Pro', 'INTL', null, false],
  ['mimo-intl-max', 'MiMo', 'xiaomi', 'Max', '国际 · Max', 'INTL', null, false],
  // StepFun
  ['step-cn-plus', 'Step', 'stepfun', 'Plus · China', '国内 · Plus', 'CN', null, false],
  ['step-cn-pro', 'Step', 'stepfun', 'Pro · China', '国内 · Pro', 'CN', null, false],
  ['step-cn-max', 'Step', 'stepfun', 'Max · China', '国内 · Max', 'CN', null, false],
  // MiniMax
  ['minimax-cn-go', 'MiniMax', 'minimax', 'CN Go', '国内 · Go', 'CN', null, false],
  ['minimax-cn-explore', 'MiniMax', 'minimax', 'CN Explore', '国内 · Explore', 'CN', null, false],
  ['minimax-cn-build', 'MiniMax', 'minimax', 'CN Build', '国内 · Build', 'CN', null, false],
  ['minimax-cn-scale', 'MiniMax', 'minimax', 'CN Scale', '国内 · Scale', 'CN', null, false],
  ['minimax-intl-go', 'MiniMax', 'minimax', 'Go', '国际 · Go', 'INTL', null, false],
  ['minimax-intl-explore', 'MiniMax', 'minimax', 'Explore', '国际 · Explore', 'INTL', null, false],
  ['minimax-intl-build', 'MiniMax', 'minimax', 'Build', '国际 · Build', 'INTL', null, false],
].map(([plan_key, group, provider, rawPlan, display, region, note, recommended], idx) => ({
  plan_key, group_name: group, provider_code: provider, raw_plan_label: rawPlan,
  plan_name: display, region, note, recommended, catalog_order: idx + 1,
  is_catalog: true, tier: 'core', legacy: /^xai-supergrok/.test(plan_key), legacy_note: null,
  in_calculator: true, source_table: 'core',
}));

// 31 extra plans from 13 multi-model provider sections (server-rendered HTML, not in the JS array).
// Native CNY monthly prices for plans whose ModelDial prices were USD conversions of a Chinese price.
const EXT_CNY_PRICE = {
  'aliyun-token-lite': 39, 'aliyun-token-essential': 79, 'aliyun-token-standard': 139, 'aliyun-token-pro': 312,
  'workbuddy-standard': 70, 'workbuddy-advanced': 140, 'workbuddy-flagship': 700,
  'volcengine-coding-lite': 40, 'volcengine-coding-pro': 200,
};
const EXT_DISPLAY_GROUP = { 'X Subscription': 'Cursor / Grok' };
const EXT_EXTRA_SOURCE = {
  volcengine: 'https://docs.volcengine.com/docs/ark/model-pricing?lang=zh',
};
const EXTENDED_CATALOG = [];
for (const grp of multimodelRaw.groups) {
  const displayGroup = EXT_DISPLAY_GROUP[grp.display_group] || grp.display_group;
  for (const p of grp.plans) {
    let priceUsd = p.price_usd;
    let priceNote = '';
    let note = p.note || '';
    if (p.plan_key === 'aliyun-token-pro') {
      // Official 2026-11-09 update: CN Token Plan Pro is ¥312/mo (-37%); ModelDial still shows old $74.33.
      // Convert at the same USD/CNY rate implied by the page's other Aliyun plans (~0.149 USD per CNY).
      priceUsd = Math.round(312 * (74.33 / 499) * 100) / 100; // ≈ 46.48
      priceNote = '官方 2026-11-09 起 CN Token Plan Pro 已降至 ¥312/月（约 -37%）；ModelDial 页面仍是旧价 $74.33，此处采用官方最新价（¥312）并按同口径折算约 $' + priceUsd + '。';
      note = '旧版 Coding Plan 已逐步退场；现为 Token Plan。官方按 Credits 计费：Pro 200,000 Credits/月；本页 ModelDial 仍按 DeepSeek V4.1 Flash 1017 的 Token 实测折算额度。';
    }
    if (p.plan_key === 'ollama-team') {
      priceNote = '团队共享套餐：按整团队计费，不对应单个个人账号；已补足量化（897 亿 Token/月，DeepSeek 1017 实测口径），可在需要团队方案时纳入计算，个人使用请慎选。';
      note = '团队共享套餐：按整团队计费，不对应单个个人账号；已量化（DeepSeek V4.1 Flash 1017 实测口径 897 亿 Token/月）；纳入计算但不代表个人账号额度。';
    }
    if (p.plan_key === 'workbuddy-standard' || p.plan_key === 'workbuddy-advanced' || p.plan_key === 'workbuddy-flagship') {
      priceNote = 'ModelDial 展示的美元价为官方连续包月 7 折（¥70/¥140/¥700）折算；官方单次月付原价 ¥99/¥199/¥999，连续包年 ¥672/¥1,344/¥6,720。';
    }
    if (p.plan_key.startsWith('volcengine-')) {
      priceNote = '官方方舟 Coding Plan 中国个人版：Lite ¥40/月、Pro ¥200/月；连续包季 9.7 折、连续包年 9.5 折（活动至 2028-05-19，仅首个订阅周期）。ModelDial 的美元价按人民币价折算。';
    }
    const urls = [];
    if (p.source_url) urls.push(p.source_url);
    if (displayGroup === 'WorkBuddy') { const u = officialUrlFor(/WorkBuddy/i); if (u) urls.push(u); }
    if (displayGroup === '阿里云百炼') { const u = officialUrlFor(/阿里云百炼/i); if (u) urls.push(u); }
    if (EXT_EXTRA_SOURCE[p.provider_code]) urls.push(EXT_EXTRA_SOURCE[p.provider_code]);
    urls.push('https://modeldial.com/subscriptions');
    const nativeMonthly = EXT_CNY_PRICE[p.plan_key] != null ? EXT_CNY_PRICE[p.plan_key] : priceUsd;
    const nativeCurrency = EXT_CNY_PRICE[p.plan_key] != null ? 'CNY' : 'USD';
    EXTENDED_CATALOG.push({
      plan_key: p.plan_key, group_name: displayGroup, provider_code: p.provider_code,
      raw_plan_label: p.plan_name, plan_name: p.plan_name, region: p.region,
      note, price_note: priceNote, recommended: false,
      catalog_order: 100 + EXTENDED_CATALOG.length, is_catalog: true,
      tier: 'extended', legacy: false, legacy_note: null,
      in_calculator: true, source_table: 'multimodel',
      monthly_price: nativeMonthly, currency: nativeCurrency, monthly_subscription_usd: priceUsd,
      status: 'current', latest_source_date: '2026-12-12',
      source_urls: [...new Set(urls)],
    });
  }
}

// ---- Official-only catalogue plans (Trae, Qoder, Doubao Work, WorkBuddy INTL, Cursor legacy) ----
const OFFICIAL_CATALOG = [];
for (const it of (extraPlanData.items || [])) {
  if (!it.catalog) continue;
  const c = it.catalog;
  const nativeCurrency = c.currency === 'CNY' ? 'CNY' : 'USD';
  const monthlyUsd = nativeCurrency === 'CNY' ? c.monthly_price / FX_CNY_PER_USD : c.monthly_price;
  const cycles = (c.billing || [{ months: 1, period: 'month', price: c.monthly_price }]).map((b) => normalizeBillingCycle(b, nativeCurrency));
  OFFICIAL_CATALOG.push({
    plan_key: c.plan_key, group_name: c.group_name, provider_code: c.provider_code,
    raw_plan_label: it.plan_name, plan_name: c.plan_name, region: c.region,
    note: c.note || it.price_note, price_note: it.price_note, recommended: false,
    catalog_order: 200 + OFFICIAL_CATALOG.length, is_catalog: true,
    tier: 'official', legacy: !!c.legacy, legacy_note: c.legacy_note || null,
    in_calculator: c.in_calculator === true, source_table: 'official-catalog', official_only: c.in_calculator !== true,
    app_only: c.app_only ? 1 : 0, quota_estimate: c.quota_estimate ? 1 : 0,
    monthly_price: c.monthly_price, currency: nativeCurrency, monthly_subscription_usd: round(monthlyUsd, 4),
    status: c.legacy ? 'legacy' : 'current', latest_source_date: '2026-12-17',
    source_urls: [it.source_url],
    promo_flag: c.promo_flag || 'unknown', promo_note: c.promo_note || '',
    billing_options: cycles,
    quota_note: c.quota_note || it.quota_note || '',
  });
}

// ---- New official plans (10 product families, app-only gating + MaaS/SCNet Token Plan) ----
const NEW_CATALOG = [];
for (const it of (newPlanData.items || [])) {
  const c = it.catalog;
  if (!c) continue;
  const nativeCurrency = c.currency === 'CNY' ? 'CNY' : 'USD';
  const monthlyUsd = nativeCurrency === 'CNY' ? c.monthly_price / FX_CNY_PER_USD : c.monthly_price;
  const cycles = (c.billing || [{ months: 1, period: 'month', price: c.monthly_price }]).map((b) => normalizeBillingCycle(b, nativeCurrency));
  NEW_CATALOG.push({
    plan_key: c.plan_key, group_name: c.group_name, provider_code: c.provider_code,
    raw_plan_label: it.plan_name, plan_name: c.plan_name, region: c.region,
    note: c.note || it.price_note, price_note: it.price_note, recommended: false,
    catalog_order: 300 + NEW_CATALOG.length, is_catalog: true,
    tier: 'official', legacy: false, legacy_note: null,
    in_calculator: c.in_calculator !== false, source_table: 'official-new', official_only: false,
    monthly_price: c.monthly_price, currency: nativeCurrency, monthly_subscription_usd: round(monthlyUsd, 4),
    status: 'current', latest_source_date: it.verified_at || '2026-12-18',
    source_urls: [it.source_url],
    promo_flag: c.promo_flag || 'unknown', promo_note: c.promo_note || '',
    billing_options: cycles,
    quota_note: c.quota_note || it.quota_note || '',
    app_only: c.app_only ? 1 : 0,
    quota_estimate: c.quota_estimate ? 1 : 0,
  });
}

const CATALOG = [...CORE_CATALOG, ...EXTENDED_CATALOG, ...OFFICIAL_CATALOG, ...NEW_CATALOG];
const catalogByRaw = new Map(CORE_CATALOG.map((c) => [`${c.group_name}|${c.raw_plan_label}`, c]));
if (CORE_CATALOG.length !== 41) throw new Error(`core catalog must contain 41 plans, got ${CORE_CATALOG.length}`);
if (EXTENDED_CATALOG.length !== 31) throw new Error(`extended catalog must contain 31 plans, got ${EXTENDED_CATALOG.length}`);
const catalogByKey = new Map(CATALOG.map((c) => [c.plan_key, c]));

// Subscription model name -> benchmark model key (quota rows use marketing names)
const SUB_MODEL_KEY = {
  'GPT-6 Astra': 'gpt-6-astra',
  'GPT-6.1 Sol': 'gpt-6.1-sol',
  'GPT-6 Sol': 'gpt-6-sol',
  'GPT-5.6 Sol': 'gpt-5.6-sol',
  'GPT-6.1 Terra': 'gpt-6.1-terra',
  'GPT-6.2 Astra': 'gpt-6.2-astra',
  'GPT-6.3 Astra': 'gpt-6.3-astra',
  'GPT-6.2 Sol': 'gpt-6.2-sol',
  'Sonnet 5.5': 'claude-sonnet-5.5',
  'Opus 5.5': 'claude-opus-5.5',
  'Fable 5.1': 'claude-fable-5.1',
  'Fable 5.2': 'claude-fable-5.2',
  'GLM-5.4': 'glm-5.4',
  'GLM-5.3': 'glm-5.3',
  'GLM-5.3-Flash': 'glm-5.3-flash',
  'Grok 4.7': 'grok-4.7',
  'K3.1 Pro': 'k3.1-pro',
  'K3.1 Pro Highspeed': 'k3.1-pro',
  'K3': 'k3',
  'K3-256K': 'k3',
  'Gemini 4 Carbon': 'gemini-4-carbon',
  'Gemini 4 Hydrogen': 'gemini-4-hydrogen',
  'Gemini 4 Neon': 'gemini-4-neon',
  'Gemini 4 Argon': 'gemini-4-argon',
  'Gemini 3.8 Flash': 'gemini-3.8-flash',
  'MiniMax M4': 'minimax-m4',
  'MiniMax M3.1 Flash': 'minimax-m3.1-flash',
  'Step 5': 'step-5',
  'MiMo V2.6 Flash': 'mimo-v2.6-flash',
  'MiMo V2.6 Pro': 'mimo-v2.6-pro',
  'Opus 5': 'claude-opus-5',
  'GLM-5.3 · V3': 'glm-5.3',
  '混合模型': null,
  'Composer 2.5': 'composer-2.5',
  'DeepSeek V4.1 Flash 1017': 'deepseek-flash',
  'DeepSeek V4.1 Flash 1214': 'deepseek-v4.1-flash-1214',
  'DeepSeek-V4.1-Flash-1214': 'deepseek-v4.1-flash-1214',
};

const histSlugs = new Map();
function histPlanKey(group, plan) {
  const k = `${group}|${plan}`;
  if (histSlugs.has(k)) return histSlugs.get(k);
  let key = `hist-${slug(group)}-${slug(plan) || 'plan'}`;
  // disambiguate collisions
  let n = 1;
  const used = new Set([...histSlugs.values(), ...CATALOG.map((c) => c.plan_key)]);
  let finalKey = key;
  while (used.has(finalKey)) finalKey = `${key}-${n++}`;
  histSlugs.set(k, finalKey);
  return finalKey;
}

const subscriptionRows = [];
const planMap = new Map();
for (const c of CATALOG) {
  planMap.set(c.plan_key, {
    ...c,
    monthly_price: c.monthly_price ?? null,
    currency: c.currency ?? null,
    monthly_subscription_usd: c.monthly_subscription_usd ?? null,
    status: c.status || 'current',
    latest_source_date: c.latest_source_date ?? null,
    source_urls: c.source_urls ? [...c.source_urls] : [],
    price_note: c.price_note || c.note || '',
    raw_plan_keys: [],
    legacy: c.legacy ? 1 : 0,
    in_calculator: c.in_calculator ? 1 : 0,
    tier: c.tier || 'core',
    source_table: c.source_table || 'core',
  });
}

for (const r of subRowsRaw) {
  const catalog = catalogByRaw.get(`${r.group}|${r.plan}`) || null;
  const planKey = catalog ? catalog.plan_key : histPlanKey(r.group, r.plan);
  const calc = calcById.get(r.id) || {};
  const modelKey = SUB_MODEL_KEY[r.model_zh] ?? null;
  const isCatalog = !!catalog;
  const rowStatus = r.record_status || (calc.active ? 'current' : 'historical');
  const row = {
    record_id: r.id,
    plan_key: planKey,
    group_name: r.group,
    provider_code: r.provider ?? null,
    raw_plan_label: r.plan,
    plan_label_zh: r.plan_label_zh ?? r.plan,
    plan_label_en: r.plan_label_en ?? r.plan,
    model_name_zh: r.model_zh,
    model_name_en: r.model_en ?? r.model_zh,
    model_key: modelKey,
    monthly_price: num(r.monthly_price),
    currency: r.currency ?? null,
    monthly_subscription_usd: num(r.monthly_subscription_usd),
    monthly_api_equivalent_usd: num(r.monthly_api_equivalent_usd),
    monthly_tokens: num(r.tokens),
    weekly_tokens: num(r.weekly_tokens),
    weekly_tokens_high: num(r.weekly_tokens_high),
    weekly_api_equivalent_usd: num(r.weekly_api_equivalent_usd),
    five_hour_tokens: num(r.five_hour_tokens),
    five_hour_api_equivalent_usd: num(r.five_hour_api_equivalent_usd),
    record_status: rowStatus,
    archive: r.archive ? 1 : 0,
    conflict: r.conflict ? 1 : 0,
    kind: r.kind ?? null,
    source_date: r.source_date ?? null,
    checked_at: r.calculation?.checked_at ?? null,
    api_prices_checked_at: r.calculation?.api_prices_checked_at ?? null,
    source_url: r.source_url ?? null,
    token_source_url: r.token_source_url ?? null,
    usage_source_url: r.usage_source_url ?? null,
    dollar_basis: r.dollar_basis ?? null,
    token_basis: r.token_basis ?? null,
    token_bound: r.token_bound ?? null,
    evidence_type: r.calculation?.evidence_type ?? null,
    source_note: r.calculation?.source ?? null,
    calc_active: calc.active ? 1 : 0,
    calc_eligible: calc.eligible ? 1 : 0,
    calc_historical: calc.historical ? 1 : 0,
    calc_period: calc.period ?? null,
    calc_work_time: calc.workTime ? 1 : 0,
    work_time_supported: r.work_time_supported == null ? null : r.work_time_supported ? 1 : 0,
    recommendation_supported: r.recommendation_supported == null ? null : r.recommendation_supported ? 1 : 0,
    in_catalog: isCatalog ? 1 : 0,
    is_current: rowStatus === 'current' ? 1 : 0,
    in_calculator: 0,
    raw_json: JSON.stringify(r),
  };

  const plan = planMap.get(planKey);
  if (plan) {
    if (isCatalog) {
      // Price/currency describe the plan itself. Ignore non-model "混合模型" rows (which
      // include a separate USD-priced international reference) and historical snapshots.
      if (row.model_key && rowStatus === 'current') {
        if (row.monthly_price != null && plan.monthly_price == null) plan.monthly_price = row.monthly_price;
        if (row.currency && plan.currency == null) plan.currency = row.currency;
        if (row.monthly_subscription_usd != null && plan.monthly_subscription_usd == null) plan.monthly_subscription_usd = row.monthly_subscription_usd;
      }
      if (row.source_url && !plan.source_urls.includes(row.source_url)) plan.source_urls.push(row.source_url);
      if (row.model_key && rowStatus === 'current' && row.source_date && (!plan.latest_source_date || row.source_date > plan.latest_source_date)) plan.latest_source_date = row.source_date;
    }
  } else {
    // Historical / extra plan aggregate
    planMap.set(planKey, {
      plan_key: planKey,
      group_name: r.group,
      provider_code: r.provider ?? null,
      raw_plan_label: r.plan,
      plan_name: r.plan,
      region: null,
      note: '非当前 72 套餐目录中的补充/历史记录',
      recommended: false,
      catalog_order: null,
      is_catalog: false,
      tier: 'history',
      legacy: 0,
      legacy_note: null,
      in_calculator: 0,
      source_table: 'core-history',
      monthly_price: row.monthly_price,
      currency: row.currency,
      monthly_subscription_usd: row.monthly_subscription_usd,
      status: rowStatus === 'current' ? 'reference' : 'historical',
      latest_source_date: row.source_date ?? null,
      source_urls: row.source_url ? [row.source_url] : [],
      price_note: '', raw_plan_keys: [],
    });
  }
  // Fix plan region / provider for hist after creation lazily
  subscriptionRows.push(row);
}

// ---- 31 extended multi-model plans (Token quotas; API value derived only where a same-model core blend exists) ----
const blendByModel = new Map();
{
  const buckets = new Map();
  for (const r of subscriptionRows) {
    if (!r.in_catalog || !r.model_key || r.group_name === 'Kimi') continue;
    if (!(r.monthly_tokens > 0) || !(r.monthly_api_equivalent_usd > 0)) continue;
    if (!buckets.has(r.model_key)) buckets.set(r.model_key, []);
    buckets.get(r.model_key).push(r.monthly_api_equivalent_usd / r.monthly_tokens);
  }
  for (const [k, arr] of buckets) {
    arr.sort((a, b) => a - b);
    const med = arr[Math.floor(arr.length / 2)];
    blendByModel.set(k, med);
  }
}

for (const grp of multimodelRaw.groups) {
  for (const p of grp.plans) {
    const plan = planMap.get(p.plan_key);
    if (!plan) throw new Error('missing extended plan ' + p.plan_key);
    // The official price override for Aliyun Pro is already applied to plan.monthly_subscription_usd.
    const priceUsd = plan.monthly_subscription_usd;
    const nativeMonthly = plan.monthly_price != null ? plan.monthly_price : priceUsd;
    const nativeCurrency = plan.currency || 'USD';
    for (const rr of p.rows) {
      const modelKey = rr.model_key || (rr.model_name === 'Composer 2.5' ? 'composer-2.5' : null);
      const isDeepSeek1017 = modelKey === 'deepseek-flash';
      const ratio = modelKey
        ? (blendByModel.get(modelKey) || (isDeepSeek1017 ? DEEPSEEK_BLEND_PER_TOKEN : null))
        : null;
      const derivedApi = ratio && rr.monthly_tokens ? rr.monthly_tokens * ratio : null;
      const rawForNote = {
        source_section: grp.raw_group,
        plan_name: p.plan_name,
        cells: rr.cells,
        token_note_zh: derivedApi != null
          ? (isDeepSeek1017
            ? 'ModelDial 扩展套餐页 Token 实测；API 等值按 DeepSeek 直连 1214 标价（输入 $0.15 / 输出 $0.60 / 缓存读 $0.003 每百万 tokens）与参考编码负载（93% 缓存读、6.7% 未缓存输入、0.3% 输出）折算，混合约 $0.01464/M；属估算，非官方账单。'
            : 'ModelDial 扩展套餐页 Token 实测；API 等值按同模型主力套餐混合单价中位数（$' + (ratio * 1e6).toFixed(3) + '/M tokens）推算。')
          : (modelKey === 'composer-2.5'
            ? 'ModelDial 扩展套餐页 Token 实测；Composer 2.5 暂无可比能力评分，仅展示、不参与组合优化。'
            : 'ModelDial 扩展套餐页 Token 实测；缺少可比能力评分，不参与组合优化。'),
        sample_note_zh: '来自订阅页多模型平台专区（服务端渲染）；页面原值：' + (rr.cells || []).join(' / '),
      };
      const row = {
        record_id: `mm-${p.plan_key}-${slug(rr.model_name) || modelKey || 'model'}`,
        plan_key: p.plan_key,
        group_name: plan.group_name,
        provider_code: p.provider_code,
        raw_plan_label: p.plan_name,
        plan_label_zh: p.plan_name,
        plan_label_en: p.plan_name,
        model_name_zh: rr.model_name,
        model_name_en: rr.model_name,
        model_key: modelKey,
        monthly_price: nativeMonthly,
        currency: nativeCurrency,
        monthly_subscription_usd: priceUsd,
        monthly_api_equivalent_usd: derivedApi,
        monthly_tokens: num(rr.monthly_tokens),
        weekly_tokens: null,
        weekly_tokens_high: null,
        weekly_api_equivalent_usd: null,
        five_hour_tokens: null,
        five_hour_api_equivalent_usd: null,
        record_status: 'current',
        archive: 0,
        conflict: 0,
        kind: 'estimate',
        source_date: '2026-12-12',
        checked_at: null,
        api_prices_checked_at: null,
        source_url: plan.source_urls[0] || 'https://modeldial.com/subscriptions',
        token_source_url: 'https://modeldial.com/subscriptions',
        usage_source_url: p.source_url || null,
        dollar_basis: derivedApi != null
          ? (isDeepSeek1017 ? 'derived_deepseek_reference_mix' : 'derived_same_model_core_blend')
          : 'token_only',
        token_basis: 'modeldial_multimodel_table',
        token_bound: 'estimate',
        evidence_type: 'multimodel_table',
        source_note: 'ModelDial subscriptions — multi-model provider section',
        calc_active: 1,
        calc_eligible: 1,
        calc_historical: 0,
        calc_period: 'month',
        calc_work_time: 0,
        work_time_supported: 0,
        recommendation_supported: 0,
        in_catalog: 1,
        is_current: 1,
        in_calculator: plan.in_calculator && modelKey ? 1 : 0,
        raw_json: JSON.stringify(rawForNote),
      };
      subscriptionRows.push(row);

      // DeepSeek V4.1 Flash 1214 mirror lane: same plan, same measured Token quota as 1017,
      // but evaluated with the newer 1214 benchmark scores and the 1214 API-price reference mix.
      if (isDeepSeek1017 && plan.in_calculator) {
        const mirrorNote = {
          source_section: grp.raw_group,
          plan_name: p.plan_name,
          cells: rr.cells,
          token_note_zh: '由同套餐 DeepSeek V4.1 Flash 1017 实测 Token 额度镜像估算；按 DeepSeek 1214 直连价（输入 $0.15 / 输出 $0.60 / 缓存读 $0.003 每百万）与参考编码负载（93% 缓存读、6.7% 未缓存输入、0.3% 输出）折算 API 等值，混合约 $0.01464/M。官方并未单独承诺 1214 的套餐 Token 额度。',
          sample_note_zh: '镜像 lane：同套餐 DeepSeek V4.1 Flash 1017 的 ModelDial 实测 Token 额度；页面原值：' + (rr.cells || []).join(' / '),
        };
        subscriptionRows.push({
          ...row,
          record_id: `mm1214-${p.plan_key}-${slug(rr.model_name) || 'deepseek'}`,
          model_name_zh: 'DeepSeek V4.1 Flash 1214',
          model_name_en: 'DeepSeek V4.1 Flash 1214',
          model_key: 'deepseek-v4.1-flash-1214',
          monthly_api_equivalent_usd: num(rr.monthly_tokens) != null ? rr.monthly_tokens * DEEPSEEK_BLEND_PER_TOKEN : null,
          dollar_basis: 'derived_deepseek_reference_mix',
          evidence_type: 'mirrored_quota_estimate',
          raw_json: JSON.stringify(mirrorNote),
        });
      }
    }
  }
}

// ---- Extra model coverage for multi-model plans (OpenCode Go, Cline, Command Code, OpenDesign, SCNet) ----
// Appends only missing model lanes; the measured ModelDial lanes remain untouched.
for (const block of (modelCoverageData.plans || [])) {
  const plan = planMap.get(block.plan_key);
  if (!plan) continue;
  const existing = new Set(subscriptionRows.filter((r) => r.plan_key === block.plan_key && r.model_key).map((r) => r.model_key));
  for (const m of (block.models || [])) {
    if (!m.model_key || existing.has(m.model_key)) continue;
    const row = {
      record_id: `mc-${block.plan_key}-${slug(m.model_key)}`,
      plan_key: block.plan_key,
      group_name: plan.group_name,
      provider_code: plan.provider_code,
      raw_plan_label: plan.plan_name,
      plan_label_zh: plan.plan_name,
      plan_label_en: plan.plan_name,
      model_name_zh: m.model_name,
      model_name_en: m.model_name,
      model_key: m.model_key,
      monthly_price: plan.monthly_price,
      currency: plan.currency,
      monthly_subscription_usd: plan.monthly_subscription_usd,
      monthly_api_equivalent_usd: m.monthly_api_usd,
      monthly_tokens: m.monthly_tokens,
      weekly_tokens: null,
      weekly_tokens_high: null,
      weekly_api_equivalent_usd: null,
      five_hour_tokens: null,
      five_hour_api_equivalent_usd: null,
      record_status: 'current',
      archive: 0,
      conflict: 0,
      kind: 'estimate',
      source_date: modelCoverageData.updated || '2026-12-18',
      checked_at: null,
      api_prices_checked_at: null,
      source_url: (plan.source_urls && plan.source_urls[0]) || block.source_url || null,
      token_source_url: m.source_url || block.source_url || null,
      usage_source_url: m.source_url || block.source_url || null,
      dollar_basis: `model_coverage_${m.quota_basis || 'estimate'}`,
      token_basis: m.quota_basis || 'model_coverage_estimate',
      token_bound: 'estimate',
      evidence_type: 'model_coverage_supplement',
      source_note: m.source_note || 'Multi-model plan coverage supplement (estimate).',
      calc_active: 1,
      calc_eligible: 1,
      calc_historical: 0,
      calc_period: 'month',
      calc_work_time: 0,
      work_time_supported: 0,
      recommendation_supported: 0,
      in_catalog: 1,
      is_current: 1,
      in_calculator: plan.in_calculator && m.model_key ? 1 : 0,
      raw_json: JSON.stringify({
        source_section: 'model_coverage_extra',
        plan_key: block.plan_key,
        model_key: m.model_key,
        api_blend_usd_per_m: m.api_blend_usd_per_m,
        quota_basis: m.quota_basis,
        source_url: m.source_url || block.source_url,
        source_note: m.source_note,
      }),
    };
    subscriptionRows.push(row);
    existing.add(m.model_key);
  }
  if ((block.models || []).length) plan.quota_estimate = 1;
}

// ---- New official plans: synthetic single-lane rows from official usage data ----
for (const it of (newPlanData.items || [])) {
  const c = it.catalog;
  const lane = it.lane;
  if (!c || !lane) continue;
  const plan = planMap.get(c.plan_key);
  if (!plan) throw new Error('missing new plan ' + c.plan_key);
  const rawForNote = {
    source_section: 'official-new-plans',
    plan_name: it.plan_name,
    quota_note: it.quota_note,
    model_note: '以 ' + lane.model_name + ' 作为套餐评分代理；官方可用模型以应用/官方页为准。',
    token_note_zh: lane.token_basis === 'official_tokens'
      ? '官方 Token Plan 月度 Tokens。'
      : (lane.token_basis === 'official_credits_to_tokens_estimate'
        ? '官方按 Credits 计量；Token 按官方 Kimi-K2.6 示例 60,000 Credits≈3,500万 Tokens 折算（约 583.33 Tokens/Credit），不同模型倍率不同，属估算。'
        : '仅应用内使用的官方积分/次数/用量折算估算：用官方加油包/积分包或订阅价作价值估值，再按参考 Token 价 $0.20/M 归一化；不是官方 Token 承诺。'),
    sample_note_zh: '来源：' + it.source_url,
  };
  const row = {
    record_id: `new-${c.plan_key}-${slug(lane.model_name) || lane.model_key}`,
    plan_key: c.plan_key,
    group_name: plan.group_name,
    provider_code: c.provider_code,
    raw_plan_label: it.plan_name,
    plan_label_zh: it.plan_name,
    plan_label_en: it.plan_name,
    model_name_zh: lane.model_name,
    model_name_en: lane.model_name,
    model_key: lane.model_key,
    monthly_price: plan.monthly_price,
    currency: plan.currency,
    monthly_subscription_usd: plan.monthly_subscription_usd,
    monthly_api_equivalent_usd: lane.monthly_api_usd,
    monthly_tokens: lane.monthly_tokens,
    weekly_tokens: null,
    weekly_tokens_high: null,
    weekly_api_equivalent_usd: null,
    five_hour_tokens: null,
    five_hour_api_equivalent_usd: null,
    record_status: 'current',
    archive: 0,
    conflict: 0,
    kind: 'estimate',
    source_date: it.verified_at || '2026-12-18',
    checked_at: null,
    api_prices_checked_at: null,
    source_url: it.source_url,
    token_source_url: it.source_url,
    usage_source_url: it.source_url,
    dollar_basis: lane.dollar_basis,
    token_basis: lane.token_basis,
    token_bound: 'estimate',
    evidence_type: 'official_new_plan_estimate',
    source_note: '官方套餐页/公告（新增套餐）',
    calc_active: 1,
    calc_eligible: 1,
    calc_historical: 0,
    calc_period: 'month',
    calc_work_time: 0,
    work_time_supported: 0,
    recommendation_supported: 0,
    in_catalog: 1,
    is_current: 1,
    in_calculator: plan.in_calculator ? 1 : 0,
    app_only: plan.app_only ? 1 : 0,
    quota_estimate: plan.quota_estimate ? 1 : 0,
    raw_json: JSON.stringify(rawForNote),
  };
  subscriptionRows.push(row);
}

// Quantified official-catalog items (the former 23 official-only plans): one synthetic lane each.
for (const it of (extraPlanData.items || [])) {
  const c = it.catalog;
  const lane = it.lane;
  if (!c || !lane || c.in_calculator !== true) continue;
  const plan = planMap.get(c.plan_key);
  if (!plan) throw new Error('missing quantified official plan ' + c.plan_key);
  const rawForNote = {
    source_section: 'official-catalog-quantified',
    plan_name: it.plan_name,
    quota_note: it.quota_note,
    token_note_zh: lane.token_basis,
    sample_note_zh: '来源：' + it.source_url + '；' + (it.price_note || ''),
  };
  subscriptionRows.push({
    record_id: `quant-${c.plan_key}-${slug(lane.model_name) || lane.model_key}`,
    plan_key: c.plan_key, group_name: c.group_name, provider_code: c.provider_code,
    raw_plan_label: it.plan_name, plan_label_zh: it.plan_name, plan_label_en: it.plan_name,
    model_name_zh: lane.model_name, model_name_en: lane.model_name, model_key: lane.model_key,
    monthly_price: plan.monthly_price, currency: plan.currency,
    monthly_subscription_usd: plan.monthly_subscription_usd,
    monthly_api_equivalent_usd: lane.monthly_api_usd, monthly_tokens: lane.monthly_tokens,
    weekly_tokens: null, weekly_tokens_high: null, weekly_api_equivalent_usd: null,
    five_hour_tokens: null, five_hour_api_equivalent_usd: null,
    record_status: 'current', archive: 0, conflict: 0, kind: 'estimate',
    source_date: it.verified_at || '2026-12-18', checked_at: null, api_prices_checked_at: null,
    source_url: it.source_url, token_source_url: it.source_url, usage_source_url: it.source_url,
    dollar_basis: lane.dollar_basis, token_basis: lane.token_basis, token_bound: 'estimate',
    evidence_type: 'official_catalog_quantified_estimate', source_note: '官方目录套餐补足量化（2026-12-18）',
    calc_active: 1, calc_eligible: 1, calc_historical: 0, calc_period: 'month', calc_work_time: 0,
    work_time_supported: 0, recommendation_supported: 0, in_catalog: 1, is_current: 1,
    in_calculator: plan.in_calculator ? 1 : 0, app_only: plan.app_only ? 1 : 0,
    quota_estimate: plan.quota_estimate ? 1 : 0, raw_json: JSON.stringify(rawForNote),
  });
}

// Mark retiring model lanes (official notice: Kimi K3 / K3-256K leave Kimi Code Plan 2026-12-18 20:00 UTC+8).
for (const r of subscriptionRows) {
  r.retiring = 0;
  if (r.in_catalog && r.plan_key.startsWith('kimi-') && ['K3', 'K3-256K'].includes(r.model_name_zh)) r.retiring = 1;
}

// Make sure historical plans aggregate consistently (and don't inherit nulls from first row only).
for (const row of subscriptionRows) {
  if (row.in_catalog) continue;
  const plan = planMap.get(row.plan_key);
  if (!plan) continue;
  if (plan.monthly_price == null && row.monthly_price != null) plan.monthly_price = row.monthly_price;
  if (plan.currency == null && row.currency != null) plan.currency = row.currency;
  if (plan.monthly_subscription_usd == null && row.monthly_subscription_usd != null) plan.monthly_subscription_usd = row.monthly_subscription_usd;
  if (row.source_url && !plan.source_urls.includes(row.source_url)) plan.source_urls.push(row.source_url);
  if (row.source_date && (!plan.latest_source_date || row.source_date > plan.latest_source_date)) plan.latest_source_date = row.source_date;
  if (row.record_status === 'current') plan.status = 'reference';
}

// ---- Plan terms pass: promo markers, billing cycles, native CNY price ----
const PROMO_RULES = {
  OpenAI: ['none', '官方定价页未见新用户首购折扣。'],
  Claude: ['none', '官方定价页未见新用户首购折扣；用量 credits 另计。'],
  Google: ['none', '官方定价页未见新订阅折扣。'],
  GLM: ['has', '中国/国际：连续包季 8 折、连续包年 7 折；非高峰用量按 5 折计费（GLM-5.3-Flash 另有 11-24 至 12-24 限时再 5 折）。'],
  Kimi: ['has', '中国年付 ¥948/¥1,908/¥6,708/¥13,428（约省 2 个月）；K3 与 K3-256K 将于 2026-12-18 20:00 下线。'],
  MiMo: ['has', '首购 88 折、年付 88 折、夜间 0.8×（官方活动，具体以结算页为准）。'],
  Step: ['has', '中国：连续包季 ¥269/¥539/¥1,129、连续包年 ¥936/¥1,860/¥4,266；国际站季/年价见 supplement 文档。'],
  MiniMax: ['has', '年付按 10 个月计价（买 10 送 2）；Scale 仅周限额。'],
  WorkBuddy: ['has', '连续包月较单次月付约省 50%，年付约省 60%；活动赠送积分以官方页面为准。'],
  阿里云百炼: ['unknown', '官方 Token Plan 页未见新客首购折扣；夜间用量有 4–5 折活动（以官方规则为准）。'],
  火山方舟: ['has', '连续包季 9.7 折（¥116.4/¥582），连续包年 9.5 折（¥456/¥2,280）；活动期至 2028-05-19，仅首个订阅周期；新用户另有平台券以活动页为准。'],
  'GitHub Copilot': ['none', '官方 plans 文档未见新客首购折扣。'],
  'Factory Droid': ['unknown', '官方定价页未见统一新客折扣记录（Plus/Max 以页面内嵌价格为准）。'],
  Devin: ['none', '官方定价页未见新客首购折扣。'],
  Kiro: ['none', '官方定价页未见新客首购折扣。'],
  OpenCode: ['unknown', '未核验到官方新客折扣记录。'],
  'Command Code': ['unknown', '未核验到官方新客折扣记录。'],
  Cline: ['unknown', '未核验到官方新客折扣记录。'],
  OpenDesign: ['unknown', '未核验到官方新客折扣记录。'],
  Ollama: ['unknown', '未核验到官方新客折扣记录。'],
};

const EXTRA_BILLING = {
  'xsub-plus': [[12, 'year', 80]], 'xsub-premium': [[12, 'year', 300]],
  'xsub-super': [[12, 'year', 1000]], 'xsub-ultra': [[12, 'year', 2000]],
  'glm-cn-lite': [[3, 'quarter', 283.2], [12, 'year', 991.2]],
  'glm-cn-pro': [[3, 'quarter', 1291.2], [12, 'year', 4519.2]],
  'glm-cn-max': [[3, 'quarter', 2587.2], [12, 'year', 9055.2]],
  'glm-intl-lite': [[3, 'quarter', 43.2], [12, 'year', 151.2]],
  'glm-intl-pro': [[3, 'quarter', 192], [12, 'year', 672]],
  'glm-intl-max': [[3, 'quarter', 403.2], [12, 'year', 1411.2]],
  'kimi-plus': [[12, 'year', 948]], 'kimi-pro': [[12, 'year', 1908]],
  'kimi-max': [[12, 'year', 6708]], 'kimi-ultra': [[12, 'year', 13428]],
  'mimo-cn-lite': [[12, 'year', 411.84]], 'mimo-cn-standard': [[12, 'year', 1045.44]],
  'mimo-cn-pro': [[12, 'year', 3474.24]], 'mimo-cn-max': [[12, 'year', 6959.04]],
  'mimo-intl-lite': [[12, 'year', 63.36]], 'mimo-intl-standard': [[12, 'year', 168.96]],
  'mimo-intl-pro': [[12, 'year', 528]], 'mimo-intl-max': [[12, 'year', 1056]],
  'step-cn-plus': [[3, 'quarter', 269], [12, 'year', 936]],
  'step-cn-pro': [[3, 'quarter', 539], [12, 'year', 1860]],
  'step-cn-max': [[3, 'quarter', 1129], [12, 'year', 4266]],
  'minimax-cn-go': [[12, 'year', 490]], 'minimax-cn-explore': [[12, 'year', 1190]],
  'minimax-cn-build': [[12, 'year', 4690]], 'minimax-cn-scale': [[12, 'year', 12990]],
  'minimax-intl-go': [[12, 'year', 220]], 'minimax-intl-explore': [[12, 'year', 550]],
  'minimax-intl-build': [[12, 'year', 1320]],
  'workbuddy-standard': [[12, 'year', 672]], 'workbuddy-advanced': [[12, 'year', 1344]],
  'workbuddy-flagship': [[12, 'year', 6720]],
  'volcengine-coding-lite': [[3, 'quarter', 120], [12, 'year', 456]],
  'volcengine-coding-pro': [[3, 'quarter', 600], [12, 'year', 2280]],
};

for (const plan of planMap.values()) {
  if (!plan.is_catalog) {
    plan.billing_options = plan.billing_options || [];
    plan.promo_flag = plan.promo_flag || 'unknown';
    plan.promo_note = plan.promo_note || '';
    plan.cny_monthly_price = plan.currency === 'CNY'
      ? plan.monthly_price
      : (plan.monthly_subscription_usd != null ? round(plan.monthly_subscription_usd * FX_CNY_PER_USD, 2) : null);
    continue;
  }
  if (plan.tier !== 'official') {
    let flag, note;
    if (plan.group_name === 'Cursor / Grok') {
      if (plan.provider_code === 'xai') {
        flag = 'has';
        note = '年付 $80/$300/$1,000/$2,000（对比月付 $8/$30/$100/$200，约省 17%）；年付折扣适用于新订阅。';
      } else {
        flag = 'none';
        note = '旧版 Cursor 仅对存量用户有效，不面向新客；不适用新订阅优惠。';
      }
    } else if (plan.group_name === 'Grok') {
      flag = 'none';
      note = '旧订阅仅对存量保留，不适用新客优惠；新客请选 Cursor / Grok 下的 X Subscription 四档。';
    } else {
      const rule = PROMO_RULES[plan.group_name];
      flag = rule ? rule[0] : 'unknown';
      note = rule ? rule[1] : '未核验到官方新订阅优惠记录。';
    }
    plan.promo_flag = flag;
    plan.promo_note = note;

    const nativeCurrency = plan.currency === 'CNY' ? 'CNY' : 'USD';
    const monthlyNative = nativeCurrency === 'CNY' ? plan.monthly_price : plan.monthly_subscription_usd;
    const impliedRate = nativeCurrency === 'CNY' && plan.monthly_price > 0 && plan.monthly_subscription_usd > 0
      ? plan.monthly_subscription_usd / plan.monthly_price : null;
    const cycles = [{ months: 1, period: 'month', price: monthlyNative }];
    for (const [months, period, price] of (EXTRA_BILLING[plan.plan_key] || [])) cycles.push({ months, period, price });
    plan.billing_options = cycles.map((b) => normalizeBillingCycle(b, nativeCurrency, impliedRate));
  }
  plan.billing_options = plan.billing_options || [];
  plan.cny_monthly_price = plan.currency === 'CNY'
    ? plan.monthly_price
    : round(plan.monthly_subscription_usd * FX_CNY_PER_USD, 2);
}

const plans = [...planMap.values()].map((p) => ({
  ...p,
  source_urls_json: JSON.stringify(p.source_urls || []),
  source_urls: undefined,
  billing_options_json: JSON.stringify(p.billing_options || []),
}));

// Validate curated catalogue: every plan has rows and a unique (plan, model_name) set.
const catalogPlans = plans.filter((p) => p.is_catalog).sort((a, b) => a.catalog_order - b.catalog_order);
const planRowCounts = {};
for (const r of subscriptionRows) if (r.in_catalog) planRowCounts[r.plan_key] = (planRowCounts[r.plan_key] || 0) + 1;
for (const p of catalogPlans) {
  if (p.tier !== 'official' && !planRowCounts[p.plan_key]) throw new Error(`catalog plan ${p.plan_key} has no quota rows`);
  if (p.monthly_subscription_usd == null) throw new Error(`catalog plan ${p.plan_key} has no USD price`);
}
const officialTierCount = catalogPlans.filter((p) => p.tier === 'official').length;
const officialOnlyCount = catalogPlans.filter((p) => p.official_only).length;
const newPlanCount = catalogPlans.filter((p) => p.source_table === 'official-new').length;
if (catalogPlans.length !== 72 + officialTierCount) throw new Error(`curated catalog mismatch: measured 72 + official ${officialTierCount}, got ${catalogPlans.length}`);
if (newPlanCount !== 27) throw new Error(`new official plans expected 27 tiers, got ${newPlanCount}`);

// Mark rows used by the calculator: catalogue plan + specific model + a positive monthly token quota.
// API equivalent may be null for Token-only extended plans (e.g. DeepSeek 1017 plans).
const laneRows = subscriptionRows.filter((r) => r.in_catalog && r.model_key && r.monthly_tokens > 0 && r.monthly_subscription_usd > 0);
for (const r of laneRows) {
  const p = planMap.get(r.plan_key);
  r.in_calculator = p && p.in_calculator ? 1 : 0;
}

/* ------------------------------------------------------------------ */
/* 5. Calculator lanes (plan × model)                                 */
/* ------------------------------------------------------------------ */
const scoreByModel = new Map(benchmarkModels.map((m) => [m.model_key, m.best_scores]));
const lanes = [];
for (const r of laneRows) {
  const plan = planMap.get(r.plan_key);
  const scores = scoreByModel.get(r.model_key) || {};
  const bm = benchmarkModelByKey.get(r.model_key) || null;
  const rawRow = JSON.parse(r.raw_json);
  const apiRef = bm ? {
    canonical_model_id: bm.models_dev_canonical_id,
    input: bm.api_direct_input ?? bm.api_cheapest_input,
    output: bm.api_direct_output ?? bm.api_cheapest_input_output,
    cache_read: bm.api_direct_cache_read,
    cache_write: bm.api_direct_cache_write,
    context_limit: bm.api_context_limit,
    provider: bm.api_direct_provider_id || bm.api_cheapest_input_provider,
  } : { canonical_model_id: null, input: null, output: null, cache_read: null, cache_write: null, context_limit: null, provider: null };
  lanes.push({
    lane_id: `${r.plan_key}__${slug(r.model_name_en) || r.model_key}`,
    plan_key: r.plan_key,
    plan_name: plan.plan_name,
    group_name: plan.group_name,
    provider_code: plan.provider_code,
    region: plan.region,
    plan_order: plan.catalog_order,
    tier: plan.tier || 'core',
    legacy: plan.legacy ? 1 : 0,
    retiring: r.retiring ? 1 : 0,
    in_calculator: r.in_calculator ? 1 : 0,
    app_only: plan.app_only ? 1 : 0,
    quota_estimate: (plan.quota_estimate || r.quota_estimate) ? 1 : 0,
    quota_basis: r.token_basis || null,
    quota_note: plan.quota_note || '',
    api_derived: (r.dollar_basis === 'derived_same_model_core_blend' || r.dollar_basis === 'derived_deepseek_reference_mix') ? 1 : 0,
    api_basis: r.dollar_basis || null,
    model_key: r.model_key,
    model_name: r.model_name_en || r.model_name_zh,
    price_usd: r.monthly_subscription_usd,
    native_price: r.monthly_price,
    currency: r.currency,
    monthly_api_usd: r.monthly_api_equivalent_usd,
    monthly_tokens: r.monthly_tokens,
    weekly_tokens: r.weekly_tokens,
    five_hour_tokens: r.five_hour_tokens,
    scores,
    plan_note: plan.price_note || '',
    plan_promo_flag: plan.promo_flag || 'unknown',
    plan_promo_note: plan.promo_note || '',
    api_ref: apiRef,
    evidence: {
      record_id: r.record_id,
      source_date: r.source_date,
      checked_at: r.checked_at,
      source_url: r.source_url,
      token_source_url: r.token_source_url,
      usage_source_url: r.usage_source_url,
      token_basis: r.token_basis,
      dollar_basis: r.dollar_basis,
      kind: r.kind,
      token_note_zh: rawRow.token_note_zh ?? null,
      source_note_zh: rawRow.sample_note_zh ?? null,
    },
  });
}

// check duplicate lane ids
const seenLane = new Set();
for (const l of lanes) {
  let id = l.lane_id, n = 2;
  while (seenLane.has(id)) id = `${l.lane_id}_${n++}`;
  seenLane.add(id);
  l.lane_id = id;
}

/* ------------------------------------------------------------------ */
/* 6. Sources + dataset                                               */
/* ------------------------------------------------------------------ */
const sources = [
  {
    slug: 'models.dev', name: 'models.dev', publisher: 'sst / models.dev community',
    url: 'https://models.dev/api.json', homepage: 'https://models.dev/',
    license: 'Open-source dataset (see github.com/sst/models.dev); attribution retained',
    fetched_at: manifestBySlug['models_dev_api.json']?.fetched_at || fetchedAt,
    sha256: manifestBySlug['models_dev_api.json']?.sha256 || null,
    notes: '330 providers, 10,184 provider-model offers; API prices in USD per 1M tokens.',
  },
  {
    slug: 'modeldial', name: 'ModelDial', publisher: 'ModelDial',
    url: 'https://modeldial.com/', homepage: 'https://modeldial.com/',
    license: 'CC BY 4.0 (published Radar / benchmark data, per modeldial.com/data-license)',
    fetched_at: manifestBySlug['modeldial_overview.json']?.fetched_at || fetchedAt,
    sha256: manifestBySlug['modeldial_overview.json']?.sha256 || null,
    notes: 'Coding v3 five-axis scores, autonomous execution, writing, anti-hallucination, harness ranking, subscription quota measurements, OpenAPI v1 legacy feeds.',
  },
  {
    slug: 'reference.modeldial.com', name: 'ModelDial Reference Feeds', publisher: 'ModelDial',
    url: 'https://reference.modeldial.com/',
    homepage: 'https://modeldial.com/leaderboard/coding',
    license: 'CC BY 4.0 (published benchmark data)',
    fetched_at: manifestBySlug['modeldial_writing.json']?.fetched_at || fetchedAt,
    sha256: manifestBySlug['modeldial_writing.json']?.sha256 || null,
    notes: 'Current writing, anti-hallucination and autonomous-execution snapshots (2026-12-14).',
  },
  {
    slug: 'official-supplement-west', name: 'Official pricing pages — Western providers', publisher: 'OpenAI / Anthropic / Google / xAI / GitHub / Devin / Factory / Kiro / Warp',
    url: 'docs/supplement-west.md', homepage: 'https://modeldial.com/subscriptions',
    license: 'Public vendor pricing and help pages; quoted for research with source links',
    fetched_at: new Date().toISOString(), sha256: null,
    notes: '79 official pricing entries collected 2026-12-17; used for latest price/quota cross-checks.',
  },
  {
    slug: 'official-supplement-cn', name: 'Official pricing pages — Chinese providers', publisher: 'Zhipu / Moonshot / MiniMax / StepFun / Xiaomi / Alibaba / Tencent / WorkBuddy',
    url: 'docs/supplement-cn.md', homepage: 'https://modeldial.com/subscriptions',
    license: 'Public vendor pricing and help pages; quoted for research with source links',
    fetched_at: new Date().toISOString(), sha256: null,
    notes: '131 official pricing entries collected 2026-12-17; used for latest price/quota cross-checks.',
  },
  {
    slug: 'official-supplement-extra', name: 'Official extra plan catalogue', publisher: 'Trae / Qoder / 豆包工作伙伴 / WorkBuddy / Cursor / 火山方舟',
    url: 'docs/supplement-extra.md', homepage: 'https://modeldial.com/subscriptions',
    license: 'Public vendor pricing and help pages; quoted for research with source links',
    fetched_at: new Date().toISOString(), sha256: null,
    notes: '23 official-only plans (Trae CN/INTL, Qoder CN/Global, 豆包工作伙伴, WorkBuddy INTL, Cursor legacy) collected 2026-12-17; no Token-level quota, kept out of the optimizer.',
  },
  {
    slug: 'official-supplement-new', name: 'Official new plans 2026-12-18', publisher: 'Xiaomi / Baidu / Meituan / SenseTime / iFlytek / JD Cloud / Huawei Cloud / SCNet',
    url: 'docs/supplement-new.md', homepage: 'https://modeldial.com/subscriptions',
    license: 'Public vendor pricing and help pages; quoted for research with source links',
    fetched_at: new Date().toISOString(), sha256: null,
    notes: '10 product families, 27 tiers: MiMo Desktop, DuMate, CatPaw, Raccoon, Loomy, JoyCode, CodeArts, MaaS Token Plan, SCNet Token Plan, OfficeAce. 19 app-only tiers; 8 MaaS/SCNet API tiers. App-only quotas are normalized estimates, not official token promises.',
  },
];

const datasetMeta = {
  name: 'AI Subscription & API Price Atlas',
  version: '1.0.0',
  built_at: fetchedAt,
  data_as_of: {
    models_dev_fetched_at: manifestBySlug['models_dev_api.json']?.fetched_at || null,
    modeldial_overview_published_at: overview.snapshot?.published_at || null,
    modeldial_writing_published_at: writing.published_at || null,
    modeldial_anti_hallucination_published_at: anti.published_at || null,
    modeldial_autonomous_execution_published_at: autoExec.published_at || null,
    modeldial_harness_updated_at: harness.updatedAt || null,
    modeldial_subscriptions_page_updated: '2026-12-12',
  },
  counts: {
    api_providers: apiProviders.length,
    api_offers: apiOffers.length,
    api_canonical_models: canonicalModels.length,
    api_price_tiers: priceTiers.length,
    benchmark_models: benchmarkModels.length,
    benchmark_configs: uniqueConfigs.length,
    model_scores: modelScores.length,
    harnesses: harnessRows.length,
    catalog_plans: catalogPlans.length,
    core_plans: catalogPlans.filter((p) => p.tier === 'core').length,
    extended_plans: catalogPlans.filter((p) => p.tier === 'extended').length,
    measured_plans: catalogPlans.filter((p) => p.tier !== 'official').length,
    official_only_plans: officialOnlyCount,
    quantified_official_plans: catalogPlans.filter((p) => p.source_table === 'official-catalog' && p.in_calculator).length,
    new_official_plans: newPlanCount,
    app_only_plans: catalogPlans.filter((p) => p.app_only).length,
    app_only_lanes: lanes.filter((l) => l.app_only).length,
    quota_estimate_lanes: lanes.filter((l) => l.quota_estimate).length,
    legacy_plans: catalogPlans.filter((p) => p.legacy).length,
    retiring_lanes: lanes.filter((l) => l.retiring).length,
    promo_has: catalogPlans.filter((p) => p.promo_flag === 'has').length,
    promo_none: catalogPlans.filter((p) => p.promo_flag === 'none').length,
    promo_unknown: catalogPlans.filter((p) => p.promo_flag === 'unknown').length,
    deepseek_1214_lanes: lanes.filter((l) => l.model_key === 'deepseek-v4.1-flash-1214').length,
    deepseek_1017_lanes: lanes.filter((l) => l.model_key === 'deepseek-flash').length,
    token_api_lanes: lanes.filter((l) => l.monthly_api_usd != null).length,
    all_plans: plans.length,
    subscription_rows: subscriptionRows.length,
    catalog_quota_rows: laneRows.length,
    calculator_lanes: lanes.length,
    eval_profiles: evalProfiles.length,
  },
  weights: {
    coding_v3: { backend: 25, frontend: 20, autonomy: 25, aesthetic: 15, maintainability: 15 },
    anti_hallucination: anti.weights || null,
  },
  notes: [
    'AI 套餐额度均为 ModelDial 公布的实测/估算值（API 等值、Token 折算），不是账单；套餐实际共享池、限频与地区规则以官方为准。',
    'models.dev 为第三方汇总的 API 标价；具体计费以供应商账单为准。',
    'ModelDial 当前编程能力榜 v3 综合分使用 25/20/25/15/15 权重；overview.json 内另有旧 qualityScores 政策（30/15/25/15/15），本项目采用当前榜单 v3 的 overall_score。',
    '72 个实测套餐 = 41 个主力套餐矩阵 + 31 个多模型平台扩展套餐（后者为服务端渲染 HTML，不在内嵌 JS 数组中）；另有 23 个官方目录套餐（Trae、Qoder、豆包工作伙伴、WorkBuddy 国际版、Cursor 旧版）仅作价格/优惠/时长展示，因官方只公布 Credits 或免费版倍数，无法与 Token/API 等值统一，不进入优化器。',
    '扩展套餐 Grok 4.7 / Claude Opus 5.5 的 API 等值按同模型主力套餐混合单价中位数推算；DeepSeek V4.1 Flash 1017 与镜像的 1214 lane 按 DeepSeek 直连 1214 标价与参考编码负载（93% 缓存读、6.7% 未缓存输入、0.3% 输出，混合约 $0.01464/M tokens）折算 API 等值；1214 的套餐 Token 额度是 1017 实测额度的镜像估算，非官方单独承诺。',
    '旧 SuperGrok 三档（$30/$100/$300）标记为 legacy，默认不参与优化；新客在售为 The X Subscription Plus/Premium/Super/Ultra（$8/$30/$100/$200），UI 分组名为 Cursor / Grok；旧版 Cursor Pro/Pro+/Ultra 仅作 legacy 目录。Kimi K3/K3-256K 因官方 2026-12-18 20:00 下线公告标记 retiring，默认不参与优化。',
    '阿里云百炼 Token Plan Pro 采用官方 2026-11-09 最新价 ¥312/月（ModelDial 页面仍显示旧价 $74.33）；WorkBuddy CN 与火山方舟改用人民币原生月费并保留美元参考价。',
    '默认展示汇率为 1 USD = 7.10 CNY（仅用于全人民币/全美元换算，可调）；套餐订阅时长支持 1/3/6/12/24 个月，按官方季付/年付总额优先计算，缺失时按月度价格累加。',
  ],
};

const dataset = {
  meta: datasetMeta,
  sources,
  work_types: workTypes,
  plans,
  subscription_rows: subscriptionRows,
  model_scores: modelScores,
  benchmark_models: benchmarkModels,
  benchmark_configs: uniqueConfigs.map((c) => ({ ...c, raw: undefined })),
  harnesses: harnessRows,
  harness_axes: harness.axes || [],
  eval_profiles: evalProfiles,
  // Heavy API tables are exported as separate NDJSON by build_db / build_exports to keep this JSON manageable.
  api_providers: apiProviders,
  api_canonical_models: canonicalModels,
};
fs.writeFileSync(path.join(OUT, 'dataset.json'), JSON.stringify(dataset));

// Dedicated full API tables as NDJSON (stream-friendly, easy to import)
fs.writeFileSync(path.join(OUT, 'api_offers.ndjson'), apiOffers.map((o) => JSON.stringify(o)).join('\n'));
fs.writeFileSync(path.join(OUT, 'api_price_tiers.ndjson'), priceTiers.map((o) => JSON.stringify(o)).join('\n'));
fs.writeFileSync(path.join(OUT, 'api_canonical_models.ndjson'), canonicalModels.map((o) => JSON.stringify(o)).join('\n'));
fs.writeFileSync(path.join(OUT, 'api_providers.ndjson'), apiProviders.map((o) => JSON.stringify(o)).join('\n'));

// Compact payload for the browser calculator / explorer
const calculatorData = {
  meta: {
    ...datasetMeta,
    generated_at: fetchedAt,
  },
  work_types: workTypes,
  own_standard: ownStandardData,
  plans: catalogPlans.map((p) => ({
    plan_key: p.plan_key, group_name: p.group_name, provider_code: p.provider_code,
    plan_name: p.plan_name, region: p.region, monthly_price: p.monthly_price,
    currency: p.currency, monthly_subscription_usd: p.monthly_subscription_usd,
    monthly_price_usd: p.monthly_subscription_usd, cny_monthly_price: p.cny_monthly_price,
    recommended: p.recommended,
    note: p.note || p.price_note || '', price_note: p.price_note || '', catalog_order: p.catalog_order,
    tier: p.tier || 'core', legacy: p.legacy ? 1 : 0, legacy_note: p.legacy_note || null,
    in_calculator: p.in_calculator ? 1 : 0, source_table: p.source_table || 'core',
    official_only: p.official_only ? 1 : 0,
    app_only: p.app_only ? 1 : 0,
    quota_estimate: p.quota_estimate ? 1 : 0,
    promo_flag: p.promo_flag || 'unknown', promo_note: p.promo_note || '',
    billing_options: p.billing_options || [],
    quota_note: p.quota_note || '',
    latest_source_date: p.latest_source_date, source_urls: JSON.parse(p.source_urls_json),
  })),
  lanes,
  benchmark_models: benchmarkModels.map((m) => ({
    model_key: m.model_key, display_name: m.display_name,
    models_dev_canonical_id: m.models_dev_canonical_id,
    api_direct_input: m.api_direct_input, api_direct_output: m.api_direct_output,
    api_direct_cache_read: m.api_direct_cache_read, api_direct_cache_write: m.api_direct_cache_write,
    api_context_limit: m.api_context_limit, api_output_limit: m.api_output_limit,
    api_offer_count: m.api_offer_count,
    best_scores: m.best_scores,
    scoring: m.scoring,
    models_dev_name: m.models_dev_name,
  })),
  history: {
    plans_count: plans.length,
    subscription_rows: subscriptionRows.length,
    historical_rows: subscriptionRows.filter((r) => r.record_status !== 'current').length,
  },
};
fs.writeFileSync(path.join(OUT, 'calculator_data.json'), JSON.stringify(calculatorData));

console.log('Dataset built:', JSON.stringify(datasetMeta.counts, null, 2));
console.log('Catalog plans:', catalogPlans.map((p) => `${p.plan_key}:$${p.monthly_subscription_usd} (${p.currency} ${p.monthly_price})`).join(' | '));
console.log('Lanes:', lanes.length, 'unique models in lanes:', new Set(lanes.map((l) => l.model_key)).size);
console.log('Unmapped catalog models:', uniq(subscriptionRows.filter((r) => r.in_catalog && !r.model_key).map((r) => r.model_name_zh)));
