# ATLAS · AI 订阅组合实验室

> 一次关于 AI 套餐、API 价格与模型智能数据的完整采集、建模与组合优化。
> 快照日期：**2026-12-17**（ModelDial 套餐页数据更新 2026-12-12；榜单快照 2026-12-14）

本项目调查了 **modeldial.com** 与 **models.dev** 的公开数据接口，将原始数据、清洗结果与补充的官方定价统一入库，并交付一个**单文件离线可用的订阅组合计算器**。

---

## 交付物

| 文件 | 说明 |
| --- | --- |
| [`site/index.html`](site/index.html) | 单文件 HTML（约 2.0 MB）：计算器 + 套餐全景 + 10,184 条 API 价目 + 9 类智能榜 + 数据来源与 SQL 示例。离线可用，无外部请求。 |
| [`db/ai_pricing.db`](db/ai_pricing.db) | SQLite 主数据库（约 33 MiB，19 张表 + 2 个视图）：API 全字段报价、95 个目录套餐（72 实测 + 23 官方目录）、170 条套餐×模型 lane、评测、Harness、官方补充价、原始文档快照。 |
| [`data/processed/dataset.json`](data/processed/dataset.json) | 去除重型 API 表后的分析数据集：套餐、额度行、榜单配置、模型分数、工作负载画像。 |
| [`data/processed/calculator_data.json`](data/processed/calculator_data.json) | 计算器紧凑数据集：95 个目录套餐、170 条 lane、70 个模型、9 个工作类型；含促销/周期价/原生人民币价字段。 |
| [`data/processed/api_offers.ndjson`](data/processed/api_offers.ndjson) 等 | 流式导出：`api_offers`（10,184）、`api_price_tiers`（1,147）、`api_canonical_models`（1,571）、`api_providers`（330）。 |
| [`data/raw/`](data/raw/) | 全部原始快照与 `_fetch_manifest.json`（URL、抓取时间、字节数、SHA-256）。 |
| [`data/supplement/`](data/supplement/) | 官方定价核验原始结果（west 79 条 + cn 131 条 + extra 23 条 = 233 条）与合并结果（107 条当前月付标准价）。 |
| [`docs/DATA_DICTIONARY.md`](docs/DATA_DICTIONARY.md) | 数据库表结构、字段含义、映射规则与常用查询。 |
| [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md) | 额度口径、智能合成、组合搜索算法、扩展套餐折算、订阅时长/币种/效率口径与已知边界。 |
| [`docs/supplement-west.md`](docs/supplement-west.md) / [`docs/supplement-cn.md`](docs/supplement-cn.md) / [`docs/supplement-extra.md`](docs/supplement-extra.md) | 官方定价逐项来源、差异与未核实项。 |
| [`docs/VERIFICATION.md`](docs/VERIFICATION.md) | 自动校验与浏览器端到端验证记录。 |
| [`docs/LIVE_DATA.md`](docs/LIVE_DATA.md) | 在线刷新可行性矩阵、CORS 实测、浏览器合并规则与 Node 全量重建方式。 |
| [`docs/GITHUB_PAGES.md`](docs/GITHUB_PAGES.md) | GitHub Pages + Actions 部署/定时更新说明、首次启用步骤与边界。 |
| [`.github/workflows/pages.yml`](.github/workflows/pages.yml) | GitHub Actions：每日/手动抓取重建 → verify → 发布 `site/` 到 Pages。 |
| [`scripts/refresh_all.mjs`](scripts/refresh_all.mjs) | Node 全量刷新编排：抓取 → 解码 → 重建 DB/HTML → verify；可接任务计划程序/cron。 |

---

## 核心数字

