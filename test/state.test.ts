import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The Contents API, in memory. Only what `state.ts` asks of it: a branch ref, a file read by
 * path, a directory read as a listing, and a PUT that replaces a file whole.
 */
const files = new Map<string, string>()
const puts: { path: string; content: string; sha?: string }[] = []
const reads: string[] = []

class FakeGhError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}
/** Set to make every read get no answer. */
let down = false
/** Whether the state branch exists. */
let branched = true

function shaOf(path: string): string {
  return `sha-${path}-${files.get(path)?.length ?? 0}`
}

function read(path: string, jq: string | undefined): unknown {
  reads.push(path)
  if (down) throw new FakeGhError('HTTP 502', 502)
  const content = files.get(path)
  if (content !== undefined) {
    const encoded = Buffer.from(content, 'utf8').toString('base64')
    return jq === '{sha}' ? { sha: shaOf(path) } : { content: encoded, sha: shaOf(path) }
  }
  const prefix = `${path}/`
  const children = [...files.keys()].filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
  if (children.length === 0) throw new FakeGhError('404', 404)
  // Returned in an order no reader may rely on.
  return children
    .map((p) => ({ name: p.slice(prefix.length), path: p, type: 'file' }))
    .sort((a, b) => b.name.localeCompare(a.name))
}

vi.mock('../src/gh.js', () => ({
  GhError: FakeGhError,
  gh: async (args: readonly string[], input?: string) => {
    const endpoint = args[1] ?? ''
    if (endpoint.includes('/git/ref/heads/')) {
      if (branched) return { ref: 'refs/heads/igor-state' }
      throw new FakeGhError('404', 404)
    }
    if (endpoint.endsWith('/git/trees') || endpoint.endsWith('/git/commits')) return { sha: 'made' }
    if (endpoint.endsWith('/git/refs')) {
      branched = true
      return {}
    }
    const contents = /^repos\/[^/]+\/[^/]+\/contents\/(.+?)(?:\?ref=.+)?$/.exec(endpoint)
    if (contents === null) throw new FakeGhError(`unexpected endpoint: ${endpoint}`)
    const path = decodeURIComponent(contents[1] as string)
    if (args.includes('PUT')) {
      if (!branched) throw new FakeGhError('404', 404)
      const body = JSON.parse(input ?? '{}') as { content: string; sha?: string }
      const content = Buffer.from(body.content, 'base64').toString('utf8')
      puts.push({ path, content, ...(body.sha === undefined ? {} : { sha: body.sha }) })
      files.set(path, content)
      return { content: { path } }
    }
    const jqAt = args.indexOf('--jq')
    return read(path, jqAt === -1 ? undefined : args[jqAt + 1])
  },
}))

const { appendRecord, forgetSettledPartitions, partitionPath, readLog, readState, writeState } = await import('../src/state.js')
const { parseNdjson } = await import('../src/budget.js')

function at(iso: string): void {
  vi.setSystemTime(Date.parse(iso))
}

beforeEach(() => {
  files.clear()
  puts.length = 0
  reads.length = 0
  forgetSettledPartitions()
  down = false
  branched = true
  vi.useFakeTimers()
  return () => vi.useRealTimers()
})

describe('reading a document the caller will write back', () => {
  it('refuses to take an outage for an absent file, which every other caller may', async () => {
    files.set('discovery/triage.json', '{"watermarks":{}}')
    down = true
    expect(await readState('o/r', 'discovery/triage.json')).toBeUndefined()
    await expect(readState('o/r', 'discovery/triage.json', undefined, 'refuse')).rejects.toThrow('HTTP 502')
  })

  it('takes a missing file, or one that is not JSON, for an absent one', async () => {
    expect(await readState('o/r', 'discovery/triage.json', undefined, 'refuse')).toBeUndefined()
    files.set('discovery/triage.json', '{"watermarks":')
    expect(await readState('o/r', 'discovery/triage.json', undefined, 'refuse')).toBeUndefined()
  })
})

describe('writing a document', () => {
  it('makes no commit where nothing changed', async () => {
    files.set('discovery/triage.json', '{"watermarks":{}}')
    await writeState('o/r', 'discovery/triage.json', { watermarks: {} }, 'm')
    expect(puts).toEqual([])
    await writeState('o/r', 'discovery/triage.json', { watermarks: { a: 1 } }, 'm')
    expect(puts).toHaveLength(1)
  })

  it('replaces a file that is not JSON, naming the sha GitHub requires of a replacement', async () => {
    files.set('discovery/triage.json', '{"watermarks":')
    const sha = shaOf('discovery/triage.json')
    await writeState('o/r', 'discovery/triage.json', { watermarks: {} }, 'm', undefined, { content: undefined })
    expect(puts).toEqual([expect.objectContaining({ path: 'discovery/triage.json', sha })])
  })

  it('creates the state branch where there is none', async () => {
    branched = false
    await writeState('o/r', 'discovery/triage.json', { watermarks: {} }, 'm')
    expect(files.has('discovery/triage.json')).toBe(true)
  })

  it('gives the error where it cannot tell whether the content it was made from is still there', async () => {
    files.set('discovery/triage.json', '{"watermarks":{}}')
    down = true
    await expect(writeState('o/r', 'discovery/triage.json', { watermarks: { a: 1 } }, 'm', undefined, { content: { watermarks: {} } }))
      .rejects.toThrow('HTTP 502')
    expect(puts).toEqual([])
  })

  it('still writes what was made from no earlier content where the read got no answer', async () => {
    down = true
    await writeState('o/r', 'transcripts/new.json', { kept: true }, 'm')
    expect(puts.map((p) => p.path)).toEqual(['transcripts/new.json'])
  })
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

  it('is empty when the log has never been written', async () => {
    expect(await readLog('o/r', 'decisions.ndjson')).toBe('')
  })
})

describe('re-reading a log', () => {
  const NOW = Date.parse('2026-09-15T12:00:00.000Z')

  beforeEach(() => {
    files.set('decisions/2026-09-13.ndjson', '{"day":13}\n')
    files.set('decisions/2026-09-14.ndjson', '{"day":14}\n')
    files.set('decisions/2026-09-15.ndjson', '{"day":15}\n')
  })

  it('reads a past day once however often the log is read', async () => {
    // loadSpend runs on every budget gate and serve gates once per item, so an uncached read
    // costs a request per day of history on every item worked.
    await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)
    reads.length = 0
    await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)
    expect(reads).not.toContain('decisions/2026-09-13.ndjson')
    expect(reads).not.toContain('decisions/2026-09-14.ndjson')
  })

  it('always re-reads today, which is still being appended to', async () => {
    await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)
    reads.length = 0
    await readLog('o/r', 'decisions.ndjson', 'igor-state', NOW)
    expect(reads).toContain('decisions/2026-09-15.ndjson')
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
