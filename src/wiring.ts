import type { Candidate } from './adapter.js'
import type { Config } from './config.js'
import type { Role } from './role.js'
import type { Gate } from './budget.js'
import type { Entry } from './entry.js'
import type { ExecutionResult, TranscriptStore } from './execute.js'
import {
  budgetGate, EXECUTIONS_PATH, fingerprintToken, loadLog, poolFor, readAllSeats, runsOf, seatCredential,
} from './budget.js'
import {
  APPEND_DEADLINE_MS, appCredentialKey, conditionOf, conditionsFrom, describeCondition, roleConditions, scopeOf, stops,
  type Condition,
} from './conditions.js'
import { boundsForSeats, loadObservations } from './capacity.js'
import { overBudgetMessage, recordFiring, renderLore, selectEntries } from './firing.js'
import { recordExecution } from './execute.js'
import { NO_PROBE, prober, SYSTEM_CLOCK, type Clock, type RunWatch, type Taken } from './probe.js'
import { appendRecord, clockOffset, readLog } from './state.js'
import { loadAll } from './store.js'
import { sweepAbandonedTrees, type SweepOptions } from './sweep.js'

/**
 * What `run` and `serve` both need, built once.
 *
 * They used to build it separately, and drifted: `serve` fired no lore, reported no unreadable
 * seat, and recorded spend without the seat it came from — which silently disabled every
 * `budget_share` ceiling, since the seat is the join key the share is computed over. Each gap
 * was a key missing from an options object, invisible to a suite that tests the seam and not
 * the caller.
 *
 * Startup housekeeping belongs here for the same reason: a step each command has to remember
 * is a step one of them will forget.
 */

export interface Wiring {
  /**
   * The seat this role spends next, or why none. Where a condition stops the role, `exhausted()`
   * is true and `condition` names it. Where the item would be a probe, `probes` holds the keys of
   * the conditions it would test. An `item` that was in work when a condition now due opened is
   * declined, and that answer marked `notThisItem`, unless `only` says that this Igor can take no
   * other item.
   */
  gate: (item?: string, only?: boolean) => Promise<Gate>
  /**
   * The condition that stops this role from taking any item, read from the execution log alone.
   * Asked once per cycle before triage, so a stopped role spends no model call.
   */
  stopped: () => Promise<Condition | undefined>
  /**
   * Takes `item` as the probe for these conditions, which takes minutes. Undefined where the bid is
   * not won, whatever the cause. With no keys it takes the item at once. `only` is as for `gate`.
   */
  take: (keys: readonly string[], item: string, only?: boolean) => Promise<Taken | undefined>
  /** Makes the watch by which a run of `item` learns that a condition has stopped the role or `seat`. */
  watchFor: (item: string, seat?: string) => RunWatch
  /** Judges the probes that ended, and voids the probe rows of Igors that died. */
  tend: () => Promise<void>
  /** Judges the probes that ended, first waiting until no other probe row can still land beside them. */
  settleProbes: () => Promise<void>
  /**
   * `serve`'s check of the App credential. The answer of the mint attempt decides the stop; the
   * check also records it in the execution log as the Igor-scoped condition
   * `app:<identity>:credential`, when the state branch can be written. `key` is the App's private
   * key, which is hashed here and goes no further.
   */
  appCredential: (key: string, check: () => Promise<true | string>) => () => Promise<true | string>
  /** Passed to every run, so a pull request can point at the transcript it will write. */
  store: TranscriptStore
  loreFor: (item: Candidate) => string
  record: (item: Candidate, execution: ExecutionResult, seat?: string) => Promise<void>
}

export interface Reporter {
  /** Progress a person watching wants to see. */
  say: (line: string) => void
  /** Something that went wrong but did not stop the cycle. */
  warn: (line: string) => void
}

export const QUIET: Reporter = { say: () => {}, warn: () => {} }

