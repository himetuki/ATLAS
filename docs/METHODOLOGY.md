# 方法说明 · 额度、能力与组合优化

本文件说明“ATLAS”从原始数据到计算结果的全部口径。所有原始数据保持原样（`raw_documents`），派生字段的规则集中在这里及 `scripts/build_dataset.mjs` 中。

---

## 1. 数据来源与时间点

| 数据 | 来源 | 时间 / 状态 |
| --- | --- | --- |
| API 价格 | `https://models.dev/api.json` | 2026-12-17 抓取；330 供应商、10,184 条报价 |
| 编程榜 v3 / 自主执行 / 模型展示名 | `https://modeldial.com/data/overview.json` | 发布 2026-12-14T13:13:22Z |
| 写作 / 抗幻觉 / 自主执行 | `https://reference.modeldial.com/*-snapshots/current.json` | 发布 2026-12-14 |
| Harness 榜 | `https://modeldial.com/data/harness-leaderboard.json` | 更新 2026-12-05 |
| 主力 41 套餐 quota（含历史） | 订阅页客户端 chunk 内嵌数据 | 页面标注数据更新 2026-12-12 |
| 扩展 31 套餐 quota | 同一 HTML 的服务端渲染分区 | 同上 |
| 官方定价 / 规则补充 | 厂商官方定价、帮助、文档页（详见 supplement 文档） | 核验 2026-12-17 |

所有 URL 之外部内容仅作为数据解析；未执行页面脚本（内嵌字面量仅在隔离 VM 中按字符串求值，见 `extract_embedded.mjs`）。

**在线刷新**：页面运行时可通过 CORS 拉取 `models.dev` 与 `reference.modeldial.com` 榜单并更新 API 价目/相关评分；订阅额度、官方目录与 `modeldial.com` 主站 JSON（overview/harness）无 CORS，需用 `scripts/refresh_all.mjs`（Node）重建。可行性矩阵、合并规则与限制见 [LIVE_DATA.md](LIVE_DATA.md)。

---

## 2. 能力分（智能）

### 2.1 当前编程能力榜 v3

ModelDial 当前页面（编程能力榜 v3）的综合分权重：

```
编程综合 = 25% × 后端工程 + 20% × 前端工程 + 25% × 自主交付 + 15% × 视觉审美 + 15% × 可维护性
```

数据源 `overview.snapshot.entries[]` 直接给出 `overall_score, backend_score, frontend_score, mainline_closure_score, aesthetic_score, maintainability_score`。

**为什么不使用 `qualityScores`**：`overview.json` 中另有一组 `qualityScores`（policy 以 `backend 30 / frontend 15 / knowledge 25 / aesthetic 15 / maintainability 15` 为权重）。这是较早的“知识轴”政策，不是当前页面的 v3 编程综合榜；本项目只用它作为历史证据保留在原始文件中。

### 2.2 每个模型取最高分档位

- 一个模型可能在多个 `reasoning_effort`、不同 `connection` 下有成绩（如 high、xhigh、max）。
- 对每个工作类型，取该模型**未被隐藏**配置中的最高分，并记录该配置的 `effort`、`connection`、`board`、发布时间。
- 已应用 `overview.hiddenModelIds` 过滤；未采用的配置仍全部保留在 `benchmark_configs` 中（`hidden = 1` 可审计）。
- 写作、抗幻觉、自主执行同理取各榜最高分。各榜题集/协议不同，**不跨榜换算**；不同工作类型之间的分数只在各自榜内可比。
- Harness 榜是工具链（Claude Code、Codex 等）的分数，**不是模型能力**，不参与组合的最高智能计算。

### 2.3 缺失值

某个模型在某个工作类型没有成绩时：该 lane 在该工作类型下不参与搜索。例如 Composer 2.5 没有任何榜单成绩，只展示在套餐卡片中；`scores = {}`。

---

## 3. 套餐额度（Quota）

### 3.1 主力 41 套餐

ModelDial 给出每条“套餐×模型”记录的：

- `monthly_api_equivalent_usd`：按参考用量结构折算的 API 标价美元；
- `monthly_tokens`：按月均 Token（通常 `weekly_tokens × 52 / 12`）；
- 五小时/周 Token 与 API 值（如有）；
- 计算链路（`calculation`：token mix、单价、周期、来源等）；
- 来源链接、样本说明、`kind`（estimate/lower/…）、`record_status`、`conflict` 等。

