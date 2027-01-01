import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate } from '../src/adapter.js'

/**
 * The Contents API, in memory. Only what `state.ts` asks of it: a branch ref, a file read by
 * path, a directory read as a listing, and a PUT that replaces a file whole. It leaves out the
 * content of a file over 1 MB, as GitHub does, and the blobs API serves that content by sha.
 */
const files = new Map<string, string>()
const puts: { path: string; content: string; sha?: string }[] = []
const reads: string[] = []
/** The shas the blobs API was asked for. */
const blobReads: string[] = []
/** What the blobs API answers instead of the blob, where a test sets it. */
let blobAnswer: (() => unknown) | undefined
/** Runs after each read of a file, so a test can change the file before the code under test writes it. */
let afterRead: (() => void) | undefined

class FakeGhError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

/** The content of each file version whose sha a read returned. GitHub serves an old version by sha too. */
const blobs = new Map<string, string>()

function shaOf(path: string): string {
  return `sha-${path}-${files.get(path)?.length ?? 0}`
}

function read(path: string): unknown {
  reads.push(path)
  const content = files.get(path)
  if (content !== undefined) {
    const answer =
      Buffer.byteLength(content) > 1024 * 1024
        ? { content: '', encoding: 'none', sha: shaOf(path) }
        : { content: Buffer.from(content, 'utf8').toString('base64'), encoding: 'base64', sha: shaOf(path) }
    blobs.set(answer.sha, content)
    afterRead?.()
    return answer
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
    if (endpoint.includes('/git/ref/heads/')) return { ref: 'refs/heads/igor-state' }
    // The fields a `{a, b}` filter names are the only ones a caller gets.
    const filter = args[args.indexOf('--jq') + 1]?.match(/^\{(.+)\}$/)?.[1]?.split(', ')
    const only = (answer: unknown): unknown =>
      filter === undefined || answer === null
        ? answer
        : Object.fromEntries(Object.entries(answer as object).filter(([field]) => filter.includes(field)))
    const blob = /^repos\/[^/]+\/[^/]+\/git\/blobs\/(.+)$/.exec(endpoint)?.[1]
    if (blob !== undefined) {
      blobReads.push(blob)
      if (blobAnswer !== undefined) return only(blobAnswer())
      return only({ content: Buffer.from(blobs.get(blob) ?? '', 'utf8').toString('base64'), encoding: 'base64', sha: blob })
    }
    const contents = /^repos\/[^/]+\/[^/]+\/contents\/(.+?)(?:\?ref=.+)?$/.exec(endpoint)
    if (contents === null) throw new FakeGhError(`unexpected endpoint: ${endpoint}`)
    const path = decodeURIComponent(contents[1] as string)
    if (args.includes('PUT')) {
      const body = JSON.parse(input ?? '{}') as { content: string; sha?: string }
      if (files.has(path) && body.sha !== shaOf(path)) throw new FakeGhError('sha does not match', body.sha === undefined ? 422 : 409)
      const content = Buffer.from(body.content, 'base64').toString('utf8')
      puts.push({ path, content, ...(body.sha === undefined ? {} : { sha: body.sha }) })
      files.set(path, content)
      return { content: { path } }
    }
    // Without a ref GitHub answers from the default branch, which holds no state.
    if (!endpoint.endsWith('?ref=igor-state')) throw new FakeGhError('404', 404)
    return only(read(path))
  },
}))

const { appendRecord, forgetSettledPartitions, partitionPath, readLog, readState, readStateRaw, writeState } = await import('../src/state.js')
const { parseNdjson } = await import('../src/budget.js')
const { loadDeferrals, noteHandoff } = await import('../src/deferred.js')

function at(iso: string): void {
  vi.setSystemTime(Date.parse(iso))
}

