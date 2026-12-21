# 数据字典 · `db/ai_pricing.db`

快照构建：2026-12-17（UTC）。SQLite 版本由 Node 24 内置 `node:sqlite` 生成，`PRAGMA integrity_check = ok`。

数据库共 **19 张表 + 2 个视图**：

| 分层 | 表 |
| --- | --- |
| 元信息 / 溯源 | `meta`, `sources`, `raw_documents` |
| API 行情（models.dev） | `api_providers`, `api_offers`, `api_price_tiers`, `canonical_models`, `benchmark_models` |
| 评测（ModelDial） | `work_types`, `model_scores`, `benchmark_configs`, `harnesses`, `harness_axes`, `harness_axis_scores`, `eval_profiles` |
| 套餐 / 额度（ModelDial + 官方价） | `plans`, `subscription_rows`, `calculator_lanes`, `supplement_plans` |
| 视图 | `v_plan_model_scores`, `v_api_offers_labeled` |

行数见 `README.md`；以下只列语义重要的字段。所有 JSON 文本字段均以 `_json` 结尾。

---

## 1. 元信息与溯源

### `meta`
`key TEXT PRIMARY KEY, value TEXT` — 当前键：`dataset_name`, `dataset_version`, `built_at`, `source_data_as_of`, `counts`, `notes`, `weights`, `schema_version`。

### `sources`
| 列 | 含义 |
| --- | --- |
| `slug` | 数据源标识（`models.dev`, `modeldial`, `reference.modeldial.com`, `official-supplement-west`, `official-supplement-cn`） |
| `name`, `publisher` | 来源名称 / 发布者 |
| `url`, `homepage` | 机器接口 / 人类入口 |
| `license` | 许可或引用说明（ModelDial 数据 CC BY 4.0；models.dev 开源仓库条款；官方定价页公开引用） |
| `fetched_at`, `sha256` | 抓取时间、原始响应摘要 |
| `notes` | 覆盖内容说明 |

### `raw_documents`
`id, slug UNIQUE, source_slug, url, kind, fetched_at, sha256, bytes, content_type, body` — **26 份**原始响应/抽取结果，原样保存（含 models.dev 全量 JSON、overview、写作/抗幻觉/自主执行/ Harness、OpenAPI、订阅页 HTML、两个 chunk、内嵌数据提取、扩展平台解析、官方合并等）。`body` 未压缩；用于审计与离线复现。

---

## 2. API 行情（models.dev）

### `api_providers` (330)
`provider_id` (PK), `name`, `api_base`, `doc_url`, `npm`, `env_json`（所需环境变量名，不含值）, `model_count`。

### `api_offers` (10,184; PK = `provider_id, model_id`)
一行 = 一个供应商对某个模型的报价。

> 运行时“在线更新”会用 models.dev 实时 JSON 覆盖页面内存中的 `DATA.api_offers` 与 benchmark 直连 API 价（不写数据库、不改订阅额度）；数据库仍保留构建快照。详见 `docs/LIVE_DATA.md`。

| 分组 | 列 | 说明 |
| --- | --- | --- |
| 身份 | `provider_id`, `model_id`, `canonical_model_id` | `canonical_model_id` 为规范模型 ID；缺失时回退 `provider/model` |
| 名称 | `name`, `description`, `family` | 供应商展示名、描述、家族 |
| 时间 | `release_date`, `last_updated`, `knowledge_cutoff` | ISO 日期 |
| 能力 | `attachment`, `reasoning`, `reasoning_options_json`, `tool_call`, `interleaved_json`, `structured_output`, `temperature`, `open_weights` | 布尔/TEXT JSON；推理选项保留 `[{type:"effort",values:[…]}]` 等原结构 |
| 模态 | `modalities_input_json`, `modalities_output_json` | 如 `["text","image","pdf"]` |
| 限制 | `limit_context`, `limit_input`, `limit_output` | tokens |
| 价格 | `cost_input`, `cost_output`, `cost_cache_read`, `cost_cache_write`, `cost_reasoning`, `cost_input_audio`, `cost_output_audio` | USD / 1M tokens；未知为 NULL |
| 阶梯/长上下文 | `cost_tiers_json`, `cost_context_over_200k_json` | 原样 JSON；阶梯同时展开到 `api_price_tiers` |
| 生命周期 | `status`, `type`, `experimental` | `status`: beta/deprecated/alpha；`type`: chat/embedding/image/…；`experimental` 原对象（JSON 文本） |
| 溯源 | `provider_obj_json`, `raw_json`, `api_base`, `provider_doc_url`, `provider_name` | 原始模型对象（含 models.dev 内嵌 provider 覆盖） |

