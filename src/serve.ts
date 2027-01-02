import type { Candidate } from './adapter.js'
import type { CycleCandidate, CycleDeps, CycleOptions, CycleReport, ItemRun } from './loop.js'
import { catchUpItem, honourIdleStop, passesMark, planCycle, runItem } from './loop.js'
import type { Gate } from './budget.js'
import { windsDownOnSignal } from './execute.js'
import { noteHandoff, shouldDefer } from './deferred.js'
import { LastResort, NO_PROBE, working, type RunWatch, type Taken } from './probe.js'
import type { Role } from './role.js'
import type { OpenConditions } from './wiring.js'
import { waitingNotice } from './claiming.js'

/**
 * The loop. One cycle, sleep, repeat.
 *
 * Two properties matter more than throughput. **A failing cycle must not end the process** —
 * a tracker outage, a rate limit, a malformed response are all ordinary, and an Igor that
 * exits on the first of them is an Igor somebody has to nurse. And **a shutdown must not
 * abandon a claim silently**: the whole claim protocol rests on an Igor either finishing or
 * saying why not, and being killed is not an exemption.
 */

export interface ServeOptions extends CycleOptions {
  /** Defaults to the role's own poll interval. */
  pollMinutes?: number
  /** Stop after this many cycles. Absent means run until told to stop. */
  maxCycles?: number
  /**
   * Rendered lore for the item about to be worked. Supplied per item rather than per cycle:
   * the store is a repository someone may have merged to while the loop was sleeping.
   *
   * Keep this required. If it were optional, a caller could leave it out and the Igor would
   * run with no lore at all, while every test stayed green, because the tests supply lore
   * directly. A caller that wants no lore has to say so.
   */
  loreFor: (item: Candidate) => string | Promise<string>
  /** Injected in tests, so the wiring is exercised rather than only the rule it applies. */
  note?: typeof noteHandoff
  onEvent?: (event: ServeEvent) => void
  sleep?: (ms: number) => Promise<void>
  /** Resolves when the process should wind down. */
  until?: Promise<void>
  /**
   * Whether the Igor can still act as its surface identity: `true`, or why not. Asked before each
   * cycle's work and before each item, so a credential GitHub stops accepting stops new work
   * until it is accepted again.
   */
  credential?: () => Promise<true | string>
  /**
   * The seat the next item spends, and the conditions it would probe. Asked of each item. `only`
   * says that this cycle can take no other item.
   */
  gate: (item?: string, only?: boolean) => Promise<Gate>
  /**
   * Takes an item as the probe for these conditions. Undefined where the bid is not won, whatever
   * the cause. Asked only where the gate says the item is a probe, and before the item is claimed.
   */
  take?: (keys: readonly string[], item: string, only?: boolean) => Promise<Taken | undefined>
  /** Makes the watch by which a run learns that a condition has stopped the role or the run's seat. */
  watchFor?: (item: string, seat?: string) => RunWatch
  /**
   * The open conditions that concern this Igor, for each cycle's report. A cycle that takes no work
   * asks for them too. Where a cycle runs `tend`, which can clear a condition, it asks once `tend` is done.
   */
  openConditions?: () => Promise<OpenConditions>
  /** Judges probes that ended and voids the rows of dead Igors, before each cycle's plan. */
  tend?: () => Promise<void>
  /**
   * Starts a seat probe of each seat that is due one, before each cycle's plan. It returns once
   * the probes are started and does not wait for them.
   */
  probeSeats?: () => Promise<void>
}

export type ServeEvent =
  | { kind: 'cycle-start'; cycle: number }
  | { kind: 'planned'; cycle: number; report: CycleReport }
  | { kind: 'working'; item: Candidate; seat?: string }
  // Carries the seat because spend is attributed by it: recording an execution without one
  // detaches it from the role's share, which is computed per seat.
  | { kind: 'worked'; item: Candidate; run: ItemRun; seat?: string }
  | { kind: 'cycle-failed'; cycle: number; error: Error }
  /** Which conditions concerning this Igor are open. */
  | { kind: 'conditions'; cycle: number; open: OpenConditions }
  /** The surface credential was refused, so the cycle takes no new item. */
  | { kind: 'credential-refused'; cycle: number; reason: string }
  | { kind: 'sleeping'; minutes: number }
  | { kind: 'stopping'; reason: string }

