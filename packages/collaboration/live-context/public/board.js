/** Read-only board. Task names and notes are untrusted. Strip invitation fragments before displaying the page. */
import { t } from './board-copy.js'

const loopback = name => ['localhost', '127.0.0.1'].includes(name)
const onHost = loopback(location.hostname)
const validKey = /^[\w-]{43}$/
const incoming = location.hash.slice(1)
let token = incoming || sessionStorage.getItem('live.token')
let localRead = onHost && !validKey.test(token || '')
const connected = () => localRead || Boolean(token)
history.replaceState(null, '', location.pathname + location.search)
const $ = id => document.getElementById(id)
const paths = {
  compact: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M3 9.5h18M3 14.5h18"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  flag: '<path d="M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',
  pulse: '<path d="M2 12h5l3-9 4 18 3-9h5"/>',
  pause: '<rect x="6" y="5" width="3" height="14" rx="1"/><rect x="15" y="5" width="3" height="14" rx="1"/>',
  play: '<path d="m7 4 12 8-12 8Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M19 19l-1.4-1.4M5 19l1.4-1.4M19 5l-1.4 1.4"/>',
  moon: '<path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z"/>',
  full: '<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>',
  small: '<path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  filter: '<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  columns: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
  list: '<path d="M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  active: '<circle cx="12" cy="12" r="9"/><path fill="currentColor" stroke="none" d="M12 5.8a6.2 6.2 0 0 1 0 12.4Z"/>',
  blocked: '<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8Z"/><path d="M12 7.5v5.7m0 3v.2"/>',
  done: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.8 2.8L16 9.4"/>',
  history: '<path d="M3 10a9 9 0 1 1 1 7M3 5v5h5m4-3v5l3 2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M5 16a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2"/>'
}
const icon = key => '<svg aria-hidden="true" class="ico" viewBox="0 0 24 24">' + paths[key] + '</svg>'
for (const node of document.querySelectorAll('[data-icon]')) node.innerHTML = icon(node.dataset.icon)
function iconButton(id, key, label) {
  const button = $(id)
  button.title = label
  button.setAttribute('aria-label', label)
  button.innerHTML = icon(key)
}
const esc = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char])
const marks = [
  '<rect width="24" height="24" rx="7" fill="#548cfc"/><path d="m6 8 4 4-4 4m6 0h6" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  '<path d="M2 18C9 17 6 5 12 3c4 0 3 11 10 15" stroke="#60d6c1" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M12 3c4 0 3 11 10 15" stroke="#5792fc" stroke-width="4" fill="none" stroke-linecap="round"/>',
  Array.from({ length: 12 }, (_, i) => '<path transform="rotate('+i*30+' 12 12)" d="M10.9 2 13 1.2 12.7 12.9 11 13Z" fill="#ed9366"/>').join(''),
]
const minute = 60000
const periods = [60, 1440, 10080]
const week = periods[2] * minute
const tones = ['var(--blue)', 'var(--red)', 'var(--mint)', 'var(--violet)', 'var(--orange)']
const agents = ['Codex', 'Antigravity', 'Claude Code']
const layouts = ['kanban', 'list', 'compact']
const symbols = ['active', 'blocked', 'done']
const pad = n => String(n).padStart(2, '0')
const hm = time => new Date(time).toTimeString().slice(0, 5)
const date = time => pad(new Date(time).getMonth() + 1) + '/' + pad(new Date(time).getDate())
const full = time => date(time) + ' ' + hm(time)
const state = row => row.blocked ? 1 : row.status === 'done' ? 2 : 0
const dot = n => '<i class="dot" data-tone="' + n + '"></i>'
const status = n => '<span class="status" data-tone="' + n + '">' + icon(symbols[n]) + t.counts[n] + '</span>'
const avatar = client => {
  const logo = marks[agents.indexOf(client.split(' · ').at(-1))]
  return logo ? '<span class="av"><svg viewBox="0 0 24 24" aria-hidden="true">' + logo + '</svg></span>' : icon('pulse')
}
const who = client => '<span class="who" title="' + esc(client) + '">' + avatar(client) +
  '<span class="name">' + esc(client) + '</span></span>'

