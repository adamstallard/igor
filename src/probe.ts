import { randomUUID } from 'node:crypto'
import type { SpendRecord } from './budget.js'
import {
  APPEND_DEADLINE_MS, CLOCK_SKEW_MS, decides, dueAnItem, KEEPALIVE_MS, PROBE_LAPSE_MS, PROBE_SETTLE_MS, recordedConditions,
  type Circumstances, type Condition, type ConditionSettings, type Unjudged,
} from './conditions.js'

/**
 * Taking a stopped scope's probe, so that of all the Igors that see it due, one takes one item.
 *
 * Nothing locks. An Igor appends a probe row, waits until every other Igor's row that could come
 * first must have landed, and reads the log again: the first row that has not ended wins, and every
 * reader agrees which that is. The rules for reading the rows are in `conditions.ts`; this file is
 * what an Igor writes and when.
 */

/** The execution log, as this file needs it. */
export interface ExecutionLog {
  /** Every row, read afresh. Throws where any of it cannot be read. */
  read: () => Promise<SpendRecord[]>
  append: (row: Record<string, unknown>, message: string) => Promise<void>
  /** How many milliseconds this machine's clock is ahead of GitHub's. Undefined until GitHub has answered once. */
  clockOffset: () => Promise<number | undefined>
}

/** Time, so that a test need not wait for it. */
export interface Clock {
  now: () => number
  /** Resolves after `ms`, or as soon as `until` aborts. */
  sleep: (ms: number, until?: AbortSignal) => Promise<void>
}

export const SYSTEM_CLOCK: Clock = {
  now: () => Date.now(),
  sleep: (ms, until) =>
    new Promise((resolve) => {
      if (until?.aborted === true) return resolve()
      const done = () => {
        clearTimeout(timer)
        until?.removeEventListener('abort', done)
        resolve()
      }
      const timer = setTimeout(done, ms)
      until?.addEventListener('abort', done)
    }),
}

/** An item an Igor may go on to work. */
export interface Taken {
  /** The probe rows it was taken by: none, for an item that probes no condition. */
  probes: readonly string[]
  /** Voids those rows. Call it only where the item had no run, whose row would have ended them. */
  release: () => Promise<void>
}

/** How a run under way learns that a condition has stopped its role or its seat. */
export interface RunWatch {
  /**
   * The condition whose stop ends the run, by a fresh read of the log. Undefined where none does.
   * Throws where the log cannot be read.
   */
  stop: () => Promise<Condition | undefined>
  /**
   * Reads the log every few minutes, calls `ended` once a read shows such a stop, and returns what
   * turns the watch off. A read that fails is made again at the next interval.
   */
  during: (ended: (condition: Condition) => void) => () => void
}

export interface Prober {
  /**
   * Bids for these conditions' probe with `item`, and resolves once every bid is won. Undefined
   * where any is not, after trying to void every row it wrote. `only` says that this Igor can take
   * no other item, and lets it bid with the one that was in work when a condition opened.
   */
  bid: (keys: readonly string[], item: string, only?: boolean) => Promise<Taken | undefined>
  /** Stops the keepalives of these probe rows, once they have ended or this Igor gave up ending them. */
  finish: (probes: readonly string[]) => void
  /** The watch of one run on this seat. `probes` returns the identifiers of the run's probe rows. */
  watch: (probes: () => readonly string[], seat?: string) => RunWatch
  /** False where this machine's clock is known to be too far off GitHub's to act on, and warns then. */
  clockIsRight: (instead: string) => Promise<boolean>
  /** Notes when an outcome waiting to be judged was first seen. */
  note: (conditions: readonly Condition[]) => void
  /** Voids the probe rows that nothing has kept alive for 20 minutes, and judges the probes that are ready. */
  tend: () => Promise<void>
  /** Judges every probe that has ended, first waiting out what is left of its settle interval. */
  settle: () => Promise<void>
}

/** Taken with no bid, for an item that is not a probe. */
export const NO_PROBE: Taken = { probes: [], release: async () => {} }

/**
 * One cycle's choice of whether an item that was in work when a condition opened may be its probe:
 * only where the cycle could take no other item.
 */
