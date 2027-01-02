import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, Source, Tracker } from '../src/adapter.js'
import type { CycleOptions } from '../src/loop.js'
import type { Role } from '../src/role.js'

/**
 * Processes that share a state branch, saving marks and carried candidates while others do.
 *
 * Only `gh` is faked, so these tests run the real reads and writes of the state file.
 */
const branch = vi.hoisted(() => ({
  files: new Map<string, { content: string; sha: string }>(),
  writes: 0,
  /** Set to answer every write of the discovery state with an error, after making it (`landed`) or without (`dropped`). */
  failWrite: undefined as 'landed' | 'dropped' | undefined,
  turn: undefined as (() => Promise<void> | void) | undefined,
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
      const path = /\/contents\/([^?]+)/.exec(endpoint)?.[1]
      if (path === undefined) throw new GhError(`unexpected endpoint: ${endpoint}`)
      if (path === 'discovery/triage.json') await branch.turn?.()
      const file = branch.files.get(path)
      if (!args.includes('PUT')) {
        if (file === undefined) throw new GhError('HTTP 404', 404)
        return { content: Buffer.from(file.content).toString('base64'), sha: file.sha }
      }
      const body = JSON.parse(input ?? '{}') as { content: string; sha?: string }
      if (file !== undefined && body.sha === undefined) throw new GhError('"sha" wasn\'t supplied', 422)
      if (body.sha !== file?.sha) throw new GhError(`${path} does not match ${body.sha}`, 409)
      const fault = path === 'discovery/triage.json' ? branch.failWrite : undefined
      if (fault === 'dropped') throw new GhError('HTTP 502', 502)
      branch.writes += 1
      branch.files.set(path, { content: Buffer.from(body.content, 'base64').toString(), sha: `s${branch.writes}` })
      if (fault === 'landed') throw new GhError('HTTP 502', 502)
      return {}
    },
  }
})

const { planCycle } = await import('../src/loop.js')
const { rememberSecret } = await import('../src/redact.js')
const { sourceKey, updateDiscoveryState } = await import('../src/discovery.js')

const SOURCES: Source[] = ['label:one', 'label:two'].map((query) => ({ tracker: 'github', repo: 'o/r', query }))
const ROLE = {
  name: 'triage', sources: SOURCES, lane: {}, instructions: [], reviewers: [], allow: ['comment'], commands: [],
  settleSeconds: 0, cooldownMinutes: 60, pollMinutes: 10,
} as unknown as Role
const BEGAN = Date.now() - 24 * 60 * 60_000

/** A small seeded generator (mulberry32), so a failure names the seed that repeats it. */
function random(seed: number): (below: number) => number {
  let a = seed
  return (below) => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * below)
  }
}

interface Item {
  n: number
  updated: number
  /** Which of the two queries return it. */
  matches: [boolean, boolean]
}

type Stored = { watermarks: Record<string, { lastSeen: string }>; carried?: Record<string, string[]> }

/**
 * Runs one random schedule: each process runs three cycles, and waits for its turn before each
 * request about the state file, each search and each batch of triage calls. A generator seeded with
 * `seed` picks which process goes next, and sometimes edits an item before it does.
 *
 * - `lost`: the items that the next cycle would not offer, although nobody decided about their current
 *   version and no cycle reported giving it up.
 * - `repeated`: the versions triage was asked about again after a cycle had decided about them.
 *
 * `calm` leaves out three things that can rightly repeat a question: a call cap that leaves items out,
 * an item triage said to proceed with that the cycle's caller did not work, and an edit between a cycle's
 * two searches. After such an edit the first search holds the older version, so its source's mark stays
 * below the newer one, and the next cycle asks about that again.
 */
