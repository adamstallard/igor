import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, ClaimVerdict, Comment, HolderSetting, Tracker } from '../src/adapter.js'
import { CATCH_UP_MARKER, CLAIM_MARKER, RECEIPT_MARKER, stillHeld } from '../src/claiming.js'
import { describeCondition, stops } from '../src/conditions.js'
import { sourceKey } from '../src/discovery.js'
import { mismatchHandoff } from '../src/handoff.js'
import type { CycleOptions, CycleReport } from '../src/loop.js'
import type { Role } from '../src/role.js'
import type { ServeOptions } from '../src/serve.js'
import type { Visibility } from '../src/visibility.js'
import { stubGuard } from './support/guard.js'
import { stringifyRedacted } from '../src/redact.js'
import type { SpendRecord } from '../src/budget.js'

/** The state branch, in memory: what each file holds, and every row appended. */
const stored = new Map<string, unknown>()
const appended: { path: string; row: Record<string, any> }[] = []
vi.mock('../src/state.js', async (a) => ({
  ...(await a<object>()),
  readState: async (_repo: string, path: string) => stored.get(path),
  writeState: async (_repo: string, path: string, value: unknown) => {
    stored.set(path, value)
    return true
  },
  appendRecord: async (_repo: string, path: string, row: Record<string, unknown>) => {
    appended.push({ path, row })
  },
}))

const { planCycle } = await import('../src/loop.js')
const { serve } = await import('../src/serve.js')

const ME = 'igor-web[bot]'
const LABEL = 'igor:web'
const HOUR = 60 * 60_000
const ago = (ms: number): string => new Date(Date.now() - ms).toISOString()
const notFound = Object.assign(new Error('Not Found (HTTP 404)'), { status: 404 })
const refused = Object.assign(new Error('Resource not accessible by integration (HTTP 403)'), { status: 403 })
const outage = Object.assign(new Error('Bad gateway (HTTP 502)'), { status: 502 })

/** One issue as GitHub holds it. */
interface Issue {
  item: Candidate
  /** Who set this Igor's label, and when, or nothing where it is off. */
  set?: HolderSetting
  /** When this Igor last took its label off. */
  releasedAt?: string
  comments: Comment[]
}

const issue = (id: string, over: Partial<Candidate> = {}): Issue => {
  const [repo, native] = id.split('#') as [string, string]
  return {
    item: {
      id: `github:${id}`, tracker: 'github', repo, native, url: `https://github.com/${id}`, title: 'Payroll leaks', body: 'secret words',
      author: 'reporter', state: 'open', labels: [], assignees: [], holders: [], paths: [], createdAt: ago(HOUR), updatedAt: ago(HOUR),
      ageDays: 0, idleDays: 0, ...over,
    } as Candidate,
    comments: [],
  }
}

/** Puts this Igor's label on an issue. */
function label(on: Issue, by: string, at = ago(HOUR / 2)): Issue {
  on.set = { self: by === ME, by, at }
  on.item.holders = [...on.item.holders.filter((h) => h !== LABEL), LABEL]
  return on
}

const comment = (author: string, body: string, at = ago(HOUR / 4)): Comment =>
  ({ author, body, at, accounts: { named: new Map() } }) as unknown as Comment

/** A tracker over `issues`, whose source queries return those named in `returned`. */
function world(issues: Issue[], returned = issues.map((i) => i.item.id)) {
  const find = (c: Candidate): Issue => issues.find((i) => i.item.id === c.id)!
  const said: { on: string; body: string }[] = []
  const fail: { report?: Error; release?: Error } = {}
  const tracker = {
    name: 'github',
    nativeHolderField: true,
    holder: LABEL,
    holderField: { holds: 'list', distinctFromAssignee: true },
    search: async () => issues.filter((i) => returned.includes(i.item.id)).map((i) => ({ ...i.item })),
    directed: async (repo: string) => issues.filter((i) => i.item.repo === repo && i.set !== undefined).map((i) => ({ ...i.item })),
    holderSetBy: async (c: Candidate) => {
      const { set, releasedAt } = find(c)
      return set === undefined || releasedAt === undefined ? set : { ...set, releasedAt }
    },
    commentsSince: async (c: Candidate, since: string) => find(c).comments.filter((m) => m.at >= since),
    report: async (c: Candidate, body: string) => {
      if (fail.report !== undefined) throw fail.report
      said.push({ on: c.id, body })
      find(c).comments.push(comment(ME, body, new Date().toISOString()))
      return 'url'
    },
    claim: async (c: Candidate) => {
      if (find(c).set === undefined) label(find(c), ME, new Date().toISOString())
      return true
    },
    verifyClaim: async (): Promise<ClaimVerdict> => ({ status: 'held' }) as ClaimVerdict,
    release: async (c: Candidate) => {
      if (fail.release !== undefined) throw fail.release
      const on = find(c)
      delete on.set
      on.releasedAt = new Date().toISOString()
      on.item.holders = on.item.holders.filter((h) => h !== LABEL)
      return true
    },
  } as unknown as Tracker
  return { tracker, issues, said, fail }
}

const web: Role = {
  name: 'web', sources: [{ tracker: 'github', repo: 'acme/web', query: 'is:issue' }], lane: {}, instructions: [], reviewers: [],
  allow: ['comment', 'draft-pr'], settleSeconds: 0, cooldownMinutes: 60, pollMinutes: 1,
} as unknown as Role

/** The items each triage call was asked about. */
const asked: string[] = []
const triage = (async (items: Candidate[]) => {
  asked.push(...items.map((c) => c.id))
  return {
    results: items.map((candidate) => ({ candidate, verdict: { outcome: 'skip', reason: 'quotes secret words', stage: 'model' } })),
    failures: [], costUsd: 0, costUnreported: 0,
  }
}) as unknown as NonNullable<CycleOptions['triage']>