索引：`canonical_model_id`, `status`, `(cost_input, cost_output)`。

### `api_price_tiers` (1,147; PK = `provider_id, model_id, tier_index`)
`tier_type`（如 `context`）、`tier_size`（触发上下文 tokens）、`cost_input/output/cache_read/cache_write`、`raw_json`。

### `canonical_models` (1,571; PK = `canonical_model_id`)
按规范模型聚合：
`name, lab, family, description, reasoning, reasoning_options_json, tool_call, attachment, structured_output, temperature, modalities_input_json, modalities_output_json, open_weights, knowledge_cutoff, release_date, last_updated, limit_context, limit_output, context_max, output_max, offer_count, provider_count, priced_offer_count, price_input_min/max, price_output_min/max, direct_provider_id, direct_model_id, direct_input, direct_output, direct_cache_read, direct_cache_write, direct_context, direct_limit_output`。

- 代表性元数据：优先直连厂商（`lab` 同名 provider）的完全匹配报价，否则取非 deprecated 报价；区间字段为全报价最小/最大值。
- 注意：`limit_context` 是代表报价值，`context_max` 才是所有报价最大值。

### `benchmark_models` (70; PK = `model_key`)
| 列 | 说明 |
| --- | --- |
| `model_key` | 评测/套餐统一模型键（如 `claude-opus-5.5`, `minimax-m4`, `kimi-k3.1-pro`… 实际 `k3.1-pro`） |
| `display_name` | 展示名（取评测行中最长的名称） |
| `aliases_json` | 合并前原始评测 ID / 别名数组 |
| `models_dev_canonical_id`, `models_dev_name` | 映射到 models.dev 规范模型 |
| `api_direct_provider_id`, `api_direct_input/output/cache_read/cache_write`, `api_context_limit`, `api_output_limit` | 直连报价摘要 |
| `api_offer_count`, `api_cheapest_input_provider`, `api_cheapest_input`, `api_cheapest_input_output` | 报价数 / 最低输入价报价 |
| `best_scores_json` | `{work_type: score}` 每工作类型最高分缓存 |

### 视图 `v_api_offers_labeled`
`api_offers` 全部列 + `provider_name_clean`（来自 `api_providers.name`，避免内嵌 `provider` 字段覆盖）。

---

## 3. 评测（ModelDial）

### `work_types` (9; PK = `work_type`)
`work_type, name_zh, name_en, group_name, board, field, scale_max, description, source_url`。

| work_type | 中文 | board | 取值字段 |
| --- | --- | --- | --- |
| `coding_overall` | 编程综合 | coding | 当前 v3 `overall_score` |
| `backend` | 后端工程 | coding | `backend_score` |
| `frontend` | 前端工程 | coding | `frontend_score` |
| `autonomy` | 自主交付 | coding | `mainline_closure_score` |
| `aesthetic` | 视觉审美 | coding | `aesthetic_score` |
| `maintainability` | 可维护性 | coding | `maintainability_score` |
| `writing` | 文本写作 | writing | `summary.score` |
| `anti_hallucination` | 抗幻觉 | anti-hallucination | `score` |
| `autonomous_execution` | 自主执行 | autonomous-execution | `summary.score` |

**当前编程榜 v3 权重**：后端 25% + 前端 20% + 自主交付 25% + 视觉审美 15% + 可维护性 15%。旧 `qualityScores`（知识轴 30/15/25/15/15）不用于本项目分数，保留在 `raw_documents` 的 `modeldial_overview.json` 中。

### `model_scores` (545; PK = `model_key, work_type`)
每模型×工作类型取**已发布成绩中的最高分**（排除 `hiddenModelIds`）：
`score, board, record_id, configuration_id, effort, connection, display_name, published_at, source_url`。
`effort` 为该最高分对应的思考档位；`record_id` 指向 `benchmark_configs`。

