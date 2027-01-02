import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, CodeHost, Source, Tracker } from '../src/adapter.js'
import type { CycleOptions, CycleReport } from '../src/loop.js'
import type { Lane, Role } from '../src/role.js'
import type { ServeEvent } from '../src/serve.js'
import type { TreeProvider } from '../src/worktree.js'
import { tempDir } from './tmp.js'

/**
 * Each role's own discovery file, across whole cycles. Only `gh` is faked, so these tests run the real
 * reads and writes of the state branch. `branch.files` maps the path of each file on that branch to its
 * text.
 */
const branch = vi.hoisted(() => ({
  files: new Map<string, { content: string; sha: string }>(),
  /** The path of each write, in order. */
  writes: [] as string[],
  /** Called before each request about a file. The request fails with the status it returns, and goes ahead where it returns none. */
  answer: undefined as ((path: string, method: 'GET' | 'PUT') => number | undefined) | undefined,
}))
vi.mock('../src/gh.js', () => {
  class GhError extends Error {
    constructor(message: string, readonly status?: number) {
      super(message)
    }
  }
  return {
    GhError,
    gh: async (args: readonly string[], input?: string) => {
      const endpoint = args[1] ?? ''
      if (endpoint.includes('/git/ref/heads/')) return { ref: 'refs/heads/igor-state' }
      const path = decodeURIComponent(new URL(endpoint, 'https://api.github.com').pathname.split('/contents/')[1] ?? '')
      const method = args.includes('PUT') ? 'PUT' : 'GET'
      const status = branch.answer?.(path, method)
      if (status !== undefined) throw new GhError(`HTTP ${status}`, status)
      const file = branch.files.get(path)
      if (method === 'GET') {
        if (file === undefined) throw new GhError('HTTP 404', 404)
        return { content: Buffer.from(file.content).toString('base64'), sha: file.sha }
      }
      const body = JSON.parse(input ?? '{}') as { content: string; sha?: string }
      if (body.sha !== file?.sha) throw new GhError(`${path} does not match ${body.sha}`, 409)
      branch.writes.push(path)
      branch.files.set(path, { content: Buffer.from(body.content, 'base64').toString(), sha: `s${branch.writes.length}` })
      return {}
    },
  }
})

const { planCycle } = await import('../src/loop.js')
const { serve } = await import('../src/serve.js')
const { sourceKey } = await import('../src/discovery.js')
const { failureLine } = await import('../src/failure.js')
const { rememberSecret } = await import('../src/redact.js')

const STARTED = Date.now()
const DAY = 24 * 60
const ago = (minutes: number): string => new Date(STARTED - minutes * 60_000).toISOString()

const SOURCE: Source = { tracker: 'github', repo: 'o/r', query: 'is:issue' }

/** `#n`, last updated `minutes` ago. */
const issue = (n: number, minutes: number, over: Partial<Candidate> = {}): Candidate => ({
  id: `github:${over.repo ?? 'o/r'}#${n}`, tracker: 'github', repo: 'o/r', native: String(n), url: `u${n}`, title: `Issue ${n}`,
  body: '', author: 'reporter', state: 'open', labels: [], assignees: [], holders: [], paths: [], createdAt: ago(minutes),
  updatedAt: ago(minutes), ageDays: 0, idleDays: 0, ...over,
})

const role = (name: string, over: { sources?: Source[]; lane?: Lane } = {}): Role => ({
  name, sources: [SOURCE], lane: {}, instructions: [], reviewers: [], allow: ['comment', 'draft-pr'], commands: [],
  settleSeconds: 0, cooldownMinutes: 60, pollMinutes: 10, ...over,
}) as unknown as Role