type World = ReturnType<typeof world>
type StubGuard = ReturnType<typeof stubGuard>
const trees = { name: 'none', provision: async () => { throw new Error('no tree in this test') } }
const deps = (w: World, guard: StubGuard) => ({ tracker: w.tracker, codeHost: { name: 'github' }, trees, destination: 'acme/lore', guard }) as never

const plan = (w: World, guard: StubGuard, options: CycleOptions = {}, role = web): Promise<CycleReport> =>
  planCycle(deps(w, guard), role, { identity: ME, triage, ...options })

/** Runs the loop, calling `between` with the number of each cycle that ended. */
async function run(
  w: World, guard: StubGuard, cycles = 1, between: (ended: number) => void = () => {}, whileTriaging: () => void = () => {},
): Promise<CycleReport[]> {
  const reports: CycleReport[] = []
  let ended = 0
  await serve(deps(w, guard), web, ME, {
    maxCycles: cycles, loreFor: () => '', gate: async () => ({ exhausted: () => false, reason: 'test' }),
    claim: { wait: async () => {} }, note: async () => {}, sleep: async () => between((ended += 1)),
    triage: (async (...args: Parameters<typeof triage>) => {
      whileTriaging()
      return triage(...args)
    }) as typeof triage,
    onEvent: (e) => { if (e.kind === 'planned') reports.push(e.report) },
  } as ServeOptions)
  return reports
}

const decisions = (): any[] => appended.filter((a) => a.path === 'decisions.ndjson').flatMap((a) => a.row['decisions'])
const open = async (guard: StubGuard): Promise<string[]> => (await guard.conditions()).map((c) => c.key)
const about = (item: string): any[] => decisions().filter((d) => d.item === item)

beforeEach(() => {
  stored.clear()
  appended.length = 0
  asked.length = 0
})

describe('which repositories a cycle works', () => {
  // @scenario visibility-guard: An internal store does not serve a private repository
  // @scenario visibility-guard: An internal store serves an internal repository
  // @scenario visibility-guard: An internal store serves a public repository
  // @scenario visibility-guard: A public store does not serve an internal repository
  // @scenario visibility-guard: A public store serves a public repository
  // @scenario visibility-guard: A private store serves a private repository
  it.each<[Visibility, Visibility, boolean]>([
    ['internal', 'private', false], ['internal', 'internal', true], ['internal', 'public', true],
    ['public', 'internal', false], ['public', 'public', true], ['private', 'private', true],
  ])('a store that is %s and a repository that is %s: worked %s', async (store, repo, worked) => {
    const guard = stubGuard({ 'acme/lore': store, 'acme/web': repo })
    const report = await plan(world([issue('acme/web#1')]), guard)
    expect(asked).toEqual(worked ? ['github:acme/web#1'] : [])
    expect(report.skipped.map((s) => s.stage)).toEqual(worked ? [] : ['visibility'])
    expect(await open(guard)).toEqual(worked ? [] : ['repo:acme/web:visibility'])
  })

  // @scenario visibility-guard: An item from a repository no source names
  // @scenario visibility-guard: A condition on a public state branch names a private repository
  it("goes by the item's repository, not its source's", async () => {
    const guard = stubGuard({ 'acme/payroll': 'private' })
    const w = world([issue('acme/payroll#12'), issue('acme/web#1')])
    const [report] = await run(w, guard)
    expect(asked).toEqual(['github:acme/web#1'])
    expect(w.said).toEqual([])
    expect(guard.rows).toEqual([
      {
        at: expect.any(String), kind: 'check', key: 'repo:acme/payroll:visibility', met: true, role: 'web', source: sourceKey(web.sources[0]!),
        store: 'acme/lore', storeVisibility: 'public', visibility: 'private',
      },
    ])
    expect(report!.mismatched.map((c) => c.key)).toEqual(['repo:acme/payroll:visibility'])
  })

  it('reads the store and each repository once, however many items and conditions name it', async () => {
    const guard = stubGuard({ 'acme/payroll': 'private' })
    const w = world([issue('acme/web#1'), issue('acme/web#2'), label(issue('acme/web#3'), 'adam'), issue('acme/payroll#4')])
    await plan(w, guard)
    guard.reads.length = 0
    await plan(w, guard, { preview: true })
    expect([...guard.reads].sort()).toEqual(['acme/lore', 'acme/payroll', 'acme/web'])
  })

  it('opens one condition for each repository, however many of its items the cycle finds', async () => {
    const guard = stubGuard({ 'acme/payroll': 'private', 'acme/billing': 'private' })
    const w = world([issue('acme/payroll#1'), issue('Acme/Payroll#2'), issue('acme/billing#3')])
    guard.read = async (repo) => (repo === 'acme/lore' ? 'public' : 'private')
    await plan(w, guard)
    w.issues.push(issue('ACME/billing#4'))
    await plan(w, guard)
    expect(guard.rows.map((r) => r.key)).toEqual(['repo:acme/payroll:visibility', 'repo:acme/billing:visibility'])
    expect((await guard.conditions()).map(stops)).toEqual([false, false])
  })

  // @scenario visibility-guard: A store made public while Igor runs
  it('stops working a private repository when the store is made public, and goes on running', async () => {
    const seen: Record<string, Visibility> = { 'acme/lore': 'private', 'acme/web': 'private' }
    const guard = stubGuard(seen)
    const w = world([issue('acme/web#1')])
    const reports = await run(w, guard, 3, (ended) => {
      if (ended !== 1) return
      expect(asked).toEqual(['github:acme/web#1'])
      seen['acme/lore'] = 'public'
      w.issues[0]!.item.updatedAt = new Date().toISOString()
    })
    expect(asked).toEqual(['github:acme/web#1'])
    expect(reports.map((r) => r.skipped.length)).toEqual([0, 1, 0])
    expect(reports[1]!.mismatched.map(describeCondition)[0]).toContain('acme/web is private and the store acme/lore is public')
  })

  // @scenario visibility-guard: A repository made private while Igor runs
  it('stops working a repository when it is made private', async () => {
    const seen: Record<string, Visibility> = {}
    const guard = stubGuard(seen)
    const w = world([issue('acme/web#1')])
    await run(w, guard, 2, () => {
      seen['acme/web'] = 'private'
      w.issues[0]!.item.updatedAt = new Date().toISOString()
    })
    expect(asked).toEqual(['github:acme/web#1'])
    expect(about('github:acme/web#1').map((d) => d.stage)).toEqual(['model', 'visibility'])
  })

  it('does not catch up its own pull request in a less visible repository, or record that each cycle', async () => {
    const inFlight = { ref: 'PR #9', url: 'u', author: ME, mergeable: 'conflicting', branch: 'b', base: 'main' }
    const stale = issue('acme/web#1', { inFlight, updatedAt: ago(400 * HOUR) } as unknown as Partial<Candidate>)
    const report = await plan(world([stale]), stubGuard({ 'acme/web': 'private' }))
    expect(report.toCatchUp).toEqual([])
    expect((await plan(world([stale]), stubGuard({ 'acme/web': outage }))).toCatchUp).toEqual([])
    expect(decisions()).toEqual([])
    expect((await plan(world([stale]), stubGuard())).toCatchUp).toHaveLength(1)
  })
})