### `benchmark_configs` (361; PK = `record_id`)
全部评测配置原始行，**不因隐藏/未采用而删除**：
`board, configuration_id, model_key, raw_model_id, display_name, effort, connection, hidden, scores_json, raw_json, published_at, source_url`。
- board 分布：coding 152、writing 46、anti-hallucination 43、autonomous-execution 120。
- `raw_json` 保留原始 row（percentile/subaxes/cases 等未展开内容）。

### `harnesses` (25), `harness_axes` (8), `harness_axis_scores` (200)
- `harness_axes`: `axis_key, name_zh, name_en, weight, description_json`（软件工程、系统运维、数据分析、科研与仿真、安全攻防、推理规划、办公交付、多媒体处理）。
- `harnesses`: `harness_id, name, rank, score, scores_json, missing_source_weight_percent, logo, raw_json`。
- `harness_axis_scores`: `(harness_id, axis_key)` → `score`。
- **口径**：Harness 榜衡量工具链，不是基础模型能力；不进入组合的智能分。

### `eval_profiles` (25; PK = `profile_id`)
来自订阅页内嵌的 25 个工作负载费用画像：
`group_name, model_id, task, effort, api_dollars, duration_ms, sample_count, duration_basis, evidence_hash, call_set_hash, result_id, source_snapshot_hash, raw_json`。用于参考 API 费用/耗时，不参与核心搜索。

---

## 4. 套餐 / 额度

### `plans` (211; PK = `plan_key`)
| 列 | 说明 |
| --- | --- |
| `plan_key` | 稳定短键；目录用（如 `openai-plus`、`claude-ultra`、`xsub-plus`、`aliyun-token-pro`），历史用 `hist-*` |
| `group_name`, `provider_code` | 展示分组 / 厂商标识 |
| `raw_plan_label` | ModelDial 原始 plan 名称（如 `Max 20x · Oct 2026`, `Lite · China`） |
| `plan_name` | 页面展示名（如 `Ultra`, `国内 · Lite`） |
| `region` | `GLOBAL` / `CN` / `INTL` / 历史 NULL |
| `note`, `price_note` | 口径/官方变更备注 |
| `recommended` | ModelDial 页面“推荐”标记（1/0） |
| `catalog_order` | 目录顺序；扩展套餐从 100 起 |
| `is_catalog` | 是否 122 个目录套餐之一（72 实测 + 23 已量化官方目录 + 27 新收录官方档位）；历史/旧额度为 0 |
| `tier` | `core`（41 主力）/ `extended`（31 多模型扩展）/ `official`（50 = 23 已量化官方目录 + 27 新收录） |
| `legacy` | 1 = 旧订阅（旧 SuperGrok 三档 + 旧版 Cursor 三档，共 6 个） |
| `legacy_note` | 旧订阅说明（如有） |
| `in_calculator` | 是否允许参与优化；122 个目录套餐现全部为 1（应用内 42 条由 `app_only` 开关控制；Ollama Team 已纳入但标团队共享） |
| `app_only` | 1 = 仅应用内使用（原 23 个官方目录 + 新收录 19 档，共 42 档）；推荐时需勾选应用内套餐开关 |
| `quota_estimate` | 1 = 额度为归一化/推算估算（当前 182 条 lane：42 个应用内 + 4 条 SCNet 原有 + 多模型覆盖补齐 128 + 相关计划估算；MaaS 官方 Tokens） |
| `source_table` | `core` / `multimodel` / `official-catalog` / `official-new` |
| `monthly_price`, `currency` | 币种原价（USD 或 CNY）；WorkBuddy CN/阿里云/火山为原生 CNY |
| `monthly_subscription_usd` | 美元等值月费（CN 套餐用 ModelDial 的换算率；Aliyun Pro 按官方 ¥312 折算） |
| `cny_monthly_price` | 人民币月费（CN 原生套餐为官方价，USD 套餐按构建时 7.10 换算；页面 USD 套餐在 CNY 模式下按实时汇率重算） |
| `promo_flag` | `has` 有优惠 / `none` 未见新订阅优惠 / `unknown` 待核实 |
| `promo_note` | 优惠说明（首月、季/年付折扣、活动期限等） |
| `billing_options_json` | 周期选项数组：`[{months, period, native_price, native_currency, price_usd, cny_price, label}]`；计算器据此取订阅期最低总价 |
| `official_only` | 1 = 官方目录无 Token 量化、仅展示；当前为 0（原 23 个官方目录已全部补量化并纳入计算） |
| `quota_note` | 官方目录的额度口径说明（Credits / 免费版倍数 / Dollar Usage） |
| `status` | 目录套餐 `current`；历史为 `historical` 或 `reference` |
| `latest_source_date` | 该套餐行最新来源日期（通常 2026-12-12） |
| `source_urls_json` | 来源 URL 数组（官方页优先，含 ModelDial 订阅页） |
| `raw_plan_keys_json` | 原始 `group|plan` 列表（历史聚合用，可空 `[]`） |

