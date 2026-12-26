# 验证记录

本次验证环境：Windows、Node v24.19.0、SQLite（Node 内置 `node:sqlite`）、本地静态服务 `http://127.0.0.1:8792`、真实 Chromium 无头浏览器（桌面 1280×720，移动端 390×844）。

## 1. 自动校验 `node scripts/verify.mjs`

**结果：204 项通过 / 0 失败**（退出码 0）。重新运行：

```powershell
cd ai-subscription-lab
node scripts/verify.mjs
```

### 1.1 原始数据对账

- models.dev：330 家供应商、10,184 条供应商×模型报价；1,571 个规范模型、1,147 条阶梯价。
- ModelDial：主力 41 套餐 251 条记录；13 个多模型平台分区 31 套餐 39 条 Token 额度；官方目录 23 项（Trae 8、Qoder 6、豆包工作 3、WorkBuddy 国际 3、Cursor 旧版 3）。
- `calculator_data.json`：122 个目录套餐（41 主力 + 31 扩展 + 23 已量化官方目录 + 27 新收录官方档位）、484 条 subscription rows、349 条 lane、70 个能力模型、9 个工作类型、361 条评测配置、545 条模型×能力最高分。
- 15 条 DeepSeek V4.1 Flash 1214 镜像 lane；16 条 1017 lane（含 1 条团队）；所有 1017/1214 扩展套餐都有推导 API 等值。

### 1.2 SQLite 完整性

- `PRAGMA integrity_check = ok`，外键无孤儿。
- 19 张表行数与数据集/原始抽取逐项一致（含 `api_offers=10184`、`api_price_tiers=1147`、`api_providers=330`、`canonical_models=1571`、`plans=211`、`subscription_rows=484`、`calculator_lanes=349`、`supplement_plans=233`、`raw_documents=27` 等）。
- `plans` 目录 122 条（core 41 / extended 31 / official 50 = 23 已量化官方目录 + 27 新收录）；`legacy=1` 6 条（旧 SuperGrok 3 + Cursor 旧版 3）；42 条 `app_only`；`official_only=0`。
- `calculator_lanes`：349 条；token-only 4 条（Composer 2.5）；API-capable 345；scored 345；retiring 8（Kimi K3/K3-256K）；Ollama Team 2 条 active（团队共享）；默认在役 296 条（不含 42 条 app-only）；多模型覆盖补齐 128 条（`mc-*`）。
- DeepSeek 1214 lane 15 条全部有评分、`api_derived=1`、`monthly_api_usd` 非空；1017 lane 16 条均有 `derived_deepseek_reference_mix`。
- 原 23 个官方目录已补成量化 lane（`official_only=0`、`in_calculator=1`、`app_only=1`、`quota_estimate=1`），存在且有 `billing_options_json`；至少 30 个目录套餐有年付选项；122 个目录套餐全部有 promo flag。
- 促销标记：48 `has` / 34 `none` / 13 `unknown`。
- `supplement_plans` 233 条（210 原有 + 23 官方目录）；`official_plans_extra.json` 23 项/23 个 catalog/6 条 notes。

### 1.3 套餐/lane 语义

- 目录套餐 122 个、键唯一；所有 lane 引用存在的套餐；有评分 lane 的 model_key 均在 `benchmark_models`；所有分数在 [0,100]。
- 默认在役 lane 158 条（154 已评分 + 4 未评分 Composer）；API 口径 154 条；9 个工作类型都有评分 lane。
- 扩展套餐 Grok 4.7 / Claude Opus 5.5 API 等值为同模型核心行中位数；DeepSeek 1017/1214 为参考编码负载（93% 缓存读、6.7% 未缓存输入、0.3% 输出；约 $0.01464/M tokens）。
- 分组 `Cursor / Grok` 共 7 个：4 个在售 X Subscription（$8/$30/$100/$200）+ 3 个旧版 Cursor（$20/$60/$200，legacy）。
- 新厂商分组 Trae、Qoder、豆包工作、WorkBuddy、Cursor / Grok 均存在；WorkBuddy CN / 阿里云百炼 / 火山方舟有原生人民币价。
- GLM/Kimi/MiniMax/StepFun/X Subscription/WorkBuddy/火山方舟存在季付或年付周期选项。
- Claude Ultra 只有一个 $200 档；`Aliyun Token Plan Pro` 为官方 ¥312 折算约 $46.47。

