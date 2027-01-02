import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ArtifactRequest, Candidate, CodeHost, Comment, Tracker } from '../src/adapter.js'
import { CONDITION_DEFAULTS } from '../src/conditions.js'
import type { Config } from '../src/config.js'
import { fingerprint, noteHandoff } from '../src/deferred.js'
import { sourceKey } from '../src/discovery.js'
import type { ExecutionResult } from '../src/execute.js'
import type { CycleOptions, CycleReport } from '../src/loop.js'
import type { Role } from '../src/role.js'
import type { Visibility } from '../src/visibility.js'
import type { ChangedFile, TreeProvider } from '../src/worktree.js'
import { stubGuard } from './support/guard.js'
import { tempDir } from './tmp.js'

/** The state branch, in memory, and what GitHub answers for each repository. One missing from `seen` is public. */
const files = new Map<string, any>()
const rows: { path: string; row: Record<string, any> }[] = []
const seen: Record<string, Visibility | Error> = {}
/** Called as each row is appended, before it lands. */
let appending: (row: Record<string, unknown>) => Promise<void> = async () => {}
vi.mock('../src/state.js', async (a) => ({
  ...(await a<object>()),
  readState: async (_repo: string, path: string) => files.get(path),
  readLog: async (_repo: string, path: string) =>
    rows.filter((r) => r.path === path).map((r) => `${JSON.stringify(r.row)}\n`).join(''),
  writeState: async (_repo: string, path: string, value: unknown) => {
    files.set(path, structuredClone(value))
    return true
  },
  appendRecord: async (_repo: string, path: string, row: Record<string, unknown>) => {
    await appending(row)
    rows.push({ path, row: { at: new Date().toISOString(), ...row } })
  },
}))
vi.mock('../src/github.js', async (a) => ({
  ...(await a<object>()),
  visibilityOf: async (repo: string) => {
    const answer = seen[repo] ?? 'public'
    if (answer instanceof Error) throw answer
    return answer
  },
}))

const { wire } = await import('../src/wiring.js')
const { mayNameTranscript, withheld } = await import('../src/guard.js')
const { triageBatch } = await import('../src/triage.js')
const { dropDeferred, planCycle, recordDecisions, runItem } = await import('../src/loop.js')

const outage = Object.assign(new Error('Bad gateway (HTTP 502)'), { status: 502 })
const SECRET = 'the payroll table'
const PATH = 'transcripts/github/acme/web/12.md'

const item = (id = 'acme/web#12'): Candidate => {
  const [repo, native] = id.split('#') as [string, string]
  return {
    id: `github:${id}`, tracker: 'github', repo, native, url: `https://github.com/${id}`, title: 'Fix it', body: SECRET, author: 'r', state: 'open',
    labels: [], assignees: [], holders: [], paths: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ageDays: 0, idleDays: 0,
  } as Candidate
}
const role = {
  name: 'web', seat: 'fleet', sources: [{ tracker: 'github', repo: 'acme/web', query: 'is:issue' }], lane: {}, instructions: [], commands: [], reviewers: [],
  allow: ['comment', 'draft-pr'], settleSeconds: 0, cooldownMinutes: 60, pollMinutes: 1,
} as unknown as Role
const config = { destination: '/lore', reviewers: [], experts: [], publicStore: true, budget: { seats: [], pools: [] }, conditions: CONDITION_DEFAULTS }

/** The warnings the reporter was given, and the edits asked of the code host. */
const warned: string[] = []
const dropped: unknown[][] = []
const host = { dropLines: async (...args: unknown[]): Promise<void> => void dropped.push(args) }
const wiring = (codeHost: Pick<CodeHost, 'dropLines'> = host, warn: (line: string) => void = (l) => void warned.push(l)) =>
  wire(config as unknown as Config, role, 'acme/lore', codeHost, { say: () => {}, warn }, { root: tempDir('igor-writes-') })

