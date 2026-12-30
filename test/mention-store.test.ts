import { beforeEach, expect, it, vi } from 'vitest'
import type { MentionState } from '../src/mentions.js'

/** The Contents API of one repository, in memory. */
const files = new Map<string, string>()
const puts: string[] = []
let failing = false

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
      files.set(path, Buffer.from((JSON.parse(input!) as { content: string }).content, 'base64').toString('utf8'))
      puts.push(path)
      return { content: { path } }
    }
    const content = files.get(path)
    if (content !== undefined) return { sha: `sha-${content.length}`, content: Buffer.from(content, 'utf8').toString('base64') }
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
  forgetSettledPartitions()
})

it('reads back what it wrote, one file for each role', async () => {
  expect(await store.readState()).toBeUndefined()
  await store.writeState(state)
  expect(puts).toEqual([FILE])
  expect(mentionStatePath('backend')).toBe(FILE)
  expect(await store.readState()).toEqual(state)
  expect(await mentionStore('o/lore', 'docs').readState()).toBeUndefined()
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