describe('a skipped candidate', () => {
  // @scenario visibility-guard: A skipped candidate's record holds no content
  it('is recorded by id, stage and outcome, and nothing is said on it', async () => {
    const w = world([issue('acme/payroll#12')])
    await run(w, stubGuard({ 'acme/payroll': 'private' }))
    expect(decisions()).toEqual([{ item: 'github:acme/payroll#12', stage: 'visibility', outcome: 'skip' }])
    expect(JSON.stringify(appended)).not.toContain('secret')
    expect(w.said).toEqual([])
    expect(w.issues[0]!.set).toBeUndefined()
    expect(appended.map((a) => a.path)).toEqual(['decisions.ndjson'])
  })

  // @scenario visibility-guard: The watermark passes a skipped candidate
  it('is not considered again until somebody updates it', async () => {
    const seen: Record<string, Visibility> = { 'acme/web': 'private' }
    const w = world([issue('acme/web#1')])
    await run(w, stubGuard(seen), 3, (ended) => {
      if (ended === 1) seen['acme/lore'] = 'private'
      if (ended === 2) {
        expect(asked).toEqual([])
        w.issues[0]!.item.updatedAt = new Date().toISOString()
      }
    })
    expect(asked).toEqual(['github:acme/web#1'])
  })
})

describe('letting go of an item this Igor holds in a less visible repository', () => {
  const mismatch = { 'acme/web': 'private', 'acme/payroll': 'private' } as Record<string, Visibility>
  const handedOver = () => label(issue('acme/web#5'), 'adam')

  // @scenario visibility-guard: An item a person handed over
  it('posts the handoff, then takes the label off, and claims nothing', async () => {
    const w = world([handedOver()], [])
    await run(w, stubGuard(mismatch))
    expect(w.said).toEqual([
      {
        on: 'github:acme/web#5',
        body: [
          '**web** released this — `acme/web` is less visible than the repository where **web** keeps its records, so **web** does not work here.',
          '',
          '**Done:** nothing beyond what this item already shows.',
          '**Left:** whatever this item still asks for. Anyone else can pick it up.',
          '',
          'Once `acme/web` is at least as visible as that repository, add the `igor:web` label again to have **web** try again.',
          '',
          '<!-- igor:visibility-mismatch -->',
        ].join('\n'),
      },
    ])
    expect(w.issues[0]!.set).toBeUndefined()
    expect(decisions()).toEqual([{ item: 'github:acme/web#5', stage: 'visibility', outcome: 'skip' }])
    expect(stored.has('deferred.json')).toBe(false)
  })

  // @scenario visibility-guard: A claim left by a process that stopped
  it.each([['a claim message', [CLAIM_MARKER]], ['a catch-up message', [CATCH_UP_MARKER]], ['no message', []]])(
    'lets go of a claim older than any run can be, left with %s',
    async (_what, bodies) => {
      const left = label(issue('acme/web#5'), ME, ago(9 * HOUR))
      left.comments.push(...bodies.map((b) => comment(ME, b, ago(8 * HOUR))))
      const w = world([left])
      await run(w, stubGuard(mismatch))
      expect(w.said).toHaveLength(1)
      expect(w.issues[0]!.set).toBeUndefined()
    },
  )

  it('lets go at once of a claim whose run said how it ended', async () => {
    const left = label(issue('acme/web#5'), ME, ago(HOUR))
    left.comments.push(comment(ME, CLAIM_MARKER, ago(HOUR)), comment(ME, 'released this', ago(HOUR / 2)))
    const w = world([left])
    await run(w, stubGuard(mismatch))
    expect(w.issues[0]!.set).toBeUndefined()
  })

  it('leaves an item a run claimed in the second in which this Igor last let go of it', async () => {
    const second = ago(60_000)
    const claimed = label(issue('acme/web#5'), ME, second)
    claimed.releasedAt = second
    claimed.comments.push(comment(ME, CLAIM_MARKER, second))
    const w = world([claimed])
    await run(w, stubGuard(mismatch))
    expect(w.said).toEqual([])
    expect(claimed.set).toBeDefined()
  })

  it('leaves an item a run is claiming in the second in which the run before it said how it ended', async () => {
    const second = ago(60_000)
    const claimed = label(issue('acme/web#5'), ME, second)
    claimed.releasedAt = second
    claimed.comments.push(comment(ME, 'released this', second))
    const w = world([claimed])
    await run(w, stubGuard(mismatch))
    expect(w.said).toEqual([])
    expect(claimed.set).toBeDefined()
  })

  /** An item that this Igor claimed `hours` ago, within the same clock second in which it had let go of it. */
  const claimedInSecond = (hours: number, ...then: Comment[]): Issue => {
    const second = ago(hours * HOUR)
    const claimed = label(issue('acme/web#5'), ME, second)
    claimed.releasedAt = second
    claimed.comments.push(comment(ME, CLAIM_MARKER, second), ...then)
    return claimed
  }

  it('lets go of such a claim once its run has said how it ended', async () => {
    const left = claimedInSecond(2, comment(ME, 'released this', ago(HOUR)))
    await run(world([left]), stubGuard(mismatch))
    expect(left.set).toBeUndefined()
  })

  it('leaves an item a run claimed again after such a claim, however old the label', async () => {
    const claimed = claimedInSecond(8, comment(ME, 'released this', ago(7.5 * HOUR)), comment(ME, CLAIM_MARKER, ago(HOUR / 2)))
    const w = world([claimed])
    await run(w, stubGuard(mismatch))
    expect(w.said).toEqual([])
    expect(claimed.set).toBeDefined()
  })

  it('lets go of an item handed over again after a run that claimed it and gave it back in one second', async () => {
    const second = ago(HOUR)
    const again = label(issue('acme/web#5'), 'adam', ago(60_000))
    again.releasedAt = second
    again.comments.push(comment(ME, CLAIM_MARKER, second))
    const w = world([again])
    await run(w, stubGuard(mismatch))
    expect(w.said).toHaveLength(1)
    expect(again.set).toBeUndefined()
  })

  it('lets go of a claim whose run ended in the second in which it set the label', async () => {
    const second = ago(HOUR)
    const left = label(issue('acme/web#5'), ME, second)
    left.comments.push(comment(ME, 'released this', second))
    const w = world([left])
    await run(w, stubGuard(mismatch))
    expect(left.set).toBeUndefined()
  })

  it('says nothing on an item whose label came off after the search', async () => {
    const w = world([handedOver()])
    delete w.issues[0]!.set
    w.issues[0]!.comments.push(comment('adam', 'stop', ago(900 * HOUR)))
    w.tracker.directed = async () => [{ ...w.issues[0]!.item }]
    const [report] = await run(w, stubGuard(mismatch))
    expect(w.said).toEqual([])
    expect(report!.failures).toEqual([])
  })

  /** Runs cycles that find an item to let go of, and calls `meanwhile` on it while they triage another item. */
  const during = async (meanwhile: (on: Issue) => void): Promise<World> => {
    const w = world([handedOver(), issue('acme/api#1')])
    const inner = w.tracker.search
    w.tracker.search = async (s) => (await inner(s)).filter((c) => c.repo === 'acme/api')
    await run(w, stubGuard({ 'acme/web': 'private' }), 3, undefined, () => meanwhile(w.issues[0]!))
    return w
  }

  it('answers a stop said while the cycle triaged with its receipt, not the handoff', async () => {
    const w = await during((on) => on.comments.push(comment('adam', 'stop', new Date().toISOString())))
    expect(w.said.map((s) => s.body.includes(RECEIPT_MARKER))).toEqual([true])
    expect(w.issues[0]!.set).toBeUndefined()
  })

  it('says nothing where the label came off while the cycle triaged', async () => {
    expect((await during((on) => delete on.set)).said).toEqual([])
  })

  it("lets go, in the cycle that first finds it, of an item a query returned from another repository", async () => {
    const w = world([label(issue('acme/payroll#12'), 'adam')])
    expect((await plan(w, stubGuard(mismatch), { preview: true })).letGo).toHaveLength(1)
    await run(w, stubGuard(mismatch))
    expect(w.said).toHaveLength(1)
    expect(w.issues[0]!.set).toBeUndefined()
  })

  it.each([CLAIM_MARKER, CATCH_UP_MARKER])('leaves an item to a run under way whose label was taken off and put back: %s', async (marker) => {
    const inFlight = { ref: 'PR #9', url: 'u', author: ME, mergeable: 'conflicting', branch: 'b', base: 'main' }
    const held = label(issue('acme/web#5', marker === CATCH_UP_MARKER ? ({ inFlight } as unknown as Partial<Candidate>) : {}), 'adam', ago(1000))
    held.releasedAt = ago(HOUR)
    held.comments.push(comment(ME, marker, ago(60_000)))
    const w = world([held])
    await run(w, stubGuard(mismatch))
    expect(w.said).toEqual([])
  })

  it('leaves an item just claimed, though an earlier run left its claim message there', async () => {
    const claimed = label(issue('acme/web#5'), ME, ago(1000))
    claimed.comments.push(comment(ME, CLAIM_MARKER, ago(3 * HOUR)))
    claimed.releasedAt = ago(2 * HOUR)
    const w = world([claimed])
    await run(w, stubGuard(mismatch))
    expect(w.said).toEqual([])
    expect(claimed.set).toBeDefined()
  })

  // @scenario visibility-guard: The item is claimed again after its handoff
  it('posts the handoff again where a claim followed the first and the label stayed on', async () => {
    const left = label(issue('acme/web#5'), 'adam', ago(5 * HOUR))
    left.comments.push(
      comment(ME, mismatchHandoff(web, left.item, ME), ago(4 * HOUR)), comment(ME, stillHeld(web), ago(4 * HOUR)),
      comment(ME, CLAIM_MARKER, ago(2 * HOUR)), comment(ME, stillHeld(web), ago(HOUR)),
    )
    const w = world([left])
    await run(w, stubGuard(mismatch), 2)
    expect(w.said.map((s) => s.body)).toEqual([mismatchHandoff(web, left.item, ME)])
    expect(left.set).toBeUndefined()
  })

  it('lets go at once of an item handed over again after a run that published and said nothing', async () => {
    const again = label(issue('acme/web#5'), 'adam', ago(60_000))
    again.comments.push(comment(ME, CLAIM_MARKER, ago(3 * HOUR)))
    again.releasedAt = ago(2 * HOUR)
    const w = world([again])
    await run(w, stubGuard(mismatch))
    expect(w.said).toHaveLength(1)
  })

  it('corrects the handoff though an earlier run had said that the label stayed on', async () => {
    const left = label(issue('acme/web#5'), 'adam', ago(HOUR))
    left.comments.push(comment(ME, CLAIM_MARKER, ago(HOUR / 2)), comment(ME, stillHeld(web), ago(HOUR / 3)))
    const w = world([left])
    w.fail.release = outage
    await run(w, stubGuard(mismatch), 2)
    expect(w.said.map((s) => s.body === stillHeld(web))).toEqual([false, true])
  })

  it('posts the handoff where the stop on a claim a dead process left had been lifted', async () => {
    const left = label(issue('acme/web#5'), ME, ago(9 * HOUR))
    left.comments.push(comment('adam', 'stop', ago(8.9 * HOUR)), comment('adam', 'go ahead', ago(8.8 * HOUR)), comment(ME, CLAIM_MARKER, ago(8.7 * HOUR)))
    const w = world([left])
    await run(w, stubGuard(mismatch))
    expect(w.said.map((s) => s.body.includes('igor:visibility-mismatch'))).toEqual([true])
  })

  it('says that the label is still there at the next cycle, where it could not say so at first', async () => {
    const w = world([handedOver()])
    w.fail.release = outage
    const inner = w.tracker.report
    let posts = 0
    w.tracker.report = async (c, body) => {
      posts += 1
      if (posts === 2) throw outage
      return inner(c, body)
    }
    await run(w, stubGuard(mismatch), 3)
    expect(w.said.map((s) => s.body.startsWith('This still carries'))).toEqual([false, true])
  })

  // @scenario visibility-guard: A run is under way on the item
  it.each([
    ["on the Igor's own claim", ME, [CLAIM_MARKER]],
    ["on the Igor's own claim, before its message", ME, []],
    ['on a hand-over', 'adam', [CLAIM_MARKER]],
    ['on a hand-over, with a waiting notice since', 'adam', [CLAIM_MARKER, '<!-- igor:waiting igor:backend -->']],
    ['on its own pull request', 'adam', [CATCH_UP_MARKER]],
  ])('leaves an item alone while a run is under way %s', async (_how, by, bodies) => {
    const held = label(issue('acme/web#5'), by, ago(HOUR))
    held.comments.push(...bodies.map((b) => comment(ME, b)))
    const w = world([held])
    await run(w, stubGuard(mismatch))
    expect(w.said).toEqual([])
    expect(w.issues[0]!.set).toBeDefined()
  })

  // @scenario visibility-guard: A released item handed over after the cure
  it('claims the item when it is handed over again after the cure', async () => {
    const seen: Record<string, Visibility> = { ...mismatch }
    const w = world([handedOver()], [])
    await run(w, stubGuard(seen), 2, () => {
      seen['acme/lore'] = 'private'
      label(w.issues[0]!, 'adam', new Date(Date.now() + 1000).toISOString())
    })
    expect(w.said[1]!.body).toContain(CLAIM_MARKER)
  })

  // @scenario visibility-guard: A preview lets go of nothing
  // @scenario visibility-guard: A preview opens no condition
  it('only reports, in a preview, what it would let go of and skip', async () => {
    const guard = stubGuard(mismatch)
    const w = world([handedOver(), issue('acme/web#6')])
    const report = await plan(w, guard, { preview: true })
    expect(report.letGo.map((c) => c.candidate.id)).toEqual(['github:acme/web#5'])
    expect(report.skipped.map((s) => [s.candidate.native, s.reason])).toEqual([
      ['5', 'acme/web is private and the store acme/lore is public'], ['6', 'acme/web is private and the store acme/lore is public'],
    ])
    expect([w.said, guard.rows, appended]).toEqual([[], [], []])
    expect(w.issues[0]!.set).toBeDefined()
  })

  // @scenario visibility-guard: A private repository and an internal store
  it('names the worked repository and never the store', async () => {
    const w = world([label(issue('acme/payroll#5'), 'adam')])
    w.tracker.directed = async () => [w.issues[0]!.item]
    await run(w, stubGuard({ 'acme/lore': 'internal', 'acme/payroll': 'private' }))
    expect(w.said[0]!.body).toContain('`acme/payroll` is less visible than the repository where **web** keeps its records')
    expect(w.said[0]!.body).not.toContain('acme/lore')
  })

  // @scenario visibility-guard: The label could not be removed
  it('says that a label it could not remove is still there, then only tries the removal again', async () => {
    const w = world([handedOver()])
    w.fail.release = outage
    const cycles: number[] = []
    await run(w, stubGuard(mismatch), 4, (ended) => {
      cycles.push(w.said.length)
      if (ended === 3) delete w.fail.release
    })
    expect(cycles).toEqual([2, 2, 2])
    expect(w.said[1]!.body).toBe('This still carries the `igor:web` label — releasing it did not take. Remove the label to free it.')
    expect(w.said).toHaveLength(2)
    expect(w.issues[0]!.set).toBeUndefined()
  })

  // @scenario visibility-guard: The handoff could not be posted
  // @scenario visibility-guard: An issue the watermark has passed is still let go
  it('keeps the label until the handoff is on the item, however far the watermark has moved', async () => {
    const w = world([handedOver()])
    w.fail.report = outage
    await run(w, stubGuard(mismatch), 2, () => {
      expect(w.issues[0]!.set).toBeDefined()
      const marks = Object.values((stored.get('discovery.json') as { watermarks: Record<string, { lastSeen: string }> }).watermarks)
      expect(marks.map((m) => m.lastSeen)).toEqual([w.issues[0]!.item.updatedAt])
      delete w.fail.report
    })
    expect(w.said).toHaveLength(1)
    expect(w.issues[0]!.set).toBeUndefined()
  })

  // @scenario visibility-guard: The issue is handed over again before the cure
  it('posts the handoff again, once, for each hand-over', async () => {
    const w = world([handedOver()])
    await run(w, stubGuard(mismatch), 3, (ended) => {
      if (ended === 1) label(w.issues[0]!, 'adam', new Date(Date.now() + 1).toISOString())
    })
    expect(w.said.map((s) => s.body.includes('igor:visibility-mismatch'))).toEqual([true, true])
    expect(w.issues[0]!.set).toBeUndefined()
  })

  // @scenario visibility-guard: A handed-over item with a pull request open
  it.each([[ME, true], ['someone', false]])('lets go of one a pull request of %s is open for, linking it: %s', async (author, linked) => {
    const inFlight = { ref: 'PR #9', url: 'https://github.com/acme/web/pull/9', author, mergeable: 'clean', branch: 'b', base: 'main' }
    const w = world([label(issue('acme/web#5', { inFlight } as unknown as Partial<Candidate>), 'adam')])
    await run(w, stubGuard(mismatch))
    expect(w.said).toHaveLength(1)
    expect(w.said[0]!.body).toContain('igor:visibility-mismatch')
    expect(w.said[0]!.body.includes('**Partial work:** https://github.com/acme/web/pull/9 — continue from it rather than starting over.')).toBe(linked)
    expect(w.issues[0]!.set).toBeUndefined()
  })

  // @scenario visibility-guard: A handed-over item another Igor holds
  it("lets go of one another Igor holds, leaving that Igor's label", async () => {
    const w = world([label(issue('acme/web#5', { holders: ['igor:backend'] }), 'adam')])
    await run(w, stubGuard(mismatch))
    expect(w.said.map((s) => s.body.includes('igor:visibility-mismatch'))).toEqual([true])
    expect(w.issues[0]!.item.holders).toEqual(['igor:backend'])
  })

  it('finds an item by its label in a repository no source names, through its open condition', async () => {
    const guard = stubGuard(mismatch)
    const w = world([issue('acme/payroll#5')])
    await run(w, guard, 2, () => label(w.issues[0]!, 'adam', new Date().toISOString()))
    expect(w.said).toHaveLength(1)
    expect(w.issues[0]!.set).toBeUndefined()
  })
})

