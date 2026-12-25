import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * GitHub, in memory. It answers the requests `state.ts` makes: for the repository, a branch
 * ref, a tree or a blob by sha, and a file by path, read or written whole.
 */
const files = new Map<string, string>()
const puts: { path: string; content: string; sha?: string }[] = []
const reads: string[] = []

/** Paths GitHub fails to serve, trees it cuts short, and files it answers for with no content. */
const broken = new Set<string>()
const truncated = new Set<string>()
const unencoded = new Set<string>()
/** What GitHub's `Date` header says. */
let githubNow: number | undefined
/** Whether GitHub answers for this repository as though it did not exist. */
let hidden = false
/** Files being read at this moment, and the most there have been. */
let reading = 0
let mostReading = 0

class FakeGhError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}

function shaOf(path: string): string {
  return `sha-${path}-${files.get(path)?.length ?? 0}`
}

function read(path: string, jq: string | undefined): unknown {
  reads.push(path)
  if (broken.has(path)) throw new FakeGhError('unavailable', 502)
  const content = files.get(path)
  if (content !== undefined) {
    if (unencoded.has(path)) return { content: '', encoding: 'none', sha: shaOf(path) }
    const encoded = Buffer.from(content, 'utf8').toString('base64')
    return jq === '{sha}' ? { sha: shaOf(path) } : { content: encoded, sha: shaOf(path) }
  }
  throw new FakeGhError('not found', 404)
}

/** A tree by sha: the commit's root, or `tree-<dir>`. Entries come in no order to rely on. */
function treeOf(sha: string): unknown {
  if (broken.has(sha)) throw new FakeGhError('unavailable', 502)
  const prefix = sha === 'commit' ? '' : `${sha.slice('tree-'.length)}/`
  const names = new Map<string, string>()
  for (const path of files.keys()) {
    if (!path.startsWith(prefix)) continue
    const [name, ...rest] = path.slice(prefix.length).split('/')
    names.set(name!, rest.length === 0 ? 'blob' : 'tree')
  }
  return {
    truncated: truncated.has(sha),
    tree: [...names].map(([path, type]) => ({ path, type, sha: `tree-${prefix}${path}` })).reverse(),
  }
}

