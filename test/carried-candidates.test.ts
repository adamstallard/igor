import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, Source, Tracker } from '../src/adapter.js'
import type { Gate } from '../src/budget.js'
import type { CycleOptions, CycleReport } from '../src/loop.js'
import type { Lane, Role } from '../src/role.js'
import type { ServeEvent } from '../src/serve.js'

/**
 * What happens, cycle after cycle, to a candidate whose triage call failed. Each test runs whole
 * cycles against one state branch held in memory, and asserts on which items a later cycle asks
 * about, or on the rows the branch would hold.
 */
const stored = vi.hoisted(() => new Map<string, unknown>())
const rows = vi.hoisted(() => [] as Record<string, unknown>[])
/** `read` counts down to the read of the role's file that fails: 1 fails the next one, and 0 fails none. */
const failing = vi.hoisted(() => ({ read: 0, append: false }))
vi.mock('../src/state.js', () => ({
  readState: async (_repo: string, path: string, _branch?: string, unanswered?: string) => {
    if (path === 'discovery/triage.json' && failing.read > 0 && (failing.read -= 1) === 0) {
      if (unanswered === 'refuse') throw new Error('HTTP 502')
      return undefined
    }
    return structuredClone(stored.get(path))
  },
  writeState: async (_repo: string, path: string, value: unknown) => {
    stored.set(path, structuredClone(value))
    return true
  },
  appendRecord: async (_repo: string, _path: string, row: Record<string, unknown>) => {
    if (failing.append && 'stoppedCarrying' in row) throw new Error('HTTP 409')
    rows.push(structuredClone(row))
  },
  readLog: async () => '',
}))

const { planCycle, settledLines } = await import('../src/loop.js')
const { MAX_CARRIED, sourceKey } = await import('../src/discovery.js')
const { CallNotMadeError } = await import('../src/triage.js')
const { serve } = await import('../src/serve.js')

const STARTED = Date.now()
const ago = (minutes: number): string => new Date(STARTED - minutes * 60_000).toISOString()

/** `#n`, last updated `minutes` ago. */
const issue = (n: number, minutes: number, over: Partial<Candidate> = {}): Candidate => ({
  id: `github:o/r#${n}`, tracker: 'github', repo: 'o/r', native: String(n), url: `u${n}`, title: `Issue ${n}`, body: '',
  author: 'reporter', state: 'open', labels: [], assignees: [], holders: [], paths: [], createdAt: ago(minutes),
  updatedAt: ago(minutes), ageDays: 0, idleDays: 0, ...over,
})
const id = (n: number): string => `github:o/r#${n}`

const ONE: Source = { tracker: 'github', repo: 'o/r', query: 'label:one' }
const TWO: Source = { tracker: 'github', repo: 'o/r', query: 'label:two' }
const role = (sources: Source[] = [ONE]): Role => ({
  name: 'triage', sources, lane: {}, instructions: [], reviewers: [], allow: ['comment'], commands: [], settleSeconds: 0,
  cooldownMinutes: 60, pollMinutes: 10,
}) as unknown as Role

/** What each source's query returns now; `undefined` is a query that fails. */
type Tracked = Record<string, Candidate[] | undefined>
const tracker = (found: Tracked, over: Partial<Tracker> = {}, cutOff = false): Tracker => ({
  name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true }, holder: 'igor:triage',
  directed: async () => [], holderSetBy: async () => undefined, commentsSince: async () => [],
  identity: async () => 'igor-bot', report: async () => {}, release: async () => true, findLinking: async () => undefined,
  linkage: () => '', claim: async () => true, verifyClaim: async () => ({ status: 'held' }),
  search: async (source: Source, onCutOff?: () => void) => {
    const items = found[source.query]
    if (items === undefined) throw new Error('HTTP 502')
    if (cutOff) onCutOff?.()
    return items
  },
  ...over,
}) as unknown as Tracker

type Answer = 'skip' | 'proceed' | 'fail' | 'unmade'

/** One cycle. `answers` says what each item's call does, `skip` where unnamed. `asked` is the numbers of the items triage was asked about. */
async function cycle(
  found: Tracked,
  answers: Record<number, Answer> | Answer = 'skip',
  more: {
    options?: Partial<CycleOptions>; tracker?: Partial<Tracker>; cutOff?: boolean; sources?: Source[]; untaken?: number[]; lane?: Lane
  } = {},
): Promise<{ asked: number[]; report: CycleReport; row: Record<string, unknown> }> {
  const asked: number[] = []
  const triage: CycleOptions['triage'] = async (cs) => {
    const batch = { results: [], failures: [], costUsd: 0, costUnreported: 0 } as Awaited<
      ReturnType<NonNullable<CycleOptions['triage']>>
    >
    for (const candidate of cs) {
      const n = Number(candidate.native)
      const answer = typeof answers === 'string' ? answers : (answers[n] ?? 'skip')
      asked.push(n)
      if (answer === 'fail') batch.failures.push({ candidate, error: new Error('overloaded, said secret-text') })
      else if (answer === 'unmade') batch.failures.push({ candidate, error: new CallNotMadeError(new Error('ENOENT')) })
      else batch.results.push({ candidate, verdict: { outcome: answer, stage: 'model', reason: 'because' } })
    }
    return batch
  }
  const sources = more.sources ?? (Object.keys(found).length > 1 ? [ONE, TWO] : [ONE])
  const deps = { tracker: tracker(found, more.tracker, more.cutOff), codeHost: {}, trees: {}, destination: 'o/lore' } as never
  const before = rows.length
  const report = await planCycle(deps, { ...role(sources), lane: more.lane ?? {} }, {
    identity: 'igor-bot', triage, markAfterWork: more.untaken !== undefined, ...more.options,
  })
  if (more.untaken !== undefined) report.settled = await report.settle!(more.untaken.map(id))
  return { asked, report, row: rows[before] ?? {} }
}

