/** One fresh CLI invocation per role. Credentials, process output and the private MCP URL stay out of diagnostics. */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execa } from 'execa'

const privateFile = { mode: 0o600, flag: 'wx' }

async function codexArgs(home, { model, context, url }) {
  const config = [
    'approval_policy = "never"', 'web_search = "disabled"', 'forced_login_method = "api"',
    'analytics.enabled = false', 'features.goals = false',
    'features.shell_tool = false', 'features.view_image = false', 'features.apps = false',
    'agents.enabled = false', 'features.shell_snapshot = false', 'features.memories = false',
  ]
  if (context) config.push('developer_instructions = ' + JSON.stringify(context))
  if (url) config.push('[mcp_servers.live]', 'url = ' + JSON.stringify(url),
    'required = true', 'default_tools_approval_mode = "approve"')
  await writeFile(join(home, 'config.toml'), config.join('\n') + '\n', privateFile)
  return ['exec', '--ephemeral', '--skip-git-repo-check', '--sandbox', 'read-only', '--json', '--model', model, '-']
}

async function claudeArgs(home, { model, context, url }) {
  const file = join(home, 'mcp.json')
  const mcpServers = url ? { live: { type: 'http', url } } : {}
  await writeFile(file, JSON.stringify({ mcpServers }), privateFile)
  const args = [
    '--print', '--bare', '--no-session-persistence', '--strict-mcp-config', '--mcp-config', file,
    '--permission-mode', 'dontAsk', '--tools', '', '--model', model, '--output-format', 'json',
  ]
  if (url) args.push('--allowedTools', 'mcp__live__*')
  if (context) {
    const instructions = join(home, 'instructions.txt')
    await writeFile(instructions, context, privateFile)
    args.push('--append-system-prompt-file', instructions)
  }
  return args
}

function parse(text) {
  try { return JSON.parse(text) } catch {
    // A parser exception may quote private CLI output.
    throw new Error('Invalid CLI JSON')
  }
}

function decode(harness, stdout, url) {
  let answer, usage
  if (harness === 'codex') {
    const events = stdout.trim().split(/\r?\n/u).map(parse)
    for (const event of events) {
      const item = event?.item
      if (!item) continue
      if (item.type === 'error' && item.severity === 'warning') continue
      if (item.type === 'agent_message' && event.type === 'item.completed') answer = item.text
      if (['agent_message', 'reasoning', 'todo_list'].includes(item.type)) continue
      if (url && item.type === 'mcp_tool_call' && item.server === 'live') continue
      throw new Error('Unexpected Codex tool or item')
    }
    const last = events.at(-1)
    if (last?.type !== 'turn.completed') throw new Error('Incomplete Codex turn')
    usage = last.usage
  } else {
    const result = parse(stdout)
    if (result?.type !== 'result' || result.subtype !== 'success' || result.is_error) throw new Error('Incomplete Claude turn')
    answer = result.result
    usage = result.usage
  }
  if (typeof answer !== 'string' || !answer.trim()) throw new Error('Missing final CLI answer')
  if (!usage) return { answer }
  // Codex includes cached tokens in input_tokens. Claude reports them separately.
  const inputTokens = usage.input_tokens + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0)
  const outputTokens = usage.output_tokens
  if (![inputTokens, outputTokens].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('Invalid CLI usage')
  return { answer, inputTokens, outputTokens }
}

/**
 * Run one paid model turn in an empty directory, with a new profile and only the selected provider key.
 * @param {object} turn - Harness (codex or claude), model, prompt, hook context, time budget, optional loopback URL and abort signal.
 * @param {object} runtime - Process launcher and source environment. Defaults to execa and the current environment.
 * @returns Final answer and, if reported, token counts including cached inputs.
 */
export async function runNative(turn, { execute = execa, env = process.env } = {}) {
  const { harness, model, prompt, url, signal, timeoutMs = 120_000 } = turn
  if (!['codex', 'claude'].includes(harness)) throw new Error('Expected codex or claude')
  if (typeof model !== 'string' || !/^[a-z0-9][a-z0-9._-]*$/iu.test(model)) throw new Error('Expected a model ID')
  if (url && !/^http:\/\/127\.0\.0\.1:\d+\/[a-z0-9-]+$/iu.test(url)) throw new Error('Expected a local turn endpoint')
  const key = harness === 'codex' ? 'CODEX_API_KEY' : 'ANTHROPIC_API_KEY'
  if (!env[key]?.trim()) throw new Error(`Set ${key} for this benchmark`)
  signal?.throwIfAborted()
  const home = await mkdtemp(join(tmpdir(), 'handoff-'))
  try {
    const cwd = join(home, 'work')
    // Codex refuses helper binaries when CODEX_HOME is inside the child's temporary directory.
    const scratch = join(home, 'scratch')
    await mkdir(cwd)
    await mkdir(scratch)
    const isolated = {
      HOME: home, USERPROFILE: home, CODEX_HOME: home, CLAUDE_CONFIG_DIR: home, APPDATA: home, LOCALAPPDATA: home,
      TMPDIR: scratch, TMP: scratch, TEMP: scratch, [key]: env[key],
    }
    if (harness === 'claude') {
      isolated.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = '1'
      isolated.DISABLE_AUTOUPDATER = '1'
      isolated.CLAUDE_CODE_DISABLE_TERMINAL_TITLE = '1'
    }
    for (const name of ['PATH', 'PATHEXT', 'SystemRoot']) if (env[name]) isolated[name] = env[name]
    const args = await (harness === 'codex' ? codexArgs : claudeArgs)(home, turn)
    const result = await execute(harness, args, {
      cwd, input: prompt, env: isolated, extendEnv: false, windowsHide: true,
      cancelSignal: signal, killDescendants: true, timeout: timeoutMs, reject: false,
    })
    if (result.failed || result.exitCode !== 0 || result.timedOut || result.isCanceled || signal?.aborted) {
      const failure = new Error(`${harness} failed (exit=${result.exitCode}, timeout=${!!result.timedOut}, canceled=${!!result.isCanceled})`)
      if (result.timedOut) failure.code = 'ETIMEDOUT'
      throw failure
    }
    return decode(harness, result.stdout, url)
  } finally {
    await rm(home, { recursive: true, force: true, maxRetries: 3 })
  }
}
