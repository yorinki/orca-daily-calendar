import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { assert, test } from 'orca/testing'
import { clampDays, collectCalendarData, dayKey, isRoutineSession, toPanelData } from './data'

function createFixtures(root: string) {
  const now = new Date(2026, 11, 22, 12, 0, 0).getTime()
  const hermesDb = new DatabaseSync(join(root, 'state.db'))
  hermesDb.exec(`
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY,
      source TEXT,
      model TEXT,
      started_at REAL,
      ended_at REAL,
      last_activity_at REAL,
      title TEXT,
      message_count INTEGER,
      tool_call_count INTEGER,
      input_tokens INTEGER,
      output_tokens INTEGER,
      cache_read_tokens INTEGER,
      cache_write_tokens INTEGER,
      reasoning_tokens INTEGER,
      estimated_cost_usd REAL,
      actual_cost_usd REAL,
      api_call_count INTEGER,
      cwd TEXT,
      hidden INTEGER DEFAULT 0
    )
  `)
  const insertSession = hermesDb.prepare(`
    INSERT INTO sessions (
      id, source, model, started_at, ended_at, last_activity_at, title, message_count,
      tool_call_count, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens,
      reasoning_tokens, estimated_cost_usd, actual_cost_usd, api_call_count, cwd, hidden
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  insertSession.run(
    'h1',
    'desktop',
    'deepseek-v4.1-flash',
    (now - 3_600_000) / 1000,
    (now - 1_800_000) / 1000,
    (now - 1_800_000) / 1000,
    '修 bug',
    10,
    3,
    100_000,
    20_000,
    400_000,
    0,
    1_000,
    0,
    null,
    4,
    'D:/proj',
    0
  )
  insertSession.run(
    'h2',
    'cron',
    'claude-opus-5',
    (now - 2 * 86_400_000) / 1000,
    (now - 2 * 86_400_000 + 60_000) / 1000,
    null,
    null,
    4,
    1,
    1_000,
    500,
    0,
    0,
    0,
    0.5,
    null,
    1,
    null,
    0
  )
  insertSession.run(
    'h3-hidden',
    'cron',
    'deepseek-v4.1-flash',
    (now - 60_000) / 1000,
    null,
    null,
    '隐藏',
    1,
    0,
    9_999,
    9_999,
    0,
    0,
    0,
    0,
    null,
    1,
    null,
    1
  )
  hermesDb.close()

  const vault = new DatabaseSync(join(root, 'vault.sqlite'))
  vault.exec('CREATE TABLE rows (path TEXT PRIMARY KEY, session TEXT)')
  const insertRow = vault.prepare('INSERT INTO rows (path, session) VALUES (?, ?)')
  insertRow.run(
    'hermes-h1',
    JSON.stringify({
      agent: 'hermes',
      sessionId: 'h1',
      title: '修 bug（旧标题）',
      model: 'deepseek-v4.1-flash[1m]',
      createdAt: new Date(now - 3_600_000).toISOString(),
      updatedAt: new Date(now - 1_800_000).toISOString(),
      totalTokens: 0,
      resumeCommand: 'hermes --resume h1',
      cwd: 'D:/proj'
    })
  )
  insertRow.run(
    'claude-c1',
    JSON.stringify({
      agent: 'claude',
      sessionId: 'c1',
      title: '写文档',
      model: 'claude-sonnet-5',
      createdAt: new Date(now - 1_800_000).toISOString(),
      updatedAt: new Date(now - 900_000).toISOString(),
      totalTokens: 500_000,
      messageCount: 12,
      cwd: 'D:/docs',
      branch: 'main',
      resumeCommand: 'claude --resume c1'
    })
  )
  insertRow.run(
    'claude-c2',
    JSON.stringify({
      agent: 'claude',
      sessionId: 'c2',
      title: '跨天旧会话',
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: new Date(now - 600_000).toISOString(),
      totalTokens: 42
    })
  )
  insertRow.run(
    'claude-sub',
    JSON.stringify({
      agent: 'claude',
      sessionId: 'sub',
      title: '子代理',
      subagent: { parent: 'c1' },
      createdAt: new Date(now - 600_000).toISOString(),
      updatedAt: new Date(now - 600_000).toISOString(),
      totalTokens: 999
    })
  )
  insertRow.run('broken', 'not json')
  insertRow.run('empty', 'null')
  vault.close()

  writeFileSync(
    join(root, 'daily-summaries.json'),
    JSON.stringify({
      version: 1,
      generated_at: '2026-12-22T00:00:00Z',
      days: {
        [dayKey(now)]: { line: '  做了 X  ', source: 'ai' },
        '2026-12-21': '字符串格式的小结',
        '2026-12-20': { line: '合并各 Agent 的小结', source: 'ai', scope: 'all-agents' }
      }
    })
  )

  return now
}

test('merges Hermes and Orca vault sessions with summaries', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daily-calendar-'))

  try {
    const now = createFixtures(dir)
    const data = collectCalendarData({
      days: 30,
      now,
      hermesStateDb: join(dir, 'state.db'),
      vaultDb: join(dir, 'vault.sqlite'),
      summariesFiles: [join(dir, 'daily-summaries.json')]
    })

    assert.deepEqual(data.warnings, [])
    assert.equal(data.sources.hermes.available, true)
    assert.equal(data.sources.hermes.sessions, 2)
    assert.equal(data.sources.vault.available, true)
    assert.equal(data.sessions.length, 4)

    const h1 = data.sessions.find(session => session.key === 'hermes:h1')
    assert.ok(h1)
    assert.equal(h1?.title, '修 bug')
    assert.equal(h1?.model, 'deepseek-v4.1-flash')
    assert.equal(h1?.resumeCommand, 'hermes --resume h1')
    assert.equal(h1?.totalTokens, 520_000)
    assert.equal(h1?.hasBreakdown, true)
    assert.equal(h1?.toolCalls, 3)
    assert.equal(h1?.apiCalls, 4)
    assert.equal(h1?.costSource, 'price')
    assert.equal(h1?.costEstimated, true)
    assert.ok(Math.abs((h1?.costUsd ?? 0) - 0.0282) < 1e-9)

    const h2 = data.sessions.find(session => session.key === 'hermes:h2')
    assert.equal(h2?.title, '未命名会话')
    assert.equal(h2?.routine, true)
    assert.equal(h2?.costUsd, 0.5)
    assert.equal(h2?.costSource, 'backend')
    assert.equal(h2?.costEstimated, false)

    const c1 = data.sessions.find(session => session.key === 'claude:c1')
    assert.ok(c1)
    assert.equal(c1?.routine, false)
    assert.equal(c1?.hasBreakdown, false)
    assert.equal(c1?.totalTokens, 500_000)
    assert.equal(c1?.costUsd, null)
    assert.equal(c1?.branch, 'main')
    assert.equal(c1?.resumeCommand, 'claude --resume c1')
    assert.equal(dayKey(c1?.dayTs ?? 0), dayKey(now))

    const c2 = data.sessions.find(session => session.key === 'claude:c2')
    assert.ok(c2)
    assert.equal(dayKey(c2?.dayTs ?? 0), dayKey(now))
    assert.equal(c2?.totalTokens, 42)

    assert.equal(data.summaries[dayKey(now)], '做了 X')
    assert.equal(data.summaries['2026-12-21'], '字符串格式的小结')
    assert.equal(data.summaryScopes['2026-12-20'], 'all-agents')
    assert.equal(data.summaryScopes[dayKey(now)], undefined)
    assert.equal(data.summaryGeneratedAt, '2026-12-22T00:00:00Z')
    assert.equal(data.sources.summaries.days, 3)
    assert.equal(data.today, dayKey(now))
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 })
  }
})

test('degrades gracefully when data sources are missing', () => {
  const data = collectCalendarData({
    days: 30,
    now: new Date(2026, 11, 22, 12, 0, 0).getTime(),
    hermesStateDb: null,
    vaultDb: null,
    summariesFiles: []
  })

  assert.deepEqual(data.sessions, [])
  assert.deepEqual(data.summaries, {})
  assert.deepEqual(data.warnings, [])
  assert.equal(data.sources.hermes.available, false)
  assert.equal(data.sources.vault.available, false)
  assert.equal(data.sources.summaries.available, false)
})

test('clamps the requested range', () => {
  assert.equal(clampDays(undefined), 190)
  assert.equal(clampDays(1), 7)
  assert.equal(clampDays(1000), 730)
  assert.equal(clampDays(45.6), 46)
})

test('classifies background sessions as routine', () => {
  assert.equal(isRoutineSession('hermes', '信息差雷达 · Dec 23 08:12', 'cron'), true)
  assert.equal(isRoutineSession('hermes', '跨天对话', 'desktop'), false)
  assert.equal(isRoutineSession('claude', 'Look around', 'orca'), true)
  assert.equal(isRoutineSession('claude', 'Tidy-up', 'orca'), true)
  assert.equal(isRoutineSession('claude', '修复登录流程', 'orca'), false)
  assert.equal(isRoutineSession('codex', '我想学习投资', 'orca'), false)
})

test('splits multi-day sessions by real message activity and keeps totals exact', () => {
  const dir = mkdtempSync(join(tmpdir(), 'daily-calendar-split-'))
  const day1 = new Date(2026, 11, 21, 10, 0, 0).getTime()
  const day2 = new Date(2026, 11, 22, 11, 0, 0).getTime()
  const now = new Date(2026, 11, 22, 12, 0, 0).getTime()

  try {
    // Hermes state.db: one two-day conversation with full token breakdown.
    const hermesDb = new DatabaseSync(join(dir, 'state.db'))
    hermesDb.exec(`
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY, source TEXT, model TEXT, started_at REAL, ended_at REAL,
        last_activity_at REAL, title TEXT, message_count INTEGER, tool_call_count INTEGER,
        input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER,
        cache_write_tokens INTEGER, reasoning_tokens INTEGER, estimated_cost_usd REAL,
        actual_cost_usd REAL, api_call_count INTEGER, cwd TEXT, hidden INTEGER DEFAULT 0
      )
    `)
    hermesDb.prepare(`INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      'h-multi',
      'desktop',
      'deepseek-v4.1-flash',
      day1 / 1000,
      day2 / 1000 + 300,
      day2 / 1000 + 300,
      '跨天对话',
      10,
      4,
      100,
      50,
      1000,
      0,
      0,
      0,
      null,
      4,
      'D:/proj',
      0
    )
    hermesDb.close()

    // Orca ai-vault: one multi-day Claude session and one background Look around.
    const vault = new DatabaseSync(join(dir, 'vault.sqlite'))
    vault.exec('CREATE TABLE rows (path TEXT PRIMARY KEY, session TEXT)')
    const insertRow = vault.prepare('INSERT INTO rows (path, session) VALUES (?, ?)')
    insertRow.run(
      'claude-multi',
      JSON.stringify({
        agent: 'claude',
        sessionId: 'c-multi',
        title: '跨天开发任务',
        model: 'claude-sonnet-5',
        createdAt: new Date(day1).toISOString(),
        updatedAt: new Date(day2 + 120_000).toISOString(),
        totalTokens: 1000,
        messageCount: 10
      })
    )
    insertRow.run(
      'claude-look',
      JSON.stringify({
        agent: 'claude',
        sessionId: 'look',
        title: 'Look around',
        createdAt: new Date(day2).toISOString(),
        updatedAt: new Date(day2 + 60_000).toISOString(),
        totalTokens: 0
      })
    )
    vault.close()

    // session-search.sqlite: per-message timestamps.
    const search = new DatabaseSync(join(dir, 'session-search.sqlite'))
    search.exec(`
      CREATE TABLE sessions (id INTEGER PRIMARY KEY, agent TEXT, session_id TEXT, title TEXT);
      CREATE TABLE messages (id INTEGER PRIMARY KEY, session_row_id INTEGER, role TEXT, ts TEXT);
    `)
    const insertSearchSession = search.prepare('INSERT INTO sessions (id, agent, session_id, title) VALUES (?, ?, ?, ?)')
    const insertMessage = search.prepare('INSERT INTO messages (session_row_id, role, ts) VALUES (?, ?, ?)')
    insertSearchSession.run(1, 'hermes', 'h-multi', '跨天对话')
    insertSearchSession.run(2, 'claude', 'c-multi', '跨天开发任务')
    insertSearchSession.run(3, 'claude', 'look', 'Look around')
    // h-multi: 1 message each day (equal split).
    insertMessage.run(1, 'assistant', new Date(day1 + 10 * 60_000).toISOString())
    insertMessage.run(1, 'assistant', new Date(day2 + 10 * 60_000).toISOString())
    // c-multi: 3 messages on day 1, 1 message on day 2 -> 750 / 250 tokens.
    insertMessage.run(2, 'user', new Date(day1 + 5 * 60_000).toISOString())
    insertMessage.run(2, 'assistant', new Date(day1 + 6 * 60_000).toISOString())
    insertMessage.run(2, 'assistant', new Date(day1 + 7 * 60_000).toISOString())
    insertMessage.run(2, 'assistant', new Date(day2 + 15 * 60_000).toISOString())
    insertMessage.run(3, 'assistant', new Date(day2 + 20 * 60_000).toISOString())
    search.close()

    const data = collectCalendarData({
      days: 30,
      now,
      hermesStateDb: join(dir, 'state.db'),
      vaultDb: join(dir, 'vault.sqlite'),
      searchDb: join(dir, 'session-search.sqlite'),
      summariesFiles: []
    })

    const cSlices = data.sessions.filter(session => session.key.startsWith('claude:c-multi'))
    assert.equal(cSlices.length, 2)
    const cDay1 = cSlices.find(session => session.key === `claude:c-multi@${dayKey(day1)}`)
    const cDay2 = cSlices.find(session => session.key === `claude:c-multi@${dayKey(day2)}`)
    assert.ok(cDay1 && cDay2)
    assert.equal(cDay1?.totalTokens, 750)
    assert.equal(cDay2?.totalTokens, 250)
    assert.equal(cDay1?.startedAt, day1 + 5 * 60_000)
    assert.equal(cDay1?.endedAt, day1 + 7 * 60_000)
    assert.equal(cDay2?.startedAt, day2 + 15 * 60_000)
    assert.equal(cDay1?.routine, false)

    const hSlices = data.sessions.filter(session => session.key.startsWith('hermes:h-multi'))
    assert.equal(hSlices.length, 2)
    for (const slice of hSlices) {
      assert.equal(slice.inputTokens, 50)
      assert.equal(slice.outputTokens, 25)
      assert.equal(slice.cacheReadTokens, 500)
      assert.equal(slice.totalTokens, 575)
      assert.equal(slice.hasBreakdown, true)
    }

    const look = data.sessions.find(session => session.key.startsWith('claude:look'))
    assert.equal(look?.routine, true)

    const panel = toPanelData(data, '2026-12')
    const stats = panel.dayStats[dayKey(day1)]
    assert.equal(stats.routineSessions, 0)
    assert.equal(stats.all, 750 + 575)
    assert.equal(panel.dayStats[dayKey(day2)].routineSessions, 1)
    assert.equal(panel.dayStats[dayKey(day2)].all, 250 + 575)
    assert.equal(panel.dayStats[dayKey(day1)].sessions + panel.dayStats[dayKey(day2)].sessions, 5)
    assert.equal(panel.month.sessions.length, 5)
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 })
    } catch {
      // Windows can briefly hold a read-only handle on the search database.
    }
  }
})
