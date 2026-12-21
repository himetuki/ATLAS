# 多模型套餐模型覆盖补齐（2026-12-18）

本轮针对“同样包含 DeepSeek、Claude、GPT 等模型的套餐”，补齐了 5 个产品、8 个套餐块的缺失模型 lane，共新增 **128 条**。原有 ModelDial 实测 DeepSeek/GLM lane 保持不变；新增 lane 统一标记 `quota_estimate=1`、`kind=estimate`，并保留逐项来源与折算说明。

## 1. 补齐结果

| 套餐块 | 原有 lane | 新增 | 补齐后 | 新增覆盖模型（示例） |
| --- | ---: | ---: | ---: | --- |
| OpenCode Go | 2 | 24 | 26 | Claude Haiku 5.5、GPT-6 Luna、GPT-5.6 Luna、Gemini 4 Argon、Grok 4.7、DeepSeek V4 Pro、GLM-5.3/5.3-Flash/5.4、Kimi K3/K3.1 Pro、Qwen3.8 Max/Flash、Qwen4 Max、MiniMax M3/M3.1/M4、MiMo V2.6 Pro/Flash、Hy4、Step 5、LongCat 2.5、Muse Ember 1.1 |
| Cline Pass | 2 | 11 | 13 | DeepSeek V4 Pro、GLM-5.3/5.3-Flash、Kimi K3/K3.1 Pro、Muse Spark 1.3 Contributor、MiniMax M3/M3.1 Flash、MiMo V2.6 Pro/Flash、Qwen3.8 Max |
| Command Code GOAT | 2 | 26 | 28 | Claude Haiku 5.5、Claude Sonnet 5.5、GPT-6 Luna、GPT-5.6 Luna、Gemini 3.8 Flash、Grok 4.7、DeepSeek V4 Pro/V4 Flash、GLM-5.3/5.3-Flash/5.4、Kimi K3/K3.1 Pro、Qwen3.8 Max/Flash、Qwen4 Max、MiniMax M3/M3.1/M4、MiMo V2.6 Pro/Flash、Hy4、Step 5、LongCat 2.5、Muse Ember 1.1 |
| OpenDesign Go | 2 | 11 | 13 | Claude Haiku 5.5、GPT-6 Luna、DeepSeek V4 Pro/V4 Flash、GLM-5.3 Flash、Kimi K3.1 Pro、MiniMax M4/M3.1 Flash、MiMo V2.6 Pro/Flash、Hy4/Hy4 Flash |
| SCNet Token Plan 基础/标准/高级/旗舰（4 块） | 1×4 | 14×4 | 15×4 | DeepSeek V4.1 Flash 1017/1214、DeepSeek V4 Pro/V4 Flash、Kimi K3/K3.1 Pro、GLM-5.3 Flash、Qwen3.8 Max/Flash、Qwen4 Max、MiniMax M3/M3.1 Flash、MiMo V2.6 Pro/Flash |

总计：**8 个套餐块 / 128 条新增 lane**；`model_coverage_extra.json` 的 `plans` 为 8 个 block（SCNet 4 个套餐各 1 个 block）。

## 2. 折算方法

### OpenCode Go（官方 per-model monthly usage）
- 官方模型目录与限额来自 `https://opencode.ai/inference/go/v1/models`（同时保存原始快照 `data/raw/opencode_go_models.json`）。
- 每个模型 lane 的 `monthly_api_usd` = 官方 `go.monthly_usage.go`（美元 usage limit）；
- `monthly_tokens` = `monthly_api_usd / 模型混合参考价 × 1e6`，混合参考价按 **87.1% 缓存输入 + 12.1% 未缓存输入 + 0.8% 输出** 由官方输入/输出/缓存读价格计算；
- 官方 Go 的多个模型共享同一 allowance；每个模型的限额表示“只使用该模型时”的月度上限，**各模型额度不可相加**；
- 原有 DeepSeek 1017/1214 lane 保留 ModelDial 实测值，不用官方限额覆盖。

### Cline Pass
- 官方模型表与参考价：`https://docs.cline.bot/getting-started/clinepass`；
- 官方只说明 “2-5x API rate” 的共享额度，未公开固定月度美元额度；
- 以 ModelDial 实测 DeepSeek lane 的 API 等值 **$73.3464/月** 作为共享 allowance，按各模型参考价折算 Token；
- 官方模型表还列有 Qwen3.7 Max / Qwen3.7 Plus，但本地 benchmark 没有对应评分 key，未生成可评分 lane（不计入 128）。