describe('a stop on a handed-over item', () => {
  it.each([["leaves one on the Igor's own claim to the run", ME, 0], ['answers one on a hand-over', 'adam', 1]])(
    'while a run may be under way at a mismatch, %s',
    async (_what, by, receipts) => {
      const held = label(issue('acme/web#5'), by, ago(HOUR))
      held.comments.push(comment(ME, CLAIM_MARKER), comment('adam', 'stop', ago(HOUR / 5)))
      const w = world([held])
      await run(w, stubGuard({ 'acme/web': 'private' }))
      expect(w.said.filter((s) => s.body.includes(RECEIPT_MARKER))).toHaveLength(receipts)
      expect(w.said).toHaveLength(receipts)
      expect(w.issues[0]!.set === undefined).toBe(receipts === 1)
    },
  )

  // @scenario visibility-guard: A stop on a handed-over item at a mismatch
  // @scenario visibility-guard: A stop on a handed-over item whose repository gives no answer
  it.each<[string, Visibility | Error]>([['is private', 'private'], ['gives no answer', outage]])(
    'gets its receipt and no handoff where the repository %s',
    async (_what, answer) => {
      const stopped = label(issue('acme/web#5'), 'adam')
      stopped.comments.push(comment('adam', 'stop'))
      const w = world([stopped])
      await run(w, stubGuard({ 'acme/web': answer }))
      expect(w.said.map((s) => s.body.includes(RECEIPT_MARKER))).toEqual([true])
      expect(w.said[0]!.body).not.toContain('visibility-mismatch')
      expect(w.issues[0]!.set).toBeUndefined()
    },
  )

  it('is answered in a repository no source names whose read got no answer', async () => {
    const seen: Record<string, Visibility | Error> = { 'acme/payroll': 'private' }
    const guard = stubGuard(seen)
    const w = world([issue('acme/payroll#5')])
    await run(w, guard, 2, () => {
      label(w.issues[0]!, 'adam', new Date(Date.now() - 2).toISOString())
      w.issues[0]!.comments.push(comment('adam', 'stop', new Date().toISOString()))
      seen['acme/payroll'] = outage
    })
    expect(w.said.map((s) => s.body.includes(RECEIPT_MARKER))).toEqual([true])
  })

  /** A claim this Igor set itself, long enough ago that no run can be on it, and what was said on it. */
  const dead = (...said: [by: string, body: string, minutes: number][]): World => {
    const start = Date.now() - 9 * HOUR
    const at = (minutes: number): string => new Date(start + minutes * 60_000).toISOString()
    const left = label(issue('acme/web#5'), ME, at(0))
    left.comments.push(...said.map(([by, body, minutes]) => comment(by, body, at(minutes))))
    return world([left])
  }

  it('gets its receipt though the claim message followed it, since nobody lifted it', async () => {
    const w = dead(['adam', 'stop', 1], [ME, CLAIM_MARKER, 1])
    await run(w, stubGuard({ 'acme/web': 'private' }))
    expect(w.said.map((s) => s.body.includes(RECEIPT_MARKER))).toEqual([true])
  })

  it('gets its receipt though somebody said something else after it', async () => {
    const w = dead(['adam', 'stop', 1], ['adam', 'thanks, I will look at this', 2])
    await run(w, stubGuard({ 'acme/web': 'private' }))
    expect(w.said.map((s) => s.body.includes(RECEIPT_MARKER))).toEqual([true])
  })

  it.each([61, 62])('gets the handoff where a claim followed it %i minutes in, its cooldown over', async (minute) => {
    const w = dead(['adam', 'stop', 1], [ME, CLAIM_MARKER, minute])
    await run(w, stubGuard({ 'acme/web': 'private' }))
    expect(w.said.map((s) => s.body.includes(RECEIPT_MARKER))).toEqual([false])
  })

  it.each([
    ['said before the claim', [['adam', 'stop', -5], [ME, CLAIM_MARKER, 1], [ME, RECEIPT_MARKER, 2], [ME, stillHeld(web), 2]]],
    ['said as it claimed', [['adam', 'stop', 1], [ME, CLAIM_MARKER, 1], [ME, RECEIPT_MARKER, 2], [ME, stillHeld(web), 2]]],
  ] as [string, [string, string, number][]][])('%s, answered, and its label stuck: only the label comes off', async (_when, said) => {
    const w = dead(...said)
    await run(w, stubGuard({ 'acme/web': 'private' }))
    expect(w.said).toEqual([])
    expect(w.issues[0]!.set).toBeUndefined()
  })

  it('that has its receipt and kept its label only has the label taken off', async () => {
    const stopped = label(issue('acme/web#5'), 'adam')
    stopped.comments.push(comment('adam', 'stop'), comment(ME, RECEIPT_MARKER, ago(HOUR / 5)))
    const w = world([stopped])
    await run(w, stubGuard({ 'acme/web': 'private' }))
    expect(w.said).toEqual([])
    expect(w.issues[0]!.set).toBeUndefined()
  })
})