const one = (...items: Candidate[]): Tracked => ({ [ONE.query]: items })
const carriedOf = (source: Source = ONE): string[] =>
  (stored.get('discovery/triage.json') as { carried?: Record<string, string[]> } | undefined)?.carried?.[sourceKey(source)] ?? []
const markOf = (source: Source = ONE): number =>
  Date.parse((stored.get('discovery/triage.json') as { watermarks: Record<string, { lastSeen: string }> })
    .watermarks[sourceKey(source)]!.lastSeen)

beforeEach(() => {
  stored.clear()
  rows.length = 0
  failing.read = 0
  failing.append = false
})

/** Leaves #1 carried by source one: its call failed and #2, newer, got a verdict. */
async function carryOne(): Promise<void> {
  await cycle(one(issue(1, 50), issue(2, 40)), { 1: 'fail' })
  expect(carriedOf()).toEqual([id(1)])
}

describe('a candidate whose triage call failed', () => {
  // @scenario work-discovery: A failed call is not a verdict
  // @scenario work-discovery: A failure beside a verdict costs only its own candidate
  // @scenario work-discovery: The mark still advances over a cycle that had a failure
  // @scenario work-discovery: A carried candidate is offered although the mark has passed it
  it('is asked about again unedited, and the decided ones beside it are not', async () => {
    const found = one(issue(1, 50), issue(2, 40), issue(3, 30))
    expect((await cycle(found, { 2: 'fail' })).asked).toEqual([1, 2, 3])
    expect(markOf()).toBe(Date.parse(ago(30)))
    expect((await cycle(found)).asked).toEqual([2])
    expect((await cycle(found)).asked).toEqual([])
  })

  // @scenario work-discovery: The failure entry is not the whole record
  it('is recorded as untriaged, with a reason that quotes nothing', async () => {
    const { row } = await cycle(one(issue(1, 50)), 'fail')
    expect(row['decisions']).toEqual([
      expect.objectContaining({
        item: id(1), stage: 'model', outcome: 'untriaged', reason: 'its triage call failed, so there is no verdict',
      }),
    ])
    expect(row).toMatchObject({ untriaged: 1, skippedUniversal: 0, skippedLane: 0 })
    expect(JSON.stringify(row)).not.toContain('secret-text')
  })

  // @scenario work-discovery: A call that was never made is not a failed call
  it('is not carried where the call was never made, and holds the mark below decided ones', async () => {
    const found = one(issue(1, 50), issue(2, 40), issue(3, 30))
    const { row, report } = await cycle(found, { 2: 'unmade' })
    expect(carriedOf()).toEqual([])
    expect(markOf()).toBeLessThan(Date.parse(ago(40)))
    expect(markOf()).toBeGreaterThan(Date.parse(ago(50)))
    expect(row['decisions']).toContainEqual(expect.objectContaining({ item: id(2), outcome: 'untriaged' }))
    expect(report.failures[0]!.entry.sentence).toBe('the triage call about github:o/r#2 could not be made')
    expect((await cycle(found)).asked).toEqual([2, 3])
  })

  it('concedes a call never made about an item that ties with a decided one', async () => {
    const found = one(issue(1, 50), issue(2, 50))
    await cycle(found, { 2: 'unmade' })
    expect((await cycle(found)).asked).toEqual([])
  })

  it('is passed where a decided one was updated at the same time', async () => {
    await cycle(one(issue(1, 50), issue(2, 50)), { 1: 'fail' })
    expect(markOf()).toBe(Date.parse(ago(50)))
    expect(carriedOf()).toEqual([id(1)])
  })

  it('is not carried where something else holds the mark below it', async () => {
    // #1 is held by a stop, so the mark stays below #2, which the next cycle finds as fresh.
    const stop = { author: 'person', body: 'stop', at: ago(5), accounts: new Map() }
    const stopped: Partial<Tracker> = {
      commentsSince: async (c) => (c.native === '1' ? [stop as never] : []),
    }
    const found = one(issue(1, 50), issue(2, 40), issue(3, 30))
    const { report } = await cycle(found, { 2: 'fail' }, { tracker: stopped })
    expect(report.skippedStopped).toBe(1)
    expect(carriedOf()).toEqual([])
    expect((await cycle(found, 'skip', { tracker: stopped })).asked).toEqual([2, 3])
  })
})