这些是**估算/实测参考值**：例如 Claude 来自社区/追踪表并按同档缩放，OpenAI 为隔离实测与社区交叉校验，GLM、Step、Kimi 等为官方积分/额度换算。LM 的产品池与限频会变，实际以官方为准。

### 3.2 扩展 31 套餐

- 来自 ModelDial 订阅页“多模型平台”分区，原始值只有月均价（USD）、每个模型的月均 Token 以及“每 $1 Token”；没有官方 API 等值列。
- 处理：
  1. 解析 Token 月额度（`X 亿` → `X × 1e8`），写入 `subscription_rows` / `calculator_lanes`。
  2. 对 **Grok 4.7** 与 **Claude Opus 5.5**：用主力套餐中同一模型的 `monthly_api_equivalent_usd / monthly_tokens` 中位数（Grok 4.7 ≈ 0.4043 USD/M，Claude Opus 5.5 ≈ 0.4089 USD/M）折算 API 等值，标记 `api_derived = 1`。
  3. 对 **DeepSeek V4.1 Flash 1017**：没有主力套餐 API 等值基准，本库按 DeepSeek 1214 直连标价（输入 $0.15 / 输出 $0.60 / 缓存读 $0.003 每百万 tokens）与参考编码负载（93% 缓存读、6.7% 未缓存输入、0.3% 输出）折算，混合约 **$0.01464/M tokens**；标记 `api_derived = 1`、`api_basis = derived_deepseek_reference_mix`。属估算，非官方账单。
  4. 对 **DeepSeek V4.1 Flash 1214**：为 15 个含 DeepSeek 的扩展套餐各增加一条镜像 lane（`record_id = mm1214-*`），Token 额度复制同套餐 1017 的实测值，评分使用 1214 已达榜成绩（编程 54.45、写作 77.58），API 等值按同一直连参考负载折算。**镜像额度不是官方单独承诺**，仅表示“若用 1214，按同一套餐额度估算”。1017 与 1214 同时保留，1214 评分更高。
  5. Composer 2.5：没有模型评测成绩，保留在套餐卡片但 `in_calculator` 不产生可优化 lane（scores 为空）。
  6. Ollama Team（共享）：`in_calculator = 0`，不纳入个人账号组合。
- Token 口径跨模型相加是**名义 Token**，不同模型单价/缓存结构差异很大；因此默认用 API 等值，Token 仅作为辅助口径，并在界面明确提示。DeepSeek 扩展套餐在两种口径下都可见。

### 3.3 旧订阅 / 下线模型

| 项目 | 标记 | 依据 | 默认 |
| --- | --- | --- | --- |
| 旧 SuperGrok 三档（SuperGrok / Plus / Heavy，$30/$100/$300） | `plans.legacy = 1`，对应 lane `legacy = 1` | 官方已将 xAI 与 Cursor 合并为 The X Subscription；旧档仅对存量保留 | 不参与优化（可勾选“包含旧订阅 / 即将下线模型”） |
| 旧版 Cursor Pro / Pro+ / Ultra（$20/$60/$200） | `plans.legacy = 1`，`tier = official`，无 lane | 新客已并入 Cursor / Grok 的 The X Subscription；旧版仅存量 | 只作目录展示，不参与优化 |
| Kimi K3、K3-256K 的 8 条目录 lane | `calculator_lanes.retiring = 1` | 官方公告 2026-12-18 20:00（UTC+8）从 Kimi Code Plan 下线，改用 K3.1 Pro | 不参与优化（同上开关） |

> 当前时间 2026-12-17，K3 下线公告还未到生效时刻，但评估“下个月买什么”应按在役 K3.1 Pro 计算，因此默认排除。开关可还原旧口径。

### 3.4 官方价格覆盖

