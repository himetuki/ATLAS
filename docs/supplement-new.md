# 新收录套餐（2026-12-18）

本轮补入 10 个产品族、共 27 个官方档位：Mimo Desktop（4）、百度搭子 / DuMate（2）、妙手 CatPaw（1）、商汤小浣熊（1）、Loomy 讯飞（1）、JoyCode（2）、CodeArts（4）、华为 MaaS Token Plan（4）、国家超算 SCNet Token Plan（4）、OfficeAce（4）。

> 价格、首购/活动价、积分赠送与地区资格可能随时调整；以下均为 2026-12-18 核验的公开页面记录，下单以官方结算页为准。

## 1. 仅应用内套餐（8 个产品族 / 19 档）

这些套餐**只能在各自应用内使用，不能接入 API**，因此默认不参与推荐；只有用户勾选 **「推荐时计入只能应用内使用的套餐」** 后才加入套餐组合推荐。华为 MaaS Token Plan 与 SCNet Token Plan **不在**这个开关的范围内，始终参与推荐。

| 产品族 | 档位 | 官方价格 | 官方额度/权益 | 来源 |
| --- | --- | --- | --- | --- |
| Mimo Desktop | 入门 / 进阶 / 高阶 / 尊享 | $20 / $60 / $200 / $400 每月（连续包年 9 折） | 1× / 约 3× / 约 12× / 约 30× 用量额度；高阶/尊享含 MiMo-V2.6-Pro-UltraSpeed；仅 Desktop 内使用 | [mimo-ai.xiaomimimo.com/pricing](https://mimo-ai.xiaomimimo.com/pricing/) |
| 百度搭子 / DuMate | Pro / Max | 单月 ¥85 / ¥219；连续包月首月 ¥19.9 / ¥89.9，次月起 ¥65 / ¥189 | 25,000 / 100,000 积分每月；积分 1 个月有效；增量包 ¥10/5,000 积分 | [cloud.baidu.com/doc/Dumate](https://cloud.baidu.com/doc/Dumate/s/nmnevrk0l) |
| 妙手CatPaw | 专业版 | ¥88/月 | 4,000 积分/月（另有 200 基础积分；活动加赠以官方为准）；体验版 200 积分/月 | [catpaw.com](https://catpaw.com/) |
| 商汤小浣熊 | 个人升级版 | ¥29.9/月；¥199/年 | 每日 500 积分 + 额外 10,000 积分/月；日积分次日清零；加油包 ¥9.9/1,500、¥19.9/3,500 积分 | [xiaohuanxiong.com/pricing](https://xiaohuanxiong.com/zh-Hant/pricing) |
| Loomy讯飞 | Pro | ¥29/月；¥298/年（团队版 ¥99/人/月） | 订阅口径：每日标准/深度任务额度；部分渠道另有积分包口径（参考 ¥109/2 万、¥249/4.8 万、¥499/10 万积分）；以应用内为准 | [loomy.xunfei.cn](https://loomy.xunfei.cn/) |
| JoyCode | Lite / Pro Coding Plan | 常规 ¥40 / ¥200 每月；新用户首月 ¥7.9 / ¥39.9（限量） | 每订阅月约 18,000 / 90,000 次请求（5 小时/周/月窗口限制） | [docs.jdcloud.com/cn/jdaip/PackageOverview](https://docs.jdcloud.com/cn/jdaip/PackageOverview) |
| CodeArts | 个人轻享 / 畅享 / 优享 / 尊享 | ¥39 / ¥98 / ¥198 / ¥898 每月 | 800 / 2,000 / 4,000 / 18,000 积分每月；另有每日签到/活动积分；个人积分包 ¥50/1,000 积分 | [CodeArts 个人订阅计费](https://support.huaweicloud.com/price-codeartsagent/codeartsagent_billing_0029.html) |
| OfficeAce | 个人轻享 / 畅享 / 优享 / 尊享 | ¥39 / ¥98 / ¥198 / ¥898 每月 | 800 / 2,000 / 4,000 / 18,000 积分每月；每日登录积分、AI 创作与模型权益以官方为准 | [OfficeAce 个人套餐调整公告](https://www.huaweicloud.com/notice/20261113115214666.html) |

### 应用内套餐的估算口径

官方没有把这些应用内积分/次数统一折算成 Token 或 API 账单；为让它们进入组合优化器，本项目使用**目录归一化估算**，并在 UI 上标记「仅应用内」「额度估算」：

- **优先按官方加油包/积分包价格估值**：
  - 百度搭子：积分 × ¥10/5,000；
  - 小浣熊：月度积分按 10,000 + 500×30 = 25,000 估算，积分 × ¥19.9/3,500；
  - CodeArts / OfficeAce：积分 × ¥50/1,000。
- **没有官方积分包价格的档位**（Mimo Desktop、CatPaw、Loomy、JoyCode）：暂以**订阅价**作为应用内用量价值（保守处理）。
- 把上述人民币价值按 1 USD = ¥7.10 换成美元，作为 `monthly_api_usd`（API 等值）；
- 再按参考 Token 价 **$0.20 / 1M tokens** 归一化：`monthly_tokens = monthly_api_usd / 0.20 × 1,000,000`。

这些值**不是官方 Token 承诺**，只用于同一口径下的组合比较；应用内套餐也不能用 API 补足或折算，`apiTopup` 对其仅按估算额度参与。官方积分/请求规则、有效期与模型范围以应用内页面为准。

## 2. API / Token Plan（2 个产品族 / 8 档，始终参与）

| 产品族 | 档位 | 官方价格 | 官方月度 Token/额度 | 来源 |
| --- | --- | --- | --- | --- |
| 华为 MaaS Token Plan | Lite / Standard / Pro / Max | ¥59 / ¥149 / ¥399 / ¥799 每月 | 5,000 万 / 1.3 亿 / 3.8 亿 / 8.8 亿 Tokens 每月；GLM-5.3、DeepSeek-V4.1-Flash-1017 等 | [MaaS Token Plan 计费](https://support.huaweicloud.com/price-maas/price-maas-0035.html) |
| 国家超算 SCNet Token Plan | 基础 / 标准 / 高级 / 旗舰 | 限时活动价 ¥27 / ¥106 / ¥278 / ¥821 每月；原价与续费以结算页为准 | 60,000 / 240,000 / 600,000 / 1,800,000 Credits 每月；官方示例 60,000 Credits ≈ 3,500 万 Tokens（Kimi-K2.6，仅供参考） | [SCNet 模型服务](https://www.scnet.cn/ui/mall/mobile/service/llm) |

- MaaS：官方 Tokens 直接作为 `monthly_tokens`；API 等值按 **$0.20/M** 参考价估算（`tokens / 1e6 × 0.20`）。
- SCNet：官方按 Credits 计量；`monthly_tokens` 按官方示例折合约 **583.33 Tokens/Credit**（60,000 Credits ≈ 3,500 万 Tokens）估算；API 等值同样按 $0.20/M 估算。不同模型/输入输出/缓存命中倍率不同，实际以平台规则为准。
- 这两个产品族的网络/账号限制（专用 Base URL、专属 API Key、仅限交互式使用等）以官方页面为准。

## 3. 模型评分代理

新增套餐只为每个档位建一条可计算 lane；为方便进入组合评分，映射到现有 benchmark 模型作为代理（不是官方模型清单的替代）：

| 产品族 | 代理模型 |
| --- | --- |
| Mimo Desktop | MiMo-V2.6-Pro |
| 百度搭子 | DeepSeek V4.1 Flash (1214) |
| 妙手CatPaw | LongCat-2.5（应用内置 LongCat-2.0） |
| 商汤小浣熊 | GLM-5.3 |
| Loomy讯飞 | DeepSeek V4.1 Flash (1214) |
| JoyCode | GLM-5.3 |
| CodeArts / OfficeAce | GLM-5.3 |
| 华为 MaaS Token Plan | GLM-5.3 |
| SCNet Token Plan | GLM-5.3 |

## 4. 数据文件与构建

- 数据文件：`data/supplement/official_plans_new.json`（27 items；`catalog.app_only` 标记 8 个产品族，`lane` 提供估算/官方额度）。
- 构建：`build_dataset.mjs` 读取该文件，生成：
  - `NEW_CATALOG`（`tier='official'`、`source_table='official-new'`、`in_calculator=1`）；
  - 27 条 `subscription_rows`（`record_id` 以 `new-` 开头）；
  - 27 条 `calculator_lanes`（带 `app_only`、`quota_estimate`、`quota_basis` 字段）。
- 推荐开关：
  - `includeAppOnly=false`（默认）：`activeSearchLanes()` 排除 `app_only=1` 的 19 条 lane；
  - `includeAppOnly=true`：纳入全部 19 条；
  - MaaS/SCNet 8 条 lane 的 `app_only=0`，始终包含。
- 旧的「只按 Token 计算」推荐方式已移除；控制面板改为「套餐组合」下勾选「推荐时也以 API 补足 Token 额度」（`apiTopup`）。

## 5. 限制

- 应用内套餐的积分/请求额度不能直接当 Token；本页估算仅用于横向比较，不构成官方承诺。
- 部分产品同时存在「订阅」与「积分包」两种口径（如 Loomy），本页按订阅价/公开积分包价格取一个可复现口径；实际以下单页为准。
- SCNet 的 Credits→Token 是按官方 Kimi-K2.6 示例折算，其他模型倍率不同；MaaS/SCNet 的 API 等值统一按 $0.20/M 参考价估算，不代表实际模型账单。
- 应用内套餐不能使用 API 补足 Token 额度；`apiTopup` 仅对其估算额度做比较。