### Command Code GOAT
- 官方模型表：`https://commandcode.ai/docs/plans/goat`；
- 官方月度上限为 **up to $100 usage**（5 小时 $20、每周 $50）；
- 为避免与实测 DeepSeek lane 口径冲突，按 ModelDial 实测 DeepSeek lane 的 **$56.6568/月** 共享额度估算；各模型按参考 API 价折算 Token；
- 官方模型表还有部分未进入本地 benchmark 的模型（如 GPT-5.6 Sol、Qwen3.7 Max 等），未生成可评分 lane。

### OpenDesign Go
- 官方 Coding Plan 模型表：`https://open-design.ai/pricing/`（Go 计划包含 Claude Haiku 5.5、GPT-6 Luna、DeepSeek V4.1 Flash 1214、MiniMax M4、Kimi K2.7 Code 等）；
- 按 ModelDial 实测 DeepSeek lane 的 **$85.9368/月** 共享额度与模型参考价折算；
- 官方 Go 套餐价格 $8（首月）/ $10，官方称共享池最高 $220/月；本表按实测额度保守估算，不按 $220 满额计算。

### SCNet 国家超算 Token Plan
- 官方模型服务页：`https://www.scnet.cn/ui/mall/mobile/service/llm`；支持 GLM、DeepSeek、Kimi、Qwen、MiniMax 等模型，统一 Credits 抵扣；
- 沿用原有 GLM-5.3 lane 的官方示例换算：60,000 Credits ≈ 3,500 万 Tokens（约 **583.33 Tokens/Credit**）；
- 同一套餐块内各模型 lane 使用相同 Token/Credits 估算值；实际不同模型、输入输出、缓存命中倍率不同，以平台规则为准。

## 3. 来源与限制

- OpenCode Go 文档：`https://opencode.ai/docs/console/go/`；模型/限额 API：`https://opencode.ai/inference/go/v1/models`；
- ClinePass：`https://docs.cline.bot/getting-started/clinepass`；
- Command Code GOAT：`https://commandcode.ai/docs/plans/goat`、`https://commandcode.ai/docs/resources/pricing-limits`；
- OpenDesign：`https://open-design.ai/pricing/`；
- SCNet：`https://www.scnet.cn/ui/mall/mobile/service/llm`、`https://www.scnet.cn/ac/openapi/doc/2.0/moduleapi/plans/faq.html`。

限制：

1. 新增 lane 都是**估算**：共享额度按实测 DeepSeek lane 推导（Cline/Command/OpenDesign）或官方 per-model usage（OpenCode Go）或官方 Credits 示例（SCNet）；不是各模型官方 Token 承诺。
2. 多模型套餐的额度是共享池；每个模型 lane 表示“只用该模型时”的等效额度，不能把同套餐多个模型 lane 相加。
3. Cline/Command/OpenDesign 的 allowance 来自实测 DeepSeek，模型价格来自官方参考价/OpenCode 目录/公开 API 价；模型升级或价格调整后需重跑 `scripts/build_model_coverage.mjs`。
4. 未进入本地 benchmark 的模型没有生成可评分 lane（没有能力分，不能用于推荐）；这包括 Cline 的 Qwen3.7 Max/Plus、Command 的 GPT-5.6 Sol 等。
5. 其他多模型套餐（GitHub Copilot、Factory、Devin、Kiro、WorkBuddy、阿里云百炼、火山方舟、华为 MaaS、Ollama 等）本轮未扩展；它们保留原有实测模型 lane，可按同一方法继续补齐。
6. `scripts/build_model_coverage.mjs` 会优先读取 `data/raw/opencode_go_models.json` 快照；有网络时可重新抓取官方 API 再生成 `data/supplement/model_coverage_extra.json`。

## 4. 验证

- `data/supplement/model_coverage_extra.json`：8 个 block / 128 条新增；
- `calculator_data.json`：349 条 lane、484 条 subscription rows；新增 128 条 `evidence.record_id = mc-*`；
- 自动校验新增断言：OpenCode Go 含 Claude Haiku/GPT/Gemini/Grok/DeepSeek；Command Code GOAT 含 Claude Sonnet/GPT-6 Luna；OpenDesign 含 Claude Haiku/GPT-6 Luna；SCNet 含 DeepSeek/Kimi/GLM；Cline 含 GLM/Kimi/Muse；相关计划 `quota_estimate=1`；
- 全量 `node scripts/verify.mjs` 通过（191 项）。
