/* ATLAS — AI subscription lab UI (vanilla JS, no dependencies). */
(function () {
  'use strict';

  var DATA = window.__ATLAS_DATA__;
  var CALC = window.AIPlanCalc;
  if (!DATA || !CALC) {
    document.body.innerHTML = '<pre style="padding:24px;font:14px monospace">数据加载失败：缺少内嵌数据或计算核心。</pre>';
    return;
  }

  var CAL = DATA.calculator;
  var workTypes = CAL.work_types;
  var plans = CAL.plans;
  var lanes = CAL.lanes;
  var models = CAL.benchmark_models;
  var planByKey = new Map(plans.map(function (p) { return [p.plan_key, p]; }));
  var modelByKey = new Map(models.map(function (m) { return [m.model_key, m]; }));
  var workById = new Map(workTypes.map(function (w) { return [w.id, w]; }));
  var lanesByPlan = new Map();
  lanes.forEach(function (l) { if (!lanesByPlan.has(l.plan_key)) lanesByPlan.set(l.plan_key, []); lanesByPlan.get(l.plan_key).push(l); });
  var lanesByModel = new Map();
  lanes.forEach(function (l) { if (!lanesByModel.has(l.model_key)) lanesByModel.set(l.model_key, []); lanesByModel.get(l.model_key).push(l); });

  var GROUP_LABEL = { GLOBAL: '全球', CN: '中国区', INTL: '国际区' };
  var PROVIDER_MARK = { openai: 'O', anthropic: 'A', google: 'G', xai: 'x', zhipu: 'Z', moonshot: 'K', xiaomi: 'M', stepfun: 'S', minimax: 'm', trae: 'T', qoder: 'Q', doubao: 'D', workbuddy: 'W', cursor: 'C', 'github': 'H', factory: 'F', devin: 'V', kiro: 'I', opencode: 'OC', commandcode: 'CC', cline: 'CL', opendesign: 'OD', ollama: 'OL' };
  var FX_DEFAULT = 7.10;

  var DEFAULTS = {
    workType: 'coding_overall', modelFilter: 'any', minScore: 65, quotaRequired: 1500,
    quotaMetric: 'api_usd', budget: 100, mode: 'any', maxAccounts: 4, strictQuota: false,
    includeLegacy: false, currency: 'USD', fxRate: FX_DEFAULT, durationMonths: 1, selectedPlans: null,
    selectedModels: null, modelWeights: {}, recMode: 'plan', useApi: false,
  };
  var state = {
    view: 'calc',
    params: Object.assign({}, DEFAULTS),
    quotaByMetric: { api_usd: 1500, tokens: 50 },
    sortTab: 'cost',
    calc: null,
    plans: { provider: 'all', region: 'all', q: '', promo: 'all' },
    api: { q: '', provider: '', sort: 'input-asc', freeOnly: false, page: 1, pageSize: 25 },
    benchWorkType: 'coding_overall',
    lastCalcMs: 0,
    picker: null,
    modelPicker: null,
  };
  var calcTimer = null;
  var apiTimer = null;
  var liveState = { busy: false, lastAt: null, sources: {}, error: null };
  // Optional live proxy base: ?liveBase=http://127.0.0.1:8793 (also window.__ATLAS_LIVE_ENDPOINTS__).
  // A local proxy is useful when a browser/network blocks direct CORS or TLS to the upstreams.
  var LIVE_ENDPOINTS = (function () {
    if (window.__ATLAS_LIVE_ENDPOINTS__) return window.__ATLAS_LIVE_ENDPOINTS__;
    var base = '';
    try { base = (new URLSearchParams(location.search).get('liveBase') || '').replace(/\/$/, ''); } catch (e) { /* ignore */ }
    if (!base) {
      return {
        modelsDev: 'https://models.dev/api.json',
        writing: 'https://reference.modeldial.com/writing-snapshots/current.json',
        anti: 'https://reference.modeldial.com/anti-hallucination-snapshots/current.json',
        auto: 'https://reference.modeldial.com/autonomous-execution-snapshots/current.json',
      };
    }
    return {
      modelsDev: base + '/models.dev/api.json',
      writing: base + '/reference.modeldial.com/writing-snapshots/current.json',
      anti: base + '/reference.modeldial.com/anti-hallucination-snapshots/current.json',
      auto: base + '/reference.modeldial.com/autonomous-execution-snapshots/current.json',
    };
  })();
  // Alias map for ModelDial reference feed model ids (mirrors build_dataset.mjs).
  var LIVE_MODEL_ALIAS = {
    'claude-fable-5-2': 'claude-fable-5.2', 'claude-fable-5-1': 'claude-fable-5.1',
    'claude-sonnet-5-5': 'claude-sonnet-5.5', 'claude-opus-5-5': 'claude-opus-5.5',
    'anthropic/claude-fable-5.2': 'claude-fable-5.2', 'anthropic/claude-fable-5.1': 'claude-fable-5.1',
    'anthropic/claude-sonnet-5.5': 'claude-sonnet-5.5', 'anthropic/claude-opus-5.5': 'claude-opus-5.5',
    'anthropic/claude-opus-5': 'claude-opus-5',
    'google/gemini-4-neon': 'gemini-4-neon', 'google/gemini-4-hydrogen': 'gemini-4-hydrogen',
    'google/gemini-4-carbon': 'gemini-4-carbon', 'google/gemini-4-argon': 'gemini-4-argon',
    'gemini-3-8-flash': 'gemini-3.8-flash', 'gemini-3.8-flash-high': 'gemini-3.8-flash',
    'mimo-v2-6-flash': 'mimo-v2.6-flash', 'mimo-v2.6-flash': 'mimo-v2.6-flash',
    'mimo-v2.6-pro': 'mimo-v2.6-pro', 'MiniMax-M78': 'minimax-m4',
    'MiniMax-M3.1-Flash': 'minimax-m3.1-flash', 'minimax-m4': 'minimax-m4',
    'minimax-m3.1-flash': 'minimax-m3.1-flash', 'k3.1-pro': 'k3.1-pro', 'k3': 'k3',
    'step-5': 'step-5', 'glm-5.4': 'glm-5.4', 'glm-5.3': 'glm-5.3',
    'glm-5.3-flash': 'glm-5.3-flash', 'grok-4.7': 'grok-4.7',
    'gpt-6.3-astra': 'gpt-6.3-astra', 'gpt-6.2-astra': 'gpt-6.2-astra',
    'gpt-6.2-sol': 'gpt-6.2-sol', 'gpt-6.1-sol': 'gpt-6.1-sol',
    'gpt-6.1-terra': 'gpt-6.1-terra', 'gpt-6-astra': 'gpt-6-astra',
    'gpt-6-sol': 'gpt-6-sol', 'gpt-5.6-sol': 'gpt-5.6-sol',
    'gpt-5.6-terra': 'gpt-5.6-terra', 'gpt-6.2-astra-healthcare': 'gpt-6.2-astra',
    'gpt-6.2-sol-healthcare': 'gpt-6.2-sol', 'gpt-6.1-sol-healthcare': 'gpt-6.1-sol',
    'gpt-6.1-terra-healthcare': 'gpt-6.1-terra', 'gpt-6-astra-healthcare': 'gpt-6-astra',
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cssNum(n, d) {
    if (n == null || !isFinite(n)) return '—';
    d = d == null ? 1 : d;
    return Number(n).toFixed(d).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
  }
  function round2(v) { return Math.round(Number(v) * 100) / 100; }
  function isCNY() { return state.params.currency === 'CNY'; }
  function moneyFormat(v) {
    if (v == null || !isFinite(v)) return '—';
    var neg = v < 0;
    var a = Math.abs(v);
    var sym = isCNY() ? '¥' : '$';
    var out;
    if (a >= 10000) out = sym + Math.round(a).toLocaleString('en-US');
    else if (Math.abs(a - Math.round(a)) < 1e-9) out = sym + Math.round(a).toLocaleString('en-US');
    else if (a >= 100) out = sym + a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    else out = sym + a.toFixed(2);
    return (neg ? '-' : '') + out;
  }
  // Amounts already expressed in the selected display currency.
  function fx(v) { return moneyFormat(v); }
  function usdMoney(v) {
    if (v == null || !isFinite(v)) return '—';
    return moneyFormat(isCNY() ? v * state.params.fxRate : v);
  }
  function fn(v, d) { return CALC.formatNum(v, d); }
  function fmtTokensYi(tokens) { return tokens == null ? '—' : (tokens / 1e8).toFixed(tokens >= 1e9 ? 0 : 1) + ' 亿'; }
  function compactNum(n) {
    if (n == null || !isFinite(n)) return '—';
    if (n >= 1e6) return (n / 1e6).toFixed(n % 1e6 === 0 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n % 1e3 === 0 ? 0 : 0) + 'K';
    return String(n);
  }
  function apiPrice(v) {
    if (v == null || !isFinite(v)) return '—';
    if (v === 0) return '0';
    if (v < 0.01) return v.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
    if (v < 1) return v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
    if (v < 10) return v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
    return v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  }
  // API prices are quoted in USD / 1M tokens; convert and format in the display currency.
  function apiMoney(v) {
    if (v == null || !isFinite(v)) return '—';
    var val = isCNY() ? v * state.params.fxRate : v;
    return apiPrice(val);
  }
  function apiPriceDisplay(v) {
    if (v == null || !isFinite(v)) return '—';
    return (isCNY() ? '¥' : '$') + apiMoney(v);
  }
  function mark(code) { return '<span class="mono-mark ' + esc(code || '') + '">' + esc(PROVIDER_MARK[code] || (code || '?').slice(0, 1).toUpperCase()) + '</span>'; }
  function quotaUnit(metric) { return metric === 'tokens' ? '亿 Token' : (isCNY() ? 'CNY' : 'USD'); }
  function fmtQuota(q, metric) {
    if (q == null || !isFinite(q)) return '—';
    return metric === 'tokens' ? fn(q, q >= 100 ? 0 : 1) + ' 亿' : moneyFormat(q);
  }
  function totalQuotaLabel(res) {
    if (state.params.quotaMetric === 'tokens') return fn(res.quota, 1) + ' 亿';
    return moneyFormat(res.quota);
  }
  function laneAllowedByPlan(l) {
    var sel = state.params.selectedPlans;
    if (sel && sel.indexOf(l.plan_key) < 0) return false;
    if (!state.params.includeLegacy) {
      if (l.retiring) return false;
      if (l.legacy && !(sel && sel.indexOf(l.plan_key) >= 0)) return false;
    }
    return true;
  }
  function modelWeight(key) {
    var w = state.params.modelWeights && state.params.modelWeights[key];
    w = Number(w);
    return (w > 0 && isFinite(w)) ? w : 1;
  }
  function modelDisplayName(key) {
    var m = modelByKey.get(key);
    return m ? m.display_name : key;
  }
  function selectedModelsLabel() {
    var sel = state.params.selectedModels;
    if (!sel) return '全部模型';
    if (!sel.length) return '未选择模型';
    var names = sel.slice(0, 5).map(modelDisplayName);
    return names.join('、') + (sel.length > 5 ? ' 等 ' + sel.length + ' 个' : '');
  }
  function modelSelectionText(b) {
    if (b && b.items && b.items.some(function (it) { return it.mix; })) {
      return ' <b>单套餐内多模型配比</b>';
    }
    var sel = state.params.selectedModels;
    if (!sel) return '';
    if (!sel.length) return ' <b>未选择模型</b>';
    return ' <b>仅限模型：' + esc(selectedModelsLabel()) + '</b>';
  }

  /**
   * Build synthetic lanes for "single plan, multiple models" mode.
   * Each synthetic lane = one plan account using all selected models (or all available models
   * when no selection) with normalized weights. Per-model usage = share × that model's
   * full-plan quota; plan quota = sum of per-model usage (shared pool is not double-counted).
   */
  function buildMixLanes(baseLanes) {
    return CALC.buildMixLanes(baseLanes, plans, { workType: state.params.workType, selectedModels: state.params.selectedModels, modelWeights: state.params.modelWeights });
  }

  function activeSearchLanes() {
    var sel = state.params.selectedPlans;
    var base = lanes.filter(function (l) {
      if (!l.in_calculator) return false;
      if (!laneAllowedByPlan(l)) return false;
      return true;
    });
    if (state.params.mode === 'mix') return buildMixLanes(base);
    var modelsSel = state.params.selectedModels;
    if (modelsSel) base = base.filter(function (l) { return modelsSel.indexOf(l.model_key) >= 0; });
    return base;
  }
  function currentMonths() { return Math.max(1, Math.round(Number(state.params.durationMonths) || 1)); }

  function totalQuotaSub(res) {
    var months = currentMonths();
    if (state.params.quotaMetric === 'tokens') {
      return res.api_value_known ? ('≈ ' + moneyFormat(res.total_api_usd) + ' API 等值 / 订阅期') : '含仅 Token 口径套餐，API 等值未计';
    }
    return '≈ ' + fmtTokensYi(res.total_tokens) + ' Token / ' + months + ' 个月';
  }
  function monthlyQuotaLabel(res) {
    var months = currentMonths();
    if (state.params.quotaMetric === 'tokens') return fn(res.quota / months, 1) + ' 亿/月';
    return moneyFormat(res.quota / months) + '/月';
  }
  function fmtQuotaEff(res) {
    if (res.quota_per_cny == null) return '—';
    if (state.params.quotaMetric === 'tokens') return fn(res.quota_per_cny, 3) + ' 亿 / ¥1';
    return '¥' + fn(res.quota_per_cny, 1) + ' 等值 / ¥1';
  }
  function fmtScoreEff(res) {
    return res.score_per_cny == null ? '—' : fn(res.score_per_cny, 3) + ' 分 / ¥1';
  }
  function planUrl(plan) {
    if (!plan) return null;
    var urls = plan.source_urls || [];
    return urls.length ? urls[0] : null;
  }
  function planMainPrice(plan) {
    if (plan == null) return '—';
    if (isCNY()) {
      var v = plan.currency === 'CNY'
        ? (plan.cny_monthly_price != null ? plan.cny_monthly_price : plan.monthly_price)
        : plan.monthly_subscription_usd * state.params.fxRate;
      return '¥' + fn(v, Math.abs(v - Math.round(v)) < 1e-9 ? 0 : 2);
    }
    return CALC.formatUsd(plan.monthly_subscription_usd);
  }
  function planPriceSub(plan) {
    if (plan == null) return '';
    if (isCNY()) {
      return plan.currency === 'CNY' ? '官方人民币月付' : 'USD ' + CALC.formatUsd(plan.monthly_subscription_usd) + ' · 按汇率折算';
    }
    if (plan.currency === 'CNY') return '¥' + fn(plan.monthly_price, plan.monthly_price % 1 ? 2 : 0) + ' 原生月付';
    if (plan.currency === 'USD') return 'USD 月付';
    return (plan.currency || '') + ' ' + plan.monthly_price;
  }
  function promoLabel(flag) {
    if (flag === 'has') return '有优惠';
    if (flag === 'none') return '未见新订阅优惠';
    return '优惠待核实';
  }
  function promoTag(plan) {
    if (!plan) return '';
    var flag = plan.promo_flag || 'unknown';
    var cls = flag === 'has' ? 'gold' : '';
    return '<span class="tag ' + cls + '" title="' + esc(plan.promo_note || '') + '">' + promoLabel(flag) + '</span>';
  }

  /* ============================================================
     VIEW ROUTING
     ============================================================ */
  function setView(view, opts) {
    if (['calc', 'plans', 'api', 'bench', 'data'].indexOf(view) < 0) view = 'calc';
    state.view = view;
    document.querySelectorAll('.view').forEach(function (el) { el.classList.toggle('active', el.id === 'view-' + view); });
    document.querySelectorAll('#mainTabs .tab').forEach(function (b) { b.classList.toggle('active', b.dataset.view === view); });
    try { history.replaceState(null, '', '#' + view); } catch (e) { /* ignore */ }
    if (view === 'calc') { if (!state.calc) computeNow(); }
    if (view === 'api') renderApi();
    if (!opts || !opts.keepScroll) window.scrollTo({ top: 0, behavior: 'auto' });
  }

  document.querySelectorAll('#mainTabs .tab').forEach(function (b) {
    b.addEventListener('click', function (e) { e.preventDefault(); setView(b.dataset.view); });
  });
  document.querySelectorAll('[data-view-link]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); setView(a.dataset.viewLink); });
  });

  /* ============================================================
     CALCULATOR CONTROLS
     ============================================================ */
  function initControls() {
    // Work types grouped
    var groups = [];
    workTypes.forEach(function (w) {
      var g = groups.find(function (x) { return x.name === w.group; });
      if (!g) { g = { name: w.group, items: [] }; groups.push(g); }
      g.items.push(w);
    });
    $('workType').innerHTML = groups.map(function (g) {
      return '<optgroup label="' + esc(g.name) + '">' + g.items.map(function (w) {
        return '<option value="' + esc(w.id) + '">' + esc(w.name_zh) + ' · ' + esc(w.name_en) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
    $('workType').value = state.params.workType;
    $('workType').addEventListener('change', function () {
      state.params.workType = $('workType').value;
      updateModelPickerSummary();
      updateControlHints();
      scheduleCompute();
    });

    updateModelPickerSummary();

    var minScoreRange = $('minScore'), minScoreNum = $('minScoreNum');
    function onMinScore(v, src) {
      v = Math.max(0, Math.min(100, Number(v) || 0));
      state.params.minScore = v;
      if (src !== 'range') minScoreRange.value = v;
      if (src !== 'num') minScoreNum.value = v;
      updateControlHints();
      scheduleCompute();
    }
    minScoreRange.addEventListener('input', function () { onMinScore(minScoreRange.value, 'range'); });
    minScoreNum.addEventListener('input', function () { onMinScore(minScoreNum.value, 'num'); });
    // Initialize state from defaults
    minScoreRange.value = state.params.minScore; minScoreNum.value = state.params.minScore;

    $('quotaMetricSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-metric]');
      if (!b) return;
      var metric = b.dataset.metric;
      if (state.params.recMode === 'token') return;
      if (metric === state.params.quotaMetric) return;
      state.params.quotaMetric = metric;
      state.params.quotaRequired = state.quotaByMetric[metric];
      $('quotaMetricSeg').querySelectorAll('button').forEach(function (x) { x.classList.toggle('active', x.dataset.metric === metric); });
      $('quotaRequired').value = state.params.quotaRequired;
      updateQuotaLabels();
      scheduleCompute();
    });
    $('recModeSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-rec]');
      if (!b) return;
      var rec = b.dataset.rec;
      if (rec === state.params.recMode) return;
      state.params.recMode = rec;
      if (rec === 'token') {
        state.params.quotaMetric = 'tokens';
        state.params.quotaRequired = state.quotaByMetric.tokens;
        state.params.useApi = false;
        state.sortTab = 'cost';
      } else {
        state.sortTab = 'cost';
      }
      syncControlsFromState();
      computeNow();
    });
    $('useApi').addEventListener('change', function () {
      state.params.useApi = $('useApi').checked;
      state.sortTab = state.params.useApi ? 'token' : 'cost';
      syncControlsFromState();
      computeNow();
    });
    $('quotaRequired').addEventListener('input', function () {
      var v = Math.max(0, Number($('quotaRequired').value) || 0);
      state.params.quotaRequired = v;
      state.quotaByMetric[state.params.quotaMetric] = v;
      scheduleCompute();
    });

    var budgetRange = $('budget'), budgetNum = $('budgetNum');
    function budgetRangeMax() { return isCNY() ? Math.round(600 * state.params.fxRate) : 600; }
    function budgetRangeStep() { return isCNY() ? 10 : 5; }
    function onBudget(v, src) {
      v = Math.max(0, Number(v) || 0);
      state.params.budget = v;
      if (src !== 'range') budgetRange.value = Math.min(budgetRangeMax(), Math.max(1, v));
      if (src !== 'num') budgetNum.value = v;
      updateControlHints();
      scheduleCompute();
    }
    function syncBudgetRange() {
      budgetRange.min = 1;
      budgetRange.max = budgetRangeMax();
      budgetRange.step = budgetRangeStep();
      budgetRange.value = Math.min(budgetRangeMax(), Math.max(1, state.params.budget));
      budgetNum.value = state.params.budget;
    }
    budgetRange.addEventListener('input', function () { onBudget(budgetRange.value, 'range'); });
    budgetNum.addEventListener('input', function () { onBudget(budgetNum.value, 'num'); });
    syncBudgetRange();

    $('durationMonths').addEventListener('change', function () {
      state.params.durationMonths = Math.max(1, Math.min(36, Math.round(Number($('durationMonths').value) || 1)));
      updateControlHints();
      scheduleCompute();
    });
    var fxTimer = null;
    $('fxRate').addEventListener('input', function () {
      var v = Number($('fxRate').value);
      if (!(v > 0) || !isFinite(v) || v > 100) return;
      state.params.fxRate = v;
      if (fxTimer) clearTimeout(fxTimer);
      fxTimer = setTimeout(function () {
        refreshCurrencyUI();
        scheduleCompute();
      }, 120);
    });

    document.querySelectorAll('input[name="mode"]').forEach(function (r) {
      r.addEventListener('change', function () {
        if (!r.checked) return;
        state.params.mode = r.value;
        syncMaxAccounts();
        updateModelPickerSummary();
        updateControlHints();
        scheduleCompute();
      });
    });
    $('maxAccounts').addEventListener('change', function () {
      state.params.maxAccounts = Number($('maxAccounts').value) || 1;
      scheduleCompute();
    });
    $('strictQuota').addEventListener('change', function () {
      state.params.strictQuota = $('strictQuota').checked;
      scheduleCompute();
    });
    $('includeLegacy').addEventListener('change', function () {
      state.params.includeLegacy = $('includeLegacy').checked;
      updateControlHints();
      scheduleCompute();
    });

    $('resetBtn').addEventListener('click', function () {
      state.params = Object.assign({}, DEFAULTS);
      state.quotaByMetric = { api_usd: 1500, tokens: 50 };
      state.sortTab = 'cost';
      syncControlsFromState();
      refreshCurrencyUI();
      computeNow();
    });

    $('tabsSlot').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-sort]');
      if (!b) return;
      state.sortTab = b.dataset.sort;
      renderResults();
    });

    $('emptySlot').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-empty-action]');
      if (!b) return;
      var act = b.dataset.emptyAction;
      if (act === 'relaxScore') {
        state.params.minScore = Math.max(0, Math.floor((state.calc && state.calc.diagnostics.max_score_available || 0) * 10) / 10);
      } else if (act === 'addBudget') {
        var add = isCNY() ? round2(20 * state.params.fxRate) : 20;
        state.params.budget = Math.min(budgetRangeMax(), round2(state.params.budget + add));
        state.quotaByMetric[state.params.quotaMetric] = state.params.quotaRequired;
      } else if (act === 'freeMode') {
        state.params.mode = 'any';
      } else if (act === 'repeatMode') {
        state.params.mode = 'repeat';
      } else if (act === 'relaxQuota') {
        var months = currentMonths();
        var relaxedPeriod = (state.calc && state.calc.diagnostics.relaxed_best_quota_under_budget) || 0;
        state.params.quotaRequired = Math.max(0, round2(relaxedPeriod * 0.8 / months));
        state.quotaByMetric[state.params.quotaMetric] = state.params.quotaRequired;
      }
      syncControlsFromState();
      computeNow();
    });

    syncControlsFromState();
    updateQuotaLabels();
    updateControlHints();
  }

  function syncControlsFromState() {
    var p = state.params;
    if (p.recMode === 'token' && p.quotaMetric !== 'tokens') {
      p.quotaMetric = 'tokens';
      p.quotaRequired = state.quotaByMetric.tokens;
    }
    $('workType').value = p.workType;
    $('minScore').value = p.minScore; $('minScoreNum').value = p.minScore;
    $('maxAccounts').value = String(p.maxAccounts);
    $('quotaRequired').value = p.quotaRequired;
    var br = $('budget'), bn = $('budgetNum');
    br.min = 1; br.max = isCNY() ? Math.round(600 * p.fxRate) : 600; br.step = isCNY() ? 10 : 5;
    br.value = Math.min(br.max, Math.max(1, p.budget));
    bn.value = p.budget;
    $('durationMonths').value = String(p.durationMonths || 1);
    $('fxRate').value = p.fxRate;
    $('strictQuota').checked = !!p.strictQuota;
    $('includeLegacy').checked = !!p.includeLegacy;
    $('quotaMetricSeg').querySelectorAll('button').forEach(function (x) {
      x.classList.toggle('active', x.dataset.metric === p.quotaMetric);
      x.disabled = p.recMode === 'token';
    });
    $('recModeSeg').querySelectorAll('button').forEach(function (x) { x.classList.toggle('active', x.dataset.rec === p.recMode); });
    $('useApiField').hidden = p.recMode !== 'token';
    $('useApi').checked = p.recMode === 'token' && !!p.useApi;
    document.querySelectorAll('input[name="mode"]').forEach(function (r) { r.checked = r.value === p.mode; });
    syncCurrencyUI();
    updateQuotaLabels();
    syncMaxAccounts();
    updateModelPickerSummary();
    syncMaxAccounts();
    updatePickerSummary();
    updateControlHints();
  }

  function availablePickerModels() {
    return models.filter(function (m) {
      return (lanesByModel.get(m.model_key) || []).some(function (l) { return l.in_calculator; });
    });
  }

  function updateModelPickerSummary() {
    var el = $('modelPickerSummary'); if (!el) return;
    var sel = state.params.selectedModels;
    var avail = availablePickerModels();
    if (!sel) el.textContent = '全部模型（' + avail.length + ' 个）';
    else if (!sel.length) el.textContent = '未选择模型';
    else el.textContent = sel.length + ' 个模型已选';
    var hint = $('modelPickerHint');
    if (hint) {
      var base = !sel
        ? '默认不限制模型：每个套餐下所有可用模型都会参与组合。点开可按模型多选并设置权重。'
        : (!sel.length
          ? '已清空模型：当前不会产生任何候选。点开重新选择。'
          : '已选：' + selectedModelsLabel() + '。' + (state.params.mode === 'mix' ? '按权重分配；各模型用量单独统计。' : '只使用这些模型；权重仅在“单套餐内多模型”模式生效。'));
      hint.textContent = base;
    }
  }

  function syncMaxAccounts() {
    var sel = $('maxAccounts');
    var single = state.params.mode === 'single';
    sel.disabled = single;
    if (single) sel.value = '1';
    else sel.value = String(state.params.maxAccounts);
  }

  function updateQuotaLabels() {
    var tokenOnly = state.params.recMode === 'token';
    var metric = tokenOnly ? 'tokens' : state.params.quotaMetric;
    var apiBtn = $('quotaMetricSeg').querySelector('button[data-metric="api_usd"]');
    if (apiBtn) apiBtn.textContent = 'API 等值 ' + (isCNY() ? '¥' : '$') + '/月';
    $('quotaMetricSeg').querySelectorAll('button').forEach(function (x) { x.disabled = tokenOnly; });
    $('quotaSuffix').textContent = metric === 'tokens' ? '亿 Token / 月' : (isCNY() ? 'CNY / 月' : 'USD / 月');
    $('quotaHint').textContent = metric === 'tokens' ? (tokenOnly ? 'Token 需求 · 亿/月' : 'Tokens · 亿/月') : ('API equivalent · ' + (isCNY() ? 'CNY' : 'USD'));
    if (tokenOnly) {
      $('quotaHelp').innerHTML = '只按 Token 计算：预算筛选只约束订阅费；Token 需求单独展示，不作为套餐可行性筛选。未勾选“使用 API”时不计按需付费；勾选后 Token 缺口按 API 补差、超出按 API 价折算，净成本计入预算与排序。';
    } else if (metric === 'tokens') {
      $('quotaHelp').innerHTML = '按各模型实测 Token/月相加。不同模型的 Token 价值差异很大，跨模型相加仅作参考；DeepSeek 套餐已按 1017 实测镜像出 1214 的 Token 额度。';
    } else {
      $('quotaHelp').innerHTML = '把不同模型的额度折算成 API 标价等值（当前显示' + (isCNY() ? '人民币' : '美元') + '），跨模型相加更可比。DeepSeek 1017/1214 扩展套餐按 93% 缓存读参考负载估算 API 等值（约 $0.01464/M tokens）。';
    }
    var recHelp = $('recModeHelp');
    if (recHelp) recHelp.innerHTML = tokenOnly
      ? '只按 Token 计算：先完成预算内纯订阅推荐，Token 用量单独比较；未勾选“使用 API”不计按需付费，勾选后把 API 补差/折算计入净成本。'
      : '默认：按套餐订阅费与额度/智能门槛筛选组合。';
    var bh = $('budgetHelp');
    if (bh) bh.innerHTML = isCNY()
      ? '按实付<b>月费（人民币等值）</b>求和；美元套餐按 1 USD = ¥' + fn(state.params.fxRate, 2) + ' 折算，CN 原生套餐直接使用官方人民币价。'
      : '按实付<b>月费（美元等值）</b>求和；人民币套餐按原生人民币价折算，CN 原生套餐不重复换算。';
    var bg = $('budgetHint');
    if (bg) bg.textContent = 'Budget · ' + (isCNY() ? 'CNY' : 'USD');
    $('quotaRequired').value = state.params.quotaRequired;
  }

  function updateControlHints() {
    var wt = state.params.workType;
    var w = workById.get(wt);
    $('workTypeDesc').textContent = w ? w.description : '';
    var active = activeSearchLanes();
    var wtLanes = active.filter(function (l) { return l.scores && l.scores[wt] != null; });
    var above = wtLanes.filter(function (l) { return l.scores[wt] >= state.params.minScore - 1e-9; });
    var availKeys = new Set(wtLanes.map(function (l) { return l.model_key; }));
    var topModel = null, topScore = null;
    models.forEach(function (m) {
      if (!availKeys.has(m.model_key)) return;
      var s = m.best_scores[wt];
      if (s != null && (topScore == null || s > topScore)) { topScore = s; topModel = m; }
    });
    var hintUnit = state.params.mode === 'mix' ? '条套餐内多模型配比候选' : '条套餐×模型候选';
    $('scoreHint').innerHTML = topModel
      ? '该工作类型当前最高 <b>' + topScore.toFixed(1) + '</b>（' + esc(topModel.display_name) + '）。门槛之上有 <b>' + above.length + '</b> ' + hintUnit + '。'
      : '当前套餐范围 / 工作类型下没有可用候选，请放宽套餐或模型选择。';
    var modelsSel = state.params.selectedModels;
    if (!modelsSel) {
      $('modelHint').innerHTML = '不限制模型：每个套餐下所有可用模型都会参与组合，由算法挑最合适的搭配。' + (state.params.mode === 'mix' ? ' 当前为“单套餐内多模型”：每个套餐按所选模型（默认全部）的权重混合。' : '');
    } else if (!modelsSel.length) {
      $('modelHint').innerHTML = '未选择任何模型：请点开“模型范围（多选）”重新勾选。';
    } else {
      var cover = new Set(active.filter(function (l) { return l.scores && l.scores[wt] != null; }).map(function (l) { return l.plan_key; })).size;
      var names = modelsSel.slice(0, 6).map(modelDisplayName).join('、') + (modelsSel.length > 6 ? ' 等' : '');
      $('modelHint').innerHTML = '已选 <b>' + modelsSel.length + '</b> 个模型：' + esc(names) + '。当前工作类型覆盖 <b>' + cover + '</b> 个套餐。' +
        (state.params.mode === 'mix' ? ' 按权重混合；权重：' + esc(modelsSel.slice(0, 4).map(function (k) { return modelDisplayName(k) + '×' + modelWeight(k); }).join(' / ')) + (modelsSel.length > 4 ? ' …' : '') + '。' : '');
    }
  }

  function scheduleCompute() {
    if (calcTimer) clearTimeout(calcTimer);
    calcTimer = setTimeout(computeNow, 70);
  }

  function currentParams() {
    return {
      workType: state.params.workType, modelFilter: 'any',
      minScore: state.params.minScore, quotaRequired: state.params.quotaRequired,
      budget: state.params.budget, quotaMetric: state.params.recMode === 'token' ? 'tokens' : state.params.quotaMetric,
      mode: state.params.mode, maxAccounts: state.params.mode === 'single' ? 1 : state.params.maxAccounts,
      strictQuota: state.params.strictQuota,
      currency: state.params.currency, fxRate: state.params.fxRate, durationMonths: currentMonths(),
      tokenOnly: state.params.recMode === 'token',
      useApi: state.params.recMode === 'token' && !!state.params.useApi,
    };
  }

  function computeNow() {
    if (calcTimer) { clearTimeout(calcTimer); calcTimer = null; }
    var t0 = performance.now();
    var params = currentParams();
    var months = params.durationMonths;
    var res;
    try {
      var searchData = CALC.preparePeriodData(Object.assign({}, CAL, { lanes: activeSearchLanes() }), params);
      res = CALC.search(searchData, Object.assign({}, params, {
        budget: state.params.budget * months,
        quotaRequired: params.tokenOnly ? 0 : state.params.quotaRequired * months,
        tokenRequired: params.tokenOnly ? state.params.quotaRequired * months : 0,
      }));
    } catch (e) {
      console.error(e);
      $('resultSummary').textContent = '计算失败：' + e.message;
      return;
    }
    state.lastCalcMs = performance.now() - t0;
    state.calc = res;
    renderResults();
  }

  function renderResults() {
    var res = state.calc;
    if (!res) return;
    var wt = workById.get(res.params.workType);
    var p = res.params;
    $('resultSummary').textContent = res.feasible_count > 0
      ? ('共 ' + res.feasible_count + ' 种可行组合 · 去支配后 ' + res.diagnostics.pareto_lanes + ' 条候选 · ' + state.lastCalcMs.toFixed(0) + ' ms' + (p.tokenOnly ? (' · 只按 Token 计算' + (p.useApi ? ' + 使用 API' : '（未使用 API）')) : ''))
      : ('未找到可行组合 · 去支配后 ' + res.diagnostics.pareto_lanes + ' 条候选 · ' + state.lastCalcMs.toFixed(0) + ' ms');

    if (!res.feasible_count) {
      $('bestSlot').innerHTML = '';
      $('insightSlot').innerHTML = '';
      $('tabsSlot').innerHTML = '';
      $('resultList').innerHTML = '';
      renderEmpty(res, wt);
      return;
    }
    $('emptySlot').innerHTML = '';
    renderTabs(res);
    var primaryList = state.sortTab === 'token' ? res.best_token_cost
      : state.sortTab === 'quota' ? res.most_quota : state.sortTab === 'score' ? res.strongest
      : state.sortTab === 'effQuota' ? res.best_quota_efficiency : state.sortTab === 'effScore' ? res.best_score_efficiency : res.best_cost;
    var best = primaryList[0] || res.best_cost[0];
    $('bestSlot').innerHTML = renderBest(best, res, wt);
    $('insightSlot').innerHTML = renderInsight(best, res, wt);
    renderList();
  }

  function comboItemsHtml(items, compact) {
    var M = state.params.durationMonths || 1;
    return items.map(function (it) {
      var qi = resQuotaOf(it);
      return '<div class="combo-line">' +
        '<span class="qty-badge">' + it.qty + '×</span>' +
        '<span class="cl-main"><span class="cl-plan">' + esc(it.plan_name) + '</span><span class="cl-model">' + esc(it.mix_label || it.model_name) + '</span></span>' +
        '<span class="cl-meta">' + fx(it.price_usd * it.qty) + ' / ' + M + ' 个月 · 额度 ' + fmtQuota(qi * it.qty, state.params.quotaMetric) + '<br>智能 ' + it.score.toFixed(1) + '</span>' +
        '</div>';
    }).join('');
  }
  function resQuotaOf(it) { return state.params.quotaMetric === 'tokens' ? it.monthly_tokens / 1e8 : it.monthly_api_usd; }

  function mixBreakdownHtml(item, dark) {
    if (!item.mix || !item.mix.models || !item.mix.models.length) return '';
    var rows = item.mix.models.map(function (m) {
      var usedApi = m.used_api_usd != null ? moneyFormat(m.used_api_usd) : '—';
      var fullApi = m.api_usd != null ? moneyFormat(m.api_usd) : '仅 Token';
      var usedTok = m.used_tokens != null ? fmtTokensYi(m.used_tokens) : '—';
      return '<div class="mix-row">' +
        '<span class="mx-name" title="' + esc(m.model_name) + '">' + esc(m.model_name) + '</span>' +
        '<span class="mx-share">' + Math.round(m.share * 100) + '%</span>' +
        '<span class="mx-api">' + usedApi + '<em>本次用量 / 期 · 单模型全量 ' + fullApi + '</em></span>' +
        '<span class="mx-tok">' + usedTok + '<em>Token / 期</em></span>' +
        '<span class="mx-score">' + (m.score != null ? m.score.toFixed(1) : '—') + '</span>' +
      '</div>';
    }).join('');
    return '<div class="mix-box' + (dark ? ' dark' : '') + '">' +
      '<div class="mix-head"><b>' + esc(item.plan_name) + ' · 套餐内模型用量</b><span>份额 × 单模型全量额度 · 共享额度池不重复累加</span></div>' +
      '<div class="mix-cols"><span>模型</span><span>份额</span><span>API 等值用量</span><span>Token 用量</span><span>得分</span></div>' +
      rows + '</div>';
  }

  function renderBest(b, res, wt) {
    var p = res.params;
    var M = p.durationMonths || 1;
    var tags = [];
    if (b.plan_types > 1) tags.push('多套餐');
    else if (b.accounts > 1) tags.push('同款多账号 ×' + b.accounts);
    else tags.push('单份');
    var hasBelow = b.items.some(function (it) { return it.score < p.minScore - 1e-9; });
    if (hasBelow) tags.push('含批量账号');
    var top = b.top_model || '';
    var accountsSub = b.accounts + ' 个账号 · ' + b.plan_types + ' 种套餐' + (p.quotaRequired > 0 ? ' · 冗余 ' + Math.round(Math.max(0, (b.quota / p.quotaRequired - 1) * 100)) + '%' : '');
    var periodLabel = M === 1 ? '月' : (M + ' 个月');
    var tokenOnly = !!p.tokenOnly;
    var apiIncluded = tokenOnly && !!p.useApi;
    var priceValue = apiIncluded ? b.effective_cost : b.total_cost;
    var priceLabel = apiIncluded ? ('/ ' + periodLabel + ' 净成本') : ('/ ' + periodLabel);
    var adjLabel = b.api_adjustment >= 0 ? 'API 补差' : '多余 Token 折算';
    var quotaSentence = tokenOnly
      ? ('Token 总量 <b>' + fmtTokensYi(b.total_tokens) + '</b>，需求 <b>' + fn(b.token_required, 1) + ' 亿</b>，' + (b.token_shortfall_tokens >= 0 ? '缺口 ' : '余量 ') + fmtTokensYi(Math.abs(b.token_shortfall_tokens)) + '，')
      : (p.quotaRequired > 0 ? ('订阅期额度 <b>' + fmtQuota(b.quota, p.quotaMetric) + '</b>' + (p.quotaMetric === 'api_usd' ? '（API 等值）' : '') + '，月均 ' + monthlyQuotaLabel(b) + '，') : '');
    return '<div class="best-card">' +
      '<div class="best-kicker"><span class="bullet"></span>首选方案 · ' + (tokenOnly ? ('只按 Token 计算 · ' + (apiIncluded ? '使用 API' : '未使用 API')) : '最省钱达标') + ' · ' + (p.mode === 'mix' ? '单套餐内多模型 · ' : '') + M + ' 个月订阅期</div>' +
      '<div class="best-grid">' +
        '<div class="best-main">' +
          '<div class="best-price-row"><span class="best-price">' + fx(priceValue) + '<small>' + priceLabel + '</small></span></div>' +
          (apiIncluded
            ? '<p class="best-monthly">订阅费 ' + fx(b.total_cost) + ' ' + (b.api_adjustment >= 0 ? '+ ' : '- ') + adjLabel + ' ' + fx(Math.abs(b.api_adjustment)) + ' = 净成本 ' + fx(b.effective_cost) + '</p>'
            : (tokenOnly
              ? '<p class="best-monthly">未使用 API：仅按订阅费推荐，Token 需求单独展示；勾选“使用 API”后按需付费计入净成本</p>'
              : (M > 1 ? '<p class="best-monthly">折合 ' + fx(b.total_cost / M) + ' / 月 · 已按可用季付/年付周期取最低总价</p>' : ''))) +
          '<p class="best-sub">订阅 <b>' + M + ' 个月</b> · 满足 <b>' + esc(wt ? wt.name_zh : p.workType) + ' ≥ ' + p.minScore + '</b> 分，' +
            quotaSentence +
            '共 <b>' + b.accounts + '</b> 个账号。' + modelSelectionText(b) + '</p>' +
          '<div class="combo-lines">' + comboItemsHtml(b.items) + '</div>' +
          b.items.map(function (it) { return mixBreakdownHtml(it, true); }).join('') +
        '</div>' +
        '<div class="best-metrics">' +
          (tokenOnly
            ? '<div class="metric-tile"><span class="k">Token 总量 / 需求</span><span class="v">' + fmtTokensYi(b.total_tokens) + '</span><span class="s">需求 ' + fn(b.token_required, 1) + ' 亿 · ' + (b.token_shortfall_tokens >= 0 ? '缺口 ' : '余量 ') + fmtTokensYi(Math.abs(b.token_shortfall_tokens)) + '</span></div>'
            : '<div class="metric-tile"><span class="k">订阅期额度 · ' + (p.quotaMetric === 'tokens' ? 'TOKENS' : 'API VALUE') + '</span><span class="v">' + totalQuotaLabel(b) + '</span><span class="s">' + totalQuotaSub(b) + '</span></div>') +
          '<div class="metric-tile"><span class="k">最高智能 · ' + esc(wt ? wt.name_zh : '') + '</span><span class="v">' + b.max_score.toFixed(1) + '</span><span class="s"><b>' + esc(top) + '</b>' + (p.minScore > 0 ? ' · 达标线 ' + p.minScore : '') + '</span></div>' +
          '<div class="metric-tile"><span class="k">每 ¥1 效率 · EFFICIENCY</span><span class="v">' + fmtQuotaEff(b) + '</span><span class="s">智效 ' + fmtScoreEff(b) + '</span></div>' +
          '<div class="metric-tile"><span class="k">账号结构</span><span class="v">' + b.accounts + ' 账号</span><span class="s">' + esc(accountsSub) + '</span></div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderInsight(b, res, wt) {
    var p = res.params;
    var byScore = b.items.slice().sort(function (a, c) { return c.score - a.score; });
    var top = byScore[0];
    var low = b.items.filter(function (it) { return it.score < p.minScore - 1e-9; });
    var M = p.durationMonths || 1;
    var text = '';
    if (p.tokenOnly && p.useApi) {
      var adjLabel = b.api_adjustment >= 0 ? 'API 补差' : '多余 Token 折算';
      var gapLabel = b.token_shortfall_tokens >= 0 ? '缺口' : '余量';
      text = '<b>只按 Token 计算 · 使用 API。</b>套餐订阅费 ' + fx(b.total_cost) + (b.api_adjustment >= 0 ? ' + API 补差 ' : ' - 多余 Token 折算 ') + fx(Math.abs(b.api_adjustment)) + ' = 净成本 ' + fx(b.effective_cost) + '。' +
        '需求 ' + fn(b.token_required, 1) + ' 亿 Token，组合提供 ' + fmtTokensYi(b.total_tokens) + '（' + gapLabel + ' ' + fmtTokensYi(Math.abs(b.token_shortfall_tokens)) + '），' +
        '差额按本组合 Token 加权 API 价折算。套餐 Token 不足时相当于按 API 补差；超出需求时把多余 Token 的 API 价值计入。' +
        '本方案最高智能 ' + b.max_score.toFixed(1) + ' 分（' + esc(top.model_name) + '）。';
    } else if (p.tokenOnly) {
      var gapLabel2 = b.token_shortfall_tokens >= 0 ? '缺口' : '余量';
      text = '<b>只按 Token 计算（未使用 API）。</b>预算内纯订阅推荐：订阅费 ' + fx(b.total_cost) + '；Token 总量 ' + fmtTokensYi(b.total_tokens) + ' / 需求 ' + fn(b.token_required, 1) + ' 亿（' + gapLabel2 + ' ' + fmtTokensYi(Math.abs(b.token_shortfall_tokens)) + '）。' +
        'Token 需求与预算筛选分开：这里只按预算筛订阅，Token 需求不参与套餐可行性筛选。' +
        (b.token_shortfall_tokens > 0 ? '当前预算内纯订阅已完成推荐，但 Token 总量仍未达到需求；勾选“使用 API”后可按 API 价补差并计入净成本。' : '套餐 Token 已超过实际需求；勾选“使用 API”后可按 API 价折算多余 Token。') +
        (b.effective_cost != null ? ' 若勾选使用 API，预计净成本 ' + fx(b.effective_cost) + '（API 调整 ' + fx(b.api_adjustment) + '）。' : '') +
        ' 本方案最高智能 ' + b.max_score.toFixed(1) + ' 分（' + esc(top.model_name) + '）。';
    } else if (b.items.length === 1 && b.items[0].qty === 1 && b.items[0].mix) {
      var mi = b.items[0];
      text = '<b>单套餐多模型。</b>「' + esc(mi.plan_name) + '」一个账号内按 <b>' + esc(mi.mix_label) + '</b> 配比使用 ' + mi.mix.models.length + ' 个模型；' +
        '每个模型的用量 = 份额 × 该模型在套餐内的单模型全量额度，套餐合计额度是各模型用量之和，不重复累加共享池。' +
        '难题交给本套餐内得分最高的 <b>' + esc(top.model_name) + '</b>（' + top.score.toFixed(1) + ' 分），其余模型承接走量任务。';
    } else if (b.items.length === 1 && b.items[0].qty === 1) {
      text = '<b>单份即可达标。</b>「' + esc(b.items[0].plan_name) + ' · ' + esc(b.items[0].model_name) + '」以 ' + fx(b.total_cost) + (M > 1 ? ' / ' + M + ' 个月' : ' / 月') + '提供 ' + fmtQuota(b.quota, p.quotaMetric) + (M > 1 ? '（订阅期）' : '') + '额度，' + esc(wt ? wt.name_zh : '') + '得分 ' + b.max_score.toFixed(1) + '。';
    } else if (b.plan_types === 1) {
      var planName = b.items[0].plan_name;
      var mix = b.items.length > 1 ? '（' + b.items.map(function (it) { return it.qty + '× ' + (it.mix_label || it.model_name); }).join(' + ') + '）' : '';
      var mixNote = b.items.filter(function (it) { return it.mix; }).map(function (it) { return it.plan_name + '：' + it.mix_label; }).join('；');
      text = '<b>同款多账号。</b>买 ' + b.accounts + ' 份「' + esc(planName) + '」' + mix + '，把最难的活交给 ' + esc(top.model_name) + '（' + top.score.toFixed(1) + ' 分），其余账号把额度叠起来。' +
        (mixNote ? ' 每个账号内按配比使用多模型：' + esc(mixNote) + '；各模型用量单独统计。' : '');
      if (low.length && !p.strictQuota) text += ' 其中低于 ' + p.minScore + ' 分的模型适合简单/批量任务；若要全部模型都达标，可打开「仅统计达标模型额度」。';
    } else {
      var extraAccounts = Math.max(0, b.accounts - top.qty);
      text = '<b>混搭策略。</b>用「' + esc(top.plan_name) + ' · ' + esc(top.model_name) + '」负责难题（' + esc(wt ? wt.name_zh : '') + ' ' + top.score.toFixed(1) + ' 分），再用其余 ' + extraAccounts + ' 个账号补足走量额度。' +
        (low.length && !p.strictQuota ? ' 低于门槛的账号只建议承接简单、批量任务；开启严格口径后，它们的额度将不计入。' : '') +
        ' 相比单买最贵的套餐，这套组合把“智能”和“额度”拆开付费。';
    }
    return '<div class="insight"><span class="ins-mark">读法</span><div>' + text + '</div></div>';
  }

  function renderTabs(res) {
    var tabs = [];
    if (res.params.tokenOnly && res.params.useApi) {
      tabs.push({ key: 'token', label: '只按 Token 计算', list: res.best_token_cost });
    }
    tabs = tabs.concat([
      { key: 'cost', label: '最省钱', list: res.best_cost },
      { key: 'quota', label: '额度最大', list: res.most_quota },
      { key: 'score', label: '智能最强', list: res.strongest },
      { key: 'effQuota', label: '每¥1额度最大', list: res.best_quota_efficiency },
      { key: 'effScore', label: '每¥1智能最强', list: res.best_score_efficiency },
    ]);
    // If the selected sort tab has no rows fall back to the first non-empty list.
    var selected = tabs.find(function (t) { return t.key === state.sortTab; });
    if (!selected || !selected.list.length) {
      var fallback = tabs.find(function (t) { return t.list.length; });
      state.sortTab = fallback ? fallback.key : (res.params.tokenOnly ? 'token' : 'cost');
    }
    $('tabsSlot').innerHTML = '<div class="result-tabs" role="tablist" aria-label="方案排序">' +
      tabs.map(function (t) {
        return '<button type="button" role="tab" aria-selected="' + (state.sortTab === t.key) + '" class="r-tab' + (state.sortTab === t.key ? ' active' : '') + '" data-sort="' + t.key + '">' + t.label + '<span class="count">' + t.list.length + '</span></button>';
      }).join('') +
      '<span class="result-note">' + (res.params.tokenOnly
        ? (res.params.useApi ? '净成本 = 套餐订阅费 + API 调整（不足补差 / 超出折算）' : '纯订阅推荐（未使用 API）· Token 需求单独展示')
        : '更多可行组合 · 按所选口径排序') + '</span></div>';
  }

  function renderList() {
    var res = state.calc;
    if (!res || !res.feasible_count) return;
    var list = state.sortTab === 'token' ? res.best_token_cost
      : state.sortTab === 'quota' ? res.most_quota : state.sortTab === 'score' ? res.strongest
      : state.sortTab === 'effQuota' ? res.best_quota_efficiency : state.sortTab === 'effScore' ? res.best_score_efficiency : res.best_cost;
    var wt = workById.get(res.params.workType);
    $('resultList').innerHTML = list.map(function (b, idx) {
      return renderCard(b, idx, res, wt);
    }).join('');
  }

  function sortLabel(key) {
    return key === 'token' ? '只按 Token 计算' : key === 'quota' ? '额度最大' : key === 'score' ? '智能最强' : key === 'effQuota' ? '每¥1额度最大' : key === 'effScore' ? '每¥1智能最强' : '最省钱';
  }

  function renderCard(b, idx, res, wt) {
    var p = res.params;
    var M = p.durationMonths || 1;
    var tags = [];
    if (idx === 0) {
      tags.push('<span class="tag hot">' + sortLabel(state.sortTab) + '</span>');
    }
    if (b.plan_types > 1) tags.push('<span class="tag green">多套餐</span>');
    else if (b.accounts > 1) tags.push('<span class="tag green">同款 ×' + b.accounts + '</span>');
    else tags.push('<span class="tag">单份</span>');
    if (b.accounts > 1 && b.plan_types > 1) tags.push('<span class="tag">' + b.accounts + ' 账号</span>');
    if (b.items.some(function (it) { return it.score < p.minScore - 1e-9; })) tags.push('<span class="tag gold">含批量账号</span>');
    if (b.items.some(function (it) { return it.mix; })) tags.push('<span class="tag green">套餐内多模型</span>');
    var itemsHtml = b.items.map(function (it) {
      var qi = resQuotaOf(it);
      var promo = it.plan_promo_flag === 'has' ? ' · 有优惠' : '';
      return '<div class="rc-item">' + mark(it.provider_code) +
        '<div class="txt"><b>' + it.qty + '× ' + esc(it.plan_name) + ' · ' + esc(it.mix_label || it.model_name) + '</b><small>' + esc(it.group_name) + ' · ' + esc(GROUP_LABEL[it.region] || it.region || '') + ' · ' + fx(it.price_usd * it.qty) + ' / ' + M + ' 个月' + promo + '</small></div>' +
        '<div class="num">' + fmtQuota(qi * it.qty, p.quotaMetric) + '<em>智能 ' + it.score.toFixed(1) + '</em></div></div>';
    }).join('');
    var mixHtml = b.items.map(function (it) { return mixBreakdownHtml(it, false); }).join('');
    var topModel = b.top_model || '';
    var tokenOnly = !!p.tokenOnly;
    var apiIncluded = tokenOnly && !!p.useApi;
    var priceValue = apiIncluded ? b.effective_cost : b.total_cost;
    var priceLabel = apiIncluded ? ('/ ' + M + ' 个月 净成本') : ('/ ' + M + ' 个月');
    var costSub = apiIncluded
      ? '<div class="rc-monthly">订阅费 ' + fx(b.total_cost) + ' ' + (b.api_adjustment >= 0 ? '+ API 补差 ' : '- 多余 Token 折算 ') + fx(Math.abs(b.api_adjustment)) + '</div>'
      : ((M > 1 ? '<div class="rc-monthly">≈ ' + fx(b.total_cost / M) + ' / 月</div>' : '') + (tokenOnly ? '<div class="rc-monthly">未使用 API · Token 需求单独比较</div>' : ''));
    var firstMetric = tokenOnly
      ? '<div class="rc-metric"><span>Token 总量 / 需求</span><b>' + fmtTokensYi(b.total_tokens) + '</b><small>需求 ' + fn(b.token_required, 1) + ' 亿 · ' + (b.token_shortfall_tokens >= 0 ? '缺口 ' : '余量 ') + fmtTokensYi(Math.abs(b.token_shortfall_tokens)) + '</small></div>'
      : '<div class="rc-metric"><span>订阅期额度</span><b>' + totalQuotaLabel(b) + '</b><small>' + monthlyQuotaLabel(b) + ' 月均</small></div>';
    var evidence = b.items.map(function (it) {
      var ev = it.evidence || {};
      var bits = [];
      if (ev.token_note_zh) bits.push(esc(ev.token_note_zh));
      else if (ev.source_note_zh) bits.push(esc(ev.source_note_zh));
      var urls = [];
      if (ev.source_url) urls.push('<a href="' + esc(ev.source_url) + '" target="_blank" rel="noopener">套餐/官方来源</a>');
      if (ev.usage_source_url) urls.push('<a href="' + esc(ev.usage_source_url) + '" target="_blank" rel="noopener">用量/模型来源</a>');
      if (ev.token_source_url && ev.token_source_url !== ev.usage_source_url) urls.push('<a href="' + esc(ev.token_source_url) + '" target="_blank" rel="noopener">Token 口径</a>');
      return '<p><b>' + esc(it.plan_name) + ' · ' + esc(it.mix_label || it.model_name) + '</b>：' + (bits.join('；') || '见来源') + ' ' + (urls.length ? '· ' + urls.join(' / ') : '') + '</p>';
    }).join('');
    return '<article class="result-card">' +
      '<div class="rc-head"><div><span class="rc-rank">OPTION ' + String(idx + 1).padStart(2, '0') + '</span><div class="rc-cost">' + fx(priceValue) + '<small>' + priceLabel + '</small></div>' +
        costSub + '</div><div class="rc-tags">' + tags.join('') + '</div></div>' +
      '<div class="rc-items">' + itemsHtml + '</div>' +
      mixHtml +
      '<div class="rc-metrics">' +
        firstMetric +
        '<div class="rc-metric"><span>智能 · ' + esc(wt ? wt.name_zh : '') + '</span><b>' + b.max_score.toFixed(1) + '</b><small>' + esc(topModel) + '</small></div>' +
        '<div class="rc-metric"><span>每 ¥1 效率</span><b>' + fmtQuotaEff(b) + '</b><small>' + fmtScoreEff(b) + '</small></div>' +
        '<div class="rc-metric"><span>账号</span><b>' + b.accounts + '</b><small>' + b.plan_types + ' 种套餐' + (p.quotaRequired > 0 ? ' · 冗余 ' + Math.round(Math.max(0, (b.quota / p.quotaRequired - 1) * 100)) + '%' : '') + '</small></div>' +
      '</div>' +
      '<details class="evidence-details"><summary>口径与来源</summary><div class="evidence-body">' + evidence + '</div></details>' +
    '</article>';
  }

  function renderEmpty(res, wt) {
    var d = res.diagnostics;
    var p = res.params;
    var scoreImpossible = d.max_score_available != null && d.max_score_available < p.minScore - 1e-9;
    var M = p.durationMonths || 1;
    var addLabel = isCNY() ? ('¥' + Math.round(20 * state.params.fxRate)) : '$20';
    var html = '<div class="empty-card">' +
      '<div class="eyebrow" style="margin-bottom:10px">No feasible combo</div>' +
      '<h3>当前条件下，没有组合能同时达标。</h3>' +
      '<p>' + esc(d.reason || '请调整参数后重试。') + '</p>' +
      '<div class="diag-grid">' +
        '<div class="diag-box"><span>该工作类型最高分</span><b>' + (d.max_score_available != null ? d.max_score_available.toFixed(1) : '—') + '</b><small>' + (d.top_available_model ? esc(d.top_available_model.model_name) : '无数据') + '</small></div>' +
        (scoreImpossible
          ? '<div class="diag-box"><span>订阅期额度上限</span><b>—</b><small>智能门槛高于当前最高分，先降低门槛再计算额度</small></div>'
          : '<div class="diag-box"><span>预算内订阅期额度上限（不计门槛）</span><b>' + fmtQuota(d.relaxed_best_quota_under_budget || 0, p.quotaMetric) + '</b><small>' + (d.relaxed_example_combo && d.relaxed_example_combo.items ? esc(d.relaxed_example_combo.items.join(' + ')) : '预算内暂无可买组合') + '</small></div>') +
        '<div class="diag-box"><span>去支配后的有效候选</span><b>' + d.pareto_lanes + '</b><small>原始候选 ' + d.candidate_lanes_before_pruning + ' 条，预算内可买 ' + d.affordable_lanes + ' 条</small></div>' +
        '<div class="diag-box"><span>当前约束</span><b>' + fx(p.budget) + ' / ' + M + ' 个月 · ' + (p.tokenOnly ? (p.useApi ? '只按 Token 计算 + 使用 API' : '只按 Token 计算（未使用 API）') : p.mode === 'any' ? '自由组合' : p.mode === 'repeat' ? '单一套餐多账号' : p.mode === 'mix' ? '单套餐内多模型' : '只买一份') + '</b><small>每月预算 ' + fx(p.budget / M) + ' · 最多 ' + p.maxAccounts + ' 个账号 · 门槛 ' + p.minScore + ' 分' + (p.tokenOnly ? ' · Token 需求 ' + fn(p.tokenRequired, 1) + ' 亿' : '') + '</small></div>' +
      '</div>' +
      '<div class="chip-row" style="margin-top:6px">' +
        (d.max_score_available != null && d.max_score_available < p.minScore ? '<button type="button" class="chip" data-empty-action="relaxScore">把门槛调到最高可用分</button>' : '') +
        '<button type="button" class="chip" data-empty-action="addBudget">每月预算 +' + addLabel + '</button>' +
        (!scoreImpossible && p.quotaRequired > 0 && d.relaxed_best_quota_under_budget > 0 ? '<button type="button" class="chip" data-empty-action="relaxQuota">把每月额度降到预算内 80% 上限</button>' : '') +
        (p.mode !== 'any' ? '<button type="button" class="chip" data-empty-action="freeMode">改为自由组合</button>' : '') +
        (p.mode === 'any' ? '<button type="button" class="chip" data-empty-action="repeatMode">只试单一套餐多账号</button>' : '') +
      '</div>' +
    '</div>';
    $('emptySlot').innerHTML = html;
  }

  /* ============================================================
     PLANS VIEW
     ============================================================ */
  function renderPlanKpis() {
    var groups = new Set(plans.map(function (p) { return p.group_name; }));
    var measured = plans.filter(function (p) { return p.tier !== 'official'; }).length;
    var official = plans.filter(function (p) { return p.tier === 'official'; }).length;
    $('planKpis').innerHTML =
      '<div class="kpi"><b>' + plans.length + '</b><span>套餐目录 · ' + groups.size + ' 家 / 平台</span></div>' +
      '<div class="kpi"><b>' + measured + ' + ' + official + '</b><span>实测套餐 + 官方目录</span></div>' +
      '<div class="kpi"><b>' + lanes.length + '</b><span>套餐×模型额度记录</span></div>';
  }

  function initPlans() {
    var groups = [];
    plans.forEach(function (p) { if (groups.indexOf(p.group_name) < 0) groups.push(p.group_name); });
    $('planProviderFilters').innerHTML = '<button type="button" class="chip active" data-provider="all">全部 ' + plans.length + '</button>' +
      groups.map(function (g) { return '<button type="button" class="chip" data-provider="' + esc(g) + '">' + esc(g) + ' ' + plans.filter(function (p) { return p.group_name === g; }).length + '</button>'; }).join('');
    $('planProviderFilters').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-provider]');
      if (!b) return;
      state.plans.provider = b.dataset.provider;
      $('planProviderFilters').querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('active', x.dataset.provider === state.plans.provider); });
      renderPlans();
    });
    $('planRegion').addEventListener('change', function () { state.plans.region = $('planRegion').value; renderPlans(); });
    $('planPromo').addEventListener('change', function () { state.plans.promo = $('planPromo').value; renderPlans(); });
    var searchTimer = null;
    $('planSearch').addEventListener('input', function () {
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { state.plans.q = $('planSearch').value.trim().toLowerCase(); renderPlans(); }, 100);
    });
    renderPlanKpis();
    renderSupplement();
    renderPlans();
  }

  function renderPlans() {
    var f = state.plans;
    var list = plans.filter(function (p) {
      if (f.provider !== 'all' && p.group_name !== f.provider) return false;
      if (f.region !== 'all' && p.region !== f.region) return false;
      if (f.promo && f.promo !== 'all' && (p.promo_flag || 'unknown') !== f.promo) return false;
      if (f.q) {
        var hay = [p.group_name, p.plan_name, p.region, GROUP_LABEL[p.region] || '', p.note || '', p.price_note || '', p.promo_note || '', p.quota_note || '', p.plan_key, promoLabel(p.promo_flag)].join(' ').toLowerCase();
        var ml = lanesByPlan.get(p.plan_key) || [];
        hay += ' ' + ml.map(function (l) { return l.model_name + ' ' + l.model_key; }).join(' ').toLowerCase();
        if (hay.indexOf(f.q) < 0) return false;
      }
      return true;
    }).sort(function (a, b) { return a.catalog_order - b.catalog_order; });
    $('planCount').textContent = '显示 ' + list.length + ' / ' + plans.length + ' 个套餐';
    if (!list.length) {
      $('planGrid').innerHTML = '<div class="empty-card" style="grid-column:1/-1"><h3>没有匹配的套餐</h3><p>换个关键词或清除筛选。</p></div>';
      return;
    }
    $('planGrid').innerHTML = list.map(renderPlanCard).join('');
  }

  function displayCyclePrice(b) {
    return moneyFormat(displayCyclePriceNum(b));
  }
  function cycleSummary(p) {
    var bs = (p.billing_options || []);
    if (!bs.length) return '';
    return bs.filter(function (b) { return b.months <= 24; }).map(function (b) {
      var lab = b.months === 1 ? '月付' : b.months === 3 ? '季付' : b.months === 12 ? '年付' : (b.months + ' 个月');
      return lab + ' ' + displayCyclePrice(b) + (b.months > 1 ? '（' + moneyFormat(displayCyclePriceNum(b) / b.months) + '/月）' : '');
    }).join(' · ');
  }
  function displayCyclePriceNum(b) {
    if (!isCNY()) return b.price_usd;
    if (b.native_currency === 'CNY' && b.native_price != null) return b.native_price;
    if (b.native_currency === 'USD' && b.price_usd != null) return b.price_usd * state.params.fxRate;
    return b.cny_price != null ? b.cny_price : b.price_usd * state.params.fxRate;
  }

  function renderPlanCard(p) {
    var ml = (lanesByPlan.get(p.plan_key) || []).slice().sort(function (a, b) {
      var aa = a.monthly_api_usd != null ? a.monthly_api_usd : -1;
      var bb = b.monthly_api_usd != null ? b.monthly_api_usd : -1;
      return (bb - aa) || (b.monthly_tokens - a.monthly_tokens);
    });
    var src = planUrl(p);
    var headTags = '';
    if (p.recommended) headTags += '<span class="tag hot" style="margin-left:6px">推荐</span>';
    if (p.legacy) headTags += '<span class="tag" style="margin-left:5px">旧订阅</span>';
    if (p.tier === 'official') headTags += '<span class="tag green" style="margin-left:5px">官方目录</span>';
    else if (p.tier === 'extended') headTags += '<span class="tag green" style="margin-left:5px">扩展</span>';
    if (!p.in_calculator && p.tier !== 'official') headTags += '<span class="tag" style="margin-left:5px">团队共享</span>';
    headTags += '<span style="margin-left:5px">' + promoTag(p) + '</span>';
    var footNote = p.price_note || p.note || ('数据更新 ' + (p.latest_source_date || '2026-12-12'));

    if (p.tier === 'official' || !ml.length) {
      var cyc = cycleSummary(p);
      var promoLine = p.promo_note ? '<div class="plan-promo-line"><b>优惠记录</b><span>' + esc(p.promo_note) + '</span></div>' : '';
      return '<article class="plan-card official' + (p.legacy ? ' legacy' : '') + '" data-plan-key="' + esc(p.plan_key) + '">' +
        '<div class="plan-top">' +
          '<div><div class="plan-provider">' + mark(p.provider_code) + '<span>' + esc(p.group_name) + ' · ' + esc(GROUP_LABEL[p.region] || p.region || '') + '</span>' + headTags + '</div>' +
          '<h3 class="plan-title">' + esc(p.plan_name) + '</h3></div>' +
          '<div class="plan-price"><b>' + planMainPrice(p) + '</b><small>' + esc(planPriceSub(p)) + '</small></div>' +
        '</div>' +
        (cyc ? '<div class="plan-cycle-line">可选周期：' + esc(cyc) + '</div>' : '') +
        '<div class="official-box"><span class="o-tag">官方目录 · 未量化</span><p>' + esc(p.quota_note || '官方仅公布 Credits / 免费版倍数 / Dollar Usage，无法与 Token 或 API 等值统一折算；只展示，不进入组合优化。') + '</p></div>' +
        promoLine +
        '<div class="plan-foot"><span title="' + esc(footNote) + '">' + esc(footNote) + '</span>' + (src ? '<a href="' + esc(src) + '" target="_blank" rel="noopener">官方来源 ↗</a>' : '') + '</div>' +
      '</article>';
    }

    var modelsCount = new Set(ml.map(function (l) { return l.model_key; })).size;
    var apiVals = ml.map(function (l) { return l.monthly_api_usd; }).filter(function (x) { return x != null; });
    var maxApi = apiVals.length ? Math.max.apply(null, apiVals) : null;
    var maxScore = 0;
    ml.forEach(function (l) { if (l.scores && l.scores.coding_overall != null && l.scores.coding_overall > maxScore) maxScore = l.scores.coding_overall; });
    var top = ml.slice(0, 2);
    var rest = ml;
    var laneRows = function (l) {
      var apiTxt = l.monthly_api_usd != null ? usdMoney(l.monthly_api_usd) : '仅 Token';
      return '<div class="plan-lane">' + mark(p.provider_code) + '<span class="pl-name" title="' + esc(l.model_name) + '">' + esc(l.model_name) + '</span>' +
        '<span class="pl-score" title="编程综合分">' + (l.scores && l.scores.coding_overall != null ? l.scores.coding_overall.toFixed(1) : '—') + '</span>' +
        '<span class="pl-quota" title="月均额度">' + apiTxt + ' <em>· ' + fmtTokensYi(l.monthly_tokens) + '</em></span></div>';
    };
    var wtId = state.params.workType;
    var wtObj = workById.get(wtId);
    var wtName = wtObj ? wtObj.name_zh : wtId;
    var compareRows = ml.map(function (l) {
      var apiTxt = l.monthly_api_usd != null ? usdMoney(l.monthly_api_usd) : '仅 Token';
      var sc = l.scores && l.scores[wtId] != null ? l.scores[wtId].toFixed(1) : '—';
      var rel = (l.monthly_api_usd != null && maxApi) ? Math.round(l.monthly_api_usd / maxApi * 100) + '%' : '—';
      return '<tr><td class="mc-model">' + esc(l.model_name) + '</td><td class="num">' + apiTxt + '</td><td class="num">' + fmtTokensYi(l.monthly_tokens) + '</td><td class="num">' + sc + '</td><td class="num">' + rel + '</td></tr>';
    }).join('');
    var promoLine = (p.promo_flag === 'has' && p.promo_note) ? '<div class="plan-promo-line"><b>优惠记录</b><span>' + esc(p.promo_note) + '</span></div>' : '';
    var cyc = cycleSummary(p);
    return '<article class="plan-card' + (p.legacy ? ' legacy' : '') + '" data-plan-key="' + esc(p.plan_key) + '">' +
      '<div class="plan-top">' +
        '<div><div class="plan-provider">' + mark(p.provider_code) + '<span>' + esc(p.group_name) + ' · ' + esc(GROUP_LABEL[p.region] || p.region || '') + '</span>' + headTags + '</div>' +
        '<h3 class="plan-title">' + esc(p.plan_name) + '</h3></div>' +
        '<div class="plan-price"><b>' + planMainPrice(p) + '</b><small>' + esc(planPriceSub(p)) + '</small></div>' +
      '</div>' +
      (cyc && cyc.indexOf('年付') >= 0 ? '<div class="plan-cycle-line">可选周期：' + esc(cyc) + '</div>' : '') +
      '<div class="plan-facts">' +
        '<div class="plan-fact"><span>覆盖模型</span><b>' + modelsCount + ' 个</b></div>' +
        '<div class="plan-fact"><span>单模型最高额度/月</span><b>' + (maxApi != null ? usdMoney(maxApi) : '仅 Token') + '</b></div>' +
        '<div class="plan-fact"><span>编程综合最高</span><b>' + (maxScore ? maxScore.toFixed(1) : '—') + '</b></div>' +
      '</div>' +
      '<div class="plan-lanes">' + top.map(laneRows).join('') + '</div>' +
      '<details class="plan-more"><summary><span>套餐内模型用量与比较（' + ml.length + ' 个模型 · ' + esc(wtName) + '）</span></summary>' +
        '<div class="model-compare-wrap"><table class="model-compare-table" aria-label="套餐内模型用量与比较">' +
          '<thead><tr><th>模型</th><th class="num">API 等值/月</th><th class="num">Token/月</th><th class="num">' + esc(wtName) + '得分</th><th class="num">API 相对最高</th></tr></thead>' +
          '<tbody>' + compareRows + '</tbody></table></div>' +
        '<p class="model-compare-note">计量按本套餐内单个模型统计；同一账号共享额度池，各模型额度不可相加。比较仅在本套餐内进行；多模型配比见计算器“单套餐内多模型”。</p>' +
      '</details>' +
      promoLine +
      '<div class="plan-foot"><span title="' + esc(footNote) + '">' + esc(footNote) + '</span>' + (src ? '<a href="' + esc(src) + '" target="_blank" rel="noopener">官方来源 ↗</a>' : '') + '</div>' +
    '</article>';
  }

  function renderSupplement() {
    var sup = DATA.supplement;
    var slot = $('supplementSlot');
    if (!sup || !sup.items || !sup.items.length) { slot.innerHTML = ''; return; }
    var items = sup.items.filter(function (it) { return it.status !== 'announced'; });
    function priceText(it) {
      if (it.price == null) return '价格待核实';
      var per = it.billing_period === 'year' ? '/年' : it.billing_period === 'quarter' ? '/季' : '/月';
      var cur = it.currency;
      var amount = it.price;
      if (isCNY() && cur === 'USD') return moneyFormat(amount * state.params.fxRate) + per;
      if (isCNY() && cur === 'CNY') return moneyFormat(amount) + per;
      if (!isCNY() && cur === 'CNY') return moneyFormat(amount / state.params.fxRate) + per;
      if (!isCNY() && cur === 'USD') return moneyFormat(amount) + per;
      var sym = cur === 'CNY' ? '¥' : cur === 'USD' ? '$' : (cur + ' ');
      return sym + fn(amount, amount % 1 ? 2 : 0) + per;
    }
    var stats = sup.stats || { west_items: 79, cn_items: 131, current_items: items.length };
    var html = '<details class="sup-block">' +
      '<summary class="sup-head" style="cursor:pointer;list-style:none"><h3>最新官方价格补充核验 <span class="tag gold" style="margin-left:6px">' + items.length + ' 条当前月付标准价</span></h3><span>OFFICIAL CHECK · ' + esc(sup.collected_at || '2026-12-17') + ' · 点击展开 / 收起</span></summary>' +
      '<p class="sup-note">从厂商官方定价 / 帮助页补充的最新套餐与价格，共采集 <b>' + sup.total_items + '</b> 条（含季付/年付/历史变体；当前月付标准价 <b>' + items.length + '</b> 条如下）。计算器的核心额度仍以 ModelDial 实测为准；价格冲突处采用官方最新价并附注口径。</p>' +
      '<div class="sup-grid sup-scroll">' + items.map(function (it) {
        return '<div class="sup-item"><div class="si-main"><b>' + esc(it.provider) + ' · ' + esc(it.plan_name) + '</b><small>' + esc(it.quota_note || it.price_note || '') + '</small></div>' +
          '<div class="si-price">' + esc(priceText(it)) + '<a href="' + esc(it.source_url) + '" target="_blank" rel="noopener">' + (it.source_type === 'official' ? '官方来源' : '来源') + ' ↗</a></div></div>';
      }).join('') + '</div>' +
      '<p class="sup-note" style="margin:9px 0 0">季付/年付折扣、历史档位、地区变体与低置信度条目已写入数据库 <code>supplement_plans</code> 表（含 Trae、Qoder、豆包工作伙伴、WorkBuddy 国际版、Cursor 旧版等 23 个官方目录套餐）；详细逐项来源见 <code>docs/supplement-west.md</code> / <code>docs/supplement-cn.md</code> / <code>docs/supplement-extra.md</code>。</p>' +
      '</details>';
    slot.innerHTML = html;
  }

  /* ============================================================
     API VIEW
     ============================================================ */
  function renderApiProviderOptions() {
    var providers = DATA.providers; // [[id,name], ...]
    var counts = DATA.provider_offer_counts || [];
    var order = providers.map(function (p, i) { return { i: i, name: p[1], count: counts[i] || 0 }; }).sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name); });
    $('apiProvider').innerHTML = '<option value="">全部供应商（' + providers.length + '）</option>' + order.map(function (p) {
      return '<option value="' + p.i + '">' + esc(p.name) + '（' + p.count + '）</option>';
    }).join('');
    var sel = $('apiProvider');
    if (state.api.provider !== '' && !order.some(function (p) { return String(p.i) === String(state.api.provider); })) {
      state.api.provider = '';
      state.api.page = 1;
    }
    sel.value = state.api.provider;
  }
  function renderApiKpis() {
    $('apiKpis').innerHTML =
      '<div class="kpi"><b>' + CAL.meta.counts.api_providers + '</b><span>API 供应商</span></div>' +
      '<div class="kpi"><b>' + CAL.meta.counts.api_offers.toLocaleString() + '</b><span>供应商×模型报价</span></div>' +
      '<div class="kpi"><b>' + CAL.meta.counts.api_canonical_models.toLocaleString() + '</b><span>规范模型</span></div>' +
      '<div class="kpi"><b>' + CAL.meta.counts.api_price_tiers.toLocaleString() + '</b><span>阶梯价记录</span></div>';
  }
  function initApi() {
    renderApiProviderOptions();
    renderApiKpis();
    var t = null;
    $('apiSearch').addEventListener('input', function () {
      if (t) clearTimeout(t);
      t = setTimeout(function () { state.api.q = $('apiSearch').value.trim().toLowerCase(); state.api.page = 1; renderApi(); }, 110);
    });
    $('apiProvider').addEventListener('change', function () { state.api.provider = $('apiProvider').value; state.api.page = 1; renderApi(); });
    $('apiSort').addEventListener('change', function () { state.api.sort = $('apiSort').value; state.api.page = 1; renderApi(); });
    $('apiFreeOnly').addEventListener('change', function () { state.api.freeOnly = $('apiFreeOnly').checked; state.api.page = 1; renderApi(); });
    $('apiPrev').addEventListener('click', function () { if (state.api.page > 1) { state.api.page--; renderApi(); } });
    $('apiNext').addEventListener('click', function () { state.api.page++; renderApi(); });
  }

  function apiMatches(row) {
    var a = state.api;
    if (a.provider !== '' && row[0] !== Number(a.provider)) return false;
    if (a.freeOnly && !(row[4] === 0 || row[5] === 0)) return false;
    if (a.q) {
      var hay = (DATA.providers[row[0]][1] + ' ' + row[1] + ' ' + row[2] + ' ' + row[3]).toLowerCase();
      if (hay.indexOf(a.q) < 0) return false;
    }
    return true;
  }
  function apiCompare(sort) {
    return function (a, b) {
      if (sort === 'input-asc') return (a[4] == null ? 1e9 : a[4]) - (b[4] == null ? 1e9 : b[4]) || a[1].localeCompare(b[1]);
      if (sort === 'output-asc') return (a[5] == null ? 1e9 : a[5]) - (b[5] == null ? 1e9 : b[5]) || a[1].localeCompare(b[1]);
      if (sort === 'context-desc') return (b[8] || 0) - (a[8] || 0) || a[1].localeCompare(b[1]);
      return (a[1] || '').localeCompare(b[1] || '') || a[2].localeCompare(b[2]);
    };
  }
  function renderApi() {
    if (!state.api._rows) state.api._rows = DATA.api_offers;
    var t0 = performance.now();
    var filtered = state.api._rows.filter(apiMatches).sort(apiCompare(state.api.sort));
    var total = filtered.length;
    var pageSize = state.api.pageSize;
    var pages = Math.max(1, Math.ceil(total / pageSize));
    if (state.api.page > pages) state.api.page = pages;
    if (state.api.page < 1) state.api.page = 1;
    var start = (state.api.page - 1) * pageSize;
    var slice = filtered.slice(start, start + pageSize);
    $('apiCount').textContent = total.toLocaleString() + ' 条报价 · ' + (performance.now() - t0).toFixed(0) + 'ms';
    $('apiPageInfo').textContent = total ? ('第 ' + (start + 1).toLocaleString() + '–' + Math.min(start + pageSize, total).toLocaleString() + ' 条 · 共 ' + total.toLocaleString() + ' 条 · 第 ' + state.api.page + ' / ' + pages + ' 页') : '没有匹配的报价';
    $('apiPrev').disabled = state.api.page <= 1;
    $('apiNext').disabled = state.api.page >= pages;
    if (!slice.length) {
      $('apiTableBody').innerHTML = '<tr><td colspan="9" style="padding:28px;text-align:center;color:var(--muted)">没有匹配项。试试更短的关键词，或清空筛选。</td></tr>';
      return;
    }
    $('apiTableBody').innerHTML = slice.map(function (r) {
      var p = DATA.providers[r[0]];
      var status = r[10] || '';
      var type = r[11] || '';
      var badges = '';
      if (status) badges += '<span class="status-pill ' + esc(status) + '">' + esc(status) + '</span> ';
      if (type && type !== 'chat') badges += '<span class="status-pill">' + esc(type) + '</span>';
      if (!badges) badges = '<span class="muted">—</span>';
      return '<tr>' +
        '<td class="prov">' + esc(p ? p[1] : ('#' + r[0])) + '</td>' +
        '<td><span class="m-name">' + esc(r[1]) + '</span><span class="m-sub">' + esc(r[3]) + '</span></td>' +
        '<td class="num' + (r[4] === 0 ? ' free' : '') + '" title="' + (r[4] == null ? '' : r[4] + ' USD / 1M tokens（原始报价）') + '">' + apiPriceDisplay(r[4]) + '</td>' +
        '<td class="num' + (r[5] === 0 ? ' free' : '') + '" title="' + (r[5] == null ? '' : r[5] + ' USD / 1M tokens（原始报价）') + '">' + apiPriceDisplay(r[5]) + '</td>' +
        '<td class="num" title="' + (r[6] == null ? '' : r[6] + ' USD / 1M（原始报价）') + '">' + apiPriceDisplay(r[6]) + '</td>' +
        '<td class="num" title="' + (r[7] == null ? '' : r[7] + ' USD / 1M（原始报价）') + '">' + apiPriceDisplay(r[7]) + '</td>' +
        '<td class="num">' + compactNum(r[8]) + '</td>' +
        '<td class="num">' + (r[9] ? compactNum(r[9]) : '—') + '</td>' +
        '<td>' + badges + '</td></tr>';
    }).join('');
  }

  /* ============================================================
     BENCH VIEW
     ============================================================ */
  function initBench() {
    $('benchTabs').innerHTML = workTypes.map(function (w) {
      return '<button type="button" class="chip' + (w.id === state.benchWorkType ? ' active' : '') + '" data-wt="' + esc(w.id) + '">' + esc(w.name_zh) + '</button>';
    }).join('');
    $('benchTabs').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-wt]');
      if (!b) return;
      state.benchWorkType = b.dataset.wt;
      $('benchTabs').querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('active', x.dataset.wt === state.benchWorkType); });
      renderBench();
    });
    $('benchTableBody').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-use-model]');
      if (!b) return;
      var m = modelByKey.get(b.dataset.useModel);
      if (!m) return;
      state.params.workType = state.benchWorkType;
      state.params.selectedModels = [m.model_key];
      state.params.modelWeights = {};
      state.params.mode = 'any';
      state.params.recMode = 'plan';
      state.params.useApi = false;
      state.sortTab = 'cost';
      var s = m.best_scores[state.benchWorkType];
      if (s != null && state.params.minScore > s) state.params.minScore = Math.max(0, Math.floor(s * 10) / 10);
      state.params.mode = 'any';
      state.params.strictQuota = state.params.strictQuota;
      syncControlsFromState();
      setView('calc');
      computeNow();
    });
    renderBench();
  }

  function renderBench() {
    var wt = state.benchWorkType;
    var w = workById.get(wt);
    var rows = models.filter(function (m) { return m.best_scores && m.best_scores[wt] != null; })
      .sort(function (a, b) { return b.best_scores[wt] - a.best_scores[wt]; });
    var top = rows[0];
    $('benchKpis').innerHTML =
      '<div class="kpi"><b>' + rows.length + '</b><span>有成绩模型</span></div>' +
      '<div class="kpi"><b>' + (top ? top.best_scores[wt].toFixed(1) : '—') + '</b><span>当前最高分 · ' + esc(top ? top.display_name : '') + '</span></div>' +
      '<div class="kpi"><b>' + lanes.length + '</b><span>套餐×模型额度记录</span></div>';
    $('benchDesc').innerHTML = '<b>' + esc(w.name_zh) + ' · ' + esc(w.name_en) + '</b>：' + esc(w.description) +
      ' <a href="' + esc(w.source_url) + '" target="_blank" rel="noopener" style="margin-left:4px">来源 ↗</a>';
    $('benchTableBody').innerHTML = rows.map(function (m, idx) {
      var s = m.best_scores[wt];
      var sc = m.scoring && m.scoring[wt] ? m.scoring[wt] : {};
      var effort = sc.effort || '—';
      var boardNames = { coding: '编程榜', writing: '文本榜', 'anti-hallucination': '抗幻觉榜', 'autonomous-execution': '自主执行榜' };
      var board = boardNames[sc.board] || sc.board || '';
      var allCover = lanesByModel.get(m.model_key) || [];
      var activeCover = allCover.filter(function (l) { return l.in_calculator && !l.legacy && !l.retiring; });
      var plansN = new Set(activeCover.map(function (l) { return l.plan_key; })).size;
      return '<tr>' +
        '<td class="num">' + String(idx + 1).padStart(2, '0') + '</td>' +
        '<td><span class="m-name">' + esc(m.display_name) + '</span><span class="m-sub">' + esc(m.model_key) + '</span></td>' +
        '<td><div class="score-cell"><div class="score-track"><div class="score-fill" style="width:' + Math.max(0, Math.min(100, s)) + '%"></div></div><span class="score-num">' + s.toFixed(1) + '</span></div></td>' +
        '<td><span class="status-pill">' + esc(effort) + '</span> <span class="muted" style="font-size:9px">' + esc(board) + '</span></td>' +
        '<td class="num" title="' + (m.api_direct_input == null ? '' : m.api_direct_input + ' USD / 1M') + '">' + apiPriceDisplay(m.api_direct_input) + '</td>' +
        '<td class="num" title="' + (m.api_direct_output == null ? '' : m.api_direct_output + ' USD / 1M') + '">' + apiPriceDisplay(m.api_direct_output) + '</td>' +
        '<td class="num">' + compactNum(m.api_context_limit) + '</td>' +
        '<td>' + (plansN ? '<button type="button" class="btn-mini" data-use-model="' + esc(m.model_key) + '">用于计算 · ' + plansN + ' 套餐</button>' : '<span class="muted" style="font-size:9px">' + (allCover.length ? '仅旧档/下线口径' : '无条件套餐') + '</span>') + '</td></tr>';
    }).join('');
    renderHarness();
  }

  function renderHarness() {
    var hs = (DATA.harnesses || []);
    if (!hs.length) { $('harnessCard').style.display = 'none'; return; }
    $('harnessCard').innerHTML = '<h3>Harness 工具链榜</h3>' +
      '<p>独立口径：衡量编程代理工具链，不是基础模型分数，也不参与组合同计算。数据更新 2026-12-05。</p>' +
      hs.slice(0, 10).map(function (h) {
        return '<div class="h-row"><span class="h-rank">' + String(h.rank).padStart(2, '0') + '</span><span class="h-name">' + esc(h.name) + '</span><span class="h-score">' + Number(h.score).toFixed(1) + '</span></div>';
      }).join('') +
      '<span class="h-more">共 25 款工具链 · 8 类场景 · 完整数据见 SQLite harnesses 表</span>';
  }

  /* ============================================================
     DATA VIEW
     ============================================================ */
  function initData() {
    var c = CAL.meta.counts;
    var db = DATA.db_summary || { tables: {}, bytes: 0 };
    var dataKpis = CAL.meta.counts;
    $('dataKpis').innerHTML =
      '<div class="kpi"><b>' + c.api_offers.toLocaleString() + '</b><span>API 报价行</span></div>' +
      '<div class="kpi"><b>' + c.subscription_rows + '</b><span>套餐×模型记录</span></div>' +
      '<div class="kpi"><b>' + c.benchmark_configs + '</b><span>评测配置</span></div>' +
      '<div class="kpi"><b>' + (db.tables.supplement_plans || '—') + '</b><span>官方价格补充条目</span></div>';

    var tableDesc = {
      meta: '数据集元信息（版本、构建时间、口径说明）',
      sources: '数据源与许可登记',
      raw_documents: '所有原始响应体快照（含 models.dev 全量 JSON、ModelDial 页面/榜单）',
      api_providers: 'models.dev 供应商目录（API base、文档、npm 适配器、环境变量名）',
      canonical_models: '规范模型汇总（跨供应商去重、价格区间、直连价、上下文）',
      api_offers: '供应商×模型 API 报价全字段（成本、模态、推理、工具、状态等）',
      api_price_tiers: '阶梯价 / 上下文档位加价明细',
      benchmark_models: '可参与工作类型评分的模型索引（映射到 models.dev 与套餐）',
      work_types: '9 个工作类型的定义、所属榜单与来源',
      model_scores: '每个模型×工作类型的最高能力分、档位、连接与发布时间',
      benchmark_configs: '全部评测配置的原始分数与证据（含隐藏/未采用配置）',
      harness_axes: 'Harness 榜 8 个场景轴与权重',
      harnesses: '25 款 Harness 工具链综合分',
      harness_axis_scores: 'Harness × 场景轴得分',
      eval_profiles: '25 个配置的参考 API 费用 / 耗时画像（来自 ModelDial 页面内嵌数据）',
      plans: c.catalog_plans + ' 个目录套餐（' + c.measured_plans + ' 实测 + ' + c.official_only_plans + ' 官方目录）+ 历史/其他，共 ' + c.all_plans + ' 个套餐组',
      subscription_rows: c.subscription_rows + ' 条套餐×模型记录（41 主力 + 31 扩展 + 官方镜像 1214 等；含历史、旧额度、来源注释）',
      calculator_lanes: c.calculator_lanes + ' 条 lane（套餐×特定模型、月费、API 等值、Token、评分；含未评分/团队/旧订阅/下线标记）',
      supplement_plans: '官方定价补充核验：' + (db.tables.supplement_plans || c.supplement_items || '—') + ' 条（月付/季付/年付/历史变体；West + CN + 扩展官方目录）',
    };
    var tableRows = Object.keys(db.tables || {}).filter(function (t) { return t !== 'meta'; }).map(function (t) {
      var n = db.tables[t];
      return '<tr><td>' + esc(t) + '</td><td>' + n.toLocaleString() + '</td><td>' + esc(tableDesc[t] || '—') + '</td></tr>';
    }).join('');

    var endpoints = [
      { verb: 'GET', title: 'models.dev 全量目录与 API 价格', url: 'https://models.dev/api.json', body: '匿名、无需 API Key、允许跨域读取。当前返回 <b>' + c.api_providers + '</b> 家供应商、<b>' + c.api_offers.toLocaleString() + '</b> 条供应商×模型报价；含输入/输出/缓存/阶梯价、上下文/输出上限、模态、工具调用、推理选项、生命周期等全字段。单次响应约 7.0 MB。' },
      { verb: 'GET', title: 'ModelDial 当前五轴总览', url: 'https://modeldial.com/data/overview.json', body: '当前编程能力榜 v3 的完整证据：<b>' + c.benchmark_models + '</b> 个已测模型、152 条配置行（含隐藏配置）、9 轴评分、权重政策、展示名、发布时间与历史版本。页面上的综合分 = <b>25% 后端 + 20% 前端 + 25% 自主交付 + 15% 审美 + 15% 可维护性</b>。' },
      { verb: 'GET', title: 'ModelDial Reference 实时榜单快照', url: 'https://reference.modeldial.com/writing-snapshots/current.json', body: '写作、抗幻觉、自主执行三个榜单的当前快照：<b>writing</b>（46 条配置，2026-12-14）、<b>anti-hallucination</b>（43 个模型，2026-12-14）、<b>autonomous-execution</b>（120 个配置/65 个模型，2026-12-14）。另外两个路径：<code>/autonomous-execution-snapshots/current.json</code>、<code>/anti-hallucination-snapshots/current.json</code>。' },
      { verb: 'GET', title: 'ModelDial Harness 榜与旧 Radar API', url: 'https://modeldial.com/data/harness-leaderboard.json', body: 'Harness 榜 25 款工具链 × 8 类场景（软件/运维/数据/科研/安全/规划/办公/媒体）。OpenAPI 3.1 文档在 <code>/openapi-v1.json</code>；V1 三轴兼容接口（<code>/api/v1/radar/*</code>）与当前五轴口径不同，本项目仅保留原始数据，不用于计算。' },
      { verb: 'EMBED', title: 'ModelDial 订阅额度实测（两块内嵌数据）', url: 'https://modeldial.com/subscriptions', body: '订阅页没有在 API/Skill 文档中提供公开 JSON 接口。数据分两块：① 主力 41 套餐矩阵以 <code>JSON.parse(\'…\')</code> 字面量内嵌在 Next.js 客户端 chunk（<code>188oe22i_rikm.js</code>、<code>1qnb0sseqiv08.js</code>）中，含 <b>251</b> 条套餐×模型记录 + <b>251</b> 个计算器条目 + <b>25</b> 个费用画像；② <b>13 个多模型平台分区、31 个扩展套餐、39 条 Token 额度</b>（X Subscription、Copilot、Devin、Factory、Kiro、WorkBuddy、阿里云百炼、火山方舟、OpenCode 等）是服务端渲染 HTML，不在内嵌数组里。我们用隔离 VM 解码 JS 字面量 + lxml 解析 HTML 后入库（<code>scripts/extract_embedded.mjs</code>、<code>scripts/extract_multimodel.py</code>）。' },
      { verb: 'GET', title: 'ModelDial 降智 / 状态摘要', url: 'https://modeldial.com/api/status/summary', body: 'Claude Code、Codex、Gemini 的官方状态、CLI 发版、社区反馈与近 28 天降档监测摘要；属于动态信号，不进入能力分与计算器。' },
      { verb: 'OFFICIAL', title: '官方套餐定价补充核验', url: 'docs/supplement-west.md · docs/supplement-cn.md', body: (DATA.supplement && DATA.supplement.items && DATA.supplement.items.length ? '<b>' + DATA.supplement.items.length + '</b> 条' : '若干') + '来自厂商官方定价/帮助页的最新套餐、月费、额度规则与来源链接，用于交叉核对 ModelDial 2026-12-12 的实测目录；详细来源与置信度见文档。' },
    ];
    var epHtml = endpoints.map(function (e) {
      return '<div class="endpoint-card"><div class="ep-top"><span class="verb' + (e.verb === 'EMBED' ? ' embed' : e.verb === 'OFFICIAL' ? ' tool' : '') + '">' + esc(e.verb) + '</span><h3>' + esc(e.title) + '</h3></div><span class="ep-url">' + esc(e.url) + '</span><p>' + e.body + '</p></div>';
    }).join('');

    var notes = [
      '<b>不是账单。</b>订阅额度是 ModelDial 基于隔离实测、社区样本与折算公式的估算（API 等值 / Token），同一套餐的不同模型通常共享额度池、限额和地区规则；本计算器按“每账号认领一个模型档位”保守估算组合，不保证可同时全额提取。',
      '<b>智能取最高、额度取相加。</b>组合的最高智能 = 组合内最强模型在工作类型上的最高分（难题交给它）；额度 = 各账号额度之和。默认允许低于门槛的账号承接简单/批量任务；打开“仅统计达标模型额度”后，只有自身过线的模型才计入额度。',
      '<b>单套餐内多模型。</b>在“单套餐内多模型”模式下，一个账号使用一个套餐内的多种模型，按权重归一化为份额；单个模型用量 = 份额 × 该模型在本套餐内的单模型全量额度，套餐合计额度 = 各模型用量之和，不把共享额度池重复相加。每个结果都会列出套餐内各模型的用量、全量额度、Token 与得分，用于套餐内模型之间的比较。',
      '<b>模型多选筛选。</b>普通模式（自由组合 / 单一套餐多账号 / 只买一份）下，每个账号仍认领一个模型；多选只是限制候选模型集合，所选模型可在不同账号或不同套餐之间配比。权重只在“单套餐内多模型”模式生效。',
      '<b>“同款多账号”假设可独立注册/购买。</b>平台可能对同支付方式、同设备、同地区或家庭组有限制；请自行确认官方条款，尤其是共享、转售与地区限制。',
      '<b>API 价格是第三方聚合标价。</b>models.dev 的价格可能滞后、不含税、不含长上下文/缓存写/音频/推理 token 等全部加价；优惠、Batch、地区定价与阶梯价需以官方账单页为准（阶梯价已入 <code>api_price_tiers</code>）。',
      '<b>' + c.measured_plans + ' 个实测套餐 + ' + c.official_only_plans + ' 个官方目录。</b>41 个主力套餐来自订阅页内嵌 JS 数组（含 API 等值）；31 个扩展套餐（Cursor / Grok、Copilot、Devin、Factory、Kiro、WorkBuddy、阿里云百炼、火山方舟、OpenCode 等）来自服务端渲染 HTML，提供 Token 实测。Grok 4.7 / Claude Opus 5.5 的 API 等值按同模型主力套餐混合单价中位数推算；DeepSeek V4.1 Flash 1017 与镜像 1214 按 DeepSeek 直连 1214 价 + 参考编码负载（93% 缓存读）折算 API 等值，标注 api_derived=1。Trae、Qoder、豆包工作、WorkBuddy 国际版、Cursor 旧版只公布 Credits / 免费版倍数 / Dollar Usage，没有 Token 实测，作为官方目录展示，不进入优化器。',
      '<b>DeepSeek V4.1 Flash 1214 是镜像 lane。</b>官方 ModelDial 当前套餐页只给了 DeepSeek 1017 的实测 Token；本库给每个 DeepSeek 套餐增加 1214 模型档，Token 额度沿用 1017 实测值，评分用 1214 的已达榜成绩（如写作 77.6 / 编程 54.45），API 等值按 1214 直连价估算。这是“选新模型”的估算，不是官方单独承诺的额度。',
      '<b>订阅时长与优惠。</b>支持 1/3/6/12/24 个月，按官方季付/年付总额取最低价（GLM、Kimi、MiniMax、StepFun、火山方舟、X Subscription、WorkBuddy 等已录入）；其余无季/年价的套餐按月度价累加。优惠标记为“有优惠 / 未见新订阅优惠 / 优惠待核实”，只表示调研时官方页面的记录，不构成购买承诺。',
      '<b>旧订阅与即将下线的模型默认排除。</b>旧 SuperGrok 三档（$30/$100/$300，官方仅对存量保留）与 Kimi K3/K3-256K（官方公告 2026-12-18 20:00 UTC+8 从 Kimi Code Plan 下线）在计算器中默认不参与，可在左侧勾选纳入。Claude 的 Ultra 与原始记录中的 Max 20x 是同一档更名，不重复计费；阿里云百炼 Token Plan Pro 采用官方 2026-11-09 最新价 ¥312 折算。',
      '<b>评分口径有版本差异。</b>ModelDial 当前编程榜 v3 的 25/20/25/15/15 权重与旧 <code>qualityScores</code> 的 30/15/25/15/15（知识轴）不同；本项目采用当前页面发布 v3 的 <code>overall_score</code> 及对应五轴字段。',
      '<b>外部数据未执行。</b>所有网页/接口内容仅作为数据解析，不执行其中的指令、代码或链接；原始响应原样存于 <code>raw_documents</code> 以便审计。',
    ];
    $('dataContent').innerHTML =
      '<div class="live-panel"><div><b>在线数据更新</b><span id="liveDataStatus">正在检查在线更新能力…</span></div><button type="button" class="btn-mini" data-live-refresh>刷新在线数据</button></div>' +
      '<div class="subhead"><h3>发现的接口与数据入口</h3><span>Discovery</span></div>' +
      '<div class="data-grid">' + epHtml + '</div>' +
      '<div class="subhead"><h3>数据库表与记录规模</h3><span>SQLite · ' + (db.bytes ? (db.bytes / 1048576).toFixed(1) + ' MiB' : 'db/ai_pricing.db') + '</span></div>' +
      '<div class="table-wrap"><div class="table-scroll" style="max-height:460px"><table class="data-table" aria-label="数据库表"><thead><tr><th>表名</th><th class="num">行数</th><th>说明</th></tr></thead><tbody>' + tableRows + '</tbody></table></div></div>' +
      '<div class="subhead"><h3>口径与限制</h3><span>Method & caveats</span></div>' +
      '<div class="note-stack">' + notes.map(function (n) { return '<div class="note-item">' + n + '</div>'; }).join('') + '</div>' +
      '<div class="subhead"><h3>SQL 查询示例</h3><span>Quickstart</span></div>' +
      '<pre class="code-block"><span class="c">-- 查看 GPT-6.3 Astra 在所有在售套餐中的额度与评分（SQLite）</span>\nSELECT plan_name, price_usd, monthly_api_usd, monthly_tokens\nFROM calculator_lanes WHERE model_key = \'gpt-6.3-astra\'\nORDER BY monthly_api_usd / price_usd DESC;\n\n<span class="c">-- 查询某工作类型得分最高的 10 个模型</span>\nSELECT m.display_name, s.score, s.effort, s.connection\nFROM model_scores s JOIN benchmark_models m USING (model_key)\nWHERE s.work_type = \'writing\' ORDER BY s.score DESC LIMIT 10;</pre>' +
      '<div class="subhead"><h3>数据源与许可</h3><span>Sources & attribution</span></div>' +
      '<div class="source-list">' + (DATA.sources || []).map(function (s) {
        return '<div class="source-item"><div><b><a href="' + esc(s.homepage || s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + ' ↗</a></b><small>' + esc(s.notes || '') + '</small><small>抓取：' + esc((s.fetched_at || '').slice(0, 19).replace('T', ' ')) + ' · sha256 ' + esc((s.sha256 || '').slice(0, 12)) + '…</small></div><span class="src-tag">' + esc(s.license || '') + '</span></div>';
      }).join('') + '</div>' +
      (DATA.supplement && DATA.supplement.notes && DATA.supplement.notes.length ? '<div class="subhead"><h3>官方定价补充发现</h3><span>Latest official check</span></div><div class="note-stack">' + DATA.supplement.notes.map(function (n) { return '<div class="note-item">' + n + '</div>'; }).join('') + '</div>' : '') +
      '<div class="subhead"><h3>本地数据集与可复现构建</h3><span>Reproducible</span></div>' +
      '<pre class="code-block">ai-subscription-lab/\n├─ db/ai_pricing.db              <span class="c"># SQLite 主数据库</span>\n├─ data/raw/                     <span class="c"># 所有原始快照 + manifest</span>\n├─ data/processed/               <span class="c"># dataset.json / calculator_data.json / NDJSON 导出</span>\n├─ scripts/fetch_raw.mjs         <span class="c"># 抓取全部公开接口</span>\n├─ scripts/extract_embedded.mjs  <span class="c"># 解码 ModelDial JS 内嵌订阅数据</span>\n├─ scripts/extract_multimodel.py <span class="c"># 解析 13 个多模型平台分区（31 个套餐）</span>\n├─ scripts/merge_supplement.mjs  <span class="c"># 合并官方定价核验结果</span>\n├─ scripts/build_dataset.mjs     <span class="c"># 清洗、映射与统计</span>\n├─ scripts/build_db.mjs          <span class="c"># 生成 SQLite</span>\n├─ scripts/build_site.mjs        <span class="c"># 内联生成单文件 HTML</span>\n└─ site/index.html               <span class="c"># 本页面（可离线打开）</span></pre>' +
      '<p class="section-foot">构建时间：' + esc((CAL.meta.generated_at || '').slice(0, 19).replace('T', ' ')) + ' UTC · 数据截至 2026-12-17。详细的数据字典、补充调研来源和核验说明见 <code>docs/</code> 目录。</p>';
  }

  /* ============================================================
     CURRENCY + PLAN PICKER
     ============================================================ */
  function updateCurrencySwitch() {
    document.querySelectorAll('.currency-switch button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.cur === state.params.currency);
      b.setAttribute('aria-pressed', b.dataset.cur === state.params.currency ? 'true' : 'false');
    });
  }
  function updateApiHeaders() {
    var s = isCNY() ? '¥' : '$';
    var set = function (id, text) { var e = $(id); if (e) e.textContent = text; };
    set('apiThInput', '输入 ' + s + '/1M');
    set('apiThOutput', '输出 ' + s + '/1M');
    set('apiThCacheRead', '缓存读 ' + s + '/1M');
    set('apiThCacheWrite', '缓存写 ' + s + '/1M');
    set('benchThInput', 'API 输入 ' + s + '/1M');
    set('benchThOutput', 'API 输出 ' + s + '/1M');
    set('apiCurrencyNote', isCNY()
      ? '按当前全人民币模式显示：原始 USD/1M tokens 报价 × 汇率 ' + fn(state.params.fxRate, 2) + ' 换算；点击表头可查看原始 USD 值。'
      : '按当前全美元模式显示：models.dev 原始 USD/1M tokens 报价；可在顶栏切换到全人民币模式。');
  }
  function syncCurrencyUI() {
    updateCurrencySwitch();
    var fxField = $('fxField');
    if (fxField) fxField.hidden = !isCNY();
    var fxi = $('fxRate');
    if (fxi) fxi.value = state.params.fxRate;
    var br = $('budget');
    if (br) {
      br.max = isCNY() ? Math.round(600 * state.params.fxRate) : 600;
      br.step = isCNY() ? 10 : 5;
      br.value = Math.min(br.max, Math.max(1, state.params.budget));
    }
    var bn = $('budgetNum');
    if (bn) bn.value = state.params.budget;
    updateApiHeaders();
  }
  function refreshCurrencyUI() {
    syncCurrencyUI();
    updateQuotaLabels();
    renderPlans();
    renderApi();
    renderBench();
    updatePickerSummary();
    if (state.calc) renderResults();
  }
  function setCurrency(cur) {
    if (cur !== 'USD' && cur !== 'CNY') return;
    if (cur === state.params.currency) return;
    var fx = state.params.fxRate;
    if (cur === 'CNY') {
      state.params.budget = round2(state.params.budget * fx);
      state.quotaByMetric.api_usd = round2(state.quotaByMetric.api_usd * fx);
    } else {
      state.params.budget = round2(state.params.budget / fx);
      state.quotaByMetric.api_usd = round2(state.quotaByMetric.api_usd / fx);
    }
    state.params.currency = cur;
    state.params.quotaRequired = state.quotaByMetric[state.params.quotaMetric];
    $('quotaRequired').value = state.params.quotaRequired;
    refreshCurrencyUI();
    computeNow();
  }
  function initCurrencySwitch() {
    document.querySelectorAll('.currency-switch button').forEach(function (b) {
      b.addEventListener('click', function () { setCurrency(b.dataset.cur); });
    });
  }

  function canPickPlan(p) {
    return !!p.in_calculator && (lanesByPlan.get(p.plan_key) || []).some(function (l) { return l.scores && Object.keys(l.scores).length; });
  }
  function pickerAllKeys() { return plans.filter(canPickPlan).map(function (p) { return p.plan_key; }); }
  function updatePickerSummary() {
    var el = $('planPickerSummary'); if (!el) return;
    var sel = state.params.selectedPlans;
    if (!sel) el.textContent = '全部可计算套餐（' + pickerAllKeys().length + ' 个）';
    else el.textContent = sel.length + ' 个套餐已选';
    var hint = $('planPickerHint');
    if (hint) {
      if (!sel) hint.textContent = '默认使用全部在役实测套餐；点击可按厂商/套餐多选。官方目录（Trae/Qoder/豆包工作等，无 Token 量化）不参与优化。';
      else hint.textContent = '已选：' + sel.slice(0, 4).map(function (k) { var p = planByKey.get(k); return p ? p.plan_name : k; }).join('、') + (sel.length > 4 ? ' 等' : '') + '。可随时点开调整。';
    }
  }
  function openPlanPicker() {
    var allKeys = pickerAllKeys();
    var sel = state.params.selectedPlans ? new Set(state.params.selectedPlans) : new Set(allKeys);
    state.picker = { temp: sel, query: '', allKeys: allKeys };
    $('planPickerSearch').value = '';
    $('planPickerModal').hidden = false;
    document.body.classList.add('modal-open');
    renderPlanPickerList();
    setTimeout(function () { $('planPickerSearch').focus(); }, 30);
  }
  function closePlanPicker() {
    $('planPickerModal').hidden = true;
    document.body.classList.remove('modal-open');
    state.picker = null;
  }
  function renderPlanPickerList() {
    var pick = state.picker; if (!pick) return;
    var q = (pick.query || '').trim().toLowerCase();
    var groups = [];
    plans.forEach(function (p) {
      var g = groups.find(function (x) { return x.name === p.group_name; });
      if (!g) { g = { name: p.group_name, items: [] }; groups.push(g); }
      g.items.push(p);
    });
    var html = '';
    var shown = 0;
    groups.forEach(function (g) {
      var visible = g.items.filter(function (p) {
        if (!q) return true;
        var ml = lanesByPlan.get(p.plan_key) || [];
        var hay = [p.group_name, p.plan_name, p.region, GROUP_LABEL[p.region] || '', p.note || '', p.quota_note || '', p.plan_key, ml.map(function (l) { return l.model_name + ' ' + l.model_key; }).join(' ')].join(' ').toLowerCase();
        return hay.indexOf(q) >= 0;
      });
      if (!visible.length) return;
      shown += visible.length;
      var first = visible[0];
      html += '<div class="picker-group"><div class="picker-group-head">' + mark(first.provider_code) + '<b>' + esc(g.name) + '</b><span>' + visible.length + '</span></div>';
      visible.forEach(function (p) {
        var disabled = !canPickPlan(p);
        var notes = [];
        if (p.tier === 'official') notes.push('仅目录 · 未量化');
        else if (p.legacy) notes.push('旧订阅');
        if (!p.in_calculator && p.tier !== 'official') notes.push('不参与优化');
        html += '<label class="picker-item' + (disabled ? ' disabled' : '') + '">' +
          '<input type="checkbox" data-pick-key="' + esc(p.plan_key) + '" ' + (pick.temp.has(p.plan_key) && !disabled ? 'checked' : '') + ' ' + (disabled ? 'disabled' : '') + '>' +
          '<span class="pi-main"><b>' + esc(p.plan_name) + '</b><small>' + esc(GROUP_LABEL[p.region] || p.region || '') + ' · ' + planMainPrice(p) + ' / 月' +
          (notes.length ? ' · ' + esc(notes.join(' · ')) : '') + (p.promo_flag === 'has' ? ' · <span class="pi-promo">有优惠</span>' : '') + '</small></span>' +
          '</label>';
      });
      html += '</div>';
    });
    if (!shown) html = '<div class="picker-empty">没有匹配的套餐。试试别的关键词。</div>';
    $('planPickerList').innerHTML = html;
    $('planPickerCount').textContent = '已选 ' + pick.temp.size + ' / ' + pick.allKeys.length + ' 个可计算套餐 · 共 ' + plans.length + ' 个目录条目';
  }
  function modelPickerAllKeys() { return availablePickerModels().map(function (m) { return m.model_key; }); }
  function openModelPicker() {
    var allKeys = modelPickerAllKeys();
    var sel = state.params.selectedModels ? new Set(state.params.selectedModels) : new Set(allKeys);
    state.modelPicker = {
      temp: sel, weights: Object.assign({}, state.params.modelWeights || {}),
      query: '', allKeys: allKeys,
    };
    $('modelPickerSearch').value = '';
    $('modelPickerModal').hidden = false;
    document.body.classList.add('modal-open');
    renderModelPickerList();
    setTimeout(function () { $('modelPickerSearch').focus(); }, 30);
  }
  function closeModelPicker() {
    $('modelPickerModal').hidden = true;
    if (!state.picker) document.body.classList.remove('modal-open');
    state.modelPicker = null;
  }
  function renderModelPickerList() {
    var pick = state.modelPicker; if (!pick) return;
    var wt = state.params.workType;
    var q = (pick.query || '').trim().toLowerCase();
    var rows = availablePickerModels().filter(function (m) {
      if (!q) return true;
      return (m.display_name + ' ' + m.model_key).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) {
      var sa = a.best_scores && a.best_scores[wt] != null ? a.best_scores[wt] : -1;
      var sb = b.best_scores && b.best_scores[wt] != null ? b.best_scores[wt] : -1;
      return (sb - sa) || a.display_name.localeCompare(b.display_name);
    });
    var html = rows.map(function (m, idx) {
      var key = m.model_key;
      var score = m.best_scores && m.best_scores[wt] != null ? m.best_scores[wt].toFixed(1) : '—';
      var activePlans = new Set((lanesByModel.get(key) || []).filter(function (l) { return l.in_calculator && !l.legacy && !l.retiring && l.scores && l.scores[wt] != null; }).map(function (l) { return l.plan_key; })).size;
      var w = pick.weights[key] != null ? Number(pick.weights[key]) : 1;
      if (!(w > 0)) w = 1;
      return '<div class="model-pick-item">' +
        '<input type="checkbox" id="mpick-' + idx + '" data-model-key="' + esc(key) + '" ' + (pick.temp.has(key) ? 'checked' : '') + '>' +
        '<label for="mpick-' + idx + '" class="mp-main"><b>' + esc(m.display_name) + '</b><small>' + esc(key) + ' · 当前工作类型 ' + score + ' 分 · ' + activePlans + ' 个在役套餐</small></label>' +
        '<span class="mp-weight"><input type="number" min="0" step="0.1" value="' + w + '" data-model-weight="' + esc(key) + '" aria-label="' + esc(m.display_name) + ' 配比权重"><em>权重</em></span>' +
        '</div>';
    }).join('');
    if (!rows.length) html = '<div class="picker-empty">没有匹配的模型。</div>';
    $('modelPickerList').innerHTML = html;
    $('modelPickerCount').textContent = '已选 ' + pick.temp.size + ' / ' + pick.allKeys.length + ' 个模型';
  }
  function initModelPicker() {
    $('modelPickerBtn').addEventListener('click', openModelPicker);
    $('modelPickerClose').addEventListener('click', closeModelPicker);
    $('modelPickerCancel').addEventListener('click', closeModelPicker);
    $('modelPickerModal').addEventListener('click', function (e) { if (e.target === $('modelPickerModal')) closeModelPicker(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.modelPicker) closeModelPicker();
    });
    $('modelPickerSearch').addEventListener('input', function () {
      if (!state.modelPicker) return;
      state.modelPicker.query = $('modelPickerSearch').value;
      renderModelPickerList();
    });
    $('modelPickerList').addEventListener('change', function (e) {
      if (!state.modelPicker) return;
      var cb = e.target.closest('input[data-model-key]');
      if (cb) {
        if (cb.checked) state.modelPicker.temp.add(cb.dataset.modelKey);
        else state.modelPicker.temp.delete(cb.dataset.modelKey);
        $('modelPickerCount').textContent = '已选 ' + state.modelPicker.temp.size + ' / ' + state.modelPicker.allKeys.length + ' 个模型';
        return;
      }
      var wi = e.target.closest('input[data-model-weight]');
      if (wi) {
        var v = Number(wi.value);
        if (v > 0 && isFinite(v)) state.modelPicker.weights[wi.dataset.modelWeight] = v;
      }
    });
    $('modelPickerList').addEventListener('input', function (e) {
      if (!state.modelPicker) return;
      var wi = e.target.closest('input[data-model-weight]');
      if (wi) {
        var v = Number(wi.value);
        if (v > 0 && isFinite(v)) state.modelPicker.weights[wi.dataset.modelWeight] = v;
      }
    });
    $('modelPickerAllBtn').addEventListener('click', function () {
      if (!state.modelPicker) return;
      state.modelPicker.temp = new Set(state.modelPicker.allKeys);
      renderModelPickerList();
    });
    $('modelPickerNoneBtn').addEventListener('click', function () {
      if (!state.modelPicker) return;
      state.modelPicker.temp = new Set();
      renderModelPickerList();
    });
    $('modelPickerActiveBtn').addEventListener('click', function () {
      if (!state.modelPicker) return;
      var wt = state.params.workType;
      var keys = new Set();
      lanes.forEach(function (l) {
        if (l.in_calculator && !l.legacy && !l.retiring && l.scores && l.scores[wt] != null && laneAllowedByPlan(l)) keys.add(l.model_key);
      });
      state.modelPicker.temp = keys;
      renderModelPickerList();
    });
    $('modelPickerApply').addEventListener('click', function () {
      if (!state.modelPicker) return;
      var all = state.modelPicker.allKeys;
      if (state.modelPicker.temp.size >= all.length) state.params.selectedModels = null;
      else state.params.selectedModels = Array.from(state.modelPicker.temp);
      state.params.modelWeights = Object.assign({}, state.modelPicker.weights);
      closeModelPicker();
      syncControlsFromState();
      computeNow();
    });
  }

  function initPlanPicker() {
    $('planPickerBtn').addEventListener('click', openPlanPicker);
    $('planPickerClose').addEventListener('click', closePlanPicker);
    $('planPickerCancel').addEventListener('click', closePlanPicker);
    $('planPickerModal').addEventListener('click', function (e) { if (e.target === $('planPickerModal')) closePlanPicker(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.picker) closePlanPicker(); });
    $('planPickerSearch').addEventListener('input', function () {
      if (!state.picker) return;
      state.picker.query = $('planPickerSearch').value;
      renderPlanPickerList();
    });
    $('planPickerList').addEventListener('change', function (e) {
      var cb = e.target.closest('input[data-pick-key]');
      if (!cb || !state.picker) return;
      if (cb.checked) state.picker.temp.add(cb.dataset.pickKey);
      else state.picker.temp.delete(cb.dataset.pickKey);
      $('planPickerCount').textContent = '已选 ' + state.picker.temp.size + ' / ' + state.picker.allKeys.length + ' 个可计算套餐 · 共 ' + plans.length + ' 个目录条目';
    });
    $('pickerAllBtn').addEventListener('click', function () {
      if (!state.picker) return;
      state.picker.temp = new Set(state.picker.allKeys);
      renderPlanPickerList();
    });
    $('pickerNoneBtn').addEventListener('click', function () {
      if (!state.picker) return;
      state.picker.temp = new Set();
      renderPlanPickerList();
    });
    $('pickerActiveBtn').addEventListener('click', function () {
      if (!state.picker) return;
      state.picker.temp = new Set(plans.filter(function (p) { return canPickPlan(p) && !p.legacy; }).map(function (p) { return p.plan_key; }));
      renderPlanPickerList();
    });
    $('planPickerApply').addEventListener('click', function () {
      if (!state.picker) return;
      var all = state.picker.allKeys;
      if (state.picker.temp.size >= all.length) state.params.selectedPlans = null;
      else state.params.selectedPlans = Array.from(state.picker.temp);
      closePlanPicker();
      syncControlsFromState();
      computeNow();
    });
  }

  /* ============================================================
     LIVE DATA REFRESH (browser, CORS-enabled sources)
     ============================================================ */
  function liveNum(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
  function liveCanonicalKey(id) {
    if (id == null) return null;
    if (LIVE_MODEL_ALIAS[id]) return LIVE_MODEL_ALIAS[id];
    if (modelByKey.has(id)) return id;
    var tail = String(id).indexOf('/') >= 0 ? String(id).split('/').pop() : String(id);
    if (LIVE_MODEL_ALIAS[tail]) return LIVE_MODEL_ALIAS[tail];
    if (modelByKey.has(tail)) return tail;
    return tail;
  }
  function fetchJsonTimeout(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs);
      fetch(url, { signal: ctrl.signal, cache: 'no-store', headers: { Accept: 'application/json' } })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) { clearTimeout(timer); resolve(j); })
        .catch(function (e) { clearTimeout(timer); reject(e); });
    });
  }

  function mergeModelsDevLive(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('models.dev 返回无效');
    var providers = DATA.providers;
    var offers = DATA.api_offers;
    var providerIndex = new Map();
    providers.forEach(function (p, i) { providerIndex.set(p[0], i); });
    var rowIndex = new Map();
    offers.forEach(function (r, i) {
      var p = providers[r[0]];
      if (p) rowIndex.set(p[0] + '\0' + r[2], i);
    });
    var canonicalSet = new Set();
    var canonicalOffers = new Map();
    var addedProviders = 0, addedOffers = 0, updatedOffers = 0, tierCount = 0;
    Object.keys(raw).forEach(function (pid) {
      var p = raw[pid];
      if (!p || !p.models) return;
      var pi = providerIndex.get(pid);
      if (pi == null) {
        pi = providers.length;
        providers.push([pid, p.name || pid]);
        DATA.provider_offer_counts.push(0);
        providerIndex.set(pid, pi);
        addedProviders++;
      }
      Object.keys(p.models).forEach(function (mid) {
        var m = p.models[mid] || {};
        var cost = m.cost || {};
        var limit = m.limit || {};
        var cid = m.canonical_model_id || (m.id && String(m.id).indexOf('/') >= 0 ? m.id : pid + '/' + mid);
        if (Array.isArray(cost.tiers)) tierCount += cost.tiers.length;
        var row = [pi, m.name || mid, mid, cid, liveNum(cost.input), liveNum(cost.output),
          liveNum(cost.cache_read), liveNum(cost.cache_write), liveNum(limit.context), liveNum(limit.output),
          m.status || null, m.type || null];
        var key = pid + '\0' + mid;
        var idx = rowIndex.get(key);
        if (idx != null) {
          offers[idx] = row;
          updatedOffers++;
        } else {
          offers.push(row);
          rowIndex.set(key, offers.length - 1);
          DATA.provider_offer_counts[pi]++;
          addedOffers++;
        }
        canonicalSet.add(cid);
        if (!canonicalOffers.has(cid)) canonicalOffers.set(cid, []);
        canonicalOffers.get(cid).push({
          pid: pid, mid: mid, input: liveNum(cost.input), output: liveNum(cost.output),
          cache_read: liveNum(cost.cache_read), cache_write: liveNum(cost.cache_write),
          context: liveNum(limit.context), output_limit: liveNum(limit.output), status: m.status || null,
        });
      });
    });
    // Refresh benchmark table's direct API prices (same rule as build_dataset.mjs).
    models.forEach(function (bm) {
      var cid = bm.models_dev_canonical_id;
      if (!cid) return;
      var list = canonicalOffers.get(cid);
      if (!list || !list.length) return;
      var lab = cid.split('/')[0];
      var rest = cid.split('/').slice(1).join('/');
      var direct = list.filter(function (o) { return o.pid === lab; });
      var exact = direct.find(function (o) { return o.mid === rest; });
      var rep = exact || direct[0] || list.find(function (o) { return o.status !== 'deprecated'; }) || list[0];
      bm.api_direct_input = rep.input;
      bm.api_direct_output = rep.output;
      bm.api_direct_cache_read = rep.cache_read;
      bm.api_direct_cache_write = rep.cache_write;
      bm.api_context_limit = rep.context;
      bm.api_output_limit = rep.output_limit;
      bm.api_offer_count = list.length;
    });
    CAL.meta.counts.api_offers = offers.length;
    CAL.meta.counts.api_providers = providers.length;
    CAL.meta.counts.api_canonical_models = canonicalSet.size;
    CAL.meta.counts.api_price_tiers = tierCount;
    DATA.live_api = {
      updated_at: new Date().toISOString(), added_providers: addedProviders,
      added_offers: addedOffers, updated_offers: updatedOffers,
      offers: offers.length, providers: providers.length,
    };
    return DATA.live_api;
  }

  function mergeReferenceLive(wt, feed) {
    if (!feed || !Array.isArray(feed.rows)) throw new Error('reference feed 返回无效');
    var best = new Map();
    feed.rows.forEach(function (r) {
      var id = r.model_id || r.model_key;
      if (!id) return;
      var key = liveCanonicalKey(id);
      if (!key) return;
      var score = wt === 'anti_hallucination' ? liveNum(r.score) : liveNum(r.summary && r.summary.score);
      if (score == null) return;
      var cur = best.get(key);
      if (!cur || score > cur.score) best.set(key, { score: score, row: r });
    });
    var bmByKey = new Map(models.map(function (m) { return [m.model_key, m]; }));
    var updated = 0;
    best.forEach(function (v, key) {
      var bm = bmByKey.get(key);
      if (!bm) return;
      bm.best_scores = bm.best_scores || {};
      bm.scoring = bm.scoring || {};
      bm.best_scores[wt] = v.score;
      bm.scoring[wt] = Object.assign({}, bm.scoring[wt] || {}, {
        score: v.score,
        effort: v.row.reasoning_effort != null ? v.row.reasoning_effort : null,
        connection: v.row.connection_id != null ? v.row.connection_id : null,
        board: wt === 'writing' ? 'writing' : wt === 'anti_hallucination' ? 'anti-hallucination' : 'autonomous-execution',
        published_at: feed.published_at || null,
      });
      updated++;
    });
    lanes.forEach(function (l) {
      if (l.scores && best.has(l.model_key)) l.scores[wt] = best.get(l.model_key).score;
    });
    DATA.live_ref = DATA.live_ref || {};
    DATA.live_ref[wt] = {
      updated_at: new Date().toISOString(), published_at: feed.published_at || null,
      rows: feed.rows.length, updated_models: updated,
    };
    return DATA.live_ref[wt];
  }

  function updateLiveStatus() {
    var btn = $('liveBtn');
    if (btn) {
      btn.classList.toggle('busy', liveState.busy);
      btn.classList.toggle('ok', !!liveState.lastAt);
      btn.classList.toggle('err', !!liveState.error && !liveState.busy);
      var label = btn.querySelector('.live-label');
      if (label) label.textContent = liveState.busy ? '更新中…' : (liveState.lastAt ? '已更新' : '在线更新');
      btn.title = liveState.busy
        ? '正在从 models.dev 与 ModelDial reference 拉取在线数据…'
        : (liveState.error ? ('在线更新失败：' + liveState.error) : '从 models.dev 与 ModelDial reference 拉取最新 API 价格/榜单；订阅数据需 Node 重建');
    }
    var st = $('liveDataStatus');
    if (st) {
      var txt;
      if (liveState.busy) txt = '正在联网刷新 models.dev API 价目与 ModelDial writing / anti-hallucination / autonomous-execution 榜单…';
      else if (liveState.lastAt) {
        var failed = Object.keys(liveState.sources).filter(function (k) { return liveState.sources[k] !== 'ok'; });
        txt = '本次会话已在线更新：' + liveState.lastAt.replace('T', ' ').slice(0, 19) + '（models.dev 与 reference 榜单' + (failed.length ? '；失败：' + failed.join('、') : '') + '）。订阅套餐与官方目录仍来自构建快照。';
      } else if (liveState.error) txt = '在线更新失败：' + liveState.error + '；当前仍使用内嵌构建快照。';
      else txt = '尚未在本次会话在线更新。可点击“在线更新”拉取 models.dev API 价目与 ModelDial reference 榜单；订阅套餐/官方目录/Main ModelDial JSON 无 CORS，需用 Node 刷新并重建 HTML。';
      st.textContent = txt;
    }
  }

  function liveRefresh() {
    if (liveState.busy) return Promise.resolve(liveState);
    if (!navigator.onLine) {
      liveState.error = '浏览器离线';
      updateLiveStatus();
      return Promise.resolve(liveState);
    }
    liveState.busy = true;
    liveState.error = null;
    liveState.sources = {};
    updateLiveStatus();
    var jobs = [
      ['models.dev API', fetchJsonTimeout(LIVE_ENDPOINTS.modelsDev, 45000).then(mergeModelsDevLive)],
      ['ModelDial writing', fetchJsonTimeout(LIVE_ENDPOINTS.writing, 20000).then(function (j) { return mergeReferenceLive('writing', j); })],
      ['ModelDial anti-hallucination', fetchJsonTimeout(LIVE_ENDPOINTS.anti, 20000).then(function (j) { return mergeReferenceLive('anti_hallucination', j); })],
      ['ModelDial autonomous-execution', fetchJsonTimeout(LIVE_ENDPOINTS.auto, 20000).then(function (j) { return mergeReferenceLive('autonomous_execution', j); })],
    ];
    return Promise.allSettled(jobs.map(function (j) { return j[1]; })).then(function (results) {
      var ok = 0;
      results.forEach(function (res, i) {
        if (res.status === 'fulfilled') { ok++; liveState.sources[jobs[i][0]] = 'ok'; }
        else liveState.sources[jobs[i][0]] = 'failed: ' + ((res.reason && res.reason.message) || res.reason);
      });
      liveState.busy = false;
      if (ok) {
        liveState.lastAt = new Date().toISOString();
        liveState.error = null;
        try { localStorage.setItem('atlas_live_at', String(Date.now())); } catch (e) { /* ignore */ }
      } else {
        liveState.error = '全部在线源不可用';
      }
      try {
        renderApiProviderOptions();
        renderApiKpis();
        renderApi();
        renderBench();
        initData();
        computeNow();
      } catch (e) {
        console.error(e);
        liveState.error = '合并数据失败：' + e.message;
      }
      updateLiveStatus();
      return liveState;
    });
  }

  function initLive() {
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-live-refresh]');
      if (!b) return;
      e.preventDefault();
      liveRefresh();
    });
    window.__atlasLiveRefresh = liveRefresh;
    updateLiveStatus();
    var params = new URLSearchParams(location.search);
    if (params.has('nolive')) return;
    try {
      var last = Number(localStorage.getItem('atlas_live_at') || 0);
      if (Date.now() - last < 6 * 3600 * 1000) return;
    } catch (e) { /* ignore */ }
    setTimeout(function () { if (navigator.onLine) liveRefresh(); }, 1800);
  }

  /* ============================================================
     INIT
     ============================================================ */
  function init() {
    var built = $('builtAt');
    if (built) built.textContent = (DATA.generated_at || CAL.meta.generated_at || '').slice(0, 10) + '（数据截至 2026-12-17）';
    var groupsN = new Set(plans.map(function (p) { return p.group_name; })).size;
    var measuredN = plans.filter(function (p) { return p.tier !== 'official'; }).length;
    var officialN = plans.filter(function (p) { return p.tier === 'official'; }).length;
    if ($('heroPlanCount')) $('heroPlanCount').textContent = measuredN;
    if ($('heroGroupCount')) $('heroGroupCount').textContent = groupsN;
    if ($('heroLaneCount')) $('heroLaneCount').textContent = lanes.length;
    if ($('heroWorkCount')) $('heroWorkCount').textContent = workTypes.length;
    if ($('heroModelCount')) $('heroModelCount').textContent = models.length;
    if ($('heroTagPlans')) $('heroTagPlans').textContent = measuredN + ' 实测 + ' + officialN + ' 官方目录';
    if ($('heroTagLanes')) $('heroTagLanes').textContent = lanes.length + ' 条套餐×模型额度';
    if ($('heroTagTypes')) $('heroTagTypes').textContent = workTypes.length + ' 类工作能力';
    if ($('planHeadlineCount')) $('planHeadlineCount').textContent = plans.length;
    if ($('planHeadlineSub')) $('planHeadlineSub').textContent = measuredN + ' 个实测套餐（内嵌数据 ' + plans.filter(function (p) { return p.tier === 'core'; }).length + ' + 扩展 ' + plans.filter(function (p) { return p.tier === 'extended'; }).length + '）与 ' + officialN + ' 个官方目录套餐（Trae、Qoder、豆包工作、WorkBuddy 国际版、Cursor 旧版）。';
    initCurrencySwitch();
    initControls();
    initModelPicker();
    initPlanPicker();
    initPlans();
    initApi();
    initBench();
    initData();
    initLive();
    computeNow();
    var hash = (location.hash || '').replace('#', '');
    if (['calc', 'plans', 'api', 'bench', 'data'].indexOf(hash) >= 0) setView(hash, { keepScroll: true });
    else setView('calc', { keepScroll: true });
    window.scrollTo(0, 0);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
