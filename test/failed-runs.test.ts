import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, CatchUp, ClaimVerdict, CodeHost, Comment, Tracker } from '../src/adapter.js'
import type { Config } from '../src/config.js'
import type { Role } from '../src/role.js'
import type { Seat, SeatUsage, SpendRecord } from '../src/budget.js'
import type { ExecutionResult, WorkerOutput } from '../src/execute.js'
import type { WorkingTree } from '../src/worktree.js'
import { CONDITION_DEFAULTS } from '../src/conditions.js'
import { failedInARow } from '../src/failures.js'
import { tempDir } from './tmp.js'

/**
 * Failed runs counted over whole cycles: `serve` over the real wiring. A fake `gh` holds the state
 * branch in memory. The tracker, the code host and the tree provider are fakes that each test makes
 * fail.
 */

/** The state branch: its files, the paths that cannot be read, and whether it can be written. */
const branch = vi.hoisted(() => ({
  files: new Map<string, string>(),
  unreadable: new Set<string>(),
  writable: true,
  /** How many of the next writes of a run's row fail. */
  refuse: 0,
}))

vi.mock('../src/gh.js', async (actual) => {
  const real = await actual<typeof import('../src/gh.js')>()
  const fail = (status: number): never => {
    throw new real.GhError(`gh api failed: gh: no (HTTP ${status})`, status)
  }
  const gh = async (args: readonly string[], input?: string): Promise<unknown> => {
    const endpoint = args[1] ?? ''
    if (endpoint.includes('/git/ref/heads/')) return { ref: 'refs/heads/igor-state' }
    const path = /\/contents\/(.+?)(?:\?ref=.+)?$/.exec(endpoint)?.[1]
    if (path === undefined) return fail(404)
    if (args.includes('PUT')) {
      if (!branch.writable) return fail(503)
      const { content } = JSON.parse(input ?? '{}') as { content: string }
      const last = Buffer.from(content, 'base64').toString('utf8').trim().split('\n').at(-1) ?? ''
      if (branch.refuse > 0 && last.includes('"run":')) {
        branch.refuse--
        return fail(409)
      }
      branch.files.set(path, Buffer.from(content, 'base64').toString('utf8'))
      return {}
    }
    if (branch.unreadable.has(path)) return fail(502)
    const file = branch.files.get(path)
    if (file !== undefined) return { content: Buffer.from(file, 'utf8').toString('base64'), sha: 'sha' }
    const inside = [...branch.files.keys()].filter((p) => p.startsWith(`${path}/`))
    if (inside.length === 0) return fail(404)
    return inside.map((p) => ({ name: p.slice(path.length + 1), type: 'file' }))
  }
  return { ...real, gh, ghRaw: async () => fail(404), ghPaginated: async () => fail(404), ghGraphql: async () => fail(404) }
})

vi.mock('../src/budget.js', async (actual) => ({
  ...(await actual<typeof import('../src/budget.js')>()),
  readAllSeats: async (list: readonly Seat[]): Promise<SeatUsage[]> =>
    list.map((seat) => ({ seat, usage: { session: { percentUsed: 1 }, week: { percentUsed: 1 }, perModel: [] } })),
}))

const { GhError } = await import('../src/gh.js')
const { TreeError } = await import('../src/worktree.js')
const { ExecutionError } = await import('../src/execute.js')
const { parseNdjson } = await import('../src/budget.js')
const { forgetSettledPartitions } = await import('../src/state.js')
const { runItem } = await import('../src/loop.js')
const { serve } = await import('../src/serve.js')
const { wire } = await import('../src/wiring.js')

const MINUTE = 60_000
const START = Date.UTC(2030, 0, 1, 9)
const wait = (minutes: number): void => void vi.setSystemTime(Date.now() + minutes * MINUTE)

const config = {
  destination: '/nowhere',
  experts: [],
  budget: { seats: [{ id: 'fleet', reserve: 0, tokenEnv: 'IGOR_TEST_SEAT' }], pools: [{ id: 'eng', seats: ['fleet'] }] },
  conditions: CONDITION_DEFAULTS,
} as unknown as Config

const roleOf = (name: string): Role =>
  ({
    name, seat: 'pool:eng', reviewers: [], allow: ['comment', 'draft-pr'], commands: [], instructions: [],
    settleSeconds: 0, cooldownMinutes: 60, pollMinutes: 10, workflow: 'one-phase', lane: {},
    sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue is:open' }],
  }) as unknown as Role

const id = (n: number): string => `github:o/r#${n}`

/** What the next runs meet. Each test replaces the parts it makes fail. */
interface Surroundings {
  claim: (item: string) => Promise<boolean>
  verify: (item: string) => Promise<ClaimVerdict>
  report: (message: string) => Promise<void>
  provision: (item: string) => Promise<void>
  merge?: () => Promise<never>
  worker: () => Promise<WorkerOutput>
  changes: () => WorkingTree['changes'] extends () => infer R ? R : never
  caughtUp: CatchUp
}

const full = (): never => { throw new TreeError('git clone: No space left on device') }
const answered = (status: number, message = 'no') => async (): Promise<never> => {
  throw new GhError(`gh api failed: gh: ${message} (HTTP ${status})`, status)
}