| 项目 | 数量 |
| --- | ---: |
| models.dev 供应商 | 330 |
| 供应商×模型 API 报价 | 10,184 |
| 规范模型（models.dev 去重） | 1,571 |
| 阶梯 / 上下文档位价 | 1,147 |
| ModelDial 实测套餐（当前目录） | 72（41 主力 + 31 多模型平台扩展） |
| 官方目录套餐（不计入优化器） | 23（Trae 8、Qoder 6、豆包工作 3、WorkBuddy 国际 3、Cursor 旧版 3） |
| 套餐目录合计 / 套餐组总数（含历史） | 95 / 184 |
| 套餐×模型额度记录 | 305（核心 251 + 扩展 39 + 1214 镜像 15） |
| 计算器 lane | 170（158 在役：154 已评分 + 4 未评分 Composer；另有 8 下线、3 旧 Grok、1 团队） |
| DeepSeek V4.1 Flash 1214 镜像 lane | 15（1017 lane 16，含 1 个团队） |
| 评测配置 / 模型×能力最高分 | 361 / 545 |
| 能力维度（工作类型） | 9 |
| 官方定价补充条目 | 233（107 条当前月付标准价展示在页面） |
| 原始文档快照 | 27 |

> 精确口径：开关“包含旧订阅/即将下线模型”关闭时，进入优化器的候选是 **158 条 lane：154 条已评分且有 API 等值额度，4 条为未评分 Composer 2.5**。Ollama Team 为团队共享套餐，不纳入个人组合；旧 SuperGrok 三档、Kimi K3/K3-256K 与旧版 Cursor 默认不参与。DeepSeek V4.1 Flash 1017 与 1214 的扩展套餐按参考编码负载估算 API 等值（约 $0.01464/M tokens）；1214 的套餐 Token 额度是 1017 实测值的镜像估算，不是官方单独承诺。

---

## 接口调查结论

### models.dev

- 公开主接口：`GET https://models.dev/api.json` — 匿名、无需 Key、允许跨域，单次约 **7.0 MB**。
- 顶层是 `{ [providerId]: { id, env, npm, api, name, doc, models } }`；每个 `models[]` 含：
  `id/name/family/description`、`attachment`、`reasoning` + `reasoning_options`、`tool_call`、`interleaved`、`structured_output`、模态、`limit.{context,input,output}`、`open_weights`、`cost.{input,output,cache_read,cache_write,reasoning,context_over_200k,tiers,…}`、`status/type/experimental`、`canonical_model_id`。
