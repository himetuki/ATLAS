# 聊天向 API 直购与免费渠道

本页记录 `S_i_api`、`S_i_free`、双币种原生 API 价格和免费渠道的实现口径。数据与实现只处理聊天向 API/免费卡片，不改变原有套餐组合 `CALC.search` 的额度、预算、组合与 API 补足计算。

## 1. 付费 API 卡

- 数据来源：`DATA.api_offers`（models.dev 快照）、`DATA.providers`、`DATA.calculator.benchmark_models`；
- 卡片唯一键：`provider_id::model_key`；一张卡只对应一个渠道、一个模型，不做模型组合；
- 模型范围：`state.params.selectedModels`（`null` 为全部，数组为允许的 `model_key`）；
- 价格模式：USD 模式直接使用 `api_offers` 的 USD 单价；CNY 模式必须匹配 `data/supplement/api_regional_prices.json` 的原生 CNY 条目，匹配不到不生成卡片，**不使用 fxRate 把 USD 价换成 CNY 价**；
- 0 价 API 不进入付费卡，免费来源单独在「免费渠道」tab；
- 同 `channel::model` 多个 `model_id` 变体只保留有效混合价最低的一条，保留 `offer_count`。

当前国区原生人民币价格簿覆盖 21 个 `渠道 × 模型` 组合（2026-12-26 核对）：

- DeepSeek 官方：DeepSeek-V4.1-Flash-1214（空闲价 1/4/0.02 元/百万 tokens）；
- 智谱 AI / 阿里云百炼 / 硅基流动：GLM-5.3、GLM-5.3-Flash、GLM-5.4；
- 阿里云百炼 / 月之暗面：Kimi-K3、Kimi-K3.1-Pro；
- 阿里云百炼 / MiniMax 中国区：MiniMax-M3.1-Flash、MiniMax-M4；
- 阿里云百炼 / 阶跃星辰：StepFun Step-5；
- 阿里云百炼：Qwen4-Max、DeepSeek-V4.1-Flash-1214；
- 火山方舟：DeepSeek-V4.1-Flash-1214。

每条均带 `source_url` 与 `source_note`；高峰/空闲双价模型默认取**空闲时段**原生价（高峰价在备注中保留），不在两种币种间换算。

### 1.1 计算用混合价

`P_mix` 使用当前代码口径：87.1% 缓存输入 + 12.1% 未缓存输入 + 0.8% 输出：

```text
P_mix = 0.871 × cost_cache_read + 0.121 × cost_input + 0.008 × cost_output
T_api = budget_mode × 1,000,000 / P_mix
```

`budget_mode` 是当前模式下用户全部月预算；订阅期总 Token 为 `T_api × durationMonths`。

### 1.2 S_i_api

```text
S_i_api = 100 × E^0.44 × I^0.14 × A^0.22 × P^0.15 × C^0.05 × (1-R) × T
E = (T_api / 50亿) × (DS_mix_mode / P_mix)^0.65 × e_speed^0.35
P = 1（中性；API 价格已通过 T_api 与 e_cost 计入 E）
```

- `I`：当前工作类型下模型分 / DS 分，上限 1.08；低于 0.85×DS 时总分 ×0.3；
- `A`：`1 − throttle_freq × throttle_sev`；API 渠道 429/限速/排队参数；
- `R`：`max(degrade_freq × degrade_sev, availability_risk)`；
- `C`：`clip(concurrency / 4, 0.5, 3)`；
- `T`：公开透明 1.0 / 部分公开 0.85 / 不透明 0.60；
- 硬门槛沿用套餐公式：可用性/封禁风险 >10% → 0；降智乘积 >0.20 → ×0.5；限速乘积 >0.35 → ×0.5。
- 参数来自 `data/supplement/api_channel_metrics.json`；缺省使用 provider 指标或保守默认值。

### 1.3 合流排序

- 套餐组合原有六个结果 tab 保留；付费 API 卡以 `kind='api'` 作为候选加入同一结果列表；
- 每个 tab 保留原 top 10 组合候选并加入按该 tab 排序的前 5 个 API 卡，混合后统一排序（默认 15 条）；
- `feasible_count` 只统计套餐组合，不把 API 卡算成套餐组合；
- API 卡在各 tab 的字段映射：`cost=全预算`、`quota=tokens/或 API 等值`、`score=模型分`、效率=quota 或 score / 全预算 CNY、`own_score=S_i_api`；
- 标题 `渠道名 · 模型名`；套餐组合卡片标题不变（不添加渠道前缀）。

## 2. 免费渠道

- 独立 tab：**免费渠道**；免费项只在这里出现，不进入其他 tab；
- 数据文件：`data/supplement/free_channels.json`；当前 11 项、8 个模型组；
- 免费项不按 `budget / 0` 计算无限 Token；使用有效免费额度 `Q_free`（亿 Token/月）或积分/请求限制推导；
- `S_i_free`：

```text
S_i_free = 100 × E^0.44 × I^0.14 × A^0.22 × P^0.15 × C^0.05 × (1-R) × T
E = (Q_free / 50亿) × e_speed^0.35
P = 1（免费不自动获得最高价格分）
```

- `Q_free` 缺失/无法量化时 `S=null`，卡片标记“限额未量化”，不伪造分数；
- 一级分类为模型名（默认展开），二级分类为渠道名（默认折叠）；渠道下每张卡仍为单渠道·单模型。

### 2.1 免费数据与证据

| 来源 | 当前数据 | 证据等级 |
|---|---|---|
| DevEco Code CLI | GLM-5.3；5 亿 tokens/天共享池（按 30 天 150 亿/月）；50 次/分钟 | third_party（官方未公开日 Token 值） |
| AtomCode CodingPlan Lite | deepseek-v4-flash；5 小时窗口；绝对额度未公布 | official_no_quota |
| WorkBuddy 签到（Free） | 25 积分/日 + 里程碑 200；975 积分/月；按项目映射约 15.65 亿/月 | estimate |
| 豆包工作签到 | 约 3000 积分/月；按 99.4 Token/点约 0.00298 亿/月 | local_estimate |
| Trae 签到（免费） | 50 积分/日；31 天 1550 积分；按 GLM-5.3 约 0.03974 亿/月 | estimate |
| Tabbit 免费试用 | 每周重置；额度未公开 | official_no_quota |
| OpenCode Console 免费模型 | DeepSeek/HY4.1/MiMo 等；约 200 次/日估算 × 2000 tokens/次 | estimate |
| OpenCode Go 免费模型 | LongCat 2.5 Preview Free；无固定月额度 | official_no_quota |
| OpenRouter 免费路由 | 20 RPM / 50 RPD（$10 终身充值后 1000 RPD）；按 50 RPD×2000 tokens 估算 | estimate |

来源链接见 `data/supplement/free_channels.json` 的 `source_url` 与 `source_note`；这些额度会随活动/客户端策略变化，更新时应同时更新 `evidence`。

## 3. 兼容性

- 不修改 `calculator_data.json` 的既有字段、`CALC.search` 返回结构、套餐组合/API 补足/自有标准原公式；
- 新数据文件均为可选补充；缺少时付费 CNY 卡或免费卡自动为空；
- `build_site.mjs` 将三份补充数据内嵌到 `window.__ATLAS_DATA__`。