function world(items: number[]) {
  const healthy: Surroundings = {
    claim: async () => true,
    verify: async () => ({ status: 'held' }),
    report: async () => {},
    provision: async () => {},
    worker: async () => ({ result: 'Fixed it.', total_cost_usd: 0.02 }),
    changes: async () => [{ path: 'a.ts', content: 'x', kind: 'modified' }],
    caughtUp: { outcome: 'already-current' },
  }
  const now: Surroundings = { ...healthy }
  const posts: { item: string; body: string }[] = []
  const comments: (Comment & { item: string })[] = []
  const released: string[] = []
  const warnings: string[] = []
  const inFlight = new Map<number, Candidate['inFlight']>()
  /** The items that hold the label a person adds to hand one over; giving a claim back takes it off. */
  const labelled = new Set<number>()
  let working = ''

  const candidates = (): Candidate[] =>
    items.map((n) => ({
      id: id(n), tracker: 'github', repo: 'o/r', native: String(n), title: `Issue ${n}`, url: '', body: '',
      author: 'reporter', state: 'open', labels: labelled.has(n) ? ['igor:web'] : [], assignees: [], holders: [], paths: [],
      createdAt: new Date(START).toISOString(), updatedAt: new Date(Date.now()).toISOString(), ageDays: 0, idleDays: 0,
      ...(inFlight.get(n) === undefined ? {} : { inFlight: inFlight.get(n) }),
    }) as unknown as Candidate)

  const tracker: Tracker = {
    name: 'github',
    nativeHolderField: true,
    holderField: { holds: 'list', distinctFromAssignee: true },
    holder: 'igor:web',
    holderSetBy: async () => ({ by: 'alice', self: false, at: new Date(Date.now()).toISOString() }),
    directed: async () => candidates().filter((c) => labelled.has(Number(c.native))),
    findLinking: async () => undefined,
    createIssue: async () => '',
    identity: async () => 'igor-bot',
    search: async () => candidates(),
    claim: async (c) => { working = c.id; return now.claim(c.id) },
    commentsSince: async (c) => comments.filter((said) => said.item === c.id),
    verifyClaim: async (c) => now.verify(c.id),
    report: async (c, body) => {
      await now.report(body)
      posts.push({ item: c.id, body })
    },
    release: async (c) => { released.push(c.id); labelled.delete(Number(c.native)); return true },
    linkage: () => 'Closes #1',
    reference: () => 'Answers #1',
  }
  const codeHost: CodeHost = {
    name: 'github',
    produce: async () => ({ kind: 'pull-request', ref: '#9', url: 'https://example.test/9' }),
    catchUp: async () => now.caughtUp,
    resolve: async () => 'sha',
  }
  const trees = {
    name: 'fake',
    provision: async (): Promise<WorkingTree> => {
      await now.provision(working)
      const merge = now.merge
      return {
        path: tempDir('igor-failed-'), outbox: tempDir('igor-failed-outbox-'), repo: 'o/r',
        changes: () => now.changes(), release: async () => {},
        ...(merge === undefined ? {} : { merge }),
      }
    },
  }
  const deps = { tracker, codeHost, trees, destination: 'o/lore' }

  /** An Igor of the role, as one process. Each starts with no memory of what another one did. */
  const igor = async (name = 'web') => {
    const role = roleOf(name)
    const wiring = await wire(config, role, 'o/lore', { say: () => {}, warn: (line) => warnings.push(line) }, {
      root: tempDir('igor-failed-sweep-'),
    })
    return {
      wiring,
      /** One cycle, after which ten minutes have passed. Answers the item each run worked and how it ended. */
      cycle: async (over: Partial<Surroundings> = {}, until?: Promise<void>) => {
        Object.assign(now, healthy, { merge: undefined }, over)
        const runs: { item: string; outcome: string; reason: string; surfaceFailed: boolean }[] = []
        const records: Promise<void>[] = []
        const summary = await serve(deps, role, 'igor-bot', {
          ...wiring,
          maxCycles: 1,
          ...(until === undefined ? {} : { until }),
          sinceDays: 30,
          sleep: async () => {},
          worker: async () => now.worker(),
          triage: async (found) => ({
            results: found.map((candidate) => ({
              candidate, verdict: { outcome: 'proceed', stage: 'model', reason: 'in lane' },
            })),
            costUsd: 0, costUnreported: 0, failures: [],
          }),
          onEvent: (e) => {
            if (e.kind !== 'worked') return
            runs.push({
              item: e.item.id, outcome: e.run.outcome, reason: e.run.reason, surfaceFailed: e.run.surfaceFailed === true,
            })
            if (e.run.execution) records.push(wiring.record(e.item, e.run.execution, e.seat, e.run))
          },
        })
        await Promise.all(records)
        wait(10)
        return { runs, failures: summary.failures }
      },
    }
  }
  return {
    igor, posts, released, warnings, deps, inFlight, labelled, candidates,
    /** A person answers on the item, which is what brings a deferred one back. */
    answer: (n: number) => {
      comments.push({
        item: id(n), id: 'c', author: 'alice', body: 'please try again', at: new Date(Date.now()).toISOString(),
      } as unknown as Comment & { item: string })
    },
    postsOn: (n: number) => posts.filter((p) => p.item === id(n)).map((p) => p.body),
  }
}

const rows = (): SpendRecord[] =>
  [...branch.files].filter(([path]) => path.startsWith('executions/')).sort().flatMap(([, text]) => parseNdjson<SpendRecord>(text))
const failedRows = (): SpendRecord[] => rows().filter((r) => r.failed === true)
const deferred = (): Record<string, { reason: string }> =>
  (JSON.parse(branch.files.get('deferred.json') ?? '{"items":{}}') as { items: Record<string, { reason: string }> }).items
const STOPPED = 'so it has stopped retrying'

beforeEach(() => {
  branch.files.clear()
  branch.unreadable.clear()
  branch.writable = true
  branch.refuse = 0
  forgetSettledPartitions()
  process.env['IGOR_TEST_SEAT'] = 'token'
  vi.useFakeTimers({ toFake: ['Date'], now: START })
  return () => {
    vi.useRealTimers()
    delete process.env['IGOR_TEST_SEAT']
    vi.restoreAllMocks()
  }
})

