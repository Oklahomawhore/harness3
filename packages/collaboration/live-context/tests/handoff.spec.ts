/** The automatic directory has a limit. Explicit retrieval covers every task. */
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import { History } from '../src/history.ts'
import { turnKey } from '../src/protocol.ts'

function board(limit = 12, filename = ':memory:') {
  const log = new History(filename, limit, 30)
  onTestFinished(() => { log.close() })
  const share = (task: string, text: string, status: 'active' | 'done' = 'active') =>
    log.append({ turn: turnKey.parse(randomUUID()), client: 'FDE', status, text, task })
  return { log, share }
}

it('keeps exact task identity and finds literal Unicode fragments in explicit searches', () => {
  const { log, share } = board()
  share('青禾 Café', '物流 82%_复核')
  share('青禾 café', '物流 82.5% 再试')
  expect(log.list({ query: 'CAFE\u0301' }).tasks.map(t => t.task)).toEqual(['青禾 café', '青禾 Café'])
  const matches = (query: string, task?: string) =>
    log.read({ op: 'read', query, task }).messages.map(m => m.seq)
  expect(matches('café')).toEqual([1, 2])
  expect(matches('物流', '青禾 Café')).toEqual([1])
  expect(matches('%_')).toEqual([1])
  expect(matches("' OR 1=1")).toEqual([])
})

it('keeps selected names ahead of recent tasks without leaking a note or losing older pages', () => {
  const { log, share } = board(3)
  for (let i = 0; i < 51; i++) share('客户' + String(i), '试点')
  share('客户0', '结果')
  expect(log.directory(['客户3'])).toEqual({ tasks: ['客户3', '客户0', '客户50'], more: 48 })
  const first = log.list()
  expect(first.more).toBe(true)
  expect(first.tasks).toHaveLength(50)
  expect(first.tasks[0]).toMatchObject({ task: '客户0', seq: 52, preview: '结果' })
  expect(log.list({ before: first.tasks.at(-1)?.seq })).toMatchObject({ more: false, tasks: [{ task: '客户1' }] })
  const page = log.read({ op: 'read', query: '试点' })
  expect(page.more).toBe(true)
  expect(log.read({ op: 'read', query: '试点', before: page.messages[0]?.seq }))
    .toMatchObject({ messages: [{ seq: 1 }], more: false })
})

it('removes completed and idle tasks from hooks without deleting their updates', () => {
  const dir = mkdtempSync(join(tmpdir(), 'live-tasks-'))
  onTestFinished(() => { rmSync(dir, { recursive: true, force: true }) })
  const file = join(dir, 'tasks.sqlite')
  const { log, share } = board(12, file)
  share('历史', '初稿')
  share('验收', '通过', 'done')
  share('写作', '未完成')
  const db = new DatabaseSync(file)
  try { db.exec("UPDATE updates SET time = '2001-01-01T00:00:00.000Z' WHERE seq = 1") } finally { db.close() }
  expect(log.directory(['验收', '历史'])).toEqual({ tasks: ['写作'], more: 2 })
  expect(log.list().tasks).toHaveLength(3)
  expect(log.read({ op: 'read', task: '历史' }).messages[0]?.text).toBe('初稿')
  share('验收', '复查')
  share('历史', '定稿')
  expect(log.directory([])).toEqual({ tasks: ['历史', '验收', '写作'], more: 0 })
  expect(log.read({ op: 'read', task: '历史' }).messages).toHaveLength(2)
})

it('preserves v4 progress and its retry key when adding alerts, including after a restart', () => {
  const dir = mkdtempSync(join(tmpdir(), 'live-upgrade-'))
  onTestFinished(() => { rmSync(dir, { recursive: true, force: true }) })
  const file = join(dir, 'tasks.sqlite')
  const turn = turnKey.parse(randomUUID())
  const db = new DatabaseSync(file)
  try {
    db.exec(`CREATE TABLE updates (
      seq INTEGER PRIMARY KEY, turn TEXT NOT NULL UNIQUE, task TEXT NOT NULL, client TEXT NOT NULL,
      text TEXT NOT NULL, time TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('active', 'done'))
    ) STRICT; PRAGMA user_version = 4;`)
    db.prepare("INSERT INTO updates VALUES (8, ?, 'Docs', 'FDE', 'Old', '2026-12-23T01:00:00Z', 'active')").run(turn)
  } finally { db.close() }
  const first = new History(file, 12, 30)
  try {
    expect(first.list()).toMatchObject({ tasks: [{ task: 'Docs', blocked: false }] })
    expect(first.append({ turn, task: 'Docs', client: 'FDE', text: 'Old', status: 'active' })).toBe(8)
    first.append({
      task: 'Docs', client: 'Codex', text: 'Review', turn: turnKey.parse(randomUUID()),
      status: 'active', blocked: true, conversationTitle: 'Review docs',
    })
  } finally { first.close() }
  const { log } = board(12, file)
  expect(log.read({ op: 'read', task: 'Docs' })).toMatchObject({
    blocker: { conversationTitle: 'Review docs' }, messages: [{ seq: 8, text: 'Old' }, { seq: 9, blocked: true }],
  })
})
