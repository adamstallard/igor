import type { Candidate } from './adapter.js'
import type { Config } from './config.js'
import type { Role } from './role.js'
import type { Gate } from './budget.js'
import type { Entry } from './entry.js'
import type { ExecutionResult, TranscriptStore } from './execute.js'
import {
  concernsRole, credentialCure, EXECUTIONS_PATH, fingerprintToken, loadLog, loadLogForReport, readAllSeats, seatCredential, seatsServing, WORKER_USERS,
  type SpendRecord,
} from './budget.js'
import {
  APPEND_DEADLINE_MS, appCredentialKey, conditionsFrom, decryptKey, describeCondition, dueAnItem,
  fileUnusable, recordedConditions, reportedConditions, roleConditions, scopeOf, stops,
  type Circumstances, type Condition, type ReportedCondition,
} from './conditions.js'
import { loadObservations } from './capacity.js'
import type { Minting } from './app.js'
import { evaluate, notRead, seatProbes, type Evaluation } from './evaluate.js'
import { overBudgetMessage, recordFiring, renderLore, selectEntries } from './firing.js'
import { recordExecution, resetToCome, runObservations } from './execute.js'
import type { SeatReturn } from './loop.js'
import { seatReader, type SeatReader } from './lore-read.js'
import { claudeProbe, PROBE_INTERVAL_MS, probeDecision, probeSeat, stateDir, sweepProbeDirs, type ProbeDeps, type SeatProbeRunner } from './seat-probe.js'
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
   * One lore read: reads the seat files in the lore checkout again, decrypts the lent seats'
   * tokens, and opens and clears the conditions about them. `wire` makes the first.
   */
  loreRead: () => Promise<void>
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
   * Starts a seat probe of every declared seat that is due one and that nothing holds off. It
   * returns once they are started. `seatProbes` resolves when every probe started so far has
   * been recorded.
   */
  probeSeats: () => Promise<void>
  seatProbes: () => Promise<void>
  /**
   * `serve`'s check of the App credential, by trying to mint a token. The Igor takes work only where
   * GitHub mints one. A refusal is recorded in the execution log as the Igor-scoped condition
   * `app:<identity>:credential`, and a later mint is recorded as clearing it, each where the state
   * branch can be written. Where GitHub gives no answer, nothing is recorded, since that says nothing
   * of the credential. `key` is the App's private key, which is hashed here and goes no further.
   */
  appCredential: (key: string, check: () => Promise<Minting>) => () => Promise<true | string>
  /** What the cycle report says of the open conditions. It never throws. */
  openConditions: () => Promise<OpenConditions>
  /** Passed to every run, so a pull request can point at the transcript it will write. */
  store: TranscriptStore
  loreFor: (item: Candidate) => string
  /** Records a run, unless `returnAfterRefusal` has already recorded it. */
  record: (item: Candidate, execution: ExecutionResult, seat?: string) => Promise<void>
  /**
   * Records a run that the provider refused, then says when the gate would next start work on its
   * seat. The answer is undefined where the gate finds the seat open. For a seat that no seat file
   * declares and the gate never chose, nothing is recorded and the answer is undefined: the caller's
   * own call of `record` still records the run.
   */
  returnAfterRefusal: (item: Candidate, execution: ExecutionResult, seat: string) => Promise<SeatReturn | undefined>
}