describe('three failed runs in a row hand the item back', () => {
  // @scenario work-claiming: The third failed run hands the item back
  // @scenario work-claiming: A full disk
  it('gives the claim back twice, then hands the item back and leaves it until something answers', async () => {
    const w = world([1])
    const igor = await w.igor()
    for (const time of [1, 2]) {
      const { runs } = await igor.cycle({ provision: async () => full() })
      expect(runs[0]?.outcome, `run ${time}`).toBe('refused')
      expect(w.postsOn(1).at(-1)).toContain('It will try again next cycle')
      expect(deferred()).toEqual({})
      expect(w.released).toHaveLength(time)
    }

    const third = await igor.cycle({ provision: async () => full() })
    expect(third.runs[0]?.outcome).toBe('handed-off')
    expect(third.runs[0]?.reason).toContain('No space left on device')
    expect(w.postsOn(1).at(-1)).toContain(
      'It has failed 3 times in a row on this item, so it has stopped retrying. ' +
        'To have it try again, reply here, edit the item, or add the `igor:web` label.',
    )
    expect(w.released).toHaveLength(3)
    // The deferral record can be read by anyone who can read the repository, so it quotes no error.
    expect(deferred()[id(1)]?.reason).toBe('failed 3 runs in a row')

    wait(60)
    expect((await igor.cycle()).runs).toEqual([])
    expect((await (await w.igor('docs')).cycle()).runs).toEqual([])
    w.answer(1)
    expect((await igor.cycle()).runs.map((r) => r.outcome)).toEqual(['produced'])
  })

  // @scenario work-claiming: Different failures count together
  it('counts failures that differ', async () => {
    const w = world([1])
    const igor = await w.igor()
    await igor.cycle({ provision: async () => { throw new TreeError('git clone: Remote branch x not found') } })
    await igor.cycle({ provision: async () => full() })
    const { runs } = await igor.cycle({ claim: answered(403, 'Resource not accessible by integration') })
    expect(runs[0]?.outcome).toBe('handed-off')
    expect(deferred()).toHaveProperty([id(1)])
  })

  // @scenario work-claiming: Each role counts its own runs
  it('does not add one role\'s failures to another\'s', async () => {
    const w = world([1])
    const web = await w.igor('web')
    await web.cycle({ provision: async () => full() })
    await web.cycle({ provision: async () => full() })
    const { runs } = await (await w.igor('docs')).cycle({ provision: async () => full() })
    expect(runs[0]?.outcome).toBe('refused')
    expect(deferred()).toEqual({})
  })

  // @scenario work-claiming: A hand-back that cannot be posted defers nothing
  it('defers nothing where the post did not land, and tries again at the next failure', async () => {
    const w = world([1])
    const igor = await w.igor()
    await igor.cycle({ provision: async () => full() })
    await igor.cycle({ provision: async () => full() })
    const unposted = await igor.cycle({
      provision: async () => full(),
      report: async (body) => { if (body.includes(STOPPED)) await answered(403)() },
    })
    expect(unposted.runs[0]?.outcome).toBe('refused')
    expect(deferred()).toEqual({})

    wait(60)
    const next = await igor.cycle({ provision: async () => full() })
    expect(next.runs[0]?.outcome).toBe('handed-off')
    expect(w.postsOn(1).at(-1)).toContain('It has failed 4 times in a row')
    expect(deferred()).toHaveProperty([id(1)])
  })

  // @scenario work-claiming: A claim that cannot be verified a third time
  // The tracker accepts each of three claims, and then refuses the call that verifies it.
  it('hands back at a third failed claim, and keeps the tracker\'s error off the item', async () => {
    const w = world([1])
    const igor = await w.igor()
    const verify = answered(404, 'Not Found')
    await igor.cycle({ verify })
    expect(w.postsOn(1).at(-1)).toContain('could not finish taking this and has released it')
    await igor.cycle({ verify })
    const { runs } = await igor.cycle({ verify })
    expect(runs[0]?.outcome).toBe('handed-off')
    expect(w.released).toHaveLength(3)
    expect(w.postsOn(1).at(-1)).toContain('it could not claim this item. It has failed 3 times in a row')
    expect(w.postsOn(1).at(-1)).toContain('To have it try again, reply here, edit the item, or add the `igor:web` label.')
    expect(w.postsOn(1).join()).not.toContain('404')
    expect(deferred()).toHaveProperty([id(1)])
  })

  it('leaves an item a person handed over by label alone too, once it is handed back', async () => {
    const w = world([1])
    const igor = await w.igor()
    for (let i = 0; i < 3; i++) {
      w.labelled.add(1)
      await igor.cycle({ provision: async () => full() })
    }
    expect(w.postsOn(1).at(-1)).toContain(STOPPED)
    wait(60)
    expect((await igor.cycle()).runs).toEqual([])
    w.labelled.add(1)
    expect((await igor.cycle()).runs.map((run) => run.outcome)).toEqual(['produced'])
  })

  it('leaves it alone where the label could not be taken off either', async () => {
    const w = world([1])
    const igor = await w.igor()
    w.labelled.add(1)
    const release = w.deps.tracker.release
    w.deps.tracker.release = async () => false
    expect((await igor.cycle({ changes: async () => [] })).runs.map((run) => run.outcome)).toEqual(['handed-off'])
    w.deps.tracker.release = release
    // The Igor's claim message answered the hand-over, so only the role's own query finds the item.
    w.deps.tracker.directed = async () => []
    expect((await igor.cycle()).runs).toEqual([])
  })

  it('leaves its own pull request alone too, where the issue keeps the label a person added', async () => {
    const w = world([1])
    w.labelled.add(1)
    w.inFlight.set(1, {
      ref: '#9', url: 'u', branch: 'igor/web/1-issue', base: 'main', state: 'open', author: 'igor-bot', mergeable: 'conflicting',
    } as unknown as Candidate['inFlight'])
    const igor = await w.igor()
    const over: Partial<Surroundings> = { caughtUp: { outcome: 'conflict' }, merge: async () => full() }
    const outcomes: (string | undefined)[] = []
    for (let i = 0; i < 3; i++) outcomes.push((await igor.cycle(over)).runs[0]?.outcome)
    expect(outcomes).toEqual(['refused', 'refused', 'handed-off'])
    expect([...w.labelled]).toEqual([1])
    wait(60)
    expect((await igor.cycle(over)).runs).toEqual([])
  })

  it.each([['clone', {}], ['claim', { verifyClaim: answered(404) }]])('tells the person who added the label to add it again, after a failed %s', async (_name, over) => {
    const w = world([1])
    const failed = async () => ({ recorded: true, inARow: 3 })
    const run = await runItem(
      { ...w.deps, tracker: { ...w.deps.tracker, ...over }, trees: { name: 'full', provision: async () => full() } },
      w.candidates()[0]!, roleOf('web'), 'igor-bot', { claim: { directed: true }, failed },
    )
    expect(run.outcome).toBe('handed-off')
    expect(w.postsOn(1).at(-1)).toContain(
      'so it has stopped retrying. To have it try again, add the `igor:web` label again.',
    )
  })
})

