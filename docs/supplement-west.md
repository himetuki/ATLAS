# 海外 AI 订阅套餐补充调研（截至 2026-12-17）

- 数据文件：`ai-subscription-lab/data/supplement/official_plans_west.json`
- 核验日期：2026-12-17
- 条目数：79（current 68，legacy 11；全部 `source_type=official`，全部 `verified_at=2026-12-17`）
- 口径：除特别标注外，均为**美国区 USD 标价**，多数不含税；移动端/地区价可能不同。`price` 为月价；年付/折扣写在 `price_note`。

## 一、关键结论

1. **OpenAI 的 Pro 已拆成三档：$100 / $200 / $500。** Plus 仍为 $20；另有 Go $8、Business $25/用户/月（年付 $20）。Pro 三档均为 ChatGPT 与 Codex 共享的**每周**额度、**无 5 小时限制**，Pro 200 仅对 GPT-6.2 Sol Work 提供 Ultrafast，Pro 500 扩大到 GPT-6.1 Sol 等最多 4 个模型。官方明确 Pro 仅月付、无年付。
2. **Anthropic 已用 Ultra 取代 Max 20x，当前是 Free / Pro $20 / Max $100 / Ultra $200。** 官方帮助页明确“Max 20x 现在叫 Ultra”，存量订阅自动迁移、价格不变。因此不能同时把“Max 20x $200”和“Ultra $200”当两个独立可购档；Max 20x 只应作为历史别名。Ultra 为每周 10x Pro、已验证账户无 5 小时限制，并含 $200/月 API credits。
3. **Google 三档价格与旧口径一致，但 Antigravity 的 $250 旧 Ultra 已不在。** 2026-05-19 官方博客：新增 $100 Ultra（即当前 Ultra 5x $99.99）、顶级 Ultra 从 $250 降至 $200（当前 Ultra 20x $199.99）。Antigravity 对 Gemini 模型改为**共享配额、按 API 价折算扣减**；非 Gemini 模型仍为独立固定限额；基础计划不再含 AI credits，credits 仅用于 overage。
4. **xAI 对新客户只剩 The X Subscription，不再单卖 SuperGrok / SuperGrok Plus / Heavy。** 现价为 Free $0、Plus $8、Premium $30、Super $100、Ultra $200（年付分别为 $80/$300/$1,000/$2,000）。官方确认存量 SuperGrok 系列继续保留原计划/原价，但公开定价页不再列旧价；因此这三档在 JSON 中为 `legacy + price:null`。ModelDial 的 $30/$100/$300 不能作为新客现价。
5. **Cursor 已并入 Grok Build，并由 The X Subscription 出售。** 当前为 Free / Plus $8 / Premium $30 / Super $100 / Ultra $200；Teams 为 Premium $30、Super $100、Ultra $200/席/月。旧 Hobby / Start / Pro $20 / Pro+ $60 / Ultra $200 / Teams $40、$120 仍对存量有效，但新客户不可购。新 X Subscription 与 Grok 共享一个每周池，第三方模型不含在额度内、按 API 价另计。
6. **GitHub Copilot 新增 Max $100 档。** 当前 Free / Student / Pro $10 / Pro+ $39 / Max $100 / Business $19 / Enterprise $39（每席/月）；Pro 为 1,500 AI credits/月，Pro+ 7,000，Max 20,000，Business 1,900/席、Enterprise 3,900/席（池化）。Copilot access 企业档为 $10/用户/月 Standalone（无包含额度）或持 GHE Cloud 许可 $0。
7. **Factory 的 Plus/Max 仍在售，只是定价页默认折叠。** 页面 HTML 内嵌数据确认 Pro $20、Plus $100（约 5x Pro）、Max $200（约 10x Pro）、Teams $60/团队/月 + $40/成员/月（最多 10 席）；Free 为 BYO 推理。官方定价页默认只显示 Pro，容易误判为已停售。
8. **Devin 自助档为 Free、Pro $20、Max $200、Teams $80/团队/月（最多 100 人共享 credits）。** Pro 有每日+每周额度，Max 仅每周额度且无每日上限，Teams 无每人固定额度、全部从共享按量 credits 扣；Pro/Max/Teams 均为月付。
9. **Kiro 与 Warp 均补全了中间档。** Kiro：Free 50 credits、Pro $20（1,000）、Pro+ $40（2,000）、Pro Max $100（5,000）、Power $200（10,000）、Teams $20/席（500）。Warp：Free、Build $20、Max $200、Business $50/用户/月；Build/Max/Business 分别含 $20/$200/$20 的**美元计量** agent 用量，年付等效 $18/$180/$45。
10. **C 端与编程代理的计价单位不统一。** OpenAI/Claude 是 5 小时/每周额度；Google 是周/5 小时+倍数；Copilot/Devin/Kiro/Factory 用 credits 或额度；Warp 直接按美元用量；xAI/Cursor 为共享每周池。计算器应保留“额度不可直接相加”的说明。

