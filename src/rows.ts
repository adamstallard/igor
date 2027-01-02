import type { SpendRecord } from './budget.js'

/**
 * What each kind of row in `executions.ndjson` tells each of its readers.
 *
 * A one-phase run has one row. A two-phase run has one row for each of its model sessions, and one for
 * its end. A reader that took each row for a whole run would count a two-phase run several times.
 *
 * So every reader asks this table, and none decides by itself what a kind means. A kind added to
 * `RowKind` does not compile until the table says what it tells each reader.
 */
export type RowKind =
  /** A one-phase run that started a worker. */
  | 'run'
  /** The end of a run that started no worker, or of a two-phase run, whose sessions have rows of their own. */
  | 'end'
  /** The one session of a two-phase run in which its worker writes the code or the specification. */
  | 'worker'
  /** Each later session of a two-phase run: a consistency read, or a fix round. */
  | 'later'
  | 'probe'
  | 'check'

/**
 * What a row tells a condition of its role or its seat. An `outcome` shows that the condition holds
 * where the row meets it, and that it has cleared where the row does not. An `occurrence` shows only
 * the first.
 */
type Tells = 'outcome' | 'occurrence' | 'nothing'

interface RowSays {
  /** Whether the row is a run's: its cost counts, and a second row with the same id is a copy. */
  ofRun: boolean
  /** Whether the row says how a run of its item ended, which the count of failed runs in a row reads. */
  endsRun: boolean
  role: Tells
  seat: Tells
}

const NOTHING: RowSays = { ofRun: false, endsRun: false, role: 'nothing', seat: 'nothing' }

export const ROWS: Record<RowKind, RowSays> = {
  run: { ofRun: true, endsRun: true, role: 'outcome', seat: 'outcome' },
  end: { ofRun: true, endsRun: true, role: 'occurrence', seat: 'occurrence' },
  worker: { ofRun: true, endsRun: false, role: 'outcome', seat: 'outcome' },
  // It uses its seat as a worker does. But it runs few or none of the commands that the role allows, so a
  // clean one does not show that they work.
  later: { ofRun: true, endsRun: false, role: 'occurrence', seat: 'outcome' },
  probe: NOTHING,
  // It speaks only to the one condition that it names, which conditions.ts reads from its key.
  check: NOTHING,
}

/** A row's kind. A row without one is a `run`, or an `end` if it is marked `workerless`. */
export const kindOf = (row: Pick<SpendRecord, 'kind' | 'workerless'>): RowKind =>
  row.kind ?? (row.workerless === true ? 'end' : 'run')

/** What a row tells. One whose kind this build does not know tells nothing. */
export const rowSays = (row: Pick<SpendRecord, 'kind' | 'workerless'>): RowSays =>
  Object.hasOwn(ROWS, kindOf(row)) ? ROWS[kindOf(row)] : NOTHING
