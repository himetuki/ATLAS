# AI 订阅套餐中国厂商补充调研（截至 2026-12-17）

调研范围：智谱 GLM / Z.ai、Moonshot Kimi、MiniMax、阶跃星辰 StepFun、小米 MiMo、阿里云百炼 / Qwen、腾讯混元 / TokenHub、WorkBuddy / CodeBuddy。全部为只读网络调研，`verified_at` 统一为 `2026-12-17`。

价格口径：`price` 为对应计费周期的一次性应付总额（月付=月费、季付=整季、年付=整年），括号内为折合月价；季/年付折扣已计入总额。CNY 与 USD 不做汇率换算。同一厂商的“官方页面价”若与 ModelDial 原始数据不一致，以官方页面为准。

## 一、关键结论

1. **基准月费全部对上，没有涨价**：GLM 中国 ¥118/¥538/¥1078、国际 $18/$80/$168；Kimi 中国 Plus ¥99/Pro ¥199/Max ¥699/Ultra ¥1399；MiniMax 中国 ¥49/¥119/¥469/¥1299；StepFun 中国 ¥99/¥199/¥399；MiMo 中国 ¥39/¥99/¥329/¥659、国际 $6/$16/$50/$100，均与给定基准一致。
2. **国际站是本次最大增量**：Kimi 国际 Plus $19/Pro $39/Max $99/Ultra $199；MiniMax 国际新增 Scale $200（基准只列到 Build $132）；StepFun 国际 Flash Plus/Pro/Max $9.99/$29/$59（ModelDial 国际三档价格为空）；MiMo 国际与基准一致。
3. **StepFun 档位调整**：2026-11-20 起 Mini 停止新购，Max 从 40,000M/¥699 调整为 20,000M/¥399；老用户保留原价原额度。中国季付 ¥269/¥539/¥1,129、年付 ¥936/¥1,860/¥4,266。
4. **Kimi 两处时效变化**：新套餐取消 Kimi Code 周限额、保留滚动 5 小时窗口；Go 档不含 Kimi Code。K3 与 K3 256K 将于 **2026-12-18 20:00（UTC+8）** 从 Kimi Code Plan 下线，应改用 K3.1 Pro。
5. **阿里云百炼换代**：旧版 Coding Plan 官方导航标为“Coding Plan（旧版）”，Lite 已停售，Pro 仍限量在售（中国 ¥200/月、国际 $50/月）；新版 Token Plan 个人版中国 ¥39/¥79/¥139/¥312，国际 $6/$10/$18/$43，2026-11-09 额度上调且 Pro 降价 37%。
6. **腾讯两套套餐价格已补齐**：Hy 中国 ¥28/¥78/¥238/¥468，通用中国 ¥39/¥99/¥299/¥599，通用国际 $7/$17/$51/$103；国际站未见 Hy 版。
7. **WorkBuddy / CodeBuddy 有公开在售套餐且 ModelDial 未收录**：中国标准/高级/旗舰连续包月 ¥70/¥140/¥700、连续包年 ¥672/¥1,344/¥6,720；国际 Pro/Pro+/Ultra 连续包月 $10/$25/$100、连续包年 $96/$240/$960。中国 WorkBuddy 与 CodeBuddy 同账号积分共享。
8. **折扣与额度规则**：GLM 中国季 8 折/年 7 折、国际季 8 折/年 7 折，非高峰 5 折，GLM-5.3-Flash 11-24 至 12-24 限时再 5 折；MiniMax 年付 10 个月、MiniMax Code 闲时语言模型 0.5×；StepFun 高峰 2×；MiMo 首购 88 折、年付 88 折、夜间 0.8×；Qwen 夜间 4–5 折；WorkBuddy 为共享月积分池。
9. **停售/旧档**：StepFun Mini、阿里 Coding Plan Lite 已停售；StepFun 旧 Max、阿里旧 Coding Plan Pro 仅以 legacy 状态保留。GLM、Kimi、MiniMax、MiMo 当前档位均在售。

## 二、逐项价格与来源

### 1. 智谱 GLM / Z.ai

