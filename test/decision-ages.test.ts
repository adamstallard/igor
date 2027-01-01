import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, Tracker } from '../src/adapter.js'
import type { CycleOptions } from '../src/loop.js'
import type { Role } from '../src/role.js'

/** The rows a cycle would append to `decisions.ndjson`. The tests read each item's two ages from them. */
const rows = vi.hoisted(() => [] as { decisions: Record<string, unknown>[] }[])
vi.mock('../src/state.js', () => ({
  readState: async () => undefined,
  writeState: async () => true,
  appendRecord: async (_repo: string, path: string, row: { decisions: Record<string, unknown>[] }) => {
    if (path.includes('decisions')) rows.push(structuredClone(row))
  },
  readLog: async () => '',
}))

const { planCycle } = await import('../src/loop.js')

const NOW = Date.now()
const at = new Date(NOW - 60_000).toISOString()

/**
 * `#n`, with the two ages given. Its dates are always a minute ago, so an age the code worked out from
 * the dates, rather than copied, would be 0 and fail the test.
 */
const item = (n: number, ageDays: number, idleDays: number, over: Partial<Candidate> = {}): Candidate => ({
  id: `github:o/r#${n}`, tracker: 'github', repo: 'o/r', native: String(n), url: `u${n}`, title: `Issue ${n}`, body: '',
  author: 'reporter', state: 'open', labels: [], assignees: [], holders: [], paths: [], createdAt: at, updatedAt: at,
  ageDays, idleDays, ...over,
})

const role = {
  name: 'triage', sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue' }], lane: { age: { maxDays: 30 } },
  instructions: [], reviewers: [], allow: ['comment'], commands: [], settleSeconds: 0, cooldownMinutes: 60, pollMinutes: 10,
} as unknown as Role

const HOLDER = 'igor:triage'

/** The entries one cycle writes, keyed by item number. Asked about #2 the model skips it, and it chooses any other item. */
async function entries(
  found: Candidate[], directed: Candidate[] = [], options: Partial<CycleOptions> = {},
): Promise<Record<string, Record<string, unknown>>> {
  const tracker = {
    name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true }, holder: HOLDER,
    directed: async () => directed, commentsSince: async () => [], search: async () => found,
    holderSetBy: async () => ({ self: false, by: 'adam', at }),
  } as unknown as Tracker
  const triage: CycleOptions['triage'] = async (cs) => ({
    results: cs.map((candidate) => ({
      candidate, verdict: { outcome: candidate.native === '2' ? 'skip' : 'proceed', stage: 'model', reason: 'because' },
    })),
    failures: [], costUsd: 0, costUnreported: 0,
  })
  await planCycle({ tracker, codeHost: {}, trees: {}, destination: 'o/lore' } as never, role, {
    now: NOW, identity: 'igor-bot', triage, ...options,
  })
  return Object.fromEntries(rows[0]!.decisions.map((d) => [String(d['item']).split('#')[1], d]))
}

beforeEach(() => {
  rows.length = 0
})

describe('the ages in a decision entry', () => {
  // Every kind of entry there is: a universal skip, a lane skip, two verdicts, an
  // item left untriaged by the limit on calls, an artifact brought up to date with its base, and an item a person handed over.
  // @scenario work-triage: Both ages on every recorded decision
  it('are numbers, whatever stage decided the item and whatever the outcome', async () => {
    const stale = {
      kind: 'pull-request', ref: '#71', url: 'u', draft: true, author: 'igor-bot', mergeable: 'conflicting',
      branch: 'igor/triage/5', base: 'main',
    } as unknown as NonNullable<Candidate['inFlight']>
    const decided = await entries(
      [
        item(1, 11, 1, { state: 'closed' }), item(2, 12, 2), item(3, 13, 3), item(4, 14, 4),
        item(5, 15, 5, { inFlight: stale }), item(7, 97, 7),
      ],
      [item(6, 16, 6, { holders: [HOLDER] })],
      { limit: 2 },
    )
    const seen = Object.entries(decided).map(([n, d]) => [n, d['stage'], d['outcome'], d['ageDays'], d['idleDays']])
    expect(seen.sort()).toEqual([
      ['1', 'universal', 'skip', 11, 1],
      ['2', 'model', 'skip', 12, 2],
      ['3', 'model', 'proceed', 13, 3],
      ['4', 'model', 'untriaged', 14, 4],
      ['5', 'catch-up', 'proceed', 15, 5],
      ['6', 'directed', 'proceed', 16, 6],
      ['7', 'predicate', 'skip', 97, 7],
    ])
  })

  // The lane admits items up to 30 days old.
  // @scenario work-triage: Idleness is recorded for an item the age constraint let through
  it('include the idleness of an item the age limit let through', async () => {
    expect((await entries([item(3, 30, 29)]))['3']).toMatchObject({ stage: 'model', ageDays: 30, idleDays: 29 })
  })

  // The entry holds the two numbers as well as the sentence that gives the reason.
  // @scenario work-triage: An age-rejected item carries more than its prose
  it('stand beside the reason of an item the age limit rejected, which still says why', async () => {
    expect((await entries([item(3, 867, 1)]))['3']).toEqual({
      item: 'github:o/r#3', ageDays: 867, idleDays: 1, stage: 'predicate', outcome: 'skip',
      reason: 'created 867 days ago, over the 30-day limit',
    })
  })

  // #1 was created over 30 days ago. #3 was not, but nothing has happened on it for 400 days.
  // @scenario work-triage: Recording idleness does not make it a constraint
  it('leave the limit reading the time since creation', async () => {
    const decided = await entries([item(1, 31, 0), item(3, 5, 400)])
    expect([decided['1']!['outcome'], decided['3']!['outcome']]).toEqual(['skip', 'proceed'])
  })
})