describe('which runs are failed runs, and which of those count', () => {
  // @scenario work-claiming: A claim that the tracker does not record
  it('counts a claim the tracker accepted and did not record', async () => {
    const w = world([1])
    await (await w.igor()).cycle({ claim: async () => false })
    expect(failedRows().map((r) => [r.item, r.role, r.seat])).toEqual([[id(1), 'web', 'fleet']])
  })

  // @scenario work-claiming: A worker that found nothing to do is no failure
  it('does not count a worker that found nothing to do', async () => {
    const w = world([1])
    const { runs } = await (await w.igor()).cycle({ changes: async () => [] })
    expect(runs[0]?.outcome).toBe('handed-off')
    expect(rows().map((r) => [r.failed, r.deferred])).toEqual([[undefined, true]])
  })

  // @scenario work-claiming: A tracker that does not answer
  it.each([
    ['a 503', 503, 'Service Unavailable'],
    ['a 408', 408, 'Request Timeout'],
    ['a 429', 429, 'Too Many Requests'],
    ['a 403 for a rate limit', 403, 'API rate limit exceeded'],
  ])('does not count %s', async (_name, status, message) => {
    const w = world([1])
    const igor = await w.igor()
    for (let i = 0; i < 3; i++) {
      const { runs } = await igor.cycle({ claim: answered(status, message) })
      expect(runs[0]).toMatchObject({ outcome: 'refused', surfaceFailed: true })
    }
    expect(failedRows()).toEqual([])
    expect(deferred()).toEqual({})
  })

  // @scenario work-claiming: A refused call counts
  it.each([
    ['a 404', answered(404, 'Not Found')],
    ['a 403 that is no rate limit', answered(403, 'Resource not accessible by integration')],
    ['a claim it did not record', async () => false],
  ])('counts %s', async (_name, claim) => {
    const w = world([1])
    const igor = await w.igor()
    const outcomes = []
    for (let i = 0; i < 3; i++) outcomes.push((await igor.cycle({ claim })).runs[0]?.outcome)
    expect(outcomes).toEqual(['refused', 'refused', 'handed-off'])
    expect(w.postsOn(1).filter((p) => p.includes(STOPPED))).toHaveLength(1)
  })

  // @scenario work-claiming: A fault in the Igor's own setup
  it('does not count a seat whose token is unset', async () => {
    const w = world([1])
    const igor = await w.igor()
    for (let i = 0; i < 3; i++) {
      // Unset only once the run has claimed, because triage draws on the same seat.
      process.env['IGOR_TEST_SEAT'] = 'token'
      await igor.cycle({ claim: async () => { delete process.env['IGOR_TEST_SEAT']; return true } })
    }
    expect(rows().filter((r) => r.kind === undefined).map((r) => r.cures)).toEqual(
      Array.from({ length: 3 }, () => ['seat:fleet:token']),
    )
    expect(failedRows()).toEqual([])
    expect(w.posts.some((p) => p.body.includes(STOPPED))).toBe(false)
  })

  // @scenario work-claiming: A run that was stopped
  it.each<[string, Partial<Surroundings>]>([
    ['a person stopped', { verify: async () => ({ status: 'stopped', by: 'alice' }) }],
    ['another Igor won', { verify: async () => ({ status: 'lost', by: 'igor-docs' }) }],
    ['the budget ended', {
      worker: async () => { throw new ExecutionError('out', { is_error: true, api_error_status: 429 }) },
    }],
  ])('does not count a run that %s', async (_name, over) => {
    const w = world([1])
    const igor = await w.igor()
    for (let i = 0; i < 3; i++) await igor.cycle(over)
    expect(w.posts.length + w.released.length).toBeGreaterThan(0)
    expect(failedRows()).toEqual([])
    expect(w.posts.some((p) => p.body.includes(STOPPED))).toBe(false)
  })

  // @scenario work-claiming: A run that was stopped
  it('does not count a run that a condition or a shutdown stopped', async () => {
    const w = world([1])
    const { wiring } = await w.igor()
    const condition = {
      key: 'role:web:commands', scope: { kind: 'role' as const, name: 'web' }, count: 3, first: '', last: '', state: 'open' as const,
    }
    const run = await runItem(w.deps, w.candidates()[0]!, roleOf('web'), 'igor-bot', {
      ...wiring, budget: { exhausted: () => true, condition },
    })
    expect(run.outcome).toBe('refused')
    let stop = (): void => {}
    const until = new Promise<void>((resolve) => { stop = resolve })
    const summary = await serve(w.deps, roleOf('web'), 'igor-bot', {
      ...wiring, maxCycles: 1, sinceDays: 30, until,
      triage: async (found) => {
        stop()
        return {
          results: found.map((candidate) => ({ candidate, verdict: { outcome: 'proceed', stage: 'model', reason: '' } })),
          costUsd: 0, costUnreported: 0, failures: [],
        }
      },
    })
    expect(summary.worked).toBe(0)
    expect(failedRows()).toEqual([])
  })

  // @scenario work-claiming: A run that was stopped
  it('does not count a run that failed once the process was asked to stop', async () => {
    // A terminal's Ctrl-C reaches the clone as well as the Igor, and the code host answers, so
    // nothing in the clone's own error tells it from a broken repository.
    const w = world([1])
    let stop = (): void => {}
    const until = new Promise<void>((resolve) => { stop = resolve })
    const { runs } = await (await w.igor()).cycle({ provision: async () => { stop(); full() } }, until)
    expect(runs[0]?.outcome).toBe('refused')
    expect(w.released).toEqual([id(1)])
    expect(failedRows()).toEqual([])
  })

  // @scenario work-claiming: A failure whose message names the tracker
  it('counts an error in the working tree that quotes a 503', async () => {
    const w = world([1])
    const { runs } = await (await w.igor()).cycle({
      provision: async () => { throw Object.assign(new Error('post-checkout: gh: HTTP 503 from api.github.com'), { status: 503 }) },
    })
    expect(runs[0]?.surfaceFailed).toBe(false)
    expect(failedRows()).toHaveLength(1)
  })
})

