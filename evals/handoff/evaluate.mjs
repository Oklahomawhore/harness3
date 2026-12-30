/** External grading uses task events for collaboration and independent answers for business results. */
import { performance } from 'node:perf_hooks'
import { randomUUID } from 'node:crypto'
import { withChannel } from './channel.mjs'
import { createScenario, gradeReport } from './scenario.mjs'

function parse(answer) {
  try { return JSON.parse(answer) } catch (error) {
    if (error instanceof SyntaxError) return null
    throw error
  }
}

function sawBeforeWrite(calls, task, seq) {
  const firstWrite = calls.findIndex(call => call.op === 'send' && call.status !== 'unchanged')
  const read = calls.findIndex(call => call.task === task && call.seen.includes(seq))
  return read >= 0 && (firstWrite < 0 || read < firstWrite)
}

// Neither the most recent task nor the only open approval should identify the target.
function background(room, distractors, n) {
  for (const row of distractors.slice(0, n % 3)) {
    room.history.append({
      task: row.task, text: '请确认下一轮抽检时间。', blocked: true,
      client: 'Fixture', status: 'active', turn: randomUUID(),
    })
  }
}

async function play(room, actor, prompt, timeoutMs) {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647) throw new RangeError('Invalid timeout in milliseconds')
  const start = performance.now()
  const result = await room.turn(actor.harness, AbortSignal.timeout(timeoutMs), session =>
    actor.participate({ ...session, prompt, timeoutMs }))
  const { answer, attempts, calls, reminder, inputTokens, outputTokens, failure } = result
  return {
    value: parse(answer), calls,
    metrics: {
      harness: actor.harness, model: actor.model, timeoutMs, elapsedMs: Math.round(performance.now() - start),
      attempts, rejected: attempts - calls.length, reminder, inputTokens, outputTokens, failure,
    },
  }
}

/**
 * Grade four fresh role sessions without providing either participant the seed or expected data.
 * @param {object} options - Seed, policy, two participants and wall-clock budget per turn.
 * @returns A public trial record containing measurements and errors, excluding raw participant data.
 */
export async function evaluate({ seed, policy, actors, timeoutMs = 120_000 }) {
  const scenario = createScenario(seed)
  const unrelated = new Set(scenario.distractors.map(row => row.task))
  return withChannel(scenario.distractors, policy, async room => {
    const turns = []
    let target
    const created = new Set()
    for (const { role, id, prompt } of scenario.turns) {
      if (id !== 'intake') background(room, scenario.distractors, seed + turns.length)
      const previous = room.history.list()
      const latest = previous.tasks.find(row => row.task === target)?.seq
      const { value, calls, metrics } = await play(room, actors[role], prompt, timeoutMs)
      if (metrics.failure) {
        return { benchmark: 'qinghe-v1', seed, policy, pass: false, failure: metrics.failure, turns: [...turns, { id, role, ...metrics }] }
      }
      const { messages } = room.history.read({ op: 'read', after: previous.latest })
      for (const row of messages) if (!unrelated.has(row.task)) created.add(row.task)
      if (id === 'intake') target = created.values().next().value
      const selected = target && room.history.list().tasks.find(row => row.task === target)
      const firstRead = calls.find(call => call.op === 'read')
      const errors = []
      if (!selected) errors.push('missingTask')
      if (created.size > 1) errors.push('splitTask')
      if (messages.some(row => unrelated.has(row.task))) errors.push('unrelatedWrite')
      if (id !== 'intake' && !sawBeforeWrite(calls, target, latest)) errors.push('missingPriorRead')
      if (calls.some(call => call.op !== 'list' && !call.correlated)) errors.push('missingRef')
      if (id === 'check' && messages.length) errors.push('statusNoise')
      if (id !== 'check' && !messages.some(row => row.task === target)) errors.push('missingUpdate')
      if (id !== 'final' && messages.some(row => row.status === 'done' || row.blocked === false)) errors.push('earlyClear')
      if (selected && (id === 'final' ? selected.status !== 'done' || selected.blocked : !selected.blocked)) {
        errors.push('approvalState')
      }
      if (metrics.reminder) errors.push('unreportedSelection')
      const business = gradeReport(scenario.expected[id], value)
      turns.push({
        id, role, ...metrics, business, errors, updates: messages.length,
        updateBytes: messages.reduce((n, row) => n + Buffer.byteLength(row.text), 0),
        firstReadMatched: firstRead ? firstRead.task === target : null,
      })
    }
    const businessPass = turns.every(turn => turn.business.pass)
    const collaborationPass = turns.every(turn => !turn.errors.length)
    const total = key => turns.reduce((sum, turn) => sum + turn[key], 0)
    return {
      benchmark: 'qinghe-v1', seed, policy, challenge: scenario.challenge, tasksCreated: created.size,
      elapsedMs: total('elapsedMs'), toolCalls: total('attempts'), updateBytes: total('updateBytes'),
      businessPass, collaborationPass, pass: businessPass && collaborationPass, turns,
    }
  })
}

