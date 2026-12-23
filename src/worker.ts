import type { OrcaWorkerApi } from 'orca/worker'
import {
  clampDays,
  collectCalendarData,
  normalizeYm,
  toMonthPayload,
  toPanelData,
  type CollectOptions
} from './data'
import './protocol'
import type { CalendarData, CollectedData, FullSession, MonthPayload } from './types'

const CACHE_TTL_MS = 15_000

export type CalendarInput = { days?: number; force?: boolean; ym?: string } | undefined
export type MonthInput = { ym: string; days?: number } | undefined
export type SessionInput = { key: string; days?: number } | undefined

export type CalendarHandlerDeps = {
  collect?: (options: CollectOptions) => CollectedData
  now?: () => number
  cacheTtlMs?: number
}

/**
 * Worker-side service with a tiny short-lived cache so opening the panel,
 * switching months or expanding a session does not re-read SQLite every time.
 * `force: true` bypasses the cache.
 */
export function createCalendarService(deps: CalendarHandlerDeps = {}) {
  const collect = deps.collect ?? collectCalendarData
  const now = deps.now ?? Date.now
  const cacheTtlMs = deps.cacheTtlMs ?? CACHE_TTL_MS
  let cache: { at: number; days: number; data: CollectedData } | null = null
  let inflight: { days: number; promise: Promise<CollectedData> } | null = null

  async function load(input?: CalendarInput): Promise<CollectedData> {
    const days = clampDays(input?.days)
    const force = Boolean(input?.force)
    const stamp = now()

    if (!force && cache && cache.days === days && stamp - cache.at < cacheTtlMs) {
      return cache.data
    }

    if (!force && inflight && inflight.days === days) {
      return inflight.promise
    }

    const promise = Promise.resolve()
      .then(() => collect({ days, now: stamp }))
      .then(data => {
        if (cache === null || stamp >= cache.at) {
          cache = { at: stamp, days, data }
        }
        return data
      })
      .finally(() => {
        if (inflight && inflight.promise === promise) {
          inflight = null
        }
      })

    inflight = { days, promise }
    return promise
  }

  async function data(input?: CalendarInput): Promise<CalendarData> {
    const collected = await load(input)
    const ym = normalizeYm(input?.ym, collected.today)
    return toPanelData(collected, ym)
  }

  async function month(input?: MonthInput): Promise<MonthPayload> {
    const collected = await load({ days: input?.days })
    return toMonthPayload(collected, normalizeYm(input?.ym, collected.today))
  }

  async function session(input?: SessionInput): Promise<FullSession | null> {
    const requestedKey = input && typeof input.key === 'string' ? input.key : ''
    if (!requestedKey) {
      return null
    }
    // Day slices are keyed `${baseKey}@YYYY-MM-DD`; the detail shows the whole session.
    const baseKey = requestedKey.replace(/@\d{4}-\d{2}-\d{2}$/, '')
    const collected = await load({ days: input?.days })
    const matches = collected.sessions.filter(
      item => item.key === baseKey || item.key === requestedKey || item.key.startsWith(`${baseKey}@`)
    )

    if (matches.length === 0) {
      return null
    }

    if (matches.length === 1) {
      return { ...matches[0] }
    }

    const first = matches[0]
    const sumNullable = (pick: (item: FullSession) => number | null): number | null =>
      matches.every(item => pick(item) !== null)
        ? matches.reduce((sum, item) => sum + (pick(item) ?? 0), 0)
        : null
    const maxNullable = (pick: (item: FullSession) => number | null): number | null => {
      const values = matches.map(pick).filter((value): value is number => value !== null)
      return values.length ? Math.max(...values) : null
    }
    const startedAt = Math.min(...matches.map(item => item.startedAt))
    const endedAt = Math.max(...matches.map(item => item.endedAt ?? item.startedAt))

    return {
      ...first,
      key: baseKey,
      startedAt,
      endedAt,
      dayTs: startedAt,
      inputTokens: sumNullable(item => item.inputTokens),
      outputTokens: sumNullable(item => item.outputTokens),
      cacheReadTokens: sumNullable(item => item.cacheReadTokens),
      cacheWriteTokens: sumNullable(item => item.cacheWriteTokens),
      reasoningTokens: sumNullable(item => item.reasoningTokens),
      totalTokens: matches.reduce((sum, item) => sum + item.totalTokens, 0),
      apiCalls: sumNullable(item => item.apiCalls),
      toolCalls: sumNullable(item => item.toolCalls),
      costUsd: sumNullable(item => item.costUsd),
      messageCount: maxNullable(item => item.messageCount),
      routine: matches.some(item => item.routine)
    }
  }

  return { data, month, session }
}

/** Convenience wrapper used by tests: the `calendar.data` request handler. */
export function createCalendarRequestHandler(deps: CalendarHandlerDeps = {}) {
  const service = createCalendarService(deps)
  return (input?: CalendarInput): Promise<CalendarData> => service.data(input)
}

export default function activate(orca: OrcaWorkerApi): void {
  const service = createCalendarService()
  orca.panels.handle('calendar.data', input => service.data(input))
  orca.panels.handle('calendar.month', input => service.month(input))
  orca.panels.handle('calendar.session', input => service.session(input))
  orca.log('[daily-calendar] worker ready')
}
