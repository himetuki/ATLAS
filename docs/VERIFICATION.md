# 验证记录

本次验证环境：Windows、Node v24.19.0、SQLite（Node 内置 `node:sqlite`）、本地静态服务 `http://127.0.0.1:8792`、真实 Chromium 无头浏览器（桌面 1280×720，移动端 390×844）。

## 1. 自动校验 `node scripts/verify.mjs`

**结果：172 项通过 / 0 失败**（退出码 0）。重新运行：

```powershell
cd ai-subscription-lab
node scripts/verify.mjs
```

### 1.1 原始数据对账

- models.dev：330 家供应商、10,184 条供应商×模型报价；1,571 个规范模型、1,147 条阶梯价。
- ModelDial：主力 41 套餐 251 条记录；13 个多模型平台分区 31 套餐 39 条 Token 额度；官方目录 23 项（Trae 8、Qoder 6、豆包工作 3、WorkBuddy 国际 3、Cursor 旧版 3）。
- `calculator_data.json`：95 个目录套餐（41 主力 + 31 扩展 + 23 官方目录）、305 条 subscription rows、170 条 lane、70 个能力模型、9 个工作类型、361 条评测配置、545 条模型×能力最高分。
- 15 条 DeepSeek V4.1 Flash 1214 镜像 lane；16 条 1017 lane（含 1 条团队）；所有 1017/1214 扩展套餐都有推导 API 等值。

### 1.2 SQLite 完整性

- `PRAGMA integrity_check = ok`，外键无孤儿。
- 19 张表行数与数据集/原始抽取逐项一致（含 `api_offers=10184`、`api_price_tiers=1147`、`api_providers=330`、`canonical_models=1571`、`plans=184`、`subscription_rows=305`、`calculator_lanes=170`、`supplement_plans=233`、`raw_documents=27` 等）。
- `plans` 目录 95 条（core 41 / extended 31 / official 23）；`legacy=1` 6 条（旧 SuperGrok 3 + Cursor 旧版 3）。
- `calculator_lanes`：170 条；token-only 4 条（Composer 2.5）；API-capable 166；scored 166；retiring 8（Kimi K3/K3-256K）；`ollama-team` 无 active lane。
- DeepSeek 1214 lane 15 条全部有评分、`api_derived=1`、`monthly_api_usd` 非空；1017 lane 16 条均有 `derived_deepseek_reference_mix`。
- 23 个官方目录套餐（`tier='official'`、`official_only=1`、`in_calculator=0`）存在且有 `billing_options_json`；至少 30 个目录套餐有年付选项；95 个目录套餐全部有 promo flag。
- 促销标记：48 `has` / 34 `none` / 13 `unknown`。
- `supplement_plans` 233 条（210 原有 + 23 官方目录）；`official_plans_extra.json` 23 项/23 个 catalog/6 条 notes。

### 1.3 套餐/lane 语义

- 目录套餐 95 个、键唯一；所有 lane 引用存在的套餐；有评分 lane 的 model_key 均在 `benchmark_models`；所有分数在 [0,100]。
- 默认在役 lane 158 条（154 已评分 + 4 未评分 Composer）；API 口径 154 条；9 个工作类型都有评分 lane。
- 扩展套餐 Grok 4.7 / Claude Opus 5.5 API 等值为同模型核心行中位数；DeepSeek 1017/1214 为参考编码负载（93% 缓存读、6.7% 未缓存输入、0.3% 输出；约 $0.01464/M tokens）。
- 分组 `Cursor / Grok` 共 7 个：4 个在售 X Subscription（$8/$30/$100/$200）+ 3 个旧版 Cursor（$20/$60/$200，legacy）。
- 新厂商分组 Trae、Qoder、豆包工作、WorkBuddy、Cursor / Grok 均存在；WorkBuddy CN / 阿里云百炼 / 火山方舟有原生人民币价。
- GLM/Kimi/MiniMax/StepFun/X Subscription/WorkBuddy/火山方舟存在季付或年付周期选项。
- Claude Ultra 只有一个 $200 档；`Aliyun Token Plan Pro` 为官方 ¥312 折算约 $46.47。

### 1.4 官方补充与页面