describe('the condition a mismatch opens', () => {
  const opened = async (seen: Record<string, Visibility | Error>, role = 'web') => {
    const guard = stubGuard(seen, { role })
    await plan(world([issue('acme/web#1')]), guard)
    expect(await open(guard)).toEqual(['repo:acme/web:visibility'])
    return guard
  }

  // @scenario visibility-guard: The cure clears the condition
  it('clears at the read that finds the cure, with no candidate and no probe', async () => {
    const seen: Record<string, Visibility> = { 'acme/web': 'private' }
    const guard = await opened(seen)
    await plan(world([]), guard)
    expect(await open(guard)).toEqual(['repo:acme/web:visibility'])
    seen['acme/lore'] = 'private'
    const report = await plan(world([]), guard)
    expect(await open(guard)).toEqual([])
    expect(report.mismatched).toEqual([])
    expect(guard.rows.map((r) => [r.kind, r.met])).toEqual([['check', true], ['check', false]])
  })

  it('names, in each later report, the visibilities as they are and what would cure them', async () => {
    const seen: Record<string, Visibility> = { 'acme/web': 'private' }
    const guard = await opened(seen)
    seen['acme/lore'] = 'internal'
    const [condition] = (await plan(world([]), guard)).mismatched
    expect(describeCondition(condition!)).toContain('the store acme/lore is internal')
    expect(describeCondition(condition!)).toContain('acme/web internal or public')
  })

  it.each(['acme/lore', 'acme/web'])('keeps the visibilities that opened it where GitHub does not answer the read of %s', async (repo) => {
    const seen: Record<string, Visibility | Error> = { 'acme/web': 'private' }
    const guard = await opened(seen as Record<string, Visibility>)
    seen[repo] = outage
    const [condition] = (await plan(world([]), guard)).mismatched
    expect(condition!.opened).toMatchObject({ storeVisibility: 'public', visibility: 'private' })
  })

  it('is not shown by a preview that finds its cure', async () => {
    const seen: Record<string, Visibility> = { 'acme/web': 'private' }
    const guard = await opened(seen)
    seen['acme/web'] = 'public'
    expect((await plan(world([]), guard, { preview: true })).mismatched).toEqual([])
  })

  // @scenario visibility-guard: A preview clears no condition
  it('stays open through a preview that reads the cure', async () => {
    const seen: Record<string, Visibility> = { 'acme/web': 'private' }
    const guard = await opened(seen)
    seen['acme/web'] = 'public'
    await plan(world([]), guard, { preview: true })
    expect(guard.rows).toHaveLength(1)
  })

  // @scenario visibility-guard: The repository is gone
  // @scenario visibility-guard: Another role's 404 clears nothing
  it.each([['web', []], ['billing', ['repo:acme/web:visibility']]])('opened by %s, and its repository answers web with a 404', async (role, left) => {
    const seen: Record<string, Visibility | Error> = { 'acme/web': 'private' }
    const guard = await opened(seen, role)
    guard.role = 'web'
    seen['acme/web'] = notFound
    const report = await plan(world([]), guard, {}, { ...web, sources: [] })
    expect(await open(guard)).toEqual(left)
    expect(report.unread).toEqual([])
  })

  // @scenario visibility-guard: An unanswered store read leaves an open condition open
  // @scenario visibility-guard: An unanswered read leaves an open condition open
  it.each(['acme/lore', 'acme/web'])('stays open where GitHub does not answer the read of %s', async (repo) => {
    const seen: Record<string, Visibility | Error> = { 'acme/web': 'private' }
    const guard = await opened(seen)
    seen['acme/web'] = 'public'
    seen[repo] = outage
    await plan(world([]), guard)
    expect(guard.rows).toHaveLength(1)
  })

  // @scenario visibility-guard: The cure for a private repository and a public store
  // @scenario visibility-guard: The cure for a private repository and an internal store
  it.each<[Visibility, string]>([
    ['public', 'making acme/lore private, or acme/web public'],
    ['internal', 'making acme/lore private, or acme/web internal or public'],
  ])('names its cure where the store is %s', async (store, cure) => {
    const guard = await opened({ 'acme/lore': store, 'acme/web': 'private' })
    const [condition] = await guard.conditions()
    expect(describeCondition(condition!)).toBe(
      `\`repo:acme/web:visibility\` open since ${condition!.first}: acme/web is private and the store acme/lore is ${store}, ` +
        `so its items are not worked. Cured by ${cure}`,
    )
  })

  it('does not end the cycle where it cannot be written', async () => {
    const guard = stubGuard({ 'acme/payroll': 'private' }, { append: async () => { throw new Error('no push') } })
    const report = await plan(world([issue('acme/payroll#1'), issue('acme/web#1')]), guard as StubGuard)
    expect(asked).toEqual(['github:acme/web#1'])
    expect(report.failures).toEqual(['could not record the visibility conditions: no push'])
  })
})

