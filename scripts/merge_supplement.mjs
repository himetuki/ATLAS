#!/usr/bin/env node
/**
 * Merge the two official-price research snapshots into one file for the site + database.
 * Output: data/supplement/supplement_merged.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SUP = path.join(ROOT, 'data', 'supplement');
const west = JSON.parse(fs.readFileSync(path.join(SUP, 'official_plans_west.json'), 'utf8'));
const cn = JSON.parse(fs.readFileSync(path.join(SUP, 'official_plans_cn.json'), 'utf8'));
const all = [...(west.items || []), ...(cn.items || [])];

const providerOrder = [
  'OpenAI', 'Anthropic', 'Google', 'xAI', 'GitHub Copilot', 'Devin', 'Factory', 'Kiro', 'Warp',
  '智谱 GLM / Z.ai', 'Moonshot Kimi', 'MiniMax', '阶跃星辰 StepFun', '小米 MiMo',
  '阿里云百炼 / Qwen', '腾讯混元 / TokenHub', 'WorkBuddy / CodeBuddy',
];
const orderOf = (p) => { const i = providerOrder.indexOf(p); return i < 0 ? 99 : i; };

// Current, paid, standard monthly offers for display. Quarterly/yearly variants stay in the DB/raw JSON.
const seen = new Set();
const displayItems = all.filter((it) => {
  if (it.status !== 'current' || it.price == null || !(it.price > 0) || it.billing_period !== 'month') return false;
  if (it.provider === 'Cursor') return false; // identical The X Subscription plans listed again under Cursor
  return true;
}).filter((it) => {
  const key = [it.provider, it.plan_name, it.region || '', it.currency || '', it.price].join('|');
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
}).sort((a, b) => orderOf(a.provider) - orderOf(b.provider) || (a.region || '').localeCompare(b.region || '') || (a.price - b.price))
  .map((it) => ({
    provider: it.provider, plan_name: it.plan_name, region: it.region || null,
    price: it.price, currency: it.currency, billing_period: it.billing_period,
    price_note: it.price_note || '', quota_note: it.quota_note || '',
    models: it.models || [], features: it.features || [],
    status: it.status, source_url: it.source_url, source_type: it.source_type,
    verified_at: it.verified_at, confidence: it.confidence,
  }));

const notes = [
  '<b>Claude：</b>官方已把 Max 20x 更名为 <b>Ultra</b>（每周 10× Pro，$200/月，含 $200/月 API credits）；当前为 Pro $20 / Max $100 / Ultra $200，是同一档更名，不应把 Max 20x 与 Ultra 重复计费。',
  '<b>xAI / Cursor：</b>已合并为 <b>The X Subscription</b>，新客为 Plus $8 / Premium $30 / Super $100 / Ultra $200（Free 为 $0）；旧 SuperGrok 三档与旧 Cursor 计划只对存量保留。计算器把旧 SuperGrok 标为「旧订阅」并默认排除。',
  '<b>OpenAI：</b>Plus $20、Pro 100/200/500 = $100/$200/$500 均确认在售；另有 Go $8、Business $25/用户/月。三档 Pro 为 ChatGPT 与 Codex 共享的每周额度，无 5 小时限制。',
  '<b>Google：</b>AI Pro $19.99、AI Ultra 5x $99.99、AI Ultra 20x $199.99 与实测目录一致；另有 AI Plus $4.99。Antigravity 已改为共享配额、按 API 价扣减，非 Gemini 模型独立限额。',
  '<b>编程代理：</b>GitHub Copilot 新增 <b>Max $100</b>（Pro $10 / Pro+ $39 / Max $100 / Business $19/席 / Enterprise $39/席）；Factory Pro/Max、Devin Pro/Max、Kiro Pro/Pro+/Pro Max/Power 的官方价与页内多模型表一致。',
  '<b>阿里云百炼换代：</b>旧 Coding Plan 已退场（Lite 停售、Pro 限量）；新版 Token Plan 个人版 CN ¥39/¥79/¥139/¥312、INTL $6/$10/$18/$43（2026-11-09 额度上调、Pro 降价约 37%）。计算器已把扩展表里的 Token Plan Pro 更新为官方 ¥312 折算价（约 $46.47）。',
  '<b>Kimi：</b>中国区价格 ¥99/¥199/¥699/¥1399 与页面一致；官方公告 <b>K3 与 K3 256K 将于 2026-12-18 20:00（UTC+8）从 Kimi Code Plan 下线</b>，以后用 K3.1 Pro；计算器默认排除 K3 两条 lane。国际站为 $19/$39/$99/$199。',
  '<b>其他中国厂商：</b>StepFun 中国三档价格不变（¥99/¥199/¥399），但 Max 月额度从 40,000M 降为 20,000M，旧 Mini 停新购，国际为 $9.99/$29/$59；MiniMax 国际新增 <b>Scale $200</b>；MiMo 月额度升至 41亿/110亿/380亿/820亿 Credits；GLM 价格一致，季/年 8/7 折；腾讯混元、WorkBuddy/CodeBuddy 全量条目见 supplement 文档。',
];

const merged = {
  collected_at: '2026-12-17',
  total_items: all.length,
  items: displayItems,
  notes,
  stats: {
    west_items: (west.items || []).length,
    cn_items: (cn.items || []).length,
    current_items: all.filter((x) => x.status === 'current').length,
    legacy_items: all.filter((x) => x.status !== 'current').length,
    display_items: displayItems.length,
  },
  docs: ['docs/supplement-west.md', 'docs/supplement-cn.md'],
};
fs.writeFileSync(path.join(SUP, 'supplement_merged.json'), JSON.stringify(merged, null, 2));
console.log(JSON.stringify({ ...merged.stats, providers: [...new Set(displayItems.map((x) => x.provider))].length }, null, 2));