describe('an outage', () => {
  const many = Array.from({ length: MAX_CARRIED + 2 }, (_, i) => issue(i + 1, 50 - i))
  const numbers = many.map((c) => Number(c.native))

  // @scenario work-discovery: The model provider is down
  it('carries nothing and sheds nothing, and every candidate is offered again', async () => {
    const { report } = await cycle(one(...many), 'fail')
    expect(report.settled?.shed).toEqual([])
    expect(carriedOf()).toEqual([])
    expect((await cycle(one(...many))).asked).toEqual(numbers)
  })

  // @scenario work-discovery: The model provider goes down partway through a cycle
  it('passes only the candidate that got a verdict before it began', async () => {
    const failed = Object.fromEntries(numbers.slice(1).map((n) => [n, 'fail' as const]))
    const { report } = await cycle(one(...many), failed)
    expect(report.settled?.shed).toEqual([])
    expect((await cycle(one(...many))).asked).toEqual(numbers.slice(1))
  })

  // @scenario work-discovery: Another source got a verdict
  // @scenario work-discovery: A carried candidate fails again beside new ones
  it('holds a source below its own failures, whatever another source decided', async () => {
    await carryOne()
    const fresh = [3, 4, 5, 6].map((n) => issue(n, 40 - n))
    const found = { [ONE.query]: [issue(1, 50), ...fresh], [TWO.query]: [issue(9, 10)] }
    const mark = markOf()
    await cycle(found, { 1: 'fail', 3: 'fail', 4: 'fail', 5: 'fail', 6: 'fail' })
    expect(carriedOf()).toEqual([id(1)])
    expect(markOf()).toBeGreaterThanOrEqual(mark)
    expect(markOf(TWO)).toBe(Date.parse(ago(10)))
    expect((await cycle(found)).asked).toEqual([1, 3, 4, 5, 6])
  })

  // @scenario work-discovery: Candidates that fail every time take every call
  it('asks about the same candidates every cycle while they all fail, and reaches nothing newer', async () => {
    const found = one(...many, issue(20, 1))
    for (let i = 0; i < 3; i += 1) {
      const { asked, row } = await cycle(found, 'fail', { options: { limit: many.length } })
      expect(asked).toEqual(numbers)
      expect(row['failures']).toHaveLength(many.length)
    }
    // An edit moves one of them behind the newer item, which then gets a call.
    const edited = one(...many.slice(1), issue(20, 1), issue(1, 0))
    expect((await cycle(edited, 'fail', { options: { limit: many.length } })).asked).toContain(20)
  })
})