- **Anthropic Ultra**：ModelDial 原始 `Max 20x · Oct 2026` 与官方 Ultra 是同一档更名；本库把展示名设为 Ultra，保留原始 plan 标签，但**不生成重复套餐**。
- **xAI**：新增 X Subscription 四档为扩展套餐（$8/$30/$100/$200），旧 SuperGrok 标 legacy；官方来源 `docs.grok.com/x-subscription/pricing`。
- **阿里云百炼 Token Plan Pro**：ModelDial 扩展表仍为旧价 $74.33；官方 2026-11-09 起中国 Token Plan Pro 为 ¥312/月。按 ModelDial 同表使用的 CNY→USD 换算率（0.14896 USD/CNY）折算为 **46.47 USD**，更新 `plans.monthly_subscription_usd` 并备注；其 Token 额度仍是 ModelDial 的旧实测（519 亿），可能不与官方 Credits 规则同步，页面已提示。
- **WorkBuddy**：ModelDial 的 $10.43/$20.85/$104.27 对应官方连续包月 7 折（¥70/¥140/¥700）；官方原价 ¥99/¥199/¥999 已入 supplement。主表保留实测口径，卡片说明折扣价；原生人民币月费已写入 `monthly_price`（CNY）。
- **火山方舟 Coding Plan**：官方 Lite ¥40/月、Pro ¥200/月；ModelDial 的 $5.96/$29.79 为美元折算。补入官方季付 9.7 折（¥116.4/¥582）与年付 9.5 折（¥456/¥2,280），活动至 2028-05-19，仅首个订阅周期；`promo_flag = has`。
- **官方目录 23 项**：Trae、Qoder、豆包工作、WorkBuddy 国际版、Cursor 旧版只公布 Credits / Dollar Usage / 免费版倍数，单列为 `tier = official`、`official_only = 1`、`in_calculator = 0`；价格、周期、优惠、来源完整入库，不进入优化器，详见 [supplement-extra.md](supplement-extra.md)。
- 其余主力套餐官方月费与 ModelDial 一致（经核验），不覆盖；官方未公开的绝对额度值不伪造。

---

## 4. 计算器的形式化定义

### 4.1 输入

- 工作类型 \(w \in \{9\}\)；
- 模型范围（可多选；默认全部可用模型）与每个模型的相对权重 \(u_i\)；
- 智能门槛 \(S\)（0–100）；
- 额度要求 \(Q\)（API 等值美元/月，或亿 Token/月）与计量方式；
- 预算 \(B\)（USD/月，按美元等值月费）；
- 组合方式：`any`（多套餐 + 同款多账号）/ `repeat`（单一套餐多账号）/ `single`（只买一份）/ `mix`（单套餐内多模型，一个账号内按权重混合）；
- 最大账号数 \(N\)（1–6；核心引擎支持到 12）；
- 额度口径：全部额度（默认）或仅达标模型额度（`strictQuota`）；
- 是否包含旧订阅 / 下线模型（默认否）；
- 套餐范围（默认全部可计算套餐；可多选指定 `plan_key` 子集）；
- 订阅时长 \(T \in \{1,3,6,12,24\}\) 个月；
- 显示币种 \(D \in \{\text{USD}, \text{CNY}\}\) 与汇率 \(r\)（默认 7.10，可调）；
- 推荐方式：`plan`（套餐组合，默认）或 `token`（只按 Token 计算；此时额度要求按 Token 亿/月解释，并使用 Token 需求 \(T_{\text{req}}\)）；
- “使用 API”复选框（`useApi`，仅 `token` 推荐方式生效）：未勾选为纯订阅推荐；勾选后把 API 按需付费计入。

### 4.2 候选 lane

一个 lane \(i\) 是该套餐该模型的一个账号档位：

\[
i = (\text{plan}, \text{model}),\quad c_i = \text{月费 USD},\quad q_i = \text{额度},\quad s_i = \text{工作类型能力分}
\]

默认过滤：`in_calculator=1`，`legacy=0`，`retiring=0`；若在套餐多选器指定了套餐，则限定 `plan_key` 属于所选集合（显式选中的旧订阅套餐允许其 plan-level legacy，但 retiring 仍受开关控制）；若在模型多选器指定了模型，则限定 `model_key` 属于所选集合（普通模式）。API 口径要求 `monthly_api_usd != null`；Token 口径要求 `monthly_tokens > 0`。官方目录套餐（`tier=official`）没有 lane，不参与优化。