async function run(seed: number, processes: number, calm = false): Promise<{ lost: string[]; repeated: string[] }> {
  const pick = random(seed)
  let clock = 0
  const tick = (): number => BEGAN + (clock += 1) * 60_000
  branch.files.clear()
  branch.files.set('discovery/triage.json', {
    content: JSON.stringify({ watermarks: Object.fromEntries(SOURCES.map((s) => [sourceKey(s), { lastSeen: new Date(tick()).toISOString() }])) }),
    sha: 's',
  })
  const items: Item[] = Array.from({ length: 7 }, (_, i) => ({ n: i + 1, updated: tick(), matches: [true, pick(3) === 0] }))
  const id = (n: number): string => `github:o/r#${n}`
  const decided = new Set<string>()
  const shed = new Set<string>()
  const repeated: string[] = []

  const parked: { go: () => void; betweenSearches: boolean }[] = []
  const turn = (betweenSearches = false): Promise<void> =>
    new Promise((resolve) => parked.push({ go: resolve, betweenSearches }))
  branch.turn = () => turn()

  const cycle = async (): Promise<void> => {
    const seen = new Map<string, string>()
    const tracker = {
      name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true }, holder: 'igor:triage',
      directed: async () => [], holderSetBy: async () => undefined, commentsSince: async () => [],
      search: async (source: Source) => {
        const which = SOURCES.findIndex((s) => s.query === source.query)
        await turn(which === 1)
        return items.filter((i) => i.matches[which]).map((i): Candidate => {
          const at = new Date(i.updated).toISOString()
          seen.set(`${sourceKey(source)} ${id(i.n)}`, at)
          return {
            id: id(i.n), tracker: 'github', repo: 'o/r', native: String(i.n), url: '', title: '', body: '', author: 'reporter',
            state: 'open', labels: [], assignees: [], holders: [], paths: [], createdAt: at, updatedAt: at, ageDays: 0, idleDays: 0,
          } as unknown as Candidate
        })
      },
    } as unknown as Tracker
    const triage: CycleOptions['triage'] = async (candidates) => {
      await turn()
      const outage = pick(4) === 0
      const batch = { results: [], failures: [], costUsd: 0, costUnreported: 0 } as Awaited<
        ReturnType<NonNullable<CycleOptions['triage']>>
      >
      for (const candidate of candidates) {
        if (decided.has(`${candidate.id} ${candidate.updatedAt}`)) repeated.push(`${candidate.id} ${candidate.updatedAt}`)
        const answer = outage ? 'fail' : (['fail', 'skip', 'skip', 'proceed'] as const)[pick(4)]!
        if (answer === 'fail') batch.failures.push({ candidate, error: new Error('overloaded') })
        else batch.results.push({ candidate, verdict: { outcome: answer, stage: 'model', reason: '' } })
      }
      return batch
    }
    const report = await planCycle({ tracker, codeHost: {}, trees: {}, destination: 'o/lore' } as never, ROLE, {
      identity: 'igor-bot', triage, markAfterWork: true, limit: calm ? 100 : 3 + pick(6),
    })
    const untaken = new Set(report.toClaim.filter(() => !calm && pick(3) === 0).map((c) => c.candidate.id))
    for (const v of report.verdicts) if (!untaken.has(v.candidate.id)) decided.add(`${v.candidate.id} ${v.candidate.updatedAt}`)
    const settled = await report.settle!([...untaken])
    for (const s of settled.shed) shed.add(`${s.source} ${s.item} ${seen.get(`${s.source} ${s.item}`)}`)
  }

  let running = processes
  let failed: unknown
  for (let p = 0; p < processes; p += 1) {
    void (async () => { for (let c = 0; c < 3; c += 1) await cycle() })()
      .catch((error: unknown) => { failed = error })
      .finally(() => { running -= 1 })
  }
  while (running > 0) {
    await new Promise((resolve) => setImmediate(resolve))
    if (parked.length === 0) continue
    if (pick(8) === 0 && !(calm && parked[0]!.betweenSearches)) {
      const item = items[pick(items.length)]!
      item.updated = tick()
      if (pick(3) === 0) item.matches[pick(2)] = pick(2) === 0
    }
    parked.splice(pick(parked.length), 1)[0]!.go()
  }
  if (failed !== undefined) throw failed

  const state = JSON.parse(branch.files.get('discovery/triage.json')!.content) as Stored
  const lost = SOURCES.flatMap((source, which) => {
    const key = sourceKey(source)
    return items.filter((i) => i.matches[which]).flatMap((i) => {
      const version = `${id(i.n)} ${new Date(i.updated).toISOString()}`
      const offered = i.updated > Date.parse(state.watermarks[key]!.lastSeen) || state.carried?.[key]?.includes(id(i.n)) === true
      return offered || decided.has(version) || shed.has(`${key} ${version}`) ? [] : [`${source.query} ${version}`]
    })
  })
  return { lost, repeated }
}

