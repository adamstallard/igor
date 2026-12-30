import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate } from '../src/adapter.js'
import { standingOf } from '../src/answers.js'

/** What the fake GitHub answers a GraphQL query with, and the text and variables of each query it was asked. */
const gql = vi.hoisted(() => ({ answer: (_query: string, _vars: Record<string, unknown>): unknown => undefined, asked: [] as { query: string; vars: Record<string, unknown> }[] }))
const rest = vi.hoisted(() => ({ installed: ['o/r', 'o/api'], asked: [] as string[] }))
vi.mock('../src/gh.js', async (actual) => ({
  ...(await actual<typeof import('../src/gh.js')>()),
  ghGraphql: async (query: string, vars: Record<string, unknown>) => { gql.asked.push({ query, vars }); return gql.answer(query, vars) },
  gh: async (args: string[]) => {
    rest.asked.push(args[1]!)
    if (!args[1]!.startsWith('installation/repositories')) throw new Error(`unexpected request: ${args.join(' ')}`)
    // One repository a page, so that only a reader of every page finds the second.
    return rest.installed.map((full_name) => ({ repositories: [{ full_name }] }))
  },
}))

const { GitHubTracker, normalizeIssue } = await import('../src/github-adapter.js')
type RawIssue = import('../src/github-adapter.js').RawIssue

const tracker = new GitHubTracker({ account: { login: 'igor-backend[bot]', id: 7 }, role: 'backend' })
const at = (minute: number): string => `2026-12-01T10:${String(minute).padStart(2, '0')}:00Z`
const bot = { __typename: 'Bot', login: 'igor-backend' }
const user = (login: string) => ({ __typename: 'User', login })

const link = (number: number, over: object = {}, cross: boolean | 'not said' = false, connected = false) => {
  const pr = {
    number, url: `https://github.com/o/r/pull/${number}`, state: 'CLOSED', createdAt: at(1), closedAt: at(2), isDraft: false,
    headRefName: 'igor/backend/12-a-bug', baseRefName: 'main', author: bot, ...over,
  }
  return { ...(cross === 'not said' ? {} : { isCrossRepository: cross }), ...(connected ? { subject: pr } : { source: pr }) }
}
const raw = (nodes: object[], over: object = {}, page?: { hasNextPage: boolean; endCursor: string }): RawIssue => ({
  number: 12, url: 'u', title: 't', body: 'b', state: 'OPEN', createdAt: at(0), updatedAt: at(3), author: user('maya'),
  labels: { nodes: [] }, assignees: { nodes: [] }, timelineItems: { nodes, ...(page === undefined ? {} : { pageInfo: page }) }, ...over,
}) as unknown as RawIssue
const search = (...nodes: RawIssue[]) => ({ search: { pageInfo: { hasNextPage: false, endCursor: '' }, nodes } })
const item = { id: 'github:o/r#12', repo: 'o/r', native: '12' } as Candidate

beforeEach(() => { gql.asked = []; rest.asked = [] })

describe('the pull requests that refer to an item', () => {
  it('says of each who opened it, on which branch, and what became of it', () => {
    const nodes = [link(1), link(2, { state: 'MERGED' }, false, true), link(3, { state: 'OPEN', closedAt: null, author: user('maya') }), link(1)]
    expect(normalizeIssue('o/r', raw(nodes)).attempts).toEqual([
      { ref: '#1', number: 1, url: 'https://github.com/o/r/pull/1', author: 'igor-backend[bot]', branch: 'igor/backend/12-a-bug', state: 'closed', closedAt: at(2) },
      expect.objectContaining({ number: 2, state: 'merged' }),
      expect.objectContaining({ number: 3, state: 'open', author: 'maya' }),
    ])
  })

  // The Igor's own pull request for issue 12 of another repository mentions this issue 12.
  // @scenario work-triage: A closed pull request in another repository is not this item's
  it('leaves out one in another repository, and one whose repository GitHub does not say', () => {
    expect(normalizeIssue('o/r', raw([link(1, {}, true), link(2, {}, 'not said')])).attempts).toEqual([])
  })

  // @scenario work-triage: A merged pull request in another repository ends nothing
  it('end a deferral by their merge only in the item’s own repository', async () => {
    const self = { role: 'backend', identity: 'igor-backend[bot]', holder: 'igor:backend' }
    const reads = { comments: async () => [], editsSince: async () => [], mayWrite: async () => true }
    const standing = async (cross: boolean | 'not said') =>
      (await standingOf(normalizeIssue('o/r', raw([link(1, { state: 'MERGED', closedAt: at(5) }, cross)])), { at: at(4), reason: 'r' }, self, reads)).deferral
    expect([await standing(true), await standing('not said'), await standing(false)]).toEqual(['unanswered', 'unanswered', 'none'])
  })

  it('are read past the first page', async () => {
    gql.answer = (query, vars) => {
      if (query.includes('search(')) return search(raw([link(1)], {}, { hasNextPage: true, endCursor: 'p1' }))
      const page = vars['after'] === 'p1' ? [link(2), { hasNextPage: true, endCursor: 'p2' }] : [link(3, { state: 'OPEN' }), { hasNextPage: false, endCursor: null }]
      return { repository: { issue: { timelineItems: { nodes: [page[0]], pageInfo: page[1] } } } }
    }
    const [found] = await tracker.search({ tracker: 'github', repo: 'o/r', query: 'is:issue' })
    expect(found!.attempts!.map((a) => a.number)).toEqual([1, 2, 3])
    // One that is open, on a later page, is work in flight like one on the first.
    expect(found!.inFlight?.ref).toContain('#3')
    expect(gql.asked.slice(1).map((q) => q.vars)).toEqual([
      { owner: 'o', name: 'r', number: 12, after: 'p1' }, { owner: 'o', name: 'r', number: 12, after: 'p2' },
    ])
  })
})

