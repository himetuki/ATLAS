# GitHub Pages + GitHub Actions 部署与自动更新

结论：**可以。** GitHub Pages 负责静态托管，GitHub Actions 负责定时/手动抓取、重建、校验并发布。Pages 本身不运行 Node 服务，所以订阅额度等需要服务端解码的数据由 CI 在每次运行时重建；浏览器在线刷新（models.dev + reference 榜单）仍然保留。

## 1. 工作流做了什么

文件：`.github/workflows/pages.yml`。

触发：

- `push` 到 `main`；
- `schedule`：每天 `03:23 UTC`（北京时间 11:23）；
- `workflow_dispatch`：Actions 页面手动运行。

步骤：

1. checkout；
2. setup Node.js 24；
3. setup Python 3.12 + 安装 `lxml`（用于解析 ModelDial 服务端渲染的扩展套餐分区）；
4. `node scripts/refresh_all.mjs`：
   - `fetch_raw.mjs --strict` 抓取 models.dev、ModelDial 主站/reference/订阅页；
   - 从订阅页 HTML **动态发现** 内嵌数据的 Next.js chunk（不再固定 chunk hash）；
   - 解析扩展套餐、官方目录、合并补充价；
   - `build_model_coverage.mjs` 刷新多模型覆盖补充（OpenCode Go 等；失败时用 `data/raw/opencode_go_models.json` 快照）；
   - 重建 `dataset.json` / `calculator_data.json` / SQLite / `site/index.html`；
   - 运行 `verify.mjs`；
5. 上传 `site/` 为 Pages artifact；
6. `deploy-pages` 发布到 GitHub Pages。

> 工作流假定仓库根目录就是 `ai-subscription-lab/`。如果仓库根是它的父目录，请把 `.github/workflows/pages.yml` 移到父目录的 `.github/workflows/`，并在构建步骤加 `working-directory: ai-subscription-lab`，上传路径改为 `ai-subscription-lab/site`。`site/.nojekyll` 已包含在产物中，避免 Jekyll 处理。

## 2. 首次启用

1. 把 `ai-subscription-lab/` 初始化为 Git 仓库并推送到 GitHub（public 仓库可免费使用 Pages；私有仓库的 Pages 取决于 GitHub 套餐）。
2. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
3. 进入 **Actions → Build and deploy ATLAS → Run workflow** 手动运行一次；或直接推送 `main`。
4. 部署完成后地址为：
   - 本仓库：`https://github.com/himetuki/Token-Coding-Plan-Compare` → **`https://himetuki.github.io/Token-Coding-Plan-Compare/`**
   - 仓库 `https://github.com/<user>/<repo>`：`https://<user>.github.io/<repo>/`
   - 仓库 `https://github.com/<user>/<user>.github.io`：`https://<user>.github.io/`
5. 首次运行需要安装 `lxml` 和抓取公开页面，耗时约 1–3 分钟；之后按 schedule 自动更新。

## 3. 更新边界

| 数据 | 更新方式 |
| --- | --- |
| 订阅套餐（41 主力 + 31 扩展） | CI 每次运行重新抓取 ModelDial 订阅页 + 动态发现 chunk + 解码；需要 Node/Python |
| 官方目录（Trae/Qoder/豆包/WorkBuddy 国际/Cursor 旧版） | CI 运行 `build_extra_plans.mjs`（脚本内维护的官方数据） |
| models.dev API 价目 | CI 抓取并重建；浏览器运行时也可在线刷新 |
| ModelDial reference 榜单 | CI 抓取并重建；浏览器运行时也可在线刷新 |
| ModelDial overview / harness / subscriptions | 只能 CI/Node 抓取（无 CORS 或需解析 HTML/chunk） |
| 官方价格补充 210+23 条 | `data/supplement/` 维护；CI 合并；新增官方套餐需更新脚本或 supplement |

- 浏览器打开 Pages 页面时，仍会在距离上次成功在线更新超过 6 小时时自动拉取 models.dev + reference 榜单（CORS 允许），无需等待 CI；手动“在线更新”按钮也可用。
- CI 是**全量重建**，也是持久更新订阅数据的唯一方式；成功后 Pages 内容随之更新。失败时 workflow 不部署，Pages 保留上一次成功版本。
- GitHub Actions 的 `schedule` 是 best-effort，可能延迟；公共仓库若长期无活动，定时任务可能被 GitHub 暂停，可在 Actions 页面重新启用或手动触发。需要更准时可用外部 cron 调用 GitHub API `workflow_dispatch`。
- 不需要任何 secrets；不要提交 API key 或私有配置。公开数据均来自公开页面/接口。
- `fetch_raw.mjs --strict` 会对关键源（models.dev、overview、三个 reference、subscriptions HTML、动态 chunk）缺失直接失败，避免把不完整数据发布出去。非关键源（Radar/status 等）失败不会阻断。
- ModelDial 页面/接口若改版导致解析失败，CI 会失败并保留旧版；需要更新 `extract_embedded.mjs` / `extract_multimodel.py` / `fetch_raw.mjs`。
- 首次部署前建议本地跑一次 `node scripts/refresh_all.mjs` 确认当前网络能抓到数据；若本地/CI 网络无法访问 ModelDial，请检查网络或代理策略（GitHub hosted runner 需要外网访问）。

## 4. 本地等价命令

```powershell
cd ai-subscription-lab
node scripts/refresh_all.mjs
```

若只想验证 CI 构建但不抓取（使用当前 `data/raw`）：

```powershell
node scripts/refresh_all.mjs --no-fetch --skip-verify
```

## 5. 为什么不是纯浏览器全量更新

- GitHub Pages 只提供静态文件，不执行 Node 服务；
- ModelDial 主站 JSON 与订阅页无 `Access-Control-Allow-Origin`，浏览器直接 fetch 会被拦截；
- 订阅数据需要解码 Next.js chunk / 解析服务端 HTML，官方目录需要抓厂商页；
- 因此用 GitHub Actions 在服务端做全量抓取和重建，Pages 负责托管最新静态产物；浏览器在线刷新作为轻量补充。

详见 [LIVE_DATA.md](LIVE_DATA.md)。