/** The open conditions that concern one Igor: on its role, on its App, and on the seats and seat files that serve its role or may turn out to serve it. */
export interface OpenConditions {
  conditions: ReportedCondition[]
  /** Why the report cannot say which conditions are open, where the log could not be read. */
  unknown?: string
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
  /** How a seat probe is run and where, injected in tests. */
  probeWith: { run?: SeatProbeRunner; dirs?: ProbeDeps['dirs']; env?: NodeJS.ProcessEnv } = {},
  /**
   * Whether each worker runs as a user of its own, who cannot read the seat key. Without that, a
   * lent seat is neither decrypted nor used: a worker could read the key, and every lent token
   * with it.
   */
  workerUsers: boolean = WORKER_USERS,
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
  /** The condition that the last check of the App credential met, where it met one. */
  let refusedApp: ReportedCondition | undefined
  /** A hash of the App's private key, once `appCredential` has been given it. */
  let appKey: string | undefined
  const appKeyFor = (key: string): string | undefined =>
    scopeOf(key)?.kind === 'igor' && key === appCredentialKey(role.name) ? appKey : undefined
  // `igor run` spends its one seat, and reads no seat file.
  const reader: SeatReader =
    config.budget.local === true
      ? { budget: () => config.budget, read: async () => {}, again: async () => false }
      : seatReader(
          config,
          workerUsers,
          { rows: () => loadLog(read), append, settings, role: role.name, now: clock.now },
          out.warn,
        )
  await reader.read()
  /** The lent seats whose files were read again in this cycle, outside a lore read. */
  const readAgain = new Set<string>()
  const serving = (): string[] => seatsServing(reader.budget(), role).seats.map((s) => s.id)
  const probes = prober({
    log: { read: () => loadLog(read), append, clockOffset: () => clockOffset(destination) },
    settings,
    role: role.name,
    seats: serving,
    seatProbeAt: async (rows) => {
      const observations = await inTime(loadObservations(read).catch(warnOnly('could not read when a seat is next probed')))
      return observations === undefined ? undefined : seatProbes(reader.budget(), rows, observations, clock.now())
    },
    credentialOf: async (id) => {
      const seat = reader.budget().seats.find((s) => s.id === id)
      return seat === undefined ? undefined : seatCredential(seat)
    },
    out,
    clock,
  })
  /** The seat probes this process started that have not returned, by seat. */
  const probing = new Map<string, Promise<void>>()
  /**
   * When this process last started a probe of each seat. It holds the hourly limit where the
   * probe's spend row could not be written, so an unwritable state branch starts no loop.
   */
  const attempted = new Map<string, number>()
  let swept = false
  /** The probe rows each item was taken by, until its run is recorded or they are ended. */
  const takenBy = new Map<string, readonly string[]>()
  /** The first condition on the role that keeps it from taking an item, and every one now due. */
  const ownStop = (conditions: readonly Condition[]) => {
    const own = roleConditions(conditions, role.name)
    return { stop: own.find(stops), due: own.filter(dueAnItem).map((c) => c.key) }
  }
  /**
   * Whether the clock keeps this Igor from bidding for a probe, as the circumstances to give `look`. They
   * are empty where the clock is right, and where `look` finds no probe due in this Igor's scopes.
   */
  const byTheClock = async (look: (here: Circumstances) => Condition[]): Promise<Circumstances> => {
    const mine = ({ scope }: Pick<Condition, 'scope'>): boolean =>
      scope.kind === 'role' ? scope.name === role.name : serving().includes(scope.name)
    const due = look({}).some((c) => dueAnItem(c) && mine(c))
    return !due || (await probes.clockIsRight('takes no probe item')) ? {} : { clockOff: mine }
  }