- `supplement_merged.json`：210 total / 107 display / 8 notes；`official_plans_extra.json`：23 / 23 / 6；三份 supplement 文档存在。
- `site/index.html` 约 2.0 MB，完全离线（无外部 script/link），无未替换模板占位符；内嵌数据可解析。
- 内嵌数据：API offers 10,184、providers 330、calculator lanes 170、plans 95、supplement items 107、harnesses 25。
- 内嵌 app 含 `currency-switch`、`durationMonths`、`planPickerBtn`、`每¥1额度最大` 等钩子；内嵌套餐有 promo + billing 字段。
- 内嵌 app 含模型多选与单套餐内多模型钩子：`modelPickerBtn`、`modelPickerModal`、`mode value="mix"`、`套餐内模型用量与比较`、`buildMixLanes`。
- 内嵌 app 含只按 Token 计算钩子：`recModeSeg`、`只按 Token 计算`、`tokenOnly`、`best_token_cost`；含“使用 API”复选框 `useApi` / `useApiField`。
- 内嵌 app 含在线刷新钩子：`liveBtn`、`data-live-refresh`、`mergeModelsDevLive`、`mergeReferenceLive`、`liveBase`；`scripts/refresh_all.mjs` 与 `docs/LIVE_DATA.md` 存在。
- GitHub Pages 部署物：`.github/workflows/pages.yml`（含 `refresh_all.mjs`、`deploy-pages`）、`docs/GITHUB_PAGES.md`、`site/.nojekyll` 存在；`fetch_raw.mjs` / `extract_embedded.mjs` 使用动态 `modeldial_chunk_*` 发现。
- 必需的 README、DATA_DICTIONARY、METHODOLOGY、VERIFICATION 文档均存在。

### 1.5 计算器回归（固定断言）

| 场景 | 结果 |
| --- | --- |
| 默认：编程综合 ≥65，$1,500 API/月，预算 $100，≤4 账号 | 711 种可行；最省 $39.99 = Claude Pro·Sonnet 5.5 + Google AI Pro·Gemini 4 Neon；额度 $1,696.56；最高分 65.22 |
| 默认，≤6 账号 | 10,429 种可行 |
| 写作 ≥65，$1,500 API/月，预算 $100 | 1,214 种可行；最省 $37.73；最高分 82.13；最强组合 4 个套餐 |
| 编程 ≥65，50 亿 Token，预算 $100 | 2,716 种可行；最省 $29.98（Cline Pass·DeepSeek 1214 + Google AI Pro·Gemini 4 Neon） |
| 同款多账号，100 亿 Token，≤4 账号 | 7 种可行；最省 $60 = 1×Claude Pro·Opus 5.5 + 2×Claude Pro·Sonnet 5.5；账号 3 |
| 只买一份，50 亿 Token，预算 $100 | 2 种可行；最省 $100 = Claude Max·Opus 5.5；最强 OpenAI Pro 100·GPT-6.3 Astra |
| 严格口径，编程 ≥70，$1,000 API，预算 $60 | 7 种可行；最省 $20 = Claude Pro·Opus 5.5 |
| 编程门槛 99（>最高 75.5） | 0 种可行，返回原因；诊断不显示“预算内额度 0” |
| 模型过滤 GPT-6.3 Astra，单份，$300 预算 | 1 种：$200 OpenAI Pro 200 |
| 模型过滤 DeepSeek V4.1 Flash 1214，编程 ≥50，50 API，预算 $100 | 66 种可行；最省 $9.99 = Cline Pass·DeepSeek 1214 |
| 套餐多选过滤 {OpenCode Go, Command Code GOAT} | 所有结果的套餐均在所选集合内 |
| 手工对账 | Claude Pro + Google AI Pro = $39.99；额度 = $1,696.56 |
| 9 个工作类型 smoke | 全部有可行组合；成本/账号/最高分一致性检查通过 |

### 1.6 新功能单元断言

