import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { estimateCostUsd } from './pricing'
import type {
  CalendarData,
  CalendarSession,
  CollectedData,
  DayStats,
  FullSession,
  MonthPayload,
  SessionCostSource
} from './types'

const DAY_MS = 86_400_000
export const DEFAULT_RANGE_DAYS = 190
export const MIN_RANGE_DAYS = 7
export const MAX_RANGE_DAYS = 730

export type CollectOptions = {
  days?: number
  now?: number
  /** Explicit Hermes state.db path(s); null disables Hermes, undefined auto-detects. */
  hermesStateDb?: string | string[] | null
  /** Explicit daily-summaries.json files; undefined auto-detects. */
  summariesFiles?: string[]
  /** Explicit Orca ai-vault parse cache; null disables, undefined auto-detects. */
  vaultDb?: string | null
}

const pad2 = (value: number): string => String(value).padStart(2, '0')

export function dayKey(timestamp: number): string {
  const date = new Date(timestamp)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function clampDays(value: unknown): number {
  const days = Number(value)

  if (!Number.isFinite(days)) {
    return DEFAULT_RANGE_DAYS
  }

  return Math.min(MAX_RANGE_DAYS, Math.max(MIN_RANGE_DAYS, Math.round(days)))
}

function num(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function optionalNum(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const cleaned = value.replace(/\s+/g, ' ').trim()
  return cleaned || null
}

function cleanTitle(value: unknown): string {
  return text(value) || ''
}

function parseDateMs(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return null
    }

    // Epoch seconds (Hermes) vs milliseconds.
    return value < 1e12 ? Math.round(value * 1000) : Math.round(value)
  }

  const parsed = Date.parse(String(value))
  return Number.isFinite(parsed) ? parsed : null
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function uniquePaths(paths: Array<string | null | undefined>): string[] {
  const seen = new Set<string>()
  const result: string[] = []

  for (const item of paths) {
    if (!item) {
      continue
    }

    const key = item.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      result.push(item)
    }
  }

  return result
}

function hermesDirs(): string[] {
  const home = homedir()
  const env = typeof process !== 'undefined' ? process.env : ({} as Record<string, string | undefined>)
  const localAppData = env['LOCALAPPDATA']

  return uniquePaths([
    env['HERMES_HOME'],
    localAppData ? join(localAppData, 'hermes') : null,
    localAppData ? join(localAppData, 'Hermes') : null,
    join(home, 'AppData', 'Local', 'hermes'),
    join(home, 'AppData', 'Local', 'Hermes'),
    join(home, '.hermes'),
    join(home, 'Library', 'Application Support', 'Hermes'),
    join(home, '.local', 'share', 'hermes'),
    join(home, '.config', 'hermes')
  ])
}

function orcaUserDataDirs(): string[] {
  const home = homedir()
  const env = typeof process !== 'undefined' ? process.env : ({} as Record<string, string | undefined>)
  const appData = env['APPDATA']
  const localAppData = env['LOCALAPPDATA']

  return uniquePaths([
    env['ORCA_USER_DATA_DIR'],
    appData ? join(appData, 'orca') : null,
    appData ? join(appData, 'Orca') : null,
    localAppData ? join(localAppData, 'orca') : null,
    localAppData ? join(localAppData, 'Orca') : null,
    join(home, 'AppData', 'Roaming', 'orca'),
    join(home, 'Library', 'Application Support', 'Orca'),
    join(home, '.config', 'orca'),
    join(home, '.orca')
  ])
}

function findHermesStateDbs(): string[] {
  const found: string[] = []

  for (const dir of hermesDirs()) {
    const main = join(dir, 'state.db')
    if (existsSync(main)) {
      found.push(main)
    }

    const profilesDir = join(dir, 'profiles')
    let names: string[] = []

    try {
      names = readdirSync(profilesDir)
    } catch {
      names = []
    }

    for (const name of names) {
      const profileDb = join(profilesDir, name, 'state.db')
      if (existsSync(profileDb)) {
        found.push(profileDb)
      }
    }
  }

  return uniquePaths(found)
}

function defaultSummaryFiles(hermesStateDb: string | null): string[] {
  const candidates = new Set<string>()

  if (hermesStateDb) {
    candidates.add(join(dirname(hermesStateDb), 'daily-summaries.json'))
  }

  for (const dir of hermesDirs()) {
    candidates.add(join(dir, 'daily-summaries.json'))
  }

  return [...candidates].filter(file => existsSync(file))
}

