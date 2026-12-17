# 官方补充目录（Trae / Qoder / 豆包工作 / WorkBuddy 国际 / Cursor 旧版）

采集日期：**2026-12-17**（Asia/Shanghai）。本文件记录 `data/supplement/official_plans_extra.json` 中 23 个官方目录套餐的来源、价格、额度口径与优惠状态。它们只进入“套餐全景”和数据库 `plans` / `supplement_plans`，**不进入组合优化器**：官方只公布 Credits、免费版倍数或 Dollar Usage，无法与 Token / API 等值统一折算。

生成脚本：`scripts/build_extra_plans.mjs`（逐项数据即该脚本中的定义，生成 JSON 后再由 `build_dataset.mjs` 读取）。

## 1. 为什么单列一个官方目录层

原计算器已有 72 个 ModelDial 实测套餐（41 个主力 + 31 个扩展）。用户反馈缺少 Trae、Qoder、豆包工作、WorkBuddy（国际版）、Cursor/Grok 等。重新核对后确认：

- ModelDial 当前订阅页（2026-12-17 抓取，510,462 字节）**没有** Trae、Qoder、豆包工作的套餐分区；扩展套餐分区只有 13 个多模型平台。
- Trae / Qoder / 豆包工作 / WorkBuddy 国际版 / Cursor 旧版在官方页面存在，但额度是积分制、Dollar Usage 或“免费版倍数”，没有与 Token 的公开换算。
- 为避免把不同口径硬凑成 Token 或 API 等值，本项目把这些套餐做成 **`tier = official` 的官方目录**：价格、周期、优惠、额度说明与来源完整入库，但 `in_calculator = 0`。计算器套餐多选器会把它们列出来并标灰，说明“仅目录 · 未量化”。

## 2. 官方目录套餐清单

### Trae 中国版

来源：<https://docs.trae.cn/ide_plans-and-billing>（同时参考 <https://www.trae.cn/pricing>）。

| 套餐 | 单月 | 连续包月 | 首月优惠 | 年付 | 每月积分 | 云端任务并发 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lite | ¥49 | ¥45 | ¥39（仅付费新用户） | ¥490 | 2,000 | 2 |
| Pro | ¥99 | ¥89 | ¥69（仅付费新用户） | ¥990 | 4,000 | 10 |
| Pro+ | ¥239 | ¥219 | — | ¥2,390 | 12,000 | 10 |
| Ultra | ¥699 | ¥629 | — | ¥6,990 | 40,000 | 20 |

- 会员签到最多另得 3,000 积分；Seed 2.1 Turbo / Seed-Code 计费 2.5 折，DeepSeek-V4.1 闲时 5 折。
- 本库 `monthly_price` 用“单月价”（49/99/239/699），优惠记录写明连续包月与首月价；年付总额按官方值。
- `promo_flag = has`。首月价只适用于付费新用户，且不是所有档位都有。

### Trae International

来源：<https://docs.trae.ai/ide/new-plans-and-billing>。

| 套餐 | 连续包月 | 年付 | Dollar Usage / 月 |
| --- | ---: | ---: | ---: |
| Lite | $8 | $80 | $8 |
| Pro | $20 | $200 | $20 |
| Pro+ | $60 | $600 | $60 |
| Ultra | $200 | $2,000 | $200 |

- 额度是 Dollar Usage，与月费等额；按模型 API 价扣减，超出后可开启 On-Demand Usage（按 $3 累计扣费）。
- 不支持接入其他工具；不支持中国大陆等地区（paid regions 以官方列表为准）。
- `promo_flag = has`，年付约省 17%。

### Qoder（原通义灵码 / All-in-One）

中国版来源：<https://www.alibabacloud.com/help/en/lingma/billing-description>（更新于 2026-10-13）；国际版来源：<https://docs.qoder.com/account/pricing>。

| 版本 | 套餐 | 月费 | 每月 Credits |
| --- | --- | ---: | ---: |
| Qoder CN | Pro | ¥59 | 2,000 |
| Qoder CN | Pro+ | ¥169 | 6,000 |
| Qoder Global | Lite | $10 | 1,000 |
| Qoder Global | Pro | $20 | 2,000 |
| Qoder Global | Pro+ | $60 | 6,000 |
| Qoder Global | Ultra | $200 | 20,000 |