| 场景 | 结果 |
| --- | --- |
| GLM CN Lite 3m / 12m 原生价 | ¥283.2 / ¥991.2 |
| X Subscription Plus 年付 | $80 / ¥568（按 7.10） |
| Claude Pro 无年付折扣 | 12 × $20 = $240 |
| 12 个月 USD 默认参数 | 947 种可行；最省 $452.41 |
| 全 CNY 默认参数（预算 ¥710、额度 ¥10,650） | 744 种可行；最省 ¥283.93；结果单位为 CNY |
| CNY + 12 个月 | 950 种可行；最省 ¥3,130 |
| 效率列表 | `best_quota_efficiency` 10 条、`best_score_efficiency` 10 条 |
| 每¥1额度最大（默认） | 首位 3×Claude Pro + Opus，`quota_per_cny ≈ 61.2625` |
| 每¥1智能最强（默认） | 首位 Plus·GPT-6.3 Astra + Pro·Sonnet 5.5，`score_per_cny ≈ 0.2657` |
| Token 口径效率 | `quota_per_cny` 为亿 Token/¥1（首位约 0.578） |
| 每条可行结果 | `cost_cny > 0`、`quota_per_cny > 0`、`score_per_cny > 0` |
| 单套餐内多模型（Opus 5.5 : Sonnet 5.5 = 1:3） | 生成 3 条 Claude 套餐合成 lane；Claude Pro API $1,225.25 / Token 38.75 亿 / 得分 70.01；Sonnet 75% / Opus 25% |
| 单套餐内多模型搜索（编程 ≥65，$1,500 API，预算 $100） | 4 种可行；最省 $40 = 2×Claude Pro 配比；额度 $2,450.50；2 账号；结果带 `mix.models` |
| 单套餐内多模型，等权重 | Claude Pro 50/50，API $1,209.50 |
| 单套餐内多模型，默认全部模型 | 46 条合成 lane；191 种可行；最省 $39.99 |
| 模型多选 Opus 5.5 + Sonnet 5.5，普通模式 | 16 条候选 lane；10 种可行；最省 $40；结果模型均在所选集合 |
| 套餐内比较（OpenAI Plus） | 8 个模型；最高 API $428.13；各模型 API 不可相加（全部之和 > 2×最高） |
| `buildMixLanes` 导出 | 核心 API 可调用 |
| 只按 Token 计算（未使用 API），50 亿，预算 $100，编程 ≥65，≤4 账号 | 3,826 种可行；`best_token_cost` 为空；纯订阅最省 $19.99（AI Pro · Gemini 4 Neon）；Token 8.3 亿，缺口 41.7 亿 |
| 只按 Token 计算（未使用 API）：Token 需求不参与可行性筛选 | 需求 50 亿与 500 亿的可行集合均为 3,826；纯订阅最省均为 $19.99 |
| 只按 Token 计算（未使用 API）：API 预览不计入排序 | 最省方案 `effective_cost` 预览 $2,295.06、API 调整 $2,275.07、`api_included=false`；订阅费仍 $19.99 ≤ $100 |
| 只按 Token 计算 + 使用 API（50 亿，预算 $100） | 2,739 种可行；`best_token_cost` 10 条；净成本最低 -$4,336.98 = 订阅 $99.43 + API 调整 -$4,436.41 |
| 使用 API：净成本公式/余量 | `effective_cost = total_cost + api_adjustment`；Token 总量 281 亿，需求 50 亿，余量 230.64 亿；加权 API 价 ≈ $1.923e-7/token |
| 使用 API：排序与预算 | `best_token_cost` 按净成本升序；所有结果订阅费与净成本均 ≤ $100 |
| 使用 API 开关 | 未使用 API 3,826 种 vs 使用 API 2,739 种；未使用 API 时无“只按 Token 计算”标签页 |
| 只按 Token 计算（未使用 API）：OpenCode Go 45.9 亿 vs 需求 100 亿 | 1 种可行；纯订阅 $10，缺口 54.1 亿；`best_token_cost` 为空 |
| 只按 Token 计算 + 使用 API：OpenCode Go | 1 种可行；订阅 $10 + API 补差 $79.20 = 净成本 $89.20 |
| 只按 Token 计算 + 使用 API × 单套餐内多模型 | 有可行组合；结果带 `mix.models` 用量明细 |

## 2. 浏览器端到端验证

使用本地静态服务 + 真实 Chromium；由于测试浏览器禁用 `file://`，改用 `http://127.0.0.1:8792/index.html`。测试后已停止本地服务。

### 2.1 首屏与导航（1280×720）

- 顶部导航 5 个页签（组合计算器 / 套餐全景 / API 价目 / 智能榜 / 数据与来源）正常；顶部新增 **$ USD / ¥ CNY** 币种切换，当前态高亮。
- 默认计算：`共 711 种可行组合 · 去支配后 18 条候选`；首选卡片 `$39.99 / 月`，Claude Pro·Sonnet 5.5 + AI Pro·Antigravity·Gemini 4 Neon；指标含订阅期额度、最高智能、每¥1效率、账号结构。
- 5 个结果标签页（最省钱 / 额度最大 / 智能最强 / 每¥1额度最大 / 每¥1智能最强）各 10 条。

### 2.2 新功能交互