export interface ServeSummary {
  cycles: number
  worked: number
  failures: number
  costUsd: number
}

const sleepFor = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export async function serve(
  deps: CycleDeps,
  role: Role,
  identity: string,
  options: ServeOptions,
): Promise<ServeSummary> {
  const poll = (options.pollMinutes ?? role.pollMinutes) * 60_000
  const sleep = options.sleep ?? sleepFor
  const emit = options.onEvent ?? (() => {})
  const summary: ServeSummary = { cycles: 0, worked: 0, failures: 0, costUsd: 0 }

  let winding = false
  void options.until?.then(() => {
    winding = true
  })

  /** Takes an item, as a probe where the gate says so. Undefined where the cycle passes it over. */
  const take = async (gate: Gate, item: Candidate, only: boolean): Promise<Taken | undefined> => {
    if ((gate.probes ?? []).length === 0 || options.take === undefined) return NO_PROBE
    const taken = await options.take(gate.probes ?? [], item.id, only)
    // A bid takes minutes, and a shutdown asked for meanwhile should not begin an item.
    if (taken === undefined || !winding) return taken
    await taken.release()
    return undefined
  }

  const watched = (item: Candidate, gate: Gate): { watch?: RunWatch } =>
    options.watchFor === undefined ? {} : { watch: options.watchFor(item.id, gate.seat) }

  for (let cycle = 1; options.maxCycles === undefined || cycle <= options.maxCycles; cycle++) {
    if (winding) break
    summary.cycles = cycle
    emit({ kind: 'cycle-start', cycle })

    // **A surface that does not answer ends the cycle.** Nothing about the items caused it, so
    // every remaining item would get the same answer, and each one refused posts two comments
    // per poll for as long as the outage lasts. That volume alone can trip a rate limit.
    //
    // Both item loops share `abandon`. The catch-up loop runs first, so a check only in the
    // claim loop would miss an outage the catch-up loop meets.
    //
    // **The second one in a row ends the cycle, not the first.** A run cannot tell whether a
    // failure is the surface's or the item's: `codeHost.produce` fails inside `execute` for a
    // branch the item already owns, while a tracker that does not answer the release that ends
    // a finished run fails outside it, so neither the error nor what the run reached separates
    // them.
    // How many items fail does: an outage fails every item, and a bad item fails one. A table
    // of error shapes is rejected, because the first error it doesn't list falls through.
    //
    // The count is of consecutive failures, so one wedged item cannot add up to a stop across a
    // healthy cycle.
    let abandoned = false
    let inARow = 0
    const abandon = (run: ItemRun): boolean => {
      if (run.surfaceFailed !== true) {
        inARow = 0
        return false
      }
      // The first one is not reported as a cycle failure: the run reports its own reason
      // per item, and a cycle that recovered on the next item did not fail.
      if ((inARow += 1) < 2) return false
      abandoned = true
      summary.failures += 1
      emit({ kind: 'cycle-failed', cycle, error: new Error(run.reason) })
      return true
    }

    const reportConditions = async (): Promise<void> => {
      if (options.openConditions !== undefined) emit({ kind: 'conditions', cycle, open: await options.openConditions() })
    }

    // **A refused credential takes no new item, and says whose it was.** The question costs a
    // mint at most, never an item, and it is asked again next cycle, which is how the Igor
    // resumes once the credential works without waiting for an item to probe it.
    const refused = async (): Promise<boolean> => {
      const answer = (await options.credential?.()) ?? true
      if (answer === true) return false
      emit({ kind: 'credential-refused', cycle, reason: answer })
      // The claim loop checks this before its own question, so one refusal is reported once.
      abandoned = true
      // GitHub can refuse the credential in the middle of a cycle, after the cycle's report. The cycle then
      // reports again, so that its log names the refused credential as an open condition.
      await reportConditions()
      return true
    }

    if (!(await refused())) try {
      // Before the plan, so that a probe judged now lets the scope's items into this cycle.
      await options.tend?.()
      await reportConditions()
      await options.probeSeats?.()
      // Identity comes from the argument, never from the options: if the two disagreed, the
      // loop would screen holders as one Igor and claim as another.
      //
      // `options.gate` reaches `planCycle` through the spread. `planCycle` calls it only where
      // there is something to triage, so triage spends the seat a worker would have chosen.
      //
      // `planCycle` leaves the discovery watermark unsaved; `report.settle` at the end of this
      // block saves it once the items are worked, kept earlier than any item the cycle chose to
      // claim and never took: not attempted at all, or attempted with no answer from the tracker.
      // An item whose claim the tracker answered and refused counts as taken (`passesMark`).
      const report = await planCycle(deps, role, { ...options, identity, markAfterWork: true })
      const taken = new Set<string>()
      summary.costUsd += report.triageCostUsd
      emit({ kind: 'planned', cycle, report })

      const lastResort = new LastResort()
      // Each of `catchUp` and `claim` works one item, and says whether to stop its loop there.
      //
      // Catching up comes before new work. An artifact already published and no longer merging is the closest
      // thing this Igor has to unfinished business, and the ordinary case of it is one request.
      const catchUp = async (candidate: Candidate, only = false): Promise<boolean> => {
        if (winding) {
          emit({ kind: 'stopping', reason: 'asked to stop between items' })
          return true
        }
        if (await refused()) return true
        // Catching up counts against the gate like any other work. The quiet path spends
        // nothing, but the conflicting one spends a worker, and it is the same gate that
        // decides whether there is a worker to spend.
        const gate = await options.gate(candidate.id, only)
        if (lastResort.passOver(gate.notThisItem === true, () => catchUp(candidate, true))) return false
        if (gate.exhausted()) {
          emit({ kind: 'stopping', reason: gate.reason })
          return true
        }
        const probe = await take(gate, candidate, only)
        if (probe === undefined) return false
        emit({ kind: 'working', item: candidate, ...(gate.seat === undefined ? {} : { seat: gate.seat }) })
        const run = await working(probe, () =>
          catchUpItem(deps, candidate, role, identity, {
            ...options,
            ...watched(candidate, gate),
            budget: gate,
            claim: { ...options.claim, since: report.readAt },
          }),
        )
        summary.worked += 1
        summary.costUsd += run.costUsd ?? 0
        if (shouldDefer(run.outcome, run.handoff, run.cures)) {
          await (options.note ?? noteHandoff)(deps.destination, candidate, run.reason).catch(() => undefined)
        }
        emit({ kind: 'worked', item: candidate, run, ...(gate.seat === undefined ? {} : { seat: gate.seat }) })
        return abandon(run)
      }
      for (const { candidate } of report.toCatchUp) if (await catchUp(candidate)) break

      // A person handed these to this Igor while another Igor holds them. One notice each, which
      // the cycle stops finding once it is posted; nothing is claimed.
      // Stops said while nothing was running: the label comes off, with a receipt.
      for (const { candidate, stop } of report.stopped) {
        if (abandoned || winding || stop === undefined) continue
        await honourIdleStop(deps.tracker, candidate, role, identity, stop).catch(() => undefined)
      }

      for (const { candidate, holders, notice } of report.waiting) {
        if (abandoned || winding) break
        await deps.tracker.report(candidate, notice ?? waitingNotice(role, holders ?? [])).catch(() => undefined)
      }

      const claim = async (chosen: CycleCandidate, only = false): Promise<boolean> => {
        const { candidate, directed, handedOverAt } = chosen
        // The outage the catch-up loop met answers every claim here the same way, and claiming
        // is the louder of the two — a claim comment and a handoff on each.
        if (abandoned) return true
        // Checked between items rather than once per cycle: an item can take minutes, and a
        // shutdown or an exhausted budget should stop the next one rather than the next cycle.
        if (winding) {
          emit({ kind: 'stopping', reason: 'asked to stop between items' })
          return true
        }
        if (await refused()) return true
        const gate = await options.gate(candidate.id, only)
        if (lastResort.passOver(gate.notThisItem === true, () => claim(chosen, true))) return false
        if (gate.exhausted()) {
          emit({ kind: 'stopping', reason: gate.reason })
          return true
        }
        // Read before the bid: a malformed lore entry throws here, and a bid holds the role for minutes.
        const lore = await options.loreFor(candidate)
        // A condition whose cooldown has passed lets exactly one item through: this one, where this
        // Igor wins the bid. The bid comes before the claim, so that only one item is claimed as the probe.
        const probe = await take(gate, candidate, only)
        if (probe === undefined) return false
        emit({ kind: 'working', item: candidate, ...(gate.seat === undefined ? {} : { seat: gate.seat }) })
        const run = await working(probe, () =>
          runItem(deps, candidate, role, identity, {
            ...options,
            ...watched(candidate, gate),
            budget: gate,
            lore,
            // A claim scans for stops from when the cycle read the item, or for a handed-over item
            // from the hand-over, so a stop said while the cycle worked other items stops it.
            claim:
              directed === true
                ? { ...options.claim, directed: true, since: handedOverAt ?? report.readAt }
                : { ...options.claim, since: report.readAt },
          }),
        )
        summary.worked += 1
        if (passesMark(run)) taken.add(candidate.id)
        // A run whose cost never arrived adds nothing here, so this total is a floor. The
        // ledger records the absence rather than a zero.
        summary.costUsd += run.costUsd ?? 0
        if (shouldDefer(run.outcome, run.handoff, run.cures)) {
          await (options.note ?? noteHandoff)(deps.destination, candidate, run.reason).catch(() => undefined)
        }
        emit({ kind: 'worked', item: candidate, run, ...(gate.seat === undefined ? {} : { seat: gate.seat }) })
        return abandon(run)
      }
      for (const chosen of report.toClaim) if (await claim(chosen)) break
      if (!abandoned) await lastResort.run()
      // A directed item is found by its label each cycle, whatever the watermark says, so it never
      // needs the mark held back for it.
      const untaken = report.toClaim.filter((c) => c.directed !== true && !taken.has(c.candidate.id))
      await report.settle?.(untaken.map((c) => c.candidate.id))
    } catch (error) {
      // A cycle is allowed to fail, and the next one retries.
      //
      // **This catch cannot tell a cycle that failed holding nothing from one that failed
      // holding an item.** It reports only the cycle, so an operator would see a cycle-level
      // error and never the item left silent underneath it. Nothing holding a claim reaches
      // here: `takeClaim` guards its claim window and `runItem` guards everything after it, and
      // both release and refuse rather than throw. What reaches this catch is the cycle's own
      // work: discovery, planning and triage. Any new path that can throw while holding a claim
      // must release it itself, because nothing here will.
      summary.failures += 1
      emit({ kind: 'cycle-failed', cycle, error: error instanceof Error ? error : new Error(String(error)) })
    }

    if (winding) break
    if (options.maxCycles !== undefined && cycle >= options.maxCycles) break
    emit({ kind: 'sleeping', minutes: poll / 60_000 })
    await sleep(poll)
  }

  return summary
}

/** Resolves on the first interrupt, so the loop finishes what it holds rather than vanishing. */
export function untilSignalled(
  on: (signal: string, handler: () => void) => void = (s, h) => {
    process.on(s as NodeJS.Signals, h)
  },
): Promise<void> {
  // Without this, Igor's own signal handler kills every running worker and exits the moment
  // the signal lands. Declaring a graceful shutdown lets the worker in hand finish while the
  // loop winds down.
  windsDownOnSignal()
  return new Promise((resolve) => {
    for (const signal of ['SIGINT', 'SIGTERM']) on(signal, () => resolve())
  })
}