- 中国版 Credits 可在 Qoder CN Desktop、JetBrains 插件、QoderWork、CLI、Mobile 之间共享；当月有效不结转；可另购资源包（¥40/1,000 Credits）。
- Qoder CN 与 Qoder Global 的 Credits 不互通、不可换算。
- 官方定价页未见新客首购折扣；`promo_flag = none`。

### 豆包工作伙伴（豆包订阅）

来源：<https://aily.feishu.cn/hc/1u7kleqg_1cnvbb55>（更新于 2026-12-17 03:14）。

| 套餐 | 连续包月 | 额度 |
| --- | ---: | --- |
| 标准套餐 | ¥68 | 豆包免费版 5× |
| 加强套餐 | ¥200 | 免费版 20× |
| 高级套餐 | ¥500 | 免费版 50× |

- 额度用于豆包工作伙伴（原飞书 aily）及套餐内其他 AI 功能；按任务的实际产物、模型费用与工具调用扣减，不是 Token 数。
- 加强/高级支持自定义模型接入（模型费用另付）。
- 官方计费页未见面向所有新用户的折扣；媒体报道在校学生认证后标准套餐可享 ¥38/月（需以官方认证页为准，本库仅写入备注，未计入价格）。`promo_flag = none`。

### WorkBuddy International

来源：<https://www.workbuddy.ai/docs/workbuddy/pricing>。

| 套餐 | 连续包月 | 单次月付 | 年付 | 每月积分（基础 + 赠送） | 每日签到 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pro | $10 | $20 | $96 | 1,000 + 1,000 = 2,000 | 50 |
| Pro+ | $25 | $50 | $240 | 2,500 + 3,000 = 5,500 | 100 |
| Ultra | $100 | $200 | $960 | 10,000 + 15,000 = 25,000 | 200 |

- 连续包月较单次月付省 50%；年付折合 $8/$20/$80 每月，较单次月付省 60%。
- 积分当月有效不结转；签到积分与活动赠送以官方活动为准；价格不含税。
- `promo_flag = has`。
- 中国版 WorkBuddy 已作为 ModelDial 扩展套餐（`workbuddy-standard/advanced/flagship`，¥70/¥140/¥700 连续包月）在优化器中；国际版三档单列在此目录，不重复进入优化器。

### Cursor 旧版计划（legacy）

来源：<https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans>。

| 套餐 | 月费 | 状态 |
| --- | ---: | --- |
| 旧版 Pro | $20 | 仅存量用户有效 |
| 旧版 Pro+ | $60 | 仅存量用户有效 |
| 旧版 Ultra | $200 | 仅存量用户有效 |

- 新客户已并入 Cursor / Grok 下的 The X Subscription（Plus $8 / Premium $30 / Super $100 / Ultra $200，ModelDial 已实测并进入优化器）。
- 旧版 Cursor 没有公开的独立 Token/积分额度；本库只保留目录与 `legacy = 1`，`in_calculator = 0`。
- 分组名统一为 **Cursor / Grok**：4 个在售 X Subscription + 3 个旧版 Cursor。

## 3. 优惠标记口径

- `has`：调研时官方页存在可核实的新订阅 / 首购 / 周期折扣（如 Trae 首月、年付折扣；WorkBuddy 连续包月折扣；GLM/Kimi/MiniMax/StepFun/火山方舟季付年付价；X Subscription 年付）。
- `none`：官方定价页未见面向新用户的首购或周期折扣（如 OpenAI、Claude、Google、Qoder、豆包工作；旧版 Cursor 不面向新客）。
- `unknown`：未核验到公开记录（部分小型扩展平台、阿里云百炼的订阅折扣），页面与筛选器显示“优惠待核实”。
- 消费侧的夜间 / 闲时 / 非高峰用量折扣与订阅折扣分开记录在 `promo_note`，不改变 `billing_options` 的常规周期价。

## 4. 限制与待核实项

- 官方目录 23 个套餐的 Credits / Dollar Usage / 免费版倍数**不能**与 ModelDial 的 Token 实测或 API 等值相加；本库没有为它们编造 Token 额度。
- Trae 的“签到积分”“模型折扣”与 Qoder 的资源包、豆包的“主动工作扣点”属于使用侧规则，会随活动变化；价格与周期以购买时官方结算页为准。
- 豆包学生价、火山新用户券等仅出现在媒体或活动页，未写入主价格；如需纳入请以官方认证/活动页核实后更新 `build_extra_plans.mjs`。
- WorkBuddy 国际版的赠送积分有活动期限；本库按官方页面当前展示值记录，实际到账以官方为准。
