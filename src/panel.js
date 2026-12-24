/* Daily calendar panel for Orca. Plain browser JS: no build step, no dependencies. */
;(() => {
  'use strict'

  const RANGE_DAYS = 190
  const DAY_MS = 86_400_000
  const PALETTE = ['#5b8def', '#9b6bff', '#14b8a6', '#f59e0b', '#ef6b6b', '#22a6f2', '#ec4899', '#84cc16']

  const LOCALE = (() => {
    try {
      if (typeof window !== 'undefined' && window.orca && typeof window.orca.locale === 'string' && window.orca.locale) {
        return window.orca.locale
      }
    } catch {
      /* ignore */
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.language) {
        return navigator.language
      }
    } catch {
      /* ignore */
    }
    return 'en'
  })()
  const LANG = /^zh/i.test(LOCALE) ? 'zh' : 'en'

  const MESSAGES = {
    zh: {
      pageTitle: '日历',
      brand: '每日日历',
      unknownModel: '未知模型',
      unknownAgent: '未知',
      unknownProject: '未知项目',
      unnamedSession: '未命名会话',
      unknownError: '未知错误',
      bridgeUnavailable: 'Orca 插件桥不可用',
      weekOfMonth: '第 {n} 周',
      monthDays: '{n} 天',
      activeDays: '{n} 天活跃',
      routineExtra: '（另 {n} 个定时/后台）',
      estimatedExtra: ' · 费用含估算',
      modeAll: '含缓存',
      modeBilled: '计费',
      modeAllTitle: '当前：输入+输出+缓存读写；点击切换为计费口径',
      modeBilledTitle: '当前：输入+输出（计费）；点击切换为含缓存口径',
      prevMonth: '上个月',
      nextMonth: '下个月',
      backToMonth: '回到本月',
      today: '今天',
      refreshTitle: '重新读取本机会话数据',
      refresh: '刷新',
      refreshing: '刷新中…',
      kpiWorkSessions: '工作会话',
      kpiTokens: 'Token（{mode}）',
      kpiTokensSub: '↑{input} ↓{output} · 缓存 {cache}',
      kpiCost: '费用{est}',
      costEstSuffix: '（含估算）',
      kpiCostSub: '日均 {value}',
      kpiCostHintUnknown: '{n} 个会话无费用明细',
      kpiCostHintEstimated: '含按官方价快照估算的部分',
      kpiActiveDays: '活跃天数',
      kpiActiveDaysSub: '共 {days} 天 · 上一月 {prev} 天',
      kpiBusiest: '最忙一天',
      kpiNoRecords: '还没有记录',
      calendarTitle: '月历',
      calendarHint: '点击任意一天看详情',
      legendLess: '少',
      legendMore: '多',
      legendMax: '单日最高 {n} token',
      dayTipTokens: '{tokens} token（{mode}）',
      dayTipBreakdown: '输入 {input} · 输出 {output} · 缓存 {cache}',
      monthBarsTitle: '每日 token',
      monthBarsEmpty: '这个月没有数据',
      monthBarsTip: '{tokens} token（{mode}）· {sessions}',
      monthBarsTipCost: ' · {cost}',
      detailTitle: '当天详情',
      detailLoadError: '加载详情失败：{error}',
      detailLoading: '正在加载详情…',
      detailNotFound: '未找到这条会话的详情',
      fieldSessionId: '会话 ID',
      fieldType: '类型',
      typeRoutine: '定时 / 后台',
      typeWork: '工作会话',
      fieldModel: '模型',
      fieldProject: '项目',
      fieldBranch: '分支',
      fieldTime: '时间',
      fieldMessages: '消息数',
      fieldApiCalls: 'API 调用',
      fieldToolCalls: '工具调用',
      fieldTokens: 'Token',
      fieldInput: '输入',
      fieldOutput: '输出',
      fieldCacheRead: '缓存读',
      fieldCacheWrite: '缓存写',
      fieldReasoning: '推理',
      fieldCost: '费用',
      noDetail: '无明细',
      costPriceSuffix: '（按官方价估算）',
      fieldNote: '说明',
      noteOrcaTotalOnly: '该会话来自 Orca 索引，只有总 token',
      fieldResume: '恢复命令',
      copy: '复制',
      copied: '已复制',
      copyFailed: '复制失败',
      routineChip: '后台',
      storyDigestTitle: '当天工作',
      storyDigestNote: '合并各 Agent 会话 · {n} 条',
      storySummaryTitle: 'AI 小结',
      storySummaryAll: '合并 Orca 各 Agent 会话生成',
      storySummaryHermes: '按 Hermes 会话生成',
      digestMore: '另有 {n} 个项目',
      pillInput: '输入',
      pillOutput: '输出',
      pillCache: '缓存',
      pillCost: '费用',
      pillCostEst: '费用（估算）',
      pillInputTitle: '输入 token',
      pillOutputTitle: '输出 token',
      pillCacheTitle: '缓存读写 token',
      pillCostTitle: '费用',
      breakdownMore: '另 {n} 条无明细',
      breakdownOnly: '{n} 条无明细',
      costNoteMore: '另 {n} 条无费用',
      costNoteOnly: '无费用明细',
      dayEmpty: '这一天没有会话记录',
      activeHoursTitle: '活跃时段',
      activeHoursHint: '近 {n} 天',
      activeHoursEmpty: '还没有会话',
      heatCellTip: '周{day} {hour}:00 · {n} 个会话',
      modelBreakdownTitle: '模型构成',
      modelBreakdownEmpty: '本月还没有模型用量',
      modelDonutCenter: '本月 token',
      otherLabel: '其他',
      agentBreakdownTitle: 'Agent 构成',
      agentEmpty: '本月没有会话',
      projectTopTitle: '项目 Top',
      projectEmpty: '本月没有项目记录',
      barRowTip: '{label} · {n} 个会话 · {tokens} token',
      halfYearTitle: '半年视图',
      halfYearHint: '点格子跳到那天',
      halfYearTipTokens: '{tokens} token（{mode}）',
      footerSourceVault: 'Orca 会话索引',
      footerSourceHermes: 'Hermes 状态库',
      footerSourceSummaries: '每日小结',
      footerReadFailed: '读取失败',
      footerNotFound: '未找到',
      footerNone: '无',
      footerUpdated: '更新于 {time}',
      footerSummaryGenerated: '（小结生成于 {time}）',
      footerMethods: '口径：长会话按 Orca 消息索引的每条消息时间拆分到实际活跃的每一天（Token / 费用按消息数比例分摊），其余按会话开始时间（本地时区）归入当天。Token「含缓存」= 输入 + 输出 + 缓存读写，「计费」= 输入 + 输出；没有逐项明细的 Orca 会话在两种口径下都按总 token 计。',
      footerSummaries: '每日摘要：Hermes 定时任务读取 Hermes 与 Orca 其它 Agent 的会话后生成 AI 小结（标注 all-agents），此时直接显示该小结；旧条目或不含其它 Agent 的小结只在 Hermes 会话为主的日期显示，其余日期按各 Agent 工作会话标题自动汇总。定时 / 后台会话（Hermes cron、Look around、Tidy-up）计入 Token 与费用，但不计入工作会话数和每日摘要。费用优先用真实或后端计价，缺失时按内置官方价快照估算（≈）。数据范围：最近 {days} 天。',
      refreshFailed: '刷新失败：{error}（显示上次数据）',
      emptyTitle: '还没有会话记录',
      emptyDesc: '近 {n} 天没有找到 Orca 会话索引或 Hermes 会话记录。',
      emptyHint: '开始一个会话，或者确认本机存在 Orca 的 ai-vault / Hermes 的 state.db 后再刷新。',
      loading: '正在读取会话数据…',
      errorTitle: '读取日历数据失败',
      retry: '重试',
      monthLoadError: '加载 {ym} 月数据失败：{error}',
      storySeparator: '；',
      monthLabel: '{month} 月',
      monthShortLabel: '{month}月',
      projectUnknownFallback: '未知项目'
    },
    en: {
      pageTitle: 'Calendar',
      brand: 'Daily Calendar',
      unknownModel: 'Unknown model',
      unknownAgent: 'Unknown',
      unknownProject: 'Unknown project',
      unnamedSession: 'Untitled session',
      unknownError: 'Unknown error',
      bridgeUnavailable: 'Orca plugin bridge unavailable',
      weekOfMonth: 'Week {n}',
      monthDays: '{n} days',
      activeDays: '{n} active days',
      routineExtra: ' (+{n} routine/background)',
      estimatedExtra: ' · cost includes estimates',
      modeAll: 'Incl. cache',
      modeBilled: 'Billed',
      modeAllTitle: 'Current: input + output + cache read/write; click to switch to billed tokens',
      modeBilledTitle: 'Current: input + output (billed); click to switch to all tokens',
      prevMonth: 'Previous month',
      nextMonth: 'Next month',
      backToMonth: 'Back to current month',
      today: 'Today',
      refreshTitle: 'Reload local session data',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      kpiWorkSessions: 'Work sessions',
      kpiTokens: 'Tokens ({mode})',
      kpiTokensSub: '↑{input} ↓{output} · cache {cache}',
      kpiCost: 'Cost{est}',
      costEstSuffix: ' (est.)',
      kpiCostSub: 'avg {value}/day',
      kpiCostHintUnknown: '{n} sessions without cost data',
      kpiCostHintEstimated: 'Includes values estimated from the built-in price snapshot',
      kpiActiveDays: 'Active days',
      kpiActiveDaysSub: 'of {days} days · {prev} last month',
      kpiBusiest: 'Busiest day',
      kpiNoRecords: 'No records yet',
      calendarTitle: 'Calendar',
      calendarHint: 'Click any day for details',
      legendLess: 'Low',
      legendMore: 'High',
      legendMax: 'Max day {n} tokens',
      dayTipTokens: '{tokens} tokens ({mode})',
      dayTipBreakdown: 'Input {input} · output {output} · cache {cache}',
      monthBarsTitle: 'Daily tokens',
      monthBarsEmpty: 'No data this month',
      monthBarsTip: '{tokens} tokens ({mode}) · {sessions}',
      monthBarsTipCost: ' · {cost}',
      detailTitle: 'Day details',
      detailLoadError: 'Failed to load details: {error}',
      detailLoading: 'Loading details…',
      detailNotFound: 'No details found for this session',
      fieldSessionId: 'Session ID',
      fieldType: 'Type',
      typeRoutine: 'Routine / background',
      typeWork: 'Work session',
      fieldModel: 'Model',
      fieldProject: 'Project',
      fieldBranch: 'Branch',
      fieldTime: 'Time',
      fieldMessages: 'Messages',
      fieldApiCalls: 'API calls',
      fieldToolCalls: 'Tool calls',
      fieldTokens: 'Tokens',
      fieldInput: 'Input',
      fieldOutput: 'Output',
      fieldCacheRead: 'Cache read',
      fieldCacheWrite: 'Cache write',
      fieldReasoning: 'Reasoning',
      fieldCost: 'Cost',
      noDetail: 'No data',
      costPriceSuffix: ' (est. from price snapshot)',
      fieldNote: 'Note',
      noteOrcaTotalOnly: 'From the Orca index; total tokens only',
      fieldResume: 'Resume command',
      copy: 'Copy',
      copied: 'Copied',
      copyFailed: 'Copy failed',
      routineChip: 'Routine',
      storyDigestTitle: "Day's work",
      storyDigestNote: 'All agents combined · {n}',
      storySummaryTitle: 'AI summary',
      storySummaryAll: "Generated from all Orca agents' sessions",
      storySummaryHermes: 'Generated from Hermes sessions',
      digestMore: '+{n} more projects',
      pillInput: 'Input',
      pillOutput: 'Output',
      pillCache: 'Cache',
      pillCost: 'Cost',
      pillCostEst: 'Cost (est.)',
      pillInputTitle: 'Input tokens',
      pillOutputTitle: 'Output tokens',
      pillCacheTitle: 'Cache read/write tokens',
      pillCostTitle: 'Cost',
      breakdownMore: '+{n} without breakdown',
      breakdownOnly: '{n} without breakdown',
      costNoteMore: '+{n} without cost data',
      costNoteOnly: 'No cost data',
      dayEmpty: 'No sessions on this day',
      activeHoursTitle: 'Active hours',
      activeHoursHint: 'Last {n} days',
      activeHoursEmpty: 'No sessions yet',
      heatCellTip: '{day} {hour}:00 · {n} sessions',
      modelBreakdownTitle: 'Models',
      modelBreakdownEmpty: 'No model usage this month',
      modelDonutCenter: 'This month',
      otherLabel: 'Other',
      agentBreakdownTitle: 'Agents',
      agentEmpty: 'No sessions this month',
      projectTopTitle: 'Top projects',
      projectEmpty: 'No projects this month',
      barRowTip: '{label} · {n} sessions · {tokens} tokens',
      halfYearTitle: '6-month view',
      halfYearHint: 'Click a cell to jump to that day',
      halfYearTipTokens: '{tokens} tokens ({mode})',
      footerSourceVault: 'Orca session index',
      footerSourceHermes: 'Hermes state DB',
      footerSourceSummaries: 'Daily summaries',
      footerReadFailed: 'read failed',
      footerNotFound: 'not found',
      footerNone: 'none',
      footerUpdated: 'Updated {time}',
      footerSummaryGenerated: ' (summaries generated {time})',
      footerMethods: 'Method: long sessions are split across the days they were active using message timestamps from Orca\'s session index (tokens and cost are prorated by message count); other sessions go to the day they started (local time). "All tokens" = input + output + cache read/write; "Billed" = input + output. Orca sessions without a breakdown use total tokens for both modes.',
      footerSummaries: 'Daily summaries: Hermes cron reads both Hermes and other Orca agents\' sessions and writes AI summaries (marked all-agents), which are shown directly; older Hermes-only summaries appear only on Hermes-only days, and other days fall back to a digest of work-session titles. Routine/background sessions (Hermes cron, Look around, Tidy-up) count toward tokens and cost but not work sessions or summaries. Costs prefer actual/backend values and otherwise use a built-in price snapshot (≈). Range: last {days} days.',
      refreshFailed: 'Refresh failed: {error} (showing previous data)',
      emptyTitle: 'No sessions yet',
      emptyDesc: 'No Orca session index or Hermes sessions were found in the last {n} days.',
      emptyHint: 'Start a session, or make sure Orca\'s ai-vault and Hermes\'s state.db exist on this machine, then refresh.',
      loading: 'Loading session data…',
      errorTitle: 'Failed to load calendar data',
      retry: 'Retry',
      monthLoadError: 'Failed to load data for {ym}: {error}',
      storySeparator: '; ',
      monthLabel: '{month}',
      monthShortLabel: '{month}',
      projectUnknownFallback: 'Unknown project'
    }
  }

  function t(key, vars) {
    const table = MESSAGES[LANG] || MESSAGES.en
    let value = table[key]
    if (value === undefined) {
      value = MESSAGES.en[key] !== undefined ? MESSAGES.en[key] : key
    }
    if (vars) {
      value = value.replace(/\{(\w+)\}/g, (_, name) => (vars[name] === undefined || vars[name] === null ? '' : String(vars[name])))
    }
    return value
  }

  function pluralEn(one, many, n) {
    return LANG === 'zh' ? many : n === 1 ? one : many
  }

  function workSessionsText(n) {
    return LANG === 'zh' ? `${n} 个工作会话` : `${n} ${pluralEn('work session', 'work sessions', n)}`
  }

  function sessionsText(n) {
    return LANG === 'zh' ? `${n} 个会话` : `${n} ${pluralEn('session', 'sessions', n)}`
  }

  function routineText(n) {
    return LANG === 'zh' ? `${n} 个定时/后台` : `${n} routine/background`
  }

  function apiCallsText(n) {
    return LANG === 'zh' ? `${n} 次 API 调用` : `${n} ${pluralEn('API call', 'API calls', n)}`
  }

  function apiShortText(n) {
    return LANG === 'zh' ? `${n} 次 API` : `${n} ${pluralEn('API call', 'API calls', n)}`
  }

  function toolsText(n) {
    return LANG === 'zh' ? `${n} 次工具` : `${n} ${pluralEn('tool', 'tools', n)}`
  }

  function toolsShortText(n) {
    return LANG === 'zh' ? `${n} 工具` : `${n} ${pluralEn('tool', 'tools', n)}`
  }

  function minutesText(n) {
    return LANG === 'zh' ? `${n} 分钟` : `${n} min`
  }

  function daysText(n) {
    return LANG === 'zh' ? `${n} 天` : `${n} ${pluralEn('day', 'days', n)}`
  }

  function rowsText(n) {
    return LANG === 'zh' ? `${n} 条` : `${n} ${pluralEn('entry', 'entries', n)}`
  }

  function itemsMoreText(n) {
    return LANG === 'zh' ? ` 等 ${n} 项` : ` (+${n} more)`
  }

  function moreSessionsText(n) {
    return LANG === 'zh' ? `+${n} 个会话` : `+${n} ${pluralEn('session', 'sessions', n)}`
  }

  const WEEKDAYS = LANG === 'zh' ? ['一', '二', '三', '四', '五', '六', '日'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const WEEKDAYS_NARROW = LANG === 'zh' ? WEEKDAYS : ['M', 'T', 'W', 'T', 'F', 'S', 'S']
  const MONTH_SHORT = new Intl.DateTimeFormat(LANG === 'zh' ? 'zh-CN' : 'en-US', { month: 'short' })
  const MONTH_LONG = new Intl.DateTimeFormat(LANG === 'zh' ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'long' })

  function monthShortName(monthIndex) {
    const date = new Date(2020, monthIndex, 1)
    if (LANG === 'zh') {
      return t('monthShortLabel', { month: monthIndex + 1 })
    }
    return MONTH_SHORT.format(date)
  }

  function monthLongName(monthIndex) {
    if (LANG === 'zh') {
      return t('monthLabel', { month: monthIndex + 1 })
    }
    return MONTH_SHORT.format(new Date(2020, monthIndex, 1))
  }

  function monthTitle(year, monthIndex) {
    if (LANG === 'zh') {
      return `${year} 年 ${monthIndex + 1} 月`
    }
    return MONTH_LONG.format(new Date(year, monthIndex, 1))
  }
  const AGENT_LABELS = {
    hermes: 'Hermes',
    claude: 'Claude',
    codex: 'Codex',
    dsh: 'DSH',
    codebuddy: 'CodeBuddy',
    gemini: 'Gemini',
    copilot: 'Copilot',
    opencode: 'OpenCode',
    cursor: 'Cursor',
    antigravity: 'Antigravity',
    qoder: 'Qoder',
    kimi: 'Kimi'
  }

  const state = {
    data: null,
    loading: true,
    error: null,
    refreshError: null,
    refreshing: false,
    offset: 0,
    selected: '',
    includeCache: loadPref('includeCache', true),
    expanded: null,
    details: new Map(),
    detailLoading: new Set(),
    detailErrors: new Map(),
    lastToday: null,
    monthYm: null,
    monthCache: new Map(),
    monthLoading: null,
    sessions: [],
    byDay: new Map(),
    dayStats: {},
    hourHeat: [],
    summaries: {},
    summaryScopes: {}
  }

  let requestId = 0
  let monthRequestId = 0
  let refreshTimer = null

  /* ───────────── helpers ───────────── */

  function loadPref(key, fallback) {
    try {
      const raw = localStorage.getItem('daily-calendar:prefs')
      if (!raw) {
        return fallback
      }
      const parsed = JSON.parse(raw)
      return typeof parsed[key] === typeof fallback ? parsed[key] : fallback
    } catch {
      return fallback
    }
  }

  function savePref(key, value) {
    try {
      const raw = localStorage.getItem('daily-calendar:prefs')
      const prefs = raw ? JSON.parse(raw) : {}
      prefs[key] = value
      localStorage.setItem('daily-calendar:prefs', JSON.stringify(prefs))
    } catch {
      /* storage may be unavailable in a sandboxed frame */
    }
  }

  const pad2 = value => String(value).padStart(2, '0')

  function dayKey(timestamp) {
    const date = new Date(timestamp)
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
  }

  function todayKey() {
    return dayKey(Date.now())
  }

  function parseDay(key) {
    const [year, month, day] = String(key).split('-').map(Number)
    return new Date(year, month - 1, day)
  }

  function hhmm(timestamp) {
    if (!timestamp) {
      return '—'
    }
    const date = new Date(timestamp)
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  }

  function fmtTok(value) {
    const number = Number(value) || 0
    if (number >= 1e9) {
      return `${(number / 1e9).toFixed(2)}B`
    }
    if (number >= 1e6) {
      return `${(number / 1e6).toFixed(2)}M`
    }
    if (number >= 1e3) {
      return `${(number / 1e3).toFixed(1)}k`
    }
    return String(Math.round(number))
  }

  function money(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
      return '—'
    }
    const number = Number(value)
    if (number === 0) {
      return '$0'
    }
    return number < 0.01 ? `$${number.toFixed(4)}` : number < 1 ? `$${number.toFixed(3)}` : `$${number.toFixed(2)}`
  }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, char => {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
    })
  }

  function hashString(value) {
    const text = String(value || '')
    let hash = 0
    for (let index = 0; index < text.length; index += 1) {
      hash = (hash * 31 + text.charCodeAt(index)) % 9973
    }
    return hash
  }

  function colorFor(key) {
    return PALETTE[hashString(key) % PALETTE.length]
  }

  function modelFamily(model) {
    const raw = String(model || '').trim()
    if (!raw) {
      return t('unknownModel')
    }
    return raw.replace(/^[^/]+\//, '').replace(/\[[^\]]*\]$/, '') || t('unknownModel')
  }

  function sessionColorKey(session) {
    return session.model ? modelFamily(session.model) : session.agent || 'unknown'
  }

  function durationMinutes(session) {
    const endTs = session.endedAt || session.startedAt
    return Math.max(1, Math.round((endTs - session.startedAt) / 60_000))
  }

  function agentLabel(agent) {
    return AGENT_LABELS[agent] || agent || t('unknownAgent')
  }

  function projectText(project) {
    const value = String(project || '').trim()
    if (!value || value === '未知项目' || value === '未知') {
      return t('unknownProject')
    }
    return value
  }

  function sessionTitleText(title, fallback) {
    const value = String(title || '').trim()
    if (!value || value === '未命名会话') {
      return fallback || t('unnamedSession')
    }
    return value
  }

  function mondayIndex(date) {
    return (date.getDay() + 6) % 7
  }

  function weekdayLabel(date) {
    const day = WEEKDAYS[mondayIndex(date)]
    return LANG === 'zh' ? `周${day}` : day
  }

  function weekdayName(weekdayIndex) {
    const day = WEEKDAYS[weekdayIndex]
    return LANG === 'zh' ? `周${day}` : day
  }

  function clamp01(value) {
    return Math.min(1, Math.max(0, value))
  }

  function sessionIdOf(session) {
    const prefix = `${session.agent || ''}:`
    if (typeof session.key === 'string' && session.key.startsWith(prefix)) {
      return session.key.slice(prefix.length)
    }
    return session.id || session.key || ''
  }

  function formatError(error) {
    if (!error) {
      return t('unknownError')
    }
    const code = error.code ? `${error.code}: ` : ''
    return `${code}${error.message || String(error)}`
  }

  function formatStamp(timestamp) {
    if (!timestamp) {
      return '—'
    }
    const date = new Date(timestamp)
    if (Number.isNaN(date.getTime())) {
      return '—'
    }
    return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  }

  function formatIsoStamp(value) {
    if (!value) {
      return null
    }
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : formatStamp(date.getTime())
  }

  /* ───────────── token maths ───────────── */

  function tokensOf(session, includeCache = state.includeCache) {
    if (session.hasBreakdown) {
      let total =
        (Number(session.inputTokens) || 0) + (Number(session.outputTokens) || 0)
      if (includeCache) {
        total += (Number(session.cacheReadTokens) || 0) + (Number(session.cacheWriteTokens) || 0)
      }
      return total
    }
    return Number(session.totalTokens) || 0
  }

  function emptyStats() {
    return {
      sessions: 0,
      routineSessions: 0,
      tokens: 0,
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      cost: 0,
      hasCost: false,
      unknownCostSessions: 0,
      estimated: false,
      apiCalls: 0,
      toolCalls: 0,
      breakdownSessions: 0,
      unknownBreakdownSessions: 0,
      models: new Set(),
      agents: new Set()
    }
  }

  function addStats(stats, session, includeCache) {
    stats.sessions += 1
    if (session.routine) {
      stats.routineSessions += 1
    }
    stats.tokens += tokensOf(session, includeCache)

    if (session.hasBreakdown) {
      stats.breakdownSessions += 1
      stats.input += Number(session.inputTokens) || 0
      stats.output += Number(session.outputTokens) || 0
      stats.cacheRead += Number(session.cacheReadTokens) || 0
      stats.cacheWrite += Number(session.cacheWriteTokens) || 0
    } else {
      stats.unknownBreakdownSessions += 1
    }

    if (session.apiCalls !== null && session.apiCalls !== undefined) {
      stats.apiCalls += Number(session.apiCalls) || 0
    }
    if (session.toolCalls !== null && session.toolCalls !== undefined) {
      stats.toolCalls += Number(session.toolCalls) || 0
    }
    if (typeof session.costUsd === 'number' && Number.isFinite(session.costUsd)) {
      stats.cost += session.costUsd
      stats.hasCost = true
      if (session.costEstimated) {
        stats.estimated = true
      }
    } else {
      stats.unknownCostSessions += 1
    }

    if (session.model) {
      stats.models.add(session.model)
    }
    stats.agents.add(session.agent || 'unknown')
    return stats
  }

  function aggregateSessions(sessions, includeCache = state.includeCache) {
    const stats = emptyStats()
    for (const session of sessions) {
      addStats(stats, session, includeCache)
    }
    return stats
  }

  function dayStats(key) {
    return aggregateSessions(state.byDay.get(key) || [])
  }

  function delta(current, previous) {
    if (!previous) {
      return null
    }
    return ((current - previous) / previous) * 100
  }

  function deltaHtml(value) {
    if (value === null || value === undefined || !Number.isFinite(value)) {
      return ''
    }
    return `<span class="hd-delta ${value >= 0 ? 'up' : 'down'}">${value >= 0 ? '▲' : '▼'}${Math.abs(value).toFixed(0)}%</span>`
  }

  /* ───────────── index & month view ───────────── */

  function applyMonthSessions(month) {
    const sessions = month && Array.isArray(month.sessions) ? month.sessions.filter(Boolean) : []
    const byDay = new Map()

    for (const session of sessions) {
      const anchor = session.dayTs || session.startedAt || 0
      session.__day = dayKey(anchor)
      if (!byDay.has(session.__day)) {
        byDay.set(session.__day, [])
      }
      byDay.get(session.__day).push(session)
    }

    state.sessions = sessions
    state.byDay = byDay
    state.monthYm = month && month.ym ? month.ym : null
    if (month && month.ym) {
      state.monthCache.set(month.ym, month)
    }
  }

  function applyData(data) {
    const hadData = Boolean(state.data)
    state.data = data
    state.loading = false
    state.refreshing = false
    state.error = null
    state.refreshError = null
    state.monthCache.clear()
    state.dayStats = data && data.dayStats && typeof data.dayStats === 'object' ? data.dayStats : {}
    state.hourHeat = data && Array.isArray(data.hourHeat) ? data.hourHeat : []
    state.summaries =
      data && data.summaries && typeof data.summaries === 'object' ? data.summaries : {}
    state.summaryScopes =
      data && data.summaryScopes && typeof data.summaryScopes === 'object' ? data.summaryScopes : {}
    applyMonthSessions(data && data.month ? data.month : { ym: currentYm(), sessions: [] })

    const today = (data && data.today) || todayKey()
    if (state.lastToday && state.lastToday !== today && state.offset === 0 && state.selected === state.lastToday) {
      state.selected = today
    }
    state.lastToday = today

    render({ preserveScroll: hadData })
  }

  function monthYmForOffset(offset) {
    const now = new Date()
    const base = new Date(now.getFullYear(), now.getMonth() + offset, 1)
    return `${base.getFullYear()}-${pad2(base.getMonth() + 1)}`
  }

  function currentYm() {
    return monthYmForOffset(state.offset)
  }

  function statsFromDayTotals(ym) {
    const stats = emptyStats()
    let activeDays = 0

    for (const [key, day] of Object.entries(state.dayStats || {})) {
      if (!key.startsWith(`${ym}-`) || !day) {
        continue
      }
      if (day.sessions > 0) {
        activeDays += 1
      }
      stats.sessions += Number(day.sessions) || 0
      stats.routineSessions += Number(day.routineSessions) || 0
      stats.tokens += Number(state.includeCache ? day.all : day.billed) || 0
      stats.input += Number(day.input) || 0
      stats.output += Number(day.output) || 0
      stats.cacheRead += Number(day.cacheRead) || 0
      stats.cacheWrite += Number(day.cacheWrite) || 0
      stats.apiCalls += Number(day.apiCalls) || 0
      stats.toolCalls += Number(day.toolCalls) || 0
      if (day.hasCost) {
        stats.hasCost = true
        stats.cost += Number(day.cost) || 0
        if (day.estimated) {
          stats.estimated = true
        }
      }
      stats.unknownCostSessions += Number(day.unknownCostSessions) || 0
      stats.unknownBreakdownSessions += Number(day.unknownBreakdownSessions) || 0
      stats.breakdownSessions += Math.max(0, (Number(day.sessions) || 0) - (Number(day.unknownBreakdownSessions) || 0))
    }

    return { stats, activeDays }
  }

  function computeMonth() {
    const now = new Date()
    const base = new Date(now.getFullYear(), now.getMonth() + state.offset, 1)
    const year = base.getFullYear()
    const month = base.getMonth()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const firstPad = mondayIndex(base)
    const weeks = Math.ceil((firstPad + daysInMonth) / 7)
    const cells = []
    const monthSessions = state.sessions.slice()
    let maxTokens = 1

    for (let index = 0; index < weeks * 7; index += 1) {
      const dayNumber = index - firstPad + 1
      const inMonth = dayNumber >= 1 && dayNumber <= daysInMonth

      if (!inMonth) {
        cells.push({ inMonth: false, date: null, key: '', sessions: [], stats: null, summary: '', cost: null })
        continue
      }

      const date = new Date(year, month, dayNumber)
      const key = dayKey(date.getTime())
      const sessions = state.byDay.get(key) || []
      const totals = state.dayStats[key]
      const stats = totals ? aggregateSessions(sessions) : aggregateSessions([])
      // Day totals cover the whole range; keep them authoritative for numbers.
      if (totals) {
        stats.sessions = totals.sessions
        stats.routineSessions = totals.routineSessions
        stats.input = totals.input
        stats.output = totals.output
        stats.cacheRead = totals.cacheRead
        stats.cacheWrite = totals.cacheWrite
        stats.tokens = state.includeCache ? totals.all : totals.billed
        stats.cost = totals.cost
        stats.hasCost = totals.hasCost
        stats.estimated = totals.estimated
        stats.apiCalls = totals.apiCalls
        stats.toolCalls = totals.toolCalls
        stats.unknownCostSessions = totals.unknownCostSessions
        stats.unknownBreakdownSessions = totals.unknownBreakdownSessions
        stats.breakdownSessions = Math.max(0, totals.sessions - totals.unknownBreakdownSessions)
      }
      const cost = stats.hasCost ? { value: stats.cost, estimated: stats.estimated } : null

      if (stats.tokens > maxTokens) {
        maxTokens = stats.tokens
      }

      cells.push({
        inMonth: true,
        date,
        key,
        sessions,
        stats,
        summary: state.summaries[key] || '',
        cost
      })
    }

    const monthStats = aggregateSessions(monthSessions)
    const monthCells = cells.filter(cell => cell.inMonth)
    const activeDays = monthCells.filter(cell => cell.stats.sessions > 0).length

    const prevBase = new Date(year, month - 1, 1)
    const prevYm = `${prevBase.getFullYear()}-${pad2(prevBase.getMonth() + 1)}`
    const prevTotals = statsFromDayTotals(prevYm)
    const prevStats = prevTotals.stats
    const prevActiveDays = prevTotals.activeDays

    const busiest = monthCells.reduce(
      (best, cell) =>
        cell.stats.tokens > best.tokens ? { key: cell.key, tokens: cell.stats.tokens } : best,
      { key: '', tokens: 0 }
    )

    return {
      now,
      year,
      month,
      offset: state.offset,
      daysInMonth,
      firstPad,
      weeks,
      cells,
      monthCells,
      monthSessions,
      monthStats,
      prevStats,
      prevActiveDays,
      activeDays,
      maxTokens,
      busiest
    }
  }

  /* ───────────── header & KPIs ───────────── */

  function modeLabel() {
    return state.includeCache ? t('modeAll') : t('modeBilled')
  }

  function workSessionCount(stats) {
    return Math.max(0, (Number(stats.sessions) || 0) - (Number(stats.routineSessions) || 0))
  }

  function headerHtml(view) {
    const stats = view.monthStats
    const weekHint =
      view.offset === 0
        ? t('weekOfMonth', { n: Math.ceil((view.now.getDate() + view.firstPad) / 7) })
        : t('monthDays', { n: view.daysInMonth })
    const monthTokens = stats.tokens
    const workCount = workSessionCount(stats)
    const routineCount = stats.routineSessions

    return `
      <header class="hd-head">
        <div class="hd-heading">
          <div class="hd-title">
            <h1>${monthTitle(view.year, view.month)}</h1>
            <span class="hd-badge">${t('brand')}</span>
            <span class="hd-week">${weekHint}</span>
          </div>
          <div class="hd-sub">
            <b>${t('activeDays', { n: view.activeDays })}</b> · ${workSessionsText(workCount)}${
              routineCount > 0 ? t('routineExtra', { n: routineCount }) : ''
            } · ${fmtTok(monthTokens)} ${t('kpiTokens', { mode: modeLabel() })}${stats.estimated ? t('estimatedExtra') : ''}
          </div>
        </div>
        <div class="hd-actions">
          <button type="button" class="hd-btn${state.includeCache ? ' is-on' : ''}" data-action="toggle-mode"
            title="${state.includeCache ? t('modeAllTitle') : t('modeBilledTitle')}">
            ${modeLabel()}
          </button>
          <div class="hd-nav">
            <button type="button" class="hd-btn hd-icon-btn" data-action="prev-month" title="${t('prevMonth')}" aria-label="${t('prevMonth')}">‹</button>
            <button type="button" class="hd-btn${view.offset === 0 ? ' is-on' : ''}" data-action="today" title="${t('backToMonth')}">${t('today')}</button>
            <button type="button" class="hd-btn hd-icon-btn" data-action="next-month" title="${t('nextMonth')}" aria-label="${t('nextMonth')}">›</button>
          </div>
          <button type="button" class="hd-btn${state.refreshing ? ' is-busy' : ''}" data-action="refresh"
            title="${t('refreshTitle')}" aria-label="${t('refresh')}">${state.refreshing ? t('refreshing') : t('refresh')}</button>
        </div>
      </header>`
  }

  function kpiHtml({ deltaValue, hint, label, sub, value }) {
    return `
      <div class="hd-kpi">
        <div class="hd-kpi-label"><i></i>${esc(label)}</div>
        <div class="hd-kpi-value">${value}${deltaHtml(deltaValue)}</div>
        ${sub ? `<div class="hd-kpi-sub">${esc(sub)}</div>` : ''}
        ${hint ? `<div class="hd-kpi-sub" title="${esc(hint)}">${esc(hint)}</div>` : ''}
      </div>`
  }

  function kpisHtml(view) {
    const stats = view.monthStats
    const prev = view.prevStats
    const workCount = workSessionCount(stats)
    const prevWorkCount = workSessionCount(prev)
    const routineCount = stats.routineSessions
    const tokens = stats.tokens
    const prevTokens = prev.tokens
    const costText = stats.hasCost ? `${stats.estimated ? '≈' : ''}${money(stats.cost)}` : '—'
    const costSub =
      stats.hasCost && stats.sessions > 0
        ? t('kpiCostSub', { value: money(stats.cost / Math.max(1, view.activeDays)) })
        : '—'
    const costHint =
      stats.hasCost && stats.unknownCostSessions > 0
        ? t('kpiCostHintUnknown', { n: stats.unknownCostSessions })
        : stats.estimated
          ? t('kpiCostHintEstimated')
          : ''

    return `
      <div class="hd-kpis">
        ${kpiHtml({
          deltaValue: delta(workCount, prevWorkCount),
          label: t('kpiWorkSessions'),
          sub: `${routineCount > 0 ? `${routineText(routineCount)} · ` : ''}${apiCallsText(stats.apiCalls)}`,
          value: workCount
        })}
        ${kpiHtml({
          deltaValue: delta(tokens, prevTokens),
          label: t('kpiTokens', { mode: modeLabel() }),
          sub: t('kpiTokensSub', {
            input: fmtTok(stats.input),
            output: fmtTok(stats.output),
            cache: fmtTok(stats.cacheRead + stats.cacheWrite)
          }),
          value: fmtTok(tokens)
        })}
        ${kpiHtml({
          deltaValue: delta(stats.cost, prev.cost),
          hint: costHint,
          label: t('kpiCost', { est: stats.estimated ? t('costEstSuffix') : '' }),
          sub: costSub,
          value: costText
        })}
        ${kpiHtml({
          label: t('kpiActiveDays'),
          sub: t('kpiActiveDaysSub', { days: view.daysInMonth, prev: view.prevActiveDays }),
          value: view.activeDays
        })}
        ${kpiHtml({
          label: t('kpiBusiest'),
          sub: view.busiest.tokens > 0 ? `${fmtTok(view.busiest.tokens)} token` : t('kpiNoRecords'),
          value: view.busiest.key ? view.busiest.key.slice(5) : '—'
        })}
      </div>`
  }

  /* ───────────── month calendar card ───────────── */

  function clipText(text, limit) {
    const value = String(text || '')
    return value.length > limit ? `${value.slice(0, limit - 1)}…` : value
  }

  function sessionWeight(session) {
    return (
      (Number(session.inputTokens) || 0) + (Number(session.outputTokens) || 0) ||
      Number(session.totalTokens) ||
      0
    )
  }

  function dayStory(sessions) {
    const ordered = sessions.slice().sort((a, b) => sessionWeight(b) - sessionWeight(a))
    const titles = [
      ...new Set(
        ordered
          .map(session => sessionTitleText(session.title, ''))
          .filter(Boolean)
      )
    ]
    if (!titles.length) {
      return ''
    }
    const longLimit = LANG === 'zh' ? 19 : 36
    const shortLimit = LANG === 'zh' ? 10 : 18
    if (titles.length === 1) {
      return clipText(titles[0], longLimit)
    }
    return `${clipText(titles[0], shortLimit)}${t('storySeparator')}${clipText(titles[1], shortLimit)}`
  }

  function hasOtherAgentWork(sessions) {
    return (sessions || []).some(
      session => !session.routine && String(session.agent || '').toLowerCase() !== 'hermes'
    )
  }

  function isAllAgentSummary(key) {
    return state.summaryScopes[key] === 'all-agents'
  }

  /**
   * Day-cell headline: an all-agents Hermes summary is trusted everywhere; a
   * Hermes-only summary is used only on days without non-Hermes work; otherwise
   * build the story from the sessions themselves.
   */
  function dayHeadline(cell) {
    const sessions = cell.sessions || []
    if (!sessions.length) {
      return ''
    }
    const work = sessions.filter(session => !session.routine)
    if (cell.summary && isAllAgentSummary(cell.key)) {
      return cell.summary
    }
    if (!hasOtherAgentWork(sessions) && cell.summary) {
      return cell.summary
    }
    return dayStory(work.length ? work : sessions) || cell.summary || ''
  }

  function dailyDigestHtml(sessions) {
    const work = (sessions || []).filter(session => !session.routine)
    if (!work.length) {
      return ''
    }
    const groups = new Map()

    for (const session of work) {
      const project = session.project || '未知项目'
      let group = groups.get(project)
      if (!group) {
        group = { project, tokens: 0, sessions: 0, agents: new Set(), entries: new Map() }
        groups.set(project, group)
      }
      const weight = sessionWeight(session)
      group.tokens += weight
      group.sessions += 1
      group.agents.add(agentLabel(session.agent))
      const displayTitle = sessionTitleText(session.title, '')
      if (displayTitle) {
        let entry = group.entries.get(displayTitle)
        if (!entry) {
          entry = { title: displayTitle, tokens: 0, agents: new Set() }
          group.entries.set(displayTitle, entry)
        }
        entry.tokens += weight
        entry.agents.add(agentLabel(session.agent))
      }
    }

    const orderedGroups = [...groups.values()].sort((a, b) => b.tokens - a.tokens || b.sessions - a.sessions)
    const titleLimit = LANG === 'zh' ? 44 : 70
    const rows = orderedGroups
      .slice(0, 4)
      .map(group => {
        const entries = [...group.entries.values()].sort((a, b) => b.tokens - a.tokens)
        const shown = entries.slice(0, 3).map(entry => esc(clipText(entry.title, titleLimit)))
        let titles = shown.join(LANG === 'zh' ? '、' : ', ')
        if (entries.length > shown.length) {
          titles += itemsMoreText(entries.length)
        }
        if (!titles) {
          titles = sessionsText(group.sessions)
        }
        const projectName = projectText(group.project)
        return `<div class="hd-digest-row">
          <div class="hd-digest-head"><b>${esc(projectName)}</b><span>${esc([...group.agents].join(' / '))}</span></div>
          <div class="hd-digest-titles">${titles}</div>
        </div>`
      })
      .join('')
    const more =
      orderedGroups.length > 4
        ? `<div class="hd-digest-more">${t('digestMore', { n: orderedGroups.length - 4 })}</div>`
        : ''

    return `<div class="hd-digest">${rows}${more}</div>`
  }

  function dayCellHtml(cell, view) {
    if (!cell.inMonth) {
      return '<div class="hd-day is-empty" aria-hidden="true"></div>'
    }

    const stats = cell.stats
    const tokens = stats.tokens
    const ratio = view.maxTokens > 0 ? Math.min(1, tokens / view.maxTokens) : 0
    const story = dayHeadline(cell)
    const aiStory = Boolean(cell.summary) && story === cell.summary
    const isToday = cell.key === todayKey()
    const isSelected = cell.key === state.selected
    const weekend = [5, 6].includes(mondayIndex(cell.date))
    const visualSessions = cell.sessions.filter(session => !session.routine)
    const dotSessions = visualSessions.length ? visualSessions : cell.sessions
    const models = [
      ...new Set(dotSessions.map(session => (session.model ? modelFamily(session.model) : agentLabel(session.agent))))
    ].slice(0, 4)
    const workCount = workSessionCount(stats)
    const visibleCount = visualSessions.length || cell.sessions.length
    const cost = cell.cost
    const tip =
      tokens > 0
        ? `${cell.key}\n${t('dayTipTokens', { tokens: fmtTok(tokens), mode: modeLabel() })}\n${t('dayTipBreakdown', {
            input: fmtTok(stats.input),
            output: fmtTok(stats.output),
            cache: fmtTok(stats.cacheRead + stats.cacheWrite)
          })}\n${workSessionsText(workCount)}${
            stats.routineSessions ? ` · ${routineText(stats.routineSessions)}` : ''
          }${stats.apiCalls ? ` · ${apiShortText(stats.apiCalls)}` : ''}${stats.toolCalls ? ` · ${toolsText(stats.toolCalls)}` : ''}${cost ? `\n${cost.estimated ? '≈' : ''}${money(cost.value)}` : ''}`
        : cell.key
    const tint =
      ratio > 0
        ? `background:linear-gradient(160deg,color-mix(in oklab, var(--cal-accent) ${(3 + ratio * 22).toFixed(1)}%, transparent),color-mix(in oklab, var(--cal-accent) ${(1 + ratio * 9).toFixed(1)}%, transparent));`
        : ''

    return `
      <button type="button" class="hd-day${isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}${weekend ? ' is-weekend' : ''}${tokens > 0 ? ' has-data' : ''}"
        data-action="select-day" data-day="${cell.key}" title="${esc(tip)}" style="${tint}" aria-pressed="${isSelected}">
        <div class="hd-daytop">
          <span class="hd-daynum">${cell.date.getDate()}</span>
          ${tokens > 0 ? `<span class="hd-daytok">${fmtTok(tokens)}</span>` : ''}
        </div>
        ${
          story
            ? `<span class="hd-daytitle${aiStory ? ' is-summary' : ''}">${esc(story)}</span>`
            : workCount > 0 || stats.sessions > 0
              ? `<span class="hd-daytitle is-faint">${workCount > 0 ? workSessionsText(workCount) : sessionsText(stats.sessions)}</span>`
              : ''
        }
        ${visibleCount > 1 ? `<span class="hd-daymore">${moreSessionsText(visibleCount - 1)}</span>` : ''}
        <div class="hd-dayfoot">
          <span class="hd-dots">${models
            .map(model => `<i class="hd-dot" style="background:${colorFor(model)}" title="${esc(model)}"></i>`)
            .join('')}</span>
          <span class="hd-daycost">${cost && cost.value > 0 ? `${cost.estimated ? '≈' : ''}${money(cost.value)}` : ''}</span>
        </div>
      </button>`
  }

  function legendHtml(maxTokens) {
    const swatches = [0, 0.25, 0.5, 0.75, 1]
      .map(ratio => {
        const background =
          ratio === 0
            ? 'transparent'
            : `color-mix(in oklab, var(--cal-accent) ${Math.round(10 + ratio * 60)}%, transparent)`
        return `<i style="background:${background}"></i>`
      })
      .join('')
    return `<div class="hd-legend"><span>${t('legendLess')}</span>${swatches}<span>${t('legendMore')}</span><span class="hd-legend-spacer">${t('legendMax', { n: fmtTok(maxTokens) })}</span></div>`
  }

  function calendarCardHtml(view) {
    const workCount = workSessionCount(view.monthStats)
    return `
      <section class="hd-card">
        <header class="hd-card-head">
          <div class="hd-card-title"><i></i>${t('calendarTitle')}<span class="hd-card-hint">${t('calendarHint')}</span></div>
          <span class="hd-card-hint">${workCount ? workSessionsText(workCount) : ''}</span>
        </header>
        <div class="hd-week">${WEEKDAYS.map((label, index) => `<span class="${index > 4 ? 'we' : ''}">${label}</span>`).join('')}</div>
        <div class="hd-grid">${view.cells.map(cell => dayCellHtml(cell, view)).join('')}</div>
        ${legendHtml(view.maxTokens)}
      </section>`
  }

  /* ───────────── day detail card ───────────── */

  function hourStripHtml(sessions, dayStart) {
    const blocks = sessions
      .map((session, index) => {
        const endTs = session.endedAt || session.startedAt
        let startTs = session.startedAt
        if (startTs < dayStart) {
          startTs = Math.max(dayStart, endTs - 30 * 60_000)
        }
        const from = clamp01((startTs - dayStart) / DAY_MS)
        let to = clamp01((endTs - dayStart) / DAY_MS)
        if (to <= from) {
          to = Math.min(1, from + 0.02)
        }
        const left = (from * 100).toFixed(2)
        const width = Math.min(100 - from * 100, Math.max(0.8, (to - from) * 100)).toFixed(2)
        const color = colorFor(sessionColorKey(session))
        return `<span title="${esc(`${hhmm(session.startedAt)}–${hhmm(endTs)} · ${sessionTitleText(session.title, '')}`)}"
          style="left:${left}%;width:${width}%;background:linear-gradient(180deg, ${color}, color-mix(in oklab, ${color} 55%, transparent));opacity:${(0.55 + (index % 4) * 0.13).toFixed(2)}"></span>`
      })
      .join('')

    return `
      <div class="hd-strip">${blocks}</div>
      <div class="hd-strip-axis">${['00', '06', '12', '18', '24']
        .map(label => `<span>${label}:00</span>`)
        .join('')}</div>`
  }

  function detailItem(label, value, options = {}) {
    if (value === null || value === undefined || value === '' || value === '—') {
      return ''
    }
    return `<div class="hd-detail-item${options.wide ? ' is-wide' : ''}"><span>${esc(label)}</span><b>${esc(value)}</b></div>`
  }

  function sessionDetailHtml(session) {
    const key = session.key
    if (state.detailErrors.has(key)) {
      return `<div class="hd-session-detail"><div class="hd-empty">${esc(t('detailLoadError', { error: state.detailErrors.get(key) }))}</div></div>`
    }
    if (state.detailLoading.has(key) || !state.details.has(key)) {
      return `<div class="hd-session-detail"><div class="hd-empty">${esc(t('detailLoading'))}</div></div>`
    }
    const detail = state.details.get(key)
    if (!detail) {
      return `<div class="hd-session-detail"><div class="hd-empty">${esc(t('detailNotFound'))}</div></div>`
    }

    const isHermes = detail.hasBreakdown
    const tokensText = `${fmtTok(tokensOf(detail))} ${t('fieldTokens')} (${modeLabel()})`
    const fields = [
      detailItem(t('fieldSessionId'), detail.id),
      detailItem('Agent', agentLabel(detail.agent)),
      detailItem(t('fieldType'), detail.routine ? t('typeRoutine') : t('typeWork')),
      detailItem(t('fieldModel'), detail.model || t('unknownModel')),
      detailItem(t('fieldProject'), detail.cwd || projectText(detail.project) || '—'),
      detailItem(t('fieldBranch'), detail.branch || '—'),
      detailItem(t('fieldTime'), `${hhmm(detail.startedAt)} – ${hhmm(detail.endedAt || detail.startedAt)}`),
      detailItem(t('fieldMessages'), detail.messageCount !== null && detail.messageCount !== undefined ? String(detail.messageCount) : ''),
      detailItem(t('fieldApiCalls'), detail.apiCalls !== null && detail.apiCalls !== undefined ? String(detail.apiCalls) : ''),
      detailItem(t('fieldToolCalls'), detail.toolCalls !== null && detail.toolCalls !== undefined ? String(detail.toolCalls) : ''),
      detailItem(t('fieldTokens'), tokensText),
      isHermes ? detailItem(t('fieldInput'), fmtTok(detail.inputTokens)) : '',
      isHermes ? detailItem(t('fieldOutput'), fmtTok(detail.outputTokens)) : '',
      isHermes ? detailItem(t('fieldCacheRead'), fmtTok(detail.cacheReadTokens)) : '',
      isHermes ? detailItem(t('fieldCacheWrite'), fmtTok(detail.cacheWriteTokens)) : '',
      detail.reasoningTokens ? detailItem(t('fieldReasoning'), fmtTok(detail.reasoningTokens)) : '',
      typeof detail.costUsd === 'number'
        ? detailItem(t('fieldCost'), `${detail.costEstimated ? '≈' : ''}${money(detail.costUsd)}${detail.costSource === 'price' ? t('costPriceSuffix') : ''}`)
        : detailItem(t('fieldCost'), t('noDetail')),
      !isHermes && detail.totalTokens ? detailItem(t('fieldNote'), t('noteOrcaTotalOnly')) : ''
    ]
      .filter(Boolean)
      .join('')

    const resume = detail.resumeCommand
      ? `<div class="hd-detail-item is-wide"><span>${t('fieldResume')}</span>
          <div class="hd-resume"><code>${esc(detail.resumeCommand)}</code>
          <button type="button" class="hd-copy-btn" data-action="copy-resume" data-copy="${esc(detail.resumeCommand)}">${t('copy')}</button></div>
        </div>`
      : ''

    return `<div class="hd-session-detail">${fields}${resume}</div>`
  }

  function sessionRowHtml(session) {
    const tokens = tokensOf(session)
    const minutes = durationMinutes(session)
    const chipLabel = session.model || agentLabel(session.agent)
    const isOpen = state.expanded === session.key
    const meta = [
      session.routine ? `<span class="hd-chip hd-chip-routine">${t('routineChip')}</span>` : '',
      `<span class="hd-chip"><i style="background:${colorFor(sessionColorKey(session))}"></i>${esc(chipLabel)}</span>`,
      `<span>${fmtTok(tokens)} tok</span>`,
      session.toolCalls !== null && session.toolCalls !== undefined ? `<span>${toolsShortText(session.toolCalls)}</span>` : '',
      `<span>${minutesText(minutes)}</span>`,
      typeof session.costUsd === 'number'
        ? `<span>${session.costEstimated ? '≈' : ''}${money(session.costUsd)}</span>`
        : ''
    ]
      .filter(Boolean)
      .join('')

    return `
      <div class="hd-session-wrap${isOpen ? ' is-open' : ''}${session.routine ? ' is-routine' : ''}">
        <button type="button" class="hd-session" data-action="toggle-session" data-session="${esc(session.key)}" aria-expanded="${isOpen}">
          <span class="hd-session-time">${hhmm(session.startedAt)}</span>
          <span class="hd-session-body">
            <span class="hd-session-title">${esc(sessionTitleText(session.title, sessionIdOf(session)))}</span>
            <span class="hd-session-meta">${meta}</span>
          </span>
        </button>
        ${isOpen ? sessionDetailHtml(session) : ''}
      </div>`
  }

  function dayDetailCardHtml() {
    const key = state.selected
    const date = parseDay(key)
    const stats = dayStats(key)
    const sessions = state.byDay.get(key) || []
    const ordered = sessions
      .slice()
      .sort((a, b) => Number(Boolean(a.routine)) - Number(Boolean(b.routine)) || a.startedAt - b.startedAt)
    const summary = state.summaries[key] || ''
    const isToday = key === todayKey()
    const workSessions = ordered.filter(session => !session.routine)
    const routineCount = ordered.length - workSessions.length
    const otherWork = workSessions.filter(session => String(session.agent || '').toLowerCase() !== 'hermes')
    const allAgentSummary = Boolean(summary) && isAllAgentSummary(key)
    // Newer Hermes runs summarize Orca's other agents too (scope: all-agents);
    // older entries cover Hermes only, so use them only on Hermes-only days.
    const showHermesSummary = Boolean(summary) && (allAgentSummary || otherWork.length === 0)
    const digestSessions = allAgentSummary
      ? []
      : otherWork.length > 0
        ? workSessions
        : workSessions.length > 0 && !summary
          ? workSessions
          : []
    const digest = digestSessions.length > 0 ? dailyDigestHtml(digestSessions) : ''
    const costText = stats.hasCost ? `${stats.estimated ? '≈' : ''}${money(stats.cost)}` : '—'
    const breakdownNote =
      stats.unknownBreakdownSessions > 0
        ? stats.breakdownSessions > 0
          ? t('breakdownMore', { n: stats.unknownBreakdownSessions })
          : t('breakdownOnly', { n: stats.unknownBreakdownSessions })
        : ''
    const costNote =
      stats.unknownCostSessions > 0 && stats.hasCost
        ? t('costNoteMore', { n: stats.unknownCostSessions })
        : stats.unknownCostSessions > 0 && stats.sessions > 0
          ? t('costNoteOnly')
          : ''
    const workCount = Math.max(0, stats.sessions - stats.routineSessions)
    const metaParts = [workSessionsText(workCount)]
    if (stats.routineSessions > 0) {
      metaParts.push(routineText(stats.routineSessions))
    }
    if (stats.apiCalls > 0) {
      metaParts.push(apiShortText(stats.apiCalls))
    }
    if (stats.toolCalls > 0) {
      metaParts.push(toolsText(stats.toolCalls))
    }

    return `
      <section class="hd-card">
        <header class="hd-card-head">
          <div class="hd-card-title"><i></i>${t('detailTitle')}</div>
          <span class="hd-card-hint">${isToday ? t('today') : weekdayLabel(date)}</span>
        </header>
        <div class="hd-hero">
          <div>
            <div class="hd-hero-date">${date.getMonth() + 1}/${date.getDate()}<small>${weekdayLabel(date)}</small></div>
            <div class="hd-hero-meta">${esc(metaParts.join(' · '))}</div>
          </div>
          <div class="hd-hero-tok">
            <b>${fmtTok(stats.tokens)}</b>
            <span>${t('fieldTokens')} (${modeLabel()})</span>
          </div>
        </div>
        ${
          digest
            ? `<div class="hd-story">
                <div class="hd-story-head"><b>${t('storyDigestTitle')}</b>${t('storyDigestNote', { n: workSessions.length })}</div>
                ${digest}
              </div>`
            : ''
        }
        ${
          showHermesSummary
            ? `<div class="hd-story">
                <div class="hd-story-head"><b>${t('storySummaryTitle')}</b>${allAgentSummary ? t('storySummaryAll') : t('storySummaryHermes')}</div>
                <div>${esc(summary)}</div>
              </div>`
            : ''
        }
        <div class="hd-pills">
          <div class="hd-pill" title="${esc(breakdownNote || t('pillInputTitle'))}">
            <span>${t('pillInput')}</span>
            <b>${stats.breakdownSessions > 0 ? fmtTok(stats.input) : '—'}</b>
            ${breakdownNote ? `<span class="hd-pill-note">${esc(breakdownNote)}</span>` : ''}
          </div>
          <div class="hd-pill" title="${esc(breakdownNote || t('pillOutputTitle'))}">
            <span>${t('pillOutput')}</span>
            <b>${stats.breakdownSessions > 0 ? fmtTok(stats.output) : '—'}</b>
          </div>
          <div class="hd-pill" title="${esc(breakdownNote || t('pillCacheTitle'))}">
            <span>${t('pillCache')}</span>
            <b>${stats.breakdownSessions > 0 ? fmtTok(stats.cacheRead + stats.cacheWrite) : '—'}</b>
          </div>
          <div class="hd-pill is-accent" title="${esc(costNote || t('pillCostTitle'))}">
            <span>${stats.estimated ? t('pillCostEst') : t('pillCost')}</span>
            <b>${costText}</b>
            ${costNote ? `<span class="hd-pill-note">${esc(costNote)}</span>` : ''}
          </div>
        </div>
        ${
          ordered.length
            ? `${hourStripHtml(ordered, date.getTime())}
               <div class="hd-sessions">${ordered.map(sessionRowHtml).join('')}</div>`
            : `<div class="hd-empty">${t('dayEmpty')}</div>`
        }
      </section>`
  }

  /* ───────────── month bars ───────────── */

  function monthBarsCardHtml(view) {
    const rows = view.monthCells
    const lastDay = rows.length ? rows[rows.length - 1].date.getDate() : 0
    const labelDays = new Set([1, 5, 10, 15, 20, 25, lastDay])
    const body = rows.length
      ? rows
          .map(day => {
            const tokens = day.stats.tokens
            const height = view.maxTokens > 0 ? Math.max(2, (tokens / view.maxTokens) * 100) : 2
            const isToday = day.key === todayKey()
            const label = labelDays.has(day.date.getDate()) ? pad2(day.date.getDate()) : ''
            const tip = `${day.key}\n${t('monthBarsTip', {
              tokens: fmtTok(tokens),
              mode: modeLabel(),
              sessions: sessionsText(day.stats.sessions)
            })}${day.cost && day.cost.value ? `\n${day.cost.estimated ? '≈' : ''}${money(day.cost.value)}` : ''}`
            return `<div class="hd-bar${isToday ? ' is-today' : ''}" title="${esc(tip)}">
              <i style="height:${Math.min(100, height).toFixed(1)}%;opacity:${tokens > 0 ? 1 : 0.35}"></i>
              <b>${label}</b>
            </div>`
          })
          .join('')
      : `<div class="hd-empty">${t('monthBarsEmpty')}</div>`

    return `
      <section class="hd-card">
        <header class="hd-card-head">
          <div class="hd-card-title"><i></i>${t('monthBarsTitle')}<span class="hd-card-hint">${monthLongName(view.month)}</span></div>
        </header>
        <div class="hd-bars">${body}</div>
      </section>`
  }

  /* ───────────── bottom cards ───────────── */

  function weekHourHeatCardHtml() {
    const grid =
      Array.isArray(state.hourHeat) && state.hourHeat.length === 7
        ? state.hourHeat
        : Array.from({ length: 7 }, () => Array(24).fill(0))
    const max = Math.max(1, ...grid.flat().map(Number))
    const hasSessions = Object.values(state.dayStats || {}).some(day => day && day.sessions > 0)
    const rows = grid
      .map(
        (row, weekday) =>
          `<div class="hd-heat-row"><em>${WEEKDAYS_NARROW[weekday]}</em>${row
            .map((value, hour) => {
              const count = Number(value) || 0
              const background =
                count === 0
                  ? 'color-mix(in oklab, var(--cal-border) 45%, transparent)'
                  : `color-mix(in oklab, var(--cal-accent) ${Math.round(14 + (count / max) * 74)}%, transparent)`
              return `<span class="hd-heat-cell" style="background:${background}" title="${esc(t('heatCellTip', { day: weekdayName(weekday), hour: pad2(hour), n: count }))}"></span>`
            })
            .join('')}</div>`
      )
      .join('')

    return `
      <section class="hd-card">
        <header class="hd-card-head">
          <div class="hd-card-title"><i></i>${t('activeHoursTitle')}<span class="hd-card-hint">${t('activeHoursHint', { n: state.data.rangeDays || RANGE_DAYS })}</span></div>
        </header>
        ${
          hasSessions
            ? `<div class="hd-heat">${rows}</div>
               <div class="hd-heat-axis">${['00', '06', '12', '18', '23']
                 .map(label => `<span>${label}:00</span>`)
                 .join('')}</div>`
            : `<div class="hd-empty">${t('activeHoursEmpty')}</div>`
        }
      </section>`
  }

  function modelDonutCardHtml(view) {
    const groups = new Map()
    for (const session of view.monthSessions) {
      const key = modelFamily(session.model)
      groups.set(key, (groups.get(key) || 0) + tokensOf(session))
    }
    const rows = [...groups.entries()]
      .filter(([, tokens]) => tokens > 0)
      .map(([model, tokens]) => ({ model, tokens, color: colorFor(model) }))
      .sort((a, b) => b.tokens - a.tokens)
    const top = rows.slice(0, 5)
    const rest = rows.slice(5).reduce((sum, row) => sum + row.tokens, 0)
    if (rest > 0) {
      top.push({ model: t('otherLabel'), tokens: rest, color: 'var(--cal-muted-fg)' })
    }
    const total = top.reduce((sum, row) => sum + row.tokens, 0)

    if (!total) {
      return `
        <section class="hd-card">
          <header class="hd-card-head"><div class="hd-card-title"><i></i>${t('modelBreakdownTitle')}<span class="hd-card-hint">${monthShortName(view.month)}</span></div></header>
          <div class="hd-empty">${t('modelBreakdownEmpty')}</div>
        </section>`
    }

    const radius = 38
    const circumference = 2 * Math.PI * radius
    let offset = 0
    const arcs = top
      .map(row => {
        const fraction = row.tokens / total
        const dash = fraction * circumference
        const arc = `<circle cx="54" cy="54" fill="none" r="${radius}" stroke="${row.color}"
          stroke-width="13" stroke-dasharray="${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 54 54)">
          <title>${esc(`${row.model} · ${fmtTok(row.tokens)} · ${(fraction * 100).toFixed(0)}%`)}</title>
        </circle>`
        offset += dash
        return arc
      })
      .join('')

    return `
      <section class="hd-card">
        <header class="hd-card-head"><div class="hd-card-title"><i></i>${t('modelBreakdownTitle')}<span class="hd-card-hint">${monthShortName(view.month)}</span></div></header>
        <div class="hd-donut">
          <svg width="108" height="108" viewBox="0 0 108 108" role="img" aria-label="${esc(t('modelBreakdownTitle'))}">
            <circle cx="54" cy="54" fill="none" r="${radius}" stroke="color-mix(in oklab, var(--cal-border) 55%, transparent)" stroke-width="13"></circle>
            ${arcs}
            <text x="54" y="52" text-anchor="middle" fill="var(--cal-fg)" font-size="13" font-weight="600">${fmtTok(total)}</text>
            <text x="54" y="64" text-anchor="middle" fill="var(--cal-muted-fg)" font-size="8">${esc(t('modelDonutCenter'))}</text>
          </svg>
          <div class="hd-donut-legend">
            ${top
              .map(
                row =>
                  `<div class="hd-donut-item" title="${esc(`${row.model} · ${fmtTok(row.tokens)} token`)}"><i style="background:${row.color}"></i><span>${esc(row.model)}</span><b>${((row.tokens / total) * 100).toFixed(0)}%</b></div>`
              )
              .join('')}
          </div>
        </div>
      </section>`
  }

  function barListCardHtml({ hint, items, title, emptyText }) {
    const rows = (items || []).filter(item => item.tokens > 0)
    if (!rows.length) {
      return `
        <section class="hd-card">
          <header class="hd-card-head"><div class="hd-card-title"><i></i>${esc(title)}<span class="hd-card-hint">${esc(hint)}</span></div></header>
          <div class="hd-empty">${esc(emptyText)}</div>
        </section>`
    }
    const max = Math.max(...rows.map(item => item.tokens), 1)
    const body = rows
      .map(
        (item, index) =>
          `<div class="hd-row" title="${esc(t('barRowTip', { label: item.label, n: item.sessions, tokens: fmtTok(item.tokens) }))}">
            <span class="hd-row-rank">${pad2(index + 1)}</span>
            <span class="hd-row-name">${esc(item.label)}</span>
            <span class="hd-row-track"><i style="width:${((item.tokens / max) * 100).toFixed(1)}%"></i></span>
            <span class="hd-row-count">${fmtTok(item.tokens)}</span>
          </div>`
      )
      .join('')
    return `
      <section class="hd-card">
        <header class="hd-card-head"><div class="hd-card-title"><i></i>${esc(title)}<span class="hd-card-hint">${esc(hint)}</span></div></header>
        <div class="hd-rows">${body}</div>
      </section>`
  }

  function groupSessions(sessions, keyFn) {
    const map = new Map()
    for (const session of sessions) {
      const raw = keyFn(session)
      const label = raw || t('unknownAgent')
      const entry = map.get(label) || { label, sessions: 0, tokens: 0 }
      entry.sessions += 1
      entry.tokens += tokensOf(session)
      map.set(label, entry)
    }
    return [...map.values()].sort((a, b) => b.tokens - a.tokens).slice(0, 8)
  }

  function halfYearCardHtml() {
    const today = parseDay((state.data && state.data.today) || todayKey())
    const todayStr = dayKey(today.getTime())
    const weeks = 26
    const last = new Date(today)
    last.setDate(last.getDate() + 6 - mondayIndex(last))
    const start = new Date(last)
    start.setDate(start.getDate() - (weeks * 7 - 1))
    const map = new Map()
    for (const [key, day] of Object.entries(state.dayStats || {})) {
      const tokens = Number(day ? (state.includeCache ? day.all : day.billed) : 0) || 0
      if (tokens > 0) {
        map.set(key, tokens)
      }
    }
    const max = Math.max(1, ...[...map.values()])
    const weekMonths = []

    for (let week = 0; week < weeks; week += 1) {
      const weekStart = new Date(start)
      weekStart.setDate(start.getDate() + week * 7)
      weekMonths.push(weekStart.getMonth() + 1)
    }

    const monthCounts = new Map()
    for (const month of weekMonths) {
      monthCounts.set(month, (monthCounts.get(month) || 0) + 1)
    }

    let prevMonth = -1
    const monthLabels = []
    const cells = []

    for (let week = 0; week < weeks; week += 1) {
      const month = weekMonths[week]
      const firstOfMonth = month !== prevMonth
      prevMonth = month
      monthLabels.push(`<span>${firstOfMonth && (monthCounts.get(month) || 0) >= 2 ? monthShortName(month - 1) : ''}</span>`)

      for (let weekday = 0; weekday < 7; weekday += 1) {
        const date = new Date(start)
        date.setDate(start.getDate() + week * 7 + weekday)
        const key = dayKey(date.getTime())
        const future = key > todayStr
        const tokens = map.get(key) || 0
        const ratio = tokens > 0 ? Math.min(1, tokens / max) : 0
        const background = future
          ? 'transparent'
          : tokens > 0
            ? `color-mix(in oklab, var(--cal-accent) ${(16 + ratio * 72).toFixed(0)}%, transparent)`
            : 'color-mix(in oklab, var(--cal-border) 45%, transparent)'
        cells.push(
          `<button type="button" class="hd-year-cell" data-action="select-day" data-day="${key}"${future ? ' disabled' : ''}
            title="${esc(`${key}${tokens > 0 ? `\n${t('halfYearTipTokens', { tokens: fmtTok(tokens), mode: modeLabel() })}` : ''}`)}" style="background:${background}"></button>`
        )
      }
    }

    return `
      <section class="hd-card">
        <header class="hd-card-head"><div class="hd-card-title"><i></i>${t('halfYearTitle')}<span class="hd-card-hint">${t('halfYearHint')}</span></div></header>
        <div class="hd-year-wrap">
          <div class="hd-year-months">${monthLabels.join('')}</div>
          <div class="hd-year">${cells.join('')}</div>
        </div>
        <div class="hd-legend">
          <span>${dayKey(start.getTime())}</span>
          <span class="hd-legend-spacer">${todayStr}</span>
        </div>
      </section>`
  }

  function bottomHtml(view) {
    const monthHint = monthShortName(view.month)
    return `
      <div class="hd-bottom">
        ${weekHourHeatCardHtml()}
        ${modelDonutCardHtml(view)}
        ${barListCardHtml({
          title: t('agentBreakdownTitle'),
          hint: monthHint,
          items: groupSessions(view.monthSessions, session => agentLabel(session.agent)),
          emptyText: t('agentEmpty')
        })}
        ${barListCardHtml({
          title: t('projectTopTitle'),
          hint: monthHint,
          items: groupSessions(view.monthSessions, session => projectText(session.project)),
          emptyText: t('projectEmpty')
        })}
        ${halfYearCardHtml(view)}
      </div>`
  }

  /* ───────────── footer & page assembly ───────────── */

  function footerHtml() {
    const data = state.data
    const sources = (data && data.sources) || {}
    const vault = sources.vault || {}
    const hermes = sources.hermes || {}
    const summaries = sources.summaries || {}
    const sourceLine = (label, info, availableText) =>
      info.available
        ? `<b>${label}</b> ${availableText}`
        : `<b>${label}</b> ${info.error ? t('footerReadFailed') : t('footerNotFound')}`
    const vaultText = sourceLine(t('footerSourceVault'), vault, rowsText(vault.sessions || 0))
    const hermesText = sourceLine(t('footerSourceHermes'), hermes, rowsText(hermes.sessions || 0))
    const summaryText = summaries.available
      ? `<b>${t('footerSourceSummaries')}</b> ${daysText(summaries.days || 0)}`
      : `<b>${t('footerSourceSummaries')}</b> ${t('footerNone')}`
    const summaryStamp = formatIsoStamp(data.summaryGeneratedAt)
    const rangeDays = (data && data.rangeDays) || RANGE_DAYS

    return `
      <footer class="hd-foot">
        <div>${vaultText} · ${hermesText} · ${summaryText} · ${t('footerUpdated', { time: esc(formatStamp(data.generatedAt)) })}${
          summaryStamp ? t('footerSummaryGenerated', { time: esc(summaryStamp) }) : ''
        }</div>
        <div>${esc(t('footerMethods'))}</div>
        <div>${esc(t('footerSummaries', { days: rangeDays }))}</div>
      </footer>`
  }

  function warningsHtml() {
    const warnings = (state.data && Array.isArray(state.data.warnings) && state.data.warnings) || []
    const parts = []
    if (state.refreshError) {
      parts.push(`<div class="hd-banner">${esc(t('refreshFailed', { error: state.refreshError }))}</div>`)
    }
    if (warnings.length) {
      parts.push(`<div class="hd-banner">${esc(warnings.join(LANG === 'zh' ? '；' : '; '))}</div>`)
    }
    return parts.join('')
  }

  function emptyStateHtml() {
    return `
      <div class="hd-card">
        <div class="hd-empty-state">
          <div class="hd-error-title">${t('emptyTitle')}</div>
          <div>${esc(t('emptyDesc', { n: (state.data && state.data.rangeDays) || RANGE_DAYS }))}</div>
          <div>${t('emptyHint')}</div>
        </div>
      </div>`
  }

  function buildPageHtml() {
    if (state.loading && !state.data) {
      return `<div class="hd-page"><div class="hd-loading"><span class="hd-spinner" aria-hidden="true"></span><span>${t('loading')}</span></div></div>`
    }
    if (state.error && !state.data) {
      return `<div class="hd-page">
        <div class="hd-error">
          <div class="hd-error-title">${t('errorTitle')}</div>
          <div>${esc(state.error)}</div>
          <button type="button" class="hd-btn" data-action="refresh">${t('retry')}</button>
        </div>
      </div>`
    }

    const view = computeMonth()
    const hasSessions = Object.values(state.dayStats || {}).some(day => day && day.sessions > 0)
    return `<div class="hd-page">
      ${headerHtml(view)}
      ${warningsHtml()}
      ${
        hasSessions
          ? `${kpisHtml(view)}
             <div class="hd-main">
               ${calendarCardHtml(view)}
               <div class="hd-side">
                 ${dayDetailCardHtml()}
                 ${monthBarsCardHtml(view)}
               </div>
             </div>
             ${bottomHtml(view)}`
          : emptyStateHtml()
      }
      ${footerHtml()}
    </div>`
  }

  function render(options = {}) {
    const app = document.getElementById('app')
    if (!app) {
      return
    }
    const top = app.scrollTop
    app.innerHTML = buildPageHtml()
    app.setAttribute('aria-busy', state.loading && !state.data ? 'true' : 'false')
    if (options.preserveScroll) {
      app.scrollTop = top
    }
  }

  /* ───────────── actions ───────────── */

  function ensureSelectedInMonth() {
    const base = new Date(new Date().getFullYear(), new Date().getMonth() + state.offset, 1)
    const selected = parseDay(state.selected)
    if (selected.getFullYear() !== base.getFullYear() || selected.getMonth() !== base.getMonth()) {
      if (state.offset === 0) {
        state.selected = todayKey()
      } else {
        const ym = `${base.getFullYear()}-${pad2(base.getMonth() + 1)}`
        const activeDays = Object.keys(state.dayStats || {})
          .filter(key => key.startsWith(`${ym}-`) && state.dayStats[key] && state.dayStats[key].sessions > 0)
          .sort()
        state.selected = activeDays.length ? activeDays[0] : dayKey(base.getTime())
      }
    }
  }

  async function switchMonth(targetOffset, selectedKey) {
    state.offset = targetOffset
    if (selectedKey) {
      state.selected = selectedKey
    }
    state.expanded = null
    ensureSelectedInMonth()

    const ym = currentYm()
    const cached = state.monthCache.get(ym)

    if (cached) {
      applyMonthSessions(cached)
      render({ preserveScroll: true })
      return
    }

    const seq = (monthRequestId += 1)
    state.monthLoading = ym
    try {
      const bridge = typeof window !== 'undefined' ? window.orca : null
      if (!bridge || !bridge.plugin || typeof bridge.plugin.request !== 'function') {
        throw new Error(t('bridgeUnavailable'))
      }
      const payload = await bridge.plugin.request(
        'calendar.month',
        { ym, days: RANGE_DAYS },
        { timeoutMs: 15_000 }
      )
      if (seq !== monthRequestId) {
        return
      }
      if (payload && typeof payload.ym === 'string') {
        state.monthCache.set(payload.ym, payload)
        if (currentYm() === payload.ym) {
          applyMonthSessions(payload)
        }
      }
    } catch (error) {
      if (seq === monthRequestId) {
        state.refreshError = t('monthLoadError', { ym, error: formatError(error) })
      }
    } finally {
      if (seq === monthRequestId) {
        state.monthLoading = null
      }
    }
    if (seq === monthRequestId) {
      render({ preserveScroll: true })
    }
  }

  function pickDay(key) {
    if (!key) {
      return
    }
    const date = parseDay(key)
    const now = new Date()
    const targetOffset = (date.getFullYear() - now.getFullYear()) * 12 + (date.getMonth() - now.getMonth())

    if (targetOffset !== state.offset) {
      void switchMonth(targetOffset, key)
      return
    }
    state.selected = key
    state.expanded = null
    render({ preserveScroll: true })
  }

  async function copyText(text, button) {
    if (!text) {
      return
    }
    let ok = false
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text)
        ok = true
      }
    } catch {
      ok = false
    }
    if (!ok) {
      try {
        const area = document.createElement('textarea')
        area.value = text
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        ok = document.execCommand('copy')
        area.remove()
      } catch {
        ok = false
      }
    }
    if (button) {
      const original = button.textContent
      button.textContent = ok ? t('copied') : t('copyFailed')
      setTimeout(() => {
        if (button.isConnected) {
          button.textContent = original
        }
      }, 1500)
    }
  }

  function bindEvents(app) {
    app.addEventListener('click', event => {
      const target = event.target.closest('[data-action]')
      if (!target) {
        return
      }
      const action = target.getAttribute('data-action')

      if (action === 'select-day') {
        pickDay(target.getAttribute('data-day'))
      } else if (action === 'prev-month') {
        void switchMonth(state.offset - 1)
      } else if (action === 'next-month') {
        void switchMonth(state.offset + 1)
      } else if (action === 'today') {
        void switchMonth(0, todayKey())
      } else if (action === 'toggle-mode') {
        state.includeCache = !state.includeCache
        savePref('includeCache', state.includeCache)
        render({ preserveScroll: true })
      } else if (action === 'refresh') {
        loadData(true, { showBusy: true })
      } else if (action === 'toggle-session') {
        const key = target.getAttribute('data-session')
        if (state.expanded === key) {
          state.expanded = null
          render({ preserveScroll: true })
        } else {
          state.expanded = key
          if (!state.details.has(key) && !state.detailLoading.has(key)) {
            void loadSessionDetail(key)
          }
          render({ preserveScroll: true })
        }
      } else if (action === 'copy-resume') {
        const button = target.closest('.hd-copy-btn')
        copyText(target.getAttribute('data-copy') || '', button)
      }
    })
  }

  /* ───────────── loading ───────────── */

  async function loadSessionDetail(key) {
    if (state.detailLoading.has(key)) {
      return
    }
    state.detailLoading.add(key)
    state.detailErrors.delete(key)
    try {
      const bridge = typeof window !== 'undefined' ? window.orca : null
      if (!bridge || !bridge.plugin || typeof bridge.plugin.request !== 'function') {
        throw new Error(t('bridgeUnavailable'))
      }
      const detail = await bridge.plugin.request(
        'calendar.session',
        { key, days: RANGE_DAYS },
        { timeoutMs: 15_000 }
      )
      state.details.set(key, detail || null)
    } catch (error) {
      state.detailErrors.set(key, formatError(error))
    } finally {
      state.detailLoading.delete(key)
      if (state.expanded === key) {
        render({ preserveScroll: true })
      }
    }
  }

  async function loadData(force, options = {}) {
    const seq = (requestId += 1)
    const hadData = Boolean(state.data)

    if (!hadData) {
      state.loading = true
      state.error = null
      render()
    } else if (options.showBusy !== false) {
      state.refreshing = true
      state.refreshError = null
      render({ preserveScroll: true })
    }

    try {
      const bridge = typeof window !== 'undefined' ? window.orca : null
      if (!bridge || !bridge.plugin || typeof bridge.plugin.request !== 'function') {
        throw new Error(t('bridgeUnavailable'))
      }
      const requestedYm = currentYm()
      const data = await bridge.plugin.request(
        'calendar.data',
        { days: RANGE_DAYS, force: Boolean(force), ym: requestedYm },
        { timeoutMs: 30_000 }
      )
      if (seq !== requestId) {
        return
      }
      applyData(data)
      if (currentYm() !== requestedYm) {
        void switchMonth(state.offset, state.selected)
      }
    } catch (error) {
      if (seq !== requestId) {
        return
      }
      state.loading = false
      state.refreshing = false
      if (!hadData) {
        state.error = formatError(error)
      } else {
        state.refreshError = formatError(error)
      }
      render({ preserveScroll: hadData })
    }
  }

  function startAutoRefresh() {
    if (refreshTimer) {
      clearInterval(refreshTimer)
    }
    refreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadData(false, { showBusy: false })
      }
    }, 120_000)

    document.addEventListener('visibilitychange', () => {
      if (
        document.visibilityState === 'visible' &&
        state.data &&
        Date.now() - (state.data.generatedAt || 0) > 60_000
      ) {
        loadData(false, { showBusy: false })
      }
    })
  }

  function init() {
    const app = document.getElementById('app')
    if (!app) {
      return
    }
    document.documentElement.lang = LANG === 'zh' ? 'zh-CN' : 'en'
    document.title = t('pageTitle')
    bindEvents(app)
    state.selected = todayKey()
    void loadData(false, { showBusy: false })
    startAutoRefresh()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init)
  } else {
    init()
  }
})()
