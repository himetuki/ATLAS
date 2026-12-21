#!/usr/bin/env node
/**
 * Author the official extra plan catalogue (Trae, Qoder, Doubao Work, WorkBuddy INTL,
 * Cursor legacy). Compiled from the official pages fetched on 2026-12-17; see
 * docs/supplement-extra.md for the source table.
 *
 * Output: data/supplement/official_plans_extra.json
 * Each item is both a supplement_plans row and a catalog definition (`catalog`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'supplement', 'official_plans_extra.json');
const items = [];
const notes = [];
const add = (x) => items.push(x);

function billing(months, period, price) { return { months, period, price }; }

// ---------------- Trae (CN) ----------------
const traeCn = [
  { key: 'trae-cn-lite', name: '国内 · Lite', price: 49, year: 490, quota: 2000, parallel: 2,
    promo: '连续包月 ¥45；限时首月 ¥39（仅付费新用户，次月恢复 ¥45）；年付 ¥490（折合 ¥40.8/月）。' },
  { key: 'trae-cn-pro', name: '国内 · Pro', price: 99, year: 990, quota: 4000, parallel: 10,
    promo: '连续包月 ¥89；限时首月 ¥69（仅付费新用户，次月恢复 ¥89）；年付 ¥990（折合 ¥82.5/月）。' },
  { key: 'trae-cn-pro-plus', name: '国内 · Pro+', price: 239, year: 2390, quota: 12000, parallel: 10,
    promo: '连续包月 ¥219；年付 ¥2390（折合 ¥199.2/月）。' },
  { key: 'trae-cn-ultra', name: '国内 · Ultra', price: 699, year: 6990, quota: 40000, parallel: 20,
    promo: '连续包月 ¥629；年付 ¥6990（折合 ¥582.5/月）。' },
];
for (const p of traeCn) add({
  id: p.key, provider: 'Trae', plan_name: `会员 ${p.key.split('-').slice(2).join(' ').toUpperCase()}（中国版）`, region: 'CN',
  price: p.price, currency: 'CNY', billing_period: 'month',
  price_note: `单月 ¥${p.price}；${p.promo}`,
  models: ['Seed 2.1 Turbo', 'Seed-Code', 'DeepSeek-V4.1', 'Kimi K3', 'GLM-5.3'],
  quota_note: `${p.quota.toLocaleString('en-US')} 积分/月；会员签到另得最多 3,000 积分；Seed 2.1 Turbo / Seed-Code 计费 2.5 折，DeepSeek-V4.1 闲时 5 折；云端任务 ${p.parallel} 并发。`,
  features: ['TRAE CN', `每月 ${p.quota.toLocaleString('en-US')} 积分`, p.parallel + ' 个云端任务并发', '高峰期优先响应'],
  status: 'current', source_url: 'https://docs.trae.cn/ide_plans-and-billing', source_type: 'official',
  verified_at: '2026-12-17', confidence: 'high',
  catalog: {
    plan_key: p.key, group_name: 'Trae', provider_code: 'trae', plan_name: p.name, region: 'CN', tier: 'official',
    monthly_price: p.price, currency: 'CNY',
    billing: [billing(1, 'month', p.price), billing(12, 'year', p.year)],
    promo_flag: 'has', promo_note: p.promo,
    quota_note: `官方积分制：${p.quota.toLocaleString('en-US')} 积分/月（另有签到积分与模型折扣）；无公开的 Token/API 等值，仅目录参考。`,
    note: 'TRAE CN 个人会员，积分制；官方未公布与 Token 的直接折算，不参与组合优化。',
  },
});

// ---------------- Trae (International) ----------------
const traeIntl = [
  { key: 'trae-intl-lite', name: '国际 · Lite', price: 8, year: 80, usage: 8 },
  { key: 'trae-intl-pro', name: '国际 · Pro', price: 20, year: 200, usage: 20 },
  { key: 'trae-intl-pro-plus', name: '国际 · Pro+', price: 60, year: 600, usage: 60 },
  { key: 'trae-intl-ultra', name: '国际 · Ultra', price: 200, year: 2000, usage: 200 },
];
for (const p of traeIntl) add({
  id: p.key, provider: 'Trae', plan_name: `${p.name.replace('国际 · ', '')}（International）`, region: 'INTL',
  price: p.price, currency: 'USD', billing_period: 'month',
  price_note: `连续包月 $${p.price}；年付 $${p.year}（折合 $${(p.year / 12).toFixed(1)}/月，约省 17%）。`,
  models: ['GPT-6.2 Sol', 'GPT-6.1 Terra', 'GPT-6 Astra', 'DeepSeek-V4.1', 'Kimi K3', 'Gemini 3.1 Pro', 'Grok 4.7'],
  quota_note: `Dollar Usage 额度 $${p.usage}/月（按模型 API 价扣减；套餐模型名单以官方为准）；超出后可开启 On-Demand Usage，按 $3 累计扣费。`,
  features: ['TRAE International', `$${p.usage} Dollar Usage / 月`, '年付折扣', '不支持接入其他工具'],
  status: 'current', source_url: 'https://docs.trae.ai/ide/new-plans-and-billing', source_type: 'official',
  verified_at: '2026-12-17', confidence: 'high',
  catalog: {
    plan_key: p.key, group_name: 'Trae', provider_code: 'trae', plan_name: p.name, region: 'INTL', tier: 'official',
    monthly_price: p.price, currency: 'USD',
    billing: [billing(1, 'month', p.price), billing(12, 'year', p.year)],
    promo_flag: 'has', promo_note: `年付 $${p.year}，折合 $${(p.year / 12).toFixed(1)}/月（相对月付约省 17%）。`,
    quota_note: `官方 Dollar Usage $${p.usage}/月，按模型 API 价扣减；未公布固定 Token 额度，仅目录参考。`,
    note: 'TRAE International；Dollar Usage 与月费等额，年付折扣已列；未纳入组合优化（无 Token 实测）。',
  },
});

// ---------------- Qoder CN ----------------
const qoderCn = [
  { key: 'qoder-cn-pro', name: '国内 · Pro', price: 59, credits: 2000 },
  { key: 'qoder-cn-pro-plus', name: '国内 · Pro+', price: 169, credits: 6000 },
];
for (const p of qoderCn) add({
  id: p.key, provider: 'Qoder', plan_name: `Qoder CN ${p.name.replace('国内 · ', '')}`, region: 'CN',
  price: p.price, currency: 'CNY', billing_period: 'month',
  price_note: `官方月付 ¥${p.price}；个人 prepaid 订阅。`,
  models: ['Qwen', 'GLM', 'DeepSeek', 'Kimi', 'Claude（以客户端为准）'],
  quota_note: `${p.credits.toLocaleString('en-US')} Credits/月；Qoder CN（All-in-One）个人版 Credits 可在 Desktop、JetBrains 插件、QoderWork、CLI、Mobile 间共享；当月有效不结转。`,
  features: ['Qoder CN（原通义灵码）', 'Quest / RepoWiki / Experts', '全产品 Credits 共享', '私人资源包 ¥40/1,000 Credits'],
  status: 'current', source_url: 'https://www.alibabacloud.com/help/en/lingma/billing-description', source_type: 'official',
  verified_at: '2026-12-17', confidence: 'high',
  catalog: {
    plan_key: p.key, group_name: 'Qoder', provider_code: 'qoder', plan_name: p.name, region: 'CN', tier: 'official',
    monthly_price: p.price, currency: 'CNY', billing: [billing(1, 'month', p.price)],
    promo_flag: 'none', promo_note: '官方计费页未见新客首购折扣；有一次性资源包（非订阅折扣）。',
    quota_note: `${p.credits.toLocaleString('en-US')} Credits/月（官方积分制）；无公开 Token/API 等值，仅目录参考。`,
    note: 'Qoder CN 个人版（原通义灵码）；按 Credits 计费；不参与组合优化（无 Token 实测）。',
  },
});

// ---------------- Qoder International ----------------
const qoderGlobal = [
  { key: 'qoder-global-lite', name: '国际 · Lite', price: 10, credits: 1000 },
  { key: 'qoder-global-pro', name: '国际 · Pro', price: 20, credits: 2000 },
  { key: 'qoder-global-pro-plus', name: '国际 · Pro+', price: 60, credits: 6000 },
  { key: 'qoder-global-ultra', name: '国际 · Ultra', price: 200, credits: 20000 },
];
for (const p of qoderGlobal) add({
  id: p.key, provider: 'Qoder', plan_name: `Qoder ${p.name.replace('国际 · ', '')}（International）`, region: 'GLOBAL',
  price: p.price, currency: 'USD', billing_period: 'month',
  price_note: `官方月付 $${p.price}；按自然月订阅。`,
  models: ['Claude', 'GPT', 'Gemini', 'Qwen（以客户端为准）'],
  quota_note: `${p.credits.toLocaleString('en-US')} Credits/月；当月有效不结转；超出可购买资源包。`,
  features: ['Qoder International', `${p.credits.toLocaleString('en-US')} Credits/月`, 'Full Qoder agent capabilities'],
  status: 'current', source_url: 'https://docs.qoder.com/account/pricing', source_type: 'official',
  verified_at: '2026-12-17', confidence: 'high',
  catalog: {
    plan_key: p.key, group_name: 'Qoder', provider_code: 'qoder', plan_name: p.name, region: 'GLOBAL', tier: 'official',
    monthly_price: p.price, currency: 'USD', billing: [billing(1, 'month', p.price)],
    promo_flag: 'none', promo_note: '官方定价页未见新客首购折扣。',
    quota_note: `${p.credits.toLocaleString('en-US')} Credits/月（官方积分制）；仅目录参考。`,
    note: 'Qoder International（海外版）；Credits 与 Qoder CN 不互通；不参与组合优化。',
  },
});

// ---------------- Doubao Work (豆包工作伙伴 / 豆包订阅) ----------------
const doubao = [
  { key: 'doubao-work-standard', name: '标准套餐', price: 68, mult: 5, custom: false },
  { key: 'doubao-work-plus', name: '加强套餐', price: 200, mult: 20, custom: true },
  { key: 'doubao-work-pro', name: '高级套餐', price: 500, mult: 50, custom: true },
];
for (const p of doubao) add({
  id: p.key, provider: '豆包工作伙伴', plan_name: `豆包订阅 · ${p.name}`, region: 'CN',
  price: p.price, currency: 'CNY', billing_period: 'month',
  price_note: `连续包月 ¥${p.price}/月；用于豆包工作伙伴（原飞书 aily）及套餐内其他 AI 功能。`,
  models: ['Doubao Seed 2.1 Pro', '豆包工作伙伴模型池', 'DeepSeek-V4.1 Flash', 'Kimi K3.1 Pro'],
  quota_note: `豆包免费版的 ${p.mult} 倍额度；按每次任务的实际产物、模型费用与工具调用扣减；${p.custom ? '支持自定义模型接入（模型费用另付）' : '不含自定义模型接入'}。`,
  features: ['豆包工作伙伴', '豆包订阅额度', p.custom ? '自定义模型接入' : '标准功能', '主动工作（按点扣费）'],
  status: 'current', source_url: 'https://aily.feishu.cn/hc/1u7kleqg_1cnvbb55', source_type: 'official',
  verified_at: '2026-12-17', confidence: 'high',
  catalog: {
    plan_key: p.key, group_name: '豆包工作', provider_code: 'doubao', plan_name: p.name, region: 'CN', tier: 'official',
    monthly_price: p.price, currency: 'CNY', billing: [billing(1, 'month', p.price)],
    promo_flag: 'none', promo_note: '官方计费页未见面向所有新用户的折扣；媒体报道在校学生认证后标准套餐可享 ¥38/月（需以官方认证页为准）。',
    quota_note: `豆包免费版 ${p.mult} 倍额度（官方相对倍数，不是 Token 数）；按任务实际消耗扣点，无公开 Token/API 折算；仅目录参考。`,
    note: '豆包工作伙伴（原飞书 aily）个人订阅；官方为“免费版倍数”额度，不参与组合优化。',
  },
});

// ---------------- WorkBuddy International ----------------
const wbIntl = [
  { key: 'workbuddy-intl-pro', name: '国际 · Pro', price: 10, year: 96, base: 1000, bonus: 1000, checkin: 50 },
  { key: 'workbuddy-intl-pro-plus', name: '国际 · Pro+', price: 25, year: 240, base: 2500, bonus: 3000, checkin: 100 },
  { key: 'workbuddy-intl-ultra', name: '国际 · Ultra', price: 100, year: 960, base: 10000, bonus: 15000, checkin: 200 },
];
for (const p of wbIntl) add({
  id: p.key, provider: 'WorkBuddy / CodeBuddy', plan_name: `${p.name.replace('国际 · ', '')}（International）`, region: 'INTL',
  price: p.price, currency: 'USD', billing_period: 'month',
  price_note: `连续包月 $${p.price}/月（单次月付 $${p.price * 2}/月）；年付 $${p.year}/年（折合 $${p.year / 12}/月）。`,
  models: ['GPT', 'Gemini', 'Grok', 'Claude', '全部模型（以客户端为准）'],
  quota_note: `基础 ${p.base.toLocaleString('en-US')} + 赠送 ${p.bonus.toLocaleString('en-US')} = ${(p.base + p.bonus).toLocaleString('en-US')} 积分/月（按赠送活动持续期间）；每日签到另得 ${p.checkin} 积分；积分当月有效不结转。`,
  features: ['WorkBuddy AI', `${(p.base + p.bonus).toLocaleString('en-US')} 积分/月`, '全模型访问', '每日签到积分'],
  status: 'current', source_url: 'https://www.workbuddy.ai/docs/workbuddy/pricing', source_type: 'official',
  verified_at: '2026-12-17', confidence: 'high',
  catalog: {
    plan_key: p.key, group_name: 'WorkBuddy', provider_code: 'workbuddy', plan_name: p.name, region: 'INTL', tier: 'official',
    monthly_price: p.price, currency: 'USD',
    billing: [billing(1, 'month', p.price), billing(12, 'year', p.year)],
    promo_flag: 'has', promo_note: `连续包月 $${p.price}（单次月付 $${p.price * 2}，省 50%）；年付 $${p.year}（折合 $${p.year / 12}/月，较单次月付省 60%）；赠送积分以活动持续为准。`,
    quota_note: `官方 Credits：${(p.base + p.bonus).toLocaleString('en-US')} 积分/月（基础 ${p.base.toLocaleString('en-US')} + 活动赠送 ${p.bonus.toLocaleString('en-US')}）+ 签到 ${p.checkin}/日；无公开 Token 折算，仅目录参考。`,
    note: 'WorkBuddy International；价格不含税；只列目录，不参与组合优化（无 Token 实测）。',
  },
});

// ---------------- Cursor legacy ----------------
const cursorLegacy = [
  { key: 'cursor-legacy-pro', name: '旧版 · Pro', price: 20 },
  { key: 'cursor-legacy-pro-plus', name: '旧版 · Pro+', price: 60 },
  { key: 'cursor-legacy-ultra', name: '旧版 · Ultra', price: 200 },
];
for (const p of cursorLegacy) add({
  id: p.key, provider: 'Cursor', plan_name: `Cursor ${p.name.replace('旧版 · ', '')} (legacy)`, region: 'GLOBAL',
  price: p.price, currency: 'USD', billing_period: 'month',
  price_note: `旧版 Cursor 计划 $${p.price}/月；仅对存量用户有效，新客户已并入 The X Subscription / Grok Build。`,
  models: ['Claude', 'GPT', 'Gemini', 'Grok（旧版 Cursor）'],
  quota_note: '旧版 Cursor 计划无公开的独立 Token/积分额度；仅保留目录参考，不参与组合优化。',
  features: ['Cursor legacy（存量）', '不面向新客户', '无独立量化额度'],
  status: 'legacy', source_url: 'https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans',
  source_type: 'official', verified_at: '2026-12-17', confidence: 'high',
  catalog: {
    plan_key: p.key, group_name: 'Cursor / Grok', provider_code: 'cursor', plan_name: p.name, region: 'GLOBAL', tier: 'official',
    monthly_price: p.price, currency: 'USD', billing: [billing(1, 'month', p.price)],
    promo_flag: 'none', promo_note: '旧版 Cursor 计划仅对存量用户有效，不面向新客；不适用新订阅优惠。',
    legacy: true, legacy_note: '旧版 Cursor（仅存量）；新客请选 Cursor / Grok 下的 X Subscription Plus / Premium / Super / Ultra。',
    quota_note: '旧版 Cursor 无公开的独立 Token/积分额度；仅目录参考。',
    note: 'Cursor 旧版计划（仅存量有效），新客户请使用 The X Subscription / Grok Build。',
  },
});

notes.push(
  'Trae 中国版：单月 ¥49/¥99/¥239/¥699，连续包月 ¥45/¥89/¥219/¥629，年付 ¥490/¥990/¥2390/¥6990；Lite/Pro 对付费新用户限时首月 ¥39/¥69。来源 docs.trae.cn/ide_plans-and-billing。',
  'Trae International：Lite $8 / Pro $20 / Pro+ $60 / Ultra $200 每月，年付 $80/$200/$600/$2,000；额度为 Dollar Usage，与月费等额。来源 docs.trae.ai/ide/new-plans-and-billing。',
  'Qoder CN：Pro ¥59/月（2,000 Credits）、Pro+ ¥169/月（6,000 Credits）；Qoder Global：Lite $10 / Pro $20 / Pro+ $60 / Ultra $200（1,000 / 2,000 / 6,000 / 20,000 Credits）。两区 Credits 不互通。',
  '豆包工作伙伴 / 豆包订阅：标准 ¥68/月（5×免费额度）、加强 ¥200/月（20×）、高级 ¥500/月（50×）；官方为免费版倍数，不是 Token 数。',
  'WorkBuddy International：Pro $10、Pro+ $25、Ultra $100（连续包月）；单次月付 $20/$50/$200；年付 $96/$240/$960；积分 2,000 / 5,500 / 25,000 每月（含活动赠送）。',
  'Cursor 旧 Hobby/Pro/Pro+/Ultra 仅对存量有效；新客并入 Cursor / Grok 的 The X Subscription；本目录纳入旧版 Pro/Pro+/Ultra 作为 legacy，不参与组合优化。'
);

// ---------------- Quantified official-catalogue lanes (2026-12-18) ----------------
// These 23 official-only plans are app-only, but are quantified so they can participate
// in the calculator after the "include app-only" switch is enabled. Values mirror
// docs/supplement-quant.md; keep the measured/estimated basis explicit.
const TRAE_CN_CREDITS = { 'trae-cn-lite': 2000, 'trae-cn-pro': 4000, 'trae-cn-pro-plus': 12000, 'trae-cn-ultra': 40000 };
const TRAE_INTL_USD = { 'trae-intl-lite': 8, 'trae-intl-pro': 20, 'trae-intl-pro-plus': 60, 'trae-intl-ultra': 200 };
const QODER_CREDITS = {
  'qoder-cn-pro': 2000, 'qoder-cn-pro-plus': 6000,
  'qoder-global-lite': 1000, 'qoder-global-pro': 2000, 'qoder-global-pro-plus': 6000, 'qoder-global-ultra': 20000,
};
const DOUBAO_POINTS = { 'doubao-work-standard': 340000, 'doubao-work-plus': 1360000, 'doubao-work-pro': 3400000 };
const WB_INTL_CREDITS = { 'workbuddy-intl-pro': 2000, 'workbuddy-intl-pro-plus': 5500, 'workbuddy-intl-ultra': 25000 };
const CURSOR_LEGACY_USD = { 'cursor-legacy-pro': 20, 'cursor-legacy-pro-plus': 60, 'cursor-legacy-ultra': 200 };
const GLM_BLEND = 0.4383;
const DS_BLEND = 0.01464;
const SONNET_BLEND = 0.4091;
const DOUBAO_TOKEN_PER_POINT = 99.4;
const DOUBAO_BLEND = 0.2833;

function quantLane(planKey) {
  if (TRAE_CN_CREDITS[planKey] != null) {
    const tokens = TRAE_CN_CREDITS[planKey] / 390 * 1e6;
    return {
      model_key: 'glm-5.3', model_name: 'GLM-5.3', monthly_tokens: tokens,
      monthly_api_usd: tokens * GLM_BLEND / 1e6,
      dollar_basis: 'derived_model_api_price_estimate',
      token_basis: 'TRAE 积分换算估算：GLM-5.3 忙时 0.39× → 390 积分/百万 Token（官方积分规则 + 公开实测）；API 等值按 GLM-5.3 混合价 $0.4383/M 估算。',
    };
  }
  if (TRAE_INTL_USD[planKey] != null) {
    const usd = TRAE_INTL_USD[planKey];
    return {
      model_key: 'glm-5.3', model_name: 'GLM-5.3', monthly_tokens: usd / GLM_BLEND * 1e6,
      monthly_api_usd: usd,
      dollar_basis: 'official_dollar_usage',
      token_basis: 'TRAE International 官方 Dollar Usage $' + usd + '/月；按 GLM-5.3 混合价 $0.4383/M 折算 Token（估算）。',
    };
  }
  if (QODER_CREDITS[planKey] != null) {
    const tokens = QODER_CREDITS[planKey] / 600 * 1e6;
    return {
      model_key: 'glm-5.3', model_name: 'GLM-5.3', monthly_tokens: tokens,
      monthly_api_usd: tokens * GLM_BLEND / 1e6,
      dollar_basis: 'derived_model_api_price_estimate',
      token_basis: 'Qoder Credits 换算估算：GLM-5.3 忙时 600 Credits/百万 Token（公开实测）；API 等值按 GLM-5.3 混合价 $0.4383/M 估算。',
    };
  }
  if (DOUBAO_POINTS[planKey] != null) {
    const tokens = DOUBAO_POINTS[planKey] * DOUBAO_TOKEN_PER_POINT;
    return {
      model_key: 'doubao-seed-2-1-pro-260915', model_name: 'Doubao Seed 2.1 Pro (260915)', monthly_tokens: tokens,
      monthly_api_usd: tokens * DOUBAO_BLEND / 1e6,
      dollar_basis: 'derived_model_api_price_estimate',
      token_basis: '豆包算力点换算估算：标准约 340,000 点/月（公开实测），约 99.4 Token/点；加强/高级按官方 20×/50× 倍数；API 等值按 $0.2833/M 估算。',
    };
  }
  if (WB_INTL_CREDITS[planKey] != null) {
    const tokens = WB_INTL_CREDITS[planKey] / 2000 * 32.1e8;
    return {
      model_key: 'deepseek-v4.1-flash-1214', model_name: 'DeepSeek V4.1 Flash 1214', monthly_tokens: tokens,
      monthly_api_usd: tokens * DS_BLEND / 1e6,
      dollar_basis: 'derived_deepseek_reference_mix',
      token_basis: 'WorkBuddy International Credits 按 WorkBuddy CN 2,000 积分档实测 32.1 亿 Token/月映射（估算）；API 等值按 DeepSeek 1214 参考混合价 $0.01464/M。',
    };
  }
  if (CURSOR_LEGACY_USD[planKey] != null) {
    const usd = CURSOR_LEGACY_USD[planKey];
    return {
      model_key: 'claude-sonnet-5.5', model_name: 'Claude Sonnet 5.5', monthly_tokens: usd / SONNET_BLEND * 1e6,
      monthly_api_usd: usd,
      dollar_basis: 'official_included_usage_estimate',
      token_basis: 'Cursor 旧版官方 included usage $' + usd + '/月；按 Claude Sonnet 5.5 混合价 $0.4091/M 折算 Token（旧版为请求制，近似）。',
    };
  }
  return null;
}

for (const it of items) {
  const lane = quantLane(it.id);
  if (!lane) continue;
  it.lane = lane;
  it.catalog.in_calculator = true;
  it.catalog.app_only = true;
  it.catalog.quota_estimate = true;
  it.catalog.note = '官方目录套餐已补足量化（估算 lane，app_only=1）；应用内使用，默认需勾选“推荐时计入只能应用内使用的套餐”；量化依据见 docs/supplement-quant.md。';
  it.catalog.quota_note = (it.catalog.quota_note || '').replace(/仅目录参考|不参与组合优化/g, '已补足量化估算（应用内使用）');
}

notes.push(
  '2026-12-18 补足量化：Trae CN/Intl（8）、Qoder CN/Global（6）、豆包工作（3）、WorkBuddy 国际（3）、Cursor 旧版（3）共 23 个官方目录套餐已补成估算 lane（in_calculator=1、app_only=1、quota_estimate=1）；积分/Dollar Usage/Credits/算力点→Token 依据见 docs/supplement-quant.md。'
);

const out = {
  collected_at: '2026-12-17',
  schema: 'mixed supplement + catalog entries',
  items,
  notes,
  catalog_count: items.filter((x) => x.catalog).length,
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ out: OUT, items: items.length, catalog: out.catalog_count, notes: notes.length }, null, 2));
