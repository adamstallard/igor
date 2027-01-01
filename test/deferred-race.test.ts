import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate } from '../src/adapter.js'
import type { DeferralState } from '../src/deferred.js'

/**
 * The Contents API, in memory, as several processes share it: a write lands only where it names the
 * file's present `sha`, as on GitHub. `before` runs ahead of each request of the process under test, to
 * put another process's write between two of them.
 */
const api = vi.hoisted(() => {
  class FakeGhError extends Error {
    constructor(message: string, readonly status?: number) { super(message) }
  }
  return {
    FakeGhError, files: new Map<string, string>(), branch: true, puts: [] as string[], messages: [] as string[],
    before: undefined as undefined | ((put: boolean) => Promise<void>), failing: undefined as undefined | { put: boolean; status: number },
  }
})
const shaOf = (content: string): string => createHash('sha1').update(content).digest('hex')

vi.mock('../src/gh.js', () => ({
  GhError: api.FakeGhError,
  gh: async (args: readonly string[], input?: string) => {
    const put = args.includes('PUT')
    const { before } = api
    if (before !== undefined) {
      api.before = undefined
      await before(put)
      api.before ??= before
    }
    if (api.failing?.put === put) throw new api.FakeGhError(`HTTP ${api.failing.status}`, api.failing.status)
    const endpoint = args[1]!
    if (endpoint.includes('/git/ref/heads/')) {
      if (!api.branch) throw new api.FakeGhError('HTTP 404', 404)
      return { ref: 'refs/heads/igor-state' }
    }
    if (endpoint.endsWith('/git/trees') || endpoint.endsWith('/git/commits')) return { sha: 'made' }
    if (endpoint.endsWith('/git/refs')) { api.branch = true; return {} }
    const path = /\/contents\/(.+?)(?:\?ref=.+)?$/.exec(endpoint)![1]!
    const held = api.files.get(path)
    if (!put) {
      if (held === undefined) throw new api.FakeGhError('HTTP 404', 404)
      return { content: Buffer.from(held, 'utf8').toString('base64'), sha: shaOf(held) }
    }
    const { content, sha, message } = JSON.parse(input!) as { content: string; sha?: string; message: string }
    if (!api.branch) throw new api.FakeGhError('HTTP 404', 404)
    const status = held === undefined ? undefined : sha === undefined ? 422 : sha === shaOf(held) ? undefined : 409
    api.puts.push(status === undefined ? 'landed' : `refused ${status}`)
    if (status !== undefined) throw new api.FakeGhError(`HTTP ${status}`, status)
    api.messages.push(message)
    api.files.set(path, Buffer.from(content, 'base64').toString('utf8'))
    return {}
  },
}))

const { noteHandoff, noteVerdicts } = await import('../src/deferred.js')

const item = (n: number): Candidate => ({
  id: `github:o/r#${n}`, repo: 'o/r', native: String(n), state: 'open', title: 't', body: 'b', labels: [], assignees: [], holders: [],
}) as unknown as Candidate
const records = (): DeferralState['items'] => (JSON.parse(api.files.get('deferred.json')!) as DeferralState).items
const declined = { at: new Date().toISOString() }
const verdictOn = (n: number) => (): Promise<void> => noteVerdicts('o/l', 'backend', [{ candidate: item(n), record: undefined, declined }])
/** Another role's process handing an item back. */
const handBack = (n: number): Promise<void> => noteHandoff('o/l', item(n), 'theirs')

beforeEach(() => {
  Object.assign(api, { branch: true, puts: [], messages: [], before: undefined, failing: undefined })
  api.files.clear()
  api.files.set('deferred.json', '{\n  "items": {}\n}\n')
})

describe('a save of the record of deferrals while another role saves too', () => {
  const saves: [string, () => Promise<void>, object][] = [
    ['a verdict', verdictOn(7), { declined: { backend: declined } }],
    ['a handoff', () => noteHandoff('o/l', item(7), 'ours'), { reason: 'ours' }],
  ]
  for (const [what, save, ours] of saves) {
    // The save makes two requests, a read and a write, and makes both again where the write is refused.
    it.each([1, 2])(`keeps both where ${what} is saved and the other lands before its request %i`, async (nth) => {
      let n = 0
      api.before = async () => { n += 1; if (n === nth) await handBack(8) }
      await save()
      expect(n).toBe(2 * nth)
      expect(records()).toMatchObject({ [item(7).id]: ours, [item(8).id]: { reason: 'theirs' } })
      expect(api.puts).toEqual(nth === 1 ? ['landed', 'landed'] : ['landed', 'refused 409', 'landed'])
    })
  }

  it('stores no verdict on an item that is handed back between its read and its write', async () => {
    let raced = false
    api.before = async (put) => { if (put && !raced) { raced = true; await handBack(7) } }
    await verdictOn(7)()
    expect(records()[item(7).id]).toMatchObject({ reason: 'theirs' })
    expect(records()[item(7).id]).not.toHaveProperty('declined')
  })

  it('keeps both where neither found a record to add to', async () => {
    api.files.clear()
    let raced = false
    api.before = async (put) => { if (put && !raced) { raced = true; await handBack(8) } }
    await verdictOn(7)()
    expect(Object.keys(records()).sort()).toEqual([item(7).id, item(8).id])
    expect(api.puts).toEqual(['landed', 'refused 422', 'landed'])
  })

  it('gives up after five refused writes, and leaves what the others saved', async () => {
    let n = 100
    api.before = async (put) => { if (put) { n += 1; await handBack(n) } }
    await expect(verdictOn(7)()).rejects.toThrow('HTTP 409')
    expect(api.puts.filter((p) => p !== 'landed')).toHaveLength(5)
    expect(Object.keys(records())).toHaveLength(5)
  })
})

describe('a save of the record of deferrals', () => {
  it('is not tried again where the write fails for any other reason', async () => {
    api.failing = { put: true, status: 403 }
    let writes = 0
    api.before = async (put) => { if (put) writes += 1 }
    await expect(verdictOn(7)()).rejects.toThrow('HTTP 403')
    expect(writes).toBe(1)
  })

  it('writes nothing where its read fails', async () => {
    api.failing = { put: false, status: 502 }
    await expect(verdictOn(7)()).rejects.toThrow('the record of deferrals could not be read: HTTP 502')
    expect(api.puts).toEqual([])
  })

  it('writes nothing where the record would stay as it is', async () => {
    await verdictOn(7)()
    await verdictOn(7)()
    expect(api.puts).toEqual(['landed'])
  })

  it('creates the state branch where there is none, and replaces a record that holds no JSON', async () => {
    api.files.clear()
    api.branch = false
    await verdictOn(7)()
    expect(Object.keys(records())).toEqual([item(7).id])
    api.files.set('deferred.json', '{"items":')
    await handBack(8)
    expect(Object.keys(records())).toEqual([item(8).id])
    expect(api.messages).toEqual(['Update deferred items', 'Update deferred items'])
  })
})