### 1.4 官方补充与页面

- `supplement_merged.json`：210 total / 107 display / 8 notes；`official_plans_extra.json`：23 / 23 / 6；三份 supplement 文档存在。
- `site/index.html` 约 2.0 MB，完全离线（无外部 script/link），无未替换模板占位符；内嵌数据可解析。
- 内嵌数据：API offers 10,184、providers 330、calculator lanes 349、plans 122、supplement items 107、harnesses 25。
- 内嵌 app 含 `currency-switch`、`durationMonths`、`planPickerBtn`、`每¥1额度最大` 等钩子；内嵌套餐有 promo + billing 字段。
- 内嵌 app 含模型多选与单套餐内多模型钩子：`modelPickerBtn`、`modelPickerModal`、`mode value="mix"`、`套餐内模型用量与比较`、`buildMixLanes`。
- 内嵌 app 含套餐组合 API 补足钩子：`apiTopup`、`推荐时也以 API 补足 Token 额度`；旧 `recModeSeg` / `useApi` 已移除；含应用内套餐开关 `includeAppOnly` / `推荐时计入只能应用内使用的套餐`。
- 内嵌 app 含自有标准排序钩子：`按照自有计算标准`、`ownStandards`；内嵌 `calculator.own_standard` 含 ≥5 个来源。
- 内嵌 app 含在线刷新钩子：`liveBtn`、`data-live-refresh`、`mergeModelsDevLive`、`mergeReferenceLive`、`liveBase`；`scripts/refresh_all.mjs` 与 `docs/LIVE_DATA.md` 存在。
- GitHub Pages 部署物：`.github/workflows/pages.yml`（含 `refresh_all.mjs`、`deploy-pages`）、`docs/GITHUB_PAGES.md`、`site/.nojekyll` 存在；`fetch_raw.mjs` / `extract_embedded.mjs` 使用动态 `modeldial_chunk_*` 发现。
- 必需的 README、DATA_DICTIONARY、METHODOLOGY、VERIFICATION 文档均存在。

### 1.5 计算器回归（固定断言）

