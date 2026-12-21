# 原「仅目录」官方套餐补足量化（2026-12-18）

本次把原 23 个 `official_only` 目录套餐全部补成**可计算 lane**（`in_calculator=1`、`app_only=1`、`quota_estimate=1`），不再仅展示；同时把 Ollama Team（原团队共享、不可选）补入计算。现在 122 个目录套餐均有量化与 lane，可选择（应用内套餐需勾选「推荐时计入只能应用内使用的套餐」；Cursor 旧版还需勾选「包含旧订阅」；Ollama Team 为团队共享套餐）。

> 23 个套餐均为**应用内使用**：Trae CN/Intl、Qoder CN/Global、豆包工作、WorkBuddy 国际版、Cursor 旧版。它们不能接入 API；额度/Token 为公开资料 + 权威帖推算，不是官方 Token 承诺。

## 1. 量化结果

Token 单位：亿/月；API 等值为按模型 API 混合价折算的目录参考值（非官方账单）。

| plan_key | 套餐 | 月费 | 官方额度口径 | 主模型（代理） | 估算 Token/月 | API 等值/月 | 推算依据 |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| trae-cn-lite | TRAE 国内 Lite | ¥49 | 2,000 积分/月 | GLM-5.3 | 0.0513 亿 | $2.25 | 积分制；GLM-5.3 忙时 0.39× → 390 积分/百万 Token |
| trae-cn-pro | TRAE 国内 Pro | ¥99 | 4,000 积分/月 | GLM-5.3 | 0.1026 亿 | $4.50 | 同上 |
| trae-cn-pro-plus | TRAE 国内 Pro+ | ¥239 | 12,000 积分/月 | GLM-5.3 | 0.3077 亿 | $13.49 | 同上 |
| trae-cn-ultra | TRAE 国内 Ultra | ¥699 | 40,000 积分/月 | GLM-5.3 | 1.0256 亿 | $44.95 | 同上 |
| trae-intl-lite | TRAE 国际 Lite | $8 | $8 Dollar Usage/月 | GLM-5.3 | 0.1825 亿 | $8 | 官方 Dollar Usage，按 GLM-5.3 混合价折 Token |
| trae-intl-pro | TRAE 国际 Pro | $20 | $20 Dollar Usage/月 | GLM-5.3 | 0.4563 亿 | $20 | 同上 |
| trae-intl-pro-plus | TRAE 国际 Pro+ | $60 | $60 Dollar Usage/月 | GLM-5.3 | 1.3689 亿 | $60 | 同上 |
| trae-intl-ultra | TRAE 国际 Ultra | $200 | $200 Dollar Usage/月 | GLM-5.3 | 4.5631 亿 | $200 | 同上 |
| qoder-cn-pro | Qoder 国内 Pro | ¥59 | 2,000 Credits/月 | GLM-5.3 | 0.0333 亿 | $1.46 | Qoder GLM-5.3 忙时 600 Credits/百万 Token |
| qoder-cn-pro-plus | Qoder 国内 Pro+ | ¥169 | 6,000 Credits/月 | GLM-5.3 | 0.1000 亿 | $4.38 | 同上 |
| qoder-global-lite | Qoder 国际 Lite | $10 | 1,000 Credits/月 | GLM-5.3 | 0.0167 亿 | $0.73 | 同上 |
| qoder-global-pro | Qoder 国际 Pro | $20 | 2,000 Credits/月 | GLM-5.3 | 0.0333 亿 | $1.46 | 同上 |
| qoder-global-pro-plus | Qoder 国际 Pro+ | $60 | 6,000 Credits/月 | GLM-5.3 | 0.1000 亿 | $4.38 | 同上 |
| qoder-global-ultra | Qoder 国际 Ultra | $200 | 20,000 Credits/月 | GLM-5.3 | 0.3333 亿 | $14.61 | 同上 |
| doubao-work-standard | 豆包 标准套餐 | ¥68 | 免费版 5×；约 340,000 算力点/月 | Doubao Seed 2.1 Pro | 0.3380 亿 | $9.57 | 公开实测 340,000 点；按算力点→Token 约 99.4 Token/点 |
| doubao-work-plus | 豆包 加强套餐 | ¥200 | 免费版 20× / 标准 4×；约 136 万点 | Doubao Seed 2.1 Pro | 1.3518 亿 | $38.30 | 同上（按官方倍数） |
| doubao-work-pro | 豆包 高级套餐 | ¥500 | 免费版 50× / 标准 10×；约 340 万点 | Doubao Seed 2.1 Pro | 3.3796 亿 | $95.74 | 同上 |
| workbuddy-intl-pro | WorkBuddy 国际 Pro | $10 | 2,000 Credits/月 | DeepSeek V4.1 Flash 1214 | 32.10 亿 | $46.99 | 按 WorkBuddy CN 同积分档（标准版）实测 32.1 亿 Token 映射 |
| workbuddy-intl-pro-plus | WorkBuddy 国际 Pro+ | $25 | 5,500 Credits/月 | DeepSeek V4.1 Flash 1214 | 88.275 亿 | $129.23 | 同上按积分比 |
| workbuddy-intl-ultra | WorkBuddy 国际 Ultra | $100 | 25,000 Credits/月 | DeepSeek V4.1 Flash 1214 | 401.25 亿 | $587.43 | 同上按积分比 |
| cursor-legacy-pro | Cursor 旧版 Pro | $20 | 旧版 500 fast requests；官方新版含 $20 usage | Claude Sonnet 5.5 | 0.4889 亿 | $20 | 官方 2025-06 说明：$20 included usage；按 Sonnet 5.5 混合价折 Token |
| cursor-legacy-pro-plus | Cursor 旧版 Pro+ | $60 | 旧版约 3×；官方含 $60 usage | Claude Sonnet 5.5 | 1.4666 亿 | $60 | 同上 |
| cursor-legacy-ultra | Cursor 旧版 Ultra | $200 | 旧版约 20×；官方含 $200 usage | Claude Sonnet 5.5 | 4.8888 亿 | $200 | 同上 |

