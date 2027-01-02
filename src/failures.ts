import type { SpendRecord } from './budget.js'
import { rowSays } from './rows.js'

/**
 * Failed runs of one item, counted so that an item whose runs keep failing goes back to people.
 *
 * A run that took a claim, or tried to, failed where it published nothing and its claim was refused
 * or an error ended it. A run that hands its item back deferred for another reason did not fail.
 *
 * Of a one-phase role's runs, only failed ones that started no worker are counted. One whose worker
 * ran and published nothing never counts: it hands the item back deferred at once, or it met a cure
 * key or spent its budget. A two-phase run that cannot finish counts even after its worker ran,
 * because by itself it defers nothing, and the next cycle would pay for it again.
 */

/** The failed run in a row at which the Igor stops retrying an item and hands it back. */
export const FAILED_RUNS_LIMIT = 3

/**
 * The key that each counted failed run records in its row where no worker started, so that a fault
 * every item meets pauses the role.
 */
export const failedRunsKey = (role: string): string => `role:${role}:runs`

/**
 * How many of the role's runs of the item failed in a row, up to its newest run.
 *
 * `rows` must be the whole log in the order it was written, with each run in it once (`readLog`).
 * Only a run that published, or that handed the item back deferred for a reason other than
 * failed runs in a row, ends the count. Every other row, such as a budget handoff's, is passed over.
 *
 * The log's order is the order of the runs, except for a late row. That one is compared by `at`.
 */
export function failedInARow(rows: readonly SpendRecord[], item: string, role: string): number {
  const runs = rows.filter((row) => rowSays(row).endsRun && row.item === item && row.role === role)
  const ends = (row: SpendRecord): boolean =>
    row.failed !== true && (row.artifact !== undefined || row.deferred === true)
  const endedSince = (failed: SpendRecord, i: number): boolean =>
    runs.some((row, j) => ends(row) && (row.late === true || failed.late === true ? row.at > failed.at : j > i))
  return runs.filter((row, i) => row.failed === true && !endedSince(row, i)).length
}

/** What recording a failed run came to. */
export interface FailedRun {
  /** Whether its row is in the execution log. */
  recorded: boolean
  /** How many runs of the item have failed in a row, this one included; absent where that could not be counted. */
  inARow?: number
}
