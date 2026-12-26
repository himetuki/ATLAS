/*
 * AI Subscription Combo Calculator — search core (dependency-free UMD).
 * Works in the browser and in Node (require) for tests.
 *
 * Model semantics
 * - A "lane" = one subscription plan used with one specific model on one account.
 * - Repeating the same lane k times = buying k accounts of that plan, each assigned
 *   that model. Mixing lanes = multiple plans/accounts.
 * - A combo's intelligence = MAX score among its lanes (hard tasks go to the smartest
 *   lane); total quota is additive across accounts. "strictQuota" counts only lanes
 *   whose own score passes the threshold.
 * - Budget is the total monthly USD subscription spend.
 */
(function (root) {
  'use strict';

  var EPS = 1e-7;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function quotaOf(lane, metric) {
    return metric === 'tokens' ? lane.monthly_tokens / 1e8 : lane.monthly_api_usd;
  }

  /**
   * Cheapest exact-coverage cost of `plan` for `months` months in the target display currency.
   * Uses the plan's billing_options (month / quarter / year cycles) and picks the cheapest
   * combination whose cycle lengths sum exactly to `months`; falls back to monthly × months.
   */
  function planCostForMonths(plan, months, currency, fxRate) {
    var fx = (fxRate && fxRate > 0) ? fxRate : 7.10;
    var cur = currency === 'CNY' ? 'CNY' : 'USD';
    months = Math.max(1, Math.round(Number(months) || 1));
    var opts = (plan && Array.isArray(plan.billing_options) ? plan.billing_options : []).map(function (b) {
      var targetCost;
      if (cur === 'CNY') {
        // Prefer the native price for CNY-priced plans; USD-priced plans must follow the live FX rate.
        if (b.native_currency === 'CNY' && b.native_price != null) targetCost = b.native_price;
        else if (b.native_currency === 'USD' && b.price_usd != null) targetCost = b.price_usd * fx;
        else targetCost = (b.cny_price != null ? b.cny_price : b.price_usd * fx);
      } else {
        if (b.native_currency === 'USD' && b.price_usd != null) targetCost = b.price_usd;
        else if (b.native_currency === 'CNY' && b.price_usd != null) targetCost = b.price_usd;
        else targetCost = (b.price_usd != null ? b.price_usd : b.native_price);
      }
      return { months: Math.max(1, Math.round(b.months || 1)), cost: Math.max(0, Number(targetCost) || 0) };
    }).filter(function (b) { return b.months <= months; });
    if (!opts.length || !opts.some(function (b) { return b.months === 1; })) {
      var monthly = plan
        ? (cur === 'CNY' ? (plan.cny_monthly_price != null ? plan.cny_monthly_price : plan.monthly_subscription_usd * fx) : plan.monthly_subscription_usd)
        : 0;
      opts.push({ months: 1, cost: Math.max(0, Number(monthly) || 0) });
    }
    var dp = new Array(months + 1).fill(Infinity);
    dp[0] = 0;
    for (var m = 1; m <= months; m++) {
      for (var i = 0; i < opts.length; i++) {
        var o = opts[i];
        if (o.months <= m && dp[m - o.months] + o.cost < dp[m]) dp[m] = dp[m - o.months] + o.cost;
      }
    }
    return isFinite(dp[months]) ? dp[months] : null;
  }

  /**
   * Build period-scaled lanes for search:
   * - cost for the selected months using billing cycles (and selected currency);
   * - quota and API value multiplied by months (API converted to the display currency);
   * - tokens multiplied by months.
   * Caller should pass period budget = monthlyBudget * months and period quota target =
   * monthlyQuota * months to search().
   */
  function preparePeriodData(data, params) {
    var p = params || {};
    var months = clamp(Math.round(Number(p.durationMonths) || 1), 1, 36);
    var currency = p.currency === 'CNY' ? 'CNY' : 'USD';
    var fx = Number(p.fxRate) > 0 ? Number(p.fxRate) : 7.10;
    var planMap = new Map((data.plans || []).map(function (x) { return [x.plan_key, x]; }));
    var apiFactor = months * (currency === 'CNY' ? fx : 1);
    var prepared = (data.lanes || []).map(function (l) {
      var plan = planMap.get(l.plan_key);
      var periodCost = plan ? planCostForMonths(plan, months, currency, fx) : null;
      if (periodCost == null) {
        var monthlyTarget = currency === 'CNY'
          ? (l.cny_price != null ? l.cny_price : l.price_usd * fx)
          : l.price_usd;
        periodCost = monthlyTarget * months;
      }
      var mix = null;
      if (l.mix && Array.isArray(l.mix.models)) {
        mix = Object.assign({}, l.mix, {
          models: l.mix.models.map(function (m) {
            return Object.assign({}, m, {
              api_usd: m.api_usd == null ? null : m.api_usd * apiFactor,
              used_api_usd: m.used_api_usd == null ? null : m.used_api_usd * apiFactor,
              tokens: m.tokens == null ? null : m.tokens * months,
              used_tokens: m.used_tokens == null ? null : m.used_tokens * months,
            });
          }),
        });
      }
      return Object.assign({}, l, {
        price_usd: periodCost,
        monthly_api_usd: l.monthly_api_usd == null ? null : l.monthly_api_usd * apiFactor,
        monthly_tokens: l.monthly_tokens == null ? null : l.monthly_tokens * months,
        weekly_tokens: l.weekly_tokens == null ? null : l.weekly_tokens * months,
        five_hour_tokens: l.five_hour_tokens == null ? null : l.five_hour_tokens * months,
        period_cost: periodCost,
        duration_months: months,
        mix: mix,
      });
    });
    return Object.assign({}, data, { lanes: prepared });
  }

  /**
   * Build synthetic "single plan, multiple models" lanes.
   * Each output lane = one plan account that uses all selected models available in the plan
   * (or all available models when selectedModels is null), with weights normalized to shares.
   * Per-model usage = share × that model's full-plan quota; the lane quota is the sum of
   * per-model usage (the shared pool is not double-counted).
   * Returns one lane per plan that has at least two eligible models with a score for workType.
   */
  function buildMixLanes(lanes, plans, params) {
    var p = params || {};
    var wt = p.workType || 'coding_overall';
    var selected = p.selectedModels || null;
    var weightsMap = p.modelWeights || {};
    var planMap = new Map((plans || []).map(function (x) { return [x.plan_key, x]; }));
    var groups = new Map();
    (lanes || []).forEach(function (l) {
      if (!l.scores || l.scores[wt] == null) return;
      if (selected && selected.indexOf(l.model_key) < 0) return;
      if (!groups.has(l.plan_key)) groups.set(l.plan_key, []);
      groups.get(l.plan_key).push(l);
    });
    var out = [];
    groups.forEach(function (list, planKey) {
      var plan = planMap.get(planKey);
      if (!plan) return;
      var byModel = new Map();
      list.forEach(function (l) { if (!byModel.has(l.model_key)) byModel.set(l.model_key, l); });
      var ml = Array.from(byModel.values());
      if (ml.length < 2) return;
      var weights = ml.map(function (l) {
        var w = Number(weightsMap[l.model_key]);
        return (w > 0 && isFinite(w)) ? w : 1;
      });
      var totalW = weights.reduce(function (a, b) { return a + b; }, 0);
      if (!(totalW > 0)) return;
      var shares = weights.map(function (w) { return w / totalW; });
      var mixModels = ml.map(function (l, i) {
        return {
          model_key: l.model_key, model_name: l.model_name, lane_id: l.lane_id,
          score: l.scores[wt], share: shares[i], weight: weights[i],
          api_usd: l.monthly_api_usd, tokens: l.monthly_tokens,
          used_api_usd: l.monthly_api_usd == null ? null : l.monthly_api_usd * shares[i],
          used_tokens: l.monthly_tokens == null ? null : l.monthly_tokens * shares[i],
        };
      });
      var allApi = mixModels.every(function (m) { return m.api_usd != null; });
      var allTokens = mixModels.every(function (m) { return m.tokens != null; });
      var api = allApi ? mixModels.reduce(function (s, m) { return s + m.used_api_usd; }, 0) : null;
      var tokens = allTokens ? mixModels.reduce(function (s, m) { return s + m.used_tokens; }, 0) : null;
      var scoreKeys = {};
      ml.forEach(function (l) { Object.keys(l.scores || {}).forEach(function (k) { scoreKeys[k] = true; }); });
      var scores = {};
      Object.keys(scoreKeys).forEach(function (k) {
        var vals = ml.map(function (l) { return l.scores ? l.scores[k] : null; }).filter(function (v) { return v != null; });
        if (vals.length) scores[k] = Math.max.apply(null, vals);
      });
      var best = ml.slice().sort(function (a, b) { return b.scores[wt] - a.scores[wt]; })[0];
      var label = mixModels.map(function (m) { return m.model_name + ' ' + Math.round(m.share * 100) + '%'; }).join(' + ');
      var baseEvidence = best.evidence || {};
      out.push({
        lane_id: 'mix__' + planKey + '__' + ml.map(function (l) { return l.model_key; }).sort().join('__'),
        plan_key: planKey, plan_name: plan.plan_name, group_name: plan.group_name,
        provider_code: plan.provider_code, region: plan.region, plan_order: plan.catalog_order,
        tier: plan.tier, legacy: 0, retiring: 0, in_calculator: 1, api_derived: 0, api_basis: null,
        model_key: best.model_key, model_name: best.model_name,
        mix: { label: label, models: mixModels, work_type: wt },
        mix_label: label,
        price_usd: plan.monthly_subscription_usd, native_price: plan.monthly_price, currency: plan.currency,
        monthly_api_usd: api, monthly_tokens: tokens, weekly_tokens: null, five_hour_tokens: null,
        scores: scores,
        plan_note: '套餐内多模型配比：' + label + '（各模型用量按份额 × 单模型全量额度估算，共享额度池不重复相加）',
        plan_promo_flag: plan.promo_flag || 'unknown', plan_promo_note: plan.promo_note || '',
        api_ref: best.api_ref,
        evidence: Object.assign({}, baseEvidence, {
          token_note_zh: '套餐内多模型配比估算：份额 × 该模型在套餐内的单模型月额度；各模型共享同一额度池，不重复累加。' + (baseEvidence.token_note_zh ? ' ' + baseEvidence.token_note_zh : ''),
        }),
      });
    });
    return out;
  }

  function paretoFilter(lanes) {
    var sorted = lanes.slice().sort(function (a, b) {
      return (a.price_usd - b.price_usd) || (b.quota - a.quota) || (b.score - a.score) ||
        String(a.lane_id).localeCompare(String(b.lane_id));
    });
    var front = [];
    for (var i = 0; i < sorted.length; i++) {
      var x = sorted[i];
      var dominated = false;
      for (var j = 0; j < front.length; j++) {
        var y = front[j];
        if (y.price_usd <= x.price_usd + EPS && y.quota >= x.quota - EPS && y.score >= x.score - EPS) {
          dominated = true;
          break;
        }
      }
      if (!dominated) front.push(x);
    }
    return front;
  }

  function makeSignature(chosen) {
    var counts = {};
    for (var i = 0; i < chosen.length; i++) {
      counts[chosen[i].lane_id] = (counts[chosen[i].lane_id] || 0) + 1;
    }
    return Object.keys(counts).sort().map(function (k) { return k + '*' + counts[k]; }).join('|');
  }

  /**
   * Flatten a combo into scoring components: one per used model, weighted by its
   * quota in the current metric. For a normal lane the component is the lane; for a
   * mix lane each model's used quota is its weight. `items` may be raw lanes (no qty)
   * or aggregated result items (qty).
   */
  function comboComponents(items, metric) {
    var out = [];
    (items || []).forEach(function (it) {
      var qty = it.qty == null ? 1 : it.qty;
      if (it.mix && it.mix.models && it.mix.models.length) {
        it.mix.models.forEach(function (m) {
          var q = metric === 'tokens' ? m.used_tokens : m.used_api_usd;
          if (q == null) q = 0;
          var sc = Number(m.score);
          if (isFinite(sc) && q > 0) out.push({ score: sc, weight: q * qty });
        });
      } else {
        var q = it.quota != null ? it.quota : (metric === 'tokens' ? (it.monthly_tokens || 0) : (it.monthly_api_usd || 0));
        var sc = Number(it.score);
        if (isFinite(sc) && q > 0) out.push({ score: sc, weight: q * qty });
      }
    });
    return out;
  }
  function weightedSmartScore(comps, fallback) {
    var sw = 0, w = 0;
    comps.forEach(function (c) { sw += c.score * c.weight; w += c.weight; });
    return w > 0 ? sw / w : fallback;
  }
  function equivalentQuotaOf(comps, fallback) {
    var minScore = Infinity;
    comps.forEach(function (c) { if (c.score > 0 && c.score < minScore) minScore = c.score; });
    if (!isFinite(minScore) || minScore <= 0) minScore = 1;
    var total = 0;
    comps.forEach(function (c) { total += c.weight * (Math.max(0, c.score) / minScore); });
    return comps.length ? total : fallback;
  }

  function buildResult(chosen, meta) {
    var items = [];
    var byLane = {};
    for (var i = 0; i < chosen.length; i++) {
      var l = chosen[i];
      if (!byLane[l.lane_id]) {
        byLane[l.lane_id] = {
          lane_id: l.lane_id, plan_key: l.plan_key, plan_name: l.plan_name,
          group_name: l.group_name, region: l.region, plan_order: l.plan_order,
          model_key: l.model_key, model_name: l.model_name, qty: 0,
          mix: l.mix || null, mix_label: l.mix_label || null,
          price_usd: l.price_usd, native_price: l.native_price, currency: l.currency,
          monthly_api_usd: l.monthly_api_usd, monthly_tokens: l.monthly_tokens,
          weekly_tokens: l.weekly_tokens, five_hour_tokens: l.five_hour_tokens,
          score: l.score, quota: l.quota, api_ref: l.api_ref, evidence: l.evidence,
        };
        items.push(byLane[l.lane_id]);
      }
      byLane[l.lane_id].qty++;
    }
    items.sort(function (a, b) { return (a.plan_order - b.plan_order) || (b.quota - a.quota) || String(a.model_name).localeCompare(String(b.model_name)); });

    var totalCost = 0, totalQuota = 0, totalApi = 0, totalTokens = 0, qualifiedQuota = 0, unknownApiAccounts = 0;
    var maxScore = -Infinity, topItem = null, accounts = 0, planKeys = {};
    for (var k = 0; k < items.length; k++) {
      var it = items[k];
      totalCost += it.price_usd * it.qty;
      totalQuota += it.quota * it.qty;
      if (it.monthly_api_usd == null) unknownApiAccounts += it.qty;
      else totalApi += it.monthly_api_usd * it.qty;
      totalTokens += it.monthly_tokens * it.qty;
      if (it.score >= meta.minScore - EPS) qualifiedQuota += it.quota * it.qty;
      if (it.score > maxScore + EPS) { maxScore = it.score; topItem = it; }
      accounts += it.qty;
      planKeys[it.plan_key] = true;
    }
    var planCount = Object.keys(planKeys).length;
    var fx = (meta.fxRate && meta.fxRate > 0) ? meta.fxRate : 7.10;
    var displayCurrency = meta.currency === 'CNY' ? 'CNY' : 'USD';
    var costCny = totalCost * (displayCurrency === 'CNY' ? 1 : fx);
    var comps = comboComponents(items, meta.quotaMetric);
    var smartScore = weightedSmartScore(comps, maxScore);
    var quotaEquivalent = equivalentQuotaOf(comps, totalQuota);
    var effectiveQuota = meta.quotaEquivalent ? quotaEquivalent : totalQuota;
    var rankingScore = meta.smartEqual ? smartScore : maxScore;
    var quotaPerCny = null;
    var scorePerCny = null;
    if (costCny > 0) {
      // API-equivalent quota / CNY spent is a CNY-to-CNY ratio (quota in CNY / cost in CNY).
      // Token quota / CNY spent is 亿 Token per CNY.
      if (meta.quotaMetric === 'tokens') quotaPerCny = effectiveQuota / costCny;
      else quotaPerCny = (effectiveQuota * (displayCurrency === 'CNY' ? 1 : fx)) / costCny;
      scorePerCny = rankingScore / costCny;
    }
    var tokenPrice = totalTokens > 0 ? totalApi / totalTokens : null;
    var tokenReq = Number(meta.tokenRequired) || 0;
    var tokenShortfall = meta.tokenOnly ? (tokenReq * 1e8 - totalTokens) : null;
    var apiBudgetAll = !!meta.apiBudgetAll;
    var tokenAdj = null;
    if (meta.tokenOnly && meta.useApi && tokenPrice != null) {
      if (apiBudgetAll) {
        // Use all remaining budget for API; net cost is exactly the budget.
        tokenAdj = Math.max(0, (Number(meta.budget) || 0) - totalCost);
      } else {
        // API only tops up the shortfall to the Token requirement; no negative credit for excess.
        tokenAdj = Math.max(0, tokenShortfall) * tokenPrice;
      }
    }
    var effectiveCost = tokenAdj != null ? totalCost + tokenAdj : null;
    return {
      signature: makeSignature(chosen),
      items: items,
      total_cost: totalCost,
      quota: effectiveQuota,
      quota_raw: totalQuota,
      smart_score: smartScore,
      ranking_score: rankingScore,
      smart_equal: !!meta.smartEqual,
      quota_equivalent: !!meta.quotaEquivalent,
      total_api_usd: totalApi,
      total_tokens: totalTokens,
      qualified_quota: qualifiedQuota,
      api_value_known: unknownApiAccounts === 0,
      api_unknown_accounts: unknownApiAccounts,
      token_only: !!meta.tokenOnly,
      api_included: !!meta.useApi,
      api_topup: !!meta.apiTopup,
      api_budget_all: apiBudgetAll,
      token_required: meta.tokenOnly ? tokenReq : null,
      token_shortfall_tokens: tokenShortfall,
      token_api_price: tokenPrice,
      api_adjustment: tokenAdj,
      effective_cost: effectiveCost,
      api_gap_cost: (meta.tokenOnly && tokenPrice != null) ? Math.max(0, tokenShortfall) * tokenPrice : null,
      max_score: maxScore,
      top_model: topItem ? topItem.model_name : null,
      top_model_key: topItem ? topItem.model_key : null,
      accounts: accounts,
      plan_types: planCount,
      cost_per_quota: totalQuota > 0 ? totalCost / totalQuota : null,
      cost_cny: costCny,
      quota_per_cny: quotaPerCny,
      score_per_cny: scorePerCny,
      feasible: true,
    };
  }

  function insertTop(list, item, cmp, limit) {
    if (!limit || list.length >= limit && cmp(item, list[list.length - 1]) >= 0) return;
    var i = 0;
    while (i < list.length && cmp(list[i], item) <= 0) i++;
    list.splice(i, 0, item);
    if (list.length > limit) list.pop();
  }

  /**
   * Search combinations.
   * @param {object} data  calculator_data.json (lanes, work_types, benchmark_models, plans)
   * @param {object} params {workType, modelFilter, minScore, quotaRequired, budget, quotaMetric,
   *                         mode, maxAccounts, strictQuota}
   */
  function search(data, params) {
    var p = Object.assign({
      workType: 'coding_overall', modelFilter: 'any', minScore: 0, quotaRequired: 0,
      budget: 100, quotaMetric: 'api_usd', mode: 'any', maxAccounts: 6, strictQuota: false,
      currency: 'USD', fxRate: 7.10, durationMonths: 1, apiTopup: false, apiBudgetAll: false, tokenOnly: false, tokenRequired: 0, useApi: false, smartEqual: false, quotaEquivalent: false,
    }, params || {});
    var metric = p.quotaMetric === 'tokens' ? 'tokens' : 'api_usd';
    var mode = ['any', 'repeat', 'single', 'mix', 'platform'].indexOf(p.mode) >= 0 ? p.mode : 'any';
    var displayCurrency = p.currency === 'CNY' ? 'CNY' : 'USD';
    var fxRate = Number(p.fxRate) > 0 ? Number(p.fxRate) : 7.10;
    var durationMonths = clamp(Math.round(Number(p.durationMonths) || 1), 1, 36);
    var maxAccounts = clamp(Math.round(Number(p.maxAccounts) || 1), 1, 12);
    var budget = Math.max(0, Number(p.budget) || 0);
    var minScore = clamp(Number(p.minScore) || 0, 0, 100);
    var quotaRequired = Math.max(0, Number(p.quotaRequired) || 0);
    var apiTopup = !!p.apiTopup;
    var apiBudgetAll = !!p.apiBudgetAll;
    var smartEqual = !!p.smartEqual;
    var quotaEquivalent = !!p.quotaEquivalent;
    // Backward-compatible aliases for internal/test callers of v6 token-only API mode.
    var tokenOnly = apiTopup || !!p.tokenOnly;
    var tokenRequired = Math.max(0, Number(p.tokenRequired) || 0);
    var useApi = apiTopup || !!p.useApi;
    var workType = p.workType;
    var modelFilter = p.modelFilter || 'any';
    var strictQuota = !!p.strictQuota;

    var workTypeDef = (data.work_types || []).find(function (w) { return w.id === workType; }) || null;
    var allWorkLanes = (data.lanes || []).filter(function (l) { return l.scores && l.scores[workType] != null; });
    var modelLanes = modelFilter === 'any' ? allWorkLanes : allWorkLanes.filter(function (l) { return l.model_key === modelFilter; });

    var base = modelLanes.map(function (l) {
      var c = Object.assign({}, l, { score: l.scores[workType], quota: quotaOf(l, metric) });
      return c;
    }).filter(function (l) { return l.quota > 0 && l.price_usd != null && l.price_usd >= 0; });

    var maxScoreAvailable = base.length ? Math.max.apply(null, base.map(function (l) { return l.score; })) : null;
    var topAvailable = base.length ? base.slice().sort(function (a, b) { return b.score - a.score || a.price_usd - b.price_usd; })[0] : null;

    // Strict mode: only lanes that clear the intelligence threshold may contribute quota.
    var eligible = strictQuota ? base.filter(function (l) { return l.score >= minScore - EPS; }) : base;
    // A lane that alone costs more than the budget can never appear in a feasible combo.
    var affordable = eligible.filter(function (l) { return l.price_usd <= budget + EPS; });

    var front = paretoFilter(affordable).sort(function (a, b) {
      return (a.price_usd - b.price_usd) || (b.quota - a.quota) || (b.score - a.score) ||
        String(a.lane_id).localeCompare(String(b.lane_id));
    });

    var limit = 10;
    var cheapest = [], biggest = [], strongest = [], quotaEff = [], scoreEff = [], tokenCost = [];
    var resultMap = new Map();
    var feasibleSeen = 0;
    var relaxed = { max_quota_under_budget: 0, max_score_under_budget: null, max_quota_combo: null };
    var nodes = 0;

    function rankCost(r) { return (apiTopup && r.effective_cost != null) ? r.effective_cost : r.total_cost; }
    function cmpCost(a, b) { return (rankCost(a) - rankCost(b)) || (b.quota - a.quota) || (b.max_score - a.max_score) || (a.accounts - b.accounts) || a.signature.localeCompare(b.signature); }
    function cmpQuota(a, b) { return (b.quota - a.quota) || (a.total_cost - b.total_cost) || (b.max_score - a.max_score) || (a.accounts - b.accounts) || a.signature.localeCompare(b.signature); }
    function cmpScore(a, b) { return ((b.ranking_score != null ? b.ranking_score : b.max_score) - (a.ranking_score != null ? a.ranking_score : a.max_score)) || (a.total_cost - b.total_cost) || (b.quota - a.quota) || a.signature.localeCompare(b.signature); }
    function cmpQuotaEff(a, b) { return (b.quota_per_cny - a.quota_per_cny) || (a.total_cost - b.total_cost) || (b.max_score - a.max_score) || a.signature.localeCompare(b.signature); }
    function cmpScoreEff(a, b) { return (b.score_per_cny - a.score_per_cny) || (a.total_cost - b.total_cost) || (b.quota - a.quota) || a.signature.localeCompare(b.signature); }
    function cmpTokenCost(a, b) { return (a.effective_cost - b.effective_cost) || (a.total_cost - b.total_cost) || (b.quota - a.quota) || (b.max_score - a.max_score) || a.signature.localeCompare(b.signature); }

    function consider(chosen, cost, quota, maxScore, qualifiedQuota, accounts, planKeys) {
      nodes++;
      if (quota > relaxed.max_quota_under_budget + EPS) {
        relaxed.max_quota_under_budget = quota;
        relaxed.max_quota_combo = chosen.slice();
      }
      if (relaxed.max_score_under_budget == null || maxScore > relaxed.max_score_under_budget) relaxed.max_score_under_budget = maxScore;
      var comps = (smartEqual || quotaEquivalent) ? comboComponents(chosen, metric) : null;
      var rankQuota = quotaEquivalent && comps ? equivalentQuotaOf(comps, quota) : quota;
      var rankScore = smartEqual && comps ? weightedSmartScore(comps, maxScore) : maxScore;
      if (rankScore < minScore - EPS) return;
      if (cost > budget + EPS) return;
      if (!tokenOnly && rankQuota < quotaRequired - EPS) return;
      var effCost = null;
      if (tokenOnly) {
        // Only-Token recommendation: subscription cost + API adjustment for the gap/excess
        // at the combo's token-weighted API price (total API value / total tokens).
        var tTokens = 0, tApi = 0, tApiKnown = true;
        for (var ti = 0; ti < chosen.length; ti++) {
          tTokens += chosen[ti].monthly_tokens || 0;
          if (chosen[ti].monthly_api_usd == null) tApiKnown = false;
          else tApi += chosen[ti].monthly_api_usd;
        }
        if (!tApiKnown || tTokens <= 0 || !(tApi > 0)) return;
        var tPrice = tApi / tTokens;
        var gapTokens = Math.max(0, tokenRequired * 1e8 - tTokens);
        var gapCost = gapTokens * tPrice;
        if (!isFinite(gapCost)) return;
        if (useApi) {
          if (apiBudgetAll) {
            // The checkbox allows API to use all remaining budget. The plan must still
            // be able to fund the required token gap within that budget.
            if (gapCost > budget - cost + EPS) return;
            effCost = budget;
          } else {
            // API only buys the shortfall to the Token requirement; never spend the
            // whole budget just to fill tokens, and never count excess tokens as credit.
            effCost = cost + gapCost;
            if (effCost > budget + EPS) return;
          }
        } else {
          effCost = cost + gapCost;
        }
      }
      feasibleSeen++;
      // Most feasible combinations cannot enter any of the top-10 lists.
      // Cheap pre-check avoids building full result objects for tens of thousands of combos.
      var rankedCost = (apiTopup && effCost != null) ? effCost : cost;
      var cheapOK = cheapest.length < limit || rankedCost <= rankCost(cheapest[cheapest.length - 1]) + 1e-5;
      var bigOK = biggest.length < limit || rankQuota >= biggest[biggest.length - 1].quota - 1e-5;
      var strongOK = strongest.length < limit || rankScore >= strongest[strongest.length - 1].ranking_score - 1e-5;
      // Efficiency ranking = quota/cost (API or Token; CNY conversion cancels in ordering)
      // and score/cost. Pre-check without allocating a full result when not competitive.
      var invCost = cost > 0 ? 1 / cost : Infinity;
      var qeffOK = quotaEff.length < limit || rankQuota * invCost >= (quotaEff[quotaEff.length - 1].quota / quotaEff[quotaEff.length - 1].total_cost) - 1e-12;
      var seffOK = scoreEff.length < limit || rankScore * invCost >= (scoreEff[scoreEff.length - 1].ranking_score / scoreEff[scoreEff.length - 1].total_cost) - 1e-12;
      var tokenOK = !tokenOnly || !useApi || tokenCost.length < limit || effCost <= tokenCost[tokenCost.length - 1].effective_cost + 1e-5;
      if (!cheapOK && !bigOK && !strongOK && !qeffOK && !seffOK && !tokenOK) return;
      var res = buildResult(chosen, {
        minScore: minScore, currency: displayCurrency, fxRate: fxRate, quotaMetric: metric,
        durationMonths: durationMonths, tokenOnly: tokenOnly, tokenRequired: tokenRequired, useApi: useApi, apiTopup: apiTopup,
        apiBudgetAll: apiBudgetAll, budget: budget, smartEqual: smartEqual, quotaEquivalent: quotaEquivalent,
      });
      // The buildResult recomputes totals; guard floating-point boundaries.
      if (res.total_cost > budget + 1e-5) return;
      if (!tokenOnly && res.quota < quotaRequired - 1e-5) return;
      if (tokenOnly && useApi && (res.effective_cost == null || res.effective_cost > budget + 1e-5)) return;
      if (!resultMap.has(res.signature)) {
        resultMap.set(res.signature, res);
        insertTop(cheapest, res, cmpCost, limit);
        insertTop(biggest, res, cmpQuota, limit);
        insertTop(strongest, res, cmpScore, limit);
        insertTop(quotaEff, res, cmpQuotaEff, limit);
        insertTop(scoreEff, res, cmpScoreEff, limit);
        if (apiTopup || (tokenOnly && useApi)) insertTop(tokenCost, res, cmpTokenCost, limit);
      }
    }

    var quotaPrune = !tokenOnly && quotaRequired > 0 && !quotaEquivalent;
    var maxRatio = 0;
    if (front.length) {
      for (var r = 0; r < front.length; r++) {
        var ratio = front[r].price_usd > 0 ? front[r].quota / front[r].price_usd : Infinity;
        if (ratio > maxRatio) maxRatio = ratio;
      }
    }

    var maxNodes = 4000000;
    var prunedOut = false;
    if (mode === 'single') {
      for (var i = 0; i < front.length; i++) {
        var l = front[i];
        consider([l], l.price_usd, l.quota, l.score, l.score >= minScore - EPS ? l.quota : 0, 1, { [l.plan_key]: true });
      }
    } else if (mode === 'repeat') {
      var groups = {};
      front.forEach(function (l) { (groups[l.plan_key] = groups[l.plan_key] || []).push(l); });
      Object.keys(groups).forEach(function (pk) {
        var gl = groups[pk]; // already price-sorted from front
        var chosen = [];
        function dfsGroup(start, cost, quota, maxScore, qualifiedQuota) {
          if (chosen.length >= 1) consider(chosen, cost, quota, maxScore, qualifiedQuota, chosen.length, { [pk]: true });
          if (chosen.length >= maxAccounts) return;
          for (var i = start; i < gl.length; i++) {
            var l = gl[i];
            if (cost + l.price_usd > budget + EPS) break;
            chosen.push(l);
            dfsGroup(i, cost + l.price_usd, quota + l.quota, Math.max(maxScore, l.score), qualifiedQuota + (l.score >= minScore - EPS ? l.quota : 0));
            chosen.pop();
          }
        }
        dfsGroup(0, 0, 0, -Infinity, 0);
      });
    } else if (mode === 'platform') {
      // Single platform, multiple accounts: only combine plans sharing provider_code
      // (the platform). Different tiers and repeated copies of the same plan are both
      // allowed; cross-platform combinations are never generated.
      var platformGroups = {};
      front.forEach(function (l) {
        var pk = l.provider_code || l.group_name || l.plan_key;
        (platformGroups[pk] = platformGroups[pk] || []).push(l);
      });
      Object.keys(platformGroups).forEach(function (pk) {
        var gl = platformGroups[pk]; // already price-sorted from front
        var pn = gl.length;
        var pSuffix = new Array(pn + 1).fill(-Infinity);
        for (var ps = pn - 1; ps >= 0; ps--) pSuffix[ps] = Math.max(pSuffix[ps + 1], gl[ps].score);
        var pMaxRatio = 0;
        gl.forEach(function (l) { var r = l.price_usd > 0 ? l.quota / l.price_usd : Infinity; if (r > pMaxRatio) pMaxRatio = r; });
        var chosenP = [];
        function dfsPlatform(start, cost, quota, maxScore, qualifiedQuota, accounts) {
          if (nodes > maxNodes) { prunedOut = true; return; }
          if (accounts >= 1) consider(chosenP, cost, quota, maxScore, qualifiedQuota, accounts, null);
          if (accounts >= maxAccounts) return;
          if (start >= pn) return;
          if (maxScore < minScore - EPS && pSuffix[start] < minScore - EPS) return;
          if (quotaPrune && isFinite(pMaxRatio) && quota + (budget - cost) * pMaxRatio < quotaRequired - 1e-4) return;
          for (var pi = start; pi < pn; pi++) {
            var pl = gl[pi];
            if (cost + pl.price_usd > budget + EPS) break;
            chosenP.push(pl);
            dfsPlatform(pi, cost + pl.price_usd, quota + pl.quota, Math.max(maxScore, pl.score), qualifiedQuota + (pl.score >= minScore - EPS ? pl.quota : 0), accounts + 1);
            chosenP.pop();
          }
        }
        dfsPlatform(0, 0, 0, -Infinity, 0, 0);
      });
    } else {
      var n = front.length;
      var suffixMaxScore = new Array(n + 1).fill(-Infinity);
      for (var s = n - 1; s >= 0; s--) suffixMaxScore[s] = Math.max(suffixMaxScore[s + 1], front[s].score);
      var chosenAny = [];
      function dfsAny(start, cost, quota, maxScore, qualifiedQuota, accounts) {
        if (nodes > maxNodes) { prunedOut = true; return; }
        if (accounts >= 1) consider(chosenAny, cost, quota, maxScore, qualifiedQuota, accounts, null);
        if (accounts >= maxAccounts) return;
        if (start >= n) return;
        // No extension can reach the score threshold.
        if (maxScore < minScore - EPS && suffixMaxScore[start] < minScore - EPS) return;
        // Optimistic quota bound: fill all remaining budget at the best quota-per-dollar lane.
        if (quotaPrune && isFinite(maxRatio) && quota + (budget - cost) * maxRatio < quotaRequired - 1e-4) return;
        for (var i = start; i < n; i++) {
          var l = front[i];
          if (cost + l.price_usd > budget + EPS) break;
          chosenAny.push(l);
          dfsAny(i, cost + l.price_usd, quota + l.quota, Math.max(maxScore, l.score), qualifiedQuota + (l.score >= minScore - EPS ? l.quota : 0), accounts + 1);
          chosenAny.pop();
          if (prunedOut) return;
        }
      }
      dfsAny(0, 0, 0, -Infinity, 0, 0);
    }

    // Union list for the UI, sorted by cost then quota.
    var union = Array.from(resultMap.values()).sort(cmpCost);
    var relaxedCombo = null;
    if (relaxed.max_quota_combo && relaxed.max_quota_combo.length) {
      // Build a light result for the diagnostic hint (it may not satisfy thresholds).
      var rc = relaxed.max_quota_combo;
      var items = {}; var cost = 0, quota = 0;
      rc.forEach(function (l) { cost += l.price_usd; quota += l.quota; if (!items[l.lane_id]) items[l.lane_id] = { plan_name: l.plan_name, model_name: l.model_name, qty: 0 }; items[l.lane_id].qty++; });
      relaxedCombo = { total_cost: cost, quota: quota, items: Object.keys(items).map(function (k) { var it = items[k]; return it.plan_name + ' × ' + it.qty + '（' + it.model_name + '）'; }) };
    }

    var reason = null;
    if (!union.length) {
      if (!base.length) reason = modelFilter === 'any' ? '当前工作类型没有可用的套餐额度数据。' : '所选模型没有对应的套餐额度数据。';
      else if (maxScoreAvailable != null && maxScoreAvailable < minScore - EPS) reason = '在所选模型/工作类型下，没有套餐中的模型达到智能门槛（最高 ' + maxScoreAvailable.toFixed(1) + ' 分）。';
      else if (!affordable.length) reason = '预算低于所有候选套餐的月费，买不到任何一份。';
      else if (apiTopup) reason = '在“套餐组合 + API 补足 Token 额度”下，没有组合的订阅费与 API 调整后净成本都落在预算内。可提高预算、增加账号数或降低智能门槛。';
      else if (tokenOnly && useApi) reason = '在“只按 Token 计算 + 使用 API”下，没有组合的订阅费与 API 调整后净成本都落在预算内。可提高预算、增加账号数或降低智能门槛。';
      else if (tokenOnly) reason = '在“只按 Token 计算（未使用 API）”下，预算内没有可推荐的纯订阅组合。可提高预算、增加账号数或降低智能门槛。';
      else if (quotaPrune && isFinite(maxRatio) && budget * maxRatio < quotaRequired - 1e-4) reason = '以当前额度计量方式，预算内可购买的额度上限低于目标额度。';
      else if (strictQuota) reason = '在“仅达标模型额度”口径下，没有组合同时满足智能门槛、额度与预算。';
      else reason = '当前预算与账号数上限内没有组合同时满足智能门槛和额度要求。可提高预算、增加可用账号数，或降低额度/智能门槛。';
    }

    return {
      params: {
        workType: workType, workTypeName: workTypeDef ? workTypeDef.name_zh : workType,
        modelFilter: modelFilter, minScore: minScore, quotaRequired: quotaRequired, budget: budget,
        quotaMetric: metric, mode: mode, maxAccounts: maxAccounts, strictQuota: strictQuota,
        currency: displayCurrency, fxRate: fxRate, durationMonths: durationMonths,
        tokenOnly: tokenOnly, tokenRequired: tokenRequired, useApi: useApi, apiTopup: apiTopup, apiBudgetAll: apiBudgetAll,
        smartEqual: smartEqual, quotaEquivalent: quotaEquivalent,
      },
      quota_unit: metric === 'tokens' ? '亿 Token' : (displayCurrency + '（API 等值）'),
      currency_unit: displayCurrency,
      diagnostics: {
        candidate_lanes_before_pruning: base.length,
        pareto_lanes: front.length,
        nodes_explored: nodes,
        max_score_available: maxScoreAvailable,
        top_available_model: topAvailable ? { model_key: topAvailable.model_key, model_name: topAvailable.model_name, score: topAvailable.score } : null,
        affordable_lanes: affordable.length,
        relaxed_best_quota_under_budget: relaxed.max_quota_under_budget,
        relaxed_best_score_under_budget: relaxed.max_score_under_budget,
        relaxed_example_combo: relaxedCombo,
        reason: reason,
        truncated: prunedOut,
      },
      feasible_count: feasibleSeen,
      best_cost: cheapest,
      most_quota: biggest,
      strongest: strongest,
      best_quota_efficiency: quotaEff,
      best_score_efficiency: scoreEff,
      best_token_cost: tokenCost,
      results: union,
    };
  }

  function formatUsd(v) {
    if (v == null || !isFinite(v)) return '—';
    if (Math.abs(v) >= 1000) return '$' + Math.round(v).toLocaleString('en-US');
    if (Math.abs(v) >= 100) return '$' + v.toFixed(0);
    if (Math.abs(v - Math.round(v)) < 1e-9) return '$' + v.toFixed(0);
    return '$' + v.toFixed(2);
  }
  function formatNum(v, digits) {
    if (v == null || !isFinite(v)) return '—';
    if (digits == null) digits = Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2;
    return Number(v).toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  }

  /**
   * Own scoring standard (套餐级 S_i).
   * All inputs come from data.own_standard (reference, model_speeds, provider_metrics,
   * plan_overrides); this function only computes the formula, it does not invent metrics.
   */
  function ownStandards(data, params) {
    var p = params || {};
    var workType = p.workType || 'coding_overall';
    var own = data.own_standard || {};
    var ref = Object.assign({
      ds_model_key: 'deepseek-v4.1-flash-1214',
      ds_api_price_per_m: 0.01464,
      ds_baseline_tokens_yi: 50,
      v_ref: 50,
      concurrency_ref: 4,
      score_scale: 100,
    }, own.reference || {});
    var speeds = own.model_speeds || {};
    var providerMetrics = own.provider_metrics || {};
    var planOverrides = own.plan_overrides || {};
    var defaultMetrics = { throttle_freq: 0.15, throttle_sev: 0.25, degrade_freq: 0.10, degrade_sev: 0.20, ban_rate: 0.02, concurrency: 1, transparency: 0.85 };
    var allLanes = (data.lanes || []).filter(function (l) { return l.in_calculator && !l.retiring; });
    var dsLanes = allLanes.filter(function (l) { return l.model_key === ref.ds_model_key; });
    // Optional model filter: restrict the plans' main-model choice to the selected
    // models, but keep the DeepSeek reference computed from the full lane set.
    var lanes = Array.isArray(p.models)
      ? allLanes.filter(function (l) { return p.models.indexOf(l.model_key) >= 0; })
      : allLanes;
    var dsScore = 0;
    dsLanes.forEach(function (l) { var s = l.scores && l.scores[workType]; if (s != null && s > dsScore) dsScore = s; });
    var dsPrice = Number(ref.ds_api_price_per_m) || 0.01464;
    var dsRefLane = dsLanes.find(function (l) { return l.api_ref && l.api_ref.input != null && l.api_ref.output != null; });
    var dsRef = dsRefLane ? dsRefLane.api_ref : null;
    var dsCr = dsRef && dsRef.cache_read != null ? Number(dsRef.cache_read) : (dsRef ? Number(dsRef.input) : NaN);
    var dsBlend = (dsRef && isFinite(dsCr) && isFinite(Number(dsRef.input)) && isFinite(Number(dsRef.output)))
      ? (0.95 * dsCr + 0.042 * Number(dsRef.input) + 0.008 * Number(dsRef.output))
      : dsPrice;
    var baseline = (Number(ref.ds_baseline_tokens_yi) || 50) * 1e8;
    var vRef = Number(ref.v_ref) || 50;
    var cRef = Number(ref.concurrency_ref) || 4;
    var scale = Number(ref.score_scale) || 100;
    function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
    function scoreOf(l) {
      var s = (l.scores || {})[workType];
      if (s == null) s = (l.scores || {}).coding_overall;
      return s == null ? 0 : Number(s);
    }
    var byPlan = new Map();
    lanes.forEach(function (l) {
      var s = scoreOf(l);
      var cur = byPlan.get(l.plan_key);
      if (!cur || s > cur._score || (s === cur._score && (l.monthly_tokens || 0) > (cur._lane.monthly_tokens || 0))) {
        byPlan.set(l.plan_key, { _score: s, _lane: l });
      }
    });
    var planByKey = new Map((data.plans || []).map(function (x) { return [x.plan_key, x]; }));
    var rows = [];
    byPlan.forEach(function (entry) {
      var plan = planByKey.get(entry._lane.plan_key) || entry._lane;
      var lane = entry._lane;
      var metrics = Object.assign({}, defaultMetrics, providerMetrics[plan.provider_code] || {}, planOverrides[plan.plan_key] || {});
      var price = Number(plan.monthly_subscription_usd);
      if (!(price > 0)) price = Number(lane.price_usd) || 0;
      var mainScore = Math.max(0, scoreOf(lane));
      var effectiveTokens = Number(lane.monthly_tokens) || 0;
      if (lane.weekly_tokens > 0) effectiveTokens = Math.min(effectiveTokens, lane.weekly_tokens * (52 / 12));
      if (lane.five_hour_tokens > 0) effectiveTokens = Math.min(effectiveTokens, lane.five_hour_tokens * 144);
      var apiPricePerM = (lane.monthly_api_usd != null && lane.monthly_tokens > 0) ? (lane.monthly_api_usd / lane.monthly_tokens * 1e6) : null;
      // Own-standard cache mix (specified by the user): 87.1% cached input, 12.1% uncached input,
      // 0.8% output for each plan model; DS is equivalent at 95% cache hit (4.2% input + 0.8% output).
      var apiRef = lane.api_ref || {};
      var inP = Number(apiRef.input), outP = Number(apiRef.output);
      var crP = apiRef.cache_read != null ? Number(apiRef.cache_read) : inP;
      var modelBlend = (isFinite(inP) && inP > 0 && isFinite(outP) && outP >= 0 && isFinite(crP))
        ? (0.871 * crP + 0.121 * inP + 0.008 * outP)
        : apiPricePerM;
      var eCost = (modelBlend != null && modelBlend > 0 && dsBlend > 0) ? (dsBlend / modelBlend) : 1;
      var speed = Number(speeds[lane.model_key] != null ? speeds[lane.model_key] : vRef);
      var eSpeed = clamp(speed / vRef, 0.70, 1.30);
      var e = Math.pow(Math.max(0, eCost), 0.65) * Math.pow(Math.max(0, eSpeed), 0.35);
      var E = (effectiveTokens / baseline) * e;
      var I = dsScore > 0 ? Math.min(1.08, mainScore / dsScore) : 1;
      var throttleProduct = (Number(metrics.throttle_freq) || 0) * (Number(metrics.throttle_sev) || 0);
      var degradeProduct = (Number(metrics.degrade_freq) || 0) * (Number(metrics.degrade_sev) || 0);
      var banRate = Number(metrics.ban_rate) || 0;
      var A = clamp(1 - throttleProduct, 0, 1);
      var R = Math.max(degradeProduct, banRate);
      var P = clamp(price > 0 ? 10 / price : 2, 0.25, 2);
      var C = clamp((Number(metrics.concurrency) || 1) / cRef, 0.5, 3);
      var T = Number(metrics.transparency);
      if (!isFinite(T)) T = 0.85;
      var hard = 1;
      var flags = [];
      if (banRate > 0.10) { hard = 0; flags.push('封号率 > 10% → S=0'); }
      if (degradeProduct > 0.20) { hard *= 0.5; flags.push('降智频率×严重度 > 0.20 → ×0.5'); }
      if (throttleProduct > 0.35) { hard *= 0.5; flags.push('限速频率×严重度 > 0.35 → ×0.5'); }
      if (dsScore > 0 && mainScore < 0.85 * dsScore) { hard *= 0.3; flags.push('智能分 < 0.85×DS → ×0.3'); }
      var S = 0;
      if (hard > 0 && E > 0 && I > 0 && A > 0 && P > 0 && C > 0 && T > 0 && R < 1) {
        S = scale * Math.pow(E, 0.44) * Math.pow(I, 0.14) * Math.pow(A, 0.22) * Math.pow(P, 0.15) * Math.pow(C, 0.05) * (1 - R) * T * hard;
      }
      rows.push({
        plan_key: plan.plan_key, group_name: plan.group_name, provider_code: plan.provider_code,
        plan_name: plan.plan_name, tier: plan.tier, app_only: plan.app_only ? 1 : 0,
        legacy: plan.legacy ? 1 : 0,
        quota_estimate: plan.quota_estimate ? 1 : 0, price_usd: price,
        native_price: plan.monthly_price != null ? plan.monthly_price : null,
        native_currency: plan.currency || null,
        main_lane_id: lane.lane_id, main_model_key: lane.model_key, main_model_name: lane.model_name,
        main_score: mainScore, ds_score: dsScore, effective_tokens: effectiveTokens,
        monthly_tokens: lane.monthly_tokens, monthly_api_usd: lane.monthly_api_usd,
        weekly_tokens: lane.weekly_tokens, five_hour_tokens: lane.five_hour_tokens,
        api_price_per_m: modelBlend, monthly_api_price_per_m: apiPricePerM, ds_price_per_m: dsBlend,
        ds_ref_price_per_m: dsPrice, cache_mix: { plan: [0.871, 0.121, 0.008], ds: [0.95, 0.042, 0.008] },
        e_cost: eCost, e_speed: eSpeed, speed_tps: speed, v_ref: vRef,
        e: e, E: E, I: I, A: A, R: R, P: P, C: C, T: T, S: S,
        throttle_freq: metrics.throttle_freq, throttle_sev: metrics.throttle_sev,
        throttle_product: throttleProduct, degrade_freq: metrics.degrade_freq, degrade_sev: metrics.degrade_sev,
        degrade_product: degradeProduct, ban_rate: banRate, concurrency: metrics.concurrency,
        concurrency_ref: cRef, hard_multiplier: hard, risk_flags: flags,
        transparency: T, baseline_tokens_yi: Number(ref.ds_baseline_tokens_yi) || 50,
      });
    });
    rows.sort(function (a, b) { return (b.S - a.S) || (b.E - a.E) || (b.I - a.I) || a.plan_key.localeCompare(b.plan_key); });
    return { reference: ref, ds_score: dsScore, plans: rows, notes: own.notes || [], sources: own.sources || [] };
  }

  /* ------------------------------------------------------------------ */
  /* Chat-oriented API-only cards and free-channel cards.
     These are additive: CALC.search and plan combinations remain untouched.
     Prices are native to the selected currency mode; no FX is applied to API prices. */
  var API_CACHE_MIX = { cached: 0.871, input: 0.121, output: 0.008 };
  function apiIsNum(v) { return v != null && isFinite(Number(v)); }
  function apiBlendPrice(input, output, cacheRead) {
    var inP = apiIsNum(input) ? Number(input) : null;
    var outP = apiIsNum(output) ? Number(output) : null;
    if (inP == null || outP == null || inP < 0 || outP < 0) return null;
    var cr = apiIsNum(cacheRead) ? Number(cacheRead) : inP;
    if (cr < 0) return null;
    return API_CACHE_MIX.cached * cr + API_CACHE_MIX.input * inP + API_CACHE_MIX.output * outP;
  }
  function apiCards(data, params) {
    var calc = (data && data.calculator) || data || {};
    var p = params || {};
    var offers = (data && data.api_offers) || [];
    var providers = (data && data.providers) || [];
    var own = calc.own_standard || {};
    var ref = own.reference || {};
    var baseline = Number(ref.ds_baseline_tokens_yi) * 1e8 || 5e9;
    var vRef = Number(ref.v_ref) || 50;
    var cRef = Number(ref.concurrency_ref) || 4;
    var workType = p.workType || 'coding_overall';
    var currency = p.currency === 'CNY' ? 'CNY' : 'USD';
    var budget = Math.max(0, Number(p.budget) || 0);
    var months = Math.max(1, Math.round(Number(p.durationMonths) || 1));
    var fx = Number(p.fxRate) > 0 ? Number(p.fxRate) : 7.10;
    var quotaMetric = p.quotaMetric === 'tokens' ? 'tokens' : 'api_usd';
    var selected = Array.isArray(p.selectedModels) ? p.selectedModels : null;
    var models = calc.benchmark_models || [];
    var modelByKey = new Map(models.map(function (m) { return [m.model_key, m]; }));
    var canonicalToModel = new Map();
    models.forEach(function (m) { if (m.models_dev_canonical_id) canonicalToModel.set(m.models_dev_canonical_id, m); });
    var dsModel = modelByKey.get(ref.ds_model_key || 'deepseek-v4.1-flash-1214') || modelByKey.get('deepseek-v4.1-flash-1214');
    var dsScore = dsModel && dsModel.best_scores && dsModel.best_scores[workType] != null ? Number(dsModel.best_scores[workType]) : null;
    var speeds = own.model_speeds || {};
    var providerMetrics = own.provider_metrics || {};
    var channelMeta = data && data.api_channel_metrics || {};
    var channelAliases = channelMeta.aliases || {};
    var channelMetrics = channelMeta.channels || {};
    function isAllowed(key) { return !selected || selected.indexOf(key) >= 0; }
    function modelName(m) { return m ? (m.display_name || m.model_key) : '—'; }
    function modelScoreOf(m) { return m && m.best_scores && m.best_scores[workType] != null ? Number(m.best_scores[workType]) : null; }
    function speedOf(key) { return Number(speeds[key] != null ? speeds[key] : vRef) || vRef; }
    function eSpeedOf(key) { return clamp(speedOf(key) / vRef, 0.70, 1.30); }
    function channelName(providerId, fallback) { return channelAliases[providerId] || fallback || providerId; }
    var providerAliasToOwn = { zhipuai: 'zhipu', alibaba: 'aliyun', 'alibaba-cn': 'aliyun', alibaba_cn: 'aliyun', moonshotai: 'moonshot', 'moonshotai-cn': 'moonshot', 'minimax-cn': 'minimax' };
    function metricsFor(providerId, custom) {
      var m = custom || (channelMetrics && channelMetrics[providerId]) || providerMetrics[providerId] || providerMetrics[providerAliasToOwn[providerId]] || {};
      return {
        throttle_freq: apiIsNum(m.throttle_freq) ? Number(m.throttle_freq) : 0.15,
        throttle_sev: apiIsNum(m.throttle_sev) ? Number(m.throttle_sev) : 0.25,
        degrade_freq: apiIsNum(m.degrade_freq) ? Number(m.degrade_freq) : 0.10,
        degrade_sev: apiIsNum(m.degrade_sev) ? Number(m.degrade_sev) : 0.20,
        availability_risk: apiIsNum(m.availability_risk) ? Number(m.availability_risk) : (apiIsNum(m.ban_rate) ? Number(m.ban_rate) : 0.02),
        concurrency: apiIsNum(m.concurrency) ? Number(m.concurrency) : 1,
        transparency: apiIsNum(m.transparency) ? Number(m.transparency) : 0.60,
        source: m.source || '',
        confidence: m.confidence || 'estimate'
      };
    }
    var regionalEntries = (data && data.api_regional_prices && data.api_regional_prices.entries) || [];
    var regionalMap = {};
    regionalEntries.forEach(function (e) { regionalMap[e.provider_id + '|' + e.canonical_model_id + '|' + (e.currency || 'CNY')] = e; });
    function regionalEntry(providerId, canonical) { return regionalMap[providerId + '|' + canonical + '|' + currency] || null; }
    var dsMixUsd = Number(ref.ds_api_price_per_m) || null;
    var dsMixCny = null;
    var dsCny = regionalEntry('deepseek', 'deepseek/deepseek-v4.1-flash-1214');
    if (dsCny) dsMixCny = apiBlendPrice(dsCny.cost_input, dsCny.cost_output, dsCny.cost_cache_read);
    var dsMixMode = currency === 'CNY' ? dsMixCny : dsMixUsd;
    function scoreCommon(opts) {
      var m = metricsFor(opts.providerId, opts.metrics);
      var throttleProduct = m.throttle_freq * m.throttle_sev;
      var degradeProduct = m.degrade_freq * m.degrade_sev;
      var A = clamp(1 - throttleProduct, 0, 1);
      var R = Math.max(degradeProduct, m.availability_risk);
      var C = clamp(m.concurrency / cRef, 0.5, 3);
      var T = m.transparency;
      var hard = 1;
      var flags = [];
      if (m.availability_risk > 0.10) { hard = 0; flags.push('可用性/封禁风险 > 10% → S=0'); }
      if (degradeProduct > 0.20) { hard *= 0.5; flags.push('降智频率×严重度 > 0.20 → ×0.5'); }
      if (throttleProduct > 0.35) { hard *= 0.5; flags.push('限速频率×严重度 > 0.35 → ×0.5'); }
      if (dsScore > 0 && opts.score != null && opts.score < 0.85 * dsScore) { hard *= 0.3; flags.push('智能分 < 0.85×DS → ×0.3'); }
      return { m: m, throttleProduct: throttleProduct, degradeProduct: degradeProduct, A: A, R: R, C: C, T: T, hard: hard, flags: flags };
    }
    function apiS(opts) {
      var x = scoreCommon(opts);
      var eCost = (opts.pMix > 0 && dsMixMode > 0) ? dsMixMode / opts.pMix : 1;
      var E = opts.tokens > 0 ? (opts.tokens / baseline) * Math.pow(Math.max(0, eCost), 0.65) * Math.pow(opts.eSpeed, 0.35) : 0;
      var I = (opts.score != null && dsScore > 0) ? Math.min(1.08, opts.score / dsScore) : 1;
      var S = 0;
      if (x.hard > 0 && E > 0 && I > 0 && x.A > 0 && x.C > 0 && x.T > 0 && x.R < 1) {
        S = 100 * Math.pow(E, 0.44) * Math.pow(I, 0.14) * Math.pow(x.A, 0.22) * Math.pow(1, 0.15) * Math.pow(x.C, 0.05) * (1 - x.R) * x.T * x.hard;
      }
      return { E: E, I: I, A: x.A, P: 1, C: x.C, R: x.R, T: x.T, S: S, eCost: eCost, eSpeed: opts.eSpeed, hard: x.hard, flags: x.flags, m: x.m, throttleProduct: x.throttleProduct, degradeProduct: x.degradeProduct, dsMix: dsMixMode };
    }
    function freeS(opts) {
      var x = scoreCommon(opts);
      var E = (opts.qTokens != null && opts.qTokens > 0) ? (opts.qTokens / baseline) * Math.pow(opts.eSpeed, 0.35) : null;
      var I = (opts.score != null && dsScore > 0) ? Math.min(1.08, opts.score / dsScore) : null;
      var S = null;
      if (E != null && I != null && x.hard > 0 && I > 0 && x.A > 0 && x.C > 0 && x.T > 0 && x.R < 1) {
        S = 100 * Math.pow(E, 0.44) * Math.pow(I, 0.14) * Math.pow(x.A, 0.22) * Math.pow(1, 0.15) * Math.pow(x.C, 0.05) * (1 - x.R) * x.T * x.hard;
      }
      return { E: E, I: I, A: x.A, P: 1, C: x.C, R: x.R, T: x.T, S: S, eSpeed: opts.eSpeed, hard: x.hard, flags: x.flags, m: x.m, throttleProduct: x.throttleProduct, degradeProduct: x.degradeProduct };
    }

    // ----- Paid API-only cards: exactly one channel x one model per card. -----
    var paidByKey = {};
    offers.forEach(function (row) {
      if (!Array.isArray(row)) return;
      var providerId = (providers[row[0]] || [null, null])[0];
      var providerName = (providers[row[0]] || [null, null])[1];
      if (!providerId) return;
      var canonical = row[3];
      var m = canonicalToModel.get(canonical);
      if (!m || !isAllowed(m.model_key)) return;
      var inP = row[4], outP = row[5], cacheRead = row[6];
      var market = 'global';
      var priceNote = '';
      var sourceUrl = '';
      var tier = '';
      if (currency === 'CNY') {
        var re = regionalEntry(providerId, canonical);
        if (!re) return;
        inP = re.cost_input; outP = re.cost_output; cacheRead = re.cost_cache_read;
        market = re.market || 'cn';
        priceNote = re.source_note || '';
        sourceUrl = re.source_url || '';
        tier = re.tier || '';
      }
      var pMix = apiBlendPrice(inP, outP, cacheRead);
      if (!(pMix > 0)) return;
      var key = providerId + '::' + m.model_key;
      var score = modelScoreOf(m);
      var eSpeed = eSpeedOf(m.model_key);
      var speedCommon = scoreCommon({ providerId: providerId, score: score, metrics: channelMetrics[providerId] });
      var card = paidByKey[key];
      var tokens = budget > 0 ? budget * 1e6 / pMix : 0;
      var budgetTotal = budget * months;
      var budgetCny = currency === 'CNY' ? budget : budget * fx;
      var budgetCnyTotal = budgetCny * months;
      var quota = quotaMetric === 'tokens' ? tokens * months / 1e8 : budgetTotal;
      var quotaPerCny = quotaMetric === 'tokens' ? (budget > 0 ? (tokens * months / 1e8) / budgetCnyTotal : null) : (budget > 0 ? 1 : null);
      var scorePerCny = (score != null && budgetCnyTotal > 0) ? score / budgetCnyTotal : null;
      var s = apiS({ providerId: providerId, metrics: channelMetrics[providerId], pMix: pMix, tokens: tokens, eSpeed: eSpeed, score: score });
      var better = !card;
      if (card) {
        if (pMix < card.p_mix - 1e-12) better = true;
        else if (Math.abs(pMix - card.p_mix) <= 1e-12) {
          var newCtx = Number(row[8]) || 0;
          var oldCtx = Number(card.context_limit) || 0;
          var newDeprecated = row[10] === 'deprecated';
          var oldDeprecated = card.status === 'deprecated';
          if (newCtx > oldCtx) better = true;
          else if (newCtx === oldCtx) {
            if (oldDeprecated && !newDeprecated) better = true;
            else if (oldDeprecated === newDeprecated && String(row[2] || '').length < String(card.model_id || '').length) better = true;
          }
        }
      }
      if (!better) {
        if (card) card.offer_count++;
        return;
      }
      var prevCount = card ? card.offer_count : 0;
      paidByKey[key] = {
        kind: 'api', card_key: 'api::' + key, channel_id: providerId,
        channel_name: channelName(providerId, providerName), channel_provider_name: providerName,
        model_key: m.model_key, model_name: modelName(m), canonical_model_id: canonical,
        model_id: row[2] || '', offer_count: prevCount + 1, context_limit: row[8] || null, output_limit: row[9] || null,
        status: row[10] || null, currency: currency, market: market, price_tier: tier,
        p_mix: pMix, prices: { input: Number(inP), output: Number(outP), cache_read: apiIsNum(cacheRead) ? Number(cacheRead) : Number(inP), cache_write: row[7] != null ? Number(row[7]) : null },
        price_note: priceNote, price_source_url: sourceUrl || 'https://models.dev/api.json',
        budget: budget, budget_total: budgetTotal, budget_cny: budgetCny, budget_cny_total: budgetCnyTotal, budget_tokens: tokens, budget_tokens_yi: tokens / 1e8,
        budget_tokens_period: tokens * months, budget_tokens_period_yi: tokens * months / 1e8,
        model_score: score, ds_score: dsScore, S: s.S, E: s.E, I: s.I, A: s.A, P: s.P, C: s.C, R: s.R, T: s.T, e_cost: s.eCost, e_speed: s.eSpeed,
        hard_multiplier: s.hard, risk_flags: s.flags, throttle_product: s.throttleProduct, degrade_product: s.degradeProduct,
        throttle_freq: s.m.throttle_freq, throttle_sev: s.m.throttle_sev, degrade_freq: s.m.degrade_freq, degrade_sev: s.m.degrade_sev,
        availability_risk: s.m.availability_risk, concurrency: s.m.concurrency, transparency: s.T,
        channel_source: s.m.source, channel_confidence: s.m.confidence, formula: 'S_i_api', cache_mix: API_CACHE_MIX,
        total_cost: budgetTotal, effective_cost: budgetTotal, quota: quota, quota_per_cny: quotaPerCny, score_per_cny: scorePerCny,
        max_score: score, ranking_score: score, top_model: modelName(m), accounts: 1, plan_types: 1,
        own_score: s.S, signature: 'api::' + key, quota_metric: quotaMetric
      };
      if (card) paidByKey[key].offer_count = prevCount + 1;
    });
    var paid = Object.keys(paidByKey).map(function (k) { return paidByKey[k]; });
    paid.sort(function (a, b) { return (b.budget_tokens - a.budget_tokens) || (a.p_mix - b.p_mix) || a.channel_name.localeCompare(b.channel_name) || a.model_name.localeCompare(b.model_name); });

    // ----- Free channels: separate from paid offers/plans and only for the free tab. -----
    var freeEntries = (data && data.free_channels && data.free_channels.entries) || [];
    var freeCards = [];
    freeEntries.forEach(function (entry) {
      var m = entry.model_key ? modelByKey.get(entry.model_key) : null;
      if (entry.model_key && !isAllowed(entry.model_key)) return;
      if (!entry.model_key && selected) return;
      var score = modelScoreOf(m);
      var eSpeed = eSpeedOf(entry.model_key || (m && m.model_key) || '');
      var qYi = apiIsNum(entry.q_free_yi) && Number(entry.q_free_yi) > 0 ? Number(entry.q_free_yi) : null;
      var s = freeS({ providerId: entry.channel_id || entry.channel_name, metrics: entry.metrics, qTokens: qYi != null ? qYi * 1e8 : null, eSpeed: eSpeed, score: score });
      var modelLabel = entry.model_label || (m ? modelName(m) : entry.model_key || '—');
      freeCards.push({
        kind: 'free', card_key: 'free::' + entry.free_id, free_id: entry.free_id,
        source_name: entry.source_name || entry.channel_name || '免费渠道',
        channel_id: entry.channel_id || entry.channel_name || entry.free_id, channel_name: entry.channel_name || entry.source_name || '免费渠道',
        model_key: entry.model_key || null, model_name: modelLabel, model_label: modelLabel,
        free_type: entry.free_type || 'free', app_only: !!entry.app_only,
        q_free_yi: qYi, q_tokens: qYi != null ? qYi * 1e8 : null,
        limits: entry.limits || {}, evidence: entry.evidence || 'estimate',
        source_url: entry.source_url || '', source_note: entry.source_note || '',
        metrics: s.m, S: s.S, E: s.E, I: s.I, A: s.A, P: 1, C: s.C, R: s.R, T: s.T, hard_multiplier: s.hard,
        risk_flags: s.flags, e_speed: s.eSpeed, formula: 'S_i_free', cache_mix: API_CACHE_MIX,
        model_score: score, ds_score: dsScore, unrankable: s.S == null,
        total_cost: 0, effective_cost: 0, quota: qYi, quota_per_cny: null, score_per_cny: null,
        max_score: score, ranking_score: score, top_model: modelLabel, accounts: 1, plan_types: 1,
        own_score: s.S, signature: 'free::' + entry.free_id, quota_metric: quotaMetric
      });
    });
    freeCards.sort(function (a, b) {
      var aq = a.q_free_yi != null ? a.q_free_yi : -1, bq = b.q_free_yi != null ? b.q_free_yi : -1;
      return (bq - aq) || ((b.S != null ? b.S : -1) - (a.S != null ? a.S : -1)) || a.channel_name.localeCompare(b.channel_name) || a.model_name.localeCompare(b.model_name);
    });
    // Level 1 model -> level 2 channel -> card. Channel groups default collapsed in the UI.
    var groupMap = new Map();
    freeCards.forEach(function (card) {
      var gkey = card.model_key || '__other__';
      if (!groupMap.has(gkey)) groupMap.set(gkey, { key: gkey, model_key: card.model_key, model_name: card.model_key ? card.model_name : '未映射模型', channels: [] });
      var group = groupMap.get(gkey);
      var ch = group.channels.find(function (x) { return x.channel_name === card.channel_name; });
      if (!ch) { ch = { channel_name: card.channel_name, cards: [] }; group.channels.push(ch); }
      ch.cards.push(card);
    });
    var freeGroups = Array.from(groupMap.values());
    freeGroups.forEach(function (g) {
      g.channels.sort(function (a, b) {
        var aq = a.cards[0].q_free_yi != null ? a.cards[0].q_free_yi : -1;
        var bq = b.cards[0].q_free_yi != null ? b.cards[0].q_free_yi : -1;
        return (bq - aq) || a.channel_name.localeCompare(b.channel_name);
      });
      g.best_q = g.channels.reduce(function (mx, ch) { return Math.max(mx, ch.cards[0].q_free_yi != null ? ch.cards[0].q_free_yi : -1); }, -1);
      g.best_s = g.channels.reduce(function (mx, ch) { return Math.max(mx, ch.cards[0].S != null ? ch.cards[0].S : -1); }, -1);
    });
    freeGroups.sort(function (a, b) { return (b.best_q - a.best_q) || (b.best_s - a.best_s) || a.model_name.localeCompare(b.model_name); });
    return { paid: paid, free: freeCards, freeGroups: freeGroups, cache_mix: API_CACHE_MIX, mode: currency, budget: budget, months: months };
  }

  var api = {
    search: search, paretoFilter: paretoFilter, quotaOf: quotaOf,
    planCostForMonths: planCostForMonths, preparePeriodData: preparePeriodData,
    buildMixLanes: buildMixLanes, ownStandards: ownStandards,
    apiCards: apiCards, apiBlendPrice: apiBlendPrice,
    formatUsd: formatUsd, formatNum: formatNum,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AIPlanCalc = api;
})(typeof window !== 'undefined' ? window : globalThis);
