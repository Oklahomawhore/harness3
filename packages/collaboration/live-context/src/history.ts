/** Durable task progress. No hooks, prompts or replies are written to the log. */
import { DatabaseSync, type StatementSync } from 'node:sqlite'
import { LiveError, type LiveTurn, type Request } from './protocol.ts'

type Update = Pick<Extract<Request, { op: 'send' }>, 'turn' | 'task' | 'client' | 'blocked' | 'conversationTitle'> & {
  text: string
  status: 'active' | 'done'
}
type Entry = Update & { seq: number; time: string }
type Fields = { blocked: number | null; conversationTitle: string | null }
type Stored = Omit<Entry, keyof Fields> & Fields
type Summary = Pick<Stored, 'task' | 'client' | 'seq' | 'time' | 'status' | 'conversationTitle'> & { preview: string }
const lastSignal = "blocked IS NOT NULL OR status = 'done'"

function entry({ blocked, conversationTitle, ...row }: Stored): Entry {
  return { ...row, blocked: blocked === null ? undefined : Boolean(blocked), conversationTitle: conversationTitle ?? undefined }
}

const PAGE = 50
const SCHEMA_VERSION = 5
const latest = 'seq IN (SELECT max(seq) FROM updates GROUP BY task)'

/** A task is identified by its exact normalized name. The latest progress and the latest explicit alert can come from different clients. */
export class History {
  private readonly db: DatabaseSync
  private readonly signal: StatementSync

