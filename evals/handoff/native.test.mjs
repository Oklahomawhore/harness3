/** Exercise CLI isolation and response handling with captured arguments and synthetic protocol replies. */
import assert from 'node:assert/strict'
import { access, readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { runNative } from './native.mjs'

const turn = {
  harness: 'codex', model: 'fixture-1', prompt: '本批数据', context: 'Current turn\n"quoted" data',
  url: 'http://127.0.0.1:4567/temporary-endpoint', signal: new AbortController().signal,
}
const env = { CODEX_API_KEY: 'fixture-a', ANTHROPIC_API_KEY: 'fixture-b', OTHER_SECRET: 'private' }
const completed = { type: 'turn.completed', usage: { input_tokens: 50, cached_input_tokens: 20, output_tokens: 5 } }
const message = { type: 'item.completed', item: { type: 'agent_message', text: 'answer' } }
const result = { type: 'result', subtype: 'success', result: 'answer' }

function reply(...events) {
  return { exitCode: 0, stdout: events.map(event => JSON.stringify(event)).join('\n') }
}

test('Codex uses a disposable read-only profile and returns only the last answer', async () => {
  let home
  const response = await runNative(turn, { env, async execute(name, args, options) {
    home = options.env.HOME
    assert.equal(name, 'codex')
    assert.equal(options.env.CODEX_API_KEY, env.CODEX_API_KEY)
    assert.equal(options.env.ANTHROPIC_API_KEY, undefined)
    assert.equal(options.env.OTHER_SECRET, undefined)
    assert.equal(options.extendEnv, false)
    assert.equal(options.cancelSignal, turn.signal)
    assert.equal(options.input, turn.prompt)
    assert.equal(options.env.CODEX_HOME, home)
    assert.notEqual(options.env.TEMP, home)
    assert.deepEqual(await readdir(options.cwd), [])
    assert.equal(args[args.indexOf('--sandbox') + 1], 'read-only')
    assert.ok(args.includes('--ephemeral'))
    assert.ok(!args.includes(turn.url))
    const config = await readFile(join(home, 'config.toml'), 'utf8')
    assert.ok(config.includes(JSON.stringify(turn.context)))
    assert.ok(config.includes(JSON.stringify(turn.url)))
    assert.ok(config.includes('features.shell_tool = false'))
    return reply({ type: 'item.completed', item: { type: 'error', severity: 'warning' } },
      { ...message, item: { ...message.item, text: 'progress' } },
      { type: 'item.completed', item: { type: 'mcp_tool_call', server: 'live' } }, message, completed)
  } })
  assert.deepEqual(response, { answer: 'answer', inputTokens: 50, outputTokens: 5 })
  await assert.rejects(access(home), { code: 'ENOENT' })
})

test('Claude receives no built-ins, a single allowed server and counts all three input buckets', async () => {
  const response = await runNative({ ...turn, harness: 'claude', timeoutMs: 180_000 }, { env, async execute(name, args, options) {
    assert.equal(name, 'claude')
    assert.equal(options.timeout, 180_000)
    assert.equal(options.env.ANTHROPIC_API_KEY, env.ANTHROPIC_API_KEY)
    assert.equal(options.env.CODEX_API_KEY, undefined)
    assert.equal(options.env.CLAUDE_CONFIG_DIR, options.env.HOME)
    assert.equal(args[args.indexOf('--tools') + 1], '')
    assert.equal(args[args.indexOf('--allowedTools') + 1], 'mcp__live__*')
    assert.ok(args.includes('--no-session-persistence') && args.includes('--strict-mcp-config') && args.includes('--bare'))
    const readArg = flag => readFile(args[args.indexOf(flag) + 1], 'utf8')
    assert.equal(await readArg('--append-system-prompt-file'), turn.context)
    assert.deepEqual(JSON.parse(await readArg('--mcp-config')), { mcpServers: { live: { type: 'http', url: turn.url } } })
    return reply({ ...result, usage: { input_tokens: 2, cache_creation_input_tokens: 4, cache_read_input_tokens: 3, output_tokens: 1 } })
  } })
  assert.deepEqual(response, { answer: 'answer', inputTokens: 9, outputTokens: 1 })
})

test('a plain comparison has neither a hook prompt nor an MCP server', async () => {
  const response = await runNative({ ...turn, harness: 'claude', context: '', url: undefined }, {
    env, async execute(_, args) {
      assert.ok(!args.includes('--allowedTools') && !args.includes('--append-system-prompt-file'))
      const file = args[args.indexOf('--mcp-config') + 1]
      assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { mcpServers: {} })
      return reply(result)
    },
  })
  assert.deepEqual(response, { answer: 'answer' })
})

test('invalid participants, credentials, endpoints and cancellation stop before launch', async () => {
  const execute = () => assert.fail('unexpected launch')
  await assert.rejects(runNative(turn, { env: {}, execute }), /CODEX_API_KEY/u)
  await assert.rejects(runNative({ ...turn, signal: AbortSignal.abort() }, { env, execute }), { name: 'AbortError' })
  for (const change of [{ harness: 'unknown' }, { model: '--flag' }, { url: 'https://example.org/' }]) {
    await assert.rejects(runNative({ ...turn, ...change }, { env, execute }), /Expected/u)
  }
})

test('timeouts, malformed replies, other tools and failed turns cannot produce a score or expose CLI output', async () => {
  for (const [harness, outcome, reason] of [
    ['codex', { ...reply(message, completed), timedOut: true, stderr: 'private' }, /timeout=true/u],
    ['codex', { exitCode: 0, stdout: 'private' }, /Invalid CLI JSON/u],
    ['codex', reply(message), /Incomplete Codex/u],
    ['codex', reply({ item: { type: 'command_execution' } }, message, completed), /Unexpected Codex tool/u],
    ['codex', reply({ item: { type: 'error', severity: 'error' } }, message, completed), /Unexpected Codex tool/u],
    ['codex', reply(completed), /Missing final/u],
    ['claude', reply({ ...result, is_error: true, result: 'private' }), /Incomplete Claude/u],
    ['claude', reply({ ...result, usage: { input_tokens: -1, output_tokens: 3 } }), /Invalid CLI usage/u],
  ]) {
    let home
    const execute = (_, args, options) => { home = options.env.HOME; return outcome }
    await assert.rejects(runNative({ ...turn, harness }, { env, execute }),
      error => reason.test(error.message) && !error.message.includes('private'))
    await assert.rejects(access(home), { code: 'ENOENT' })
  }
})