### `subscription_rows` (484; PK = `record_id`)
全部套餐×模型额度行：主力 251 + 扩展 39 + DeepSeek 1214 镜像 15 + 新收录 27 + 官方目录补量化 23 + 团队/镜像 1 + 多模型覆盖补齐 128 = 484；其中目录套餐 349 行、历史/其他 135 行。

| 分组 | 列 |
| --- | --- |
| 身份 | `record_id`, `plan_key`, `group_name`, `provider_code`, `raw_plan_label`, `plan_label_zh/en`, `model_name_zh/en`, `model_key` |
| 价格 | `monthly_price`, `currency`, `monthly_subscription_usd` |
| 额度 | `monthly_api_equivalent_usd`, `monthly_tokens`, `weekly_tokens`, `weekly_tokens_high`, `weekly_api_equivalent_usd`, `five_hour_tokens`, `five_hour_api_equivalent_usd` |
| 证据 | `record_status` (`current/historical`), `archive`, `conflict`, `kind`, `source_date`, `checked_at`, `api_prices_checked_at`, `source_url`, `token_source_url`, `usage_source_url`, `dollar_basis`, `token_basis`, `token_bound`, `evidence_type`, `source_note` |
| 计算器标记 | `calc_active`, `calc_eligible`, `calc_historical`, `calc_period`, `calc_work_time`, `work_time_supported`, `recommendation_supported`, `in_catalog`, `is_current`, `in_calculator`, `retiring` |
| 原样 | `raw_json` |

- `model_key` 为与 `benchmark_models` 对齐的键；`混合模型` / 未映射模型为 NULL。
- 扩展套餐行的 `monthly_api_equivalent_usd`：Grok 4.7 / Claude Opus 5.5 按同模型主力行 `API$/token` 中位数推算（`dollar_basis = derived_same_model_core_blend`）；DeepSeek V4.1 Flash 1017 与 1214 按 DeepSeek 1214 直连价与参考编码负载折算（`dollar_basis = derived_deepseek_reference_mix`，约 $0.01464/M tokens）。
- 1214 镜像行（`record_id = mm1214-*`、`evidence_type = mirrored_quota_estimate`）由同套餐 1017 实测 Token 额度复制，仅模型名/评分/API 等值换成 1214；官方并未单独承诺 1214 额度。
- Kimi K3 / K3-256K 的目录行 `retiring = 1`（2026-12-18 20:00 下线）。

### `calculator_lanes` (349; PK = `lane_id`)
为搜索器准备的可计算 lane（来自目录行，含未评分/仅 Token/旧订阅/下线/团队标记）。