export class LastResort {
  private other = false
  private first: (() => Promise<unknown>) | undefined

  /**
   * Notes one item of the cycle, and returns `opened`: whether its gate said `notThisItem`, so that
   * it is passed over for now. `run` calls the `take` of the first item passed over, to work it as
   * the only item.
   */
  passOver(opened: boolean, take: () => Promise<unknown>): boolean {
    if (opened) this.first ??= take
    else this.other = true
    return opened
  }

  /** Call at the end of a cycle that asked about every item it could take. Do not call it where the cycle stopped early. */
  async run(): Promise<void> {
    if (!this.other) await this.first?.()
  }
}

/** Works a taken item, and ends its probe rows where the run left no row to end them. */
export async function working<T extends { execution?: unknown }>(taken: Taken, work: () => Promise<T>): Promise<T> {
  let run: T | undefined
  try {
    run = await work()
    return run
  } finally {
    if (run?.execution === undefined) await taken.release()
  }
}

const RETRY_MS = 30_000
/** Under the keepalive interval, so that a stop is read within one interval of the row that causes it. */
const WATCH_MS = KEEPALIVE_MS - RETRY_MS
/** Attempts at a void row. Where all fail, the probe row goes on holding the scope until it lapses. */
const VOID_ATTEMPTS = 3

export interface ProberOptions {
  log: ExecutionLog
  settings: ConditionSettings
  role: string
  /** The seats the role draws on now. */
  seats: () => readonly string[]
  /**
   * When a seat probe could next test a seat's credential, for these rows of the execution log. A run is
   * not stopped until this answers, so it must answer within a time limit and must not reject. It gives
   * undefined where that time cannot be read.
   */
  seatProbeAt: (rows: readonly SpendRecord[]) => Promise<Circumstances['seatProbeAt']>
  /** A hash of the credential a seat resolves now, or undefined where none does. */
  credentialOf: (seat: string) => Promise<string | undefined>
  out: { say: (line: string) => void; warn: (line: string) => void }
  clock?: Clock
}

