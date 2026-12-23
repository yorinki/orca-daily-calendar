/* Daily calendar panel for Orca. Plain browser JS: no build step, no dependencies. */
;(() => {
  'use strict'

  const RANGE_DAYS = 190
  const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']
  const DAY_MS = 86_400_000
  const PALETTE = ['#5b8def', '#9b6bff', '#14b8a6', '#f59e0b', '#ef6b6b', '#22a6f2', '#ec4899', '#84cc16']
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
      return '未知模型'
    }
    return raw.replace(/^[^/]+\//, '').replace(/\[[^\]]*\]$/, '') || '未知模型'
  }

  function sessionColorKey(session) {
    return session.model ? modelFamily(session.model) : session.agent || 'unknown'
  }

  function durationMinutes(session) {
    const endTs = session.endedAt || session.startedAt
    return Math.max(1, Math.round((endTs - session.startedAt) / 60_000))
  }

  function agentLabel(agent) {
    return AGENT_LABELS[agent] || agent || '未知'
  }

  function mondayIndex(date) {
    return (date.getDay() + 6) % 7
  }

  function weekdayLabel(date) {
    return `周${WEEKDAYS[mondayIndex(date)]}`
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
      return '未知错误'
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
    return state.includeCache ? '含缓存' : '计费'
  }

  function workSessionCount(stats) {
    return Math.max(0, (Number(stats.sessions) || 0) - (Number(stats.routineSessions) || 0))
  }

  function headerHtml(view) {
    const stats = view.monthStats
    const weekHint =
      view.offset === 0
        ? `第 ${Math.ceil((view.now.getDate() + view.firstPad) / 7)} 周`
        : `${view.daysInMonth} 天`
    const monthTokens = stats.tokens
    const workCount = workSessionCount(stats)
    const routineCount = stats.routineSessions

    return `
      <header class="hd-head">
        <div class="hd-heading">
          <div class="hd-title">
            <h1>${view.year} 年 ${view.month + 1} 月</h1>
            <span class="hd-badge">每日日历</span>
            <span class="hd-week">${weekHint}</span>
          </div>
          <div class="hd-sub">
            <b>${view.activeDays} 天活跃</b> · ${workCount} 个工作会话${
              routineCount > 0 ? `（另 ${routineCount} 个定时/后台）` : ''
            } · ${fmtTok(monthTokens)} token（${modeLabel()}）${stats.estimated ? ' · 费用含估算' : ''}
          </div>
        </div>
        <div class="hd-actions">
          <button type="button" class="hd-btn${state.includeCache ? ' is-on' : ''}" data-action="toggle-mode"
            title="${state.includeCache ? '当前：输入+输出+缓存读写；点击切换为计费口径' : '当前：输入+输出（计费）；点击切换为含缓存口径'}">
            ${state.includeCache ? '含缓存' : '计费'}
          </button>
          <div class="hd-nav">
            <button type="button" class="hd-btn hd-icon-btn" data-action="prev-month" title="上个月" aria-label="上个月">‹</button>
            <button type="button" class="hd-btn${view.offset === 0 ? ' is-on' : ''}" data-action="today" title="回到本月">今天</button>
            <button type="button" class="hd-btn hd-icon-btn" data-action="next-month" title="下个月" aria-label="下个月">›</button>
          </div>
          <button type="button" class="hd-btn${state.refreshing ? ' is-busy' : ''}" data-action="refresh"
            title="重新读取本机会话数据" aria-label="刷新">${state.refreshing ? '刷新中…' : '刷新'}</button>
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
        ? `日均 ${money(stats.cost / Math.max(1, view.activeDays))}`
        : '—'
    const costHint =
      stats.hasCost && stats.unknownCostSessions > 0
        ? `${stats.unknownCostSessions} 个会话无费用明细`
        : stats.estimated
          ? '含按官方价快照估算的部分'
          : ''

    return `
      <div class="hd-kpis">
        ${kpiHtml({
          deltaValue: delta(workCount, prevWorkCount),
          label: '工作会话',
          sub: `${routineCount > 0 ? `${routineCount} 个定时/后台 · ` : ''}${stats.apiCalls} 次 API 调用`,
          value: workCount
        })}
        ${kpiHtml({
          deltaValue: delta(tokens, prevTokens),
          label: `Token（${modeLabel()}）`,
          sub: `↑${fmtTok(stats.input)} ↓${fmtTok(stats.output)} · 缓存 ${fmtTok(stats.cacheRead + stats.cacheWrite)}`,
          value: fmtTok(tokens)
        })}
        ${kpiHtml({
          deltaValue: delta(stats.cost, prev.cost),
          hint: costHint,
          label: `费用${stats.estimated ? '（含估算）' : ''}`,
          sub: costSub,
          value: costText
        })}
        ${kpiHtml({
          label: '活跃天数',
          sub: `共 ${view.daysInMonth} 天 · 上一月 ${view.prevActiveDays} 天`,
          value: view.activeDays
        })}
        ${kpiHtml({
          label: '最忙一天',
          sub: view.busiest.tokens > 0 ? `${fmtTok(view.busiest.tokens)} token` : '还没有记录',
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
    const titles = [...new Set(ordered.map(session => String(session.title || '').trim()).filter(Boolean))]
    if (!titles.length) {
      return ''
    }
    if (titles.length === 1) {
      return clipText(titles[0], 19)
    }
    return `${clipText(titles[0], 10)}；${clipText(titles[1], 10)}`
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
      const title = String(session.title || '').trim()
      if (title) {
        let entry = group.entries.get(title)
        if (!entry) {
          entry = { title, tokens: 0, agents: new Set() }
          group.entries.set(title, entry)
        }
        entry.tokens += weight
        entry.agents.add(agentLabel(session.agent))
      }
    }

    const orderedGroups = [...groups.values()].sort((a, b) => b.tokens - a.tokens || b.sessions - a.sessions)
    const rows = orderedGroups
      .slice(0, 4)
      .map(group => {
        const entries = [...group.entries.values()].sort((a, b) => b.tokens - a.tokens)
        const shown = entries.slice(0, 3).map(entry => esc(clipText(entry.title, 44)))
        let titles = shown.join('、')
        if (entries.length > shown.length) {
          titles += ` 等 ${entries.length} 项`
        }
        if (!titles) {
          titles = `${group.sessions} 个会话`
        }
        return `<div class="hd-digest-row">
          <div class="hd-digest-head"><b>${esc(group.project)}</b><span>${esc([...group.agents].join(' / '))}</span></div>
          <div class="hd-digest-titles">${titles}</div>
        </div>`
      })
      .join('')
    const more =
      orderedGroups.length > 4
        ? `<div class="hd-digest-more">另有 ${orderedGroups.length - 4} 个项目</div>`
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
        ? `${cell.key}\n${fmtTok(tokens)} token（${modeLabel()}）\n输入 ${fmtTok(stats.input)} · 输出 ${fmtTok(stats.output)} · 缓存 ${fmtTok(stats.cacheRead + stats.cacheWrite)}\n${workCount} 个工作会话${
            stats.routineSessions ? ` · ${stats.routineSessions} 个定时/后台` : ''
          }${stats.apiCalls ? ` · ${stats.apiCalls} 次 API` : ''}${stats.toolCalls ? ` · ${stats.toolCalls} 次工具` : ''}${cost ? `\n${cost.estimated ? '≈' : ''}${money(cost.value)}` : ''}`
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
              ? `<span class="hd-daytitle is-faint">${workCount > 0 ? `${workCount} 个工作会话` : `${stats.sessions} 个会话`}</span>`
              : ''
        }
        ${visibleCount > 1 ? `<span class="hd-daymore">+${visibleCount - 1} 个会话</span>` : ''}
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
    return `<div class="hd-legend"><span>少</span>${swatches}<span>多</span><span class="hd-legend-spacer">单日最高 ${fmtTok(maxTokens)} token</span></div>`
  }

  function calendarCardHtml(view) {
    return `
      <section class="hd-card">
        <header class="hd-card-head">
          <div class="hd-card-title"><i></i>月历<span class="hd-card-hint">点击任意一天看详情</span></div>
          <span class="hd-card-hint">${workSessionCount(view.monthStats) ? `${workSessionCount(view.monthStats)} 个工作会话` : ''}</span>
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
        return `<span title="${esc(`${hhmm(session.startedAt)}–${hhmm(endTs)} · ${session.title || ''}`)}"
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
      return `<div class="hd-session-detail"><div class="hd-empty">加载详情失败：${esc(state.detailErrors.get(key))}</div></div>`
    }
    if (state.detailLoading.has(key) || !state.details.has(key)) {
      return `<div class="hd-session-detail"><div class="hd-empty">正在加载详情…</div></div>`
    }
    const detail = state.details.get(key)
    if (!detail) {
      return `<div class="hd-session-detail"><div class="hd-empty">未找到这条会话的详情</div></div>`
    }

    const isHermes = detail.hasBreakdown
    const tokensText = `${fmtTok(tokensOf(detail))} token（${modeLabel()}）`
    const fields = [
      detailItem('会话 ID', detail.id),
      detailItem('Agent', agentLabel(detail.agent)),
      detailItem('类型', detail.routine ? '定时 / 后台' : '工作会话'),
      detailItem('模型', detail.model || '未知'),
      detailItem('项目', detail.cwd || detail.project || '—'),
      detailItem('分支', detail.branch || '—'),
      detailItem('时间', `${hhmm(detail.startedAt)} – ${hhmm(detail.endedAt || detail.startedAt)}`),
      detailItem('消息数', detail.messageCount !== null && detail.messageCount !== undefined ? String(detail.messageCount) : ''),
      detailItem('API 调用', detail.apiCalls !== null && detail.apiCalls !== undefined ? String(detail.apiCalls) : ''),
      detailItem('工具调用', detail.toolCalls !== null && detail.toolCalls !== undefined ? String(detail.toolCalls) : ''),
      detailItem('Token', tokensText),
      isHermes ? detailItem('输入', fmtTok(detail.inputTokens)) : '',
      isHermes ? detailItem('输出', fmtTok(detail.outputTokens)) : '',
      isHermes ? detailItem('缓存读', fmtTok(detail.cacheReadTokens)) : '',
      isHermes ? detailItem('缓存写', fmtTok(detail.cacheWriteTokens)) : '',
      detail.reasoningTokens ? detailItem('推理', fmtTok(detail.reasoningTokens)) : '',
      typeof detail.costUsd === 'number'
        ? detailItem('费用', `${detail.costEstimated ? '≈' : ''}${money(detail.costUsd)}${detail.costSource === 'price' ? '（按官方价估算）' : ''}`)
        : detailItem('费用', '无明细'),
      !isHermes && detail.totalTokens ? detailItem('说明', '该会话来自 Orca 索引，只有总 token') : ''
    ]
      .filter(Boolean)
      .join('')

    const resume = detail.resumeCommand
      ? `<div class="hd-detail-item is-wide"><span>恢复命令</span>
          <div class="hd-resume"><code>${esc(detail.resumeCommand)}</code>
          <button type="button" class="hd-copy-btn" data-action="copy-resume" data-copy="${esc(detail.resumeCommand)}">复制</button></div>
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
      session.routine ? '<span class="hd-chip hd-chip-routine">后台</span>' : '',
      `<span class="hd-chip"><i style="background:${colorFor(sessionColorKey(session))}"></i>${esc(chipLabel)}</span>`,
      `<span>${fmtTok(tokens)} tok</span>`,
      session.toolCalls !== null && session.toolCalls !== undefined ? `<span>${session.toolCalls} 工具</span>` : '',
      `<span>${minutes} 分钟</span>`,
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
            <span class="hd-session-title">${esc(session.title || sessionIdOf(session))}</span>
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
          ? `另 ${stats.unknownBreakdownSessions} 条无明细`
          : `${stats.unknownBreakdownSessions} 条无明细`
        : ''
    const costNote =
      stats.unknownCostSessions > 0 && stats.hasCost
        ? `另 ${stats.unknownCostSessions} 条无费用`
        : stats.unknownCostSessions > 0 && stats.sessions > 0
          ? '无费用明细'
          : ''
    const workCount = Math.max(0, stats.sessions - stats.routineSessions)
    const metaParts = [`${workCount} 个工作会话`]
    if (stats.routineSessions > 0) {
      metaParts.push(`${stats.routineSessions} 个定时/后台`)
    }
    if (stats.apiCalls > 0) {
      metaParts.push(`${stats.apiCalls} 次 API`)
    }
    if (stats.toolCalls > 0) {
      metaParts.push(`${stats.toolCalls} 次工具`)
    }

    return `
      <section class="hd-card">
        <header class="hd-card-head">
          <div class="hd-card-title"><i></i>当天详情</div>
          <span class="hd-card-hint">${isToday ? '今天' : weekdayLabel(date)}</span>
        </header>
        <div class="hd-hero">
          <div>
            <div class="hd-hero-date">${date.getMonth() + 1}/${date.getDate()}<small>${weekdayLabel(date)}</small></div>
            <div class="hd-hero-meta">${esc(metaParts.join(' · '))}</div>
          </div>
          <div class="hd-hero-tok">
            <b>${fmtTok(stats.tokens)}</b>
            <span>token（${modeLabel()}）</span>
          </div>
        </div>
        ${
          digest
            ? `<div class="hd-story">
                <div class="hd-story-head"><b>当天工作</b>合并各 Agent 会话 · ${workSessions.length} 条</div>
                ${digest}
              </div>`
            : ''
        }
        ${
          showHermesSummary
            ? `<div class="hd-story">
                <div class="hd-story-head"><b>AI 小结</b>${allAgentSummary ? '合并 Orca 各 Agent 会话生成' : '按 Hermes 会话生成'}</div>
                <div>${esc(summary)}</div>
              </div>`
            : ''
        }
        <div class="hd-pills">
          <div class="hd-pill" title="${esc(breakdownNote || '输入 token')}">
            <span>输入</span>
            <b>${stats.breakdownSessions > 0 ? fmtTok(stats.input) : '—'}</b>
            ${breakdownNote ? `<span class="hd-pill-note">${esc(breakdownNote)}</span>` : ''}
          </div>
          <div class="hd-pill" title="${esc(breakdownNote || '输出 token')}">
            <span>输出</span>
            <b>${stats.breakdownSessions > 0 ? fmtTok(stats.output) : '—'}</b>
          </div>
          <div class="hd-pill" title="${esc(breakdownNote || '缓存读写 token')}">
            <span>缓存</span>
            <b>${stats.breakdownSessions > 0 ? fmtTok(stats.cacheRead + stats.cacheWrite) : '—'}</b>
          </div>
          <div class="hd-pill is-accent" title="${esc(costNote || '费用')}">
            <span>费用${stats.estimated ? '（估算）' : ''}</span>
            <b>${costText}</b>
            ${costNote ? `<span class="hd-pill-note">${esc(costNote)}</span>` : ''}
          </div>
        </div>
        ${
          ordered.length
            ? `${hourStripHtml(ordered, date.getTime())}
               <div class="hd-sessions">${ordered.map(sessionRowHtml).join('')}</div>`
            : '<div class="hd-empty">这一天没有会话记录</div>'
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
            const tip = `${day.key}\n${fmtTok(tokens)} token（${modeLabel()}）· ${day.stats.sessions} 个会话${
              day.cost && day.cost.value ? `\n${day.cost.estimated ? '≈' : ''}${money(day.cost.value)}` : ''
            }`
            return `<div class="hd-bar${isToday ? ' is-today' : ''}" title="${esc(tip)}">
              <i style="height:${Math.min(100, height).toFixed(1)}%;opacity:${tokens > 0 ? 1 : 0.35}"></i>
              <b>${label}</b>
            </div>`
          })
          .join('')
      : '<div class="hd-empty">这个月没有数据</div>'

    return `
      <section class="hd-card">
        <header class="hd-card-head">
          <div class="hd-card-title"><i></i>每日 token<span class="hd-card-hint">${view.month + 1} 月</span></div>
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
          `<div class="hd-heat-row"><em>${WEEKDAYS[weekday]}</em>${row
            .map((value, hour) => {
              const count = Number(value) || 0
              const background =
                count === 0
                  ? 'color-mix(in oklab, var(--cal-border) 45%, transparent)'
                  : `color-mix(in oklab, var(--cal-accent) ${Math.round(14 + (count / max) * 74)}%, transparent)`
              return `<span class="hd-heat-cell" style="background:${background}" title="${esc(`周${WEEKDAYS[weekday]} ${pad2(hour)}:00 · ${count} 个会话`)}"></span>`
            })
            .join('')}</div>`
      )
      .join('')

    return `
      <section class="hd-card">
        <header class="hd-card-head">
          <div class="hd-card-title"><i></i>活跃时段<span class="hd-card-hint">近 ${state.data.rangeDays || RANGE_DAYS} 天</span></div>
        </header>
        ${
          hasSessions
            ? `<div class="hd-heat">${rows}</div>
               <div class="hd-heat-axis">${['00', '06', '12', '18', '23']
                 .map(label => `<span>${label}:00</span>`)
                 .join('')}</div>`
            : '<div class="hd-empty">还没有会话</div>'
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
      top.push({ model: '其他', tokens: rest, color: 'var(--cal-muted-fg)' })
    }
    const total = top.reduce((sum, row) => sum + row.tokens, 0)

    if (!total) {
      return `
        <section class="hd-card">
          <header class="hd-card-head"><div class="hd-card-title"><i></i>模型构成<span class="hd-card-hint">${view.month + 1} 月</span></div></header>
          <div class="hd-empty">本月还没有模型用量</div>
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
        <header class="hd-card-head"><div class="hd-card-title"><i></i>模型构成<span class="hd-card-hint">${view.month + 1} 月</span></div></header>
        <div class="hd-donut">
          <svg width="108" height="108" viewBox="0 0 108 108" role="img" aria-label="模型构成">
            <circle cx="54" cy="54" fill="none" r="${radius}" stroke="color-mix(in oklab, var(--cal-border) 55%, transparent)" stroke-width="13"></circle>
            ${arcs}
            <text x="54" y="52" text-anchor="middle" fill="var(--cal-fg)" font-size="13" font-weight="600">${fmtTok(total)}</text>
            <text x="54" y="64" text-anchor="middle" fill="var(--cal-muted-fg)" font-size="8">本月 token</text>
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
          `<div class="hd-row" title="${esc(`${item.label} · ${item.sessions} 个会话 · ${fmtTok(item.tokens)} token`)}">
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
      const label = raw || '未知'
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
      monthLabels.push(`<span>${firstOfMonth && (monthCounts.get(month) || 0) >= 2 ? `${month}月` : ''}</span>`)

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
            title="${esc(`${key}${tokens > 0 ? `\n${fmtTok(tokens)} token（${modeLabel()}）` : ''}`)}" style="background:${background}"></button>`
        )
      }
    }

    return `
      <section class="hd-card">
        <header class="hd-card-head"><div class="hd-card-title"><i></i>半年视图<span class="hd-card-hint">点格子跳到那天</span></div></header>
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
    const monthHint = `${view.month + 1} 月`
    return `
      <div class="hd-bottom">
        ${weekHourHeatCardHtml()}
        ${modelDonutCardHtml(view)}
        ${barListCardHtml({
          title: 'Agent 构成',
          hint: monthHint,
          items: groupSessions(view.monthSessions, session => agentLabel(session.agent)),
          emptyText: '本月没有会话'
        })}
        ${barListCardHtml({
          title: '项目 Top',
          hint: monthHint,
          items: groupSessions(view.monthSessions, session => session.project || '未知项目'),
          emptyText: '本月没有项目记录'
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
    const vaultText = vault.available
      ? `<b>Orca 会话索引</b> ${vault.sessions} 条`
      : `<b>Orca 会话索引</b> ${vault.error ? '读取失败' : '未找到'}`
    const hermesText = hermes.available
      ? `<b>Hermes 状态库</b> ${hermes.sessions} 条`
      : `<b>Hermes 状态库</b> ${hermes.error ? '读取失败' : '未找到'}`
    const summaryText = summaries.available
      ? `<b>每日小结</b> ${summaries.days} 天`
      : '<b>每日小结</b> 无'
    const summaryStamp = formatIsoStamp(data.summaryGeneratedAt)
    const rangeDays = (data && data.rangeDays) || RANGE_DAYS

    return `
      <footer class="hd-foot">
        <div>${vaultText} · ${hermesText} · ${summaryText} · 更新于 ${esc(formatStamp(data.generatedAt))}${
          summaryStamp ? `（小结生成于 ${esc(summaryStamp)}）` : ''
        }</div>
        <div>口径：长会话按 Orca 消息索引的每条消息时间拆分到实际活跃的每一天（Token / 费用按消息数比例分摊），其余按会话开始时间（本地时区）归入当天。Token「含缓存」= 输入 + 输出 + 缓存读写，「计费」= 输入 + 输出；没有逐项明细的 Orca 会话在两种口径下都按总 token 计。</div>
        <div>每日摘要：Hermes 定时任务读取 Hermes 与 Orca 其它 Agent 的会话后生成 AI 小结（标注 all-agents），此时直接显示该小结；旧条目或不含其它 Agent 的小结只在 Hermes 会话为主的日期显示，其余日期按各 Agent 工作会话标题自动汇总。定时 / 后台会话（Hermes cron、Look around、Tidy-up）计入 Token 与费用，但不计入工作会话数和每日摘要。费用优先用真实或后端计价，缺失时按内置官方价快照估算（≈）。数据范围：最近 ${rangeDays} 天。</div>
      </footer>`
  }

  function warningsHtml() {
    const warnings = (state.data && Array.isArray(state.data.warnings) && state.data.warnings) || []
    const parts = []
    if (state.refreshError) {
      parts.push(`<div class="hd-banner">刷新失败：${esc(state.refreshError)}（显示上次数据）</div>`)
    }
    if (warnings.length) {
      parts.push(`<div class="hd-banner">${esc(warnings.join('；'))}</div>`)
    }
    return parts.join('')
  }

  function emptyStateHtml() {
    return `
      <div class="hd-card">
        <div class="hd-empty-state">
          <div class="hd-error-title">还没有会话记录</div>
          <div>近 ${(state.data && state.data.rangeDays) || RANGE_DAYS} 天没有找到 Orca 会话索引或 Hermes 会话记录。</div>
          <div>开始一个会话，或者确认本机存在 Orca 的 ai-vault / Hermes 的 state.db 后再刷新。</div>
        </div>
      </div>`
  }

  function buildPageHtml() {
    if (state.loading && !state.data) {
      return `<div class="hd-page"><div class="hd-loading"><span class="hd-spinner" aria-hidden="true"></span><span>正在读取会话数据…</span></div></div>`
    }
    if (state.error && !state.data) {
      return `<div class="hd-page">
        <div class="hd-error">
          <div class="hd-error-title">读取日历数据失败</div>
          <div>${esc(state.error)}</div>
          <button type="button" class="hd-btn" data-action="refresh">重试</button>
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
        throw new Error('Orca 插件桥不可用')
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
        state.refreshError = `加载 ${ym} 月数据失败：${formatError(error)}`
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
      button.textContent = ok ? '已复制' : '复制失败'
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
        throw new Error('Orca 插件桥不可用')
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
        throw new Error('Orca 插件桥不可用')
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
