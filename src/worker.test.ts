import { assert, test } from 'orca/testing'
import type { CollectedData, FullSession } from './types'
import { createCalendarRequestHandler, createCalendarService } from './worker'

function fakeSession(overrides: Partial<FullSession> = {}): FullSession {
  return {
    key: 'hermes:h1',
    agent: 'hermes',
    model: 'deepseek-v4.1-flash',
    title: '测试会话',
    startedAt: new Date(2026, 11, 22, 9, 0, 0).getTime(),
    endedAt: new Date(2026, 11, 22, 9, 5, 0).getTime(),
    dayTs: new Date(2026, 11, 22, 9, 0, 0).getTime(),
    inputTokens: 100,
    outputTokens: 50,
    cacheReadTokens: 20,
    cacheWriteTokens: 0,
    totalTokens: 170,
    apiCalls: 1,
    toolCalls: 1,
    costUsd: 0.001,
    costEstimated: true,
    hasBreakdown: true,
    project: 'proj',
    id: 'h1',
    reasoningTokens: 0,
    messageCount: 2,
    costSource: 'price',
    cwd: 'D:/proj',
    branch: null,
    source: 'desktop',
    resumeCommand: 'hermes --resume h1',
    ...overrides
  }
}

function fakeData(days: number, generatedAt: number): CollectedData {
  const dayTs = new Date(2026, 11, 22, 9, 0, 0).getTime()
  return {
    generatedAt,
    rangeDays: days,
    today: '2026-12-22',
    sessions: [fakeSession({ startedAt: dayTs, endedAt: dayTs, dayTs })],
    summaries: { '2026-12-22': '测试小结' },
    summaryGeneratedAt: null,
    sources: {
      hermes: { available: false, path: null, sessions: 0, error: null },
      vault: { available: false, path: null, sessions: 0, error: null },
      summaries: { available: false, path: null, days: 0 }
    },
    warnings: []
  }
}

test('caches results briefly and force bypasses the cache', async () => {
  let clock = 1_000_000
  let calls = 0
  const handle = createCalendarRequestHandler({
    now: () => clock,
    cacheTtlMs: 15_000,
    collect: options => {
      calls += 1
      return fakeData(options.days ?? 0, options.now ?? 0)
    }
  })

  const first = await handle({ days: 190, ym: '2026-12' })
  const second = await handle({ days: 190, ym: '2026-12' })
  assert.equal(calls, 1)
  assert.equal(first.generatedAt, 1_000_000)
  assert.deepEqual(second, first)
  assert.equal(first.month.ym, '2026-12')
  assert.equal(first.month.sessions.length, 1)
  assert.equal(first.dayStats['2026-12-22'].sessions, 1)
  assert.equal(first.dayStats['2026-12-22'].all, 170)
  assert.equal(first.dayStats['2026-12-22'].billed, 150)
  assert.equal(first.hourHeat[1][9], 1)
  // Panel session rows omit full-record fields.
  assert.equal('resumeCommand' in first.month.sessions[0], false)
  assert.equal(first.month.sessions[0].project, 'proj')

  clock += 15_001
  const third = await handle({ days: 190, ym: '2026-12' })
  assert.equal(calls, 2)
  assert.equal(third.generatedAt, clock)

  const forced = await handle({ days: 190, ym: '2026-12', force: true })
  assert.equal(calls, 3)
  assert.equal(forced.generatedAt, clock)
})

test('clamps days and deduplicates concurrent requests', async () => {
  let calls = 0
  const handle = createCalendarRequestHandler({
    collect: options => {
      calls += 1
      return fakeData(options.days ?? 0, options.now ?? 0)
    }
  })

  const [a, b] = await Promise.all([handle({ days: 1 }), handle({ days: 7 })])
  assert.equal(calls, 1)
  assert.equal(a.rangeDays, 7)
  assert.equal(b.rangeDays, 7)
  assert.equal(a.month.ym, '2026-12')
  assert.equal(await Promise.resolve(a.month.sessions.length), 1)
})

test('month and session detail reuse the cached data', async () => {
  let calls = 0
  const service = createCalendarService({
    collect: options => {
      calls += 1
      return fakeData(options.days ?? 0, options.now ?? 0)
    }
  })

  await service.data({ days: 190, ym: '2026-12' })
  const month = await service.month({ ym: '2026-11', days: 190 })
  assert.equal(calls, 1)
  assert.equal(month.ym, '2026-11')
  assert.deepEqual(month.sessions, [])

  const detail = await service.session({ key: 'hermes:h1', days: 190 })
  assert.equal(calls, 1)
  assert.equal(detail?.resumeCommand, 'hermes --resume h1')
  assert.equal(detail?.id, 'h1')
  assert.equal(await service.session({ key: 'missing', days: 190 }), null)
  assert.equal(await service.session(undefined), null)
})