**模型多选与权重**：模型多选在普通模式下只是候选集合限制——每个账号仍认领一个模型，所选模型可在不同账号或不同套餐之间配比；权重不影响普通模式。`mix` 模式则把同一套餐内所选模型（或未选时全部可用模型）按权重归一化为份额 \(w_i = u_i / \sum u_j\)，生成一个合成 lane：成本仍为套餐价格，API 额度 \(Q = \sum_i w_i q_i\)（各 \(q_i\) 为该模型在套餐内的单模型全量 API 等值），Token \(T = \sum_i w_i t_i\)，工作类型得分取 \(\max_i s_i\)（可把难题交给套餐内最强模型）。只有至少两个有当前工作类型评分的模型才会生成合成 lane；`mix` 的搜索枚举与 `any` 相同（合成 lane 可重复购买、可与其他套餐合成 lane 混搭）。每个结果保留 `mix.models`：模型、份额、权重、单模型全量额度（`api_usd` / `tokens`）、本次分配用量（`used_api_usd` / `used_tokens`）、得分，用于套餐内单个模型用量的计量与比较。

**订阅时长与周期价**：对每个套餐，`billing_options` 给出可用的月/季/年周期（`months`、`price_usd`、`native_price/native_currency`）。`planCostForMonths(plan, T, D, r)` 用完全背包求“周期长度之和恰为 \(T\)”的最低总价；没有季/年价时退回月付 × T。显示币种为 CNY 时：CN 原生套餐用官方人民币总额；USD 套餐按实时汇率 \(r\) 折算。搜索器收到的是**订阅期缩放后**的 lane：成本为 \(T\) 个月最低总价，额度与 API 等值为 \(T\) 个月累计值（API 值按显示币种）；预算 \(B_{\text{period}} = B \times T\)，额度目标 \(Q_{\text{period}} = Q \times T\)。因此可行条件等价于“折合每月成本 ≤ 每月预算”。

### 4.3 组合评价

一个组合是 lane 的多重集合 \(\{(i, k_i)\}\)，\(\sum k_i \le N\)：

- 订阅期支出：\(C = \sum k_i c_i^{(T)}\)（\(c_i^{(T)}\) 为上述 T 个月最低周期总价，已按显示币种）
- 订阅期合计额度：\(Q_{\text{tot}} = \sum k_i q_i^{(T)}\)
- 最高智能：\(S_{\text{max}} = \max_i \{s_i : k_i > 0\}\)
- 达标额度：\(Q_{\text{ok}} = \sum k_i q_i^{(T)} \cdot [s_i \ge S]\)
- 账号数：\(\sum k_i\)，套餐种数：不同 `plan_key` 的数量
- `mix` 合成 lane 的额度：\(Q_{\text{mix}} = \sum_i w_i q_i\)，\(T_{\text{mix}} = \sum_i w_i t_i\)，\(S_{\text{mix}} = \max_i s_i\)；单模型分配用量为 \(w_i q_i\) 与 \(w_i t_i\)。套餐合计额度是各模型分配用量之和，而不是各模型全量额度之和（共享额度池不重复相加）。

**可接受条件**（以订阅期总量计）：

\[
C \le B \cdot T,\quad S_{\text{max}} \ge S,\quad Q_{\text{base}} \ge Q \cdot T
\]

其中默认 \(Q_{\text{base}} = Q_{\text{tot}}\)，严格口径 \(Q_{\text{base}} = Q_{\text{ok}}\)（并先剔除 \(s_i < S\) 的 lane）。这里的 \(B,Q\) 仍是界面填写的每月预算 / 每月额度。

### 4.3.1 只按 Token 计算（纯订阅 / 使用 API 双口径）

在 `token` 推荐方式下，**预算筛选与 Token 用量筛选分开**：预算只约束套餐订阅费 \(C \le B_{\text{period}}\)；Token 需求 \(T_{\text{req}}\) 不参与套餐可行性筛选，只用于单独比较与“使用 API”时的差额计算。是否把按需付费计入，由“使用 API”复选框（`useApi`）决定。

