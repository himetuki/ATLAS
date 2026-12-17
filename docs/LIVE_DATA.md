# 在线数据更新 · 可行性与实现

> 结论：**可以部分在线更新，但不能完全靠浏览器刷新全部数据。**
> 本页面采用“**静态内嵌快照 + 浏览器在线刷新（CORS 可用源） + Node 全量重建（无 CORS / 需解码源）**”的混合方案。

## 1. 数据源可行性矩阵

2026-12-17 实测（Node `fetch` 带 `Origin: http://127.0.0.1:8792`）：

| 数据 | 端点 | CORS | 浏览器直接刷新 | 说明 |
| --- | --- | --- | --- | --- |
| models.dev API 全量目录与价格 | `https://models.dev/api.json` | `Access-Control-Allow-Origin: *` | ✅ | 约 7.0 MB；可直接覆盖 `DATA.api_offers`、benchmark 直连 API 价、供应商/规范模型计数 |
| ModelDial 写作榜 | `https://reference.modeldial.com/writing-snapshots/current.json` | `*` | ✅ | 行结构 `rows[].model_id` / `summary.score`；可更新 `CAL.benchmark_models.best_scores.writing` 与 lane 的 writing 分 |
| ModelDial 抗幻觉榜 | `https://reference.modeldial.com/anti-hallucination-snapshots/current.json` | `*` | ✅ | `rows[].model_id` / `score`；更新 `anti_hallucination` |
| ModelDial 自主执行榜 | `https://reference.modeldial.com/autonomous-execution-snapshots/current.json` | `*` | ✅ | `rows[].model_id` / `summary.score`；更新 `autonomous_execution` |
| ModelDial 编程总览（v3 五轴） | `https://modeldial.com/data/overview.json` | 无 `ACAO` | ❌ | 浏览器跨域被阻止；且需重建 `benchmark_models`/`lanes` 的编程评分 |
| ModelDial Harness 榜 | `https://modeldial.com/data/harness-leaderboard.json` | 无 `ACAO` | ❌ | 浏览器跨域被阻止；Node 重建 |
| ModelDial 订阅页（主力 41 套餐） | `https://modeldial.com/subscriptions` | 无 `ACAO` | ❌ | 需抓取 HTML 并动态发现 Next.js chunk，再解码其中的 `JSON.parse('…')` 字面量 |
| ModelDial 扩展套餐（31 个） | 同一 HTML 服务端渲染分区 | 无 `ACAO` | ❌ | 需 lxml 解析 13 个多模型平台分区 |
| 官方目录（Trae/Qoder/豆包/WorkBuddy 国际/Cursor 旧版） | 各厂商官方页 | 多数无 CORS | ❌ | 需 Node 抓取 + 人工/脚本核对；无法在浏览器直接抓取 |
| 官方定价补充（210+23 条） | 本地 `data/supplement/` | 本地 | ❌ | 由研究/脚本维护；属于构建输入 |
| ModelDial 状态摘要 | `https://modeldial.com/api/status/summary` | `*` | ✅（可选） | 动态信号；本项目不用于能力分/优化器，页面未纳入实时合并 |

> 注：CORS 头以实际响应为准；`modeldial.com` 主站 JSON 与订阅页没有 `Access-Control-Allow-Origin`，所以**浏览器直接 `fetch` 会被同源策略拦截**。参考榜在 `reference.modeldial.com` 子域，带 `*`。

## 2. 已实现的浏览器在线刷新

文件：`site/app.js`（构建后内联进 `site/index.html`）。

### 2.1 触发方式
- 顶栏 **在线更新** 按钮（`#liveBtn`）或数据与来源页的“刷新在线数据”按钮。
- 页面加载后自动尝试一次：距上次成功更新超过 6 小时才自动执行（`localStorage.atlas_live_at`），且 `navigator.onLine` 为真；不阻塞首屏。
- `?nolive=1` 禁用自动刷新（测试/离线演示用）；手动按钮仍可用。
- `?liveBase=http://127.0.0.1:8793` 可把四个在线端点指向自建 CORS 代理（测试或受限网络）；也可在页面加载前设置 `window.__ATLAS_LIVE_ENDPOINTS__`。代理路径约定见下。

### 2.2 合并规则
- **models.dev**：按 `provider_id/model_id` 覆盖/新增紧凑报价行；同步 `DATA.providers`、`provider_offer_counts`、`CAL.meta.counts.api_offers/api_providers/api_canonical_models/api_price_tiers`。benchmark 的直连 API 价按 `models_dev_canonical_id` 的 lab 直连规则重算（与 `build_dataset.mjs` 同规则）。
- **reference 榜单**：`model_id` 经别名表（与 `build_dataset.mjs` 的 `modelAlias` 同步）映射到 `model_key`；同一模型取最高分；更新 `CAL.benchmark_models[].best_scores[wt]`、`scoring[wt]` 与所有 `CAL.lanes[].scores[wt]`，然后重新运行计算器。
- 订阅额度（`monthly_api_usd` / `monthly_tokens`）**不随 models.dev 实时价重算**：它们是 ModelDial 的实测/估算额度，改动会影响优化器语义；实时刷新只更新 API 价目表与榜单分数。
- 在线刷新结果只存在当前页面内存；**刷新/重新打开页面后回到内嵌快照**，随后按 6 小时节流再次自动刷新。需要持久更新请用 Node 重建 HTML/DB。

