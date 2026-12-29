import type { Candidate, Tracker } from '../../src/adapter.js'
import type { SpendRecord } from '../../src/budget.js'
import { CONDITION_DEFAULTS, conditionsFrom, type Condition } from '../../src/conditions.js'
import type { Guard } from '../../src/guard.js'
import { findDirected, readHandedOver, type CycleReport } from '../../src/loop.js'
import type { Holding } from '../../src/predicate.js'
import type { Role } from '../../src/role.js'
import type { Visibility } from '../../src/visibility.js'

/**
 * A guard over the visibilities given, by repository, with a log of its own that its conditions are
 * read back from. Any repository not given is public, and so is the store. Change `visibilities` to
 * change what the next read finds.
 */
export function stubGuard(visibilities: Record<string, Visibility | Error> = {}, over: Partial<Guard> = {}) {
  const rows: SpendRecord[] = []
  const read: string[] = []
  const warned: string[] = []
  return {
    store: 'acme/lore',
    role: 'web',
    read: async (repo: string): Promise<Visibility> => {
      read.push(repo)
      const answer = visibilities[repo] ?? 'public'
      if (answer instanceof Error) throw answer
      return answer
    },
    conditions: async (): Promise<Condition[]> => conditionsFrom(rows, CONDITION_DEFAULTS, Date.now()),
    append: async (row: Record<string, unknown>): Promise<void> => {
      rows.push({ at: new Date().toISOString(), ...row } as SpendRecord)
    },
    warn: (what: string) => (error: unknown): void => {
      warned.push(`${what}: ${error instanceof Error ? error.message : String(error)}`)
    },
    rows,
    warned,
    /** The repositories read so far, in order. */
    reads: read,
    ...over,
  }
}

/** Finds the handed-over items of a role's sources and sorts them, in repositories Igor may work. */
export async function sortHandedOver(
  tracker: Tracker,
  role: Role,
  identity: string,
  holding: Holding,
  report: Pick<CycleReport, 'failures'>,
): ReturnType<typeof findDirected> {
  const handed: Candidate[] = await readHandedOver(tracker, role.sources.map((s) => s.repo), holding, { ...report, failedSearches: [] })
  return findDirected(tracker, handed, role, identity, holding, report, () => 'works', Date.now())
}