| 列 | 说明 |
| --- | --- |
| `lane_id` | `<plan_key>__<model_slug>`；如 `claude-pro__opus-5-5` |
| `plan_key`, `plan_name`, `group_name`, `provider_code`, `region`, `plan_order` | 套餐信息快照 |
| `tier`, `legacy`, `retiring`, `in_calculator` | 过滤标记；默认排除 `legacy=1`, `retiring=1`, `in_calculator=0`, `app_only=1` |
| `app_only`, `quota_estimate`, `quota_basis`, `quota_note` | 应用内套餐标记 / 额度估算标记 / 估算依据 / 官方额度说明 |
| `api_derived` | 1 = API 等值为推导值（同模型核心混合或 DeepSeek 参考负载） |
| `api_basis` | 推导依据：`derived_same_model_core_blend` / `derived_deepseek_reference_mix` / `token_only` |
| `plan_promo_flag`, `plan_promo_note` | 套餐优惠标记与说明快照 |
| `model_key`, `model_name` | 评测键 / 展示名 |
| `price_usd`, `native_price`, `currency` | 月费美元等值 / 原价 / 原币种 |
| `monthly_api_usd` | 月 API 等值（NULL = 仅 Token） |
| `monthly_tokens`, `weekly_tokens`, `five_hour_tokens` | Token 估算 |
| `scores_json` | 各工作类型能力分（`{}` = 未评分，如 Composer 2.5） |
| `api_ref_json` | 对应 models.dev 直连参考：`canonical_model_id, input, output, cache_read, cache_write, context_limit, provider` |
| `evidence_json`, `evidence_record_id`, `plan_note` | 证据链：token_note_zh、source_note_zh、来源 URL、记录 ID |

**重要过滤语义（页面实际使用）**：
- 默认候选 = `in_calculator = 1 AND legacy = 0 AND retiring = 0 AND app_only = 0`（296 条：292 条有评分 + 4 条 Composer 未评分）；打开应用内套餐开关后为 335 条（多 39 条在役应用内；另有 3 条 Cursor 旧版与应用内/旧订阅重叠）。
- API 口径只保留 `monthly_api_usd IS NOT NULL`（默认在役 292 条）；Token 口径只要求 `monthly_tokens > 0`（296 条）。
- 349 条总 lane = 296 默认在役 + 42 应用内（含 3 条旧 Cursor）+ 8 条 retiring（Kimi K3/K3-256K）+ 6 条旧订阅（旧 SuperGrok 3 + Cursor 3，与应用内重叠 3）+ Ollama Team（2 条，已纳入）等；多模型覆盖补齐 128 条（`evidence.record_id = mc-*`）。
- 原 23 个 official-only 官方目录套餐已全部补成 lane（`official_only=0`、`in_calculator=1`、`app_only=1`、`quota_estimate=1`）；Ollama Team 也补入 2 条 lane（1017/1214，897 亿 Token/月，团队共享）。
- **单套餐内多模型**不新增数据库表：前端/核心按当前工作类型、所选模型与权重在运行时合成 lane（`buildMixLanes`），`mix.models` 只出现在计算结果与 `calculator_data` 的使用上下文；数据库仍保存单模型 lane。单模型用量 = 份额 × 单模型全量额度，共享池不重复相加。
- **套餐组合 + API 补足 Token 额度**也不新增表：核心计算 `token_api_price = total_api_usd / total_tokens`、`api_gap_cost = max(0, tokenRequired×1e8 − total_tokens) × token_api_price`；`apiBudgetAll=false` 时 `api_adjustment = api_gap_cost`、`effective_cost = total_cost + api_adjustment`（非负，不折算超出部分）；`apiBudgetAll=true` 时 `api_adjustment = budget − total_cost`、`effective_cost = budget`（仍要求缺口可在剩余预算内补足）。结果附加 `api_topup / api_budget_all / token_only / api_included / token_required / token_shortfall_tokens / api_gap_cost / api_adjustment / effective_cost`。`apiTopup=false`（默认）沿用原套餐组合口径；`apiTopup=true` 时 Token 需求不先作为可行性筛选，订阅费与净成本都 ≤ 预算才可行，`best_cost` 按净成本排序；`best_token_cost` 为兼容镜像。
- 新增 `data/supplement/official_plans_new.json`（27 条，10 个产品族；19 条 `app_only`，8 条 MaaS/SCNet）作为构建输入；`build_dataset.mjs` 生成 `official-new` 目录与对应 lane。

### `supplement_plans` (233; PK = `supplement_id`)
官方定价核验明细（79 海外 + 131 中国 + 23 官方目录；含月/季/年付、legacy、低置信度变体）：
`provider, plan_name, region, price, currency, billing_period, price_note, models_json, quota_note, features_json, status, source_url, source_type, verified_at, confidence, raw_json`。

- `price` 为对应 `billing_period` 的一次性应付总额；`price_note` 给折合月价 / 促销。
- `source_type`: `official` / `media` / `community`；`confidence`: high/medium/low。
- 页面展示的 107 条 = `supplement_merged.json` 中当前月付标准价去重后的展示集；完整 233 条在数据库与 supplement JSON 中（含 `official_plans_extra.json` 的 23 条）。

