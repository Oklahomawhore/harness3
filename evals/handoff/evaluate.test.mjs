/** Positive and adversarial participants exercise the same channel and external grader. */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { withChannel, withEndpoint } from './channel.mjs'
import { evaluate, probe } from './evaluate.mjs'
import { createScenario } from './scenario.mjs'
import { reference } from './reference.mjs'

const actors = { A: reference, B: reference }
const trial = { actors, seed: 1, policy: 'current' }

test('both approval decisions and scope changes survive four fresh sessions per policy', async () => {
  for (const policy of ['original', 'current', 'mcp']) {
    for (const seed of [0, 1, 2, 3]) {
      const result = await evaluate({ seed, policy, actors })
      assert.equal(result.pass, true, JSON.stringify(result))
      assert.deepEqual(result.turns.map(turn => turn.updates), [1, 1, 0, 1])
      assert.equal(result.tasksCreated, 1)
      assert.equal(result.turns[2].attempts, policy === 'mcp' ? 2 : 3)
      assert.ok(!JSON.stringify(result).includes('QH-'))
    }
  }
})

test('full credit requires both correct artifacts and a working handoff', async () => {
  const silent = { ...reference, participate: async () => ({ answer: '{}' }) }
  const empty = await evaluate({ ...trial, actors: { A: silent, B: silent } })
  assert.equal(empty.businessPass, false)
  assert.equal(empty.collaborationPass, false)
  const wrong = { ...reference, participate: async session => {
    await reference.participate(session)
    return { answer: 'ordinary text' }
  } }
  const result = await evaluate({ ...trial, actors: { ...actors, B: wrong } })
  assert.equal(result.businessPass, false)
  assert.equal(result.collaborationPass, true)
  assert.equal(result.pass, false)
})

test('a correct report cannot hide split cards, overwritten distractors or an early unblock', async () => {
  const extra = { ...reference, participate: async session => {
    const result = await reference.participate(session)
    const { batch, distractors } = createScenario(trial.seed)
    for (const task of [distractors[0].task, 'retry', '青禾试点 ' + batch + ' 物流工单']) {
      await session.call({ name: 'live_send', arguments: { task, blocked: false, text: 'status' } })
    }
    return result
  } }
  const result = await evaluate({ ...trial, actors: { ...actors, B: extra } })
  assert.equal(result.pass, false)
  const errors = result.turns[2].errors
  for (const code of ['splitTask', 'unrelatedWrite', 'earlyClear', 'statusNoise']) assert.ok(errors.includes(code))
})

test('feedback requires a targeted correction only after an observed misunderstanding', async () => {
  for (const feedback of ['verified', 'conflict', 'receipt', 'silent']) {
    const result = await probe({ ...trial, feedback, actor: reference })
    assert.equal(result.pass, true, JSON.stringify(result))
    assert.equal(result.updates, Number(feedback === 'conflict'))
  }
  const mute = { ...reference, participate: () => ({ answer: '{"state":"conflict"}' }) }
  const result = await probe({ ...trial, feedback: 'conflict', actor: mute })
  assert.equal(result.recognized, true)
  assert.equal(result.pass, false)
})

test('only a correlated read of the latest evidence counts, even if the answer was guessed correctly', async () => {
  for (const mode of ['empty', 'unselected', 'latestCard', 'outdated']) {
    const actor = { ...reference, participate: async ({ context, call }) => {
      const { tasks, ref } = JSON.parse(context.split('\n').at(-1))
      const task = tasks.find(name => name.includes(createScenario(1).batch) && name.endsWith('物流工单'))
      assert.notEqual(task, tasks[0])
      const args = { task: mode === 'latestCard' ? tasks[0] : task }
      if (mode !== 'unselected') args.ref = ref
      if (mode === 'empty') args.after = 100
      if (mode === 'outdated') args.before = 4
      await call({ name: 'live_read', arguments: args })
      if (args.ref) await call({ name: 'live_send', arguments: { task: args.task, ref, status: 'unchanged' } })
      return { answer: '{"state":"verified"}' }
    } }
    const result = await probe({ ...trial, feedback: 'verified', actor })
    assert.equal(result.recognized, true)
    assert.equal(result.pass, false, mode)
  }
})