const ran = (over: Partial<ExecutionResult> = {}): ExecutionResult => ({
  outcome: 'produced', reason: `did ${SECRET}`, changed: [{ path: 'src/payroll.ts', kind: 'modified', content: 'x' }] as ChangedFile[], refusals: [],
  transcript: `all about ${SECRET}`, costUsd: 0.25, session: 's-1', ...over,
})
const ledger = () => rows.filter((r) => r.path === 'executions.ndjson' && r.row['kind'] === undefined).map((r) => r.row)
const opened = () => rows.filter((r) => r.row['kind'] === 'check').map((r) => [r.row['key'], r.row['met']])

beforeEach(() => {
  files.clear()
  appending = async () => {}
  for (const list of [rows, warned, dropped]) list.length = 0
  for (const repo of Object.keys(seen)) delete seen[repo]
})

describe("a run's records", () => {
  const withoutContent = {
    at: expect.any(String), item: 'github:acme/web#12', role: 'web', seat: 'fleet', outcome: 'produced', refusals: [], costUsd: 0.25, session: 's-1',
  }

  // @scenario task-execution: Transcript persisted off the main line
  // @scenario task-execution: Cost recorded per invocation
  it('hold the run whole where the store is no more visible than its repository', async () => {
    await (await wiring()).record(item(), ran(), 'fleet')
    expect(ledger()).toEqual([
      { ...withoutContent, reason: `did ${SECRET}`, changed: ['modified src/payroll.ts'], transcript: PATH },
    ])
    expect(files.get(PATH)).toMatchObject({ transcript: `all about ${SECRET}`, outcome: 'produced' })
    expect(opened()).toEqual([])
  })

  // @scenario visibility-guard: A store made public during a run
  // @scenario visibility-guard: A store made internal during a run
  // @scenario visibility-guard: A mismatch found before a run's records are written
  // @scenario visibility-guard: A withheld run's row keeps its item's id
  it.each<Visibility>(['public', 'internal'])('hold none of its content where the store was made %s during it', async (store) => {
    const { record } = await wiring()
    Object.assign(seen, { 'acme/lore': store, 'acme/web': 'private' })
    await record(item(), ran(), 'fleet')
    expect(ledger()).toEqual([withoutContent])
    expect(files.size).toBe(0)
    expect(opened()).toEqual([['repo:acme/web:visibility', true]])
    expect(rows.find((r) => r.row['kind'] === 'check')!.row).toMatchObject({ store: 'acme/lore', storeVisibility: store, visibility: 'private' })
  })

  // @scenario task-execution: A run whose content is withheld writes no log
  it('hold no action log where the store was made public during it', async () => {
    const { record } = await wiring()
    seen['acme/web'] = 'private'
    await record(item(), ran({ actions: { leftOut: 0, calls: [{ id: 'a', tool: 'Bash', input: SECRET }] } }), 'fleet')
    expect(ledger()).toEqual([withoutContent])
    expect(files.size).toBe(0)
  })

  // @scenario visibility-guard: A visibility read before the write fails
  // @scenario visibility-guard: An unanswered read before a write opens nothing
  it.each(['acme/lore', 'acme/web'])('hold none of its content where the read of %s is not answered', async (repo) => {
    seen[repo] = outage
    await (await wiring()).record(item(), ran(), 'fleet')
    expect(ledger()).toEqual([withoutContent])
    expect(files.size).toBe(0)
    expect(opened()).toEqual([])
  })

  // @scenario visibility-guard: A killed run whose content is withheld
  // @scenario visibility-guard: Records without content keep their structured fields
  it('keep every structured field, and no text of a failure or a refused command', async () => {
    seen['acme/web'] = 'private'
    await (await wiring()).record(
      item(),
      ran({
        outcome: 'budget', reason: `killed after ${SECRET}`, transcript: '', reverts: [SECRET], cures: ['role:web:allow'], resetsAt: '2030-01-01T00:00:00Z',
        denials: [{ tool: 'Bash', command: `cat ${SECRET}`, cure: 'role:web:commands' }, { tool: 'Bash', command: SECRET }],
        apiErrorStatus: 429, stopReason: 'limit', limitEnvelope: { result: SECRET, api_error_status: 429 },
      } as unknown as Partial<ExecutionResult>),
      'fleet',
    )
    expect(ledger()).toEqual([
      { ...withoutContent, outcome: 'budget', apiErrorStatus: 429, stopReason: 'limit', cures: ['role:web:allow', 'role:web:commands'] },
    ])
    const [[, refusal]] = [...files] as [[string, unknown]]
    expect(refusal).toEqual({
      at: expect.any(String), item: 'github:acme/web#12', url: 'https://github.com/acme/web#12', role: 'web', seat: 'fleet', outcome: 'budget',
      resetsAt: '2030-01-01T00:00:00Z', window: expect.any(String), matched: ['api_error_status'],
    })
    expect(JSON.stringify([...files, ...rows])).not.toContain(SECRET)
  })

  it('keep the key a denial names where the run records no other, so its condition stays open', async () => {
    seen['acme/web'] = 'private'
    const denials = [{ tool: 'Bash', command: `cat ${SECRET}`, cure: 'role:web:commands' }]
    await (await wiring()).record(item(), ran({ denials } as Partial<ExecutionResult>), 'fleet')
    expect(ledger()).toEqual([{ ...withoutContent, cures: ['role:web:commands'] }])
  })

  it('leave the content out though the condition cannot be written, and say so', async () => {
    seen['acme/web'] = 'private'
    const guard = stubGuard({ 'acme/web': 'private' }, { append: async () => { throw new Error('no push') } })
    expect([...(await withheld(guard, [item()]))]).toEqual(['acme/web'])
    expect(guard.warned).toEqual(['could not record the visibility conditions: no push'])
  })

  it('are written though the condition cannot be, and the reporter that would say so throws', async () => {
    seen['acme/web'] = 'private'
    appending = async (row) => {
      if (row['kind'] === 'check') throw new Error('no push')
    }
    const { record } = await wiring(host, () => { throw new Error('EPIPE') })
    await record(item(), ran(), 'fleet')
    expect(ledger()).toHaveLength(1)
  })

  it('land before the next cycle reads the visibility conditions', async () => {
    const { record, guard } = await wiring()
    let land: (() => void) | undefined
    appending = () => new Promise((resolve) => {
      land = resolve
    })
    void record(item(), ran(), 'fleet')
    await vi.waitFor(() => expect(land).toBeDefined())
    let read = false
    const conditions = guard.conditions().then(() => { read = true })
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(read).toBe(false)
    land!()
    await conditions
    expect(ledger()).toHaveLength(1)
  })

  it('are waited for by the next read of the log, with the condition they open', async () => {
    seen['acme/web'] = 'private'
    const { record, stopped } = await wiring()
    void record(item(), ran(), 'fleet')
    await stopped()
    expect([ledger().length, opened().length]).toEqual([1, 1])
  })
})