**未勾选“使用 API”（纯订阅推荐）**
- 可行性：\(C \le B_{\text{period}}\)、\(S_{\text{max}} \ge S\)；不检查 Token 是否达到需求。
- 排序与列表：沿用原有最省钱 / 额度最大 / 智能最强 / 效率列表；`best_token_cost` 为空。
- 结果仍计算并展示 `token_required`、`token_shortfall_tokens`（正数缺口 / 负数余量）、`token_api_price`、`api_adjustment` 与 `effective_cost`（作为“若使用 API”的预览），但 **API 调整不进入预算判断与排序**。
- 若预算内纯订阅推荐已完成但 Token 总量仍不足，即题述“预算较多”场景；界面提示可勾选“使用 API”补差。

**勾选“使用 API”（按需付费计入）**
\[
p_{\text{combo}} = \frac{\sum k_i \, \text{API}_i}{\sum k_i \, \text{Tokens}_i},\qquad
\Delta_{\text{API}} = (T_{\text{req}} \times 10^8 - T_{\text{tot}}) \times p_{\text{combo}},\qquad
C_{\text{net}} = C + \Delta_{\text{API}}
\]
- \(T_{\text{req}}\) 单位为亿 Token（界面输入），\(T_{\text{tot}}\) 为订阅期实际 Token 总数；
- 当 \(T_{\text{tot}} < T_{\text{req}}\) 时，\(\Delta_{\text{API}} > 0\)，表示按 API 价补差；
- 当 \(T_{\text{tot}} > T_{\text{req}}\) 时，\(\Delta_{\text{API}} < 0\)，表示多余 Token 按 API 价折算，抵扣订阅费（净成本可能为负，属经济净值，不是现金返还）；
- 可行性：\(C \le B_{\text{period}}\)、\(C_{\text{net}} \le B_{\text{period}}\)、\(S_{\text{max}} \ge S\)；即订阅费与净成本都必须落在预算内；
- 结果附加字段：`token_only`、`api_included`、`token_required`（亿）、`token_shortfall_tokens`（实际 Token 数，负数为余量）、`token_api_price`、`api_adjustment`、`effective_cost`；
- 新增 `best_token_cost` Top-10 列表：按 `effective_cost` 升序，tie → 订阅费升序 → Token 降序 → 智能降序；
- 原有最省钱/额度最大/智能最强/效率列表仍保留（此时候选集合是“订阅费与净成本都在预算内”的组合）；界面默认展示 `best_token_cost` 标签页。
- 该模式仍支持 `any`/`repeat`/`single`/`mix` 与套餐/模型多选、订阅时长、CNY/USD。

**效率目标**（结果附加字段）：

- 统一把订阅期支出换成人民币：\(C_{\text{CNY}} = C\)（CNY 模式）或 \(C \times r\)（USD 模式）；
- 每¥1额度：API 口径 \(E_Q = Q_{\text{tot,CNY}} / C_{\text{CNY}}\)（¥等值/¥1），Token 口径 \(E_Q = Q_{\text{tot}} / C_{\text{CNY}}\)（亿 Token/¥1）；
- 每¥1智能：\(E_S = S_{\text{max}} / C_{\text{CNY}}\)（分/¥1）；
- 两者均按订阅期总价计算；由于币种换算因子在所有组合间相同，排序与 `quota/cost`、`score/cost` 等价，预剪枝可用后者。

**语义解读**：默认口径允许便宜但智能低于门槛的 model/lane 走量，因为现实里“难任务给最强模型、简单任务给便宜额度”是常见混搭策略；但必须至少有一个 lane 达到门槛。用户可切换“仅统计达标模型额度”要求全部额度都来自达标模型。这是两种不同的风险偏好，不隐瞒默认口径的宽松之处。

### 4.4 搜索与 Pareto 去支配

1. 先做同工作类型的筛选，把每条 lane 变成 `(price, quota, score)`。
2. 全局去支配：若 lane A 满足
   \[
   c_A \le c_B,\quad q_A \ge q_B,\quad s_A \ge s_B
   \]
   且至少一项严格，则 B 被 A 支配；任意含 B 的组合都可用 A 替换而不差，且账号数不变，所以 B 无需枚举。以价格升序做单遍前沿过滤。