const deps = (found: readonly Candidate[], claim: (c: Candidate) => Promise<boolean> = async () => true) => ({
  tracker: {
    name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true }, holder: 'igor:x',
    directed: async () => [], holderSetBy: async () => undefined, commentsSince: async () => [], findLinking: async () => undefined,
    identity: async () => 'igor-bot', search: async () => found, claim, verifyClaim: async () => ({ status: 'held' }),
    report: async () => {}, release: async () => true, linkage: () => 'Closes #1',
  } as unknown as Tracker,
  codeHost: {
    name: 'github', produce: async () => ({ kind: 'pull-request', ref: '#9', url: 'u' }),
    catchUp: async () => ({ outcome: 'already-current' }), resolve: async () => 'sha',
  } as unknown as CodeHost,
  trees: {
    name: 'fake',
    provision: async () => ({
      path: tempDir('igor-role-file-'), outbox: tempDir('igor-role-file-outbox-'), repo: 'o/r', changes: async () => [],
      release: async () => {},
    }),
  } as unknown as TreeProvider,
  destination: 'o/lore',
})

type Answer = 'skip' | 'proceed' | 'fail'

/** A triage that gives each item the answer under its number, or `skip` where there is none, and adds the numbers it was asked about to `asked`. */
function triager(answers: Record<number, Answer>, asked: number[]): NonNullable<CycleOptions['triage']> {
  return async (candidates) => {
    const batch = { results: [], failures: [], costUsd: 0, costUnreported: 0 } as Awaited<
      ReturnType<NonNullable<CycleOptions['triage']>>
    >
    for (const candidate of candidates) {
      const answer = answers[Number(candidate.native)] ?? 'skip'
      asked.push(Number(candidate.native))
      if (answer === 'fail') batch.failures.push({ candidate, error: new Error('overloaded') })
      else batch.results.push({ candidate, verdict: { outcome: answer, stage: 'model', reason: 'because' } })
    }
    return batch
  }
}

/**
 * Runs a cycle up to its save, unless `options` say otherwise. The test then calls `save`, with the numbers of
 * the items the cycle did not take.
 */
async function begin(
  who: Role, found: readonly Candidate[], answers: Record<number, Answer> = {}, options: Partial<CycleOptions> = {},
): Promise<{ asked: number[]; report: CycleReport; save: (...untaken: number[]) => Promise<unknown> }> {
  const asked: number[] = []
  const report = await planCycle(deps(found) as never, who, {
    identity: 'igor-bot', triage: triager(answers, asked), markAfterWork: true, ...options,
  })
  return { asked, report, save: async (...untaken) => report.settle?.(untaken.map((n) => `github:o/r#${n}`)) }
}

async function cycle(...args: Parameters<typeof begin>): Promise<{ asked: number[]; report: CycleReport }> {
  const { asked, report, save } = await begin(...args)
  await save()
  return { asked, report }
}

interface Stored { watermarks: Record<string, { lastSeen: string }>; carried?: Record<string, string[]> }
const pathOf = (name: string): string => `discovery/${name}.json`
const put = (name: string, content: string | Stored): void => {
  branch.files.set(pathOf(name), { content: typeof content === 'string' ? content : JSON.stringify(content), sha: 'put' })
}
const fileOf = (name: string): Stored => JSON.parse(branch.files.get(pathOf(name))!.content) as Stored
const markOf = (name: string, source: Source = SOURCE): string | undefined => fileOf(name).watermarks[sourceKey(source)]?.lastSeen
/** The content of a file with its mark `minutes` ago, carrying the items whose numbers are in `carried`. */
const marked = (minutes: number, carried: number[] = []): Stored => ({
  watermarks: { [sourceKey(SOURCE)]: { lastSeen: ago(minutes) } },
  ...(carried.length === 0 ? {} : { carried: { [sourceKey(SOURCE)]: carried.map((n) => `github:o/r#${n}`) } }),
})

beforeEach(() => {
  branch.files.clear()
  branch.writes.length = 0
  branch.answer = undefined
})