| 场景 | 结果 |
| --- | --- |
| 默认：编程综合 ≥65，$1,500 API/月，预算 $100，≤4 账号 | 1,010 种可行；最省 $39.99 = Claude Pro·Sonnet 5.5 + Google AI Pro·Gemini 4 Neon；额度 $1,696.56；最高分 65.22 |
| 默认，≤6 账号 | 20,180 种可行 |
| 写作 ≥65，$1,500 API/月，预算 $100 | 1,637 种可行；最省 $37.30；最高分 82.13；最强组合 3 个套餐 |
| 编程 ≥65，50 亿 Token，预算 $100 | 5,081 种可行；最省 $29.98（Cline Pass·DeepSeek 1214 + Google AI Pro·Gemini 4 Neon） |
| 同款多账号，100 亿 Token，≤4 账号 | 7 种可行；最省 $60 = 1×Claude Pro·Opus 5.5 + 2×Claude Pro·Sonnet 5.5；账号 3 |
| 只买一份，50 亿 Token，预算 $100 | 2 种可行；最省 $100 = Claude Max·Opus 5.5；最强 OpenAI Pro 100·GPT-6.3 Astra |
| 单平台·多账号（默认参数） | 14 种可行；每个组合的套餐均属同一 provider；支持同款多账号（Claude Pro 两条 lane）与同平台多套餐（OpenAI Plus + Pro 100，预算 $150 时） |
| 单平台·多账号（OpenAI only，预算 $150） | 结果包含 Plus×1 + Pro 100×1（$120）与 Plus×2 + Pro 100×1（$140）；无跨平台组合 |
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
| 12 个月 USD 默认参数 | 1,127 种可行；最省 $452.41 |
| 全 CNY 默认参数（预算 ¥710、额度 ¥10,650） | 1,046 种可行；最省 ¥283.93；结果单位为 CNY |
| CNY + 12 个月 | 1,130 种可行；最省 ¥3,130 |
| 效率列表 | `best_quota_efficiency` 10 条、`best_score_efficiency` 10 条 |
| 每¥1额度最大（默认） | 首位 3×Claude Pro + Opus，`quota_per_cny ≈ 61.2625` |
| 每¥1智能最强（默认） | 首位 Plus·GPT-6.3 Astra + Pro·Sonnet 5.5，`score_per_cny ≈ 0.2657` |
| Token 口径效率 | `quota_per_cny` 为亿 Token/¥1（首位约 0.578） |
| 每条可行结果 | `cost_cny > 0`、`quota_per_cny > 0`、`score_per_cny > 0` |
| 单套餐内多模型（Opus 5.5 : Sonnet 5.5 = 1:3） | 生成 3 条 Claude 套餐合成 lane；Claude Pro API $1,225.25 / Token 38.75 亿 / 得分 70.01；Sonnet 75% / Opus 25% |
| 单套餐内多模型搜索（编程 ≥65，$1,500 API，预算 $100） | 4 种可行；最省 $40 = 2×Claude Pro 配比；额度 $2,450.50；2 账号；结果带 `mix.models` |
| 单套餐内多模型，等权重 | Claude Pro 50/50，API $1,209.50 |
| 单套餐内多模型，默认全部模型 | 51 条合成 lane；197 种可行；最省 $39.99 |
| 模型多选 Opus 5.5 + Sonnet 5.5，普通模式 | 17 条候选 lane；17 种可行；最省 $40；结果模型均在所选集合 |
| 套餐内比较（OpenAI Plus） | 8 个模型；最高 API $428.13；各模型 API 不可相加（全部之和 > 2×最高） |
| `buildMixLanes` 导出 | 核心 API 可调用 |
| 套餐组合 + API 补足 Token（50 亿，预算 $100，编程 ≥65，≤4 账号；未勾选预算用完） | 5,110 种可行；`best_cost` 10 条；净成本最低 **$29.98** = 订阅 $29.98 + API 补差 $0；超出 Token 不折算负数 |
| API 补足：净成本公式/余量 | `effective_cost = total_cost + api_adjustment`（api_adjustment ≥ 0）；Token 总量 58 亿 / 需求 50 亿，余量 8.44 亿；无负数 |
| 包含API可将预算用完（勾选） | 5,110 种可行；所有方案 `effective_cost = $100`；`api_adjustment = 100 − 订阅费 ≥ 0`；best_cost 10 条 |
| API 补足：排序与预算 | `best_cost` 按净成本升序；所有结果订阅费与净成本均 ≤ $100，无负数 |
| 应用内套餐开关：默认 / 打开 | 默认 1,010 种可行（42 条应用内 lane 排除），打开后 1,156 种；API 补足下 5,110 → 6,571 |
| API 补足（未勾选预算用完）：OpenCode Go 45.9 亿 vs 需求 100 亿 | 1 种可行；订阅 $10 + API 补差 $79.20 = 净成本 $89.20 |
| 包含API可将预算用完：OpenCode Go | 1 种可行；订阅 $10 + API 用剩余预算 $90 = 净成本 $100 |
| API 补足 × 单套餐内多模型 | 有可行组合；结果带 `mix.models` 用量明细 |
| 正常模式 | `best_token_cost` 为空；`best_cost` 按订阅费排序 |
| 自有标准：排序范围 | S_i 仅用于组合排序；组合仍按正常额度/预算/门槛/API 补足生成；组合分 = Σ(套餐 S_i × 账号数)；默认 1,010 种可行组合不变，取排序前 10 |
| 自有标准：公式与锚点 | 全量池 Ollama Team S≈196.11；WorkBuddy 国际 Ultra≈131.63；WorkBuddy 旗舰版≈131.59；Claude Pro I=1.08、A=0.9、P=0.5、R=0.1575、T=0.85、S≈15.34；缓存混合价验证（Claude 0.8182、DS 0.01395/M） |
| 智能均等化 | 449 种可行；最优 Claude Pro·Opus 5.5 + Google AI Pro·Gemini 4 Neon；加权 ranking 68.674、真实 max 70.01；score_per_cny 使用加权分 |
| 额度等效化 | 1,317 种可行；最优 Claude Pro·Opus 5.5 + MiniMax CN Go·M3.1 Flash；原始额度 1270.135 → 等效 1808.152；quota_per_cny ≈66.235 |
| 两者同时 | 711 种可行；等效额度 1808.152、加权 ranking 68.418、净成本 $27.30 |
| 多模型覆盖补齐 | 8 个套餐块 / 128 条新增 lane；OpenCode Go 24、Cline Pass 11、Command Code GOAT 26、OpenDesign Go 11、SCNet 4×14；Claude/GPT/Gemini/Grok/DeepSeek/GLM/Kimi/Qwen/MiniMax 等已入 lane；`quota_estimate=1` |
| 汇率 | 默认 6.70；文本小数输入 6.71 成功；公开 API（Frankfurter）CORS 实测 200/6.7051；API 失败回退当前/默认值 |