  /** Starts a seat probe of every declared seat that is due one and that nothing holds off. */
  const startSeatProbes = async (): Promise<void> => {
    const budget = reader.budget()
    if (budget.local === true || budget.seats.length === 0) return
    const probeEnv = probeWith.env ?? process.env
    const state = stateDir(probeEnv)
    if (!swept) {
      swept = true
      await sweepProbeDirs(state, role.name).catch(warnOnly('could not remove old seat probe directories'))
    }
    await settled()
    // Each seat as the log alone shows it. A probe asks for no live reading: it is due where the
    // log lacks a reading, so the log alone decides.
    const readings = notRead(budget.seats, probeEnv)
    const [rows, observations] = await Promise.all([loadLog(read), loadObservations(read)])
    const now = clock.now()
    const seen = evaluate({ budget, readings, rows, observations, settings, now })
    const conditions = seen.conditions()
    for (const { seat, fingerprint } of readings) {
      if (fileUnusable(conditions, seat.id)) continue
      // What the gate says of this seat alone, for this process's role.
      const verdict = seen.gate(role, conditions, seat.id).passedOver?.[0]?.verdict
      const subject = {
        seat,
        // A seat whose token cannot be had is never probed.
        hasToken: fingerprint !== undefined,
        // `unread` too. The gate counts a window as unread once a refusal's row has expired, even
        // though an older `stream` row of that window still stands. Only a probe then reads the seat.
        held: verdict === 'spent' || verdict === 'holding' || verdict === 'share' || verdict === 'unread',
        credentialOpen: conditions.some((c) => c.key === credentialCure(seat.id) && c.state !== 'counting'),
        running: probing.has(seat.id) || now - (attempted.get(seat.id) ?? -Infinity) < PROBE_INTERVAL_MS,
      }
      const decision = probeDecision(subject, observations, rows, now)
      if (decision.due === undefined || decision.heldOff !== undefined) continue
      attempted.set(seat.id, now)
      const probe = probeSeat(seat, {
        destination,
        role: role.name,
        state,
        settings,
        run: probeWith.run ?? claudeProbe(),
        ...(probeWith.dirs === undefined ? {} : { dirs: probeWith.dirs }),
        env: probeEnv,
        write: (repo, path, row, message) => inTurn(() => appendRecord(repo, path, row, message)),
        rows: () => loadLog(read),
        warn: out.warn,
        now: clock.now,
      })
        .then(() => undefined, warnOnly(`could not probe seat "${seat.id}"`))
        .finally(() => probing.delete(seat.id))
      probing.set(seat.id, probe)
    }
  }

  /**
   * The gate's answer. Where the gate would choose a lent seat if this process held its token, `wants`
   * names that seat instead, so that the caller reads its file again before it asks once more.
   */
  const ask = async (item: string | undefined, only: boolean): Promise<Gate | { wants: string }> => {
    await settled()
    const budget = reader.budget()
    // Seats are read, and their credentials resolved and hashed, before any condition is
    // judged: a seat stopped on one credential and given another clears at once, and only the hash
    // of the new one shows that it was given another.
    const [readings, rows, observations] = await Promise.all([
      readAllSeats(budget.seats),
      loadLog(read),
      loadObservations(read),
    ])
    // Nothing later in the cycle says that a seat could not be read. The warning is given even for a
    // seat that is then judged on the log's readings, which can be older than what its owner has
    // used since.
    for (const r of readings) {
      if (r.error !== undefined) out.warn(`seat "${r.seat.id}": ${r.error}`)
    }
    const evidence = { budget, readings, rows, observations, settings, now: clock.now(), appKey: appKeyFor }
    const seen = evaluate(evidence)
    const here = await byTheClock(seen.conditions)
    const conditions = seen.conditions(here)
    probes.note(conditions)
    const answer = (told: Circumstances, from: Evaluation = seen): Gate => {
      const all = from.conditions(told)
      const { stop, due } = ownStop(all)
      if (stop !== undefined) {
        return { exhausted: () => true, condition: stop, reason: `role "${role.name}" is stopped: ${describeCondition(stop)}` }
      }
      const gate = from.gate(role, all)
      const keys = [...due, ...(gate.probes ?? [])]
      // Where the gate chooses no seat the item isn't worked, so there is nothing to bid for.
      return keys.length === 0 || gate.exhausted() ? gate : { ...gate, probes: keys }
    }
    // The seats this process could not decrypt and the log holds no open `:decrypt` condition for. This
    // process opened one when it failed, so another process has since decrypted the seat and cleared it.
    const without = readings.filter(
      ({ seat, fingerprint }) =>
        seat.encryptedToken !== undefined &&
        fingerprint === undefined &&
        !readAgain.has(seat.id) &&
        !conditions.some((c) => c.key === decryptKey(seat.id)),
    )
    if (without.length > 0) {
      const held = readings.map((r) => (without.includes(r) ? { seat: r.seat, unmeasured: true } : r))
      const chosen = answer(here, evaluate({ ...evidence, readings: held })).seat
      if (without.some((r) => r.seat.id === chosen)) return { wants: chosen! }
    }
    if (only || item === undefined) return answer(here)
    const gate = answer({ ...here, item })
    return gate.exhausted() && !answer(here).exhausted() ? { ...gate, notThisItem: true } : gate
  }