function findVaultDb(): string | null {
  for (const dir of orcaUserDataDirs()) {
    const vaultDir = join(dir, 'ai-vault')

    if (!existsSync(vaultDir)) {
      continue
    }

    let names: string[] = []
    try {
      names = readdirSync(vaultDir)
    } catch {
      continue
    }

    let best: { version: number; file: string } | null = null

    for (const name of names) {
      const match = /^session-parse-cache(?:\.v(\d+))?\.sqlite$/.exec(name)

      if (!match) {
        continue
      }

      const version = match[1] ? Number(match[1]) : 0
      if (!best || version > best.version) {
        best = { version, file: join(vaultDir, name) }
      }
    }

    if (best) {
      return best.file
    }
  }

  return null
}

function projectLabel(cwd: string | null): string {
  if (!cwd) {
    return '未知项目'
  }

  const clean = cwd.replace(/[\\/]+$/, '')

  if (clean.toLowerCase() === homedir().replace(/[\\/]+$/, '').toLowerCase()) {
    return '~'
  }

  const parts = clean
    .split(/[\\/]/)
    .filter(Boolean)

  return parts.length ? parts[parts.length - 1] : cwd
}

function priceCost(
  model: string | null,
  inputTokens: number,
  outputTokens: number,
  cacheReadTokens: number,
  actualCost: number | null,
  backedCost: number | null
): { costUsd: number | null; costEstimated: boolean; costSource: SessionCostSource | null } {
  if (actualCost !== null && actualCost > 0) {
    return { costUsd: actualCost, costEstimated: false, costSource: 'actual' }
  }

  if (backedCost !== null && backedCost > 0) {
    return { costUsd: backedCost, costEstimated: false, costSource: 'backend' }
  }

  const estimated = estimateCostUsd(model, { inputTokens, outputTokens, cacheReadTokens })

  if (estimated !== null) {
    return { costUsd: estimated, costEstimated: true, costSource: 'price' }
  }

  return { costUsd: null, costEstimated: false, costSource: null }
}

function readHermesSessions(
  stateDbPath: string,
  cutoffMs: number
): { sessions: FullSession[]; error: string | null } {
  let db: DatabaseSync | null = null

  try {
    db = new DatabaseSync(stateDbPath, { readOnly: true, timeout: 2000 })
    const columns =
      'id, source, model, started_at, ended_at, last_activity_at, title, message_count, tool_call_count, ' +
      'input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, reasoning_tokens, ' +
      'estimated_cost_usd, actual_cost_usd, api_call_count, cwd'
    const cutoffSeconds = cutoffMs / 1000

    let rows: Record<string, unknown>[]

    try {
      rows = db
        .prepare(`SELECT ${columns} FROM sessions WHERE started_at >= ? AND COALESCE(hidden, 0) = 0 ORDER BY started_at DESC`)
        .all(cutoffSeconds) as Record<string, unknown>[]
    } catch {
      // Older Hermes schemas may not have a `hidden` column.
      rows = db
        .prepare(`SELECT ${columns} FROM sessions WHERE started_at >= ? ORDER BY started_at DESC`)
        .all(cutoffSeconds) as Record<string, unknown>[]
    }

    const sessions: FullSession[] = []

    for (const row of rows) {
      const id = text(row['id'])

      if (!id) {
        continue
      }

      const startedSeconds = optionalNum(row['started_at'])
      const startedAt =
        startedSeconds !== null && startedSeconds > 0 ? parseDateMs(startedSeconds) : null
      if (startedAt === null) {
        continue
      }

      const lastActivityAt = parseDateMs(optionalNum(row['last_activity_at']))
      const endedAt = parseDateMs(optionalNum(row['ended_at'])) ?? lastActivityAt ?? startedAt
      const inputTokens = Math.max(0, num(row['input_tokens']))
      const outputTokens = Math.max(0, num(row['output_tokens']))
      const cacheReadTokens = Math.max(0, num(row['cache_read_tokens']))
      const cacheWriteTokens = Math.max(0, num(row['cache_write_tokens']))
      const reasoningTokens = Math.max(0, num(row['reasoning_tokens']))
      const totalTokens = inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens
      const model = text(row['model'])
      const cwd = text(row['cwd'])
      const cost = priceCost(
        model,
        inputTokens,
        outputTokens,
        cacheReadTokens,
        optionalNum(row['actual_cost_usd']),
        optionalNum(row['estimated_cost_usd'])
      )

      sessions.push({
        key: `hermes:${id}`,
        id,
        agent: 'hermes',
        model,
        title: cleanTitle(row['title']) || '未命名会话',
        startedAt,
        endedAt,
        dayTs: startedAt,
        inputTokens,
        outputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        reasoningTokens,
        totalTokens,
        apiCalls: optionalNum(row['api_call_count']),
        toolCalls: optionalNum(row['tool_call_count']),
        costUsd: cost.costUsd,
        costEstimated: cost.costEstimated,
        hasBreakdown: true,
        project: projectLabel(cwd),
        messageCount: optionalNum(row['message_count']),
        costSource: cost.costSource,
        cwd,
        branch: null,
        source: text(row['source']),
        resumeCommand: null
      })
    }

    return { sessions, error: null }
  } catch (error) {
    return { sessions: [], error: errorMessage(error) }
  } finally {
    db?.close()
  }
}