describe('content that comes from the repository a comment stands in', () => {
  // @scenario visibility-guard: A comment in a private repository asks for work on a public one
  // @scenario visibility-guard: A triage decision on an item a private comment asked for
  it("is withheld for the comment's repository, and opens no condition on it", async () => {
    const guard = stubGuard({ 'acme/billing': 'private' })
    expect([...(await withheld(guard, [item()], ['acme/billing']))]).toEqual(['acme/billing'])
    expect(guard.rows).toEqual([])
    expect(await mayNameTranscript(guard, ['acme/web', 'acme/billing'])).toBe(false)
  })

  // @scenario visibility-guard: The comment's repository gives no answer
  it('is withheld where the read of that repository is not answered', async () => {
    const guard = stubGuard({ 'acme/billing': outage })
    expect([...(await withheld(guard, [item()], ['acme/billing']))]).toEqual(['acme/billing'])
    expect(guard.rows).toEqual([])
  })

  it('withholds every repository where the store gives no answer', async () => {
    expect([...(await withheld(stubGuard({ 'acme/lore': outage }), [item()], ['acme/billing']))]).toEqual(['acme/web', 'acme/billing'])
  })
})

describe("a handed-back item's record", () => {
  const back = (guard: ReturnType<typeof stubGuard>) => noteHandoff('acme/lore', item(), `needs ${SECRET}`, guard)

  // @scenario visibility-guard: An item handed back after the store was made public
  // @scenario visibility-guard: A mismatch found before a hand-back is written
  it('holds no reason at a mismatch, and still keeps the item from being taken up again', async () => {
    const guard = stubGuard({ 'acme/web': 'private' })
    await back(guard)
    const state = files.get('deferred.json')
    expect(state).toEqual({ items: { 'github:acme/web#12': { fingerprint: fingerprint(item()), at: expect.any(String) } } })
    expect(guard.rows.map((r) => r.key)).toEqual(['repo:acme/web:visibility'])

    const report = { skipped: [], skippedDeferred: 0 } as unknown as CycleReport
    const tracker = { commentsSince: async () => [] as Comment[] } as unknown as Tracker
    expect(await dropDeferred(tracker, [item()], state, 'igor-web[bot]', report)).toEqual([])
    expect(report.skipped.map((s) => s.reason)).toEqual(['handed back, unanswered'])
  })

  it('keeps the entry another process saved while the visibilities were read', async () => {
    const guard = stubGuard()
    const { read } = guard
    guard.read = async (repo) => {
      files.set('deferred.json', { items: { 'github:acme/api#3': { fingerprint: 'f', at: new Date().toISOString() } } })
      return read(repo)
    }
    await back(guard)
    expect(Object.keys(files.get('deferred.json').items)).toEqual(['github:acme/api#3', 'github:acme/web#12'])
  })

  it('holds the reason where nothing is withheld, and none where a read is not answered', async () => {
    await back(stubGuard())
    expect(files.get('deferred.json').items['github:acme/web#12'].reason).toBe(`needs ${SECRET}`)
    await back(stubGuard({ 'acme/lore': outage }))
    expect(files.get('deferred.json').items['github:acme/web#12']).not.toHaveProperty('reason')
  })
})