### 2.3 状态与失败回退
- 顶栏按钮状态：`在线更新` → `更新中…` → `已更新` / 失败（红色）。
- 数据与来源页显示本次会话更新时间、成功/失败源；失败时保留内嵌快照，不破坏页面。
- 全部源失败时仍可离线使用静态数据。
- 抓取内容只作为数据解析；字符串通过现有 `esc()` 输出，不执行远端 HTML/JS。

### 2.4 实测
- 直接浏览器 fetch（真实 Chrome headless）：`models.dev/api.json` 返回 200、330 家供应商；`reference.modeldial.com/writing-snapshots/current.json` 返回 200。
- 本地 CORS 代理（用真实 raw 快照 + 故意改动 `openai/gpt-6.3-astra` input 8→9.99、writing 首行 94.09→99.99）验证合并：
  - `CAL.benchmark_models[gpt-6.3-astra].api_direct_input` 8 → 9.99；
  - `CAL.benchmark_models[gemini-4-carbon].best_scores.writing` 94.09 → 99.99；
  - `CAL.lanes[gemini-4-carbon].scores.writing` 同步为 99.99；
  - API 表/智能榜重渲染，`DATA.live_api` / `DATA.live_ref` 记录来源与时间，状态变为“已更新”。
- 测试环境的 Obscura 浏览器有 TLS 证书校验问题，故其直连失败；真实 Chrome headless 直连成功。这是测试环境差异，不是 CORS 问题。

## 3. Node 全量刷新（订阅/官方目录/主站数据）

文件：`scripts/refresh_all.mjs`。

```powershell
cd ai-subscription-lab
node scripts/refresh_all.mjs                # 抓取 + 解码 + 重建 DB/HTML + verify
node scripts/refresh_all.mjs --no-fetch     # 用当前 data/raw 重建
node scripts/refresh_all.mjs --skip-verify  # 跳过 verify
```

执行顺序：`fetch_raw.mjs` → `extract_embedded.mjs` → `extract_multimodel.py` → `build_extra_plans.mjs` → `merge_supplement.mjs` → `build_dataset.mjs` → `build_db.mjs` → `build_site.mjs` → `verify.mjs`。

- 这是**唯一能更新订阅额度、官方目录、ModelDial 主站 JSON（overview/harness）**的方式；输出仍是静态 HTML + SQLite。
- `fetch_raw.mjs` 不再固定 chunk hash：先抓 `modeldial_subscriptions.html`，再解析其中的 `<script src>`，下载并筛选包含 `monthly_subscription_usd` / `profiles` 标记的 chunk，保存为 `modeldial_chunk_*.js`；`extract_embedded.mjs` 优先扫描这些动态 chunk（旧固定 chunk 仅作为离线回退）。
- `refresh_all.mjs` 以 `--strict` 调用 `fetch_raw.mjs`：关键源（models.dev、overview、三个 reference、subscriptions HTML、动态 chunk）缺失时失败，不继续重建/发布。
- 自动化：可用 Windows 任务计划程序 / cron 定时运行 `node scripts/refresh_all.mjs`；GitHub Pages + GitHub Actions 的完整部署方式见 [GITHUB_PAGES.md](GITHUB_PAGES.md)。
- `PYTHON` 环境变量可覆盖 Python 可执行文件（默认 `python`）。

## 4. 可选 CORS 代理约定（`?liveBase=`）

浏览器/网络环境无法直连时，可自建只读代理，把下列路径映射到上游：

| 代理路径 | 上游 |
| --- | --- |
| `/models.dev/api.json` | `https://models.dev/api.json` |
| `/reference.modeldial.com/writing-snapshots/current.json` | 同上游路径 |
| `/reference.modeldial.com/anti-hallucination-snapshots/current.json` | 同上游路径 |
| `/reference.modeldial.com/autonomous-execution-snapshots/current.json` | 同上游路径 |

代理需返回 `Access-Control-Allow-Origin`（如 `*`）。本仓库不内置代理服务，避免把外部抓取变成常驻网络服务；页面只消费只读 JSON。

## 5. 限制

- 浏览器刷新不更新订阅套餐/官方目录/主站 overview/harness；这些仍以构建快照为准。
- 在线刷新不持久化；如需长期保存，运行 Node 全量刷新并重新发布 HTML。
- models.dev 是第三方聚合，可能有滞后、缺字段或结构变更；合并函数对缺失字段容错（`null`），但新结构可能需要更新脚本。
- 参考榜 `model_id` 别名表若出现新模型，需补充 `site/app.js` 的 `LIVE_MODEL_ALIAS`（与 `build_dataset.mjs` 同步）；未匹配的新模型不会覆盖现有分数。
- 在线刷新只用于数据展示/计算参考，不构成购买建议；所有价格与额度以官方为准。
- GitHub Pages 是静态托管，不能运行 Node；订阅数据靠 GitHub Actions 定时/手动全量重建并发布。浏览器在线刷新与 CI 更新是互补关系，详见 [GITHUB_PAGES.md](GITHUB_PAGES.md)。