describe('a visibility read at a cycle that GitHub does not answer', () => {
  // @scenario visibility-guard: A visibility read GitHub does not answer
  // @scenario visibility-guard: A refusal or a 404 in place of a visibility
  it.each([['an outage', outage], ['a refusal', refused], ['a 404', notFound]])("leaves the repository's items unworked, opens nothing and says so, after %s", async (_what, answer) => {
    const guard = stubGuard({ 'acme/web': answer })
    const w = world([issue('acme/web#1'), label(issue('acme/web#2'), 'adam'), issue('acme/api#3')])
    const [report] = await run(w, guard)
    expect(asked).toEqual(['github:acme/api#3'])
    expect(report!.toClaim).toEqual([])
    expect(w.said).toEqual([])
    expect(guard.rows).toEqual([])
    expect(report!.unread).toEqual([`the visibility of acme/web could not be read: ${answer.message}`])
  })

  it('holds the mark below them, though a newer item of another repository was decided', async () => {
    const seen: Record<string, Visibility | Error> = { 'acme/web': outage }
    const w = world([issue('acme/web#1', { updatedAt: ago(2 * HOUR) }), issue('acme/api#3', { updatedAt: ago(HOUR) })])
    await run(w, stubGuard(seen), 2, () => delete seen['acme/web'])
    expect(asked.slice(1)).toContain('github:acme/web#1')
  })

  // @scenario visibility-guard: An unanswered store read leaves every candidate unworked
  it('leaves every item unworked where it is the store, and considers them again', async () => {
    const seen: Record<string, Visibility | Error> = { 'acme/lore': outage }
    const w = world([issue('acme/web#1'), issue('acme/api#3')])
    const reports = await run(w, stubGuard(seen), 2, () => {
      expect(asked).toEqual([])
      delete seen['acme/lore']
    })
    expect(reports[0]!.unread).toEqual(['the visibility of acme/lore could not be read: Bad gateway (HTTP 502)'])
    expect([...asked].sort()).toEqual(['github:acme/api#3', 'github:acme/web#1'])
  })
})