describe('when a carried candidate stops being carried', () => {
  // @scenario work-discovery: A carried candidate clears when something is decided about it
  it.each<[string, () => Promise<unknown>]>([
    ['triage skips it', () => cycle(one(issue(1, 50)))],
    ['the cycle claims it', () => cycle(one(issue(1, 50)), 'proceed', { untaken: [] })],
    ['a check before triage finds it closed', () => cycle(one(issue(1, 50, { state: 'closed' })))],
    ['its query no longer returns it', () => cycle(one(issue(2, 40)))],
  ])('clears once %s, and is not offered again', async (_when, run) => {
    await carryOne()
    await run()
    expect(carriedOf()).toEqual([])
    expect(stored.get('discovery/triage.json')).not.toHaveProperty('carried')
    expect((await cycle(one(issue(1, 50), issue(2, 40)))).asked).toEqual([])
  })

  // @scenario work-discovery: A carried item no longer matches the query
  it('is not offered to triage once its query stops returning it', async () => {
    await carryOne()
    const { asked, report } = await cycle(one(issue(2, 40)))
    expect(asked).toEqual([])
    expect(report.carried).toBe(0)
    expect(carriedOf()).toEqual([])
  })

  // @scenario work-discovery: The tracker refuses the claim
  // @scenario work-discovery: A carried candidate is chosen and not claimed
  it.each([
    ['clears where the tracker refused the claim', async () => false as const, []],
    ['is kept where the claim got no answer', async () => { throw new Error('HTTP 502') }, [id(1)]],
  ])('%s', async (_what, claim, left) => {
    await carryOne()
    const gate: Gate = { exhausted: () => false, reason: 'room' }
    const deps = {
      tracker: tracker(one(issue(1, 50)), { claim } as never), codeHost: {}, trees: {}, destination: 'o/lore',
    } as never
    const triage: CycleOptions['triage'] = async (cs) => ({
      results: cs.map((candidate) => ({ candidate, verdict: { outcome: 'proceed', stage: 'model', reason: 'in lane' } })),
      failures: [], costUsd: 0, costUnreported: 0,
    })
    await serve(deps, role(), 'igor-bot', {
      maxCycles: 1, sleep: async () => {}, loreFor: () => '', triage, gate: async () => gate,
    } as never)
    expect(carriedOf()).toEqual(left)
  })

  it('is kept where the budget ran out before it was claimed, and offered again', async () => {
    await carryOne()
    await cycle(one(issue(1, 50)), 'proceed', { untaken: [1] })
    expect((await cycle(one(issue(1, 50)), 'skip')).asked).toEqual([1])
  })

  it('clears once it is out of lane, though its pull request is being caught up', async () => {
    await carryOne()
    const old = issue(1, 50, { ageDays: 40, inFlight: {
      ref: 'o/r#9', branch: 'igor/1', base: 'main', author: 'igor-bot', state: 'open', mergeable: 'conflicting',
    } } as never)
    const { report } = await cycle(one(old), 'skip', { lane: { age: { maxDays: 30 } } })
    expect(report.toCatchUp.map((c) => c.candidate.native)).toEqual(['1'])
    expect(report.skippedLane).toBe(1)
    expect(carriedOf()).toEqual([])
  })

  // @scenario work-discovery: A skip that only waits
  it('is kept while a stop on its item waits out the cooldown', async () => {
    await carryOne()
    const stop = { author: 'person', body: 'stop', at: ago(5), accounts: new Map() }
    const { report } = await cycle(one(issue(1, 50)), 'skip', { tracker: { commentsSince: async () => [stop as never] } })
    expect(report.skippedStopped).toBe(1)
    expect(carriedOf()).toEqual([id(1)])
  })

  // @scenario work-discovery: The query fails
  it('is kept where its query fails', async () => {
    await carryOne()
    await cycle({ [ONE.query]: undefined, [TWO.query]: [issue(9, 5)] })
    expect(carriedOf()).toEqual([id(1)])
  })

  // @scenario work-discovery: The tracker cuts the result off
  it('is kept where the result was cut off without it', async () => {
    await carryOne()
    await cycle(one(issue(2, 40)), 'skip', { cutOff: true })
    expect(carriedOf()).toEqual([id(1)])
  })

  // @scenario work-discovery: Another source's carried candidates are left alone
  it("leaves the carried candidates of sources it does not poll as they are, even ones carried while it ran", async () => {
    await carryOne()
    const state = stored.get('discovery/triage.json') as { carried: Record<string, string[]> }
    state.carried['github:o/other:12345678'] = ['github:o/other#5']
    await cycle(one(issue(1, 50)), 'skip', {
      tracker: {
        commentsSince: async () => {
          const now = stored.get('discovery/triage.json') as { carried: Record<string, string[]> }
          now.carried['github:o/third:12345678'] = ['github:o/third#6']
          return []
        },
      },
    })
    expect((stored.get('discovery/triage.json') as { carried: unknown }).carried).toEqual({
      'github:o/other:12345678': ['github:o/other#5'], 'github:o/third:12345678': ['github:o/third#6'],
    })
  })

  it('is listed once where another process began to carry it during the same cycle', async () => {
    const found = one(issue(1, 50), issue(2, 40))
    await cycle(found, { 1: 'fail' }, {
      tracker: {
        commentsSince: async () => {
          stored.set('discovery/triage.json', { watermarks: {}, carried: { [sourceKey(ONE)]: [id(1)] } })
          return []
        },
      },
    })
    expect(carriedOf()).toEqual([id(1)])
  })

  it('clears once triage skips it, in a cycle that began before the file existed', async () => {
    await cycle(one(issue(1, 50)), 'skip', {
      tracker: {
        commentsSince: async () => {
          stored.set('discovery/triage.json', { watermarks: { [sourceKey(ONE)]: { lastSeen: ago(40) } }, carried: { [sourceKey(ONE)]: [id(1)] } })
          return []
        },
      },
    })
    expect(carriedOf()).toEqual([])
  })

  // @scenario work-discovery: A first run finds another process's watermark when it saves
  it('is not passed by a cycle that began before the file existed, and so did not look back to the mark it finds', async () => {
    const days = 24 * 60
    const found = one(issue(1, 8 * days), issue(2, days))
    const { asked } = await cycle(found, 'skip', {
      tracker: {
        commentsSince: async () => {
          stored.set('discovery/triage.json', { watermarks: { [sourceKey(ONE)]: { lastSeen: ago(9 * days) } } })
          return []
        },
      },
    })
    expect(asked).toEqual([2])
    expect((await cycle(found)).asked).toContain(1)
  })

  // @scenario work-discovery: Another process starts to carry an item meanwhile
  it('is kept where another process began to carry it during a cycle whose search did not return it', async () => {
    await carryOne()
    // The search returns only #3. #1 was carried when the cycle began, and the other process adds #7.
    await cycle(one(issue(3, 30)), 'skip', {
      tracker: {
        commentsSince: async () => {
          const now = stored.get('discovery/triage.json') as { carried: Record<string, string[]> }
          now.carried[sourceKey(ONE)] = [id(1), id(7)]
          return []
        },
      },
    })
    expect(carriedOf()).toEqual([id(7)])
  })

  // @scenario work-discovery: A cycle stops carrying what another process began to carry
  it('clears where another process began to carry it during the cycle that skipped it', async () => {
    await cycle(one(issue(1, 50), issue(2, 40)), 'skip', {
      tracker: {
        commentsSince: async () => {
          stored.set('discovery/triage.json', { watermarks: {}, carried: { [sourceKey(ONE)]: [id(1), id(7)] } })
          return []
        },
      },
    })
    // #7 is not in this cycle's result, which may have been read before the item existed.
    expect(carriedOf()).toEqual([id(7)])
  })

  it.each<[Answer]>([['fail'], ['unmade']])(
    'is asked about again where it was edited, another process cleared the old version, and its call ended in: %s',
    async (answer) => {
      await carryOne()
      const found = one(issue(1, 20), issue(3, 10))
      await cycle(found, { 1: answer }, {
        tracker: {
          commentsSince: async () => {
            stored.set('discovery/triage.json', { watermarks: { [sourceKey(ONE)]: { lastSeen: ago(40) } } })
            return []
          },
        },
      })
      expect((await cycle(found)).asked).toContain(1)
    },
  )

  // While this cycle runs, `commentsSince` stands in for another process: it writes the state
  // that a cycle begun before #1's last edit would, having decided about the older version.
  it.each<[Answer]>([['fail'], ['unmade']])(
    'is kept where another process saves an older decision over it, and its call ended in: %s',
    async (answer) => {
      const found = one(issue(1, 30), issue(2, 20))
      await cycle(found, { 1: 'fail' })
      expect(carriedOf()).toEqual([id(1)])
      await cycle(found, { 1: answer }, {
        tracker: {
          commentsSince: async () => {
            stored.set('discovery/triage.json', { watermarks: { [sourceKey(ONE)]: { lastSeen: ago(50) } } })
            return []
          },
        },
      })
      expect((await cycle(found)).asked).toContain(1)
    },
  )

  // The other process leaves the mark at or above #1, so it dealt with the version this cycle holds.
  it.each<[string, Answer, number]>([
    ['updated before the mark, and its call fails', 'fail', 40],
    ['updated before the mark, and its call is never made', 'unmade', 40],
    ['updated at the mark, and its call fails', 'fail', 50],
    ['updated at the mark, and its call is never made', 'unmade', 50],
  ])('stays cleared where another process decided about it meanwhile: %s', async (_what, answer, mark) => {
    const lastSeen = ago(mark)
    stored.set('discovery/triage.json', {
      watermarks: { [sourceKey(ONE)]: { lastSeen } }, carried: { [sourceKey(ONE)]: [id(1)] },
    })
    await cycle(one(issue(1, 50)), answer, {
      tracker: {
        commentsSince: async () => {
          stored.set('discovery/triage.json', { watermarks: { [sourceKey(ONE)]: { lastSeen } } })
          return []
        },
      },
    })
    expect(carriedOf()).toEqual([])
    expect((await cycle(one(issue(1, 50)))).asked).toEqual([])
  })

  // @scenario work-discovery: The mark has not passed a shed candidate
  it('is not reported lost at the bound where the mark is still below it', async () => {
    await carryOne()
    const found = one(issue(3, 30), issue(4, 29), issue(5, 28), issue(6, 20), issue(7, 10), issue(1, 5))
    const { report } = await cycle(found, { 3: 'fail', 4: 'fail', 5: 'fail', 7: 'unmade', 1: 'fail' })
    expect(carriedOf()).toEqual([3, 4, 5].map(id))
    expect(report.settled?.shed).toEqual([])
    expect(settledLines(report.settled)).toEqual([])
    expect(rows.some((row) => 'stoppedCarrying' in row)).toBe(false)
    expect((await cycle(found)).asked).toEqual([3, 4, 5, 7, 1])
  })

  it('takes one place where the tracker returned it twice', async () => {
    const twice = issue(1, 50)
    await cycle(one(issue(9, 60), issue(8, 55)), { 9: 'fail' })
    const { report } = await cycle(one(issue(9, 60), twice, twice, issue(2, 45), issue(3, 40)), {
      9: 'fail', 1: 'fail', 2: 'fail',
    })
    expect(carriedOf()).toEqual([9, 1, 2].map(id))
    expect(report.settled?.shed).toEqual([])
  })

  it('is judged on its later version where the tracker returned it twice, edited in between', async () => {
    const found = one(issue(1, 50), issue(2, 40), issue(1, 5))
    await cycle(found, { 1: 'fail' })
    expect(carriedOf()).toEqual([])
    // #2 is not asked about again, so the mark was not moved back below #1's older version.
    expect((await cycle(one(issue(2, 40), issue(1, 5)))).asked).toEqual([1])
  })

  it('is judged as last read where the tracker returned it twice, edited in between within one second', async () => {
    const { asked } = await cycle(one(issue(1, 50), issue(1, 50, { state: 'closed' })))
    expect(asked).toEqual([])
  })

  // @scenario work-discovery: The read for a save fails
  it('saves nothing over a file it could not read, so no other mark or carried candidate is lost', async () => {
    await carryOne()
    const before = structuredClone(stored.get('discovery/triage.json'))
    const found = one(issue(1, 50), issue(3, 30))
    failing.read = 2
    await expect(cycle(found)).rejects.toThrow('HTTP 502')
    expect(stored.get('discovery/triage.json')).toEqual(before)
    expect((await cycle(found)).asked).toEqual([1, 3])
  })

  // @scenario work-discovery: All discovery state is lost
  it('is lost with the state where the item is older than a first run looks back', async () => {
    const old = issue(1, 60 * 24 * 30)
    stored.set('discovery/triage.json', {
      watermarks: { [sourceKey(ONE)]: { lastSeen: ago(40) } }, carried: { [sourceKey(ONE)]: [id(1)] },
    })
    expect((await cycle(one(old), 'fail')).asked).toEqual([1])
    stored.clear()
    expect((await cycle(one(old))).asked).toEqual([])
  })
})