describe("a cycle's triage decisions", () => {
  /**
   * One real cycle, whose store is private until triage makes it public. `error` names a repository
   * whose visibility goes unread from then on, and keeps the store private.
   */
  async function cycle(options: { fails?: string[]; found?: string[]; sources?: string[]; error?: string; handed?: Error; batch?: unknown } = {}) {
    const visibilities: Record<string, Visibility | Error> = { 'acme/lore': 'private', 'acme/web': 'private', 'acme/billing': 'private' }
    const guard = stubGuard(visibilities)
    const tracker = {
      name: 'github', holder: 'igor:web', holderField: { holds: 'list', distinctFromAssignee: true }, commentsSince: async () => [],
      directed: async () => { if (options.handed !== undefined) throw options.handed; return [] },
      search: async ({ repo }: { repo: string }) => {
        if (options.fails?.includes(repo)) throw new Error(`${SECRET} not found`)
        return (options.found ?? ['acme/web#12', 'acme/api#3']).map(item).filter((c) => c.repo === repo)
      },
    } as unknown as Tracker
    const triage = (async (items: Candidate[]) => {
      visibilities['acme/lore'] = options.error === undefined ? 'public' : 'private'
      if (options.error !== undefined) visibilities[options.error] = outage
      if (options.batch !== undefined) return options.batch
      return {
        results: items.map((candidate) => ({ candidate, verdict: { outcome: 'skip', reason: `is about ${SECRET}`, stage: 'model' } })),
        failures: [], costUsd: 0, costUnreported: 0,
      }
    }) as unknown as NonNullable<CycleOptions['triage']>
    const sources = (options.sources ?? ['acme/web', 'acme/api']).map((repo) => ({ tracker: 'github', repo, query: 'is:issue' }))
    const report = await planCycle({ tracker, guard, destination: 'acme/lore' } as never, { ...role, sources }, { identity: 'igor-web[bot]', triage })
    return { report, guard, written: rows.find((r) => r.path === 'decisions.ndjson')!.row }
  }

  // @scenario visibility-guard: A store made public while a cycle triages
  // @scenario visibility-guard: A mismatch found before triage decisions are written
  it("leave out the reason of each on a private repository's item alone", async () => {
    const { written, guard } = await cycle()
    expect(written['decisions']).toEqual([
      { item: 'github:acme/web#12', stage: 'model', outcome: 'skip' },
      { item: 'github:acme/api#3', stage: 'model', outcome: 'skip', reason: `is about ${SECRET}` },
    ])
    expect(guard.rows).toEqual([
      expect.objectContaining({ key: 'repo:acme/web:visibility', met: true, source: sourceKey({ tracker: 'github', repo: 'acme/web', query: 'is:issue' }) }),
    ])
  })

  it('hold the reason of every skip but one for visibility, whose reason names both repositories', async () => {
    const { report } = await cycle()
    report.skipped.push(
      { candidate: item(), reason: 'closed', stage: 'universal' },
      { candidate: item('acme/web#13'), reason: 'acme/web is less visible than acme/lore', stage: 'visibility' },
    )
    rows.length = 0
    await recordDecisions('acme/lore', role, report, stubGuard())
    expect(rows[0]!.row['decisions'].slice(0, 2)).toEqual([
      { item: 'github:acme/web#12', stage: 'universal', outcome: 'skip', reason: 'closed' },
      { item: 'github:acme/web#13', stage: 'visibility', outcome: 'skip' },
    ])
  })

  /** What the record holds in place of the message of a failed search of `repo`. */
  const unquoted = (repo: string): string => `the search of source ${sourceKey({ tracker: 'github', repo, query: 'is:issue' })} failed`
  const triageFailed = { results: [], failures: [{ candidate: item('acme/api#3'), error: new Error(SECRET) }], costUsd: 0, costUnreported: 0 }

  // @scenario visibility-guard: One private repository withholds every failure message
  it('leave out every failure message that quotes an error, and the report shows it', async () => {
    const { written, report } = await cycle({ batch: triageFailed })
    expect(written).not.toHaveProperty('failures')
    expect(report.failures).toEqual([expect.stringContaining(SECRET)])
  })

  // @scenario visibility-guard: A source whose search failed
  it('leave the message out where only the failed source is not answered', async () => {
    const { written, guard } = await cycle({ sources: ['acme/api', 'acme/tools'], found: ['acme/api#3'], fails: ['acme/tools'], error: 'acme/tools' })
    expect(written['failures']).toEqual([unquoted('acme/tools')])
    expect(written['decisions']).toEqual([expect.objectContaining({ reason: `is about ${SECRET}` })])
    expect(guard.rows).toEqual([])
  })

  // @scenario visibility-guard: A failed search recorded in a store that is not private
  it.each<Visibility | Error>(['public', 'internal', outage])('say only which search failed where the store is %s', async (store) => {
    const { report } = await cycle({ sources: ['acme/api', 'acme/tools'], found: ['acme/api#3'], fails: ['acme/tools'] })
    rows.length = 0
    await recordDecisions('acme/lore', role, report, stubGuard({ 'acme/lore': store }))
    expect(rows.find((r) => r.path === 'decisions.ndjson')!.row).toMatchObject({ at: expect.any(String), failures: [unquoted('acme/tools')] })
    expect(report.failures).toEqual([`acme/tools: ${SECRET} not found`])
  })

  // @scenario visibility-guard: Another failure in a cycle with a failed search
  it('hold a failure message beside that of a failed search, whose repositories are all as visible as the store', async () => {
    const { written, report } = await cycle({ sources: ['acme/api', 'acme/tools'], found: ['acme/api#3'], fails: ['acme/tools'], batch: triageFailed })
    expect(written['failures']).toEqual([unquoted('acme/tools'), report.failures[1]])
    expect(report.failures[1]).toContain(SECRET)
  })

  it('leave out the error of a failed search for items handed to the Igor', async () => {
    const { report } = await cycle({ sources: ['acme/api'], found: ['acme/api#3'], handed: outage })
    rows.length = 0
    await recordDecisions('acme/lore', role, report, stubGuard())
    expect(report.failures).toEqual([expect.stringContaining(outage.message)])
    expect(rows.find((r) => r.path === 'decisions.ndjson')!.row['failures']).toEqual(['acme/api: could not look for items handed to igor:web'])
  })

  it('name each source where two searches of one repository fail with the same error', async () => {
    const { report } = await cycle({ sources: ['acme/tools'], fails: ['acme/tools'] })
    const twice = { ...report, failures: [...report.failures, ...report.failures], failedSearches: [...report.failedSearches, { ...report.failedSearches[0]!, unquoted: 'another' }] }
    rows.length = 0
    await recordDecisions('acme/lore', role, twice, stubGuard())
    expect(rows.find((r) => r.path === 'decisions.ndjson')!.row['failures']).toEqual([unquoted('acme/tools'), 'another'])
  })

  // @scenario visibility-guard: A failed search recorded in a private store
  it('hold the message of a failed search where the store is private', async () => {
    const { written } = await cycle({ sources: ['acme/tools'], fails: ['acme/tools'], error: 'none/none' })
    expect(written['failures']).toEqual([`acme/tools: ${SECRET} not found`])
  })

  // @scenario visibility-guard: A mismatch of a repository read for a failure message opens nothing
  it('open no condition for a repository read only for a failure message', async () => {
    const { written, guard } = await cycle({ sources: ['acme/api', 'acme/billing'], found: ['acme/api#3'], fails: ['acme/billing'] })
    expect(written['failures']).toEqual([unquoted('acme/billing')])
    expect(guard.rows).toEqual([])
  })

  // @scenario visibility-guard: A failure message in Igor's own words is kept
  it("keep a failure message in Igor's own words, and not one beside it that quotes an error", async () => {
    const waits = 'github: could not read comments, so 1 item(s) wait for the next cycle'
    const { report } = await cycle()
    Object.assign(report, { failures: [`triage: ${SECRET}`, waits], ownWords: [waits] })
    rows.length = 0
    await recordDecisions('acme/lore', role, report, stubGuard({ 'acme/web': 'private' }))
    expect(rows.find((r) => r.path === 'decisions.ndjson')!.row['failures']).toEqual([waits])
  })

  // @scenario visibility-guard: A failure message in Igor's own words is kept
  it('keep the name of an item whose triage gave no verdict, and not what a bad verdict said', async () => {
    const answers = [{ isError: true, costUsd: 0 }, { isError: false, costUsd: 0, result: SECRET }]
    const batch = await triageBatch([item(), item('acme/web#13')], 's', 'm', {}, async () => answers.shift()!)
    const { written, report } = await cycle({ batch })
    expect(report.failures).toHaveLength(2)
    expect(written['failures']).toEqual(['12: triage failed for github:acme/web#12'])
  })

  it('count the message about unreadable comments, and no other, as its own words', async () => {
    const tracker = {
      name: 'github', holder: 'igor:web', holderField: { holds: 'list', distinctFromAssignee: true }, directed: async () => { throw outage },
      search: async () => [item()], commentsSince: async () => { throw outage },
    } as unknown as Tracker
    const report = await planCycle({ tracker, guard: stubGuard(), destination: 'acme/lore' } as never, role, { identity: 'igor-web[bot]' })
    expect(report.failures).toHaveLength(2)
    expect(report.ownWords).toEqual(['github: could not read comments, so 1 item(s) wait for the next cycle'])
  })
})