let page = 0
let layout = matchMedia('(min-width: 1000px)').matches ? 2 : 0
let selected = -1
let agent = ''
let query = ''
const pageSize = 24
let limit = pageSize
let period = 1440
let now = Date.now()
let revision
let tasks = []
let logs = []
let clients = []
let delay
let timer
let pending = false
let paused = false
let offline = false
let lastSync
let detail
let chartInfo
let cursorIndex = 0

for (const node of document.querySelectorAll('[data-t]')) node.textContent = t[node.dataset.t]
for (const node of document.querySelectorAll('[data-label]')) {
  node.title = t[node.dataset.label]
  node.setAttribute('aria-label', node.title)
}
document.title = t.title + ' · Harness³ Live'
$('search').placeholder = t.placeholder
$('history').search = location.search
$('period').innerHTML = periods.map((n, i) => '<option value="' + n + '">' + t.periods[i] + '</option>').join('')
$('period').value = String(period)

async function api(input) {
  const headers = { 'Content-Type': 'application/json' }
  if (!localRead) headers.Authorization = 'Bearer ' + token
  const response = await fetch(localRead ? '/board/data' : '/api', {
    method: 'POST', headers,
    body: JSON.stringify(input), redirect: 'error', signal: AbortSignal.timeout(15000),
  })
  if (response.status === 401 && onHost && !localRead) {
    sessionStorage.removeItem('live.token')
    token = null
    localRead = true
    return api(input)
  }
  if (localRead && response.status === 403) throw new Error('local-denied')
  if (!response.ok) throw new Error(String(response.status))
  return response.json()
}

// Fetch only the unseen portion of the activity window. A named read fetches full notes on demand.
async function update(first) {
  let part = first
  const directory = [...part.tasks]
  while (part.more) {
    part = await api({ op: 'list', before: part.tasks.at(-1).seq })
    if (part.latest !== first.latest) return
    directory.push(...part.tasks)
  }
  const after = first.latest < revision ? 0 : revision || 0
  const recent = []
  let before = first.latest + 1
  const cutoff = Date.now() - week
  while (before > after + 1) {
    const chunk = await api({ op: 'read', before, after })
    for (const { seq, client, task, time, conversationTitle, text } of chunk.messages.reverse()) {
      const timestamp = Date.parse(time)
      if (timestamp >= cutoff) recent.push({ seq, client, task, time: timestamp, conversationTitle, preview: text.slice(0, 240) })
    }
    const oldest = chunk.messages.at(-1)
    if (!chunk.more || Date.parse(oldest.time) < cutoff) break
    before = oldest.seq
  }
  logs = after ? recent.concat(logs) : recent
  tasks = directory
  revision = first.latest
  clients = [...new Set([...tasks.map(row => row.client), ...logs.map(row => row.client),
    ...tasks.flatMap(row => row.blocker ? [row.blocker.client] : [])])]
    .sort((a, b) => (agents.indexOf(a) + 1 || 4) - (agents.indexOf(b) + 1 || 4) || a.localeCompare(b))
  if (!clients.includes(agent)) agent = ''
  $('agent').innerHTML = '<option value="-1">' + t.anyone + '</option>' +
    clients.map((name, i) => '<option value="' + i + '">' + esc(name) + '</option>').join('')
  const current = detail && tasks.find(row => row.task === detail.task)
  if (current && current.seq !== detail.seq) void showDetails(current, true)
}

function connection() {
  const label = !connected() ? t.unpaired : paused ? t.paused : offline ? t.offline : lastSync ? t.live : t.syncing
  if ($('connection').textContent !== label) $('connection').textContent = label
  $('source').disabled = !connected()
  $('pause').hidden = !connected()
  $('source').classList.toggle('offline', offline)
  $('source').classList.toggle('paused', paused)
  $('source').querySelector('i').classList.toggle('pulse', !offline && !paused && !!lastSync)
  $('sync').textContent = lastSync ? t.synced + ' ' + new Date(lastSync).toLocaleTimeString() : ''
  iconButton('pause', paused ? 'play' : 'pause', paused ? t.play : t.pause)
}

