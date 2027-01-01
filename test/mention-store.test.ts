import { createHash } from 'node:crypto'
import { beforeEach, expect, it, vi } from 'vitest'
import type { MentionState } from '../src/mentions.js'

/** The Contents API of one repository, in memory. */
const files = new Map<string, string>()
const puts: string[] = []
let failing = false
/** Runs once, right before the fake GitHub below handles the next write. It stands for a write by another process that lands first. */
let meanwhile: (() => void) | undefined

const shaOf = (content: string): string => createHash('sha1').update(content).digest('hex')

class FakeGhError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}

vi.mock('../src/gh.js', () => ({
  GhError: FakeGhError,
  gh: async (args: readonly string[], input?: string) => {
    const endpoint = args[1] ?? ''
    if (endpoint.includes('/git/ref/heads/')) return { ref: 'refs/heads/igor-state' }
    const path = decodeURIComponent(/^repos\/o\/lore\/contents\/(.+?)(?:\?ref=.+)?$/.exec(endpoint)![1]!)
    if (failing) throw new FakeGhError('HTTP 502', 502)
    if (args.includes('PUT')) {
      const act = meanwhile
      meanwhile = undefined
      act?.()
      const held = files.get(path)
      const { sha } = JSON.parse(input!) as { sha?: string }
      if (sha !== (held === undefined ? undefined : shaOf(held))) throw new FakeGhError('HTTP 409', 409)
      files.set(path, Buffer.from((JSON.parse(input!) as { content: string }).content, 'base64').toString('utf8'))
      puts.push(path)
      return { content: { path } }
    }
    const content = files.get(path)
    if (content !== undefined) return { sha: shaOf(content), content: Buffer.from(content, 'utf8').toString('base64') }
    const inside = [...files.keys()].filter((p) => p.startsWith(`${path}/`))
    if (inside.length === 0) throw new FakeGhError('HTTP 404', 404)
    return inside.map((p) => ({ name: p.slice(path.length + 1), path: p, type: 'file' }))
  },
}))

const { mentionStatePath, mentionStore } = await import('../src/mention-store.js')
const { forgetSettledPartitions } = await import('../src/state.js')

const store = mentionStore('o/lore', 'backend')
const FILE = 'mentions/backend.json'
const waiting = {
  id: 'comment:21', kind: 'comment', repo: 'o/r', repoId: 9, native: '7',
  link: 'https://github.com/o/r/issues/7#issuecomment-21', postedAt: '2026-12-20T10:00:00Z',
} as const
const state: MentionState = { watermark: '2026-12-20T10:05:00.000Z', waiting: [{ ...waiting, failing: { access: '2026-12-20T10:05:00.000Z' } }] }

beforeEach(() => {
  files.clear()
  puts.length = 0
  failing = false
  meanwhile = undefined
  forgetSettledPartitions()
})

it('reads back what it wrote, one file for each role', async () => {
  expect(await store.readState()).toBeUndefined()
  await store.writeState(undefined, state)
  expect(puts).toEqual([FILE])
  expect(mentionStatePath('backend')).toBe(FILE)
  expect(await store.readState()).toEqual(state)
  expect(await mentionStore('o/lore', 'docs').readState()).toBeUndefined()
})

it.each(['before its write', 'while its write is under way'])('keeps what another process of the role wrote %s', async (when) => {
  const other = { ...waiting, id: 'comment:22' }
  await store.writeState(undefined, state)
  const read = await store.readState()
  const rival = (): void => { files.set(FILE, JSON.stringify({ ...state, waiting: [...state.waiting, other] })) }
  if (when === 'before its write') rival()
  else meanwhile = rival
  await store.writeState(read, { watermark: '2026-12-20T10:10:00.000Z', waiting: [] })
  expect(await store.readState()).toEqual({ watermark: state.watermark, waiting: [other] })
  await store.writeState(await store.readState(), { waiting: [] })
  expect(await store.readState()).toEqual({ waiting: [] })
})

const [early, late] = ['2026-12-20T10:05:00.000Z', '2026-12-20T10:10:00.000Z']
const mine = { ...waiting, failing: { access: late } }
const theirs = { ...waiting, failing: { access: early } }
it.each<[string, MentionState | undefined, MentionState, unknown, MentionState]>([
  ['keeps the other\'s mention where this one read no file', undefined, { watermark: early, waiting: [] },
    { watermark: early, waiting: [theirs] }, { watermark: early, waiting: [theirs] }],
  ['writes a mention that both found once, as this one has it', undefined, { watermark: early, waiting: [mine] },
    { watermark: early, waiting: [theirs] }, { watermark: early, waiting: [mine] }],
  ['keeps its own watermark where that is the earlier', undefined, { watermark: early, waiting: [] },
    { watermark: late, waiting: [] }, { watermark: early, waiting: [] }],
  ['writes no watermark where the other wrote none', { watermark: early, waiting: [] }, { watermark: late, waiting: [] },
    { waiting: [] }, { waiting: [] }],
  ['writes its own state over a file that no longer can be used', { watermark: early, waiting: [] }, { watermark: late, waiting: [] },
    { watermark: 'soon', waiting: [] }, { watermark: late, waiting: [] }],
])('%s', async (_name, read, next, held, written) => {
  files.set(FILE, JSON.stringify(held))
  await store.writeState(read, next)
  expect(await store.readState()).toEqual(written)
})

it.each<[string, unknown]>([
  ['a watermark that is no time', { ...state, watermark: 'soon' }],
  ['no waiting set', { watermark: state.watermark }],
  ['a waiting mention without its repository\'s id', { ...state, waiting: [{ ...waiting, repoId: undefined }] }],
  ['a waiting mention posted at no time', { ...state, waiting: [{ ...waiting, postedAt: 'soon' }] }],
  ['a failure that is no time', { ...state, waiting: [{ ...waiting, failing: { access: 'today' } }] }],
  ['nothing of a state', null],
])('counts a file with %s as gone', async (_name, content) => {
  files.set(FILE, JSON.stringify(content))
  expect(await store.readState()).toBeUndefined()
})

it('throws where the file could not be read, which does not say that it is gone', async () => {
  failing = true
  await expect(store.readState()).rejects.toThrow('502')
})

it('settles a mention it recorded as released, for its own role alone', async () => {
  expect([...(await store.settled())]).toEqual([])
  await store.recordReleased(waiting)
  expect([...(await store.settled())]).toEqual(['comment:21'])
  expect([...(await mentionStore('o/lore', 'docs').settled())]).toEqual([])
})
