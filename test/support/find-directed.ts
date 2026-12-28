import type { Tracker } from '../../src/adapter.js'
import { findDirected as judge, readHandedOver, type CycleReport } from '../../src/loop.js'
import type { Holding } from '../../src/predicate.js'
import type { Role } from '../../src/role.js'

/** Reads the items whose holder field names this Igor, and judges them, as a cycle does. */
export async function findDirected(
  tracker: Tracker,
  role: Role,
  identity: string,
  holding: Holding,
  report: Pick<CycleReport, 'failures'>,
): ReturnType<typeof judge> {
  return judge(tracker, await readHandedOver(tracker, role, holding, report), role, identity, holding, report)
}