| 地区 | 档位 | 月付 | 季付（折合/月） | 年付（折合/月） | 额度要点 | 官方来源 |
| --- | --- | --- | --- | --- | --- | --- |
| CN | Lite | ¥118 | ¥283.2（¥94.4） | ¥991.2（¥82.6） | 5h 2,000 / 周 10,000 积分 | [bigmodel](https://www.bigmodel.cn/glm-coding) · [用量说明](https://docs.bigmodel.cn/cn/coding-plan/overview) |
| CN | Pro | ¥538 | ¥1,291.2（¥430.4） | ¥4,519.2（¥376.6） | 5h 12,000 / 周 60,000 积分（6× Lite） | 同上 |
| CN | Max | ¥1,078 | ¥2,587.2（¥862.4） | ¥9,055.2（¥754.6） | 5h 28,000 / 周 140,000 积分（14× Lite） | 同上 |
| INTL | Lite | $18 | $43.2（$14.4） | $151.2（$12.6） | 周 10,000 Credits | [z.ai/pricing](https://z.ai/pricing) · [文档](https://docs.z.ai/devpack/overview) |
| INTL | Pro | $80 | $192（$64） | $672（$56） | 6× Lite | 同上 |
| INTL | Max | $168 | $403.2（$134.4） | $1,411.2（$117.6） | 14× Lite | 同上 |

- 模型：三档均支持 GLM-5.4、GLM-5.3、GLM-5.3-Flash；GLM-5.4 为 1M 上下文。
- 额度：每 5 小时 + 每周双窗口；非高峰时段（工作日 14:00–18:00 UTC+8 以外）按 50% 积分抵扣；2026-11-24 至 12-24 调用 GLM-5.3-Flash 再按 50% 系数结算（等效 2 倍额度）。
- 官方与 ModelDial：月费一致；ModelDial 部分行价格留空，以官方页面为准。

### 2. Moonshot Kimi

| 地区 | 档位 | 月付 | 年付（折合/月） | 额度/权益要点 | 来源 |
| --- | --- | --- | --- | --- | --- |
| CN | Go | ¥49 | ¥468（¥39） | 共享月度额度池；不含 Kimi Code；1 个 Agent 并行；定时/小组件各 6 个；20 项目/20GB | [官方帮助](https://www.kimi.com/help/membership/membership-overview) |
| CN | Plus | ¥99 | ¥948（¥79） | 2 倍 Agent 额度；Kimi Code（5h 滚动、无周限额）；2 并行；各 10 个 | 同上 |
| CN | Pro | ¥199 | ¥1,908（¥159） | 4 倍额度；目标模式/专属 Kimi Claw；K3.1 Pro 1M 与高速版；各 15 个 | 同上 |
| CN | Max | ¥699 | ¥6,708（¥559） | 14 倍额度；4 并行；各 20 个；100 项目/50GB | 同上 |
| CN | Ultra | ¥1,399 | ¥13,428（¥1,119） | 28 倍额度；4 并行；各 25 个；100 项目/50GB | 同上 |
| INTL | Plus | $19 | $180（$15） | 更多 Agent credits；Kimi Code；2 并行；各 10 个；20 项目/20GB | [国际版帮助](https://www.kimi.ai/zh-hans/help/membership/membership-overview) |
| INTL | Pro | $39 | $372（$31） | 2× credits；Kimi Code；目标模式/Kimi Claw；各 15 个 | 同上 |
| INTL | Max | $99 | $948（$79） | 5× credits；4 并行；各 20 个；100 项目/50GB | 同上 |
| INTL | Ultra | $199 | $1,908（$159） | 10× credits；4 并行；各 25 个；100 项目/50GB | 同上 |

- 新套餐取消 Kimi Code 周限额，保留滚动 5 小时窗口；所有会员功能共享月度额度池，额度按月刷新、不结转。
- 模型：K3.1 Pro（及 Highspeed）、K3、K3 256K、K2.8 Preview、K2.7 Code Highspeed；K3 与 K3 256K 于 2026-12-18 20:00（UTC+8）从 Kimi Code Plan 下线。[Kimi Code 会员权益](https://www.kimi.com/code/docs/kimi-code/membership.html) · [模型配置](https://www.kimi.com/code/docs/kimi-code/models.html)
- 旧套餐 Andante/Moderato/Allegretto/Allegro（国际 Moderato/Allegretto/Allegro/Vivace）老用户保留，不强制迁移；本次未逐档定价。

### 3. MiniMax

| 地区 | 档位 | 月付 | 年付（折合/月） | 相对 Go 用量与窗口 | 来源 |
| --- | --- | --- | --- | --- | --- |
| CN | Go | ¥49 | ¥490（¥40.8） | 1×；不含 H3 视频；M4/DeepSeek V4.1 Flash/图片仅周额度 | [minimax.cn/m-plan](https://www.minimax.cn/m-plan) · [概览](https://platform.minimax.cn/docs/m-plan/intro) |
| CN | Explore | ¥119 | ¥1,190（¥99.2） | 3×；含 H3 视频；同窗口规则 | 同上 |
| CN | Build | ¥469 | ¥4,690（¥390.8） | 12×；含 H3 视频 | 同上 |
| CN | Scale | ¥1,299 | ¥12,990（¥1,082.5） | 33×；所有模型仅周限额、无 5h 限额 | 同上 |
| INTL | Go | $22 | $220（$18.3） | 1×；不含 H3 视频 | [minimax.io/m-plan](https://www.minimax.io/m-plan) · [概览](https://platform.minimax.io/docs/m-plan/intro) |
| INTL | Explore | $55 | $550（$45.8） | 3×；含 H3 视频 | 同上 |
| INTL | Build | $132 | $1,320（$110） | 7.5×；含 H3 视频 | 同上 |
| INTL | Scale | $200 | $2,000（$166.7） | 11.5×；仅周限额 | 同上 |

- 模型：M4、M3.1 Flash、DeepSeek V4.1 Flash、H3 Image、语音模型；Explore 及以上含 H3 视频与 H3 Image Highspeed。
- 年付按 10 个月计价（买 10 送 2）；额度按 5 小时 + 周窗口，Scale 仅周窗口；不结转。[FAQ](https://platform.minimax.cn/docs/m-plan/faq)
- 闲时优惠：MiniMax Code 内语言模型 0.5× 消耗，中国 23:00–09:00、国际 07:00–17:00 PST。[中国公告](https://platform.minimax.cn/docs/m-plan/off-peak-offer) · [国际公告](https://platform.minimax.io/docs/m-plan/off-peak-offer)
- 上线首月五折活动已于 2026-10-14 结束，不应按首月价计入预算。[公告](https://platform.minimax.cn/docs/m-plan/monthly-offer)

### 4. 阶跃星辰 StepFun

| 地区 | 档位 | 月付 | 季付 | 年付 | 月度 Credit | 来源 |
| --- | --- | --- | --- | --- | --- | --- |
| CN | Plus | ¥99 | ¥269 | ¥936 | 1,600M | [套餐与计费](https://platform.stepfun.com/docs/zh/step-plan/pricing) |
| CN | Pro | ¥199 | ¥539 | ¥1,860 | 8,000M | 同上 |
| CN | Max | ¥399 | ¥1,129 | ¥4,266 | 20,000M | 同上 |
| INTL | Flash Plus | $9.99 | $26.99 | $95.99 | 1,600M | [国际站概览](https://platform.stepfun.ai/docs/en/step-plan/overview) |
| INTL | Flash Pro | $29 | $79 | $289 | 8,000M | 同上 |
| INTL | Flash Max | $59 | $159 | $589 | 20,000M | 同上 |

- 季付/年付一次支付，Credit 仍按月发放 3/12 次；无 5 小时/周限额；月度 Credit 不结转；工作日 09:00–12:00、14:00–18:00（UTC+8）为高峰，Step 5/5 Preview 消耗为低谷 2 倍；Studio 另赠相当于套餐 40% 的创作额度。
- 旧档：Mini ¥49/月（400M Credits）已停止新购；Max（40,000M/¥699）老用户保留，新购改为 20,000M/¥399。[档位调整公告](https://platform.stepfun.com/docs/zh/announcements/step-plan-tier-adjustment)

### 5. 小米 MiMo

| 地区 | 档位 | 月付 | 年付（折合/月） | 月 Credits | 年 Credits | 来源 |
| --- | --- | --- | --- | --- | --- | --- |
| CN | Lite | ¥39 | ¥408（¥34） | 41 亿 | 492 亿 | [Token Plan](https://mimo.mi.com/docs/zh-CN/tokenplan) |
| CN | Standard | ¥99 | ¥1,044（¥87） | 110 亿 | 1,320 亿 | 同上 |
| CN | Pro | ¥329 | ¥3,468（¥289） | 380 亿 | 4,560 亿 | 同上 |
| CN | Max | ¥659 | ¥6,948（¥579） | 820 亿 | 9,840 亿 | 同上 |
| INTL | Lite | $6 | $63.36（$5.28） | 41 亿 | 492 亿 | 同上 |
| INTL | Standard | $16 | $168.96（$14.08） | 110 亿 | 1,320 亿 | 同上 |
| INTL | Pro | $50 | $528（$44） | 380 亿 | 4,560 亿 | 同上 |
| INTL | Max | $100 | $1,056（$88） | 820 亿 | 9,840 亿 | 同上 |

- 模型：mimo-v2.6-pro、mimo-v2.6-flash、mimo-v2.5-asr、mimo-v2.5-tts 系列；Pro/Max 额外支持 mimo-v2.6-pro-ultraspeed。
- 折扣：首购 88 折（每账号 1 次）、连续包年 88 折；夜间 00:00–08:00（UTC+8）消耗 0.8×；无 5 小时/周限额；仅限编程工具使用，不支持退款。

### 6. 阿里云百炼 / Qwen

| 产品 | 地区 | 档位 | 月付 | 季付 | 年付 | 月 Credits / 并发 | 来源 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Token Plan | CN | Lite | ¥39（新客 ¥19.5） | ¥110* | ¥420* | 20,000 / 1–2 | [官方个人版](https://help.aliyun.com/zh/model-studio/token-plan-personal-overview) |
| Token Plan | CN | Essential | ¥79（新客 ¥39.5） | ¥220* | ¥860* | 45,000 / 2–3 | 同上 |
| Token Plan | CN | Standard | ¥139 | ¥396* | ¥1,510* | 80,000 / 3–4（含 Harness） | 同上 |
| Token Plan | CN | Pro | ¥312 | ¥900* | ¥3,550* | 200,000 / 6–8（含 Harness） | 同上 |
| Token Plan | INTL | Lite | $6（新客 $3） | — | — | 20,000 / 1–2 | [官方国际版](https://docs.modelstudio.console.alibabacloud.com/en/model-studio/token-plan-personal-overview) |
| Token Plan | INTL | Essential | $10（新客 $5） | — | — | 45,000 / 2–3 | 同上 |
| Token Plan | INTL | Standard | $18 | — | — | 80,000 / 3–4 | 同上 |
| Token Plan | INTL | Pro | $43 | — | — | 200,000 / 6–8（含 Harness） | 同上 |
| Coding Plan（旧版） | CN | Pro | ¥200（新客首月 ¥39.9） | — | — | 6,000 次/5h；45,000/周；90,000/月 | [Coding Plan](https://help.aliyun.com/zh/model-studio/coding-plan) |
| Coding Plan（旧版） | CN | Lite | 已停售（原价未列） | — | — | 2026-03-20 停新购、04-13 停续费 | 同上 |
| Coding Plan（旧版） | INTL | Pro | $50 | — | — | 6,000 次/5h；45,000/周；90,000/月 | [国际站](https://www.alibabacloud.com/help/en/model-studio/coding-plan) |

注：带 `*` 的季/年付价来自阿里云开发者社区文章（[1](https://developer.aliyun.com/article/1800394)、[2](https://developer.aliyun.com/article/1790684)），官方帮助页只列月付，已按 community / low 置信度写入 JSON。

- 2026-11-09 调整：Lite 额度 11,500→20,000，Essential 25,500→45,000，Standard 45,000→80,000，Pro 180,000→200,000；Pro 官网折扣价 ¥499→¥312、$68→$43。[中国公告](https://www.aliyun.com/notice/118815) · [国际公告](https://www.alibabacloud.com/zh/notice/detail?id=2273)
- 新客首月五折至 2027-01-01；夜间 22:00–08:00 qwen3.8-max/flash 4 折、DeepSeek V4 系 5 折；个人版不可退订、不可降配。

### 7. 腾讯混元 / TokenHub

| 系列 | 地区 | Lite | Standard | Pro | Max | 来源 |
| --- | --- | --- | --- | --- | --- | --- |
| Hy Token Plan | CN | ¥28 / 560 积分 | ¥78 / 1,560 积分 | ¥238 / 4,760 积分 | ¥468 / 9,360 积分 | [套餐概览](https://cloud.tencent.com/document/product/1823/130060) |
| 通用 Token Plan | CN | ¥39 / 780 积分 | ¥99 / 1,980 积分 | ¥299 / 5,980 积分 | ¥599 / 11,980 积分 | 同上 |
| 通用 Token Plan | INTL | $7 / 1,000 积分 | $17 / 2,600 积分 | $51 / 7,900 积分 | $103 / 15,900 积分 | [国际站文档](https://www.tencentcloud.com/document/product/1300/81315) |

- 1 元 = 20 积分；仅包月，当月有效、不结转；每个主账号最多同时持有 1 个通用 + 1 个 Hy，共用 API Key。
- Hy 仅支持 Hy4、Hy4 flash、Hy3（Hy3 2026-12-30 下线）；通用池含 DeepSeek V4.1/V4 Pro、GLM-5.4/5.3、Kimi K3.1 Pro/K3、MiniMax M4/M3.1、MiMo V2.6 Flash、Step 5、Hy4 等。
- 限时积分折扣活动会变化；2026-12-15 更新的[活动页](https://cloud.tencent.com/document/product/1823/140042)列出的进行中活动 1 截止 2026-12-16 12:00，未能确认 12-17 当日具体折扣，本表按标准月费记录，未计活动折扣。

### 8. WorkBuddy / CodeBuddy

| 地区 | 档位 | 月付目录价 | 连续包月 | 年付目录价 | 连续包年（折合/月） | 每月实得积分 | 来源 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CN | 标准版 | ¥99 | ¥70 | ¥840 | ¥672（¥56） | 4,000（基础 2,000 + 限时加赠 2,000） | [WorkBuddy 定价](https://www.workbuddy.cn/docs/workbuddy/Pricing) · [CodeBuddy 定价](https://www.codebuddy.cn/docs/ide/Account/pricing) |
| CN | 高级版 | ¥199 | ¥140 | ¥1,680 | ¥1,344（¥112） | 9,000（基础 4,000 + 加赠 5,000） | 同上 |
| CN | 旗舰版 | ¥999 | ¥700 | ¥8,400 | ¥6,720（¥560） | 50,000（基础 20,000 + 加赠 30,000） | 同上 |
| INTL | Pro | $20 | $10 | — | $96（$8） | 2,000（基础 1,000 + 赠送 1,000） | [WorkBuddy 国际定价](https://www.workbuddy.ai/docs/zh/workbuddy/pricing) · [CodeBuddy 国际](https://www.codebuddy.ai/docs/zh/ide/Account/pricing) |
| INTL | Pro+ | $50 | $25 | — | $240（$20） | 5,500（基础 2,500 + 赠送 3,000） | 同上 |
| INTL | Ultra | $200 | $100 | — | $960（$80） | 25,000（基础 10,000 + 赠送 15,000） | 同上 |

- 中国：WorkBuddy 与 WorkBuddy Code（CodeBuddy）同账号积分共享；连续包月 7 折、连续包年 5.6 折；加量包 1,000 积分/¥50/月。
- 国际：价格不含税；连续包月较单月省 50%，连续包年省 60%；基础与赠送积分按月重置；加购积分 100 积分/$2 起（1 个月有效）。
- 均为共享月积分池，官方未提及 5 小时/周限额；Free 版不在本次付费档清单内。

## 三、无法核实 / 低置信度项目

1. **阿里云中国 Token Plan 季/年付**：官方帮助页只列月付；季付 ¥110/¥220/¥396/¥900、年付 ¥420/¥860/¥1,510/¥3,550 来自阿里云开发者社区文章，多篇一致但非官方帮助页，已标 `community` / `low`，下单前需以百炼控制台为准。
2. **阿里云国际 Token Plan 季/年付**：未找到官方价格，未收录；国际站 `qwencloud.com` 的缓存页仍见旧价（$8/$16/$25），与官方文档 $6/$10/$18/$43 冲突，以官方文档为准。
3. **StepFun 旧 Mini 定价**：官方现行定价页只写“Mini 已停止新购”，历史价 ¥49/月（400M Credits）来自官网旧页/搜索索引，置信度 medium；国际旧 Flash Mini 原价未核实，未收录。
4. **StepFun 国际旧档 Flash Max（40,000M）**：只确认老用户保留，未核实其美元原价，未收录。
5. **Kimi 旧套餐定价**：Andante/Moderato/Allegretto/Allegro（国际 Moderato/Allegretto/Allegro/Vivace）仅确认老用户可继续使用/续费，当前购买页可能不展示，未逐档定价。
6. **腾讯限时积分折扣**：Hy4 等模型的折扣活动不定期调整；官方活动页 2026-12-15 版本的“进行中活动 1”截止 12-16 12:00，无法确认 12-17 当日是否仍有折扣，故未把折扣计入标准价。
7. **腾讯 Hy Token Plan 国际版**：国际站仅检索到通用 Token Plan 文档，未发现 Hy 国际版；不排除有未公开页面。
8. **WorkBuddy 中国区含税口径**：官方定价页未注明是否含税；国际页明确“价格不含税”。中国区若涉及发票/税费需另行确认。
9. **ModelDial 数据问题汇总**：Qwen 国际价格过时且 `conflict=True`、缺 Essential 档；StepFun 国际三档价格为空；MiniMax 国际缺 Scale 档、旧 Token Plan 名称（Plus/Max/Ultra）仍保留；WorkBuddy/CodeBuddy 完全未收录；GLM 部分行价格留空。以上均以本次官方调研结果为准。

## 四、官方来源汇总

- 智谱：[GLM Coding Plan 中国](https://www.bigmodel.cn/glm-coding) · [套餐概览](https://docs.bigmodel.cn/cn/coding-plan/overview) · [Z.ai 定价](https://z.ai/pricing) · [国际版概览](https://docs.z.ai/devpack/overview)
- Kimi：[中国会员帮助](https://www.kimi.com/help/membership/membership-overview) · [国际会员帮助](https://www.kimi.ai/zh-hans/help/membership/membership-overview) · [Kimi Code 会员权益](https://www.kimi.com/code/docs/kimi-code/membership.html) · [模型配置](https://www.kimi.com/code/docs/kimi-code/models.html)
- MiniMax：[中国 M Plan](https://www.minimax.cn/m-plan) · [国际 M Plan](https://www.minimax.io/m-plan) · [中国概览](https://platform.minimax.cn/docs/m-plan/intro) · [国际概览](https://platform.minimax.io/docs/m-plan/intro) · [中国 FAQ](https://platform.minimax.cn/docs/m-plan/faq) · [国际 FAQ](https://platform.minimax.io/docs/m-plan/faq) · [闲时优惠](https://platform.minimax.cn/docs/m-plan/off-peak-offer)
- StepFun：[中国套餐与计费](https://platform.stepfun.com/docs/zh/step-plan/pricing) · [中国概览](https://platform.stepfun.com/docs/zh/step-plan/overview) · [档位调整公告](https://platform.stepfun.com/docs/zh/announcements/step-plan-tier-adjustment) · [国际概览](https://platform.stepfun.ai/docs/en/step-plan/overview) · [国际调整公告](https://platform.stepfun.ai/docs/en/announcements/step-plan-tier-adjustment)
- MiMo：[Token Plan 个人版](https://mimo.mi.com/docs/zh-CN/tokenplan)
- 阿里云：[Token Plan 中国](https://help.aliyun.com/zh/model-studio/token-plan-personal-overview) · [Token Plan 国际](https://docs.modelstudio.console.alibabacloud.com/en/model-studio/token-plan-personal-overview) · [Coding Plan 中国](https://help.aliyun.com/zh/model-studio/coding-plan) · [Coding Plan 国际](https://www.alibabacloud.com/help/en/model-studio/coding-plan) · [降价公告](https://www.aliyun.com/notice/118815)
- 腾讯：[个人版套餐概览（中国）](https://cloud.tencent.com/document/product/1823/130060) · [个人版概览（国际）](https://www.tencentcloud.com/document/product/1300/81315) · [限时优惠活动](https://cloud.tencent.com/document/product/1823/140042)
- WorkBuddy / CodeBuddy：[中国 WorkBuddy 定价](https://www.workbuddy.cn/docs/workbuddy/Pricing) · [中国 CodeBuddy 定价](https://www.codebuddy.cn/docs/ide/Account/pricing) · [国际 WorkBuddy 定价](https://www.workbuddy.ai/docs/zh/workbuddy/pricing) · [国际 CodeBuddy 定价](https://www.codebuddy.ai/docs/zh/ide/Account/pricing)
