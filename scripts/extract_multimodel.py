# -*- coding: utf-8 -*-
"""Extract the 13 multi-model provider sections from the saved ModelDial subscriptions HTML.

The page's main 41-plan matrix is backed by an embedded JS dataset, but the extra
"multi-model" plans (X Subscription, Copilot, Devin, Factory, Kiro, WorkBuddy,
Aliyun Bailian, Volcengine Ark, OpenCode, Command Code, Cline, OpenDesign, Ollama)
are server-rendered HTML sections and are NOT in that embedded array. This script
captures their plan names, USD prices, model-specific monthly token quotas and
"tokens per $1" values.

Output: data/raw/modeldial_multimodel_plans.json
"""
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from lxml import html

ROOT = Path(__file__).resolve().parent.parent
SRC = str(ROOT / "data" / "raw" / "modeldial_subscriptions.html")
OUT = str(ROOT / "data" / "raw" / "modeldial_multimodel_plans.json")


def parse_cn_amount(text: str):
    """'6.07 亿' -> 607000000.0, '1,520 万' -> 15200000.0, '2.03 亿' ..."""
    t = (text or "").replace(",", "").replace(" ", "")
    m = re.match(r"([0-9]+(?:\.[0-9]+)?)(亿|万)?", t)
    if not m:
        return None
    v = float(m.group(1))
    unit = m.group(2)
    if unit == "亿":
        v *= 1e8
    elif unit == "万":
        v *= 1e4
    return v


def parse_usd_price(text: str):
    m = re.search(r"\$([0-9,]+(?:\.[0-9]+)?)", text or "")
    return float(m.group(1).replace(",", "")) if m else None


GROUP_META = {
    "X Subscription · Cursor": {
        "display": "X Subscription",
        "provider_code": "xai",
        "region": "GLOBAL",
        "keys": {"Plus": "xsub-plus", "Premium": "xsub-premium", "Super": "xsub-super", "Ultra": "xsub-ultra"},
        "note": "原 SuperGrok 与 Cursor 已合并为 The X Subscription；这只是新客在售的四档个人订阅。",
        "source": "https://docs.grok.com/x-subscription/pricing",
    },
    "GitHub Copilot": {
        "display": "GitHub Copilot",
        "provider_code": "github",
        "region": "GLOBAL",
        "keys": {"Pro": "copilot-pro", "Pro+": "copilot-pro-plus", "Max": "copilot-max"},
        "note": "ModelDial 按 Grok 4.7 / Claude Opus 5.5 实测额度折算；官方额度单位为 GitHub AI Credits。",
        "source": "https://docs.github.com/en/copilot/get-started/plans",
    },
    "Factory Droid": {
        "display": "Factory Droid",
        "provider_code": "factory",
        "region": "GLOBAL",
        "keys": {"Pro": "factory-pro", "Max": "factory-max"},
        "note": "ModelDial 按 Grok 4.7 / Claude Opus 5.5 实测折算；官方为滚动窗口 + Droid Core 备用池。",
        "source": "https://factory.com/pricing",
    },
    "Devin": {
        "display": "Devin",
        "provider_code": "devin",
        "region": "GLOBAL",
        "keys": {"Pro": "devin-pro", "Max": "devin-max"},
        "note": "官方 Pro $20 / Max $200；ModelDial 按 Claude Opus 5.5 折算月均额度。",
        "source": "https://devin.ai/pricing",
    },
    "Kiro": {
        "display": "Kiro",
        "provider_code": "kiro",
        "region": "GLOBAL",
        "keys": {"Pro": "kiro-pro", "Pro+": "kiro-pro-plus", "Pro Max": "kiro-pro-max", "Power": "kiro-power"},
        "note": "官方按 credits 计费（Pro 1,000 / Pro+ 2,000 / Pro Max 5,000 / Power 10,000）；ModelDial 按 Claude Opus 5.5 折算。",
        "source": "https://kiro.dev/pricing/",
    },
    "WorkBuddy": {
        "display": "WorkBuddy",
        "provider_code": "workbuddy",
        "region": "CN",
        "keys": {"标准版": "workbuddy-standard", "高级版": "workbuddy-advanced", "旗舰版": "workbuddy-flagship"},
        "note": "ModelDial 价格对应官方连续包月 7 折（¥70/¥140/¥700）；官方原价 ¥99/¥199/¥999。按 DeepSeek V4.1 Flash 1017 实测折算。",
        "source": "",
    },
    "阿里云百炼": {
        "display": "阿里云百炼",
        "provider_code": "aliyun",
        "region": "CN",
        "keys": {"Token Plan Lite": "aliyun-token-lite", "Token Plan Essential": "aliyun-token-essential",
                 "Token Plan Standard": "aliyun-token-standard", "Token Plan Pro": "aliyun-token-pro"},
        "note": "ModelDial 仍显示旧价（Pro $74.33）；官方 2026-11-09 起中国 Token Plan Pro 已降至 ¥312/月。",
        "source": "",
    },
    "火山方舟": {
        "display": "火山方舟",
        "provider_code": "volcengine",
        "region": "CN",
        "keys": {"Coding Plan Lite": "volcengine-coding-lite", "Coding Plan Pro": "volcengine-coding-pro"},
        "note": "按 DeepSeek V4.1 Flash 1017 实测折算。",
        "source": "",
    },
    "OpenCode": {
        "display": "OpenCode",
        "provider_code": "opencode",
        "region": "GLOBAL",
        "keys": {"Go": "opencode-go"},
        "note": "OpenCode Go $10/月；按 DeepSeek V4.1 Flash 1017 实测折算，属于极低 $/Token 的编码订阅。",
        "source": "https://opencode.ai/",
    },
    "Command Code": {
        "display": "Command Code",
        "provider_code": "commandcode",
        "region": "GLOBAL",
        "keys": {"GOAT": "commandcode-goat"},
        "note": "Command Code GOAT $10/月；按 DeepSeek V4.1 Flash 1017 实测折算。",
        "source": "https://commandcode.ai/",
    },
    "Cline": {
        "display": "Cline",
        "provider_code": "cline",
        "region": "GLOBAL",
        "keys": {"Pass": "cline-pass"},
        "note": "Cline Pass $9.99/月；按 DeepSeek V4.1 Flash 1017 实测折算。",
        "source": "https://cline.bot/pricing",
    },
    "OpenDesign": {
        "display": "OpenDesign",
        "provider_code": "opendesign",
        "region": "GLOBAL",
        "keys": {"Go": "opendesign-go"},
        "note": "OpenDesign Go $10/月；按 DeepSeek V4.1 Flash 1017 实测折算。",
        "source": "",
    },
    "Ollama": {
        "display": "Ollama",
        "provider_code": "ollama",
        "region": "GLOBAL",
        "keys": {"Pro": "ollama-pro", "Max": "ollama-max", "Team（共享）": "ollama-team"},
        "note": "Team（共享）为团队共享套餐，不纳入个人组合优化；Pro/Max 按 DeepSeek V4.1 Flash 1017 实测折算。",
        "source": "https://ollama.com/pricing",
    },
}