describe("a role's watermark", () => {
  // @scenario work-discovery: Seen items not re-triaged
  // @scenario work-discovery: New items picked up
  it('keeps an item it passed from being triaged again, and lets a newer one through', async () => {
    const found = [issue(1, 50)]
    expect((await cycle(role('backend'), found)).asked).toEqual([1])
    expect((await cycle(role('backend'), found)).asked).toEqual([])
    expect((await cycle(role('backend'), [...found, issue(2, 10)])).asked).toEqual([2])
  })

  // @scenario work-discovery: One role's lane rejection does not hide the item from another
  // @scenario work-discovery: An item a role's lane skipped is passed
  // The narrow role's watermark moves past the item, and the other role has a watermark of its own.
  it("passes an item its own lane rejected, which another role's cycle still offers", async () => {
    const found = [issue(1, 50, { labels: ['docs'] })]
    const { asked, report } = await cycle(role('narrow', { lane: { labels: { includes: [['code']] } } }), found)
    expect([asked, report.skippedLane]).toEqual([[], 1])
    expect(markOf('narrow')).toBe(ago(50))
    expect((await cycle(role('wide'), found)).asked).toEqual([1])
  })

  // @scenario work-discovery: A role added later does not inherit what it never considered
  // The added role is offered recent items that the first role's watermark has passed.
  it('does not move where a role added later starts with a first run of its own', async () => {
    const found = [issue(1, 8 * DAY), issue(2, 6 * DAY), issue(3, 50)]
    await cycle(role('first'), found)
    const before = branch.files.get(pathOf('first'))
    const { asked, report } = await cycle(role('second'), found)
    expect(asked).toEqual([2, 3])
    expect(report.coldStart).toBe(true)
    expect(branch.files.get(pathOf('first'))).toEqual(before)
  })

  // @scenario work-discovery: A renamed role starts again, and only it
  // @scenario work-discovery: A renamed role had left an old item untriaged
  it('stays behind where the role is renamed, and so does an old item the role had left untriaged', async () => {
    const found = [issue(1, 8 * DAY), issue(2, 50)]
    put('before', marked(9 * DAY))
    put('other', marked(20))
    const other = branch.files.get(pathOf('other'))
    await cycle(role('before'), found, {}, { budget: { exhausted: () => true } })
    // Under its old name, the role would still be offered both.
    expect((await begin(role('before'), found)).asked).toEqual([1, 2])

    const { asked, report } = await cycle(role('after'), found)
    expect([asked, report.coldStart]).toEqual([[2], true])
    expect((await cycle(role('after'), found)).asked).toEqual([])
    expect((await cycle(role('after'), found, {}, { sinceDays: 9 })).asked).toEqual([1, 2])
    expect((await cycle(role('after'), [issue(1, 5), issue(2, 50)])).asked).toEqual([1])
    expect(branch.files.get(pathOf('other'))).toEqual(other)
  })

  // @scenario work-discovery: A source the role no longer lists keeps its watermark
  it('is kept for a source that the role no longer lists', async () => {
    const dropped: Source = { ...SOURCE, query: 'label:dropped' }
    await cycle(role('backend', { sources: [SOURCE, dropped] }), [issue(1, 50)])
    await cycle(role('backend'), [issue(1, 50), issue(2, 10)])
    expect([markOf('backend', dropped), markOf('backend')]).toEqual([ago(50), ago(10)])
  })

  it("is in a file with the role's own name, where that name holds characters a URL gives a meaning to", async () => {
    const name = 'data eng #1? 100%'
    await cycle(role(name), [issue(1, 50)])
    expect(branch.writes).toContain(pathOf(name))
    expect((await cycle(role(name), [issue(1, 50)])).asked).toEqual([])
  })
})

describe('two cycles that have both read before either saves', () => {
  // @scenario work-discovery: Two roles save at once
  // The cycles overlap: each reads its file before either saves.
  it("leave each role's file with what that role saved", async () => {
    const backend = await begin(role('backend'), [issue(1, 50), issue(2, 40)], { 1: 'fail' })
    const frontend = await begin(role('frontend'), [issue(3, 30), issue(4, 20)], { 3: 'fail' })
    await backend.save()
    await frontend.save()
    expect([fileOf('backend'), fileOf('frontend')]).toEqual([marked(40, [1]), marked(20, [3])])
  })

  // @scenario work-discovery: Two processes of one role save in turn
  it('leave one file with the candidates that both began to carry, where the role is the same', async () => {
    const one = await begin(role('backend'), [issue(1, 50), issue(2, 40)], { 1: 'fail' })
    const other = await begin(role('backend'), [issue(3, 30), issue(4, 20)], { 3: 'fail' })
    await one.save()
    await other.save()
    expect(fileOf('backend')).toEqual(marked(20, [1, 3]))
  })

  // @scenario work-discovery: The cycle that saves later had left an item untaken
  it('leave the mark below an item that the one saving later chose and did not take', async () => {
    const found = [issue(1, 50)]
    const skipped = await begin(role('backend'), found)
    const chosen = await begin(role('backend'), found, { 1: 'proceed' })
    await skipped.save()
    expect(markOf('backend')).toBe(ago(50))
    await chosen.save(1)
    expect(Date.parse(markOf('backend')!)).toBeLessThan(Date.parse(ago(50)))
    expect((await cycle(role('backend'), found)).asked).toEqual([1])
  })
})