function vaultCandidate(session: FullSession, existing: FullSession): FullSession {
  if (existing.hasBreakdown) {
    // Hermes state.db is authoritative for a Hermes session; the vault only fills gaps.
    existing.model = existing.model ?? session.model
    if (existing.title === '未命名会话' && session.title !== '未命名会话') {
      existing.title = session.title
    }
    if (existing.project === '未知项目' && session.project !== '未知项目') {
      existing.project = session.project
    }
    existing.cwd = existing.cwd ?? session.cwd
    existing.branch = existing.branch ?? session.branch
    existing.resumeCommand = existing.resumeCommand ?? session.resumeCommand

    if (existing.messageCount === null) {
      existing.messageCount = session.messageCount
    }

    return existing
  }

  // Duplicate vault rows (same agent + session id): keep the freshest / largest one.
  const existingEnd = existing.endedAt ?? 0
  const candidateEnd = session.endedAt ?? 0

  if (candidateEnd > existingEnd || (candidateEnd === existingEnd && session.totalTokens > existing.totalTokens)) {
    return {
      ...session,
      resumeCommand: session.resumeCommand ?? existing.resumeCommand
    }
  }

  existing.resumeCommand = existing.resumeCommand ?? session.resumeCommand
  return existing
}

function readVaultSessions(
  vaultPath: string,
  cutoffMs: number,
  sessionsByKey: Map<string, FullSession>
): { count: number; error: string | null } {
  let db: DatabaseSync | null = null

  try {
    db = new DatabaseSync(vaultPath, { readOnly: true, timeout: 2000 })
    const rows = db.prepare('SELECT session FROM rows').all() as Array<Record<string, unknown>>
    let count = 0

    for (const row of rows) {
      const raw = row['session']

      if (typeof raw !== 'string' || !raw) {
        continue
      }

      let parsed: unknown

      try {
        parsed = JSON.parse(raw)
      } catch {
        continue
      }

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        continue
      }

      const obj = parsed as Record<string, unknown>

      // Subagent transcripts are folded into their parent session by Orca.
      if (obj['subagent']) {
        continue
      }

      const agent = text(obj['agent']) || 'unknown'
      const id = text(obj['sessionId']) || text(obj['id'])

      if (!id) {
        continue
      }

      const createdAt = parseDateMs(obj['createdAt'])
      const updatedAt = parseDateMs(obj['updatedAt']) ?? parseDateMs(obj['modifiedAt'])
      const startedAt = createdAt ?? updatedAt

      if (startedAt === null) {
        continue
      }

      const endedAt = updatedAt ?? startedAt

      if (startedAt < cutoffMs && endedAt < cutoffMs) {
        continue
      }

      const totalTokens = Math.max(0, num(obj['totalTokens']))
      const model = text(obj['model'])
      const title =
        cleanTitle(obj['title']) || cleanTitle(obj['lastUserPrompt']).slice(0, 80) || '未命名会话'
      const messageCount = optionalNum(obj['messageCount'])
      const key = `${agent.toLowerCase()}:${id}`
      const cwd = text(obj['cwd'])
      const candidate: FullSession = {
        key,
        agent: agent.toLowerCase(),
        model,
        title,
        startedAt,
        endedAt,
        dayTs: startedAt >= cutoffMs ? startedAt : endedAt,
        inputTokens: null,
        outputTokens: null,
        cacheReadTokens: null,
        cacheWriteTokens: null,
        totalTokens,
        apiCalls: null,
        toolCalls: null,
        costUsd: null,
        costEstimated: false,
        hasBreakdown: false,
        project: projectLabel(cwd),
        id,
        reasoningTokens: null,
        messageCount,
        costSource: null,
        cwd,
        branch: text(obj['branch']),
        source: 'orca',
        resumeCommand: text(obj['resumeCommand'])
      }
      const existing = sessionsByKey.get(key)
      sessionsByKey.set(key, existing ? vaultCandidate(candidate, existing) : candidate)
      count += 1
    }

    return { count, error: null }
  } catch (error) {
    return { count: 0, error: errorMessage(error) }
  } finally {
    db?.close()
  }
}