  constructor(filename: string, readonly taskLimit: number, private readonly idleDays: number) {
    this.db = new DatabaseSync(filename)
    try {
      this.db.exec('PRAGMA journal_mode = WAL; BEGIN IMMEDIATE')
      const version = this.db.prepare('PRAGMA user_version').get()?.user_version
      if (version !== 0 && version !== 4 && version !== SCHEMA_VERSION) throw new Error('Unsupported Live database version')
      this.db.function('fold', { deterministic: true }, value => String(value).normalize().toLowerCase())
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS updates (
          seq INTEGER PRIMARY KEY, turn TEXT NOT NULL UNIQUE, task TEXT NOT NULL,
          client TEXT NOT NULL, text TEXT NOT NULL, time TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('active', 'done'))
        ) STRICT;
        CREATE INDEX IF NOT EXISTS by_task ON updates(task, seq);
      `)
      if (version !== SCHEMA_VERSION) {
        this.db.exec(`
          ALTER TABLE updates ADD COLUMN blocked INTEGER CHECK(blocked IN (0, 1));
          ALTER TABLE updates ADD COLUMN conversationTitle TEXT;
          CREATE INDEX by_signal ON updates(task, seq) WHERE ${lastSignal};
          PRAGMA user_version = ${SCHEMA_VERSION};
        `)
      }
      this.db.exec('COMMIT')
      this.signal = this.db.prepare(`
        SELECT seq, time, client, conversationTitle, substr(text, 1, 120) AS preview, blocked
        FROM updates WHERE task = ? AND (${lastSignal}) ORDER BY seq DESC LIMIT 1
      `)
    } catch (error) {
      this.db.close()
      throw error
    }
  }

  // Another client's progress can arrive while the original conversation still needs attention.
  private alert(task: string) {
    const row = this.signal.get(task) as (Omit<Summary, 'task' | 'status'> & { blocked: number | null }) | undefined
    if (!row?.blocked) return { blocked: false }
    const { seq, time, client, conversationTitle, preview } = row
    return { blocked: true, blocker: { seq, time, client, conversationTitle: conversationTitle ?? undefined, preview } }
  }

  /**
   * Limit only automatic discovery. An explicit read can still retrieve every task.
   * @param recent - tasks selected by this window, newest first.
   * @returns a bounded name directory and the number of other tasks.
   */
  directory(recent: string[]) {
    const cutoff = new Date(Date.now() - this.idleDays * 86_400_000).toISOString()
    const rows = this.db.prepare(`
      SELECT task FROM updates WHERE ${latest} AND status = 'active' AND time >= ?
      ORDER BY coalesce((SELECT key FROM json_each(?) WHERE value = task), ?) ASC, seq DESC LIMIT ?
    `).all(cutoff, JSON.stringify(recent), recent.length, this.taskLimit) as Array<{ task: string }>
    const count = this.db.prepare('SELECT count(DISTINCT task) AS n FROM updates').get()
    return { tasks: rows.map(row => row.task), more: Number(count?.n) - rows.length }
  }

  /**
   * Explicit directory reads include completed and idle tasks.
   * @param input - optional literal name fragment and exclusive sequence bound.
   * @returns latest update previews and current alerts with their original source, newest tasks first.
   */
  list({ query, before = Number.MAX_SAFE_INTEGER }: Pick<Extract<Request, { op: 'list' }>, 'query' | 'before'> = {}) {
    const end = this.db.prepare('SELECT coalesce(max(seq), 0) AS seq FROM updates').get()
    const rows = this.db.prepare(`
      SELECT task, seq, client, conversationTitle, substr(text, 1, 120) AS preview, time, status FROM updates
      WHERE ${latest} AND seq < ? AND ($query IS NULL OR instr(fold(task), fold($query)))
      ORDER BY seq DESC LIMIT ?
    `).all({ $query: query ?? null }, before, PAGE + 1) as Summary[]
    const tasks = rows.slice(0, PAGE).map(({ conversationTitle, ...row }) => ({
      ...row, conversationTitle: conversationTitle ?? undefined, ...this.alert(row.task),
    }))
    return { latest: Number(end?.seq), tasks, more: rows.length > PAGE }
  }

  /**
   * Read the newest page in an exclusive range.
   * @param input - optional exact task, text fragment and sequence bounds.
   * @returns chronological updates, pagination and the current alert for a named task regardless of the page.
   */
  read({ task, query, before = Number.MAX_SAFE_INTEGER, after = 0 }: Extract<Request, { op: 'read' }>) {
    const sql = 'SELECT * FROM updates WHERE seq > ? AND seq < ?' + (task ? ' AND task = ?' : '') +
      ' AND ($query IS NULL OR instr(fold(text), fold($query)) OR instr(fold(task), fold($query))) ORDER BY seq DESC LIMIT ?'
    const rows = this.db.prepare(sql)
      .all({ $query: query ?? null }, after, before, ...(task ? [task] : []), PAGE + 1) as Stored[]
    return { messages: rows.slice(0, PAGE).reverse().map(entry), more: rows.length > PAGE, ...(task && this.alert(task)) }
  }

  /**
   * Find the result of a prior write.
   * @param turn - stable write identifier.
   * @returns the committed update if the request already succeeded.
   */
  get(turn: LiveTurn) {
    const row = this.db.prepare('SELECT * FROM updates WHERE turn = ?').get(turn) as Stored | undefined
    return row && entry(row)
  }

  /**
   * Commit explicit progress. A new active update reopens a completed or inactive task.
   * @param update - task, content, attribution and idempotency key.
   * @returns the original sequence on an exact retry, otherwise the new position.
   */
  append({ turn, task, client, text, status, blocked, conversationTitle }: Update) {
    if (status === 'done' && blocked) throw new LiveError(400, 'A completed task cannot be blocked')
    const prior = this.get(turn)
    if (prior) {
      if (prior.task !== task || prior.client !== client || prior.text !== text || prior.status !== status ||
        prior.blocked !== blocked || prior.conversationTitle !== conversationTitle) {
        throw new LiveError(409, 'This update already has different content')
      }
      return prior.seq
    }
    const insert = this.db.prepare(`
      INSERT INTO updates (turn, task, client, text, time, status, blocked, conversationTitle)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const flag = blocked === undefined ? null : Number(blocked)
    return Number(insert.run(turn, task, client, text, new Date().toISOString(), status, flag, conversationTitle ?? null).lastInsertRowid)
  }

  /** Release the database after active requests settle. */
  close() { this.db.close() }
}