**Ollama Team（不在 23 个 official-only 内，原团队共享不可选）**：`$500/月`，官方/ModelDial 多模型专区实测 **897 亿 Token/月**（DeepSeek V4.1 Flash 1017 口径，镜像 1214 同额度）；已加入计算（`in_calculator=1`，2 条 lane），但仍是**团队共享、按整团队计费**，不代表个人账号额度，个人使用请慎选。

## 2. 权威来源

- **TRAE 官方套餐与积分**：`https://docs.trae.cn/ide_plans-and-billing`（2,000/4,000/12,000/40,000 积分/月；加量包 ¥50/1,000 积分；积分公式）；国际版：`https://docs.trae.ai/ide/new-plans-and-billing`（$8/$20/$60/$200 Dollar Usage）。
- **TRAE 积分→Token 公开实测**：`https://blog.51cto.com/u_14202100/14977131` / `https://tianqi.csdn.net/6aabfb125c13c42b539ce68c.html`（积分消耗 = (输入+输出 Token)×模型倍率÷1000；GLM-5.3 忙时 0.39× → 390 积分/百万 Token；Lite/Pro/Pro+/Ultra 的每百万 Token 人民币成本）。
- **Qoder 官方定价/积分**：`https://docs.qoder.com/account/pricing`（Lite 1,000 / Pro 2,000 / Pro+ 6,000 / Ultra 20,000 Credits/月）。
- **Qoder Credits→Token 实测**：`https://github.com/wmpeng/codingplan/blob/4ac61b9970e978d4581604f9b536a8537c0ff268/articles/quota_tests/qoder-cn/index.html`（2026-11-29/30 实测 12 个模型；GLM-5.3 忙时 600 Credits/百万 Token；99.5% 输入、95% 缓存、0.5% 输出条件）。
- **豆包工作伙伴官方计费**：`https://aily.feishu.cn/hc/1u7kleqg_1cnvbb55`（5×/20×/50× 免费额度；按 Token 换算以次数/时长展示；豆包订阅 68/200/500 元/月）。
- **豆包算力点实测**：`http://mp.weixin.qq.com/s?__biz=MzY4OTM0ODI2Mw==&mid=2247484204&idx=1&sn=0dfe8390506b0ab9b08b0d521036705c`（标准 340,000 算力点/月；加强约 1,040,000；高级约 3,400,000；实际以界面为准）。本表按官方 5/20/50× 与标准 340k 点推导，并用约 99.4 Token/点估算；不同任务波动很大。
- **WorkBuddy 官方订阅/Credits**：`https://www.workbuddy.ai/docs/workbuddy/Subscription`（Pro 2,000、Pro+ 5,500、Ultra 25,000 Credits/月；基础 + 赠送）。
- **WorkBuddy CN 实测映射**：`data/processed/calculator_data.json` 中 `workbuddy-standard`（2,000 积分档）实测 32.1 亿 Token/月；国际版按同积分比例映射。
- **Cursor 旧版说明**：`https://cursor.com/zh-Hant/blog/june-2025-pricing`（官方：旧版 500 fast requests；新版 Pro $20 included usage）；`https://forum.cursor.com/t/is-it-still-possible-to-switch-to-the-old-500-monthly-requests-model/116247`（旧版 500 请求）；`https://research.contrary.com/report/cursor`（Pro/Pro+/Ultra 约 500/1,500/10,000 fast requests 或对应 Sonnet/Gemini 数）。本表采用官方 included usage 金额 + Sonnet 5.5 混合价估算 Token；旧版实际可能按请求数而非 Token。
- **Ollama Team**：ModelDial 多模型专区（服务端渲染，897 亿 Token/月、17,947 万 Token/$）；`https://ollama.com/pricing`。

## 3. 估算规则与限制

1. **积分/Credits→Token**：优先用同模型官方/公开实测倍率（Trae、Qoder 均以 GLM-5.3 为统一模型；不同模型倍率不同）。
2. **Dollar Usage→Token**：按官方美元额度 ÷ 该模型混合 API 价（87.1% 缓存输入、12.1% 未缓存输入、0.8% 输出；具体见 `own_standard.md`）估算。
3. **豆包点→Token**：标准 340,000 点按官方月费价格平价折算约 33.8M Token（约 99.4 Token/点），再按官方倍数推到加强/高级；官方没有公开固定 Token 数。
4. **WorkBuddy 国际**：按 CN 同积分实测映射；同积分跨区模型/额度可能不同。
5. **Cursor 旧版**：旧版是请求制；不同模型/请求消耗不同。本表按官方 included usage 金额估算，属于近似；若严格按 500/1,500/10,000 requests，结果会不同。
6. 所有 23 个套餐都标记 `app_only=1`、`quota_estimate=1`，默认不参与推荐；勾选「推荐时计入只能应用内使用的套餐」后才参与。Cursor 旧版同时是 legacy，需要「包含旧订阅」开关才能进入默认组合；Ollama Team 已补入计算，但仍标注团队共享。
7. 本轮之后 `official_only_plans=0`；122 个目录套餐全部有量化 lane。剩余已知不可评：Composer 2.5 无能力评分（保留 lane、`scores={}`）；无 API 等价仅 Token 的 4 条 lane 仍存在（Composer 等）。
8. 价格、活动、权益以官方结算页为准；本表是目录量化，不是购买建议。