function readSummaries(files: string[]): {
  days: Record<string, string>
  generatedAt: string | null
  path: string | null
  count: number
} {
  const days: Record<string, string> = {}
  let generatedAt: string | null = null
  let usedPath: string | null = null
  let count = 0

  for (const file of files) {
    if (!existsSync(file)) {
      continue
    }

    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        continue
      }

      const obj = parsed as Record<string, unknown>
      const rawDays =
        obj['days'] && typeof obj['days'] === 'object' && !Array.isArray(obj['days'])
          ? (obj['days'] as Record<string, unknown>)
          : obj

      for (const [key, value] of Object.entries(rawDays)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
          continue
        }

        let line = ''

        if (typeof value === 'string') {
          line = value
        } else if (value && typeof value === 'object' && !Array.isArray(value)) {
          const entry = value as Record<string, unknown>
          if (typeof entry['line'] === 'string') {
            line = entry['line']
          }
        }

        line = line.replace(/\s+/g, ' ').trim()

        if (line) {
          days[key] = line
          count += 1
          usedPath = usedPath ?? file
        }
      }

      const stamp = text(obj['generated_at'])
      if (stamp && (!generatedAt || stamp > generatedAt)) {
        generatedAt = stamp
      }
    } catch {
      // A malformed summary file should not break the calendar.
    }
  }

  return { days, generatedAt, path: usedPath, count }
}

/**
 * Reads local Orca ai-vault sessions and Hermes state.db sessions, merges them,
 * and returns a compact session list for the calendar panel to aggregate.
 */
export function collectCalendarData(options: CollectOptions = {}): CollectedData {
  const now = typeof options.now === 'number' && Number.isFinite(options.now) ? options.now : Date.now()
  const days = clampDays(options.days)
  const cutoffMs = now - days * DAY_MS
  const warnings: string[] = []
  const sessionsByKey = new Map<string, FullSession>()

  const hermesPaths =
    options.hermesStateDb === null
      ? []
      : Array.isArray(options.hermesStateDb)
        ? options.hermesStateDb
        : typeof options.hermesStateDb === 'string'
          ? [options.hermesStateDb]
          : findHermesStateDbs()
  let hermesSessions = 0
  let hermesError: string | null = null
  let hermesAvailable = false
  let hermesPath: string | null = hermesPaths[0] ?? null

  for (const candidate of hermesPaths) {
    if (!existsSync(candidate)) {
      hermesError = hermesError || '文件不存在'
      continue
    }

    const result = readHermesSessions(candidate, cutoffMs)

    if (result.error) {
      hermesError = hermesError || result.error
      warnings.push(`读取 Hermes 状态库失败（${candidate}）：${result.error}`)
      continue
    }

    hermesAvailable = true
    hermesSessions += result.sessions.length

    for (const session of result.sessions) {
      sessionsByKey.set(session.key, session)
    }
  }

  const vaultPath = options.vaultDb === undefined ? findVaultDb() : options.vaultDb
  let vaultCount = 0
  let vaultError: string | null = null
  let vaultAvailable = false

  if (vaultPath) {
    if (!existsSync(vaultPath)) {
      vaultError = '文件不存在'
    } else {
      const result = readVaultSessions(vaultPath, cutoffMs, sessionsByKey)
      vaultError = result.error
      vaultAvailable = result.error === null
      vaultCount = result.count

      if (result.error) {
        warnings.push(`读取 Orca 会话索引失败：${result.error}`)
      }
    }
  }

  const summaryFiles =
    options.summariesFiles !== undefined ? options.summariesFiles : defaultSummaryFiles(hermesPath)
  const summaries = readSummaries(summaryFiles)
  const sessions = [...sessionsByKey.values()].sort((a, b) => b.startedAt - a.startedAt)
  const summaryDays = Object.keys(summaries.days).length

  return {
    generatedAt: now,
    rangeDays: days,
    today: dayKey(now),
    sessions,
    summaries: summaries.days,
    summaryGeneratedAt: summaries.generatedAt,
    sources: {
      hermes: { available: hermesAvailable, path: hermesPath, sessions: hermesSessions, error: hermesError },
      vault: { available: vaultAvailable, path: vaultPath, sessions: vaultCount, error: vaultError },
      summaries: { available: summaryDays > 0, path: summaries.path, days: summaryDays }
    },
    warnings
  }
}