$('endpoint').textContent = location.host
$('localInvite').hidden = !onHost
$('folder').textContent = navigator.platform.startsWith('Win') ? '%USERPROFILE%\\.dsh\\live\\' : '~/.dsh/live/'

function requestInvite(message, offered = '') {
  clearTimeout(timer)
  token = null
  localRead = false
  sessionStorage.removeItem('live.token')
  paused = offline = false
  revision = lastSync = detail = undefined
  tasks = []
  logs = []
  clients = []
  if ($('drawer').open) $('drawer').close()
  for (const id of ['details', 'agent', 'legend', 'tip', 'nav', 'counts', 'dial', 'chart']) $(id).replaceChildren()
  chartInfo = undefined
  agent = query = $('search').value = $('agentName').textContent = ''
  $('nav').hidden = $('board').hidden = true
  $('pairing').hidden = false
  $('pairError').textContent = message
  $('invite').disabled = $('invite').hidden = $('inviteLabel').hidden = Boolean(offered)
  $('join').onsubmit = event => {
    event.preventDefault()
    join(offered || $('invite').value)
  }
  $('content').textContent = t.loading
  connection()
}

function join(value) {
  if (pending || connected()) return
  let key = value.trim()
  $('invite').value = ''
  if (!validKey.test(key)) {
    if (!URL.canParse(key)) return void ($('pairError').textContent = t.invalid)
    const url = new URL(key)
    const local = onHost && loopback(url.hostname) &&
      url.protocol === location.protocol && url.port === location.port
    if (url.origin !== location.origin && !local) return void ($('pairError').textContent = t.mismatch)
    key = url.hash.slice(1)
    if (!validKey.test(key)) return void ($('pairError').textContent = t.invalid)
  }
  token = key
  $('pairing').hidden = true
  $('board').hidden = false
  connection()
  void refresh()
}

$('browse').onclick = () => $('file').click()
$('file').onchange = async () => {
  const file = $('file').files[0]
  $('file').value = ''
  if (!file) return
  if (file.size > 2048) return void ($('pairError').textContent = t.invalid)
  try {
    join(await file.text())
  } catch {
    $('pairError').textContent = t.invalid
  }
}

async function refresh() {
  clearTimeout(timer)
  if (!connected() || pending || document.hidden) return
  pending = true
  try {
    const first = await api({ op: 'list' })
    if (!localRead) sessionStorage.setItem('live.token', token)
    delay = first.refreshMs
    const changed = first.latest !== revision
    if (changed) await update(first)
    const tick = Math.floor(now / minute) !== Math.floor(Date.now() / minute)
    now = lastSync = Date.now()
    offline = false
    if (revision !== undefined && (changed || tick)) {
      while (logs.length && logs.at(-1).time < now - week) logs.pop()
      $('nav').hidden = false
      render()
    }
  } catch (error) {
    if (error.message === 'local-denied') return requestInvite('')
    if (error.message === '401') return requestInvite(t.expired)
    offline = true
    if (revision === undefined) $('content').textContent = t.offline
  } finally {
    pending = false
    connection()
    if (connected() && !paused && !document.hidden) timer = setTimeout(refresh, delay || 5000)
  }
}

function stamp(row) {
  const time = Date.parse(row.blocker?.time || row.time)
  const mins = Math.max(0, Math.floor((now - time) / minute))
  const unit = mins < 60 ? 0 : mins < 1440 ? 1 : 2
  const value = Math.floor(mins / [1, 60, 1440][unit])
  const label = row.blocked ? icon('clock') + t.waiting + ' ' + value + ' ' + t.elapsed[unit]
    : mins ? value + ' ' + t.ago[unit] : t.just
  return '<span class="stamp" title="' + full(time) + '">' + label + '</span>'
}