describe('a clone or a fetch that failed', () => {
  const down = (): never => { throw new TreeError('git clone: 503', { unanswered: true }) }

  // @scenario work-claiming: A clone during an outage of the code host
  it('does not count while the code host gives no answer, and ends the cycle at the second', async () => {
    const w = world([1, 2, 3])
    const { runs, failures } = await (await w.igor()).cycle({ provision: async () => down() })
    expect(runs.map((r) => [r.outcome, r.surfaceFailed])).toEqual([['refused', true], ['refused', true]])
    expect(failures).toBe(1)
    expect(failedRows()).toEqual([])
  })

  // @scenario work-claiming: A clone during an outage of the code host
  // The scenario also covers the fetch of a base branch, which is what fails here.
  it('treats the fetch of a base branch the same way, and does not leave the item waiting', async () => {
    const w = world([1])
    w.inFlight.set(1, {
      ref: '#9', url: 'u', branch: 'igor/web/1-issue', base: 'main', state: 'open', author: 'igor-bot', mergeable: 'conflicting',
    } as unknown as Candidate['inFlight'])
    const { runs } = await (await w.igor()).cycle({ caughtUp: { outcome: 'conflict' }, merge: async () => down() })
    expect(runs).toMatchObject([{ outcome: 'refused', surfaceFailed: true }])
    expect(failedRows()).toEqual([])
    expect(deferred()).toEqual({})
  })

  it('counts a base branch that could not be fetched or merged while the code host answers', async () => {
    const w = world([1])
    w.inFlight.set(1, {
      ref: '#9', url: 'u', branch: 'igor/web/1-issue', base: 'main', state: 'open', author: 'igor-bot', mergeable: 'conflicting',
    } as unknown as Candidate['inFlight'])
    const igor = await w.igor()
    const over: Partial<Surroundings> = { caughtUp: { outcome: 'conflict' }, merge: async () => full() }
    const first = await igor.cycle(over)
    expect(first.runs).toMatchObject([{ outcome: 'refused', surfaceFailed: false }])
    expect(first.runs[0]?.reason).toContain('could not merge main into igor/web/1-issue')
    expect(failedRows()).toHaveLength(1)
    expect(deferred()).toEqual({})
    await igor.cycle(over)
    expect((await igor.cycle(over)).runs).toMatchObject([{ outcome: 'handed-off' }])
    expect(deferred()).toHaveProperty([id(1)])
  })

  // @scenario work-claiming: A clone that fails while the code host answers
  it('counts while the code host answers, and the cycle goes on', async () => {
    const w = world([1, 2, 3])
    const { runs, failures } = await (await w.igor()).cycle({ provision: async (item) => { if (item !== id(3)) full() } })
    expect(runs.map((r) => r.outcome)).toEqual(['refused', 'refused', 'produced'])
    expect(failures).toBe(0)
    expect(failedRows()).toHaveLength(2)
  })
})