describe('a cycle that saves no state', () => {
  // @scenario work-discovery: A triage call fails in a preview
  // @scenario work-discovery: A preview skips a carried candidate
  // @scenario work-discovery: A triage call fails in a run that looks back
  // @scenario work-discovery: A run that looks back skips a carried candidate
  it.each<[string, Answer, Partial<CycleOptions>, number]>([
    ['a preview whose call fails', 'fail', { preview: true }, 0],
    ['a preview that skips the carried candidate', 'skip', { preview: true }, 0],
    ['a run that looks back whose call fails', 'fail', { sinceDays: 30 }, 1],
    ['a run that looks back and skips the carried candidate', 'skip', { sinceDays: 30 }, 0],
  ])('leaves the marks and the carried candidates alone: %s', async (_what, answer, options, failures) => {
    await carryOne()
    const before = structuredClone(stored.get('discovery/triage.json'))
    const recorded = rows.length
    const { asked } = await cycle(one(issue(1, 50), issue(3, 30)), answer, { options })
    expect(asked).toEqual([1, 3])
    expect(stored.get('discovery/triage.json')).toEqual(before)
    expect(rows.length - recorded).toBe(options.preview === true ? 0 : 1)
    if (failures > 0) expect(rows.at(-1)!['failures']).toHaveLength(2)
  })
})