function toLightSession(session: FullSession): CalendarSession {
  return {
    key: session.key,
    agent: session.agent,
    model: session.model,
    title: session.title,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    dayTs: session.dayTs,
    inputTokens: session.inputTokens,
    outputTokens: session.outputTokens,
    cacheReadTokens: session.cacheReadTokens,
    cacheWriteTokens: session.cacheWriteTokens,
    totalTokens: session.totalTokens,
    apiCalls: session.apiCalls,
    toolCalls: session.toolCalls,
    costUsd: session.costUsd,
    costEstimated: session.costEstimated,
    hasBreakdown: session.hasBreakdown,
    project: session.project
  }
}

/** Validates a `YYYY-MM` month key, falling back to the current month. */
export function normalizeYm(value: unknown, fallbackToday: string): string {
  const textValue = typeof value === 'string' ? value.trim() : ''
  const match = /^(\d{4})-(\d{2})$/.exec(textValue)

  if (!match) {
    return fallbackToday.slice(0, 7)
  }

  const month = Number(match[2])
  if (month < 1 || month > 12) {
    return fallbackToday.slice(0, 7)
  }

  return textValue
}

function emptyDayStats(): DayStats {
  return {
    sessions: 0,
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    all: 0,
    billed: 0,
    cost: 0,
    hasCost: false,
    estimated: false,
    apiCalls: 0,
    toolCalls: 0,
    unknownCostSessions: 0,
    unknownBreakdownSessions: 0
  }
}

function buildDayStats(sessions: FullSession[]): Record<string, DayStats> {
  const byDay: Record<string, DayStats> = {}

  for (const session of sessions) {
    const key = dayKey(session.dayTs)
    const day = byDay[key] ?? (byDay[key] = emptyDayStats())
    day.sessions += 1

    if (session.hasBreakdown) {
      const input = Math.max(0, Number(session.inputTokens) || 0)
      const output = Math.max(0, Number(session.outputTokens) || 0)
      const cacheRead = Math.max(0, Number(session.cacheReadTokens) || 0)
      const cacheWrite = Math.max(0, Number(session.cacheWriteTokens) || 0)
      day.input += input
      day.output += output
      day.cacheRead += cacheRead
      day.cacheWrite += cacheWrite
      day.all += input + output + cacheRead + cacheWrite
      day.billed += input + output
    } else {
      const total = Math.max(0, Number(session.totalTokens) || 0)
      day.all += total
      day.billed += total
      day.unknownBreakdownSessions += 1
    }

    day.apiCalls += Math.max(0, Number(session.apiCalls) || 0)
    day.toolCalls += Math.max(0, Number(session.toolCalls) || 0)

    if (typeof session.costUsd === 'number' && Number.isFinite(session.costUsd)) {
      day.cost += session.costUsd
      day.hasCost = true
      if (session.costEstimated) {
        day.estimated = true
      }
    } else {
      day.unknownCostSessions += 1
    }
  }

  return byDay
}

function buildHourHeat(sessions: FullSession[]): number[][] {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0))

  for (const session of sessions) {
    const date = new Date(session.startedAt)
    if (!Number.isNaN(date.getTime())) {
      grid[(date.getDay() + 6) % 7][date.getHours()] += 1
    }
  }

  return grid
}

/** Projects the worker-side result to the compact panel payload for one month. */
export function toPanelData(collected: CollectedData, ym?: string): CalendarData {
  const monthKey = normalizeYm(ym, collected.today)
  const monthSessions = collected.sessions
    .filter(session => dayKey(session.dayTs).slice(0, 7) === monthKey)
    .map(toLightSession)

  return {
    generatedAt: collected.generatedAt,
    rangeDays: collected.rangeDays,
    today: collected.today,
    summaries: collected.summaries,
    summaryGeneratedAt: collected.summaryGeneratedAt,
    sources: collected.sources,
    warnings: collected.warnings,
    dayStats: buildDayStats(collected.sessions),
    hourHeat: buildHourHeat(collected.sessions),
    month: { ym: monthKey, sessions: monthSessions }
  }
}

/** Returns a single month's lightweight session list from collected data. */
export function toMonthPayload(collected: CollectedData, ym: string): MonthPayload {
  const monthKey = normalizeYm(ym, collected.today)
  return {
    ym: monthKey,
    sessions: collected.sessions
      .filter(session => dayKey(session.dayTs).slice(0, 7) === monthKey)
      .map(toLightSession)
  }
}