beforeEach(() => {
  files.clear()
  puts.length = 0
  reads.length = 0
  blobReads.length = 0
  blobs.clear()
  blobAnswer = undefined
  afterRead = undefined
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

describe('a file over 1 MB, whose content GitHub leaves out', () => {
  const DAY = 'decisions/2026-09-15.ndjson'
  /** Padded with two-byte characters, so that decoding it with the wrong encoding fails the comparison. */
  const day = `${JSON.stringify({ n: 1, pad: 'é'.repeat(600_000) })}\n`
  const append = (n: number) => appendRecord('o/r', 'decisions.ndjson', { n }, 'append')

  beforeEach(() => {
    at('2026-09-15T12:00:00Z')
    files.set(DAY, day)
  })

  it('is kept whole by an append', async () => {
    await append(2)
    await append(3)
    expect(files.get(DAY)?.startsWith(day)).toBe(true)
    expect(parseNdjson<{ n: number }>(files.get(DAY) ?? '').map((r) => r.n)).toEqual([1, 2, 3])
  })

  it('refuses an append where another process wrote the day after it was read', async () => {
    const theirs = `${day}{"n":9}\n`
    afterRead = () => files.set(DAY, theirs)
    await expect(append(2)).rejects.toMatchObject({ status: 409 })
    expect(files.get(DAY)).toBe(theirs)
  })

  it('is read whole as part of its log', async () => {
    expect(await readLog('o/r', 'decisions.ndjson')).toBe(day)
  })

  it('is read as JSON, and written only where it differs', async () => {
    const value = { pad: 'é'.repeat(600_000) }
    files.set('big.json', JSON.stringify(value))
    expect(await readState('o/r', 'big.json')).toEqual(value)
    expect(await writeState('o/r', 'big.json', value, 'same')).toBe(false)
    expect(await writeState('o/r', 'big.json', { a: 1 }, 'other')).toBe(true)
    expect(await readState('o/r', 'big.json')).toEqual({ a: 1 })
  })

  for (const [name, answer, why] of [
    ['the blob request fails', () => { throw new FakeGhError('502', 502) }, '502'],
    ['the blob is not found', () => { throw new FakeGhError('404', 404) }, '404'],
    ['the blob has no content either', () => ({ content: '', encoding: 'none', sha: 's' }), 'GitHub left its content out'],
    ['the blob request answers with nothing', () => null, 'GitHub left its content out'],
  ] as const) {
    it(`throws in every reader and writes nothing where ${name}`, async () => {
      files.set('big.json', JSON.stringify({ pad: 'x'.repeat(1_200_000) }))
      blobAnswer = answer
      await expect(append(2)).rejects.toThrow(`could not read ${DAY} on igor-state: ${why}`)
      await expect(writeState('o/r', 'big.json', {}, 'm')).rejects.toThrow('could not read big.json')
      await expect(readLog('o/r', 'decisions.ndjson')).rejects.toThrow(`could not read ${DAY}`)
      await expect(readState('o/r', 'big.json')).rejects.toThrow('could not read big.json')
      await expect(readStateRaw('o/r', 'big.json')).rejects.toThrow('could not read big.json')
      expect(puts).toEqual([])
    })
  }

  it('keeps the deferral record where the blob request fails once as a handoff is noted', async () => {
    const entry = (n: number) => [`org/repo#${n}`, { fingerprint: 'f', at: '2026-09-15T00:00:00Z', reason: 'r'.repeat(3_000) }]
    const record = JSON.stringify({ items: Object.fromEntries(Array.from({ length: 400 }, (_, n) => entry(n))) })
    files.set('deferred.json', record)
    blobAnswer = () => {
      blobAnswer = undefined
      throw new FakeGhError('502', 502)
    }
    const candidate = { id: 'org/repo#999', updatedAt: '2026-09-15T00:00:00Z', labels: [], assignees: [], isDraft: false } as unknown as Candidate
    await expect(noteHandoff('o/r', candidate, 'failed')).rejects.toThrow('could not read deferred.json')
    expect(files.get('deferred.json')).toBe(record)
  })

  it('leaves a cycle without the deferral record, and does not fail it, where the blob request fails', async () => {
    files.set('deferred.json', JSON.stringify({ items: { a: { reason: 'r'.repeat(1_200_000) } } }))
    expect(Object.keys((await loadDeferrals('o/r')).items)).toEqual(['a'])
    blobAnswer = () => {
      throw new FakeGhError('502', 502)
    }
    expect(await loadDeferrals('o/r')).toEqual({ items: {} })
  })
})

describe('a read that gets no content', () => {
  it('takes an empty file for an empty file', async () => {
    at('2026-09-15T12:00:00Z')
    files.set('decisions/2026-09-15.ndjson', '')
    await appendRecord('o/r', 'decisions.ndjson', { n: 1 }, 'append')
    expect(parseNdjson<{ n: number }>(files.get('decisions/2026-09-15.ndjson') ?? '').map((r) => r.n)).toEqual([1])
  })

  it('writes nothing where the request for the file fails', async () => {
    at('2026-09-15T12:00:00Z')
    files.set('decisions/2026-09-15.ndjson', '{"n":1}\n')
    files.set('doc.json', '{}')
    afterRead = () => {
      throw new FakeGhError('502', 502)
    }
    await expect(appendRecord('o/r', 'decisions.ndjson', { n: 2 }, 'append')).rejects.toThrow('502')
    await expect(writeState('o/r', 'doc.json', { a: 1 }, 'write')).rejects.toThrow('502')
    expect(puts).toEqual([])
  })

  it('reads a file under 1 MB with one request', async () => {
    files.set('doc.json', '{"a":1}')
    expect(await readState('o/r', 'doc.json')).toEqual({ a: 1 })
    expect(reads).toEqual(['doc.json'])
    expect(blobReads).toEqual([])
  })

  it('creates a document that is not there yet', async () => {
    expect(await writeState('o/r', 'new.json', { a: 1 }, 'create')).toBe(true)
    expect(puts).toEqual([{ path: 'new.json', content: '{\n  "a": 1\n}\n' }])
  })

  it('reads an absent file, and one whose request failed, as undefined', async () => {
    expect(await readState('o/r', 'none.json')).toBeUndefined()
    expect(await readStateRaw('o/r', 'none.json')).toBeUndefined()
    files.set('doc.json', '{}')
    afterRead = () => {
      throw new FakeGhError('502', 502)
    }
    expect(await readState('o/r', 'doc.json')).toBeUndefined()
  })

  it('reads a past day again after the request for it failed once', async () => {
    at('2026-09-15T12:00:00Z')
    files.set('decisions/2026-09-14.ndjson', '{"n":1}\n')
    afterRead = () => {
      afterRead = undefined
      throw new FakeGhError('502', 502)
    }
    await readLog('o/r', 'decisions.ndjson').catch(() => undefined)
    expect(await readLog('o/r', 'decisions.ndjson')).toBe('{"n":1}\n')
  })
})