describe('the search for items the Igor has commented on', () => {
  // Dropping an uncovered repository's items leaves the closes on them alone.
  // @scenario work-triage: A close where the App can no longer act is left alone
  it('names no repository, and keeps only results that the installation covers', async () => {
    gql.answer = () => search(
      raw([], { repository: { nameWithOwner: 'O/R' } }), raw([], { number: 13, repository: { nameWithOwner: 'o/api' } }),
      raw([], { number: 14, repository: { nameWithOwner: 'o/gone' } }),
    )
    const found = await tracker.commented(['o/r'])
    expect(gql.asked[0]!.vars['q']).toBe('is:issue is:open archived:false commenter:app/igor-backend')
    // Spelled as the source spells it, so that the item has one id.
    expect(found.map((c) => c.id)).toEqual(['github:o/r#12', 'github:o/api#13'])
    expect(rest.asked).toHaveLength(1)
  })

  it('does not ask what the installation covers where it found nothing', async () => {
    gql.answer = () => search()
    expect(await tracker.commented(['o/r'])).toEqual([])
    expect(rest.asked).toEqual([])
  })
})

describe('reading one item again', () => {
  it('reads it by its number, under the id it had', async () => {
    gql.answer = () => ({ repository: { issue: raw([link(1)], { state: 'CLOSED' }) } })
    expect(await tracker.read(item)).toMatchObject({ id: item.id, state: 'closed', attempts: [{ number: 1 }] })
    expect(gql.asked.map((q) => q.vars)).toEqual([{ owner: 'o', name: 'r', number: 12 }])
  })

  it('fails where GitHub returns no such item', async () => {
    gql.answer = () => ({ repository: { issue: null } })
    await expect(tracker.read(item)).rejects.toThrow('could not be read')
    await expect(tracker.editsSince(item, at(0))).rejects.toThrow('could not be read')
  })
})

describe('the edits made to an item', () => {
  type Page<T> = { nodes: T[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } }
  const LAST = { hasNextPage: false, endCursor: null }
  const serve = (body: Page<object | null>[] | null, events: Page<object | null>[]): void => {
    gql.answer = (_query, vars) => ({
      repository: { issue: {
        userContentEdits: body === null ? null : body[Number(vars['bodyAfter'] ?? 0)],
        timelineItems: events[Number(vars['eventsAfter'] ?? 0)],
      } },
    })
  }
  const none = [{ nodes: [], pageInfo: LAST }]

  it('are the body’s, but not the text the item was opened with, and those of its title, labels and assignees', async () => {
    serve(
      [{ nodes: [{ editedAt: at(9), editor: user('wren') }, { editedAt: at(3), editor: null }, { editedAt: at(0), editor: user('maya') }], pageInfo: LAST }],
      [{ nodes: [
        { __typename: 'RenamedTitleEvent', createdAt: at(4), actor: user('wren') },
        { __typename: 'LabeledEvent', createdAt: at(5), actor: bot, label: { name: 'igor:backend' } },
        { __typename: 'UnlabeledEvent', createdAt: at(5), actor: user('guest'), label: { name: 'igor:backend' } },
        { __typename: 'AssignedEvent', createdAt: at(6), actor: null }, null,
      ], pageInfo: LAST }],
    )
    expect(await tracker.editsSince(item, at(0))).toEqual([
      { at: at(3) },
      { at: at(4), login: 'wren' },
      { at: at(5), login: 'igor-backend[bot]', bot: true, label: 'igor:backend', added: true },
      { at: at(5), login: 'guest', label: 'igor:backend', added: false },
      { at: at(6) },
      { at: at(9), login: 'wren' },
    ])
    expect(gql.asked[0]!.vars['since']).toBe(at(0))
  })

  it('leave out what came before the time asked about, and hold what came in its second', async () => {
    serve([{ nodes: [{ editedAt: at(5), editor: user('wren') }, { editedAt: at(4), editor: user('wren') }, { editedAt: at(0), editor: user('maya') }], pageInfo: LAST }], none)
    expect((await tracker.editsSince(item, at(5))).map((e) => e.at)).toEqual([at(5)])
  })

  it('are read from every page that can hold one', async () => {
    const edit = (minute: number) => ({ editedAt: at(minute), editor: user('wren') })
    const event = (minute: number) => ({ __typename: 'RenamedTitleEvent', createdAt: at(minute), actor: user('wren') })
    serve(
      [
        { nodes: [edit(9), edit(8)], pageInfo: { hasNextPage: true, endCursor: '1' } },
        { nodes: [edit(7), edit(2)], pageInfo: { hasNextPage: true, endCursor: '2' } },
        { nodes: [edit(1), edit(0)], pageInfo: LAST },
      ],
      [
        { nodes: [event(4)], pageInfo: { hasNextPage: true, endCursor: '1' } }, { nodes: [event(5)], pageInfo: { hasNextPage: true, endCursor: '2' } },
        { nodes: [event(6)], pageInfo: LAST },
      ],
    )
    expect((await tracker.editsSince(item, at(3))).map((e) => e.at)).toEqual([at(4), at(5), at(6), at(7), at(8), at(9)])
    // One for each of the three pages of events. The first two also read a page of the body's history.
    expect(gql.asked).toHaveLength(3)
  })

  it('has none for a body never edited', async () => {
    serve(null, none)
    expect(await tracker.editsSince(item, at(0))).toEqual([])
  })
})