- **全 CNY 模式**：点击 ¥ CNY 后预算 100→710、API 额度 1,500→10,650；首选 `¥283.9 / 月`；CN 套餐（GLM）卡片 `¥118 官方人民币月付`，USD 套餐（OpenAI Plus）`¥142 = USD $20 × 7.1`；API 表头变 `输入 ¥/1M`，说明文字更新。
- **汇率可调**：CNY 下把 7.10 改为 7.50，OpenAI Plus 卡片价格从 ¥142 变 ¥150，API 表头/说明同步，结果重算（首选 ¥269/月）；GLM 原生人民币价保持 ¥118。
- **订阅时长**：选 12 个月后首选 `¥3,130 / 12 个月`，副标题显示折合 ¥260.8/月与“按季付/年付最低总价”；结果卡片与标签页同步；Claude Pro 无折扣按 $240/年计。
- **套餐多选器**：默认“全部可计算套餐（71 个）”；打开后列出 95 个目录条目（含 24 个不可选：23 官方目录 + Ollama Team）；搜索 `Trae` 显示 8 个官方目录并标灰；搜索 `1214` 命中 15 个套餐；清空后仅选 OpenCode Go → 结果只剩该套餐；应用后摘要与模型下拉同步。按钮“全选可计算 / 仅当前在役 / 清空”均验证。
- **套餐全景**：95 张卡片（72 实测 + 23 官方目录）；KPI `95 / 72+23 / 170`；25 家/平台筛选；新增优惠状态筛选：有优惠 48 张、未见新订阅优惠 34 张；官方目录卡片显示“官方目录·未量化”、额度口径与优惠记录，Trae 卡片显示 `可选周期：月付 ¥49 · 年付 ¥490（¥40.83/月）` 与首月/连续包月说明。
- **DeepSeek 1214**：模型下拉出现 `DeepSeek V4.1 Flash 1214`（28 个模型选项）；模型提示“编程 54.5 分，覆盖 15 个套餐”；默认门槛 65 下无可行（空结果诊断正常），降到门槛 50、额度 50 后最省 `$9.99 = Cline Pass·DeepSeek 1214`，66 种可行。
- **API 价目**：搜索/分页/免费筛选保持可用；CNY 下价格与表头换算；单元格 title 保留原始 USD 报价。
- **空结果诊断**：包含订阅期预算、每月预算、账号数、门槛与“每月预算 +$20”按钮；门槛不可达时隐藏“预算内额度上限”。
- **数据与来源**：表说明与计数更新（95 目录、170 lane、233 补充条目、27 原始文档）；notes 含 1214 镜像、时长/优惠、官方目录说明。

- **模型多选器**：计算器“模型范围（多选）”打开 28 个可选模型，显示当前工作类型得分、在役套餐数与权重输入；搜索 `Opus 5.5` / `GPT-6.3 Astra` 可勾选；清空后选 2 个模型，普通模式结果仅使用所选模型（`仅限模型：…`）；权重输入 3:1 后切换“单套餐内多模型”，Claude Pro 合成 lane 显示 Sonnet 75% / Opus 25%，结果卡片展示套餐内各模型的份额、单模型全量额度、本次分配 API/Token 用量与得分；权重 1:1 时 50/50。默认全部模型下混合模式 191 种可行、最省 $39.99。全选/清空/仅当前工作类型可用按钮均验证。
- **套餐全景模型比较**：展开 OpenAI Plus 的“套餐内模型用量与比较（8 个模型 · 编程综合）”，表格列：模型 / API 等值/月 / Token/月 / 编程综合得分 / API 相对最高；GPT-6.3 Astra 为 100%，其余模型按比例显示；附注说明共享池不可相加、比较仅限本套餐。
- **模型范围与普通模式**：只选 Opus 5.5 + Sonnet 5.5 时，普通模式 10 种可行、最省 $40，两个模型分布在不同账号；不会把同一套餐的不同模型全量额度相加。
- **只按 Token 计算推荐（未使用 API / 使用 API）**：控制面板“推荐方式”切换“只按 Token 计算”后，额度口径自动切到 Token 亿/月并禁用 API 等值按钮；“使用 API”复选框出现且默认未勾选。未勾选时：3,826 种可行，纯订阅最省 $19.99，Token 8.3 亿 / 需求 50 亿（缺口 42 亿），标签页保持原有 5 个；读法说明“Token 需求与预算筛选分开”，并提示“预算内纯订阅推荐已完成但 Token 不足，可勾选使用 API”。勾选后：2,739 种可行，首选 `-$4,336.98/月 净成本`（订阅 $99.43 - 多余 Token 折算 $4,436.41），新增“只按 Token 计算”标签页并默认选中；取消勾选后恢复纯订阅 3,826 种与 5 个标签页。Token 模式下选仅 OpenCode Go、需求 100 亿、1 账号：未使用 API 时纯订阅 $10（缺口 54.1 亿）；勾选后 $10 + API 补差 $79.20 = $89.20。
- **移动端新功能**：390×844 下模型多选模态单列显示、权重输入可见（移动端隐藏“权重”文字标签避免挤压）；单套餐内多模型结果行自动换行、无横向溢出；页面 scrollWidth = 390。