describe("a cycle whose first read of its role's file fails", () => {
  const FOUND = [issue(1, 8 * DAY), issue(2, 50), issue(3, 40), issue(4, 30)]
  /** What the file holds: a mark that has passed every item, and #1 still carried. */
  const BEFORE = marked(20, [1])
  const failFirstRead = (status: number): void => {
    let failed = false
    branch.answer = (path, method) => {
      if (failed || method !== 'GET' || path !== pathOf('backend')) return undefined
      failed = true
      return status
    }
  }
  beforeEach(() => put('backend', BEFORE))

  // @scenario work-discovery: The read at the start of a cycle fails
  it.each([500, 403, 429])('offers, claims and works items as a first run does, and leaves the file as it was: HTTP %i', async (status) => {
    failFirstRead(status)
    const asked: number[] = []
    const claimed: string[] = []
    const events: ServeEvent[] = []
    await serve(deps(FOUND, async (c) => { claimed.push(c.native); return true }), role('backend'), 'igor-bot', {
      maxCycles: 1, sleep: async () => {}, loreFor: () => '', triage: triager({ 2: 'proceed', 3: 'fail' }, asked),
      gate: async () => ({ exhausted: () => false, reason: '' }), onEvent: (e) => events.push(e),
      worker: async () => ({ result: 'no change needed', total_cost_usd: 0 }),
    })
    expect(asked).toEqual([2, 3, 4])
    expect(claimed).toEqual(['2'])
    expect(events.flatMap((e) => (e.kind === 'worked' ? [e.item.native] : []))).toEqual(['2'])
    const report = events.find((e) => e.kind === 'planned')!.report
    expect(report.coldStart).toBe(true)
    expect(failureLine(report.failures[0]!)).toBe(
      `could not read the discovery file of backend, so this cycle runs as a first run and leaves that file as it is: HTTP ${status}`)
    expect(events.some((e) => e.kind === 'cycle-failed')).toBe(false)
    expect(branch.writes).not.toContain(pathOf('backend'))
    expect(fileOf('backend')).toEqual(BEFORE)
    const records = [...branch.files].filter(([path]) => path.startsWith('decisions/')).map(([, file]) => file.content)
    expect(records.join('')).toContain('could not read the discovery file of backend')
  })

  it('writes nothing to the file either where the cycle saves before its items are worked', async () => {
    failFirstRead(502)
    const { asked, report } = await begin(role('backend'), FOUND, {}, { markAfterWork: false })
    expect(asked).toEqual([2, 3, 4])
    expect(report.settled).toEqual({ shed: [] })
    expect(fileOf('backend')).toEqual(BEFORE)
  })

  // @scenario work-discovery: A failed first read pushes out no carried candidate
  it('keeps a waiting candidate that failed calls about decided items would push out', async () => {
    const found = [issue(1, 8 * DAY), issue(2, 50), issue(3, 45), issue(4, 40), issue(5, 30)]
    failFirstRead(502)
    const { asked } = await cycle(role('backend'), found, { 2: 'fail', 3: 'fail', 4: 'fail' })
    expect(asked).toEqual([2, 3, 4, 5])
    expect(fileOf('backend')).toEqual(BEFORE)
    expect((await cycle(role('backend'), found)).asked).toEqual([1])
  })

  it('leaves the next cycle to go on from the file', async () => {
    failFirstRead(502)
    await cycle(role('backend'), FOUND, { 3: 'fail' })
    const next = await cycle(role('backend'), FOUND)
    expect([next.asked, next.report.coldStart]).toEqual([[1], false])
  })

  it('reports the failure in a preview', async () => {
    failFirstRead(502)
    const { report } = await begin(role('backend'), FOUND, {}, { preview: true })
    expect(report.failures.map((f) => f.entry.identity)).toEqual([{ status: 502 }])
    expect(branch.writes).toEqual([])
  })

  it('is not one that looks back a number of days, since that one never reads the file', async () => {
    failFirstRead(502)
    const { asked, report } = await cycle(role('backend'), FOUND, {}, { sinceDays: 9 })
    expect([asked, report.failures]).toEqual([[1, 2, 3, 4], []])
    expect(fileOf('backend')).toEqual(BEFORE)
  })
})

