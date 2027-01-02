import { boundsForSeats, type Observation, type SeatBounds } from './capacity.js'
import {
  budgetGate, runsOf, seatCredential, spendOf, type Gate, type OrgBudget, type Seat, type SeatUsage, type SpendRecord,
} from './budget.js'
import {
  conditionsFrom, reportedConditions, scopeOf, type Circumstances, type Condition, type ConditionSettings, type ReportedCondition,
} from './conditions.js'
import { nextCredentialProbe } from './seat-probe.js'

/** What the seats are judged on, at one moment: their files, a reading of each, and every row of the execution log (`rows`) and the capacity log (`observations`). */
export interface Evidence {
  budget: OrgBudget
  readings: readonly SeatUsage[]
  rows: readonly SpendRecord[]
  observations: readonly Observation[]
  settings: ConditionSettings
  now: number
  /** The hash of the credential an App has now, by its condition's key. */
  appKey?: (key: string) => string | undefined
}

/** What the evidence says, for every caller that asks about a seat. */
export interface Evaluation {
  at: string
  bounds: SeatBounds
  /** Every condition the log holds, each with its next test. `here` adds what the evidence does not show. */
  conditions: (here?: Circumstances) => Condition[]
  /**
   * What `conditions` returns, for a report, and also the conditions it drops because this machine cannot
   * read their credential or now resolves another.
   */
  reported: () => ReportedCondition[]
  /** The gate's answer for a role under these conditions. With `only`, that seat is the one seat considered, and the role must still be allowed it. */
  gate: (role: Parameters<typeof budgetGate>[1], conditions: readonly Condition[], only?: string) => Gate
}

/** When a seat probe could next test each seat's credential. Undefined for a seat with no file, and under `igor run` (`budget.local`), which makes no seat probes. */
export const seatProbes = (
  budget: OrgBudget, rows: readonly SpendRecord[], observations: readonly Observation[], now: number,
): NonNullable<Circumstances['seatProbeAt']> =>
  (id) => (budget.local === true || !budget.seats.some((s) => s.id === id) ? undefined : nextCredentialProbe(observations, rows, id, now))

export function evaluate({ budget, readings, rows, observations, settings, now, appKey }: Evidence): Evaluation {
  const at = new Date(now).toISOString()
  const bounds = boundsForSeats(observations, spendOf(rows), budget.seats, at)
  const readingOf = (id: string): SeatUsage | undefined => readings.find((r) => r.seat.id === id)
  const current = (key: string): string | undefined => {
    const scope = scopeOf(key)
    return scope?.kind === 'seat' ? readingOf(scope.name)?.fingerprint : appKey?.(key)
  }
  const evidence: Circumstances = {
    seatProbeAt: seatProbes(budget, rows, observations, now),
    unread: (id) => {
      const reading = readingOf(id)
      return reading?.usage === undefined && reading?.unmeasured !== true
    },
  }
  return {
    at,
    bounds,
    conditions: (here) => conditionsFrom(rows, settings, now, current, { ...evidence, ...here }),
    reported: () => reportedConditions(rows, settings, now, current, evidence),
    gate: (role, conditions, only) => {
      const org = only === undefined ? budget : {
        seats: budget.seats.filter((s) => s.id === only),
        faults: budget.faults.filter((f) => f.id === only),
        ...(budget.local === true ? { local: true as const } : {}),
      }
      return budgetGate(org, role, readings, runsOf(rows), bounds, at, conditions)
    },
  }
}

/** Seats to be judged on the log's readings alone, with no live reading taken. A lent seat whose token did not decrypt is returned as one whose reading failed. */
export const notRead = (seats: readonly Seat[], env: NodeJS.ProcessEnv = process.env): SeatUsage[] =>
  seats.map((seat) => {
    const fingerprint = seatCredential(seat, env)
    return {
      seat, error: 'not read',
      ...(fingerprint === undefined ? {} : { fingerprint }),
      ...(seat.encryptedToken !== undefined && fingerprint === undefined ? {} : { unmeasured: true }),
    }
  })
