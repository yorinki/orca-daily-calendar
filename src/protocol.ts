import type { CalendarData, FullSession, MonthPayload } from './types'

export {}

declare module 'orca' {
  interface PluginRequests {
    /** Reads and aggregates local session data; includes sessions for `ym` (defaults to today's month). */
    'calendar.data': {
      input: { days?: number; force?: boolean; ym?: string } | undefined
      output: CalendarData
    }
    /** Fetches one month's lightweight session list from the worker's cached range data. */
    'calendar.month': {
      input: { ym: string; days?: number }
      output: MonthPayload
    }
    /** Fetches the full record of one session when its row is expanded. */
    'calendar.session': {
      input: { key: string; days?: number }
      output: FullSession | null
    }
  }
}