describe("a role's file that does not exist or is not valid JSON", () => {
  // @scenario work-discovery: There is no usable file
  it.each<[string, string | undefined]>([['does not exist', undefined], ['is not valid JSON', '{"watermarks":'], ['has no content', '']])(
    'counts as empty, and the save writes it: %s', async (_what, content) => {
      if (content !== undefined) put('backend', content)
      const { report } = await cycle(role('backend'), [issue(1, 50), issue(2, 40)], { 1: 'fail' })
      expect(report.failures.map(failureLine)).toEqual(['the triage call about github:o/r#1 failed: overloaded'])
      expect(report.coldStart).toBe(true)
      expect(fileOf('backend')).toEqual(marked(40, [1]))
    },
  )
})

describe('a source whose repository name credential redaction changes', () => {
  const ORG = 'acme-role-file-org'
  const source: Source = { ...SOURCE, repo: `${ORG}/r` }
  const backend = role('backend', { sources: [source] })
  const at = (n: number, minutes: number): Candidate => issue(n, minutes, { repo: source.repo })

  // @scenario task-execution: A watermark is found for a source whose repository name was redacted
  it('keeps its watermark, and its carried candidate until a cycle decides about that', async () => {
    rememberSecret(ORG)
    const found = [at(1, 50), at(2, 40)]
    const carried = { [sourceKey(source)]: ['github:[redacted]/r#1'] }
    await cycle(backend, found, { 1: 'fail' })
    expect(fileOf('backend')).toEqual({ watermarks: { [sourceKey(source)]: { lastSeen: ago(40) } }, carried })
    const again = await cycle(backend, found, { 1: 'fail' })
    expect([again.asked, again.report.coldStart, again.report.carried]).toEqual([[1], false, 1])
    expect(fileOf('backend').carried).toEqual(carried)
    expect((await cycle(backend, found)).asked).toEqual([1])
    expect(fileOf('backend')).not.toHaveProperty('carried')
    expect((await cycle(backend, found)).asked).toEqual([])
  })

  it('stops carrying a candidate that its query no longer returns', async () => {
    rememberSecret(ORG)
    await cycle(backend, [at(1, 50), at(2, 40)], { 1: 'fail' })
    await cycle(backend, [at(2, 40)])
    expect(fileOf('backend')).not.toHaveProperty('carried')
  })

  it('loses no item where Igor first reads the secret after the search', async () => {
    const late: Source = { ...SOURCE, repo: 'acme-read-late-org/r' }
    const key = sourceKey(late).replace('acme-read-late-org', '[redacted]')
    put('backend', { watermarks: { [key]: { lastSeen: ago(9 * DAY) } }, carried: { [key]: ['github:[redacted]/r#1'] } })
    const found = [[1, 10 * DAY], [2, 8 * DAY], [3, 50], [4, 40]].map(([n, minutes]) => issue(n!, minutes!, { repo: late.repo }))
    const who = role('backend', { sources: [late] })
    await cycle(who, found, { 3: 'fail' }, {
      gate: async () => { rememberSecret('acme-read-late-org'); return { exhausted: () => false, reason: '' } },
    })
    expect(fileOf('backend').carried).toEqual({ [key]: ['github:[redacted]/r#1'] })
    // Before it read the secret, the cycle found no mark for the source, so it ran as a first run and did not
    // offer #2, which is too old for one. The mark it saved waits below #2.
    expect((await cycle(who, found)).asked).toEqual([1, 2, 3, 4])
  })
})