3. 枚举：
   - `any`：按价格升序的 lane 序列做非降索引多重组合 DFS，允许同一 lane 多次（同款多账号），也允许同一套餐的不同 lane 出现在不同账号；
   - `repeat`：先按 `plan_key` 分组，只在同一 plan 的 lane 间枚举，等价于“单一套餐、可选该套餐不同模型的账号搭配”；
   - `single`：每个前沿 lane 仅买 1 份；
   - `mix`：使用合成 lane 的集合，枚举方式与 `any` 相同（可多套餐、同款多账号、不同套餐配比）；权重已在合成 lane 内归一化。
4. 剪枝：
   - 价格升序 → 预算不够就 break；
   - 后缀最大分不足 → 剪；
   - 剩余预算 × 最大额度/美元比 + 当前额度 < 目标额度 → 剪；
   - 节点上限 4,000,000（防极端浏览器卡死）；触达时 `diagnostics.truncated = true`。当前默认场景探索量为 2k–185k 节点，远低于上限。
5. 每个可行组合进入五个 Top-10 小列表（另加只按 Token 计算且勾选“使用 API”时的 `best_token_cost`，见 4.3.1）：
   - **最省钱**：cost 升序，tie → 额度降序 → 智能降序 → 账号少；
   - **额度最大**：quota 降序，tie → cost 升序 → 智能降序；
   - **智能最强**：max_score 降序，tie → cost 升序 → 额度降序；
   - **每¥1额度最大**：quota_per_cny 降序，tie → cost 升序 → 智能降序；
   - **每¥1智能最强**：score_per_cny 降序，tie → cost 升序 → 额度降序。
   - 页面默认“最省钱”列表首位作为“首选方案”；五个标签页分别展示这五个列表（各 10 条），卡片与首选方案同时显示订阅期总额、月均、额度/智能/效率/账号四项指标。
6. 诊断：无可行组合时返回原因文本、最高可用分、去支配后候选数、预算内可买候选数与（若未因分数剪枝）预算内最大额度示例。
7. 套餐多选过滤在 UI 层应用到 lane 集合（`selectedPlans`），不影响核心搜索语义；模型下拉只列出当前工作类型下、所选套餐中存在的模型。

### 4.5 结果示例（`calculator_data.json` 快照）

