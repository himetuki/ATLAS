# 自有计算标准（套餐级 S_i）

主上给定的评分标准已实现为计算器排序标签 **「按照自有计算标准」**（`sortTab = 'own'`）。该标签是**套餐级**评估：公式的输入均以套餐为单位，因此只比较单套餐（不把多个套餐的 S_i 强行合成组合分）；组合推荐仍由其他标签页按最省钱 / 额度 / 智能 / 效率排序。

数据参数在 `data/supplement/own_standard.json`，可审计、可调整；构建时嵌入 `calculator_data.json` 的 `own_standard`。

## 1. 公式与操作化定义

\[
S_i = 100 \times E_i^{0.44} \times I_i^{0.14} \times A_i^{0.22} \times P_i^{0.15} \times C_i^{0.05} \times (1-R_i) \times T_i
\]

权重和 \(0.44+0.14+0.22+0.15+0.05=1.00\)。

- **E_i 有效管饱度**：\(E_i = (\text{实际月可用等效任务量}_i / \text{DS基准任务量}) \times e_i\)
  - `实际月可用等效任务量`：使用套餐主模型 lane 的真实/估算月 Token 额度，并受 5 小时 / 周窗口上限约束：
    `effective_tokens = min(monthly_tokens, weekly_tokens × 52/12, five_hour_tokens × 144)`
  - 无周/5 小时字段的套餐只用月度额度；应用内套餐用其月度估算 Token（见 `supplement-new.md`）。
  - `DS基准任务量` = **50 亿 Token/月**（DS-V4.1-Flash-1214 参考；可在 `own_standard.json` 调整）。
  - \(e_i = e\_cost_i^{0.65} \times e\_speed_i^{0.35}\)。
- **e_cost_i**：`DS 混合 API 价 / 套餐主模型的混合 API 价`
  - 按题目指定缓存结构：套餐模型用 **87.1% 缓存输入 + 12.1% 未缓存输入 + 0.8% 输出**；`plan_price = 0.871×cache_read + 0.121×input + 0.008×output`；
  - 等效 DeepSeek 用 **95% 缓存命中**：`ds_price = 0.95×cache_read + 0.042×input + 0.008×output`；DS-V4.1-Flash-1214 的 API 参考价（$0.15 输入 / $0.60 输出 / $0.003 缓存读）计算得 **$0.01395/M**；
  - `e_cost = ds_price / plan_price`；模型缺少 API 参考价时回退到 lane 的 `monthly_api_usd / monthly_tokens`；
  - **不额外截断**，因此可能落在题述“约 0.5–2”之外（例如高价模型的 e_cost 很小）。
- **e_speed_i**：`clip(套餐正常态输出速度 v_i / 50, 0.70, 1.30)`；`v_i` 取模型级正常输出速度（tokens/s），未触发限速的基线；`v_ref = 50`。
- **I_i 智能达标指数**：`min(1.08, 套餐主力模型智能分 / DS-V4.1-Flash-1214 同工作类型智能分)`。
  - 主力模型 = 当前工作类型得分最高的 lane（同分取月 Token 更多者）。
  - 硬门槛：若主力模型分 < `0.85 × DS 分`，总分 ×0.3。
- **A_i 不限速可用性**：`1 − 限速频率 × 严重度`（0–1）。（频率/严重度均在 0–1。）
- **R_i 综合风险**：`max(降智频率 × 降智严重度, 封号率)`。
  - 硬门槛：封号率 > 0.10 → S = 0；降智乘积 > 0.20 → ×0.5；限速乘积 > 0.35 → ×0.5。
- **P_i 价格指数**：`clip(10 / 月费美元值, 0.25, 2)`。
- **C_i 并发指数**：`clip(实际并发 / 4, 0.5, 3)`；参考并发固定为 **4**，不按套餐换口径。
- **T_i 透明度乘数**：透明 1 / 部分透明 0.85 / 不透明 0.60。

> 与题述边界一致：速度项只使用正常态基线输出速度；限速/降智造成的掉速、断流、降质量只在 A_i、R_i 中扣，不重复乘进 e_speed。

## 2. 数据来源与参数

### 2.1 额度 → Token

- 主力/扩展套餐优先使用 ModelDial 订阅页实测或官方公告的月/周/5 小时 Token 额度（项目既有 `calculator_lanes`）。
- 5 小时 / 周窗口折算：周上限 × `52/12`、5 小时上限 × `144`（30 天 × 24/5），取三者最小值。
- 官方只公布积分/请求数而不公布 Token 的套餐，使用 `docs/supplement-new.md` 的归一化估算（官方积分包/订阅价 → API 等值 → 按 $0.20/M 折算）。
- 交叉核验参考：`https://benchlm.ai/coding-plans`（2026-12，公开限制/额度汇总）及厂商官方页。

