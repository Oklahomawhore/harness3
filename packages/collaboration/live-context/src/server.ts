/** Invitation-authenticated clients and a read-only loopback board share one listener. */
import { timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo, Socket } from 'node:net'
import { networkInterfaces } from 'node:os'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { renderSVG } from 'uqr'
import { z } from 'zod'
import { hook } from './connection.ts'
import { History } from './history.ts'
import { Live } from './live.ts'
import { tools } from './mcp.ts'
import { Writer, type ModelOptions } from './model.ts'
import { clientName, listing, LiveError, reading, request } from './protocol.ts'

const assets = new Map<string, [string, string]>([
  ['/', ['board.html', 'text/html']],
  ['/history', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/copy.js', ['copy.js', 'text/javascript']],
  ['/app.css', ['app.css', 'text/css']],
  ['/board', ['board.html', 'text/html']],
  ['/board.css', ['board.css', 'text/css']],
  ['/board.js', ['board.js', 'text/javascript']],
  ['/board-copy.js', ['board-copy.js', 'text/javascript']],
  ['/favicon.ico', ['live.svg', 'image/svg+xml']],
])

const boardRead = z.discriminatedUnion('op', [
  listing.extend({ op: z.literal('list') }),
  reading.omit({ ref: true }).extend({ op: z.literal('read') }),
])

/**
 * Limit invitation-free reads to direct, same-origin visits on the host.
 * @param socket - both ends of the accepted connection, independent of any HTTP headers.
 * @param headers - browser origin and proxy indicators.
 * @param port - port bound by this Live host.
 * @returns whether the request may read the board without an invitation.
 */
export function localBoard(socket: Pick<Socket, 'remoteAddress' | 'localAddress'>, headers: IncomingHttpHeaders, port: number) {
  if (socket.remoteAddress !== '127.0.0.1' || socket.localAddress !== '127.0.0.1') return false
  if (Object.keys(headers).some(key => key === 'forwarded' || key === 'x-real-ip' || key.startsWith('x-forwarded-'))) return false
  const suffix = port === 80 ? '' : ':' + String(port)
  return (headers.host === '127.0.0.1' + suffix || headers.host === 'localhost' + suffix) &&
    headers.origin === 'http://' + headers.host &&
    (headers['sec-fetch-site'] === undefined || headers['sec-fetch-site'] === 'same-origin')
}

/** Resolved deployment settings for one trust group. */
export interface HostOptions {
  host: string
  port: number
  database: string
  token: string
  taskLimit: number
  idleDays: number
  refreshMs: number
  requestTimeoutMs: number
  model?: ModelOptions
}

function authorized(req: IncomingMessage, token: string) {
  const actual = Buffer.from(req.headers.authorization ?? '')
  const expected = Buffer.from('Bearer ' + token)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

function send(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(value))
}

async function body(req: IncomingMessage) {
  if (req.headers['content-type']?.split(';')[0]?.trim() !== 'application/json') throw new LiveError(415, 'Expected JSON')
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const part of req.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
    bytes += part.length
    if (bytes > 1_048_576) throw new LiveError(413, 'Message too large')
    chunks.push(part)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown } catch {
    throw new LiveError(400, 'Invalid JSON')
  }
}

function addresses(host: string) {
  if (host !== '0.0.0.0') return [host]
  return [...new Set(Object.values(networkInterfaces()).flatMap(list => list ?? [])
    .filter(row => row.family === 'IPv4' && !row.internal).map(row => row.address))]
}

/**
 * Open the database and listener. Shutdown interrupts pending model calls before closing the log.
 * @param options - resolved parameters including the connection secret.
 * @returns the local URL and an idempotent asynchronous disposer.
 */