## 2. 浏览器端到端验证

使用本地静态服务 + 真实 Chromium；由于测试浏览器禁用 `file://`，改用 `http://127.0.0.1:8792/index.html`。测试后已停止本地服务。

### 2.1 首屏与导航（1280×720）

- 顶部导航 5 个页签（组合计算器 / 套餐全景 / API 价目 / 智能榜 / 数据与来源）正常；顶部新增 **$ USD / ¥ CNY** 币种切换，当前态高亮。
- 默认计算：`共 601 种可行组合 · 去支配后 17 条候选`；首选卡片 `$39.99 / 月`，Claude Pro·Sonnet 5.5 + AI Pro·Antigravity·Gemini 4 Neon；指标含订阅期额度、最高智能、每¥1效率、账号结构。
- 5 个结果标签页（最省钱 / 额度最大 / 智能最强 / 每¥1额度最大 / 每¥1智能最强）各 10 条。

### 2.2 新功能交互

- **全 CNY 模式**：点击 ¥ CNY 后预算 100→710、API 额度 1,500→10,650；首选 `¥283.9 / 月`；CN 套餐（GLM）卡片 `¥118 官方人民币月付`，USD 套餐（OpenAI Plus）`¥142 = USD $20 × 7.1`；API 表头变 `输入 ¥/1M`，说明文字更新。
- **汇率可调**：CNY 下把 7.10 改为 7.50，OpenAI Plus 卡片价格从 ¥142 变 ¥150，API 表头/说明同步，结果重算（首选 ¥269/月）；GLM 原生人民币价保持 ¥118。
- **订阅时长**：选 12 个月后首选 `¥3,130 / 12 个月`，副标题显示折合 ¥260.8/月与“按季付/年付最低总价”；结果卡片与标签页同步；Claude Pro 无折扣按 $240/年计。
- **套餐多选器**：默认“全部可计算套餐（122 个）”；打开后列出 122 个目录条目（全部可选；应用内 42 张标灰/需开关；Cursor 旧版还需旧订阅开关）；搜索 `Trae` 显示 8 个已量化官方目录；搜索 `1214` 命中 22 个套餐；清空后仅选 OpenCode Go → 结果只剩该套餐；应用后摘要与模型下拉同步。
- **套餐全景**：122 张卡片（72 实测 + 23 已量化官方目录 + 27 新收录官方档位）；KPI `122 / 72+50 / 349`；35 家/平台筛选；优惠状态筛选：有优惠 62 张、未见新订阅优惠 38 张、待核实 22 张；原 official-only 卡片现显示“官方目录 · 已量化”“仅应用内”“额度估算”（23 张），新收录 27 张显示“官方新收录”；`official-box` 只剩 Ollama Team（团队共享）的说明被替换为已量化卡片；Trae 卡片显示 `可选周期：月付 ¥49 · 年付 ¥490（¥40.83/月）` 与量化后 API 等值/Token。42 张带“仅应用内”标签；MaaS/SCNet 8 张不带该标签。**多模型覆盖**：OpenCode Go 卡片显示覆盖 26 个模型（含 Claude Haiku 5.5、GPT-6 Luna、Gemini 4 Argon、Grok 4.7、DeepSeek、GLM、Kimi、Qwen、MiniMax、MiMo 等）；Command Code GOAT 28 个（含 Claude Sonnet 5.5、GPT-6/5.6 Luna）；Cline Pass 13 个；SCNet 基础版 15 个；均为 `额度估算`。
- **DeepSeek 1214**：模型下拉出现 `DeepSeek V4.1 Flash 1214`（28 个模型选项）；模型提示“编程 54.5 分，覆盖 15 个套餐”；默认门槛 65 下无可行（空结果诊断正常），降到门槛 50、额度 50 后最省 `$9.99 = Cline Pass·DeepSeek 1214`，66 种可行。
- **API 价目**：搜索/分页/免费筛选保持可用；CNY 下价格与表头换算；单元格 title 保留原始 USD 报价。
- **空结果诊断**：包含订阅期预算、每月预算、账号数、门槛与“每月预算 +$20”按钮；门槛不可达时隐藏“预算内额度上限”。
- **数据与来源**：表说明与计数更新（122 目录、349 lane、233 补充条目、27 原始文档）；notes 含 1214 镜像、时长/优惠、官方目录补量化、新收录 10 产品族/27 档与应用内估算说明；多模型覆盖补齐 128 条（8 个套餐块），详见 `docs/supplement-coverage.md`。