## 二、与给定旧口径的差异

| 服务商 | 旧口径 | 当前官方口径 | 结论 |
| --- | --- | --- | --- |
| OpenAI | Plus $20；Pro $100/$200；是否 $500 | Plus $20；Pro 100/200/500 全部在售；另有 Go $8、Business $25 | 一致，且 **$500 档存在**，不是单一 Pro |
| Anthropic | Pro $20；Max 5x $100；Max 20x $200；Ultra $200 | Pro $20；Max $100；Ultra $200；Max 20x 已更名 Ultra | **不一致**：Max 20x 与 Ultra 是同一档，不应重复 |
| Google | AI Pro $19.99；Ultra 5x $99.99；Ultra 20x $199.99 | 相同；另有 AI Plus $4.99；Antigravity 旧 $250 Ultra 已降至 $200 | 价格一致；补充 Plus 与 Antigravity 共享配额 |
| xAI | SuperGrok $30；SuperGrok Plus $100；Heavy $300 | 新客：The X Subscription Plus $8 / Premium $30 / Super $100 / Ultra $200 | **不一致**：旧三档只对存量保留，公开价已下架 |
| Cursor | Hobby/Pro $20/Pro+ $60/Ultra $200/Teams | 新客：X Subscription Free/Plus $8/Premium $30/Super $100/Ultra $200；Teams $30/$100/$200 | **不一致**：旧档为 legacy；新购已并入 X 订阅 |
| GitHub Copilot | Free/Pro/Pro+/Business/Enterprise | 增加 Max $100；Pro $10/1,500 credits，Pro+ $39/7,000，Business $19/1,900，Enterprise $39/3,900 | 补充新档与新额度 |
| Factory | 旧 $20/$100/$200 | Pro $20/Plus $100/Max $200 仍在，另有 Free BYO、Teams $60+$40 | 旧价仍成立；Plus/Max 被折叠 |
| Devin | 旧 Core/Team $500 | Free/Pro $20/Max $200/Teams $80（最多 100 人） | **不一致**：旧 $500 Teams 入口已被更灵活档位取代 |
| Kiro | 若只有 Free/Pro/Pro+ | 现增 Pro Max $100、Power $200；Teams $20/席 | 补充两档 |
| Warp | 旧 credits 口径 | 2026-10 起按美元 agent usage；Build $20/Max $200/Business $50 | **计价方式变化** |

## 三、ModelDial 快照差异

本地 `modeldial_subs_current_raw.json` 中：

- OpenAI：已记录 Pro 100/200/500，价格与官方一致。
- Claude：仍记录“Max 5x $100”“Max 20x $200”，**没有 Ultra**；官方当前是 Max $100 / Ultra $200，Max 20x 是 Ultra 的旧名。
- Google：Ultra 5x/20x 的 $99.99/$199.99 与官方一致；Antigravity 部分记录标为“Retired Dec 2026”，但官方 2026-12-17 仍在售，ModelDial 的探测记录不应解读为官方停售。
- xAI：仍是 SuperGrok $30 / SuperGrok Plus $100 / Heavy $300，未反映 The X Subscription 与旧档下架。
- **未覆盖**：Cursor、GitHub Copilot、Devin、Factory、Kiro、Warp 在本地 ModelDial 当前快照中均无条目。