function summary() {
  const counts = t.counts.map((_, i) => tasks.filter(row => state(row) === i).length)
  const tabs = [t.overview, t.counts[1] + (counts[1] ? '<span>' + counts[1] + '</span>' : ''), t.events]
  $('nav').innerHTML = tabs.map((name, i) => '<button data-tab="' + i + '" aria-pressed="' + (page === i) +
    '">' + icon(['grid', 'flag', 'pulse'][i]) + name + '</button>').join('')
  let dial = ''
  let offset = 0
  counts.forEach((n, i) => {
    if (!n) return
    const size = n / tasks.length * 100
    const gap = size === 100 ? 0 : Math.min(size / 3, 1.35)
    dial += `<circle cx="60" cy="60" r="52" pathLength="100" fill="none" stroke="${tones[i]}"
      stroke-width="10" stroke-dasharray="${size - gap} ${100 - size + gap}" stroke-dashoffset="${-offset - gap/2}"/>`
    offset += size
  })
  $('dial').innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true">${dial}</svg>
    <span><strong>${tasks.length}</strong><small>${t.all}</small></span>`
  $('counts').innerHTML = t.counts.map((name, i) =>
    `<button class="${selected === i || i === 1 && page === 1 ? 'picked' : ''}" data-state="${i}">
      ${dot(i)}${name}<b>${counts[i]}</b></button>`).join('')
  $('legend').innerHTML = clients.map((name, i) =>
    `<button data-agent="${i}" aria-pressed="${agent === name}" class="${agent && agent !== name ? 'muted' : ''}">
      ${dot(color(i))}${esc(name)}</button>`).join('')
  $('agentName').textContent = agent || t.anyone
  $('agent').value = String(clients.indexOf(agent))
  document.body.classList.toggle('compactView', layout === 2 && page !== 2)
  document.body.classList.toggle('fewTasks', tasks.length <= 6)
  layouts.forEach((id, i) => $(id).setAttribute('aria-pressed', String(layout === i)))
  $('layout').hidden = page === 2
  $('clear').hidden = !(selected !== -1 || query || agent)
}

const color = i => [0, 2, 3, 4, 1][i % 5]

function curve(points) {
  function slope(i) {
    if (i <= 0 || i >= points.length - 1) return 0
    const a = points[i][1] - points[i - 1][1]
    const b = points[i + 1][1] - points[i][1]
    return a * b <= 0 ? 0 : 2 * a * b / (a + b)
  }
  let path = 'M' + points[0].join(',')
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1], [u, v] = points[i], h = (u - x) / 3
    path += ` C${x + h} ${y + slope(i - 1) / 3} ${u - h} ${v - slope(i) / 3} ${u} ${v}`
  }
  return path
}

function chart() {
  $('rangeName').textContent = $('period').selectedOptions[0].textContent
  const host = $('plot'), w = host.clientWidth, h = host.clientHeight
  if (!w || !h) return
  const left = 29, right = w - 10, bottom = h - 24, top = 7
  const bins = period === 1440 ? 24 : period === 10080 ? 28 : 30
  const start = now - period * minute, interval = period * minute / bins
  const series = clients.map(() => Array(bins).fill(0))
  let total = 0, high = 4
  for (const row of logs) {
    if (row.time < start || row.time > now) continue
    const i = Math.min(bins - 1, Math.floor((row.time - start) / interval))
    const count = ++series[clients.indexOf(row.client)][i]
    high = Math.max(high, Math.ceil(count / 4) * 4)
    total++
  }
  const x = i => left + i * (right - left) / (bins - 1)
  const y = n => bottom - (bottom - top) * n / high
  chartInfo = { left, right, bins, interval, start, series }
  $('totalEvents').textContent = total + ' ' + t.updates
  host.setAttribute('aria-label', $('totalEvents').textContent + ' · ' + t.chart)
  let html = ''
  for (let i = 0; i <= 4; i++) {
    const a = i * high / 4
    html += `<path stroke="var(--grid)" stroke-dasharray="3 4" d="M${left} ${y(a)}H${right}"/>
      <text x="0" y="${y(a) + 3.5}" font-size="11" fill="var(--dim)">${a}</text>`
  }
  const labels = w < 420 ? 3 : w < 680 ? 4 : 6
  for (let j = 0; j <= labels; j++) {
    const time = start + j * period * minute / labels
    const anchor = j === 0 ? 'start' : j === labels ? 'end' : 'middle'
    html += `<text x="${left + (right - left) * j / labels}" y="${h - 2}" text-anchor="${anchor}" font-size="11"
      fill="var(--dim)">${j === labels ? t.now : period >= 10080 ? date(time) : hm(time)}</text>`
  }
  series.forEach((values, i) => {
    const col = tones[color(i)], d = curve(values.map((v, j) => [x(j), y(v)]))
    html += `<defs><linearGradient id="wash${i}" x2="0" y2="1"><stop stop-color="${col}" stop-opacity=".34"/>
      <stop offset="1" stop-color="${col}" stop-opacity=".015"/></linearGradient></defs>
      <g opacity="${agent && agent !== clients[i] ? '.18' : '1'}">
        <path d="${d} L${right} ${bottom} H${left}Z" fill="url(#wash${i})"/>
        <path d="${d}" stroke="${col}" stroke-width="2.1" fill="none"/>
        <circle cx="${right}" cy="${y(values.at(-1))}" r="3.4" stroke="var(--surface)" stroke-width="1.4" fill="${col}"/>
      </g>`
  })
  $('chart').innerHTML = html
  hideTip()
}

function showTip(index) {
  if (!chartInfo) return
  const { left, right, bins, start, interval, series } = chartInfo
  const i = Math.max(0, Math.min(index, bins - 1))
  cursorIndex = i
  const x = left + (right - left) * i / (bins - 1), tip = $('tip')
  tip.innerHTML = '<b>' + full(start + i * interval) + ' – ' + hm(start + (i + 1) * interval) + '</b>' +
    series.map((s, a) => `<div class="split"><span class="row">${dot(color(a))}${esc(clients[a])}</span><b>${s[i]}</b></div>`).join('')
  tip.hidden = $('hair').hidden = false
  $('hair').style.left = x + 'px'
  tip.style.left = Math.max(0, Math.min(right - tip.offsetWidth, x > right / 2 ? x - tip.offsetWidth - 11 : x + 11)) + 'px'
  tip.style.top = '1px'
}

function hideTip() {
  $('tip').hidden = $('hair').hidden = true
}
$('plot').onpointermove = e => {
  if (!chartInfo) return
  const { left, right, bins } = chartInfo
  showTip(Math.round((e.clientX - $('plot').getBoundingClientRect().left - left) / (right - left) * (bins - 1)))
}
$('plot').onpointerleave = $('plot').onblur = hideTip
$('plot').onkeydown = e => {
  if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return hideTip()
  e.preventDefault()
  showTip(cursorIndex + (e.key === 'ArrowRight' ? 1 : -1))
}
new ResizeObserver(chart).observe($('plot'))

function origin(row) {
  return row.conversationTitle ? t.origin + ' · ' + esc(row.conversationTitle) : t.untitled + ' · ' + full(Date.parse(row.time))
}

function card(row) {
  const by = row.blocker || row
  const request = row.blocker ? `<span class="needs">${icon('flag')}${esc(by.preview)}</span>
    <span class="where">${origin(by)}</span>` : ''
  return `<button class="card ${row.blocker ? 'blocked' : ''}" data-id="${row.seq}" data-tone="${state(row)}">
    <span class="meta"><span class="code">#${row.seq}</span><span class="nlog">${icon('history')}${full(Date.parse(row.time))}</span></span>
    <strong title="${esc(row.task)}">${esc(row.task)}</strong>
    ${by.seq === row.seq && row.blocker ? '' : '<span class="desc">' + esc(row.preview) + '</span>'}
    ${request}<span class="cardfoot">${who(by.client)}${stamp(row)}</span>
  </button>`
}

const empty = (heading, hint, clear = false) => `<div class="empty"><b>${heading}</b>${hint}
  ${clear ? '<button class="outline" data-reset>' + t.reset + '</button>' : ''}</div>`

function work() {
  if (revision === undefined) return
  const q = query.trim().normalize().toLowerCase()
  const show = page === 1 ? 1 : selected
  const matches = row => (!agent || agent === row.client || agent === row.blocker?.client) &&
    (!q || [row.task, row.preview, row.client, row.conversationTitle, row.blocker?.preview, row.blocker?.conversationTitle,
      row.blocker?.client, '#' + row.seq].some(value => value?.normalize().toLowerCase().includes(q)))
  const rows = tasks.filter(row => matches(row) && (show === -1 || state(row) === show))
  const no = empty(t.noMatch, t.adjust, true)
  $('viewTitle').textContent = page === 2 ? t.events : show === -1 ? t.title : t.counts[show]
  $('content').setAttribute('aria-busy', 'false')
  if (page === 2) {
    const events = logs.filter(matches)
    $('subtitle').textContent = t.periods[2] + ' · ' + events.length + ' ' + t.updates
    $('content').innerHTML = events.length ? '<div class="eventlist">' + events.slice(0, limit).map(row =>
      `<button class="eventrow" data-event="${row.seq}"><span class="stamp">${full(row.time)}</span>${who(row.client)}
      <span><strong>${esc(row.task)}</strong><span class="desc">${esc(row.preview)}</span></span>${icon('arrow')}</button>`
    ).join('') + '</div>' + (events.length > limit ? '<button class="outline more" data-more>' + t.more + '</button>' : '') :
      q || agent ? no : empty(t.events, t.older)
    return
  }
  $('subtitle').textContent = show !== -1 || q || agent || !tasks.length ? rows.length + ' ' + t.tasks :
    t.latest + ' ' + full(Date.parse(tasks[0].time))
  if (!rows.length) {
    $('content').innerHTML = q || agent ? no : show === 1 ? empty(t.free, t.freeHint, true) : empty(t.empty, t.emptyHint, show !== -1)
  } else if (layout === 1) {
    $('content').innerHTML = '<div class="table"><div class="thead">' + t.headers.map(h => '<span>' + h + '</span>').join('') +
      '</div>' + rows.sort((a, b) => Number(b.blocked) - Number(a.blocked)).map(row =>
        `<button class="item" data-id="${row.seq}">${status(state(row))}<strong>${esc(row.task)}</strong>
          <span class="desc">${esc(row.blocker?.preview || row.preview)}</span>${who(row.blocker?.client || row.client)}${stamp(row)}</button>`
      ).join('') + '</div>'
  } else {
    const columns = show !== -1 ? [show] : [1, 0, 2]
    $('content').innerHTML = `<div class="board ${columns.length === 1 ? 'single' : ''}">` + columns.map(i => {
      const items = rows.filter(row => state(row) === i)
      const blank = q || agent ? empty(t.noMatch, t.adjust) : i === 1 ? empty(t.free, t.freeHint) : empty(t.empty, t.emptyHint)
      return `<section class="col" data-tone="${i}"><div class="split coltop">
        <h2 class="hd">${icon(symbols[i])}${t.counts[i]}<span class="n">${items.length}</span></h2>
        <button data-state="${i}">${columns.length === 1 ? t.reset : t.only} ${icon('arrow')}</button></div>
        <div class="taskgrid">${items.map(card).join('') || blank}</div></section>`
    }).join('') + '</div>'
  }
}

function render() {
  const focus = document.activeElement
  const key = ['id', 'tab', 'agent', 'state', 'event'].find(k => focus.dataset[k] !== undefined)
  summary()
  chart()
  work()
  if (key) document.querySelector('[data-' + key + '="' + focus.dataset[key] + '"]')?.focus({ preventScroll: true })
}

function historyRow(row) {
  const label = row.status === 'done' ? t.counts[2] : row.blocked === undefined ? '' : row.blocked ? t.reported : t.resolved
  return `<div class="log">${avatar(row.client)}
    <div class="split"><b class="sm">${esc(row.client)}</b><span class="tiny">${full(Date.parse(row.time))} · #${row.seq}</span></div>
    ${label ? '<b>' + label + '</b>' : ''}
    ${row.conversationTitle ? '<div class="tiny">' + origin(row) + '</div>' : ''}
    <p>${esc(row.text)}</p></div>`
}

async function exact(task, seq) {
  const page = await api({ op: 'read', task, after: seq - 1, before: seq + 1 })
  return page.messages[0]
}

function handoff(row, latest, by) {
  const same = row.blocker?.seq === latest.seq
  const fields = {
    [t.headers[1]]: row.task,
    [t.headers[0]]: t.counts[state(row)],
    [same ? t.latest + ' · ' + t.request : t.latest]: latest.text,
  }
  if (row.blocker && !same) fields[t.request] = by.text
  const data = JSON.stringify(fields, null, 2).replace(/https?:\/\/[^\s/?#]+\/(?:board|history)?#[\w-]{43}/gi, t.omitted)
  return 'Harness³ Live · ' + t.untrusted + '\n' + data
}

const copyButton = (id, label) => `<button class="copy" id="${id}">${icon('copy')}${label}</button>
  <textarea readonly hidden class="fallback" aria-label="${label}"></textarea>`

async function showDetails(row, keep = false, target) {
  const current = { task: row.task, seq: row.seq, target: keep ? detail.target : target }
  detail = current
  const body = $('details'), drawer = $('drawer')
  $('detailCode').textContent = 'Harness³ Live  /  #' + row.seq
  const heading = `<div class="split">${status(state(row))}${stamp(row)}</div>
    <h2 id="detailTitle">${esc(row.task)}</h2>`
  if (!keep) {
    body.innerHTML = heading + '<p>' + t.loading + '</p>'
    if (!drawer.open) drawer.showModal()
    body.scrollTop = 0
  }
  try {
    const result = await api({ op: 'read', task: row.task, before: row.seq + 1 })
    const rows = result.messages.reverse()
    const find = seq => rows.find(item => item.seq === seq) || exact(row.task, seq)
    const by = row.blocker ? await find(row.blocker.seq) : rows[0]
    const chosen = current.target && current.target !== row.seq && current.target !== by.seq ? await find(current.target) : null
    if (detail !== current) return
    const scroll = keep ? body.scrollTop : 0
    const copy = by.conversationTitle ? copyButton('copy', t.copy) : ''
    const request = row.blocker ? `<div class="callout"><strong>${icon('flag')}${t.counts[1]}</strong><p>${esc(by.text)}</p></div>` : ''
    const latest = !row.blocker || row.seq !== by.seq ? `<h3>${t.latest}</h3><p>${esc(rows[0].text)}</p>` : ''
    body.innerHTML = heading + `<div class="row">${who(row.client)}<span class="tiny">${t.latest} · ${full(Date.parse(row.time))}</span></div>
      ${request}${latest}
      ${copyButton('handoff', t.handoff)}<p class="sub">${t.scope}</p>
      <div class="origin">${who(by.client)} · ${full(Date.parse(by.time))}
        <strong>${origin(by)}</strong><p class="sub">${row.blocker ? t.reminder : t.readOnly}</p>${copy}</div>
      ${chosen ? '<h3>#' + chosen.seq + '</h3>' + historyRow(chosen) : ''}
      <h3>${t.log}</h3><div id="records"></div><button class="outline more" id="earlier">${t.more}</button>`
    const copyText = value => async event => {
      const button = event.currentTarget
      const box = button.nextElementSibling
      box.hidden = true
      try {
        await navigator.clipboard.writeText(value)
        button.textContent = t.copied
      } catch {
        if (detail !== current) return
        box.hidden = false
        box.value = value
        box.focus()
        box.select()
        button.textContent = t.manual
      }
    }
    $('handoff').onclick = copyText(handoff(row, rows[0], by))
    if (copy) $('copy').onclick = copyText(by.conversationTitle)
    const earlier = $('earlier')
    const append = (items, more) => {
      $('records').insertAdjacentHTML('beforeend', items.map(historyRow).join(''))
      earlier.hidden = !more
      current.before = items.at(-1)?.seq
    }
    append(rows, result.more)
    if (keep) body.scrollTop = scroll
    earlier.onclick = async () => {
      earlier.disabled = true
      try {
        const chunk = await api({ op: 'read', task: current.task, before: current.before })
        if (detail === current) append(chunk.messages.reverse(), chunk.more)
        earlier.textContent = t.more
      } catch {
        earlier.textContent = t.retry
      } finally {
        earlier.disabled = false
      }
    }
  } catch {
    if (detail !== current) return
    body.innerHTML = heading + `<p>${t.error}</p><button class="outline" id="retry">${t.retry}</button>`
    $('retry').onclick = () => showDetails(row, true)
  }
}

$('close').onclick = () => $('drawer').close()
$('drawer').onclose = () => { detail = undefined }
$('drawer').onclick = e => {
  if (e.target === $('drawer') && e.clientX < $('drawer').getBoundingClientRect().left) $('drawer').close()
}

function reset(tab = 0) {
  page = tab
  selected = -1
  agent = query = $('search').value = ''
  limit = pageSize
  render()
}

document.addEventListener('click', event => {
  const d = event.target.closest('button')?.dataset
  if (!d) return
  if (d.id || d.event) {
    const update = logs.find(row => row.seq === Number(d.event))
    const row = tasks.find(row => update ? row.task === update.task : row.seq === Number(d.id))
    if (row) void showDetails(row, false, update?.seq)
  }
  if (d.tab !== undefined) reset(Number(d.tab))
  if (d.agent !== undefined) {
    const name = clients[Number(d.agent)]
    agent = agent === name ? '' : name
    limit = pageSize
    render()
  }
  if (d.state !== undefined) {
    const key = Number(d.state)
    selected = (page === 1 && key === 1) || selected === key ? -1 : key
    page = 0
    render()
  }
  if (d.more !== undefined) { limit += pageSize; work() }
  if (d.reset !== undefined) reset()
})
$('dial').onclick = $('clear').onclick = () => reset()
$('agent').onchange = e => { agent = clients[Number(e.target.value)] || ''; limit = pageSize; render() }
$('period').onchange = e => { period = Number(e.target.value); chart() }
$('layout').onclick = event => {
  const button = event.target.closest('button')
  if (!button) return
  layout = layouts.indexOf(button.id)
  render()
}
$('search').oninput = e => {
  query = e.target.value
  limit = pageSize
  $('clear').hidden = !(query || selected !== -1 || agent)
  work()
}
document.addEventListener('keydown', event => {
  if (!connected() || $('drawer').open) return
  if (event.key === 'Escape') reset()
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && event.target.tagName !== 'INPUT') {
    event.preventDefault()
    $('search').focus()
  }
})

function theme() {
  const light = document.documentElement.classList.contains('light')
  iconButton('theme', light ? 'moon' : 'sun', light ? t.dark : t.light)
}
$('theme').onclick = () => { document.documentElement.classList.toggle('light'); theme() }
theme()
function fullIcon() {
  iconButton('full', document.fullscreenElement ? 'small' : 'full', document.fullscreenElement ? t.exit : t.full)
}
$('full').hidden = !document.fullscreenEnabled
document.onfullscreenchange = fullIcon
fullIcon()
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    $('full').title = t.denied
  }
}
$('pause').onclick = () => {
  paused = !paused
  clearTimeout(timer)
  connection()
  if (!paused) void refresh()
}
$('source').onclick = () => { void refresh() }
document.addEventListener('visibilitychange', () => {
  clearTimeout(timer)
  if (!document.hidden && !paused) void refresh()
})
window.addEventListener('online', () => { if (!paused) void refresh() })
$('foot').textContent = t.readOnly
if (!onHost && validKey.test(incoming)) requestInvite('', incoming)
else if (!localRead && !validKey.test(token || '')) requestInvite(token ? t.invalid : '')
else {
  $('board').hidden = false
  connection()
  void refresh()
}