| 场景 | 可行组合 | 最省钱方案 | 说明 |
| --- | ---: | --- | --- |
| 编程 ≥65，$1,500 API 等值，预算 $100，≤4 账号 | 711 | **$39.99**：Claude Pro/Sonnet 5.5 + Google AI Pro/Gemini 4 Neon | 2 账号、2 套餐；合计 $1,696.56，最高分 65.22 |
| 编程 ≥65，$1,500 API 等值，预算 $100，≤6 账号 | 10,429 | 同上 | 放宽账号上限增加可行组合 |
| 写作 ≥65，$1,500 API 等值，预算 $100 | 1,214 | **$37.73**：Claude Pro/Sonnet 5.5 + MiniMax 国内 Explore/M3.1 Flash | 写作最高分由 Sonnet 提供（82.13）；M3.1 走量 |
| 编程 ≥65，50 亿 Token，预算 $100 | 2,716 | **$29.98**：Google AI Pro/Gemini 4 Neon + Cline Pass/DeepSeek V4.1 Flash 1214 | 1214 镜像 lane 与 1017 均可在两种口径参与 |
| 仅单一套餐多账号，100 亿 Token，≤4 账号 | 7 | **$60**：1×Claude Pro/Opus 5.5 + 2×Claude Pro/Sonnet 5.5 | `plan_types = 1`，账号 3 |
| 只买一份，50 亿 Token，预算 $100 | 2 | **$100**：Claude Max/Opus 5.5 | 单份方案；最高智能是 OpenAI Pro 100/GPT-6.3 Astra |
| 严格口径，编程 ≥70，$1,000 API，预算 $60 | 7 | **$20**：Claude Pro/Opus 5.5 | 未达标模型额度不计 |
| 编程门槛 99（>最高 75.5） | 0 | 无 | 返回原因；诊断不显示“预算内额度 0” |
| 全 CNY 默认参数（汇率 7.10，预算 ¥710，额度 ¥10,650） | 744 | **¥283.93**：同组合 | CN 原生套餐用官方人民币价 |
| 12 个月 USD（其余默认） | 947 | **$452.41/年**：Claude Pro/Opus 5.5 + MiniMax 国内 Go/M3.1 Flash + StepFun 国内 Plus/Step 5 | 年付/季付折扣生效 |
| 全 CNY + 12 个月 | 950 | **¥3,130/年**：同上组合 | 折合 ¥260.8/月 |
| DeepSeek V4.1 Flash 1214 限定，编程 ≥50，50 API，预算 $100 | 66 | **$9.99**：Cline Pass/DeepSeek V4.1 Flash 1214 | 1214 镜像 lane 可用 |
| 模型多选 Opus 5.5 + Sonnet 5.5，普通模式，编程 ≥65，$1,500 API，预算 $100 | 10 | **$40**：2×Claude Pro，分别用 Sonnet 5.5 / Opus 5.5 | 16 条候选 lane；两个模型在不同账号配比 |
| 单套餐内多模型，Opus 5.5:Sonnet 5.5 = 1:3，编程 ≥65，$1,500 API，预算 $100 | 4 | **$40**：2×Claude Pro，每个账号内 Sonnet 75% / Opus 25% | 每账号 API $1,225.25；2 账号合计 $2,450.50；单模型全量 Sonnet $1,241 / Opus $1,178，不重复相加 |
| 单套餐内多模型，默认全部模型，编程 ≥65，$1,500 API，预算 $100 | 191 | **$39.99**：Claude Pro（Sonnet/Opus 各 50%）+ Google AI Pro（Gemini 三模型各 33%） | 46 条套餐合成 lane；套餐内模型用量明细随结果输出 |
| 只按 Token 计算（未使用 API），50 亿 Token，编程 ≥65，预算 $100，≤4 账号 | 3,826 | **$19.99** 纯订阅：AI Pro · Antigravity/Gemini 4 Neon | Token 总量 8.3 亿 / 需求 50 亿，缺口 41.7 亿；Token 需求不参与可行性筛选；API 预览净成本 $2,295.06 不计入排序 |
| 只按 Token 计算 + 使用 API，50 亿 Token，编程 ≥65，预算 $100，≤4 账号 | 2,739 | **-$4,336.98** 净成本：订阅 $99.43 - 多余 Token 折算 $4,436.41 | Token 总量 281 亿 / 需求 50 亿；多余 Token 按组合加权 API 价折算，净成本为负（经济净值，不是现金返还） |
| 只按 Token 计算（未使用 API），仅 OpenCode Go，需求 100 亿，预算 $100，1 账号 | 1 | **$10** 纯订阅 | 套餐 45.9 亿 Token，缺口 54.1 亿；API 不计入 |
| 只按 Token 计算 + 使用 API，仅 OpenCode Go，需求 100 亿，预算 $100，1 账号 | 1 | **$89.20** 净成本：订阅 $10 + API 补差 $79.20 | API 调整为正（补差） |
| 每¥1额度最大（默认参数） | — | 首位 3×Claude Pro + 1×Pro/Opus 5.5，quota_per_cny ≈ 61.26 | 每¥1智能最强首位为 Plus·GPT-6.3 Astra + Pro·Sonnet 5.5 |

> “最省钱”是按订阅期总价最小；不同预算下“额度最大”可能不是同一方案（例如默认场景 $100 内最大额度为 Claude Max/Opus 5.5 的 $5,725，而不是最便宜的 $39.99 组合）。效率目标对 12 个月场景使用订阅期总价，故 `score_per_cny` 会比 1 个月低约 12 倍，这是分母（总支出）变大的预期结果。

---

## 5. 实现与性能

- 核心：`site/calc-core.js`（UMD，无依赖），浏览器内直接运行；Node 中可由 `require` 用于测试。
- 复杂度：经过全局 Pareto 过滤后，典型场景只剩 13–29 条候选；枚举的自组合数量级在 10³–10⁵，实测典型求解 2–20 ms，最大账号 6 的较宽场景约 90 ms（本机 2026-12-17）。
- 页面端到端不发送任何网络请求；`site/index.html` 内联数据、样式、核心与 UI（无外部 script/stylesheet）。
- 当预算极高等宽泛场景导致搜索变慢时，可减少账号上限或先降低 Pareto 候选数；当前 UI 账号上限为 6。

---

## 6. 已知偏差与限制（必读）

