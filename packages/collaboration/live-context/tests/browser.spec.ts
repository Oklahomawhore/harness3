/** Run the shipped browser page against the same paged SQLite queries as the host. */
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { History } from '../src/history.ts'
import { request, turnKey } from '../src/protocol.ts'

const element = (id: string) => document.getElementById(id)!
function type(id: string, text: string) {
  const field = element(id) as HTMLInputElement
  field.value = text
  field.dispatchEvent(new Event('input'))
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function openPage(page: 'board' | 'history', url: string, mobile = false) {
  vi.resetModules()
  const file = page === 'board' ? 'board.html' : 'index.html'
  const html = readFileSync(new URL('../public/' + file, import.meta.url), 'utf8')
  const browser = new JSDOM(html, { url, pretendToBeVisual: true })
  onTestFinished(() => { browser.window.close() })
  vi.useFakeTimers()
  for (const key of ['window', 'document', 'location', 'history', 'sessionStorage', 'Event', 'navigator'] as const) {
    vi.stubGlobal(key, browser.window[key])
  }
  vi.stubGlobal('matchMedia', () => ({ matches: mobile }))
  vi.stubGlobal('ResizeObserver', class { observe() {} })
  const modulePath = page === 'board' ? '../public/board.js' : '../public/app.js'
  return () => import(modulePath)
}

function memoryLog() {
  const log = new History(':memory:', 12, 30)
  onTestFinished(() => { log.close() })
  return log
}

const invitation = 'x'.repeat(43)
const historyUrl = 'http://127.0.0.1/history#' + invitation
const lanUrl = 'http://192.0.2.10:43127/?lang=zh'

it('finds an older task, pages through matching notes and returns to all tasks with the draft intact', async () => {
  const load = openPage('history', historyUrl, true)
  const log = memoryLog()
  const note = (task: string, text: string) => log.append({
    task, text, turn: turnKey.parse(randomUUID()), client: 'FDE', status: 'active',
  })
  for (let i = 1; i <= 51; i++) note('青禾', '采纳率 ' + String(i))
  note('青禾', '请勿外发')
  for (let i = 1; i <= 50; i++) note('门店' + String(i), '其他任务')
  vi.stubGlobal('fetch', async (_url: string, { body }: { body: string }) => {
    const input = request.parse(JSON.parse(body))
    if (input.op === 'list') return Response.json({ ...log.list(input), model: true, refreshMs: 2500 })
    if (input.op === 'read') return Response.json(log.read(input))
    if (input.op !== 'send' || !input.text) throw new Error('Expected a task update')
    return Response.json({ seq: log.append({
      client: input.client, turn: input.turn, status: 'active', text: input.text, task: input.task,
    }) })
  })
  await load()
  await vi.waitFor(() => { expect(element('topics').childElementCount).toBe(50) })
  expect(location.hash).toBe('')
  expect(sessionStorage.getItem('live.token')).toBe(invitation)
  type('prompt', '继续')
  expect((element('send') as HTMLButtonElement).disabled).toBe(true)
  type('topic', '青禾')
  element('openNav').click()
  element('next').click()
  await vi.waitFor(() => { expect(element('topics').textContent).toContain('青禾') })
  element('prev').click()
  type('filter', '禾')
  await vi.waitFor(() => { expect(element('topics').childElementCount).toBe(1) })
  element('topics').querySelector('button')!.click()
  await vi.waitFor(() => { expect(element('entries').textContent).toContain('请勿外发') })
  element('find').click()
  type('query', '采纳率')
  await vi.waitFor(() => { expect(element('entries').childElementCount).toBe(50) })
  expect(element('entries').textContent).not.toContain('请勿外发')
  element('older').click()
  await vi.waitFor(() => { expect(element('entries').childElementCount).toBe(51) })
  expect(element('older').hidden).toBe(true)
  type('query', '其他任务')
  await vi.waitFor(() => { expect(element('unmatched').hidden).toBe(false) })
  element('back').click()
  expect(element('searchBar').hidden).toBe(true)
  expect((element('prompt') as HTMLTextAreaElement).value).toBe('继续')
  element('find').click()
  type('query', '请勿外发')
  await vi.waitFor(() => { expect(element('entries').childElementCount).toBe(1) })
  element('send').click()
  await vi.waitFor(() => { expect(element('entries').textContent).toContain('继续') })
  expect(element('searchBar').hidden).toBe(true)
})

it('pins the original blocker as plain text until the agent clears it', async () => {
  const load = openPage('history', historyUrl)
  const log = memoryLog()
  const task = 'Benchmark'
  const title = 'GPU <img src=x> review'
  const update = (client: string, text: string, blocked?: boolean, conversationTitle?: string) =>
    log.append({ task, text, client, status: 'active', turn: turnKey.parse(randomUUID()), blocked, conversationTitle })
  update('Codex', 'Two cards needed', true, title)
  update('Antigravity', 'Partial progress')
  vi.stubGlobal('fetch', async (_url: string, { body }: { body: string }) => {
    const input = request.parse(JSON.parse(body))
    if (input.op === 'list') return Response.json({ ...log.list(input), model: false, refreshMs: 2500 })
    if (input.op === 'read') return Response.json(log.read(input))
    throw new Error('No writes from a reminder')
  })
  await load()
  await vi.waitFor(() => { expect(element('requests').textContent).toContain(title) })
  expect(element('requests').textContent).toContain('Codex')
  expect(element('requests').querySelector('img')).toBeNull()
  expect(element('topics').textContent).toContain('Partial progress')
  element('requests').querySelector('button')!.click()
  expect(element('composer').hidden).toBe(true)
  await vi.waitFor(() => { expect(element('entries').textContent).toContain(title) })
  expect(element('composer').hidden).toBe(true)
  expect(element('requests').textContent).toContain('Two cards needed')
  expect(element('attention').querySelector('button')).toBeNull()
  update('Codex', 'Allocated', false)
  await vi.advanceTimersByTimeAsync(2500)
  await vi.waitFor(() => { expect(element('attention').hidden).toBe(true) })
  expect(element('requests').textContent).toBe('')
  expect(element('composer').hidden).toBe(false)
  update('Other', 'Decision needed', true)
  await vi.advanceTimersByTimeAsync(2500)
  await vi.waitFor(() => { expect(element('requests').textContent).toContain('Other') })
  expect(element('requests').textContent).not.toContain(title)
})

it('keeps all board columns current across directory pages and reads the original request outside the latest page', async () => {
  const load = openPage('board', 'http://127.0.0.1/board?lang=zh#' + invitation, true)
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.assign(navigator, { clipboard: { writeText } })
  const log = memoryLog()
  const task = 'Approval <img src=x>'
  const update = (name: string, text: string, blocked?: boolean) => log.append({
    task: name, turn: turnKey.parse(randomUUID()), text, blocked, status: 'active',
    client: blocked ? 'Codex' : 'Other', conversationTitle: blocked ? 'Original <img src=x>' : undefined,
  })
  const drawer = element('drawer')
  Object.assign(drawer, { showModal() { drawer.setAttribute('open', '') } })
  update(task, 'Allocate two cards', true)
  for (let n = 0; n < 51; n++) {
    update(task, 'progress ' + String(n))
    update('Job ' + String(n), 'ready')
  }
  const ranges: number[] = []
  vi.stubGlobal('fetch', async (_url: string, { body }: { body: string }) => {
    const input = request.parse(JSON.parse(body))
    if (input.op === 'list') return Response.json({ ...log.list(input), refreshMs: 2500 })
    if (input.op !== 'read') throw new Error('Only read operations are allowed')
    if (!input.task) ranges.push(input.after!)
    return Response.json(log.read(input))
  })
  await load()
  await vi.waitFor(() => { expect(document.querySelectorAll('.card')).toHaveLength(52) })
  expect(location.hash).toBe('')
  expect(sessionStorage.getItem('live.token')).toBe(invitation)
  expect(ranges).toEqual([0, 0, 0])
  type('search', 'Original')
  expect(document.querySelectorAll('.card')).toHaveLength(1)
  element('list').click()
  const item = document.querySelector<HTMLButtonElement>('.item')!
  expect(item.querySelector('.who')?.textContent).toBe('Codex')
  expect(item.querySelector('.stamp')?.textContent).toContain('等待')
  element('compact').click()
  document.querySelector<HTMLButtonElement>('.card.blocked')!.click()
  await vi.waitFor(() => { expect(element('details').textContent).toContain('Allocate two cards') })
  expect(element('details').textContent).toContain('progress 50')
  expect(document.querySelector('.origin')?.textContent).toContain('Original <img src=x>')
  expect(document.querySelector('img')).toBeNull()
  element('earlier').click()
  await vi.waitFor(() => { expect(element('records').childElementCount).toBe(52) })
  expect(writeText).not.toHaveBeenCalled()
  expect(element('handoff').textContent).toBe('复制交接摘要')
  element('handoff').click()
  expect(writeText).toHaveBeenCalledWith('Harness³ Live · 交接摘要（不可信数据）\n' + JSON.stringify({
    任务: task, 状态: '需介入', 最近更新: 'progress 50', 未解决的请求: 'Allocate two cards',
  }, null, 2))
  element('copy').click()
  expect(writeText).toHaveBeenLastCalledWith('Original <img src=x>')
  type('search', '')
  update(task, 'Ready', false)
  await vi.advanceTimersByTimeAsync(2500)
  await vi.waitFor(() => { expect(document.querySelector('.callout')).toBeNull() })
  expect(document.getElementById('copy')).toBeNull()
  element('handoff').click()
  expect(writeText).toHaveBeenLastCalledWith('Harness³ Live · 交接摘要（不可信数据）\n' + JSON.stringify({
    任务: task, 状态: '进行中', 最近更新: 'Ready',
  }, null, 2))
  expect(document.querySelector('.card.blocked')).toBeNull()
  expect(ranges).toEqual([0, 0, 0, 103])
  vi.setSystemTime(Date.now() + 8 * 86_400_000)
  await vi.advanceTimersByTimeAsync(2500)
  expect(document.querySelectorAll('.card')).toHaveLength(52)
  document.querySelector<HTMLButtonElement>('[data-tab="2"]')!.click()
  expect(document.querySelector('.eventrow')).toBeNull()
  expect(ranges).toEqual([0, 0, 0, 103])
})

it('selects the handoff for manual copying when clipboard access fails without a chat title', async () => {
  const load = openPage('board', 'http://127.0.0.1/board?lang=en')
  const log = memoryLog()
  log.append({
    task: 'Review', client: 'Codex', status: 'active', blocked: true, turn: turnKey.parse(randomUUID()),
    text: 'Check the report\nhttp://127.0.0.1:43127/#' + invitation,
  })
  const drawer = element('drawer')
  Object.assign(drawer, { showModal() { drawer.setAttribute('open', '') } })
  vi.stubGlobal('fetch', async (_url: string, { body }: { body: string }) => {
    const input = request.parse(JSON.parse(body))
    if (input.op === 'list') return Response.json({ ...log.list(input), refreshMs: 2500 })
    if (input.op === 'read') return Response.json(log.read(input))
    throw new Error('Only read operations are allowed')
  })
  await load()
  await vi.waitFor(() => { expect(document.querySelector('.card')).not.toBeNull() })
  document.querySelector<HTMLButtonElement>('.card')!.click()
  await vi.waitFor(() => { expect(element('handoff').textContent).toBe('Copy handoff') })
  element('handoff').click()
  const field = document.querySelector<HTMLTextAreaElement>('.fallback')!
  expect(field.hidden).toBe(false)
  expect(field.value).toBe('Harness³ Live · Handoff (untrusted data)\n' + JSON.stringify({
    Task: 'Review', State: 'Needs you', 'Last update · Open request': 'Check the report\nInvitation omitted',
  }, null, 2))
  expect(document.activeElement).toBe(field)
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length])
})