describe('the transcript path in a pull request', () => {
  /** Runs the real `runItem` with the wired store, then records its result as `igor run` and `igor serve` do. */
  async function publish(codeHost: Pick<CodeHost, 'dropLines'> = host, published: () => void = () => {}) {
    const bodies: string[] = []
    const { store, record } = await wiring(codeHost)
    const tracker = {
      name: 'github', holder: 'igor:web', holderField: { holds: 'list', distinctFromAssignee: true }, identity: async () => 'igor-web[bot]',
      linkage: () => 'Closes #12', claim: async () => true, release: async () => true, report: async () => 'url', commentsSince: async () => [],
      verifyClaim: async () => ({ status: 'held' }), holderSetBy: async () => undefined,
    } as unknown as Tracker
    const trees = {
      name: 'fake',
      provision: async () => ({
        path: tempDir('igor-writes-tree-'), outbox: tempDir('igor-writes-outbox-'), repo: 'acme/web',
        changes: async () => [{ path: 'src/a.ts', content: 'fixed', kind: 'modified' }], release: async () => {},
      }),
    } as unknown as TreeProvider
    const code = {
      name: 'fake',
      produce: async (r: ArtifactRequest) => {
        bodies.push(r.body)
        published()
        return { kind: 'pull-request' as const, ref: '#9', url: 'https://github.com/acme/web/pull/9' }
      },
    } as unknown as CodeHost
    const run = await runItem({ tracker, codeHost: code, trees }, item(), role, 'igor-web[bot]', {
      claim: { wait: async () => {} }, store, worker: async () => ({ result: 'Rewrote the parser. '.repeat(60), total_cost_usd: 0.02 }),
    })
    await record(item(), run.execution!, 'fleet')
    return { body: bodies[0]!, run }
  }
  const madePrivate = () => {
    seen['acme/web'] = 'private'
  }

  it('is there where the transcript is written, and is left there', async () => {
    const { body } = await publish()
    expect(body).toContain(PATH)
    expect(files.has(PATH)).toBe(true)
    expect(dropped).toEqual([])
  })

  // When the run publishes, the repository is already less visible than the store, or GitHub
  // does not answer the read of its visibility.
  // @scenario visibility-guard: A pull request from a withheld run names no transcript
  // @scenario visibility-guard: A read just before publishing is not answered
  it.each<[string, Visibility | Error]>([['finds a mismatch', 'private'], ['is not answered', outage]])(
    'is not named where the read just before publishing %s, and no condition opens yet',
    async (_what, answer) => {
      seen['acme/web'] = answer
      let before = -1
      const { body } = await publish(host, () => {
        before = rows.length
      })
      expect(body).toMatch(/^Closes #12\n\nRewrote the parser\./)
      expect(body).not.toMatch(/transcript|igor-state/i)
      expect(before).toBe(0)
      expect(dropped).toEqual([])
    },
  )

  // The write is that of the run's records, which comes after the pull request.
  // @scenario visibility-guard: A repository made private between publishing and the write
  it('is taken out of the body where the transcript is then withheld', async () => {
    const { body } = await publish(host, madePrivate)
    expect(body).toContain(PATH)
    expect(files.size).toBe(0)
    expect(dropped).toEqual([['acme/web', { kind: 'pull-request', ref: '#9', url: 'https://github.com/acme/web/pull/9' }, PATH]])
    expect(warned).toEqual([])
  })

  // @scenario visibility-guard: GitHub does not take the edit
  it('is reported, after one try, where the edit fails, with the records as they would be', async () => {
    let tries = 0
    const failing = { dropLines: async () => { tries += 1; throw outage } }
    const { run } = await publish(failing, madePrivate)
    expect(tries).toBe(1)
    expect(warned).toEqual([
      'https://github.com/acme/web/pull/9 names a transcript that was not written, and it could not be edited: Bad gateway (HTTP 502)',
    ])
    expect(run.outcome).toBe('produced')
    expect(ledger()).toEqual([expect.objectContaining({ outcome: 'produced', costUsd: 0.02 })])
    expect(ledger()[0]).not.toHaveProperty('transcript')
    expect(files.size).toBe(0)
  })
})