- 价格单位：**USD / 1M tokens**；阶梯价在 `cost.tiers[]`（已单独展开到 `api_price_tiers`）。
- 规范化：以 `canonical_model_id`（缺失时回退到 `provider/model`）聚合；直连厂商报价优先作为展示价，同时保留 `min/max` 区间与全部报价。
- 许可：models.dev 为开源社区数据集，使用时应保留来源署名；具体条款以 [github.com/sst/models.dev](https://github.com/sst/models.dev) 为准。

### ModelDial

公开文档（`/agent`、`/openapi-v1.json`、`/modeldial-skill/SKILL.md`、`/llms.txt`）列出的是评测/榜单接口，**不包含订阅套餐 JSON API**。实际调查结果：

| 数据 | 入口 | 备注 |
| --- | --- | --- |
| 当前五轴总览 | `GET https://modeldial.com/data/overview.json` | 2.29 MB；当前编程榜 v3、152 条配置、自主执行、旧 `qualityScores`、展示名、发布时间。 |
| 写作榜 | `GET https://reference.modeldial.com/writing-snapshots/current.json` | 46 条配置，2026-12-14。 |
| 抗幻觉榜 | `GET https://reference.modeldial.com/anti-hallucination-snapshots/current.json` | 43 个模型，2026-12-14。 |
| 自主执行榜 | `GET https://reference.modeldial.com/autonomous-execution-snapshots/current.json` | 120 个配置 / 65 个模型，2026-12-14。 |
| Harness 榜 | `GET https://modeldial.com/data/harness-leaderboard.json` | 25 款工具链 × 8 类场景；独立口径，不参与模型分。 |
| 订阅额度（主力 41 套餐） | `https://modeldial.com/subscriptions` 的客户端 chunk | 无公开 JSON 接口。数据以 `JSON.parse('…')` 字符串字面量内嵌在 Next.js chunk（本快照 `188oe22i_rikm.js`、`1qnb0sseqiv08.js`）中：**251 条**套餐×模型记录 + 251 个计算器条目 + 25 个费用画像。用隔离 VM 当纯字符串解码，见 [`scripts/extract_embedded.mjs`](scripts/extract_embedded.mjs)。 |
| 订阅额度（扩展 31 套餐） | 同一 HTML 的服务端渲染分区 | **不在**内嵌数组里；13 个多模型平台（X Subscription、GitHub Copilot、Factory Droid、Devin、Kiro、WorkBuddy、阿里云百炼、火山方舟、OpenCode、Command Code、Cline、OpenDesign、Ollama）由服务端渲染。用 lxml 解析，见 [`scripts/extract_multimodel.py`](scripts/extract_multimodel.py)。 |
| 旧 V1 三轴兼容接口 | `https://modeldial.com/api/v1/radar/*` | 保留原始快照，**不用于计算**（当前五轴口径不同）。 |
| 降智/状态摘要 | `GET https://modeldial.com/api/status/summary` | 动态信号，保留原始快照，不进入能力分。 |
| OpenAPI / Skill | `https://modeldial.com/openapi-v1.json`、`https://modeldial.com/modeldial-skill/SKILL.md` | V1 文档；注意其权重描述（30/15/25/15/15）与当前页面 v3（25/20/25/15/15）不一致，本项目以当前视频/页面实际发布的 `overall_score` 为准。 |

ModelDial 公开数据许可为 **CC BY 4.0**（见 `/data-license`），使用请署名 ModelDial 及来源批次。

---

## 关键数据发现（以最新官方消息为准）

1. **Claude Ultra 取代 Max 20x**：官方明确 Max 20x 现名 Ultra，$200/月，同一档不重复计费。计算器只保留 `claude-ultra` 一个 $200 档，并在备注中保留原始记录名 `Max 20x · Oct 2026`。
2. **xAI 与 Cursor 合并为 The X Subscription**：新客四档 **Plus $8 / Premium $30 / Super $100 / Ultra $200**；旧 SuperGrok 三档（$30/$100/$300）仅存量保留，标记为 `legacy` 默认不参与优化，但可勾选纳入。新 X Subscription 的 Grok 4.7 额度已作为扩展套餐入计算器；旧版 Cursor Pro/Pro+/Ultra 仅存量、单列官方目录，分组统一为 **Cursor / Grok**。
3. **GitHub Copilot 新增 Max $100**（Pro $10 / Pro+ $39 / Max $100；官方为 credits 口径）；Factory、Devin、Kiro 当前价及额度也纳入扩展套餐（ModelDial 的 Token 实测折算）。
4. **阿里云百炼换代**：旧 Coding Plan 逐步退场；新 Token Plan CN **¥39/¥79/¥139/¥312**、INTL **$6/$10/$18/$43**。ModelDial 的 Pro 旧价 $74.33 已过时，本库按官方价 ¥312 折算为 **$46.47** 并附注。
5. **Kimi 规则变化**：K3 与 K3-256K 将于 **2026-12-18 20:00（UTC+8）** 从 Kimi Code Plan 下线，改用 K3.1 Pro；相关 8 条 lane 标记 `retiring`，默认不参与优化。中国四档价格 ¥99/¥199/¥699/¥1399 官方一致。
6. **MiniMax 国际新增 Scale $200**（基准只到 Build $132）；StepFun 国际 Flash Plus/Pro/Max $9.99/$29/$59；小米 MiMo 官方额度已升至 41/110/380/820 亿 Credits（首购 88 折、年付 88 折、夜间 0.8×，无 5 小时/周限额）。这些官方 variant 全部保存在 `supplement_plans`，页面“套餐全景”可展开查看。
7. **Kimi 国际站、StepFun 国际站、腾讯混元/TokenHub、WorkBuddy/CodeBuddy** 的完整价格与额度规则已补充入库，详见 [官方补充文档](docs/supplement-cn.md)。
8. **Trae / Qoder / 豆包工作 / WorkBuddy 国际版 / Cursor 旧版补齐为官方目录**：Trae CN Lite/Pro/Pro+/Ultra 单月 ¥49/¥99/¥239/¥699（连续包月 ¥45/¥89/¥219/¥629，付费新客首月 Lite ¥39 / Pro ¥69，年付 ¥490/¥990/¥2,390/¥6,990）；Trae International $8/$20/$60/$200（年付 $80/$200/$600/$2,000）；Qoder CN ¥59/¥169、Qoder Global $10/$20/$60/$200；豆包订阅 ¥68/¥200/¥500（5×/20×/50× 免费版额度）；WorkBuddy 国际 Pro/Pro+/Ultra 连续包月 $10/$25/$100、年付 $96/$240/$960；Cursor 旧版 Pro/Pro+/Ultra $20/$60/$200（legacy）。这些套餐官方只公布 Credits / Dollar Usage / 免费版倍数，**不进入优化器**，但可在套餐全景查看、在套餐多选器里看到并标灰。详见 [supplement-extra.md](docs/supplement-extra.md)。
9. **DeepSeek-V4.1-Flash-1214 补入计算器**：ModelDial 当前订阅页只给 1017 的实测 Token；本库给 15 个 DeepSeek 套餐增加 1214 模型档（`model_key = deepseek-v4.1-flash-1214`），Token 额度镜像 1017 实测值，评分用 1214 已达榜成绩（编程 54.45、写作 77.58），API 等值按 DeepSeek 1214 直连价（输入 $0.15 / 输出 $0.60 / 缓存读 $0.003 每百万）与参考编码负载（93% 缓存读、6.7% 未缓存输入、0.3% 输出，混合约 $0.01464/M）折算。1017 与 1214 扩展套餐因此都能在默认 API 口径下参与；1214 额度属镜像估算，已在 lane evidence 与文档注明。
10. **WorkBuddy CN / 阿里云百炼 / 火山方舟改用原生人民币价**：WorkBuddy CN ¥70/¥140/¥700、阿里云百炼 ¥39/¥79/¥139/¥312（Pro 已按官方 2026-11-09 降价）、火山方舟 Coding Plan ¥40/¥200；同时保留美元参考价。火山方舟补入官方季付 9.7 折（¥116.4/¥582）与年付 9.5 折（¥456/¥2,280，活动至 2028-05-19，仅首个周期）。
11. **新增计算器能力**：全站 USD/CNY 币种切换（默认 1 USD = 7.10 CNY，可调，CN 原生套餐直接用官方人民币价）、1/3/6/12/24 个月订阅时长（按官方季付/年付总额取最低组合）、套餐多选器（按厂商/套餐/模型搜索，可全选/清空/仅当前在役）、促销标记（有优惠 / 未见新订阅优惠 / 优惠待核实）与套餐全景优惠筛选、每¥1额度最大与每¥1智能最强两个新排序目标。
12. **订阅时长与优惠数据**：GLM（季 8 折/年 7 折）、Kimi（年付 ¥948/¥1,908/¥6,708/¥13,428）、MiniMax（年付 10 个月价）、StepFun（季/年价）、MiMo（首购 88 折/年付 88 折/夜间 0.8×）、X Subscription 年付、WorkBuddy CN 年付、火山方舟季/年付已写入 `billing_options`；没有季/年价的套餐按月度价累加，不编造折扣。
13. **模型多选与单套餐内多模型**：模型范围从单选升级为多选（28 个可选模型，可设置相对权重）。普通模式下所选模型只限制候选集合，不同账号/套餐之间可混搭；新增“单套餐内多模型”模式，一个账号使用同一套餐内的多个模型，按权重归一化为份额，单模型用量 = 份额 × 单模型全量额度，套餐合计额度为各模型用量之和（共享池不重复相加）。每个多模型结果展示套餐内各模型的用量、全量额度、Token、得分与份额；套餐全景每张实测卡片可展开“套餐内模型用量与比较”，按当前工作类型在套餐内模型之间比较 API 等值、Token、得分与相对最高额度。
14. **只按 Token 计算推荐（纯订阅 / 使用 API 双口径）**：在原有套餐组合推荐之外新增“只按 Token 计算”推荐方式，并提供“使用 API（按需付费）”复选框。
    - **Token 需求与预算筛选分开**：该方式下预算只约束套餐订阅费；Token 需求单独展示，不作为套餐可行性筛选。未勾选“使用 API”时保持纯订阅推荐口径（按订阅费排序），Token 总量与需求只做比较/提示；当预算内纯订阅推荐已完成但 Token 总量仍不足时，即“预算较多”场景，页面会提示可勾选“使用 API”。
    - **勾选“使用 API”后**：Token 缺口按组合 Token 加权 API 价补差；套餐 Token 超出实际需求时，多余 Token 按 API 价折算为负数抵扣。净成本 = 订阅费 + API 调整；只有订阅费与净成本都 ≤ 预算时才进入“只按 Token 计算”列表，并按净成本升序。
    - 示例：默认 50 亿 Token、$100 预算、编程 ≥65。未使用 API：3,826 种可行，纯订阅最省 $19.99（Token 8.3 亿，缺口 41.7 亿）；使用 API：2,739 种可行，净成本最低 -$4,336.98（订阅 $99.43 - 多余 Token 折算 $4,436.41）。仅 OpenCode Go、需求 100 亿：纯订阅 $10（缺口 54.1 亿）；使用 API 后 $10 + $79.20 = $89.20 净成本。

> 注意：ModelDial 主表里的 Kimi 四档是**中国站人民币价折美元**；国际站 $19/$39/$99/$199 作为官方补充记录，不与主表混用。GLM、MiMo、MiniMax、StepFun 的国内/国际分档均按原地区保留。全人民币模式下，CN 原生套餐使用官方人民币价，USD 套餐按可调汇率换算。

---

## 在线更新能力

静态 HTML 不能直接刷新全部数据，本项目采用**混合方案**（详见 [LIVE_DATA.md](docs/LIVE_DATA.md)）：

- **浏览器在线刷新**（顶栏“在线更新” / 数据页“刷新在线数据”）：`models.dev/api.json` 与 ModelDial `reference.modeldial.com` 的 writing / anti-hallucination / autonomous-execution 榜单均带 `Access-Control-Allow-Origin: *`，可直接在页面内拉取并合并；更新 API 价目表、benchmark 直连 API 价与榜单分数，并重算优化器。加载后若距上次成功更新超过 6 小时自动尝试一次，不阻塞首屏；失败则保留内嵌快照。
- **不能直接刷新的部分**：ModelDial 主站 `overview.json` / `harness-leaderboard.json` / 订阅页 HTML 没有 CORS；订阅额度还需解码 Next.js chunk，官方目录需抓取厂商页。它们由 **Node 全量重建** `scripts/refresh_all.mjs` 更新（抓取 → 解码 → 重建 SQLite/HTML → verify），可定时运行。
- 在线刷新结果只存在当前页面内存；刷新页面回到内嵌快照后按节流再次拉取。需要持久更新就运行 Node 重建并重新发布 HTML。
- 支持 `?nolive=1` 禁用自动刷新；`?liveBase=http://127.0.0.1:8793` 可指向自建只读 CORS 代理（路径约定见 LIVE_DATA.md）。

**GitHub Pages + GitHub Actions**：可以把 `site/` 部署到 GitHub Pages，并用 Actions 定时（每天 03:23 UTC）或手动运行 `refresh_all.mjs` 全量重建后发布。Pages 只托管静态文件，订阅/官方目录等仍由 CI 在服务端更新；浏览器在线刷新继续作为轻量补充。首次启用：把仓库根设为 `ai-subscription-lab/`，在 Settings → Pages → Source 选择 GitHub Actions，然后推送 `main` 或手动运行 workflow。详细步骤与仓库根为父目录时的调整见 [GITHUB_PAGES.md](docs/GITHUB_PAGES.md)。

---

## 计算器口径

详见 [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md)。一句话版本：

- **lane** = 一个套餐在一个特定模型上的月额度（一个账号只认领一个模型档位）。
- **组合最高智能** = 组合内所有 lane 在工作类型上的最高分（难题交给最强模型）。
- **合计额度** = 各账号额度相加；**月支出** = 各账号月费相加（≤ 预算）；订阅期总额 = 每月预算 × 时长，逐套餐按可用季付/年付周期取最低总价后累加。
- **默认口径**：未达智能门槛的 lane 仍可承接简单/批量任务，其额度计入；勾选“仅统计达标模型额度”后仅达标 lane 计入。
- **组合方式**：自由组合（多套餐 + 同款多账号）/ 单一套餐多账号 / 只买一份 / 单套餐内多模型（一个账号内按权重混合多种模型）。
- **模型多选**：模型范围可多选（可搜索、全选、清空、仅当前工作类型可用），每个模型可设相对权重。普通模式下每个账号仍认领一个模型，所选模型在不同账号/套餐之间配比；权重仅在“单套餐内多模型”模式生效。
- **套餐内模型计量与比较**：多模型结果的每个套餐列出各模型份额、单模型全量额度、本次分配用量（API 等值 / Token）与得分；套餐全景每张实测卡片可展开“套餐内模型用量与比较”，按当前工作类型比较套餐内各模型的 API 等值、Token、得分与相对最高额度。计量以套餐内单个模型为单位，不把共享池的多个模型额度相加；比较只在本套餐模型之间进行。
- **额度单位**：API 等值 USD/月（默认，更可比）或 亿 Token/月。DeepSeek 1017/1214 扩展套餐已按参考负载折算 API 等值，两种口径都能参与。
- **币种**：顶栏一键切换全站 USD / CNY；默认汇率 7.10，可调。CN 原生人民币套餐（GLM/Kimi/MiMo/StepFun/MiniMax/WorkBuddy CN/阿里云百炼/火山方舟等）在 CNY 模式直接用官方人民币价；USD 套餐按汇率换算。
- **套餐多选**：默认全部可计算套餐；可按厂商/套餐/模型搜索并多选，只让选中的套餐参与优化。官方目录（Trae/Qoder/豆包工作/WorkBuddy 国际/Cursor 旧版）可见但标灰，不参与优化。
- **排序目标**：最省钱、额度最大、智能最强、每¥1额度最大、每¥1智能最强。效率按组合订阅期总价换算成人民币后计算（API 等值：¥等值/¥1；Token：亿 Token/¥1；智能：分/¥1）。
- **只按 Token 计算推荐**：在控制面板的“推荐方式”切换，并提供“使用 API（按需付费）”复选框。Token 需求与预算筛选分开：预算只筛订阅费，Token 需求不参与可行性筛选；未勾选“使用 API”时保持纯订阅推荐（按订阅费排序，Token 需求单独展示）；勾选后 Token 缺口按 API 价补差、超出按 API 价折算，净成本 = 订阅费 + API 调整，并要求订阅费与净成本都 ≤ 预算，结果新增“只按 Token 计算”标签页按净成本排序。适用预算较多或 Token 用量不固定的用户；它是经济净值模型，不是可提现或返还的现金。
- **优惠标记**：`has` 有优惠 / `none` 未见新订阅优惠 / `unknown` 待核实；套餐全景可按此筛选，卡片显示优惠说明。
- 搜索：按（订阅期总价，额度，评分）做 Pareto 去支配，再在预算与账号数上限下枚举多重组合；页面会显示可行组合数、去支配后候选数与求解耗时。

默认示例（USD、1 个月）：编程综合 ≥ 65 分、月额度 $1,500 API 等值、预算 $100、最多 4 个账号 → **$39.99/月**：Claude Pro（Sonnet 5.5，负责走量）+ Google AI Pro（Gemini 4 Neon，负责难题），合计 $1,696.56 API 等值额度。全 CNY 默认参数下（汇率 7.10，预算 ¥710、额度 ¥10,650）→ **¥283.93/月**，同组合；12 个月 USD → **$452.41/年**（季/年付折扣生效）。

---

## 数据库与重建

```sql
-- 看所有在售/实测套餐
SELECT plan_key, group_name, plan_name, tier, legacy, monthly_subscription_usd
FROM plans WHERE is_catalog = 1;

-- 某模型在各套餐中的额度（按额度/美元排序）
SELECT plan_name, price_usd, monthly_api_usd, monthly_tokens
FROM calculator_lanes WHERE model_key = 'gpt-6.3-astra' AND in_calculator = 1
ORDER BY monthly_api_usd / price_usd DESC;

-- 某工作类型前 10 名
SELECT m.display_name, s.score, s.effort, s.connection
FROM model_scores s JOIN benchmark_models m USING (model_key)
WHERE s.work_type = 'writing' ORDER BY s.score DESC LIMIT 10;
```

### 重建步骤（工作区根目录为 `ai-subscription-lab/`）

```powershell
node scripts/fetch_raw.mjs            # 抓取公开接口 → data/raw/（需要网络；ModelDial 快照仍以本次 raw 为准）
node scripts/extract_embedded.mjs     # 解码 ModelDial chunk 中的订阅数据
python scripts/extract_multimodel.py  # 解析 13 个扩展平台分区
node scripts/build_extra_plans.mjs    # 生成 23 个官方目录套餐 JSON（Trae/Qoder/豆包/WorkBuddy 国际/Cursor 旧版）
node scripts/merge_supplement.mjs     # 合并 west+cn 官方核验 JSON（需 data/supplement/official_plans_*.json）
node scripts/build_dataset.mjs        # 清洗、映射、生成 dataset.json / calculator_data.json（含促销/周期/原生人民币价）
node scripts/build_db.mjs             # 生成 db/ai_pricing.db
node scripts/build_site.mjs           # 内联生成 site/index.html
node scripts/verify.mjs               # 自动校验（数据/DB/HTML/计算器/时长/币种/效率/Token/模型配比）
```

**全量刷新（含订阅/官方目录/主站数据）**：

```powershell
node scripts/refresh_all.mjs            # 抓取 + 解码 + 重建 DB/HTML + verify
node scripts/refresh_all.mjs --no-fetch # 仅用当前 data/raw 重建
```

`refresh_all.mjs` 会依次调用上面的脚本；定时任务可直接调用它。它使用 `fetch_raw.mjs --strict` 抓取，并从订阅页 HTML 动态发现 Next.js chunk（不再固定 chunk hash）；关键源失败时不继续发布。若 ModelDial 改版导致解析失败，需要更新提取脚本。

> `fetch_raw.mjs` 会从订阅页 HTML 动态发现包含订阅数据的 chunk；若 ModelDial 改版导致解析失败，需要更新提取脚本。**本次交付的 `data/raw/` 与 SQLite 是自包含快照**，离线重建不依赖网络。`extract_multimodel.py` 需要 Python + lxml（工作区已有运行时）。

---

## 验证摘要

- `node scripts/verify.mjs`：**172 项通过 / 0 失败**（详见 [VERIFICATION.md](docs/VERIFICATION.md)）。
- 浏览器端到端：已用本地静态服务 + 真实浏览器验证 5 个页签、计算器参数联动（工作类型、模型多选与权重、智能门槛、额度、预算、组合方式、账号数、严格口径、旧订阅开关、订阅时长、USD/CNY 切换、汇率输入、推荐方式切换与“使用 API”复选框）、套餐多选器（搜索/全选/清空/仅当前在役/应用）、单套餐内多模型模式与套餐内模型用量明细、套餐全景“套餐内模型用量与比较”、只按 Token 计算的纯订阅/使用 API 双口径与净成本/API 调整/缺口余量展示、空结果诊断、API 搜索/分页与币种表头、榜单“用于计算”跳转、套餐优惠筛选与官方目录卡片、桌面与移动端布局。
- 自动检查包含：SQLite `integrity_check = ok`、外键无孤儿、行数对账、lane 唯一性/引用完整性、DeepSeek 1214 镜像 lane、官方目录 23 项、促销/周期字段、HTML 完全离线（无外部 script/link）、内嵌数据解析、关键数值断言、9 个工作类型 smoke test，以及订阅时长（GLM/X/Claude）、全人民币、效率排序、套餐多选过滤、单套餐内多模型（权重归一化、单模型用量、套餐合计不重复累加）、模型多选过滤、只按 Token 计算（补差/折算、净成本、预算约束、混合模式）的单元断言。

---

## 已知边界

- 套餐额度是 ModelDial 的实测/估算（Token 或 API 等值），**不是账单或官方承诺**；同套餐不同模型通常共享额度池/限频/地区规则，本工具按“每账号认领一个模型档位”保守估算组合，不保证同时全额提取。
- 扩展套餐的 Grok 4.7 / Claude Opus 5.5 的 API 等值按同模型主力套餐混合单价中位数推算（`api_derived = 1`）；DeepSeek V4.1 Flash 1017 与 1214 的扩展套餐按 DeepSeek 1214 直连价与参考编码负载估算 API 等值（约 $0.01464/M tokens，属估算）。**1214 的套餐 Token 额度是 1017 实测额度的镜像估算**，官方并未单独承诺每个套餐都支持 1214 或给出同等额度；使用前请确认套餐实际可用模型。
- 官方目录 23 个套餐（Trae/Qoder/豆包工作/WorkBuddy 国际/Cursor 旧版）只公布 Credits / Dollar Usage / 免费版倍数，没有与 Token 或 API 等值的公开换算，故不进入优化器；它们的价格、周期、优惠与额度说明仍完整入库并可在套餐全景查看。
- 订阅时长按官方季付/年付总额取最低组合；未公布季/年价的套餐按月度价累加，不推定折扣。首月/首购优惠写入 `promo_note`，不用于订阅期最低价计算（避免把一次性优惠当作长期价格）；年付价按官方总额，MiMo 年付 88 折按官方折扣率推算并已在文档注明。
- 全人民币模式的默认汇率为 1 USD = 7.10 CNY（可调）；CN 原生套餐使用官方人民币价，USD 套餐按汇率换算。API 价目表也随顶栏币种切换，原始 USD 报价保留在单元格 title 中。
- 单套餐内多模型的用量是**份额 × 单模型全量额度**的估算：它假设套餐额度池在不同模型间按份额分配；实际扣减按模型单价/缓存/工具调用计算，可能偏离。共享额度池不能被重复相加；多模型结果的套餐合计是各模型分配用量之和，不是各模型全量额度之和。权重仅决定份额，不代表官方允许的模型路由或计费比例。
- 只按 Token 计算的 API 调整是**估算净值**：组合 Token 加权 API 价取 `total_api_usd / total_tokens`，并假设差额可在同一模型/同一加权价格上按 API 补买或折算。套餐 Token 超出需求时，多余 Token 的 API 价值会以负数抵扣，因此净成本可能为负；这不是现金返还或可提现收益。未勾选“使用 API”时不计 API 调整；勾选后 API 调整才进入预算与排序。Token 需求不是套餐可行性筛选，预算筛选与 Token 用量筛选分开。
- 浏览器在线刷新只覆盖 models.dev 与 ModelDial reference 榜单；订阅套餐、官方目录、ModelDial 主站 overview/harness 需 Node 全量重建（无 CORS 或需解析 HTML）。刷新结果不持久化，页面重载后回到内嵌快照并再次按节流拉取。测试环境若 TLS/网络受限，可用 `?liveBase=` 指向自建只读代理。
- 优惠标记只反映调研时官方页面的记录，不构成购买承诺；活动期限、地区、学生认证、新用户资格等以官方结算页为准。
- Composer 2.5 暂无公开评测成绩，仅作为 X Subscription 套餐展示，不参与智能优化；Ollama Team 为团队共享，不纳入个人组合。
- 官方补充价的置信度、未公开项（企业定制、部分 agent 具体额度、税费等）见两份 supplement 文档；所有价格以购买时官方页面为准。
- 各 AI 平台可能限制同一支付方式/设备/地区的多账号注册；同款多账号只是计算维度，不构成可行性承诺。
- 不允许将本工具用于转售、共享账号或违反服务条款的用途。

---

## 署名

- **ModelDial** — 套餐额度实测、编程榜 v3 五轴、写作榜、抗幻觉榜、自主执行榜、Harness 榜；公开数据 CC BY 4.0。
- **models.dev** — 开源模型目录与 API 价格；按 [GitHub 仓库](https://github.com/sst/models.dev) 条款与署名要求使用。
- **各模型/套餐厂商** — 官方定价、帮助与文档页；逐项来源见 [docs/supplement-west.md](docs/supplement-west.md)、[docs/supplement-cn.md](docs/supplement-cn.md) 与 [docs/supplement-extra.md](docs/supplement-extra.md)。

本项目为独立调研与计算工具，与 ModelDial、models.dev 及各厂商无隶属关系。