export async function wire(
  config: Config,
  role: Role,
  destination: string,
  out: Reporter = QUIET,
  sweep: SweepOptions = {},
  clock: Clock = SYSTEM_CLOCK,
): Promise<Wiring> {
  /**
   * Housekeeping never stops a cycle, so each of these is caught. Not stopping and saying
   * nothing are separate choices, though: an unwritable state branch is indistinguishable from
   * an Igor with nothing to do, and the spend on the records it drops is never counted again.
   */
  const warnOnly = (what: string) => (error: unknown) => {
    try {
      out.warn(`${what}: ${error instanceof Error ? error.message : String(error)}`)
    } catch {
      // A reporter that cannot write is not a reason to stop, and there is nowhere to say so.
    }
  }

  // Before the first cycle, because exit is the path that does not run.
  await sweepAbandonedTrees(out, sweep).catch(warnOnly('could not sweep abandoned trees'))

  const settings = config.conditions
  /**
   * Run rows not yet written. `serve` records a run without waiting for it, and a gate that read
   * the log before the row landed would take the next item on a condition the last one opened.
   */
  const pending = new Set<Promise<void>>()
  const settled = async (): Promise<void> => {
    await Promise.allSettled([...pending])
  }
  const read = (path: string) => readLog(destination, path)
  /**
   * This process's writes to the state branch, one after another: GitHub refuses one of two that
   * overlap. A write that hangs holds up the next only for as long as an append may take.
   */
  let last: Promise<unknown> = Promise.resolve()
  const inTurn = <T>(write: () => Promise<T>): Promise<T> => {
    const mine = last.then(write)
    const over = new AbortController()
    void mine.catch(() => undefined).then(() => over.abort())
    last = last.then(() => clock.sleep(APPEND_DEADLINE_MS, over.signal))
    return mine
  }
  const append = (row: Record<string, unknown>, message: string) =>
    inTurn(() => appendRecord(destination, EXECUTIONS_PATH, row, message))
  /** A hash of the App's private key, once `appCredential` has been given it. */
  let appKey: string | undefined
  const appKeyFor = (key: string): string | undefined =>
    scopeOf(key)?.kind === 'igor' && key === appCredentialKey(role.name) ? appKey : undefined
  const pool = role.seat === undefined ? config.budget.pools[0] : poolFor(config.budget, role.seat)
  const probes = prober({
    log: { read: () => loadLog(read), append, clockOffset: () => clockOffset(destination) },
    settings,
    role: role.name,
    seats: pool?.seats ?? [],
    credentialOf: async (id) => {
      const seat = config.budget.seats.find((s) => s.id === id)
      return seat === undefined ? undefined : seatCredential(seat)
    },
    out,
    clock,
  })
  /** The probe rows each item was taken by, until its run is recorded or they are ended. */
  const takenBy = new Map<string, readonly string[]>()
  /** The first condition on the role that keeps it from taking an item, and every one now due. */
  const ownStop = (conditions: readonly Condition[]) => {
    const own = roleConditions(conditions, role.name)
    return { stop: own.find(stops), due: own.filter((c) => c.state === 'due').map((c) => c.key) }
  }
  /** Bars every probe due in this Igor's scopes while its clock is too far off GitHub's to bid. */
  const byTheClock = async (conditions: Condition[]): Promise<Condition[]> => {
    const mine = (c: Condition): boolean =>
      c.state === 'due' &&
      (c.scope.kind === 'role' ? c.scope.name === role.name : pool?.seats.includes(c.scope.name) === true)
    if (!conditions.some(mine) || (await probes.clockIsRight('takes no probe item'))) return conditions
    return conditions.map((c) => (mine(c) ? { ...c, barred: "this machine's clock is too far off to take its probe" } : c))
  }

  return {
    // Named in a pull request only where the store is public. Unknown visibility discloses
    // nothing, which is the side to be wrong on.
    store: { destination, isPublic: config.publicStore === true },

    gate: async (item, only = false) => {
      await settled()
      // Seats are read, and their credentials resolved and hashed, before any condition is
      // judged: a seat stopped on one credential and given another clears at once, and only a
      // resolution taken first can see that.
      const [readings, rows, observations] = await Promise.all([
        readAllSeats(config.budget.seats),
        loadLog(read),
        loadObservations(read),
      ])
      // An unreadable seat is bounded by observation and record rather than skipped, so
      // nothing further in the cycle mentions the credential. Still worth one line: a seat
      // read live is judged on the owner's consumption too, and a derived one is not.
      for (const r of readings) {
        if (r.error !== undefined) out.warn(`seat "${r.seat.id}": ${r.error}`)
      }
      const now = clock.now()
      const conditions = await byTheClock(
        conditionsFrom(rows, settings, now, (key) => {
          const scope = scopeOf(key)
          if (scope?.kind === 'seat') return readings.find((r) => r.seat.id === scope.name)?.fingerprint
          return appKeyFor(key)
        }),
      )
      probes.note(conditions)
      const spend = runsOf(rows)
      const bounds = boundsForSeats(observations, spend, config.budget.seats, new Date(now).toISOString())
      const answer = (all: readonly Condition[]): Gate => {
        const { stop, due } = ownStop(all)
        if (stop !== undefined) {
          return { exhausted: () => true, condition: stop, reason: `role "${role.name}" is stopped: ${describeCondition(stop)}` }
        }
        const gate = budgetGate(config.budget, role, readings, spend, bounds, new Date(now).toISOString(), all)
        const keys = [...due, ...(gate.probes ?? [])]
        // With no budget left the item isn't worked, so there is nothing to bid for.
        return keys.length === 0 || gate.exhausted() ? gate : { ...gate, probes: keys }
      }
      const inWork = (c: Condition): boolean => !only && c.state === 'due' && item !== undefined && c.probe?.item === item
      if (!conditions.some(inWork)) return answer(conditions)
      const barred = 'this item was in work when it opened, so it is the probe only where a cycle finds no other to take'
      const gate = answer(conditions.map((c) => (inWork(c) ? { ...c, barred } : c)))
      return gate.exhausted() && !answer(conditions).exhausted() ? { ...gate, notThisItem: true } : gate
    },

    stopped: async () => {
      await settled()
      const rows = await loadLog(read)
      return ownStop(await byTheClock(conditionsFrom(rows, settings, clock.now(), appKeyFor))).stop
    },

    take: async (keys, item, only) => {
      if (keys.length === 0) return NO_PROBE
      const taken = await probes.bid(keys, item, only)
      if (taken === undefined) return undefined
      takenBy.set(item, taken.probes)
      return {
        ...taken,
        release: async () => {
          takenBy.delete(item)
          await taken.release()
        },
      }
    },

    watchFor: (item, seat) => probes.watch(() => takenBy.get(item) ?? [], seat),

    tend: probes.tend,
    settleProbes: probes.settle,

    appCredential: (key, check) => {
      const discriminator = fingerprintToken(key)
      appKey = discriminator
      const name = appCredentialKey(role.name)
      return async () => {
        const answer = await check()
        await settled()
        // The stop holds whether or not the row lands. A refused App frequently cannot write to
        // the state branch at all, since that write goes through the App's own token.
        try {
          const open = conditionOf(await loadLog(read), name, settings, clock.now(), discriminator)
          const met = answer !== true
          const stopped = open !== undefined && open.state !== 'counting'
          // If the current check doesn't match what's already in the log, append it.
          if (met !== stopped) {
            await append(
              { kind: 'check', key: name, role: role.name, met, ...(met ? { discriminator } : {}) },
              met ? `GitHub refused the App ${role.name}` : `GitHub accepts the App ${role.name} again`,
            )
          }
        } catch (error) {
          warnOnly(`could not record the App credential check for ${role.name}`)(error)
        }
        return answer
      }
    },

    // Read per item rather than per cycle: the store is a repository someone may have merged
    // to while the loop was sleeping.
    loreFor: (item: Candidate) => {
      const entries = loadAll(config.destination)
        .map((l) => l.entry)
        .filter((e): e is Entry => e !== undefined)
      const result = selectEntries(entries, role, { experts: config.experts })
      const over = overBudgetMessage(result)
      if (over) out.warn(over)
      else if (result.fired.length > 0) {
        out.say(`lore: ${result.fired.length} entries, ~${result.estimatedTokens} tokens`)
      }
      void inTurn(() => recordFiring(destination, item.id, role, result, appendRecord)).catch(
        warnOnly(`could not record the lore fired on ${item.id}`),
      )
      return renderLore(result.fired)
    },

    record: async (item, execution, seat) => {
      // Ahead of the record and outside its catch: a denial is why a run reports success and
      // the pull request it opened cannot be trusted, and a state branch nobody can write to
      // must not be what swallows it. Once per command — six refusals are one thing to fix.
      const said = new Set<string>()
      for (const d of execution.denials ?? []) {
        const line = `sandbox denied ${d.command ?? d.tool}${d.cure === undefined ? '' : ` — cure key ${d.cure}`}`
        if (said.has(line)) continue
        said.add(line)
        out.warn(line)
      }
      // Said out loud rather than swallowed: the refusal envelope is what three deferred
      // decisions are waiting on, and a capture that failed in silence leaves someone waiting
      // on evidence that is not coming until the next exhausted window.
      const rows = takenBy.get(item.id) ?? []
      takenBy.delete(item.id)
      const written = inTurn(() =>
        recordExecution(
          destination,
          item,
          role,
          { ...execution, probes: rows },
          seat,
          warnOnly(`could not capture the refusal envelope from ${item.id}`),
        ),
      ).catch(warnOnly(`could not record the run of ${item.id}`))
      pending.add(written)
      await written
      pending.delete(written)
      probes.finish(rows)
    },
  }
}