describe('a run that looks back', () => {
  const DAY = 24 * 60
  // @scenario work-discovery: A run that looks back leaves out an older carried candidate
  it('offers a carried candidate only where its days cover the last update', async () => {
    stored.set('discovery/triage.json', {
      watermarks: { [sourceKey(ONE)]: { lastSeen: ago(DAY) } }, carried: { [sourceKey(ONE)]: [id(1)] },
    })
    const found = one(issue(1, 10 * DAY), issue(3, 2 * DAY))
    expect((await cycle(found, 'skip', { options: { sinceDays: 3 } })).asked).toEqual([3])
    expect(carriedOf()).toEqual([id(1)])
    // An ordinary cycle offers #1, because it reads from the stored state that #1 is carried.
    expect((await cycle(found)).asked).toEqual([1])
  })
})

describe('the mark beside a carried candidate', () => {
  // @scenario work-discovery: No seat can pay when a carried candidate is offered
  it('does not move back where no seat can pay', async () => {
    await carryOne()
    const mark = markOf()
    const { asked, report } = await cycle(one(issue(1, 50)), 'skip', {
      options: { budget: { exhausted: () => true } },
    })
    expect(asked).toEqual([])
    expect(report.untriaged).toHaveLength(1)
    expect(markOf()).toBe(mark)
    expect(carriedOf()).toEqual([id(1)])
  })

  // @scenario work-discovery: A carried item was edited, chosen and not claimed
  it('is not held below one that was edited, chosen and not claimed', async () => {
    await carryOne()
    await cycle(one(issue(1, 20), issue(3, 10)), { 1: 'proceed' }, { untaken: [1] })
    expect(markOf()).toBe(Date.parse(ago(10)))
    expect(carriedOf()).toEqual([id(1)])
  })

  it('waits for a new candidate the cap left out, though an edited carried one is newer and decided', async () => {
    await carryOne()
    const found = one(issue(3, 30), issue(4, 20), issue(1, 10))
    expect((await cycle(found, 'skip', { options: { limit: 2 } })).asked).toEqual([3, 1])
    expect((await cycle(found)).asked).toContain(4)
  })
})