describe('what starts the count again', () => {
  const twice = async (igor: Awaited<ReturnType<ReturnType<typeof world>['igor']>>) => {
    await igor.cycle({ provision: async () => full() })
    await igor.cycle({ provision: async () => full() })
  }

  // @scenario work-claiming: A run that published
  it('a run that published', async () => {
    const w = world([1])
    const igor = await w.igor()
    await twice(igor)
    expect((await igor.cycle()).runs[0]?.outcome).toBe('produced')
    expect((await igor.cycle({ provision: async () => full() })).runs[0]?.outcome).toBe('refused')
    expect(deferred()).toEqual({})
  })

  // @scenario work-claiming: A worker that found nothing to do
  it('a hand-back for another reason', async () => {
    const w = world([1])
    const igor = await w.igor()
    await twice(igor)
    await igor.cycle({ changes: async () => [] })
    w.answer(1)
    expect((await igor.cycle({ provision: async () => full() })).runs[0]?.outcome).toBe('refused')
  })

  // @scenario work-claiming: A run that does not count comes between
  it('not a run that does not count', async () => {
    const w = world([1])
    const igor = await w.igor()
    await twice(igor)
    await igor.cycle({ claim: answered(503) })
    expect((await igor.cycle({ provision: async () => full() })).runs[0]?.outcome).toBe('handed-off')
  })

  // @scenario work-claiming: A person's answer cured nothing
  it('not a person\'s answer', async () => {
    const w = world([1])
    const igor = await w.igor()
    await twice(igor)
    await igor.cycle({ provision: async () => full() })
    wait(60)
    w.answer(1)
    expect((await igor.cycle({ provision: async () => full() })).runs[0]?.outcome).toBe('handed-off')
    expect(w.postsOn(1).at(-1)).toContain('It has failed 4 times in a row')
  })
})

describe('the count comes from the execution log', () => {
  // @scenario work-claiming: The count survives a restart
  it('survives a restart', async () => {
    const w = world([1])
    for (const outcome of ['refused', 'refused', 'handed-off']) {
      forgetSettledPartitions()
      expect((await (await w.igor()).cycle({ provision: async () => full() })).runs[0]?.outcome).toBe(outcome)
    }
  })

  // @scenario work-claiming: A row written twice counts once
  it('counts a row written twice once, for the item and for the role\'s pause', async () => {
    const w = world([1])
    const igor = await w.igor()
    await igor.cycle({ provision: async () => full() })
    for (const [path, text] of branch.files) if (path.startsWith('executions/')) branch.files.set(path, text + text)
    expect(failedRows()).toHaveLength(2)
    expect((await igor.cycle({ provision: async () => full() })).runs[0]?.outcome).toBe('refused')
    expect(failedRows()).toHaveLength(3)
    expect(await igor.wiring.stopped()).toBeUndefined()
  })

  it('keeps the time a run ended on a row that lands later, which is what its cost is charged by', async () => {
    const w = world([1])
    const igor = await w.igor()
    const ended = new Date(Date.now()).toISOString()
    await igor.cycle({
      worker: async () => { branch.writable = false; return { result: 'Fixed it.', total_cost_usd: 0.02 } },
    })
    branch.writable = true
    await igor.cycle({ provision: async () => full() })
    expect(rows().map((r) => [r.at, r.costUsd])).toEqual([[ended, 0.02], [expect.not.stringMatching(ended), undefined]])
  })

  // @scenario work-claiming: Rows written late
  it('puts failures whose rows landed later before a run that published after them', async () => {
    const w = world([1])
    const igor = await w.igor()
    branch.writable = false
    await igor.cycle({ provision: async () => full() })
    await igor.cycle({ provision: async () => full() })
    branch.writable = true
    expect((await (await w.igor()).cycle()).runs[0]?.outcome).toBe('produced')
    expect((await igor.cycle({ provision: async () => full() })).runs[0]?.outcome).toBe('refused')
    expect(failedRows()).toHaveLength(3)
    await igor.cycle({ provision: async () => full() })
    expect((await igor.cycle({ provision: async () => full() })).runs[0]?.outcome).toBe('handed-off')
  })

  it('passes over a run that handed nothing back deferred, and a failed run that did', () => {
    const row = (over: Partial<SpendRecord>): SpendRecord =>
      ({ at: new Date(START).toISOString(), item: id(1), role: 'web', ...over })
    const failed = row({ failed: true })
    expect(failedInARow([failed, failed, row({ deferred: false }), failed], id(1), 'web')).toBe(3)
    expect(failedInARow([failed, failed, row({ failed: true, deferred: true }), failed], id(1), 'web')).toBe(4)
  })

  it('compares times only for a row that landed late, since Igors have different clocks', () => {
    const row = (minute: number, over: Partial<SpendRecord>): SpendRecord =>
      ({ at: new Date(START + minute * 60_000).toISOString(), item: id(1), role: 'web', ...over })
    const published = row(10, { artifact: '#9' as never })
    const count = (...after: SpendRecord[]) => failedInARow([published, ...after], id(1), 'web')
    expect(count(row(5, { failed: true }))).toBe(1)
    expect(count(row(5, { failed: true, late: true }))).toBe(0)
    expect(count(row(15, { failed: true, late: true }))).toBe(1)
    // The published row is the late one: it ends the count only for the failures its run followed.
    const failures = [row(5, { failed: true }), row(20, { failed: true }), row(30, { failed: true })]
    expect(failedInARow([...failures, { ...published, late: true }, row(40, { failed: true })], id(1), 'web')).toBe(3)
  })

  it('counts failures whose rows landed later', async () => {
    const w = world([1])
    const igor = await w.igor()
    branch.writable = false
    await igor.cycle({ provision: async () => full() })
    await igor.cycle({ provision: async () => full() })
    branch.writable = true
    expect((await igor.cycle({ provision: async () => full() })).runs[0]?.outcome).toBe('handed-off')
  })

  // @scenario work-claiming: A row holds no error text
  it('holds no error text', async () => {
    const w = world([1])
    await (await w.igor()).cycle({
      provision: async () => { throw new TreeError('git clone: Remote branch secret-launch not found') },
    })
    expect(failedRows()).toHaveLength(1)
    expect([...branch.files.values()].join()).not.toContain('secret-launch')
  })

  // @scenario work-claiming: A day of the log cannot be read
  it('hands nothing back while a day of the log cannot be read', async () => {
    const w = world([1])
    const igor = await w.igor()
    await igor.cycle({ provision: async () => full() })
    await igor.cycle({ provision: async () => full() })
    const before = failedRows().length
    branch.files.set('executions/2029-12-31.ndjson', '{"at":"2029-12-31T00:00:00.000Z"}\n')
    branch.unreadable.add('executions/2029-12-31.ndjson')
    expect((await igor.cycle({ provision: async () => full() })).runs[0]?.outcome).toBe('refused')
    expect(failedRows()).toHaveLength(before + 1)
    expect(deferred()).toEqual({})
    expect(w.warnings.join()).toContain(`could not count the failed runs of ${id(1)} in a row`)
  })

  // @scenario work-claiming: The row of a run that published did not land
  it.each([['lands later', true], ['never lands', false]])(
    'hands nothing back after a published run whose row %s',
    async (_name, lands) => {
      const w = world([1])
      const igor = await w.igor()
      await igor.cycle({ provision: async () => full() })
      await igor.cycle({ provision: async () => full() })
      const publishing = igor.cycle({
        worker: async () => { branch.writable = false; return { result: 'Fixed it.', total_cost_usd: 0.02 } },
      })
      expect((await publishing).runs[0]?.outcome).toBe('produced')
      expect(rows()).toHaveLength(2)

      branch.writable = lands
      expect((await igor.cycle({ provision: async () => full() })).runs[0]?.outcome).toBe('refused')
      expect(w.posts.some((p) => p.body.includes(STOPPED))).toBe(false)
      expect(rows().map((r) => r.artifact)).toEqual(
        lands ? [undefined, undefined, '#9', undefined] : [undefined, undefined],
      )
    },
  )
})