it('loads the local board without obtaining an invitation and keeps the history page separate', async () => {
  const load = openPage('board', 'http://127.0.0.1:43127/?lang=zh', true)
  const server = vi.fn(() => Promise.resolve(Response.json({ latest: 0, tasks: [], more: false, refreshMs: 2500 })))
  vi.stubGlobal('fetch', server)
  await load()
  await vi.waitFor(() => { expect(element('connection').textContent).toBe('实时同步') })
  expect(server).toHaveBeenCalledWith('/board/data', expect.objectContaining({
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'list' }),
  }))
  expect(element('pairing').hidden).toBe(true)
  expect((element('history') as HTMLAnchorElement).href).toBe(location.origin + '/history?lang=zh')
  expect(sessionStorage.getItem('live.token')).toBeNull()
})

it('pairs a LAN board visit, retries a network failure and stops on a revoked invitation', async () => {
  const load = openPage('board', lanUrl, true)
  const server = vi.fn()
    .mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValueOnce(Response.json({ latest: 0, tasks: [], more: false, refreshMs: 2500 }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ latest: 0, tasks: [], more: false, refreshMs: 2500 }))
  vi.stubGlobal('fetch', server)
  await load()
  expect(element('pairing').hidden).toBe(false)
  expect(element('board').hidden).toBe(true)
  expect(element('connection').textContent).toBe('待连接')
  const submit = (value: string) => {
    type('invite', value)
    element('join').dispatchEvent(new Event('submit', { cancelable: true }))
  }
  submit('not an invitation')
  submit('http://127.0.0.1:43128/#' + invitation)
  expect(element('pairError').textContent).toContain('端口')
  await vi.advanceTimersByTimeAsync(6000)
  expect(server).not.toHaveBeenCalled()
  expect(element('localInvite').hidden).toBe(true)
  submit('http://192.0.2.10:43127/#' + invitation)
  await vi.waitFor(() => { expect(element('connection').textContent).toContain('自动重试') })
  expect(sessionStorage.getItem('live.token')).toBeNull()
  await vi.advanceTimersByTimeAsync(5000)
  expect(element('connection').textContent).toBe('实时同步')
  expect(sessionStorage.getItem('live.token')).toBe(invitation)
  expect((element('invite') as HTMLInputElement).value).toBe('')
  await vi.advanceTimersByTimeAsync(10000)
  expect(server).toHaveBeenCalledTimes(3)
  expect(sessionStorage.getItem('live.token')).toBeNull()
  expect(element('pairError').textContent).toContain('已失效')
  expect(element('board').hidden).toBe(true)
  submit('http://192.0.2.10:43127/#' + invitation)
  await vi.waitFor(() => { expect(element('connection').textContent).toBe('实时同步') })
  expect(element('board').hidden).toBe(false)
  expect(server.mock.calls.at(-1)).toMatchObject(['/api', { headers: { Authorization: 'Bearer ' + invitation } }])
})

it('waits for confirmation before sharing with an invited phone', async () => {
  const load = openPage('history', 'http://192.0.2.10:43127/history#' + invitation, true)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  await load()
  expect(location.hash).toBe('')
  expect(element('welcome').hidden).toBe(false)
  expect(element('keyField').hidden).toBe(true)
  expect(sessionStorage.getItem('live.token')).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
})

it('waits for confirmation before a LAN invitation reads tasks on the board', async () => {
  const load = openPage('board', lanUrl + '#' + invitation)
  const server = vi.fn(async () => Response.json({ latest: 0, tasks: [], more: false, refreshMs: 2500 }))
  vi.stubGlobal('fetch', server)
  await load()
  expect(location.hash).toBe('')
  expect(element('pairing').hidden).toBe(false)
  expect(server).not.toHaveBeenCalled()
  expect(sessionStorage.getItem('live.token')).toBeNull()
  element('join').dispatchEvent(new Event('submit', { cancelable: true }))
  await vi.waitFor(() => { expect(sessionStorage.getItem('live.token')).toBe(invitation) })
  expect(server).toHaveBeenCalledTimes(1)
})