RAW_MODEL_TO_KEY = {
    "Composer 2.5": "composer-2.5",
    "Grok 4.7": "grok-4.7",
    "Claude Opus 5.5": "claude-opus-5.5",
    "DeepSeek V4.1 Flash 1017": "deepseek-flash",
}


def main():
    doc = html.parse(SRC).getroot()
    secs = doc.xpath("//section[contains(@class,'subscription-multi-model-module')]")
    groups = []
    total_plans = 0
    total_rows = 0
    for sec in secs:
        raw_group = " ".join(sec.xpath(".//h2//text()")).strip()
        meta = GROUP_META.get(raw_group)
        if not meta:
            raise RuntimeError("unmapped multi-model group: " + raw_group)
        plans = []
        for row in sec.xpath(".//div[contains(@class,'__overviewRow') and not(contains(@class,'__columns'))]"):
            plan_name = " ".join(row.xpath("./strong//text()")).strip()
            price_text = " ".join(row.xpath("./span[contains(@class,'__price')]//text()")).strip()
            price = parse_usd_price(price_text)
            rows = []
            for ir in row.xpath(".//div[contains(@class,'__includedRow') and not(contains(@class,'__includedHeader'))]"):
                model_raw = " ".join(ir.xpath(".//a//text()")).strip()
                cells = [" ".join(x.xpath(".//text()")).strip() for x in ir.xpath("./span")]
                tokens = parse_cn_amount(cells[0]) if cells else None
                per_dollar = parse_cn_amount(cells[1]) if len(cells) > 1 else None
                rows.append({
                    "model_name": model_raw,
                    "model_key": RAW_MODEL_TO_KEY.get(model_raw),
                    "monthly_tokens": tokens,
                    "tokens_per_dollar": per_dollar,
                    "cells": cells,
                })
            key = meta["keys"].get(plan_name)
            if not key:
                raise RuntimeError("unmapped plan in " + raw_group + ": " + plan_name)
            plans.append({
                "plan_key": key,
                "raw_group": raw_group,
                "group_name": meta["display"],
                "provider_code": meta["provider_code"],
                "region": meta["region"],
                "plan_name": plan_name,
                "price_usd": price,
                "price_text": price_text,
                "note": meta["note"],
                "source_url": meta["source"],
                "rows": rows,
            })
            total_plans += 1
            total_rows += len(rows)
        groups.append({"raw_group": raw_group, "display_group": meta["display"], "plans": plans})
    out = {
        "schema_version": 1,
        "source": "https://modeldial.com/subscriptions",
        "parsed_at": datetime.now(timezone.utc).isoformat(),
        "note": "Server-rendered multi-model plan sections; monthly token quotas are ModelDial published estimates.",
        "plan_count": total_plans,
        "quota_row_count": total_rows,
        "groups": groups,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print(json.dumps({"plans": total_plans, "rows": total_rows, "groups": len(groups), "out": OUT}, ensure_ascii=False))


if __name__ == "__main__":
    main()