describe('what the wiring answers of a run row', () => {
  const ended = (over: object) => ({
    outcome: 'failed', changed: [], refusals: [], transcript: '', costUsd: 0.01, reason: 'x', ...over,
  }) as unknown as ExecutionResult
  const run = (id: string, cures: string[] = []) => ({ run: id, outcome: 'handed-off' as const, cures })

  it('counts nothing while a read does not show the newest rows', async () => {
    const w = world([1])
    const { wiring } = await w.igor()
    const item = w.candidates()[0]!
    for (const id of ['1', '2', '3']) await wiring.failed(item, id, 'fleet')
    const [path, text] = [...branch.files].find(([file]) => file.startsWith('executions/'))!
    await wiring.record(item, ended({ outcome: 'produced', artifact: { ref: '#9' } }), 'fleet', run('4'))
    // GitHub goes on answering with the file as it stood before the last two writes.
    vi.spyOn(branch.files, 'set').mockImplementation(() => Map.prototype.set.call(branch.files, path, text) as typeof branch.files)
    expect(await wiring.failed(item, '5', 'fleet')).toEqual({ recorded: true })
    expect(w.warnings.join()).toContain('the log does not show its row yet')
  })

  it('counts runs whose model steps have rows too, and lets them pause nothing but their item', async () => {
    const w = world([1])
    const { wiring } = await w.igor()
    const item = w.candidates()[0]!
    const counted: (number | undefined)[] = []
    for (const id of ['1', '2', '3']) {
      for (const step of [1, 2]) await wiring.record(item, ended({ outcome: 'produced' }), 'fleet', { ...run(`${id}/${step}`), outcome: 'refused' })
      counted.push((await wiring.failed(item, id, 'fleet', true)).inARow)
    }
    expect(counted).toEqual([1, 2, 3])
    expect([rows().length, failedRows().map((r) => r.cures)]).toEqual([9, [undefined, undefined, undefined]])
    expect(await wiring.stopped()).toBeUndefined()
  })

  it('says so where the row could not be written', async () => {
    const w = world([1])
    const { wiring } = await w.igor()
    branch.writable = false
    expect(await wiring.failed(w.candidates()[0]!, '1', 'fleet')).toEqual({ recorded: false })
    expect(w.warnings.join()).toContain('its row could not be written')
  })

  it('reads the log only once a run still being recorded is in it', async () => {
    const w = world([1])
    const { wiring } = await w.igor()
    const item = w.candidates()[0]!
    const cures = ['role:web:commands']
    for (const id of ['1', '2']) await wiring.record(item, ended({ cures }), 'fleet', run(id, cures))
    // Its refusal envelope is written before its row is, so the row is some way off.
    void wiring.record(item, ended({ outcome: 'budget', cures, limitEnvelope: { result: 'usage limit' } }), 'fleet', run('3', cures))
    expect((await wiring.stopped())?.key).toBe('role:web:commands')
  })
})