- **模型多选器**：计算器“模型范围（多选）”打开 28 个可选模型，显示当前工作类型得分、在役套餐数与权重输入；搜索 `Opus 5.5` / `GPT-6.3 Astra` 可勾选；清空后选 2 个模型，普通模式结果仅使用所选模型（`仅限模型：…`）；权重输入 3:1 后切换“单套餐内多模型”，Claude Pro 合成 lane 显示 Sonnet 75% / Opus 25%，结果卡片展示套餐内各模型的份额、单模型全量额度、本次分配 API/Token 用量与得分；权重 1:1 时 50/50。默认全部模型下混合模式 191 种可行、最省 $39.99。全选/清空/仅当前工作类型可用按钮均验证。
- **套餐全景模型比较**：展开 OpenAI Plus 的“套餐内模型用量与比较（8 个模型 · 编程综合）”，表格列：模型 / API 等值/月 / Token/月 / 编程综合得分 / API 相对最高；GPT-6.3 Astra 为 100%，其余模型按比例显示；附注说明共享池不可相加、比较仅限本套餐。
- **模型范围与普通模式**：只选 Opus 5.5 + Sonnet 5.5 时，普通模式 10 种可行、最省 $40，两个模型分布在不同账号；不会把同一套餐的不同模型全量额度相加。
- **套餐组合 + API 补足 / 应用内套餐开关**：控制面板有两个复选框。只勾选「推荐时也以 API 补足 Token 额度」：自动切 Token 口径、禁用 API 等值按钮、3,113 种可行，首选 `$29.98/月 净成本`（订阅 $29.98 + API 补差 $0，套餐 Token 58 亿 > 需求 50 亿，不产生负数），标签页 5 个；读法说明 API 只补到 Token 上限。再勾选「包含API时可将预算用完」：所有方案净成本 = `$100/月`，API 将剩余预算用完（订阅 $99.43 + API $0.57 = $100）；OpenCode Go 场景 $10 + API $90 = $100。取消 API 补足时隐藏且重置预算用完选项。MaaS/SCNet 8 条 lane 始终在候选，不受应用内开关影响。
- **按照自有计算标准排序**：第 6 个标签只改变组合排序键；展示的是与最省钱/额度最大等相同的可行组合，预算、额度、门槛、组合方式、账号数、模型/套餐选择、应用内/旧订阅、API 补足等组合逻辑不变。组合分 = `Σ(套餐 S_i × 账号数)`；结果摘要显示 `共 N 种可行组合 · 按自有标准排序`；结果卡片为正常组合卡片，不再显示单套餐 OWN SCORE 列表；同分按总订阅费/额度/signature 排序，取前 10。S_i 不进入任何额度/预算/可行性计算。
- **筛选时布局稳定**：结果列表变短时保留 `.results-col` 之前高度（`min-height`）并恢复 `scrollY`；左侧筛选控件不因结果数量变化被滚动裁切或移动；筛选逻辑与结果内容不变。
- **live 上游漂移校验**：`--live` 模式跳过快照精确计数/场景断言，保留结构、引用、DB、HTML、预算/额度不变量；lane coding 分校验按模型能力判定——仅当 `benchmark_models` 中该模型确有 `coding_overall` 分时才要求对应 lane 有 coding 分，允许上游新增仅有写作/抗幻觉分或无评分的模型（如 HY4 Dev / HY4 Flash Dev）。
- **字体**：`--sans` 与 `--mono` 统一改为中文快速阅读字体栈：`HarmonyOS Sans SC → MiSans → Noto Sans SC → PingFang SC → Microsoft YaHei UI → Microsoft YaHei → Segoe UI → sans-serif`；覆盖正文中文、英文、数字、表头、指标、按钮与输入控件；不改字号、布局或功能。浏览器实测 `body`/`.rc-cost`/输入控件均解析到 HarmonyOS Sans SC，页面无横向溢出，结果卡片四项指标仍为 2×2 且无文本截断。
- **浮动筛选窗拖拽**：浮窗挂载到 `document.body`（不再位于 `#view-calc` / `.calc-layout` 内，避免 `.view.active` 的 `viewIn` 动画 `transform` 或结果卡片滚动层成为 fixed 包含块）；`body:not(.calc-view-active)` 时隐藏、回到计算视图恢复；浮窗保持 `position: fixed`；按住标题栏或浮窗非控件区域左键拖拽可移动，位置通过 `--control-left/--control-top` 固定在视口内并限制在视口范围；拖拽结束后滚动背景页面（实测 `scrollY 0 → 900 → 2200 → 2800`），浮窗坐标保持不变；位置与宽度/收起状态一并保存到 `CONTROL_UI_KEY`；输入、按钮、标签、收起按钮、宽度拖拽边缘与内部滚动区交互保持原样。收起/展开（220px 标题条）、右边缘宽度拖拽（280–720px）、内部独立滚动与隐藏滚动条、结果区位置宽度均保持原行为。
- **API 直购卡片**：`CALC.apiCards` 从现有 `api_offers` + `providers` + `benchmark_models` 生成单渠道·单模型付费 API 卡（默认 1738 张候选，去重键 `provider::model_key`）；不进入 `CALC.search` 套餐组合，使用全预算与 87.1% 缓存混合价。USD 模式读取原生 USD 报价，CNY 模式读取 `api_regional_prices.json` 的国区 CNY 原生价（DeepSeek 1214、GLM-5.3），不以 fxRate 互算；0 价路由不进付费卡。付费 API 卡作为 `kind='api'` 与现有组合卡同列排序：保留前 10 个套餐候选 + 前 5 个 API 候选，排序后展示（默认显示 15 条）；`feasible_count` 仍只计套餐组合。标题为 `渠道名 · 模型名`，套餐组合内模型名保持原样。
- **API/免费公式**：`S_i_api` 使用 `T_api=budget×1e6/P_mix`、`E=(T_api/50亿)×(DS_mix/P_mix)^0.65×speed^0.35`、`P=1` 中性，以及 A/I/C/R/T 与原有硬门槛；`S_i_free` 使用有效免费额度 `Q_free`、`E=(Q_free/50亿)×speed^0.35`、`P=1`，免费零价不会得到最高价格分。缺少 `q_free_yi` 的免费项返回 `S=null` 并标记“限额未量化”，不伪造排序分数。
- **免费渠道 tab**：独立排序 tab，仅收录 `free_channels.json`（DevEco Code CLI、AtomCode、WorkBuddy/Trae/豆包签到、Tabbit 试用、OpenCode Console/Go 免费模型、OpenRouter 免费路由等 11 项）；免费项不进入其他 tab，其他模型不进入免费 tab。模型一级分类、渠道二级分类默认折叠（`free-channel-group` 无 `open`）；一级模型组默认展开。模型范围 `selectedModels` 同时限制付费 API 与免费项。
- **控件提示浮窗**：所有常驻提示（`.hint`、`.help`、`.check-row small`、`.mode-card small`、`.picker-note`、`.auto-note`）默认 `display:none`；鼠标悬停在对应控件/字段上时，`#hoverTip` 在鼠标旁显示原提示文案，移出后隐藏；文本来自原 DOM 节点，不新增/改写；动态提示（工作类型说明、额度/预算帮助、汇率状态等）悬停时读取当前文案。自动校验增加 `initHoverHints` / `data-hint-scope` / `hover-tip` 检查。
- **单平台·多账号**：组合方式新增第 5 个单选项；浏览器点击后默认参数 14 种可行、首选 `$40/月`，首选 kicker 显示「单平台·多账号」；预算 $150 时 26 种可行；OpenAI-only 结果包含 Plus×1 + Pro 100×1（$120）与 Plus×2 + Pro 100×1（$140）；同一平台重复套餐（Claude Pro 两 lane）也可行；无跨平台组合。
- **LocalStorage 参数持久化**：设置写作、门槛 70、预算 180 USD、CNY、应用内套餐、API 补足、包含API预算用完，刷新后恢复为 `writing / 70 / ¥1,278 / CNY / 应用内开 / API 补足开 / 预算用完开`，结果摘要一致（28,198 种可行，¥1,278 净成本）。保存键 `atlas_params_v1`；恢复默认参数会覆盖保存值。
- **汇率输入与自动 API**：汇率改为文本小数输入（`inputmode=decimal`），可直接输入 6.71，不再需要英文小数点；默认 6.70；CNY 下显示「自动使用公开 API 汇率」复选框与「同步最新汇率」按钮；手动输入会切回手动模式并保存。公开 API 采用 4 源并发回退：Frankfurter.app、Frankfurter.dev、currency-api.pages.dev、exchangerate-api.com；Node 实测 4 源均返回 200 且 ACAO `*`，USD/CNY 约 6.7051/6.7161/6.71；全部失败时提示已尝试 4 个源并保留当前/默认汇率。
- **智能均等化 / 额度等效化**：两个复选框默认关闭；勾选后 `smartEqual` / `quotaEquivalent` 进入计算，界面智能分标「综合智能（加权）」/「智能（加权）」；额度与每¥1效率使用等效额度。核心断言见 1.6；两者可独立/同时生效。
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