export function prober({ log, settings, role, seats, seatProbeAt, credentialOf, out, clock = SYSTEM_CLOCK }: ProberOptions): Prober {
  /** Probe rows this process still works for, each with the switch that ends its keepalives. */
  const held = new Map<string, AbortController>()
  /** Every probe row this process appended, or tried to. */
  const own = new Set<string>()
  /** When each cooldown's outcome was first seen, by condition key and occurrence. */
  const seen = new Map<string, number>()

  const say = (error: unknown): string => (error instanceof Error ? error.message : String(error))

  const clockIsRight = async (instead: string): Promise<boolean> => {
    const offset = await log.clockOffset()
    if (offset === undefined || Math.abs(offset) <= CLOCK_SKEW_MS) return true
    const minutes = Number((Math.abs(offset) / 60_000).toFixed(1))
    out.warn(`this machine's clock is ${minutes} minutes ${offset > 0 ? 'ahead of' : 'behind'} GitHub's, so this Igor ${instead}`)
    return false
  }

  /** The open conditions of this Igor's scopes that a probe clears, as a read of the log shows them. */
  const openIn = async (rows: readonly SpendRecord[], here: Circumstances): Promise<Condition[]> => {
    const found = recordedConditions(rows, settings, clock.now(), here).filter(
      (c) => c.probe !== undefined && (c.scope.kind === 'role' ? c.scope.name === role : seats().includes(c.scope.name)),
    )
    const holds = await Promise.all(
      found.map(async (c) => c.discriminator === undefined || (await credentialOf(c.scope.name)) === c.discriminator),
    )
    return found.filter((_, i) => holds[i])
  }

  /** Fails an append that has not landed by the deadline. It may still land afterwards. */
  const within = async (append: Promise<void>): Promise<void> => {
    append.catch(() => undefined)
    const settled = new AbortController()
    const late = clock.sleep(APPEND_DEADLINE_MS, settled.signal).then(() => {
      if (!settled.signal.aborted) throw new Error(`no answer within ${APPEND_DEADLINE_MS / 1000} seconds`)
    })
    try {
      await Promise.race([append, late])
    } finally {
      settled.abort()
    }
  }

  const keepAlive = (id: string, key: string): void => {
    const stop = new AbortController()
    held.set(id, stop)
    const { signal } = stop
    const show = async (): Promise<boolean> => {
      try {
        await within(log.append({ kind: 'keepalive', key, probe: id, role }, `Probe for ${key} still running`))
        return true
      } catch (error) {
        if (!signal.aborted) out.warn(`could not keep the probe row for ${key} alive: ${say(error)}`)
        return false
      }
    }
    void (async () => {
      let due = clock.now() + KEEPALIVE_MS
      for (;;) {
        // Never longer than the interval, even where the clock is set back meanwhile.
        await clock.sleep(Math.min(KEEPALIVE_MS, Math.max(0, due - clock.now())), signal)
        const began = clock.now()
        due = began + KEEPALIVE_MS
        while (!signal.aborted && (await clockIsRight('appends no keepalive for its probe row')) && !signal.aborted) {
          if ((await show()) || clock.now() + RETRY_MS >= due) break
          await clock.sleep(RETRY_MS, signal)
        }
        if (signal.aborted) return
      }
    })()
  }

  const finish = (probes: readonly string[]): void => {
    for (const id of probes) {
      held.get(id)?.abort()
      held.delete(id)
    }
  }

  const voidRow = (id: string, key: string) =>
    log.append({ kind: 'probe', void: true, key, probe: id, role }, `Probe for ${key} ended with no run`)

  const release = async (rows: ReadonlyMap<string, string>): Promise<void> => {
    for (const [id, key] of rows) {
      for (let attempt = 1; ; attempt++) {
        try {
          await voidRow(id, key)
          break
        } catch (error) {
          out.warn(`could not end the probe row for ${key}: ${say(error)}`)
          if (attempt === VOID_ATTEMPTS) break
          await clock.sleep(RETRY_MS)
        }
      }
      finish([id])
    }
  }

  /** Appends one key's probe row to `rows`, and says whether it won along with those before it. */
  const bidFor = async (key: string, item: string, only: boolean, rows: Map<string, string>): Promise<boolean> => {
    if (!(await clockIsRight('bids for no probe'))) return false
    const due = (await openIn(await log.read(), only ? {} : { item })).find((c) => c.key === key)
    const occurrence = due?.probe?.occurrence
    if (due === undefined || !dueAnItem(due) || occurrence === undefined) return false

    const id = randomUUID()
    rows.set(id, key)
    own.add(id)
    keepAlive(id, key)
    await within(log.append({ id, kind: 'probe', key, occurrence, item, role }, `Probe for ${key}`))
    out.say(`asked to probe \`${key}\` with ${item}; the log says in ${PROBE_SETTLE_MS / 60_000} minutes whether this Igor may`)
    await clock.sleep(PROBE_SETTLE_MS)

    const now = await openIn(await log.read(), {})
    return [...rows].every(([row, of]) => decides(now.find((c) => c.key === of), row))
  }

  const bid = async (keys: readonly string[], item: string, only = false): Promise<Taken | undefined> => {
    const rows = new Map<string, string>()
    // One at a time and in one order for every Igor, so that two items probing the same two keys
    // cannot each win one and lose the other.
    for (const key of [...keys].sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))) {
      let won = false
      try {
        won = await bidFor(key, item, only, rows)
      } catch (error) {
        out.warn(`could not bid for the probe of ${key}: ${say(error)}`)
      }
      if (won) continue
      out.say(`leaving ${item}: this Igor has not won the probe of \`${key}\``)
      await release(rows)
      return undefined
    }
    return { probes: [...rows.keys()], release: () => release(rows) }
  }

  const watch = (probes: () => readonly string[], seat?: string): RunWatch => {
    const stop = async (): Promise<Condition | undefined> => {
      const rows = await log.read()
      const own = probes()
      // A condition does not end the run of its own probe item while that run's probe row stands.
      const ends = (c: Condition): boolean =>
        c.state !== 'counting' &&
        (c.scope.kind === 'role' || c.scope.name === seat) &&
        !(c.probe?.standing ?? []).some((p) => own.includes(p.id))
      const found = (await openIn(rows, {})).find(ends)
      // Finding out when a seat probe is due takes a read of the capacity log. Only a condition on a
      // credential needs it, and only during the cooldown: after that, an item is the next test.
      const probe = found?.discriminator === undefined || found.state !== 'open' ? undefined : await seatProbeAt(rows)
      if (found === undefined || probe === undefined) return found
      // The seat's credential may have changed since the first call, so this one may not find the condition.
      // The run is stopped on it all the same.
      return (await openIn(rows, { seatProbeAt: probe })).find((c) => c.key === found.key) ?? found
    }
    const during = (ended: (condition: Condition) => void): (() => void) => {
      const over = new AbortController()
      void (async () => {
        for (;;) {
          await clock.sleep(WATCH_MS, over.signal)
          if (over.signal.aborted) return
          const found = await stop().catch((error: unknown) => {
            out.warn(`could not read whether a condition has stopped this run: ${say(error)}`)
            return undefined
          })
          if (over.signal.aborted) return
          if (found !== undefined) return ended(found)
        }
      })()
      return () => over.abort()
    }
    return { stop, during }
  }

  const waiting = (key: string, u: Unjudged): string => `${key}\n${u.occurrence}`

  const note = (conditions: readonly Condition[]): void => {
    for (const c of conditions) {
      for (const u of c.probe?.unjudged ?? []) if (!seen.has(waiting(c.key, u))) seen.set(waiting(c.key, u), clock.now())
    }
  }

  /**
   * When a cooldown may be judged: a settle interval after its outcome was first seen, once every
   * probe row of it has ended.
   */
  const readyAt = (key: string, u: Unjudged): number =>
    u.ended ? (seen.get(waiting(key, u)) ?? clock.now()) + PROBE_SETTLE_MS : Infinity

  /** Judges what `conditions` show ready, each from a read of its own. Returns how many it judged. */
  const judge = async (conditions: readonly Condition[]): Promise<number> => {
    let judgements = 0
    for (const { key, probe } of conditions) {
      if (!(probe?.unjudged ?? []).some((u) => readyAt(key, u) <= clock.now())) continue
      if (!(await clockIsRight('judges no probe'))) return judgements
      const began = clock.now()
      const fresh = (await openIn(await log.read(), {})).filter((c) => c.key === key)
      note(fresh)
      for (const u of fresh.flatMap((c) => c.probe?.unjudged ?? []).filter((x) => readyAt(key, x) <= began)) {
        const { occurrence, verdict, probes } = u
        await log.append(
          { kind: 'judgement', key, occurrence, verdict, probes, role },
          verdict === 'clear' ? `${key} no longer holds` : `${key} still holds`,
        )
        judgements++
      }
    }
    return judgements
  }

  const lapse = async (conditions: readonly Condition[]): Promise<void> => {
    for (const { key, probe } of conditions) {
      for (const { id, newest } of probe?.standing ?? []) {
        if (clock.now() - newest <= PROBE_LAPSE_MS || held.has(id)) continue
        // This process no longer works for its own row, so voiding it needs no clock to tell.
        if (!own.has(id) && !(await clockIsRight("ends no other Igor's probe row"))) return
        await voidRow(id, key)
      }
    }
  }

  const tend = async (): Promise<void> => {
    try {
      const conditions = await openIn(await log.read(), {})
      note(conditions)
      await lapse(conditions)
      await judge(conditions)
    } catch (error) {
      out.warn(`could not look after the probes in the log: ${say(error)}`)
    }
  }

  const settle = async (): Promise<void> => {
    try {
      for (;;) {
        const conditions = await openIn(await log.read(), {})
        note(conditions)
        const ready = Math.min(...conditions.flatMap((c) => (c.probe?.unjudged ?? []).map((u) => readyAt(c.key, u))))
        if (!Number.isFinite(ready)) return
        const wait = ready - clock.now()
        if (wait > 0) {
          out.say(`a probe has its outcome; judging it in ${(wait / 60_000).toFixed(1)} minutes`)
          await clock.sleep(wait)
        }
        if ((await judge(conditions)) === 0) return
      }
    } catch (error) {
      out.warn(`could not judge the probes in the log: ${say(error)}`)
    }
  }

  return { bid, finish, watch, clockIsRight, note, tend, settle }
}