### 2.2 速度、限速、降智、并发、透明度

- 这些参数公开程度低，`own_standard.json` 采用 **provider 级保守估算 + 个别 plan 覆盖**；不是官方 SLA，也不冒充精确测量。
- 速度取值：模型级 `model_speeds`（tokens/s）；参考：
  - Artificial Analysis LLM API Providers Leaderboard（输出速度/延迟）：`https://artificialanalysis.ai/leaderboards/providers`
  - 中国信通院《大模型词元服务性能监测报告（2026年）》：2026-08 国内模型平均 TPS 78.23、国外 112.82；用于确认 50 t/s 基准的量级合理：`https://mp.weixin.qq.com/s/YzVNXaUApgQkwSg9syl1tQ`
- 限速 / 降智风险参考的公开报告：
  - Claude Code 思考深度下降/质量回退：`https://www.infoq.cn/article/mqW0bszWH0fC8oBDcsax`
  - GPT-5.6 Sol 思考预算 960→128 的降智争议：`https://m.163.com/dy/article/L1RDB4040511ABV6.html`
  - GLM-5 发布后排队/延迟/限售/透明度问题：`https://www.sohu.com/a/989135562_161795`
  - GitHub Copilot 使用上限与不公开数值：`https://www.infoq.cn/article/U3BlkMiBlgWgLiKFth4N`
  - Cursor 慢速池变化社区反馈：`https://www.cocoloop.cn/t/topic/27774`
  - Kimi Code 模型速度/调用限制：`https://www.kimi.com/help/kimi-code/models`
- 并发：CodeArts 个人版云端 Agent 并发取官方文档（2/5/25/25）；MaaS/SCNet 采用 API 类低风险假设（2）；其余未公开并发默认 1–2；参考并发 4。
- 透明度：按是否公开精确月度额度/窗口/限制及是否有官方 SLA 线索，取 1 / 0.85 / 0.60；如 Copilot / MiniMax 记为 0.60，MaaS/SCNet 记为 1.00。
- 完整数值见 `data/supplement/own_standard.json` 的 `provider_metrics`、`model_speeds`、`plan_overrides`。

## 3. 输出与排序

- 计算器新增第 6 个排序标签：**「按照自有计算标准」**。核心池 122 个有 lane 的套餐；**排序前先按当前参数筛选**：工作类型、智能门槛、月预算（套餐月费）、额度要求（当前 API/Token 口径）、模型选择（套餐主模型只在所选模型中取最高分）、套餐多选、应用内套餐开关、旧订阅开关。默认参数（编程综合、智能 ≥65、$1,500 API、$100/月、不含应用内/旧订阅）下筛选后为 **3 个**；打开应用内/旧订阅或放宽预算/额度后数量增加。组合参数 `mode`、`maxAccounts` 不适用于单套餐自有标准（组合推荐在其他标签页）。
- 排序按 `S_i` 降序；卡片展示：
  - S、E、I、A、P、C、R、T、e_cost、e_speed、主模型、有效月额度、风险硬门槛；
  - 展开「公式输入与依据」可看月费、窗口折算、速度、限速/降智频率与严重度、封号率、并发、透明度、硬门槛。
- 当前默认参数（编程综合、智能 ≥65、额度 ≥$1,500 API、预算 ≤$100/月、不含应用内/旧订阅）筛选后 3 个，首选 S≈21.90；放宽预算/额度/门槛或打开应用内/旧订阅后，Ollama Team（S≈196.11）、WorkBuddy 国际 Ultra（S≈131.63）、WorkBuddy 旗舰版（S≈131.59）等才会出现；结果会随工作类型与参数变化。
- `S` 可能超过 100：公式以 100 为基准，但 E 可大于 1（大额度套餐）；不是百分制上限。
- 应用内套餐默认排除，只有勾选「推荐时计入只能应用内使用的套餐」后才出现在自有标准排序中；MaaS/SCNet 始终参与。Cursor 旧版同时是 legacy，仍需“包含旧订阅”；Ollama Team 团队共享已可评（但默认 $100 预算下不通过筛选）。筛选后无结果时标签保留并显示空状态，不会退回组合排序。

## 4. 已知限制

- 速度、限速、降智、封号率、并发、透明度是**估算参数**；不同地区、时段、账号档位、模型版本会显著变化。建议有实测数据后直接改 `own_standard.json`。
- `e_cost` 不截断，极端 API 价差会放大或压缩 E；题述“约 0.5–2”是常见范围，不是项目硬截断。
- 应用内套餐的 Token 为归一化估算，不是官方 Token 承诺；这些套餐也不能真正接入 API。
- 该排序只比较单套餐；组合层面没有把多个 S_i 强行合成；组合推荐请看其他标签页。
- 本页不是购买建议；价格、额度与限速/降智规则以官方和实际体验为准。
