import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate } from '../src/adapter.js'

interface Node { at: string; by: { __typename: string } | null }
interface Page { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: (Node | null)[] }

/** The pages each of the two histories serves, in order, and the variables each request sent. */
const w = vi.hoisted(() => ({ body: [] as unknown[], fields: [] as unknown[], sent: [] as Record<string, unknown>[] }))
vi.mock('../src/gh.js', async (actual) => ({
  ...(await actual<typeof import('../src/gh.js')>()),
  ghGraphql: async (query: string, variables: Record<string, unknown>) => {
    w.sent.push(variables)
    const page = (query.includes('userContentEdits') ? w.body : w.fields).shift()
    if (page === undefined) throw new Error('one request too many')
    return { repository: { issue: page === null ? null : { edits: page } } }
  },
}))
const { GitHubTracker } = await import('../src/github-adapter.js')

const node = (at: string, by: string | null = 'User'): Node => ({ at, by: by === null ? null : { __typename: by } })
const page = (nodes: (Node | null)[], next: string | null = null): Page => ({ pageInfo: { hasNextPage: next !== null, endCursor: next }, nodes })
const SINCE = '2026-12-20T10:00:00Z'
const [before, later, latest] = ['2026-12-20T09:59:59Z', '2026-12-20T10:00:01Z', '2026-12-21T10:00:00Z']
const editsSince = () =>
  new GitHubTracker().editsSince({ id: 'github:o/r#7', repo: 'o/r', native: '7' } as Candidate, SINCE)

beforeEach(() => { Object.assign(w, { body: [page([])], fields: [page([])], sent: [] }) })

describe('who edited an item', () => {
  it('gives the edits of both histories made after the moment, and which a bot made', async () => {
    w.body = [page([node(latest, 'Bot'), node(later), node(SINCE), node(before)])]
    w.fields = [page([node(SINCE), node(later, 'Bot'), node(latest, null)])]
    expect(await editsSince()).toEqual([
      { at: latest, bot: true }, { at: later, bot: false }, { at: later, bot: true }, { at: latest, bot: false },
    ])
    expect(w.sent).toEqual([
      { owner: 'o', name: 'r', number: 7, after: null }, { owner: 'o', name: 'r', number: 7, after: null, since: SINCE },
    ])
  })

  it('reads on to the last page, and stops a body’s history, newest first, where it reaches the moment', async () => {
    w.body = [page([node(latest)], 'b1'), page([node(later), node(before)], 'b2')]
    w.fields = [page([node(SINCE)], 'f1'), page([node(later)], 'f2'), page([node(latest)])]
    expect(await editsSince()).toHaveLength(4)
    expect(w.sent.map((v) => v['after'])).toEqual([null, 'b1', null, 'f1', 'f2'])
  })

  it('fails on an entry GitHub gives as null, since it may be a person’s edit', async () => {
    w.fields = [page([node(latest, 'Bot'), null])]
    await expect(editsSince()).rejects.toThrow('an edit of github:o/r#7 could not be read')
  })

  it('fails where GitHub gives no history, instead of finding no edits', async () => {
    w.body = [null]
    await expect(editsSince()).rejects.toThrow('no edit history for github:o/r#7')
  })
})