  const recordRun = async (item: Candidate, execution: ExecutionResult, seat?: string): Promise<void> => {
    // The warnings about sandbox denials come before the recording and outside its catch, so that a
    // state branch nobody can write to does not hide them: after a denial, a run can report success and
    // open a pull request that cannot be trusted. There is one warning per command, because a command
    // denied six times is one thing to fix.
    const said = new Set<string>()
    for (const d of execution.denials ?? []) {
      const line = `sandbox denied ${d.command ?? d.tool}${d.cure === undefined ? '' : ` — cure key ${d.cure}`}`
      if (said.has(line)) continue
      said.add(line)
      out.warn(line)
    }
    const rows = takenBy.get(item.id) ?? []
    takenBy.delete(item.id)
    // A refusal envelope that could not be captured is warned about. Few refusals have been captured,
    // and how the provider words the others is still a guess (#57), so somebody may be waiting for this
    // envelope, and the next may be a week away.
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
  }
  /**
   * The recordings that `returnAfterRefusal` started, by run. The caller calls `record` for those runs
   * too, and `record` finds the recording here, so that it does not write the run twice.
   */
  const refusals = new WeakMap<ExecutionResult, Promise<void>>()
  /** Every seat the gate has chosen. A run may be refused on one whose file has since been removed or become unusable. */
  const chosen = new Set<string>()
  /** What `work` gives, or undefined once `APPEND_DEADLINE_MS` has passed, so that a claimed item is not held up for longer. */
  const inTime = async <T>(work: Promise<T>): Promise<T | undefined> => {
    const over = new AbortController()
    const late = clock.sleep(APPEND_DEADLINE_MS, over.signal).then(() => undefined)
    return Promise.race([work, late]).finally(() => over.abort())
  }