1. **额度不是账单**：所有额度是 ModelDial 的估算/实测；同套餐不同模型共享池、限频、上下文超限计费、地区规则都可能使真实可用量不同。本工具按“每账号认领一个模型档位”的保守假设组合，不能保证共享池同时全额提取。
2. **智能是榜单代理指标**：评测题集不等于你的真实工作负载；分数差 1–2 分不应被过度解读。不同榜单的分数不可跨榜相加或换算。
3. **扩展套餐的 API 等值是推导值**：Grok 4.7 / Claude Opus 5.5 用同模型主力行中位数折算；DeepSeek 1017 / 1214 按 1214 直连价与参考编码负载折算（约 $0.01464/M）。Token 口径是名义 Token 相加，对不同模型不等值。DeepSeek 1214 的套餐 Token 额度是 1017 实测的镜像估算，官方并未单独承诺每个套餐都支持 1214 或同等额度。
4. **官方价与实测额度的错位**：官方最新价可能已变化（如阿里云百炼 Pro 降为 ¥312），而额度实测仍来自旧价格/旧规则；本库对 Aliyun Pro 只更新价格、没有伪造新额度。WorkBuddy 使用连续包月折扣价口径；CN 原生套餐在 CNY 模式使用官方人民币价。
5. **地区/税费/周期/优惠**：主表多数为美元/人民币月付标准价，未计税；季付/年付价写入 `billing_options`，首月/首购/学生/团队/企业价与活动规则写入 `promo_note` 或 `supplement_plans`，不用于订阅期最低价（避免把一次性优惠当长期价）。优惠标记 `has/none/unknown` 只表示调研时官方页面记录，不构成承诺。
6. **官方目录不参与优化**：Trae、Qoder、豆包工作、WorkBuddy 国际版、Cursor 旧版只公布 Credits / Dollar Usage / 免费版倍数，无法与 Token/API 等值统一；它们没有 lane，`in_calculator = 0`，即使多选器可见也不能被选中参与组合。
7. **单套餐内多模型的份额是估算**：`mix` 假设套餐额度池按权重在模型间分配；单模型用量 = 份额 × 单模型全量额度。真实扣减按模型单价、缓存、工具调用与任务产物计算，可能偏离；共享池不能重复相加。权重只表示使用份额，不代表官方允许的模型路由或计费比例。套餐内模型比较只在同一套餐内进行，不跨套餐比较单模型额度。
8. **只按 Token 计算的净成本是经济净值**：Token 加权 API 价取组合的 `total_api_usd / total_tokens`，并假设差额可在同一加权价格补买或折算；套餐 Token 超过需求时，多余 Token 的 API 价值会抵扣订阅费，净成本可能为负。该数值不是现金返还、不能提现，也不代表实际 API 账单；没有把“纯 API 无订阅”作为独立候选，只对已选套餐做 Token 差额折算。未勾选“使用 API”时 API 调整不进入预算判断与排序；Token 需求与预算筛选分开，Token 需求不是套餐可行性筛选条件。
9. **同款多账号的可行性**：平台可能限制同支付方式、设备、IP、地区或家庭组；本工具只做“买 N 份”的算术，不保证账号可注册或不被风控，也禁止用于转售/共享。
10. **API 价格是第三方聚合**：models.dev 可能滞后、未含税、未反映企业折扣、Batch、缓存写、长上下文/音频/推理 token 加价；完整阶梯价在 `api_price_tiers`，购买以官方账单为准。全人民币模式下的 API 表换算仅用于展示，不改变原始 USD 报价。
11. **汇率与币种**：默认 1 USD = 7.10 CNY，可调；CN 原生套餐在 CNY 模式用官方人民币价，USD 套餐用实时汇率换算；切回 USD 时，CN 套餐仍按其美元等值（构建时 ModelDial 换算率或补充价格）展示。汇率不是投资/结算汇率，仅用于本工具比较。
12. **快照时效**：2026-12-17。之后的新模型、调价、停售、额度变更未自动追踪；可用 `scripts/` 重建。

---

## 7. 复现

见根目录 [README](../README.md#数据库与重建)。所有随机/非确定性因素：无（搜索与排序均为确定性；tie-break 用稳定字符串/声明顺序）。抓取时间与站点更新会使新快照数值不同，但本次交付的原始数据、数据库与 HTML 是同一快照的一致产物。