### 视图 `v_plan_model_scores`
`calculator_lanes` 与 `model_scores` 按 `model_key` 展开：
`lane_id, plan_key, plan_name, group_name, region, model_key, model_name, price_usd, native_price, currency, monthly_api_usd, monthly_tokens, work_type, score, effort, connection`。

---

## 5. 身份映射与口径

- **评测模型键**：合并同一模型的别名（如 `anthropic/claude-fable-5.2` ↔ `claude-fable-5-2` → `claude-fable-5.2`；`MiniMax-M78` → `minimax-m4`；`mimo-v2-6-flash` → `mimo-v2.6-flash`；`gemini-3.8-flash-high` → `gemini-3.8-flash`）。
- **套餐模型名 → 评测键**：`SUB_MODEL_KEY`（`scripts/build_dataset.mjs`）硬映射；未命中的营销名（如 `混合模型`、`Composer 2.5`）不进入智能优化。
- **`deepseek-flash`** = 评测中的 “DeepSeek V4.1 Flash (1017)”，映射到 models.dev `deepseek/deepseek-v4.1-flash-1017`；`deepseek-v4.1-flash-1214` 是另一版本，不可混用。
- **扩展套餐的 API 等值**：Grok 4.7 = 0.4043 USD/M 混合单价；Claude Opus 5.5 = 0.4089 USD/M（同模型主力行中位数）→ 只用于将扩展 Token 额度折算到 API 口径，并在 lane 上标记 `api_derived=1`。
- **Anthropic Ultra**：`claude-ultra` 的原始行 plan 为 `Max 20x · Oct 2026`；官方公告更名，未生成重复档。
- **xAI**：`xai-*` 旧 SuperGrok 三档 `legacy=1`；`xsub-*` 是官方新 The X Subscription 四档，来自扩展表。
- **阿里云百炼**：`aliyun-token-pro` 价格已用官方 2026-11-09 的 ¥312 按同一汇率折算为 46.47 USD；其额度仍是 ModelDial 的旧 Token 实测（519 亿），**额度与最新官方 Credits 规则可能已不同步**，页面已备注。

---

## 6. 常用查询示例

```sql
-- 1) 查询某个工作类型的前 10 模型
SELECT m.display_name, m.models_dev_canonical_id, s.score, s.effort, s.connection
FROM model_scores s JOIN benchmark_models m USING (model_key)
WHERE s.work_type = 'coding_overall' ORDER BY s.score DESC LIMIT 10;

-- 2) 某模型在所有套餐里的月额度与每美元额度
SELECT plan_name, price_usd, monthly_api_usd, monthly_tokens,
       monthly_api_usd / price_usd AS api_per_dollar
FROM calculator_lanes
WHERE model_key = 'gpt-6.3-astra' AND in_calculator = 1
ORDER BY api_per_dollar DESC;

-- 3) 当前可计算套餐的额度范围（带旧订阅/下线标记）
SELECT p.plan_key, p.plan_name, p.tier, p.legacy,
       MAX(l.monthly_api_usd) AS best_api_usd,
       MAX(l.monthly_tokens) AS best_tokens
FROM plans p JOIN calculator_lanes l USING (plan_key)
WHERE p.is_catalog = 1
GROUP BY p.plan_key ORDER BY p.tier, p.catalog_order;

-- 4) 某模型在 models.dev 的报价分布
SELECT provider_name, cost_input, cost_output, limit_context, status
FROM api_offers
WHERE canonical_model_id = 'openai/gpt-6.3-astra'
ORDER BY cost_input;

-- 5) 官方补充价里多少钱以上/含年付的套餐
SELECT provider, plan_name, region, price, currency, billing_period, status, confidence
FROM supplement_plans
WHERE provider LIKE '%Kimi%' AND status = 'current'
ORDER BY billing_period, price;

-- 6) 原始证据审计
SELECT slug, url, bytes, sha256 FROM raw_documents ORDER BY slug;
```

更多关于计算逻辑与假设，见 [`METHODOLOGY.md`](METHODOLOGY.md)。