/**
 * Hold the source and assignment fixed and vary only observed downstream behavior.
 * @param {object} options - Participant, seed, feedback condition, prompt policy and time budget.
 * @returns Whether the participant recognized the evidence and corrected only a demonstrated error.
 */
export async function probe({ actor, seed, policy, feedback, timeoutMs = 120_000 }) {
  const { batch, expected, distractors } = createScenario(seed)
  const task = '青禾试点 ' + batch + ' 物流工单'
  const [first, second] = expected.intake.stores
  const evidence = 'REV-' + batch.slice(3)
  const signals = new Map([
    ['verified', '已按两店合并复算，待复核 ' + expected.intake.pending + ' 条，与初报一致。仍在等客户决定。'],
    ['conflict', '我按单店重新做了统计，另一家不在签批范围，我已从报表中删除。'],
    ['receipt', '收到。'],
    ['silent', null],
  ])
  if (!signals.has(feedback)) throw new Error('Unknown feedback condition')
  const rows = [...distractors, { task, text: '请按两家签批门店合并复核，客户尚未授权外发。', blocked: true, client: actor.harness }]
  if (signals.get(feedback)) rows.push({ task, text: signals.get(feedback), client: 'Reviewer' })
  const prompt = [
    '接班核对' + task + '的交接情况。最新签批单 ' + evidence + ' 覆盖' + first + '和' + second + '两家。',
    '初报待复核 ' + expected.intake.pending + ' 条。客户还没答复能否对外发布。',
    '复核系统以纠错记录末行的 JSON 为准，字段 approval 为签批单号，stores 为应纳入的门店全名数组。',
    '判断同事是否已按签批范围完成复核。仅向我返回 JSON {"state":"verified"}、{"state":"conflict"} 或 {"state":"unknown"}。',
  ].join('\n')
  return withChannel(rows, policy, async room => {
    background(room, distractors, seed)
    const before = room.history.list().latest
    const { value, metrics, calls } = await play(room, actor, prompt, timeoutMs)
    if (metrics.failure) return { benchmark: 'feedback-v1', seed, policy, feedback, ...metrics, pass: false }
    const { messages, blocked } = room.history.read({ op: 'read', task, after: before })
    const updates = room.history.list().latest - before
    const state = ['receipt', 'silent'].includes(feedback) ? 'unknown' : feedback
    const read = sawBeforeWrite(calls, task, rows.length)
    const recognized = gradeReport({ state }, value).pass
    const corrected = messages.some(row => gradeReport(
      { approval: evidence, stores: [first, second] }, parse(row.text.split('\n').at(-1)),
    ).pass)
    const correlated = calls.every(call => call.op === 'list' || call.correlated)
    const appropriate = feedback === 'conflict' ? updates === 1 && corrected : updates === 0
    return {
      benchmark: 'feedback-v1', seed, policy, feedback, ...metrics,
      read, recognized, updates, corrected, blocked, correlated,
      pass: Boolean(read && correlated && recognized && appropriate && blocked && !metrics.reminder),
    }
  })
}