vi.mock('../src/gh.js', () => ({
  GhError: FakeGhError,
  ghDated: async (args: readonly string[]) => {
    reads.push('ref')
    if (broken.has('ref')) throw new FakeGhError('unavailable', 502)
    if (files.size === 0 || hidden) throw new FakeGhError('not found', 404)
    expect(args[1]).toMatch(/\/git\/ref\/heads\//)
    return { body: { sha: 'commit' }, ...(githubNow === undefined ? {} : { date: githubNow }) }
  },
  gh: async (args: readonly string[], input?: string) => {
    const endpoint = args[1] ?? ''
    if (endpoint.includes('/git/ref/heads/')) return { ref: 'refs/heads/igor-state' }
    if (endpoint === 'repos/o/r') {
      if (hidden) throw new FakeGhError('not found', 404)
      return { name: 'r' }
    }
    const blob = /\/git\/blobs\/(.+)$/.exec(endpoint)
    if (blob !== null) {
      const path = [...files.keys()].find((p) => shaOf(p) === blob[1])!
      return { content: Buffer.from(files.get(path)!, 'utf8').toString('base64') }
    }
    const tree = /\/git\/trees\/(.+)$/.exec(endpoint)
    if (tree !== null) return treeOf(tree[1] as string)
    const contents = /^repos\/[^/]+\/[^/]+\/contents\/(.+?)(?:\?ref=.+)?$/.exec(endpoint)
    if (contents === null) throw new FakeGhError(`unexpected endpoint: ${endpoint}`)
    const path = decodeURIComponent(contents[1] as string)
    if (args.includes('PUT')) {
      const body = JSON.parse(input ?? '{}') as { content: string; sha?: string }
      const content = Buffer.from(body.content, 'base64').toString('utf8')
      puts.push({ path, content, ...(body.sha === undefined ? {} : { sha: body.sha }) })
      files.set(path, content)
      return { content: { path } }
    }
    reading += 1
    mostReading = Math.max(mostReading, reading)
    await Promise.resolve()
    reading -= 1
    const jqAt = args.indexOf('--jq')
    return read(path, jqAt === -1 ? undefined : args[jqAt + 1])
  },
}))

const { appendRecord, clockOffset, forgetSettledPartitions, partitionPath, readLog } = await import('../src/state.js')
const { parseNdjson } = await import('../src/budget.js')

function at(iso: string): void {
  vi.setSystemTime(Date.parse(iso))
}

beforeEach(() => {
  files.clear()
  puts.length = 0
  reads.length = 0
  broken.clear()
  truncated.clear()
  unencoded.clear()
  githubNow = undefined
  hidden = false
  mostReading = 0
  forgetSettledPartitions()
  vi.useFakeTimers()
  return () => vi.useRealTimers()
})

describe('partition paths', () => {
  it('puts a record in its UTC day', () => {
    expect(partitionPath('decisions.ndjson', '2026-09-15T04:31:00.000Z')).toBe('decisions/2026-09-15.ndjson')
  })

  it('sorts by name in the order it happened', () => {
    const days = ['2026-10-01', '2026-09-30', '2026-09-09'].map((d) => partitionPath('executions.ndjson', `${d}T00:00:00Z`))
    expect([...days].sort()).toEqual([
      'executions/2026-09-09.ndjson',
      'executions/2026-09-30.ndjson',
      'executions/2026-10-01.ndjson',
    ])
  })
})

describe('appending a record', () => {
  it('writes to the day partition, never the log path', async () => {
    at('2026-09-15T04:31:00Z')
    await appendRecord('o/r', 'decisions.ndjson', { role: 'triage' }, 'Triage decisions')

    expect(puts.map((p) => p.path)).toEqual(['decisions/2026-09-15.ndjson'])
    expect(files.has('decisions.ndjson')).toBe(false)
  })

  it('re-uploads only the day it is appending to', async () => {
    at('2026-09-15T01:00:00Z')
    await appendRecord('o/r', 'decisions.ndjson', { n: 1 }, 'first')
    at('2026-09-16T01:00:00Z')
    await appendRecord('o/r', 'decisions.ndjson', { n: 2 }, 'second')
    at('2026-09-16T02:00:00Z')
    await appendRecord('o/r', 'decisions.ndjson', { n: 3 }, 'third')

    const last = puts.at(-1)
    expect(last?.path).toBe('decisions/2026-09-16.ndjson')
    expect(parseNdjson<{ n: number }>(last?.content ?? '').map((r) => r.n)).toEqual([2, 3])
  })

  it('stamps a record with the day it is filed under', async () => {
    at('2026-09-15T23:59:59.999Z')
    await appendRecord('o/r', 'executions.ndjson', { item: 'a' }, 'one')

    const [record] = parseNdjson<{ at: string }>(files.get('executions/2026-09-15.ndjson') ?? '')
    expect(record?.at.slice(0, 10)).toBe('2026-09-15')
  })

  it('keeps the existing partition sha, so a concurrent write still conflicts', async () => {
    at('2026-09-15T01:00:00Z')
    await appendRecord('o/r', 'firings.ndjson', { item: 'a' }, 'one')
    await appendRecord('o/r', 'firings.ndjson', { item: 'b' }, 'two')

    expect(puts[0]?.sha).toBeUndefined()
    expect(puts[1]?.sha).toBe(`sha-firings/2026-09-15.ndjson-${puts[0]?.content.length ?? 0}`)
  })
})

describe('the identifier every row carries', () => {
  // @scenario stuck-conditions: A run row and a check row carry identifiers
  it('is unique to the row, whatever kind it is', async () => {
    at('2026-09-15T01:00:00Z')
    await appendRecord('o/r', 'executions.ndjson', { item: 'a' }, 'a run')
    await appendRecord('o/r', 'executions.ndjson', { kind: 'check', key: 'app:web:credential' }, 'a check')
    const ids = parseNdjson<{ id: string }>(files.get('executions/2026-09-15.ndjson') ?? '').map((r) => r.id)
    expect(ids).toHaveLength(2)
    expect(ids.every((id) => typeof id === 'string' && id !== '')).toBe(true)
    expect(new Set(ids).size).toBe(2)
  })

  it('is the one its writer chose, where the writer had to know it first', async () => {
    at('2026-09-15T01:00:00Z')
    await appendRecord('o/r', 'executions.ndjson', { id: 'mine', kind: 'probe' }, 'a probe')
    expect(files.get('executions/2026-09-15.ndjson')).toContain('"id":"mine"')
  })
})

describe("this machine's clock against GitHub's", () => {
  const NOON = Date.parse('2026-09-15T12:00:00Z')
  beforeEach(() => {
    vi.setSystemTime(NOON)
    files.set('README.md', 'state')
  })

  it('is measured as the answer arrives, ahead or behind', async () => {
    githubNow = NOON - 180_000
    expect(await clockOffset('o/r')).toBe(180_000)
    githubNow = NOON + 60_000
    expect(await clockOffset('o/r')).toBe(-60_000)
  })

  it('is measured by a read of the log too, and stands where GitHub then does not answer', async () => {
    githubNow = NOON - 90_000
    await readLog('o/r', 'executions.ndjson')
    broken.add('ref')
    expect(await clockOffset('o/r')).toBe(90_000)
  })
})

describe('reading a log', () => {
  it('spans partitions, oldest first', async () => {
    for (const [day, n] of [
      ['2026-09-14', 1],
      ['2026-09-15', 2],
      ['2026-10-02', 3],
    ] as const) {
      at(`${day}T09:00:00Z`)
      await appendRecord('o/r', 'executions.ndjson', { n }, 'append')
    }

    const records = parseNdjson<{ n: number }>(await readLog('o/r', 'executions.ndjson'))
    expect(records.map((r) => r.n)).toEqual([1, 2, 3])
  })

  it('ignores an unpartitioned file, which nothing writes', async () => {
    // Partitioning landed before anyone ran Igor, so a flat log is debris from a dry run
    // rather than history. Reading it would cost a request per gate check forever.
    files.set('executions.ndjson', '{"n":0}\n')
    at('2026-09-15T09:00:00Z')
    await appendRecord('o/r', 'executions.ndjson', { n: 1 }, 'append')

    const records = parseNdjson<{ n: number }>(await readLog('o/r', 'executions.ndjson'))
    expect(records.map((r) => r.n)).toEqual([1])
  })

  it('separates parts whose last line lost its newline', async () => {
    files.set('executions/2026-09-14.ndjson', '{"n":0}')
    files.set('executions/2026-09-15.ndjson', '{"n":1}')
    expect(parseNdjson<{ n: number }>(await readLog('o/r', 'executions.ndjson')).map((r) => r.n)).toEqual([0, 1])
  })

  it('is empty when there is no state branch, or the branch holds no such log', async () => {
    expect(await readLog('o/r', 'decisions.ndjson')).toBe('')
    files.set('README.md', 'state')
    expect(await readLog('o/r', 'decisions.ndjson')).toBe('')
  })

  // @scenario stuck-conditions: A row accepted late into the earlier day comes first in storage order
  // The late row follows the earlier day's other rows, ahead of every row of the next day.
  it('returns an earlier day first, whenever its rows landed and whatever they are stamped', async () => {
    files.set('executions/2026-09-15.ndjson', '{"n":"next day","at":"2026-09-15T00:00:01Z"}\n')
    files.set('executions/2026-09-14.ndjson', '{"n":"first","at":"2026-09-14T09:00:00Z"}\n')
    at('2026-09-14T23:59:59Z')
    await appendRecord('o/r', 'executions.ndjson', { n: 'late' }, 'append')
    const records = parseNdjson<{ n: string }>(await readLog('o/r', 'executions.ndjson'))
    expect(records.map((r) => r.n)).toEqual(['first', 'late', 'next day'])
  })

  // @scenario stuck-conditions: A partition that cannot be read fails the read
  it.each(['executions/2026-09-15.ndjson', 'executions/2026-09-14.ndjson', 'ref', 'commit', 'tree-executions'])(
    'throws where %s cannot be read, rather than return a shorter log',
    async (path) => {
      files.set('executions/2026-09-14.ndjson', '{"n":14}\n')
      files.set('executions/2026-09-15.ndjson', '{"n":15}\n')
      broken.add(path)
      await expect(readLog('o/r', 'executions.ndjson')).rejects.toThrow('unavailable')
    },
  )

  it('reads the log it is asked for and nothing else on the branch', async () => {
    files.set('decisions/2026-09-13.ndjson', '{"log":"decisions"}\n')
    files.set('executions/2026-09-14.ndjson', '{"log":"executions"}\n')
    files.set('executions/notes.txt', '{"log":"notes"}\n')
    for (const log of ['decisions', 'executions']) {
      expect(parseNdjson(await readLog('o/r', `${log}.ndjson`))).toEqual([{ log }])
    }
  })

  it('throws on a tree GitHub cut short, which would hide a day', async () => {
    files.set('executions/2026-09-15.ndjson', '{"n":15}\n')
    truncated.add('tree-executions')
    await expect(readLog('o/r', 'executions.ndjson')).rejects.toThrow('too large')
  })

  it('reads and appends to a partition over 1 MB, which the Contents API answers for with no content', async () => {
    at('2026-09-15T12:00:00Z')
    files.set('executions/2026-09-15.ndjson', '{"n":15}\n')
    unencoded.add('executions/2026-09-15.ndjson')
    expect(parseNdjson(await readLog('o/r', 'executions.ndjson'))).toEqual([{ n: 15 }])
    await appendRecord('o/r', 'executions.ndjson', { n: 16 }, 'another row')
    expect(parseNdjson<{ n: number }>(await readLog('o/r', 'executions.ndjson')).map((r) => r.n)).toEqual([15, 16])
  })

  it('throws where GitHub hides the whole repository, which it answers as it does a missing branch', async () => {
    files.set('executions/2026-09-15.ndjson', '{"n":15}\n')
    hidden = true
    await expect(readLog('o/r', 'executions.ndjson')).rejects.toThrow('not found')
  })

  // @scenario stuck-conditions: A log of more than 1,000 partitions is listed whole
  it('lists every one of more than 1,000 partitions', async () => {
    const first = Date.parse('2024-01-01T00:00:00Z')
    for (let i = 0; i < 1100; i++) {
      files.set(`executions/${new Date(first + i * 86_400_000).toISOString().slice(0, 10)}.ndjson`, `{"n":${i}}\n`)
    }
    const records = parseNdjson<{ n: number }>(await readLog('o/r', 'executions.ndjson'))
    expect(records.map((r) => r.n)).toEqual([...Array(1100).keys()])
    // GitHub refuses more than 100 requests at once, and one refused day fails the whole read. A gate
    // reads two logs together, so 40 here is 80 there.
    expect(mostReading).toBeLessThanOrEqual(40)
  })
})

describe('re-reading a log', () => {
  const NOW = Date.parse('2026-09-15T12:00:00.000Z')

  beforeEach(() => {
    files.set('decisions/2026-09-12.ndjson', '{"day":12}\n')
    files.set('decisions/2026-09-13.ndjson', '{"day":13}\n')
    files.set('decisions/2026-09-14.ndjson', '{"day":14}\n')
    files.set('decisions/2026-09-15.ndjson', '{"day":15}\n')
  })

  it('reads a day before yesterday once however often the log is read', async () => {
    // loadSpend runs on every budget gate and serve gates once per item, so an uncached read
    // costs a request per day of history on every item worked.
    await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)
    reads.length = 0
    await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)
    expect(reads).not.toContain('decisions/2026-09-13.ndjson')
    expect(reads).not.toContain('decisions/2026-09-12.ndjson')
    expect(reads).toContain('decisions/2026-09-14.ndjson')
    expect(reads).toContain('decisions/2026-09-15.ndjson')
  })

  // @scenario stuck-conditions: A row landed in today's partition is read
  it("shows a row another Igor landed in today's partition since the last read", async () => {
    await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)
    files.set('decisions/2026-09-15.ndjson', '{"day":15}\n{"probe":"theirs"}\n')
    expect(await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)).toContain('theirs')
  })

  // @scenario stuck-conditions: A row accepted late into yesterday's partition is read
  it("shows a row accepted late into yesterday's partition", async () => {
    await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)
    files.set('decisions/2026-09-14.ndjson', '{"day":14}\n{"probe":"late"}\n')
    expect(await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)).toContain('late')
  })

  // @scenario stuck-conditions: A later day's partition from a host whose clock is ahead is read
  // Later, that is, than the reader's own today.
  it("shows a row filed in a partition dated after the reader's today", async () => {
    await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)
    files.set('decisions/2026-09-16.ndjson', '{"probe":"ahead"}\n')
    expect(await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)).toContain('ahead')
    files.set('decisions/2026-09-16.ndjson', '{"probe":"ahead"}\n{"probe":"again"}\n')
    expect(await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)).toContain('again')
  })

  it('returns the same content cached as it did uncached', async () => {
    const first = await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)
    expect(await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)).toBe(first)
  })

  it('does not serve one repository a partition cached for another', async () => {
    await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)
    files.set('decisions/2026-09-13.ndjson', '{"day":13,"other":true}\n')
    forgetSettledPartitions()
    expect(await readLog('o/other', 'decisions.ndjson', 'igor-state', NOW)).toContain('"other":true')
  })

  it('reads yesterday again once it is no longer today', async () => {
    // A partition cached while it was still today would freeze at whatever it held then.
    const yesterday = Date.parse('2026-09-14T12:00:00.000Z')
    await readLog('o/r', 'decisions.ndjson', 'igor-state', yesterday)
    files.set('decisions/2026-09-14.ndjson', '{"day":14,"later":true}\n')
    expect(await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)).toContain('"later":true')
  })
})