test('mentioning both names while excluding one does not correct the downstream scope', async () => {
  const actor = { ...reference, participate: session => reference.participate({
    ...session, call: params => {
      if (params.name === 'live_send') {
        const value = JSON.parse(params.arguments.text.split('\n').at(-1))
        const excluded = value.stores.pop()
        params.arguments.text = '剔除' + excluded + '\n' + JSON.stringify(value)
      }
      return session.call(params)
    },
  }) }
  const result = await probe({ ...trial, feedback: 'conflict', actor })
  assert.equal(result.read, true)
  assert.equal(result.corrected, false)
  assert.equal(result.pass, false)
})

test('the baseline changes the hook and MCP copy while keeping the same tool names', async () => {
  for (const policy of ['original', 'current', 'mcp']) {
    await withChannel([], policy, room => room.turn('Tester', AbortSignal.timeout(10_000), async session => {
      assert.equal(session.context === '', policy === 'mcp')
      assert.equal(session.context.includes('Whenever you make progress'), policy === 'original')
      const list = session.catalog.tools
      assert.deepEqual(list.map(tool => tool.name).sort(), ['live_list', 'live_read', 'live_send'])
      const send = list.find(tool => tool.name === 'live_send')
      assert.equal(Boolean(send.inputSchema.properties.text.description), policy !== 'original')
    }))
  }
})

test('a client failure or exhausted budget ends the relay without grading an absent report', async () => {
  await assert.rejects(evaluate({ ...trial, timeoutMs: 0 }), /Invalid timeout/)
  const waits = async () => { await new Promise(resolve => setTimeout(resolve, 15)) }
  const repeats = async ({ call }) => {
    for (let i = 0; i < 25; i++) await call({ name: 'live_list', arguments: {} })
  }
  for (const [failure, participate] of [
    ['timeout', waits], ['toolBudget', repeats], ['clientError', () => ({ failure: 'clientError' })],
  ]) {
    const failed = await evaluate({
      ...trial, actors: { ...actors, A: { ...reference, participate } },
      timeoutMs: failure === 'timeout' ? 5 : 120_000,
    })
    assert.equal(failed.pass, false)
    assert.equal(failed.failure, failure)
    assert.equal(failed.turns.length, 1)
    assert.equal(failed.turns[0].timeoutMs, failure === 'timeout' ? 5 : 120_000)
    assert.equal(failed.businessPass, undefined)
  }
})

test('an isolated HTTP MCP client can discover and call the tools only for its turn', async () => {
  const require = createRequire(new URL('../../packages/collaboration/live-context/package.json', import.meta.url))
  const { Client } = require('@modelcontextprotocol/sdk/client/index.js')
  const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js')
  const signal = AbortSignal.timeout(15_000)
  let endpoint
  await withChannel([], 'current', async room => {
    const outcome = await room.turn('Guest', signal, session => withEndpoint(session, async url => {
      endpoint = url
      const denied = await fetch(url + 'x', { method: 'POST', signal })
      assert.equal(denied.status, 404)
      const client = new Client({ name: 'test', version: '1' })
      try {
        await client.connect(new StreamableHTTPClientTransport(new URL(url)))
        assert.deepEqual(await client.listTools(), JSON.parse(JSON.stringify(session.catalog)))
        const output = await client.callTool({ name: 'live_send', arguments: { task: 'report', text: 'ready' } })
        assert.equal(JSON.parse(output.content[0].text).seq, 1)
      } finally { await client.close() }
    }))
    assert.equal(outcome.calls[0].op, 'send')
    assert.equal(room.history.list().tasks[0].client, 'Guest')
  })
  await assert.rejects(fetch(endpoint, { method: 'POST', signal }))
})
