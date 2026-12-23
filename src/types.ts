export type SessionCostSource = 'actual' | 'backend' | 'price'

/** Lightweight session row sent with a month payload. */
export type CalendarSession = {
  /** Stable key: `${agent}:${sessionId}`; multi-day sessions use `${key}@YYYY-MM-DD` per active day. */
  key: string
  agent: string
  model: string | null
  title: string
  /** Session start (or first activity of the day for a day slice), Unix ms. */
  startedAt: number
  /** Last known activity / end, Unix ms. */
  endedAt: number | null
  /** Timestamp used to place the session on a calendar day (local time). */
  dayTs: number
  inputTokens: number | null
  outputTokens: number | null
  cacheReadTokens: number | null
  cacheWriteTokens: number | null
  /** All processed tokens: input + output + cache read + cache write. */
  totalTokens: number
  apiCalls: number | null
  toolCalls: number | null
  costUsd: number | null
  costEstimated: boolean
  /** True when input/output/cache breakdown exists (Hermes state.db). */
  hasBreakdown: boolean
  /** Project folder name derived from cwd; avoids shipping full paths in the list. */
  project: string
  /** Hermes cron jobs and Orca background jobs (Look around / Tidy-up). */
  routine: boolean
}

/** Full session record kept by the worker and fetched when a row is expanded. */
export type FullSession = CalendarSession & {
  id: string
  reasoningTokens: number | null
  messageCount: number | null
  costSource: SessionCostSource | null
  cwd: string | null
  branch: string | null
  source: string | null
  resumeCommand: string | null
}

/** Per-day aggregate kept for the whole range (small, mode-independent). */
export type DayStats = {
  sessions: number
  routineSessions: number
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  /** All processed tokens (含缓存). */
  all: number
  /** Billed tokens: input + output; sessions without breakdown use their total. */
  billed: number
  cost: number
  hasCost: boolean
  estimated: boolean
  apiCalls: number
  toolCalls: number
  unknownCostSessions: number
  unknownBreakdownSessions: number
}

export type MonthPayload = {
  ym: string
  sessions: CalendarSession[]
}

export type CalendarSources = {
  hermes: { available: boolean; path: string | null; sessions: number; error: string | null }
  vault: { available: boolean; path: string | null; sessions: number; error: string | null }
  summaries: { available: boolean; path: string | null; days: number }
}

export type BaseData = {
  generatedAt: number
  rangeDays: number
  today: string
  summaries: Record<string, string>
  /** Which agents a daily summary covers: `all-agents` when Hermes summarized Orca agents too. */
  summaryScopes: Record<string, string>
  summaryGeneratedAt: string | null
  sources: CalendarSources
  warnings: string[]
}

/** Worker-side payload: metadata plus every full session record. */
export type CollectedData = BaseData & {
  sessions: FullSession[]
}

/** Panel-facing payload: compact daily aggregates plus one month of sessions. */
export type CalendarData = BaseData & {
  dayStats: Record<string, DayStats>
  /** 7 weekdays × 24 hours session-start counts across the range. */
  hourHeat: number[][]
  month: MonthPayload
}
