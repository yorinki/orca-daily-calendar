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
    routine: false,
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
    summaryScopes: { '2026-12-22': 'all-agents' },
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
  assert.equal(first.dayStats['2026-12-22'].routineSessions, 0)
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
  assert.deepEqual(await service.session({ key: 'hermes:h1@2026-12-22', days: 190 }), detail)
  assert.equal(await service.session({ key: 'missing', days: 190 }), null)
  assert.equal(await service.session(undefined), null)
})

test('session detail merges multi-day slices back into the whole session', async () => {
  const day1 = new Date(2026, 11, 21, 10, 0, 0).getTime()
  const day2 = new Date(2026, 11, 22, 11, 0, 0).getTime()
  const slices = [
    fakeSession({
      key: 'hermes:h1@2026-12-21',
      startedAt: day1,
      endedAt: day1 + 600_000,
      dayTs: day1,
      inputTokens: 60,
      outputTokens: 40,
      cacheReadTokens: 10,
      totalTokens: 110,
      apiCalls: 1,
      toolCalls: 2,
      costUsd: 0.002,
      messageCount: 4
    }),
    fakeSession({
      key: 'hermes:h1@2026-12-22',
      startedAt: day2,
      endedAt: day2 + 300_000,
      dayTs: day2,
      inputTokens: 30,
      outputTokens: 20,
      cacheReadTokens: 5,
      totalTokens: 55,
      apiCalls: 1,
      toolCalls: 1,
      costUsd: 0.001,
      messageCount: 4
    })
  ]
  const service = createCalendarService({
    collect: (options): CollectedData => ({
      ...fakeData(options.days ?? 0, options.now ?? 0),
      sessions: slices
    })
  })

  const detail = await service.session({ key: 'hermes:h1@2026-12-22', days: 190 })
  assert.ok(detail)
  assert.equal(detail?.key, 'hermes:h1')
  assert.equal(detail?.totalTokens, 165)
  assert.equal(detail?.inputTokens, 90)
  assert.equal(detail?.outputTokens, 60)
  assert.equal(detail?.cacheReadTokens, 15)
  assert.equal(detail?.apiCalls, 2)
  assert.equal(detail?.toolCalls, 3)
  assert.equal(detail?.messageCount, 4)
  assert.equal(detail?.startedAt, day1)
  assert.equal(detail?.endedAt, day2 + 300_000)
  assert.ok(Math.abs((detail?.costUsd ?? 0) - 0.003) < 1e-9)
  // Changing one slice's routine flag keeps the whole session marked routine.
  slices[1].routine = true
  const marked = await service.session({ key: 'hermes:h1@2026-12-21', days: 190 })
  assert.equal(marked?.routine, true)
})