  return {
    loreRead: () => reader.read(),

    // Named in a pull request only where the store is public. Unknown visibility discloses
    // nothing, which is the side to be wrong on.
    store: { destination, isPublic: config.publicStore === true },

    gate: async (item, only = false) => {
      for (;;) {
        const answer = await ask(item, only)
        if (!('wants' in answer)) {
          if (answer.seat !== undefined) chosen.add(answer.seat)
          return answer
        }
        readAgain.add(answer.wants)
        await reader.again(answer.wants)
      }
    },

    stopped: async () => {
      await settled()
      const rows = await loadLog(read)
      const look = (here: Circumstances) => conditionsFrom(rows, settings, clock.now(), appKeyFor, here)
      return ownStop(look(await byTheClock(look))).stop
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

    tend: () => {
      readAgain.clear()
      return probes.tend()
    },
    settleProbes: probes.settle,

    probeSeats: () => startSeatProbes().catch(warnOnly('could not choose the seats to probe')),
    seatProbes: async () => {
      await Promise.allSettled([...probing.values()])
    },

    appCredential: (key, check) => {
      const discriminator = fingerprintToken(key)
      appKey = discriminator
      const name = appCredentialKey(role.name)
      return async () => {
        const answer = await check()
        if (typeof answer === 'object') return answer.unanswered
        const at = new Date(clock.now()).toISOString()
        refusedApp = answer === true ? undefined : {
          key: name, scope: { kind: 'igor', name: role.name }, discriminator, count: 1, first: refusedApp?.first ?? at, last: at,
          state: 'open', next: { by: 'check' },
        }
        await settled()
        // The stop holds whether or not the row lands. A refused App frequently cannot write to
        // the state branch at all, since that write goes through the App's own token.
        try {
          const met = answer !== true
          // A mint clears a refusal of any of the App's keys. If it cleared only this key's, the refusal of a
          // key that a person has since replaced would stay open in the log for good.
          const stopped = recordedConditions(await loadLog(read), settings, clock.now(), {}).some(
            (c) => c.key === name && c.state !== 'counting' && (!met || c.discriminator === discriminator),
          )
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

    openConditions: async () => {
      await settled()
      // Where GitHub refuses the App, it refuses the write that would record that, and the reads too.
      const app = refusedApp === undefined ? [] : [refusedApp]
      try {
        const rows = await loadLogForReport(read)
        const budget = reader.budget()
        const credentialOf = (key: string): string | undefined => {
          const seat = budget.seats.find((s) => key === credentialCure(s.id))
          return seat === undefined ? appKeyFor(key) : seatCredential(seat)
        }
        const look = (here: Circumstances): ReportedCondition[] =>
          reportedConditions(rows, settings, clock.now(), credentialOf, here).filter(
            (c) => c.state !== 'counting' && c.otherCredential !== 'replaced' && concernsRole(budget, role, c.key),
          )
        const conditions = look(await byTheClock(look))
        return { conditions: [...app.filter((a) => !conditions.some((c) => c.key === a.key)), ...conditions] }
      } catch (error) {
        return { conditions: app, unknown: error instanceof Error ? error.message : String(error) }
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

    record: (item, execution, seat) => refusals.get(execution) ?? recordRun(item, execution, seat),

    returnAfterRefusal: async (item, execution, seat) => {
      if (!reader.budget().seats.some((s) => s.id === seat) && !chosen.has(seat)) return undefined
      const probed = takenBy.get(item.id) ?? []
      const recording = recordRun(item, execution, seat)
      refusals.set(execution, recording)
      await inTime(recording)
      // Each log is read on its own, so that one that cannot be read does not hide what the other says.
      const [observations = [], rows = []] = await Promise.all([
        inTime(loadObservations(read).catch(warnOnly(`could not read when seat "${seat}" returns`))),
        inTime(loadLog(read).catch(warnOnly(`could not read the conditions on seat "${seat}"`))),
      ])
      const now = clock.now()
      const budget = reader.budget()
      // The run's own rows are added to the log's, because one or more of the run's writes may have failed. Rows
      // that did land are then there twice. That changes nothing. A window is judged on its newest
      // row alone, and a probe on the first run row that names it. The gate uses no run's cost here.
      const at = new Date(now).toISOString()
      const ran: SpendRecord = {
        at, role: role.name, seat, costUsd: execution.costUsd ?? 0, probes: probed, ...(execution.unanswered === true ? { unanswered: true } : {}),
      }
      const seen = evaluate({
        budget, readings: notRead(budget.seats), rows: [...rows, ran],
        observations: [...observations, ...runObservations(execution, seat, at)], settings, now,
      })
      const conditions = seen.conditions({ showedGone: probed })
      // The question is when this seat can take work, so the gate is asked about this seat alone, and not
      // given the role's `budget_share`, which limits what the role spends and never shuts a seat. A seat
      // that a condition stops gets no hour. Nor does one whose file is unusable, gone, or no longer
      // lists the role, or whose token cannot be decrypted: it waits for a person, not for an hour.
      const gate = seen.gate({ name: role.name, ...(role.reserve === undefined ? {} : { reserve: role.reserve }) }, conditions, seat)
      if (!gate.exhausted()) return undefined
      // A row in the capacity log holds a reset as the provider gave it, however far away. One further
      // away than any window lasts is not stated, and the handoff says that the return is not known.
      const resetAt = resetToCome(gate.resetAt, now)
      const stopped = gate.open === undefined ? {} : { open: gate.open }
      if (resetAt === undefined) return stopped
      return { resetAt, ...(gate.resetApproximate === true ? { resetApproximate: true } : {}), ...stopped }
    },
  }
}