describe('failed runs in a row pause their role', () => {
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

  // @scenario stuck-conditions: A full disk pauses the role
  // @scenario stuck-conditions: A fault that lasts makes the role try less often
  it('after three, and tries one item after each longer wait', async () => {
    const w = world(all)
    const igor = await w.igor()
    const first = await igor.cycle({ provision: async () => full() })
    expect(first.runs).toHaveLength(3)
    expect(deferred()).toEqual({})
    // Ten minutes have passed since, and the first wait is fifteen.
    expect((await igor.wiring.stopped())?.key).toBe('role:web:runs')
    expect((await igor.cycle()).runs).toEqual([])

    const probe = await igor.cycle({ provision: async () => full() })
    expect(probe.runs).toHaveLength(1)
    expect(failedRows().filter((r) => r.item === probe.runs[0]?.item)).toHaveLength(2)
    // The second wait is thirty minutes.
    wait(15)
    expect((await igor.cycle()).runs).toEqual([])
    const after = await igor.cycle()
    expect(after.runs.length).toBeGreaterThan(1)
  })

  // @scenario stuck-conditions: One item's broken clone does not pause the role
  it('not for one item among others that work', async () => {
    const w = world([1, 2])
    const igor = await w.igor()
    const outcomes: (string | undefined)[] = []
    for (let i = 0; i < 3; i++) {
      const { runs } = await igor.cycle({ provision: async (item) => { if (item === id(1)) full() } })
      outcomes.push(runs.find((r) => r.item === id(1))?.outcome)
      expect(runs).toHaveLength(2)
    }
    expect(outcomes).toEqual(['refused', 'refused', 'handed-off'])
    expect(await igor.wiring.stopped()).toBeUndefined()
  })

  // @scenario stuck-conditions: An item alone in its cycles
  it('for an item alone in its cycles, until the next item\'s run does its work', async () => {
    const items = [1]
    const w = world(items)
    const igor = await w.igor()
    for (let i = 0; i < 3; i++) await igor.cycle({ provision: async () => full() })
    expect(deferred()).toHaveProperty([id(1)])
    expect((await igor.wiring.stopped())?.key).toBe('role:web:runs')
    wait(10)
    items.push(2)
    expect((await igor.cycle()).runs).toMatchObject([{ item: id(2), outcome: 'produced' }])
    expect(await igor.wiring.stopped()).toBeUndefined()
    expect(rows().some((r) => r.kind === 'probe' && r.void !== true && r.key === 'role:web:runs')).toBe(true)
  })

  it('though the row of an earlier run that worked landed late', async () => {
    const items = [1]
    const w = world(items)
    const igor = await w.igor()
    await igor.cycle({
      worker: async () => { branch.writable = false; return { result: 'Fixed it.', total_cost_usd: 0.02 } },
    })
    branch.writable = true
    items.splice(0, 1, 2, 3, 4)
    await igor.cycle({ provision: async () => full() })
    items.splice(0, 3, 1, 5, 6)
    wait(10)
    expect((await igor.cycle({ provision: async () => full() })).runs).toHaveLength(1)
  })

  // @scenario stuck-conditions: A success written late
  it('though another Igor\'s earlier success is written late', async () => {
    const one = await world([1]).igor()
    branch.refuse = 1
    await one.cycle()
    expect(rows()).toEqual([])
    await (await world([2, 3, 4]).igor()).cycle({ provision: async () => full() })
    expect((await one.wiring.stopped())?.key).toBe('role:web:runs')
    expect(rows().at(-1)).toMatchObject({ late: true, item: id(1) })
  })

  it('though another Igor whose clock is ahead had a success before', async () => {
    wait(30)
    await (await world([1]).igor()).cycle()
    wait(-35)
    const igor = await world([2, 3, 4]).igor()
    expect((await igor.cycle({ provision: async () => full() })).runs).toHaveLength(3)
    expect((await igor.wiring.stopped())?.key).toBe('role:web:runs')
  })

  it('until a probe works, though another write got in the way of its row', async () => {
    const w = world([1, 2, 3])
    const igor = await w.igor()
    await igor.cycle({ provision: async () => full() })
    wait(10)
    branch.refuse = 1
    expect((await igor.cycle()).runs.map((run) => run.outcome)).toContain('produced')
    expect(await igor.wiring.stopped()).toBeUndefined()
  })

  // @scenario stuck-conditions: A failure written late, during a probe
  it('and stays paused while a probe runs, whatever rows another Igor could not write', async () => {
    const one = await world([1]).igor()
    branch.writable = false
    await one.cycle({ provision: async () => full() })
    branch.writable = true
    await (await world([2, 3, 4]).igor()).cycle({ provision: async () => full() })
    wait(10)
    const during: boolean[] = []
    await (await world([1]).igor()).cycle({
      worker: async () => {
        during.push((await one.wiring.gate()).exhausted())
        return { result: 'Fixed it.', total_cost_usd: 0.02 }
      },
    })
    expect(during).toEqual([true])
  })

  it('without voiding a probe whose run failed', async () => {
    const w = world([1, 2, 3])
    const igor = await w.igor()
    await igor.cycle({ provision: async () => full() })
    wait(10)
    await igor.cycle({ provision: async () => full() })
    expect(rows().filter((r) => r.kind === 'probe').map((r) => r.void)).toEqual([undefined])
  })

  // @scenario stuck-conditions: A call that got no answer pauses nothing
  it('not for calls that got no answer', async () => {
    const w = world([1, 2, 3])
    const igor = await w.igor()
    await igor.cycle({ claim: answered(503) })
    await igor.cycle({ claim: answered(503) })
    expect(rows()).toEqual([])
    expect(await igor.wiring.stopped()).toBeUndefined()
  })

  // @scenario stuck-conditions: Refused claims that post nothing
  it('for refused claims that post nothing', async () => {
    const w = world([1, 2, 3, 4])
    const igor = await w.igor()
    const { runs } = await igor.cycle({ claim: answered(403, 'Resource not accessible by integration') })
    expect(runs).toHaveLength(3)
    expect(w.posts).toEqual([])
    const stop = await igor.wiring.stopped()
    expect(stop?.key).toBe('role:web:runs')
  })

  // @scenario stuck-conditions: Another role on the same machine
  it('and no other role', async () => {
    const w = world(all)
    const web = await w.igor('web')
    const docs = await w.igor('docs')
    await web.cycle({ provision: async () => full() })
    expect((await web.wiring.stopped())?.scope.name).toBe('web')
    expect(await docs.wiring.stopped()).toBeUndefined()
    await docs.cycle({ provision: async () => full() })
    expect((await docs.wiring.stopped())?.key).toBe('role:docs:runs')
  })
})