## 四、逐项官方来源

以下 `id` 与 JSON 中 `items[].id` 一一对应；所有链接均为本次核验的官方页面。

| id | 服务商 | 档位 | 月价 | 状态 | 官方来源 |
| --- | --- | --- | --- | --- | --- |
| `openai-chatgpt-free` | OpenAI | ChatGPT Free | $0 | current | [官方页](https://learn.chatgpt.com/docs/pricing) |
| `openai-chatgpt-go` | OpenAI | ChatGPT Go | $8 | current | [官方页](https://learn.chatgpt.com/docs/pricing) |
| `openai-chatgpt-plus` | OpenAI | ChatGPT Plus | $20 | current | [官方页](https://learn.chatgpt.com/docs/pricing) |
| `openai-chatgpt-pro-100` | OpenAI | ChatGPT Pro 100 | $100 | current | [官方页](https://help.openai.com/en/articles/9793128-about-chatgpt-pro-plans) |
| `openai-chatgpt-pro-200` | OpenAI | ChatGPT Pro 200 | $200 | current | [官方页](https://help.openai.com/en/articles/9793128-about-chatgpt-pro-plans) |
| `openai-chatgpt-pro-500` | OpenAI | ChatGPT Pro 500 | $500 | current | [官方页](https://help.openai.com/en/articles/9793128-about-chatgpt-pro-plans) |
| `openai-chatgpt-business` | OpenAI | ChatGPT Business | $25 | current | [官方页](https://learn.chatgpt.com/docs/pricing) |
| `openai-chatgpt-enterprise` | OpenAI | ChatGPT Enterprise | null | current | [官方页](https://learn.chatgpt.com/docs/pricing) |
| `claude-free` | Anthropic | Claude Free | $0 | current | [官方页](https://claude.com/pricing) |
| `claude-pro` | Anthropic | Claude Pro | $20 | current | [官方页](https://claude.com/pricing) |
| `claude-max` | Anthropic | Claude Max | $100 | current | [官方页](https://claude.com/pricing) |
| `claude-ultra` | Anthropic | Claude Ultra | $200 | current | [官方页](https://claude.com/pricing) |
| `claude-max-20x-legacy` | Anthropic | Claude Max 20x (legacy name) | $200 | legacy | [官方页](https://support.claude.com/en/articles/17728952-what-is-the-ultra-plan) |
| `claude-team-standard` | Anthropic | Claude Team Standard seat | $25 | current | [官方页](https://claude.com/pricing) |
| `claude-team-premium` | Anthropic | Claude Team Premium seat | $125 | current | [官方页](https://claude.com/pricing) |
| `claude-enterprise` | Anthropic | Claude Enterprise | $20 | current | [官方页](https://claude.com/pricing) |
| `google-ai-free` | Google | Google AI Free | $0 | current | [官方页](https://gemini.google/subscriptions/) |
| `google-ai-plus` | Google | Google AI Plus | $4.99 | current | [官方页](https://gemini.google/subscriptions/) |
| `google-ai-pro` | Google | Google AI Pro | $19.99 | current | [官方页](https://gemini.google/subscriptions/) |
| `google-ai-ultra-5x` | Google | Google AI Ultra 5x | $99.99 | current | [官方页](https://gemini.google/subscriptions/) |
| `google-ai-ultra-20x` | Google | Google AI Ultra 20x | $199.99 | current | [官方页](https://gemini.google/subscriptions/) |
| `google-antigravity-individual` | Google | Google Antigravity Individual (free) | $0 | current | [官方页](https://antigravity.google/pricing/) |
| `xai-x-subscription-free` | xAI | The X Subscription Free | $0 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `xai-x-subscription-plus` | xAI | The X Subscription Plus | $8 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `xai-x-subscription-premium` | xAI | The X Subscription Premium | $30 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `xai-x-subscription-super` | xAI | The X Subscription Super | $100 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `xai-x-subscription-ultra` | xAI | The X Subscription Ultra | $200 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `xai-x-teams-premium` | xAI | The X Subscription Teams Premium seat | $30 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `xai-x-teams-super` | xAI | The X Subscription Teams Super seat | $100 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `xai-x-teams-ultra` | xAI | The X Subscription Teams Ultra seat | $200 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `xai-supergrok-legacy` | xAI | SuperGrok (legacy) | null | legacy | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `xai-supergrok-plus-legacy` | xAI | SuperGrok Plus (legacy) | null | legacy | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `xai-supergrok-heavy-legacy` | xAI | SuperGrok Heavy (legacy) | null | legacy | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `cursor-x-free` | Cursor | The X Subscription Free (Cursor/Grok Build) | $0 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `cursor-x-plus` | Cursor | The X Subscription Plus (Cursor/Grok Build) | $8 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `cursor-x-premium` | Cursor | The X Subscription Premium (Cursor/Grok Build) | $30 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `cursor-x-super` | Cursor | The X Subscription Super (Cursor/Grok Build) | $100 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `cursor-x-ultra` | Cursor | The X Subscription Ultra (Cursor/Grok Build) | $200 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `cursor-x-teams-premium` | Cursor | The X Subscription Teams Premium seat (Cursor/Grok Build) | $30 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `cursor-x-teams-super` | Cursor | The X Subscription Teams Super seat (Cursor/Grok Build) | $100 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `cursor-x-teams-ultra` | Cursor | The X Subscription Teams Ultra seat (Cursor/Grok Build) | $200 | current | [官方页](https://docs.grok.com/x-subscription/pricing) |
| `cursor-legacy-hobby` | Cursor | Cursor Hobby (legacy) | $0 | legacy | [官方页](https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans) |
| `cursor-legacy-start` | Cursor | Cursor Start (legacy, India only) | ₹649 | legacy | [官方页](https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans) |
| `cursor-legacy-pro` | Cursor | Cursor Pro (legacy) | $20 | legacy | [官方页](https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans) |
| `cursor-legacy-pro-plus` | Cursor | Cursor Pro+ (legacy) | $60 | legacy | [官方页](https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans) |
| `cursor-legacy-ultra` | Cursor | Cursor Ultra (legacy) | $200 | legacy | [官方页](https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans) |
| `cursor-legacy-teams-standard` | Cursor | Cursor Teams Standard seat (legacy) | $40 | legacy | [官方页](https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans) |
| `cursor-legacy-teams-premium` | Cursor | Cursor Teams Premium seat (legacy) | $120 | legacy | [官方页](https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans) |
| `copilot-free` | GitHub Copilot | Copilot Free | $0 | current | [官方页](https://docs.github.com/en/copilot/get-started/plans) |
| `copilot-student` | GitHub Copilot | Copilot Student | $0 | current | [官方页](https://docs.github.com/en/copilot/get-started/plans) |
| `copilot-pro` | GitHub Copilot | Copilot Pro | $10 | current | [官方页](https://docs.github.com/en/copilot/get-started/plans) |
| `copilot-pro-plus` | GitHub Copilot | Copilot Pro+ | $39 | current | [官方页](https://docs.github.com/en/copilot/get-started/plans) |
| `copilot-max` | GitHub Copilot | Copilot Max | $100 | current | [官方页](https://docs.github.com/en/copilot/get-started/plans) |
| `copilot-business` | GitHub Copilot | Copilot Business | $19 | current | [官方页](https://docs.github.com/en/copilot/get-started/plans) |
| `copilot-enterprise` | GitHub Copilot | Copilot Enterprise | $39 | current | [官方页](https://docs.github.com/en/copilot/get-started/plans) |
| `copilot-access-standalone` | GitHub Copilot | Copilot access (Standalone) | $10 | current | [官方页](https://docs.github.com/en/copilot/get-started/plans) |
| `devin-free` | Devin | Devin Free | $0 | current | [官方页](https://devin.ai/pricing) |
| `devin-pro` | Devin | Devin Pro | $20 | current | [官方页](https://devin.ai/pricing) |
| `devin-max` | Devin | Devin Max | $200 | current | [官方页](https://devin.ai/pricing) |
| `devin-teams` | Devin | Devin Teams | $80 | current | [官方页](https://devin.ai/pricing) |
| `devin-enterprise` | Devin | Devin Enterprise | null | current | [官方页](https://devin.ai/pricing) |
| `factory-free` | Factory | Factory Free | $0 | current | [官方页](https://factory.com/pricing) |
| `factory-pro` | Factory | Factory Pro | $20 | current | [官方页](https://factory.com/pricing) |
| `factory-plus` | Factory | Factory Plus | $100 | current | [官方页](https://factory.com/pricing) |
| `factory-max` | Factory | Factory Max | $200 | current | [官方页](https://factory.com/pricing) |
| `factory-teams` | Factory | Factory Teams | $60 | current | [官方页](https://factory.com/pricing) |
| `factory-business` | Factory | Factory Business | null | current | [官方页](https://factory.com/pricing) |
| `factory-enterprise` | Factory | Factory Enterprise | null | current | [官方页](https://factory.com/pricing) |
| `kiro-free` | Kiro | Kiro Free | $0 | current | [官方页](https://kiro.dev/pricing/) |
| `kiro-pro` | Kiro | Kiro Pro | $20 | current | [官方页](https://kiro.dev/pricing/) |
| `kiro-pro-plus` | Kiro | Kiro Pro+ | $40 | current | [官方页](https://kiro.dev/pricing/) |
| `kiro-pro-max` | Kiro | Kiro Pro Max | $100 | current | [官方页](https://kiro.dev/pricing/) |
| `kiro-power` | Kiro | Kiro Power | $200 | current | [官方页](https://kiro.dev/pricing/) |
| `kiro-teams` | Kiro | Kiro Teams (credit pooling) | $20 | current | [官方页](https://kiro.dev/pricing/) |
| `warp-free` | Warp | Warp Free | $0 | current | [官方页](https://www.warp.dev/pricing) |
| `warp-build` | Warp | Warp Build | $20 | current | [官方页](https://www.warp.dev/pricing) |
| `warp-max` | Warp | Warp Max | $200 | current | [官方页](https://www.warp.dev/pricing) |
| `warp-business` | Warp | Warp Business | $50 | current | [官方页](https://www.warp.dev/pricing) |
| `warp-enterprise` | Warp | Warp Enterprise | null | current | [官方页](https://www.warp.dev/pricing) |

## 五、无法核实或需保留的项目

- **OpenAI Pro 各档绝对值未公开**：官方只给“Pro 100 最低 / Pro 200 更高 / Pro 500 最高”的相对描述；Plus 只给分模型的 5 小时本地消息估算，且注明周限额可能适用，不能换算为固定 token 或固定条数。
- **Anthropic 绝对用量未公开**：只公布 5 小时/每周倍数与 Fable 占周额度 50% 的上限；官方未给消息数/token 数，且说明可能因容量追加周/月限制。
- **Google Antigravity 绝对配额未公开**：官方只有“每周刷新 / 每 5 小时刷新 + 周限额”和 5x/20x 倍率；不同模型按 API 价共享池扣减，无法换算成统一请求数。
- **xAI 旧 SuperGrok 系列价格未核实**：官方只确认存量保留原计划/原价/权益，当前公开页不列金额；三档 `price:null`。ModelDial 的 $30/$100/$300 及媒体历史报道未作为现价采用。
- **企业/定制档不公开单价**：OpenAI Enterprise、Devin Enterprise、Factory Business/Enterprise、Warp Enterprise 为联系销售；Claude Enterprise 仅公开 $20/席/月 + API 用量，实际总额随用量变化；OpenAI/Claude Business 的企业协议价也可能另议。
- **Copilot Free/Student 的 AI credits 具体数值未公开**：官方仅写“an allowance”；Free 的 2,000 completions/月是明确值，但聊天/Agent credits 无数字。
- **Devin 额度无公开数字**：Pro 为每日+每周、Max 为每周无每日上限、Teams 为共享 credits；官方未给具体 credits/token 上限。
- **Warp 年付只给月等效价**：Build $18/月、Max $180/月、Business $45/用户/月；官方页面未直接列年付总额。
- **Google AI / Copilot / Kiro 等年付**：官方定价页未显示年付选项，本文件不推断“绝对没有年付”，只记录页面未列。
- **Kiro Free 的 50 credits 周期**：官方页只写“50 credits”，未在该页明确标注重置周期；本文件不擅自写成“每月”。
- **地区/税费/应用商店价未逐一覆盖**：本文件只核美国区 USD 与 Cursor Start 印度卢比价；欧盟增值税、App Store/Google Play 地区价、企业采购折扣未纳入。
- **Cursor 当前 Teams 来源**：Cursor 已并入 Grok Build，当前 Teams 价来自 The X Subscription 官方文档；没有独立的 Cursor 新 Teams 定价页。xAI 与 Cursor 两节中的 X Subscription 是同一商品，计算器应去重。
- **Factory Plus/Max 的展示状态**：官方定价页默认视图只显示 Pro，但 HTML 内嵌数据同时给出 Plus $100、Max $200；本文件按在售记录。若页面后续改版，需复验。
- **OpenAI Pro 200 / Pro 500 的 Ultrafast 模型范围**：Pro 500 的“up to 3 additional models”依赖账号/地区可用性，官方写“where available”；不应视为所有模型恒定可用。

## 六、关键官方公告/帮助页

- OpenAI Pro 三档说明：[About ChatGPT Pro tiers](https://help.openai.com/en/articles/9793128-about-chatgpt-pro-plans)；Codex/订阅价格：[Pricing](https://learn.chatgpt.com/docs/pricing)
- Anthropic Ultra 与 Max 20x 更名：[What is the Ultra plan?](https://support.claude.com/en/articles/17728952-what-is-the-ultra-plan)；价格：[Plans & pricing](https://claude.com/pricing)
- Google AI 计划与价格：[Google AI plans](https://gemini.google/subscriptions/)；Antigravity 计划：[Antigravity pricing](https://antigravity.google/pricing/)；2026-05-19 调整：[Changes to Antigravity plans](https://antigravity.google/blog/changes-to-antigravity-plans/)
- xAI The X Subscription 价格：[Pricing](https://docs.grok.com/x-subscription/pricing)；发布公告：[Introducing The X Subscription](https://grok.com/news/x-subscription)；Grok Build/当前计划表：[Models & pricing](https://docs.grok.com/build/agents-window/models-and-pricing)
- Cursor 旧版计划：[Legacy Grok Build plans](https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans)
- GitHub Copilot：[Plans for GitHub Copilot](https://docs.github.com/en/copilot/get-started/plans)；[Copilot plans page](https://github.com/features/copilot/plans)
- Devin：[Plans & pricing](https://devin.ai/pricing)；[Self-serve plans](https://docs.devin.ai/admin/billing/self-serve)
- Factory：[Pricing](https://factory.com/pricing)；[Individual plans](https://docs.factory.com/pricing/individuals)
- Kiro：[Pricing](https://kiro.dev/pricing/)
- Warp：[Pricing](https://www.warp.dev/pricing)

## 七、文件与复核

- JSON：79 items / 21 notes；`source_type` 全部 `official`；`verified_at` 全部 `2026-12-17`；`price:null` 8 条（均为定制或未公开的存量档）。
- 推荐在计算器中：优先使用 `status=current`；`legacy` 仅作存量迁移/对比；`price=null` 的档位不要自动换算成 0 或猜测金额。