const SEEDS = Array.from({ length: Number(process.env['SEEDS'] ?? 150) }, (_, i) => i + 1)

describe('in any order of two processes\' cycles', () => {
  it.each([1, 2])('loses no item that nobody decided about, with %i process(es)', async (processes) => {
    for (const seed of SEEDS) expect(await run(seed, processes), `seed ${seed}`).toMatchObject({ lost: [] })
  }, 100_000)

  it('asks once about each version one process decides about', async () => {
    for (const seed of SEEDS) expect(await run(seed, 1, true), `seed ${seed}`).toMatchObject({ lost: [], repeated: [] })
  }, 100_000)
})

describe('saving while another process of the role saves', () => {
  const MINE = 'mine'
  const save = (mark: string) =>
    updateDiscoveryState('o/lore', 'triage', (file) => ({
      state: { ...file, watermarks: { ...file.watermarks, [MINE]: { lastSeen: mark } } },
    }))
  const put = (state: unknown): void => {
    branch.writes += 1
    branch.files.set('discovery/triage.json', { content: JSON.stringify(state), sha: `s${branch.writes}` })
  }
  const theirs = (n: number): Stored => ({
    watermarks: { theirs: { lastSeen: `their mark ${n}` } }, carried: { theirs: [`github:o/other#${n}`] },
  })
  const now = (): unknown => JSON.parse(branch.files.get('discovery/triage.json')!.content)

  beforeEach(() => {
    branch.files.clear()
    branch.turn = undefined
    branch.failWrite = undefined
  })

  // A save makes three requests about the file: it reads the content, reads it again to check that
  // it is unchanged, and writes.
  // @scenario work-discovery: Another source's carried candidates are left alone
  // @scenario work-discovery: Another process saves while a save is under way
  it.each([2, 3])('keeps what the other process saved just before request %i of this save', async (when) => {
    put(theirs(1))
    let requests = 0
    branch.turn = () => { if ((requests += 1) === when) put(theirs(2)) }
    await save('my mark')
    expect(now()).toEqual({ ...theirs(2), watermarks: { ...theirs(2).watermarks, [MINE]: { lastSeen: 'my mark' } } })
  })

  it('keeps what the other process saved where the file did not exist before', async () => {
    let requests = 0
    branch.turn = () => { if ((requests += 1) === 3) put(theirs(1)) }
    await save('my mark')
    expect(now()).toMatchObject({ ...theirs(1), watermarks: { ...theirs(1).watermarks, [MINE]: { lastSeen: 'my mark' } } })
  })

  it('returns what it worked out for the write that landed, where the answer to that write was lost', async () => {
    put({ watermarks: {}, carried: { [MINE]: ['github:o/r#1', 'github:o/r#2'] } })
    branch.failWrite = 'landed'
    const saved = await updateDiscoveryState('o/lore', 'triage', (file) => ({
      state: { ...file, carried: { [MINE]: ['github:o/r#2'] } },
      shed: (file.carried?.[MINE] ?? []).filter((id) => id === 'github:o/r#1'),
    }))
    expect(saved.shed).toEqual(['github:o/r#1'])
  })

  it('does so where the write redacted what it saved', async () => {
    rememberSecret('acme-lost-answer')
    branch.failWrite = 'landed'
    const state = { watermarks: {}, carried: { [MINE]: ['github:acme-lost-answer/r#1'] } }
    expect((await updateDiscoveryState('o/lore', 'triage', () => ({ state }))).state).toBe(state)
    expect(now()).toMatchObject({ carried: { [MINE]: ['github:[redacted]/r#1'] } })
  })

  it('gives the error where the write did not land', async () => {
    put(theirs(1))
    branch.failWrite = 'dropped'
    await expect(save('my mark')).rejects.toThrow('HTTP 502')
    expect(now()).toEqual(theirs(1))
  })

  // @scenario work-discovery: Other saves land first every time
  it('gives up, and writes nothing, where every try is overtaken', async () => {
    put(theirs(1))
    let requests = 0
    branch.turn = () => { put(theirs(requests += 1)) }
    await expect(save('my mark')).rejects.toThrow(/changed since it was read/)
    expect(requests).toBe(10)
    expect(now()).toEqual(theirs(10))
  })
})
