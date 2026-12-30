/** Repository-only benchmark driver. Native providers require explicit harness and model choices. */
import { parseArgs } from 'node:util'
import { withEndpoint } from './channel.mjs'
import { evaluate, probe } from './evaluate.mjs'
import { reference } from './reference.mjs'

const { values } = parseArgs({ options: {
  seed: { type: 'string', default: '1' },
  'timeout-ms': { type: 'string', default: '120000' },
  policy: { type: 'string' },
  a: { type: 'string' },
  b: { type: 'string' },
  feedback: { type: 'boolean' },
  compare: { type: 'boolean' },
} })

async function actor(spec) {
  if (!spec) return reference
  const match = /^(codex|claude):([a-zA-Z0-9][\w.-]*)$/.exec(spec)
  if (!match) throw new Error('Specify codex:MODEL or claude:MODEL')
  const [, harness, model] = match
  const key = harness === 'codex' ? 'CODEX_API_KEY' : 'ANTHROPIC_API_KEY'
  if (!process.env[key]?.trim()) throw new Error('Set ' + key + ' before a native run')
  const { runNative } = await import('./native.mjs')
  return {
    harness, model,
    participate: session => withEndpoint(session, async url => {
      try {
        return await runNative({
          harness, model, url, prompt: session.prompt, context: session.context,
          signal: session.signal, timeoutMs: session.timeoutMs,
        })
      } catch (error) {
        // Process errors can contain arguments or provider output. Keep diagnostics out of the public record.
        const timeout = session.signal.aborted || error?.code === 'ETIMEDOUT'
        return { failure: timeout ? 'timeout' : 'clientError' }
      }
    }),
  }
}

if (values.feedback ? values.b : Boolean(values.a) !== Boolean(values.b)) {
  throw new Error('Use --a and --b together for a relay, only --a for --feedback, or neither for scripted validation')
}
if (values.compare && (values.policy || values.feedback)) throw new Error('Use --compare for paired relays only')
if (!/^\d+$/.test(values.seed)) throw new Error('Expected a decimal seed')
const seed = Number(values.seed)
const timeoutMs = Number(values['timeout-ms'])
const A = await actor(values.a)
const B = await actor(values.b)
const directions = [{ A, B }]
if (values.compare && values.a !== values.b) directions.push({ A: B, B: A })
const policies = values.compare ? ['original', 'current'] : [values.policy ?? 'current']
if (seed % 2) policies.reverse()

function report(result) {
  console.log(JSON.stringify(result))
  if (!result.pass) process.exitCode = 1
  return !result.failure
}

trials: for (const actors of directions) {
  for (const policy of policies) {
    if (values.feedback) {
      for (const feedback of ['verified', 'conflict', 'receipt', 'silent']) {
        if (!report(await probe({ seed, policy, timeoutMs, actor: A, feedback }))) break trials
      }
    } else {
      if (!report(await evaluate({ seed, policy, timeoutMs, actors }))) break trials
    }
  }
}