export async function serve(options: HostOptions) {
  const { host, token, model } = options
  const writer = model ? new Writer(model) : undefined
  const history = new History(options.database, options.taskLimit, options.idleDays)
  const live = new Live(history, writer)
  const lifetime = new AbortController()
  const active = new Set<Promise<void>>()
  const server = createServer({ requestTimeout: options.requestTimeoutMs }, (req, res) => {
    const job = dispatch(req, res).catch((error: unknown) => {
      if (res.headersSent || res.destroyed) return res.destroy()
      if (error instanceof z.ZodError) send(res, 400, { error: 'Invalid request fields' })
      else if (error instanceof LiveError) send(res, error.status, { error: error.message })
      else send(res, 500, { error: 'Live host error' })
    }).then(() => { active.delete(job) })
    active.add(job)
  })
  let port = options.port
  async function dispatch(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    const url = new URL(String(req.url), 'http://localhost')
    const asset = assets.get(url.pathname)
    if (req.method === 'GET' && asset) {
      const data = readFileSync(new URL('./public/' + asset[0], import.meta.resolve('@deepseek-ai/dsh-live-context/package.json')))
      res.writeHead(200, { 'Content-Type': asset[1] + '; charset=utf-8' })
      return void res.end(data)
    }
    if (url.pathname === '/board/data') {
      if (!localBoard(req.socket, req.headers, port)) throw new LiveError(403, 'Local board only')
      if (req.method !== 'POST') throw new LiveError(405, 'Use POST')
      const query = boardRead.parse(await body(req))
      if (query.op === 'list') {
        send(res, 200, { ...history.list(query), refreshMs: options.refreshMs })
        return
      }
      const page = history.read(query)
      const messages = page.messages.map(({ seq, time, task, text, client, status, blocked, conversationTitle }) =>
        ({ seq, time, task, text, client, status, blocked, conversationTitle }))
      send(res, 200, { ...page, messages })
      return
    }
    if (!['/api', '/mcp', '/pair', '/hook'].includes(url.pathname)) throw new LiveError(404, 'Unknown route')
    if (!authorized(req, token)) throw new LiveError(401, 'Connection invitation required')
    if (req.headers.origin && req.headers.origin !== 'http://' + String(req.headers.host)) throw new LiveError(403, 'Invalid origin')
    if (req.method !== 'POST') throw new LiveError(405, 'Use POST')
    const value = await body(req)
    if (url.pathname === '/pair') {
      const links = addresses(host).map(ip => 'http://' + ip + ':' + String(port) + '/#' + token)
      send(res, 200, { links: links.map(link => ({ link, qr: renderSVG(link) })) })
      return
    }
    if (url.pathname === '/mcp') {
      const client = clientName.parse(url.searchParams.get('client') ?? 'MCP')
      const mcp = tools(client, (input, signal) => live.run(input, AbortSignal.any([signal, lifetime.signal])))
      const transport = new StreamableHTTPServerTransport({ enableJsonResponse: true })
      try {
        // The SDK transport exposes undefined callbacks via getters while its interface marks them optional.
        await mcp.connect(transport as Parameters<typeof mcp.connect>[0])
        await transport.handleRequest(req, res, value)
      } finally { await mcp.close() }
      return
    }
    const gone = new AbortController()
    res.once('close', () => { gone.abort() })
    const signal = AbortSignal.any([lifetime.signal, gone.signal])
    if (url.pathname === '/hook') {
      const result = await hook(clientName.parse(url.searchParams.get('client')), value, input => live.run(input, signal))
      send(res, 200, result)
      return
    }
    const input = request.parse(value)
    const result = await live.run(input, signal)
    send(res, 200, input.op === 'list' ? { ...result, model: Boolean(writer), refreshMs: options.refreshMs } : result)
  }

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen({ host, port }, () => {
        server.off('error', reject)
        resolve()
      })
    })
  } catch (error) {
    history.close()
    throw error
  }
  // listen() already succeeded with TCP options, so this cannot be a pipe address.
  port = (server.address() as AddressInfo).port
  const origin = 'http://' + (host === '0.0.0.0' ? '127.0.0.1' : host) + ':' + String(port)
  let closing: Promise<void> | undefined
  async function dispose() {
    lifetime.abort()
    const stopped = new Promise<void>((resolve) => { server.close(() => { resolve() }) })
    server.closeAllConnections()
    await stopped
    await Promise.allSettled(active)
    history.close()
  }
  return { origin, close: () => closing ??= dispose() }
}