// A credential-named variable can hold a value that is no secret, such as a project's name. A
// repository's name that contains the value is redacted in the log.
describe('a repository whose name credential redaction matches', () => {
  afterEach(() => vi.unstubAllEnvs())

  /** A guard whose log redacts each row, as `appendRecord` does. */
  function logged(seen: Record<string, Visibility | Error>): StubGuard {
    const guard = stubGuard(seen)
    guard.append = async (row) => {
      guard.rows.push(JSON.parse(stringifyRedacted({ at: new Date().toISOString(), ...row })) as SpendRecord)
    }
    return guard
  }

  // @scenario visibility-guard: The cure clears the condition
  it.each([['its name', 'payroll-app'], ['its owner and name', 'acme/payroll-app']])(
    'has one condition, cleared by its cure, where the value is %s', async (_, value) => {
      vi.stubEnv('IGOR_TEST_PROJECT_KEY', value)
      const seen: Record<string, Visibility> = { 'acme/payroll-app': 'private' }
      const guard = logged(seen)
      const w = world([1, 2, 3].map((n) => issue(`acme/payroll-app#${n}`)))
      for (let cycle = 0; cycle < 3; cycle += 1) {
        expect((await plan(w, guard)).mismatched).toHaveLength(1)
        expect(guard.rows.map((r) => r.met)).toEqual([true])
      }
      seen['acme/payroll-app'] = 'public'
      expect((await plan(w, guard)).mismatched).toEqual([])
      expect(guard.rows.map((r) => r.met)).toEqual([true, false])
    },
  )

  it('is never given the visibility of another that the redacted log cannot tell from it', async () => {
    vi.stubEnv('IGOR_TEST_ONE_KEY', 'frontend-app')
    vi.stubEnv('IGOR_TEST_TWO_KEY', 'payroll-app')
    const guard = logged({ 'acme/payroll-app': 'private' })
    const w = world([issue('acme/frontend-app#1'), issue('acme/payroll-app#1')])
    for (let cycle = 0; cycle < 2; cycle += 1) {
      stored.clear()
      expect((await plan(w, guard)).mismatched).toHaveLength(1)
    }
    expect(new Set(asked)).toEqual(new Set(['github:acme/frontend-app#1']))
  })

  it('is searched for handed-over items by its name as written', async () => {
    vi.stubEnv('IGOR_TEST_PROJECT_KEY', 'payroll-app')
    const w = world([issue('acme/payroll-app#1'), label(issue('acme/payroll-app#2'), 'adam')], ['github:acme/payroll-app#1'])
    const guard = logged({ 'acme/payroll-app': 'private' })
    await plan(w, guard)
    expect((await plan(w, guard)).letGo.map((c) => c.candidate.id)).toEqual(['github:acme/payroll-app#2'])
  })

  it('is named once where the read of it fails', async () => {
    vi.stubEnv('IGOR_TEST_PROJECT_KEY', 'payroll-app')
    const seen: Record<string, Visibility | Error> = { 'acme/payroll-app': 'private' }
    const guard = logged(seen)
    const w = world([issue('acme/payroll-app#1')])
    await plan(w, guard)
    seen['acme/payroll-app'] = outage
    expect((await plan(w, guard)).unread).toHaveLength(1)
  })

  it('is shown with the store as written, where the value is in the name of the store', async () => {
    const guard = logged({ 'acme/payroll': 'private' })
    vi.stubEnv('IGOR_TEST_PROJECT_KEY', guard.store)
    const w = world([issue('acme/payroll#1')])
    await plan(w, guard)
    expect((await plan(w, guard)).mismatched.map((c) => c.opened?.store)).toEqual([guard.store])
  })
})