describe('the bound on carried candidates', () => {
  // @scenario work-discovery: More calls fail in one cycle than the bound keeps
  it('sheds the ones updated longest ago of those one cycle began to carry', async () => {
    const found = one(issue(2, 45), issue(1, 50), issue(3, 40), issue(4, 35), issue(5, 30))
    const { report } = await cycle(found, { 1: 'fail', 2: 'fail', 3: 'fail', 4: 'fail' })
    expect(carriedOf()).toEqual([2, 3, 4].map(id))
    expect(report.settled?.shed).toEqual([{ item: id(1), source: sourceKey(ONE) }])
  })

  it("does not call one it sheds lost where another of the role's queries still offers it", async () => {
    const found = { [ONE.query]: [1, 2, 3, 4, 5].map((n) => issue(n, 50 - n)), [TWO.query]: [issue(1, 49)] }
    const { report } = await cycle(found, { 1: 'fail', 2: 'fail', 3: 'fail', 4: 'fail' })
    expect(settledLines(report.settled)).toEqual([
      expect.stringMatching(/Unless another of this role's queries still offers it, it is not triaged again/),
    ])
    expect((await cycle(found)).asked).toContain(1)
  })

  it('reports one it sheds that was updated at the same time as the mark, since nothing offers it again', async () => {
    const found = one(...[1, 2, 3, 4, 5].map((n) => issue(n, 50)))
    const { report } = await cycle(found, { 1: 'fail', 2: 'fail', 3: 'fail', 4: 'fail' })
    // All of them tie, so which one is shed is left open.
    expect(report.settled?.shed).toHaveLength(1)
    const shed = report.settled!.shed.map((s) => s.item)
    expect((await cycle(found)).asked.sort()).toEqual([1, 2, 3, 4].filter((n) => !shed.includes(id(n))))
  })

  // @scenario work-discovery: The bound sheds what has been carried longest
  // @scenario work-discovery: A shed candidate is reported to whoever watches the run
  it('sheds the longest carried, and names it to the caller and on the state branch', async () => {
    await cycle(one(issue(1, 50), issue(2, 49)), { 1: 'fail' })
    // #1 was edited since, so #3 to #5 were updated longer ago than it, but it has been carried longer.
    const later = [issue(3, 48), issue(4, 47), issue(5, 46), issue(6, 20)]
    const { report } = await cycle(one(issue(1, 30), ...later), { 1: 'fail', 3: 'fail', 4: 'fail', 5: 'fail' }, { untaken: [] })
    expect(carriedOf()).toEqual([3, 4, 5].map(id))
    const shed = [{ item: id(1), source: sourceKey(ONE) }]
    expect(report.settled?.shed).toEqual(shed)
    expect(rows.at(-1)).toEqual({ role: 'triage', stoppedCarrying: shed })
    expect(settledLines(report.settled)).toEqual([expect.stringContaining(`stopped carrying ${id(1)}`)])
  })

  it('reaches the person watching a process that repeats the cycle', async () => {
    const found = one(...[1, 2, 3, 4, 5].map((n) => issue(n, 50 - n)))
    const deps = { tracker: tracker(found), codeHost: {}, trees: {}, destination: 'o/lore' } as never
    const triage: CycleOptions['triage'] = async (cs) => ({
      results: cs.slice(-1).map((candidate) => ({ candidate, verdict: { outcome: 'skip', stage: 'model', reason: 'r' } })),
      failures: cs.slice(0, -1).map((candidate) => ({ candidate, error: new Error('overloaded') })),
      costUsd: 0, costUnreported: 0,
    })
    const seen: string[] = []
    await serve(deps, role(), 'igor-bot', {
      maxCycles: 1, sleep: async () => {}, loreFor: () => '', triage, gate: async () => ({ exhausted: () => false, reason: '' }),
      onEvent: (e: ServeEvent) => { if (e.kind === 'settled') seen.push(...settledLines(e.settled)) },
    } as never)
    expect(seen).toEqual([expect.stringContaining(`stopped carrying ${id(1)}`)])
  })

  it('still reports what it shed where the state branch could not be told', async () => {
    failing.append = true
    const found = one(...[1, 2, 3, 4, 5].map((n) => issue(n, 50 - n)))
    const { report } = await cycle(found, { 1: 'fail', 2: 'fail', 3: 'fail', 4: 'fail' })
    expect(report.settled?.shed).toHaveLength(1)
    expect(settledLines(report.settled).at(-1)).toMatch(/could not write which candidates it stopped carrying: HTTP 409$/)
  })
})

describe('the share of triage calls carried candidates take', () => {
  const carrying = (...ns: number[]): void => {
    stored.set('discovery/triage.json', {
      watermarks: { [sourceKey(ONE)]: { lastSeen: ago(40) }, [sourceKey(TWO)]: { lastSeen: ago(40) } },
      carried: { [sourceKey(ONE)]: ns.slice(0, 3).map(id), [sourceKey(TWO)]: ns.slice(3).map(id) },
    })
  }

  // @scenario work-discovery: Carried candidates do not starve fresh ones
  it('is at most half of them, and the rest go to candidates never triaged', async () => {
    carrying(1, 2, 3, 4, 5)
    const found = {
      [ONE.query]: [...[1, 2, 3].map((n) => issue(n, 100 - n)), ...[11, 12, 13].map((n) => issue(n, 40 - n))],
      [TWO.query]: [4, 5].map((n) => issue(n, 100 - n)),
    }
    const { asked, report, row } = await cycle(found, 'skip', { options: { limit: 4 } })
    const again = asked.filter((n) => n < 10)
    const left = [1, 2, 3, 4, 5].filter((n) => !again.includes(n))
    expect(again).toHaveLength(2)
    expect(asked.filter((n) => n > 10)).toEqual([11, 12])
    expect(row['carried']).toBe(5)
    const reasons = Object.fromEntries(report.untriaged.map((u) => [u.candidate.native, u.reason]))
    expect(Object.keys(reasons).map(Number).sort((a, b) => a - b)).toEqual([...left, 13])
    for (const n of left) expect(reasons[n]).toMatch(/whose call failed before/)
    expect(reasons['13']).toMatch(/triage limit was reached/)
    // The three left out are still carried, and the mark waits below the new one left out.
    expect([...carriedOf(), ...carriedOf(TWO)]).toEqual(left.map(id))
    expect((await cycle(found)).asked).toEqual([...left, 13])
  })

  // @scenario work-discovery: The oldest carried candidates fail every time
  it('reaches each of them in time, though the oldest fail every time', async () => {
    carrying(1, 2, 3)
    const found = one(...[1, 2, 3].map((n) => issue(n, 100 - n)))
    const asked = new Set<number>()
    for (let i = 0; i < 60; i += 1) {
      const cycled = await cycle(found, 'fail', { options: { limit: 2 } })
      expect(cycled.asked).toHaveLength(1)
      asked.add(cycled.asked[0]!)
    }
    expect([...asked].sort()).toEqual([1, 2, 3])
  })

  it('is nothing where the cap is one call and a new candidate wants it', async () => {
    carrying(1)
    expect((await cycle(one(issue(1, 50), issue(2, 10)), 'skip', { options: { limit: 1 } })).asked).toEqual([2])
    expect(carriedOf()).toEqual([id(1)])
  })

  it('is the one call where no new candidate wants it', async () => {
    carrying(1)
    expect((await cycle(one(issue(1, 50)), 'skip', { options: { limit: 1 } })).asked).toEqual([1])
  })

  it('reads the later version of an item edited between two queries', async () => {
    const asked: string[] = []
    const triage: CycleOptions['triage'] = async (cs) => {
      asked.push(...cs.map((c) => c.body))
      return { results: cs.map((candidate) => ({ candidate, verdict: { outcome: 'skip', stage: 'model', reason: 'no' } })),
        failures: [], costUsd: 0, costUnreported: 0 }
    }
    const found = { [ONE.query]: [issue(1, 50)], [TWO.query]: [issue(1, 5, { body: 'edited' })] }
    await cycle(found, 'skip', { options: { triage } })
    expect(asked).toEqual(['edited'])
    // The edit also changed its label, so from now on it matches only the second query.
    await cycle({ [ONE.query]: [], [TWO.query]: [issue(1, 5, { body: 'edited' })] }, 'skip', { options: { triage } })
    expect(asked).toEqual(['edited'])
  })

  it('is judged as last read where it was edited between two queries within one second', async () => {
    const found = { [ONE.query]: [issue(1, 50)], [TWO.query]: [issue(1, 50, { state: 'closed' })] }
    const { asked, report } = await cycle(found, 'proceed')
    expect(asked).toEqual([])
    expect(report.toClaim).toEqual([])
    const bodies: string[] = []
    const edited = { [ONE.query]: [issue(2, 40, { body: 'old' })], [TWO.query]: [issue(2, 40, { body: 'new' })] }
    await cycle(edited, 'skip', { options: { triage: async (cs) => {
      bodies.push(...cs.map((c) => c.body))
      return { results: [], failures: [], costUsd: 0, costUnreported: 0 }
    } } })
    expect(bodies).toEqual(['new'])
  })

  /** #1, with an open pull request that this Igor made. `mergeable` says whether it conflicts with its base. */
  const withWork = (minutes: number, mergeable: string, over: Partial<Candidate> = {}): Candidate =>
    issue(1, minutes, {
      inFlight: { ref: 'o/r#9', branch: 'igor/1', base: 'main', author: 'igor-bot', state: 'open', mergeable }, ...over,
    } as never)

  it('is only caught up where just the later of two queries saw that its pull request conflicts', async () => {
    // GitHub works out whether a pull request merges only once asked, and that does not change the item's `updatedAt`.
    const { asked, report } = await cycle(
      { [ONE.query]: [withWork(20, 'unknown')], [TWO.query]: [withWork(20, 'conflicting')] }, 'proceed')
    expect(report.toCatchUp.map((c) => c.candidate.native)).toEqual(['1'])
    expect(asked).toEqual([])
    expect(report.toClaim).toEqual([])
  })

  it('is not caught up where another Igor took it between two queries', async () => {
    const { report } = await cycle({
      [ONE.query]: [withWork(20, 'conflicting')], [TWO.query]: [withWork(10, 'conflicting', { holders: ['igor:other'] })],
    })
    expect(report.toCatchUp).toEqual([])
  })

  it('does not count as decided the older version of an item judged on a newer one', async () => {
    // #1 and #2 tie in the first query. #1 is edited before the second, and #2's call is never made.
    const found = { [ONE.query]: [issue(1, 50), issue(2, 50)], [TWO.query]: [issue(1, 40)] }
    await cycle(found, { 2: 'unmade' })
    expect((await cycle(found)).asked).toContain(2)
  })

  it('is asked about again where it ties with a version that only a later query returned', async () => {
    // #1 is edited after the first query, which gives it the same `updatedAt` as #2. #2's call is never made.
    await cycle({ [ONE.query]: [issue(1, 50), issue(2, 5)], [TWO.query]: [issue(1, 5)] }, { 2: 'unmade' })
    expect((await cycle({ [ONE.query]: [issue(1, 5), issue(2, 5)], [TWO.query]: [issue(1, 5)] })).asked).toContain(2)
  })

  it('gives up no failed one because of a verdict on a version that only a later query returned', async () => {
    const outage = { 2: 'fail', 3: 'fail', 4: 'fail', 5: 'fail' } as const
    const rest = [issue(2, 38), issue(3, 37), issue(4, 36), issue(5, 35)]
    const { report } = await cycle({ [ONE.query]: [issue(1, 50), ...rest], [TWO.query]: [issue(1, 5)] }, outage)
    expect(report.settled?.shed).toEqual([])
    expect(carriedOf()).toEqual([])
    expect((await cycle({ [ONE.query]: rest, [TWO.query]: [] })).asked).toEqual([2, 3, 4, 5])
  })

  it('moves no mark past an item edited between two queries that only the first one matches', async () => {
    await cycle({ [ONE.query]: [issue(1, 50), issue(2, 60)], [TWO.query]: [issue(1, 5)] }, 'skip')
    // Only the first query matches #2. #2 was edited after that query ran, so its new version has not been returned yet.
    expect((await cycle({ [ONE.query]: [issue(1, 5), issue(2, 10)], [TWO.query]: [issue(1, 5)] })).asked).toContain(2)
  })

  it('is screened and recorded once where two queries return it', async () => {
    const closed = issue(1, 20, { state: 'closed' })
    const { report } = await cycle({ [ONE.query]: [closed], [TWO.query]: [closed] })
    expect(report).toMatchObject({ returned: 2, fresh: 1, skippedUniversal: 1, skippedLane: 0 })
    expect(report.skipped).toHaveLength(1)
  })

  it('gives an item two queries return one call, and counts it as new where one of them never carried it', async () => {
    carrying(1)
    const both = issue(1, 20)
    // #2 is new and later. Were #1 counted as carried, #2 would take the one call.
    const { asked } = await cycle({ [ONE.query]: [both], [TWO.query]: [both, issue(2, 10)] }, 'fail', { options: { limit: 1 } })
    expect(asked).toEqual([1])
    // The second source's mark waits below #1 and it does not carry #1. The first still carries it.
    expect(carriedOf()).toEqual([id(1)])
    expect(carriedOf(TWO)).toEqual([])
    expect(markOf(TWO)).toBeLessThan(Date.parse(ago(20)))
  })
})