### 2.2.1 在线数据刷新验证

- CORS 实测（Node `fetch` 带 `Origin`）：`models.dev/api.json` 返回 `Access-Control-Allow-Origin: *`；`reference.modeldial.com` 的 writing / anti-hallucination / autonomous-execution 均 `*`；`modeldial.com/data/overview.json`、`harness-leaderboard.json`、`subscriptions` 无 `ACAO`。
- 真实 Chrome headless 直连：`models.dev/api.json` 200 / 330 providers；writing reference 200。
- 本地 CORS 代理（用真实 raw 快照，故意把 `openai/gpt-6.3-astra` input 从 8 改为 9.99、writing 首行从 94.09 改为 99.99）验证合并：
  - `CAL.benchmark_models[gpt-6.3-astra].api_direct_input` 8 → 9.99；
  - `CAL.benchmark_models[gemini-4-carbon].best_scores.writing` 94.09 → 99.99；
  - `CAL.lanes[gemini-4-carbon].scores.writing` 同步为 99.99；
  - API 表/智能榜重渲染，`DATA.live_api` / `DATA.live_ref` 写入，状态显示“本次会话已在线更新”，按钮变“已更新”。
- 失败回退：测试浏览器 Obscura 因 TLS 证书校验失败，直连全部失败时状态显示“在线更新失败…当前仍使用内嵌构建快照”，页面继续可用；真实 Chrome 直连成功。
- 自动刷新节流：`localStorage.atlas_live_at` 6 小时；`?nolive=1` 禁用；`?liveBase=` 指向只读代理。
- 注意：在线刷新不更新订阅套餐/官方目录/主站 overview/harness；这些由 `scripts/refresh_all.mjs`（Node）重建，详见 `docs/LIVE_DATA.md`。
- GitHub Pages/Actions：`.github/workflows/pages.yml` 配置 push/schedule(03:23 UTC)/workflow_dispatch → Node 24 + Python 3.12(lxml) → `refresh_all.mjs` → upload-pages-artifact → deploy-pages；`docs/GITHUB_PAGES.md` 说明首次启用与仓库根目录差异。动态 chunk 发现已用实时 ModelDial 订阅页验证：18 个 script 中发现 2 个含 `monthly_subscription_usd`/`profiles` 的数据 chunk（`1qnb0sseqiv08.js` 与 `3_nkg54r6h2zo.js`），不依赖旧固定 hash。

### 2.3 移动端（390×844）

- 顶部品牌 + 币种切换同排，导航 5 个页签分两行；计算器控件、套餐卡片、官方目录卡片可滚动；套餐多选模态在窄屏为单列、可滚动；结果卡片指标 2×2 排列。
- 页签与币种切换可点击（通过同一 DOM 事件验证）。

### 2.4 视觉检查

- 已用浏览器截图检查：默认计算器、全 CNY 结果、12 个月结果、套餐全景（Trae 筛选）、官方目录卡片、套餐多选模态；未发现文字重叠、按钮挤压或布局溢出（此前中文按钮挤压问题已通过 `a`/`button` 结构修复，新增长文本按钮未复现）。
- 套餐筛选芯片中较长的中文标签（如“阿里云百炼”）在本次测试 Chromium 中仍有轻微字距压缩，但不影响可读性与点击；记录为已知渲染差异。

## 3. 未覆盖/说明

- 未在物理手机或 Safari/Firefox 上做渲染 sweep；只验证了 Chromium（本次测试浏览器）与响应式断点截图。
- 没有做真实支付/购买测试；所有价格与优惠均来自公开官方页面，非账单。
- 官方目录套餐的 Credits 无法与 Token 统一，未做跨口径数值合并。
- 浏览器测试截图由外部测试工具落在其默认附件目录，未复制进项目；本文件保留可复跑的自动断言与人工观察记录。

## 4. 如何复跑

```powershell
cd ai-subscription-lab
node scripts/build_extra_plans.mjs
node scripts/merge_supplement.mjs
node scripts/build_dataset.mjs
node scripts/build_db.mjs
node scripts/build_site.mjs
node scripts/verify.mjs
```

浏览器验证：在项目目录启动静态服务（如 `node -e "..."` 或任意静态服务器）后打开 `site/index.html`；本轮测试使用 `http://127.0.0.1:8792`，测试后已停止。
