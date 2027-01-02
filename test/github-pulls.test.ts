import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate } from '../src/adapter.js'
import { phaseOf, type OwnPull } from '../src/phases.js'

interface Call {
  key: string
  body?: unknown
}

/** GitHub, answered from a table keyed by method and path, or by what a GraphQL query asks for. */
const host = vi.hoisted(() => ({
  calls: [] as Call[],
  answers: new Map<string, (body: unknown) => unknown>(),
  graphql: {} as Record<'search' | 'nodes' | 'issue' | 'timeline', (variables: Record<string, unknown>) => unknown>,
}))

vi.mock('../src/gh.js', async (actual) => {
  const real = await actual<typeof import('../src/gh.js')>()
  const ask = (args: readonly string[], input?: string): unknown => {
    const method = args.includes('--method') ? args[args.indexOf('--method') + 1] : 'GET'
    const key = `${method} ${args[1]}`
    const body = input === undefined ? undefined : (JSON.parse(input) as unknown)
    host.calls.push({ key, ...(body === undefined ? {} : { body }) })
    const answer = host.answers.get(key)
    if (answer === undefined) throw new real.GhError(`gh: Not Found (HTTP 404): ${key}`, 404)
    return answer(body)
  }
  return {
    ...real,
    gh: async (args: readonly string[], input?: string) => ask(args, input),
    // As `gh --paginate --slurp` gives it: the pages, flattened.
    ghPaginated: async (args: readonly string[]) => (ask(args) as unknown[][]).flat(),
    ghGraphql: async (query: string, variables: Record<string, unknown>) => {
      const kind = query.includes('search(') ? 'search' : query.includes('nodes(ids') ? 'nodes' : query.includes('issue(') ? 'issue' : 'timeline'
      host.calls.push({ key: `graphql ${kind}`, body: variables })
      return host.graphql[kind](variables)
    },
  }
})

const { GhError } = await import('../src/gh.js')
const { GitHubTracker } = await import('../src/github-adapter.js')
const { GitHubPulls } = await import('../src/github-pulls.js')

const APP = { login: 'igor-frontend[bot]', id: 99 }
const BOT = { ...APP, type: 'Bot' }
const ALICE = { login: 'alice', id: 1, type: 'User' }
const noToken = async (): Promise<string> => {
  throw new Error('this test fetches nothing')
}
const pulls = () => new GitHubPulls({ account: APP, role: 'frontend' }, noToken)
const tracker = () => new GitHubTracker({ account: APP, role: 'frontend' })

const on = (key: string, answer: unknown): void => void host.answers.set(key, () => answer)
const fails = (key: string, status: number): void =>
  void host.answers.set(key, () => {
    throw new GhError(`gh: refused (HTTP ${status})`, status)
  })

const issueNode = (number: number, over: Record<string, unknown> = {}) => ({
  number,
  url: `https://github.com/o/r/issues/${number}`,
  title: 'Export invoices',
  body: '',
  state: 'OPEN',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-02T00:00:00Z',
  author: { __typename: 'User', login: 'alice' },
  labels: { nodes: [] },
  assignees: { nodes: [] },
  timelineItems: { nodes: [] },
  ...over,
})

/** A pull request as GraphQL gives it by id. */
const node = (number: number, over: Record<string, unknown> = {}) => ({
  number,
  url: `https://github.com/o/r/pull/${number}`,
  state: 'OPEN',
  isDraft: false,
  mergeable: 'MERGEABLE',
  headRefName: 'igor/frontend/31-export-invoices',
  baseRefName: 'main',
  isCrossRepository: false,
  closedAt: null,
  author: { __typename: 'Bot', login: 'igor-frontend', databaseId: 99 },
  ...over,
})

const LISTED = (state: string) => `GET repos/o/r/issues?creator=igor-frontend%5Bbot%5D&state=${state}&per_page=100`

/** Has GitHub list these as what the App opened. */
function opened(state: 'open' | 'all', ...nodes: ReturnType<typeof node>[]): void {
  on(LISTED(state), [nodes.map((n) => ({ node_id: `PR_${n.number}`, pull_request: {} }))])
  host.graphql.nodes = ({ ids }) => ({
    nodes: (ids as string[]).map((id) => nodes.find((n) => `PR_${n.number}` === id)),
  })
}

const item = { repo: 'o/r', native: '31' } as Candidate

beforeEach(() => {
  host.calls.length = 0
  host.answers.clear()
  const unasked = () => {
    throw new Error('not expected to be asked')
  }
  host.graphql = { search: unasked, nodes: unasked, issue: unasked, timeline: unasked }
})

describe("the Igor's own pull requests, found by author and branch", () => {
  const searched = (...nodes: unknown[]): void => {
    host.graphql.search = () => ({ search: { pageInfo: { hasNextPage: false, endCursor: '' }, nodes } })
  }
  const source = { tracker: 'github', repo: 'o/r', query: 'is:open' }

  // @scenario surface-adapter: A retitled item's pull request still counts
  it('counts one as work in flight though nothing refers to the item and its title changed', async () => {
    searched(issueNode(31, { title: 'Send invoices by mail' }), issueNode(3))
    opened('open', node(40, { mergeable: 'CONFLICTING' }))
    const [retitled, other] = await tracker().search(source)
    // The loop reads the author and the conflict to decide whether to merge the base in.
    expect(retitled?.inFlight).toEqual({
      kind: 'pull-request',
      ref: '#40',
      url: 'https://github.com/o/r/pull/40',
      draft: false,
      author: 'igor-frontend[bot]',
      mergeable: 'conflicting',
      branch: 'igor/frontend/31-export-invoices',
      base: 'main',
    })
    // Issue 3 is not issue 31.
    expect(other?.inFlight).toBeUndefined()
  })

  // @scenario surface-adapter: Somebody else's pull request does not hide the Igor's own
  it("reports its own beside somebody else's, and somebody else's alone", async () => {
    const mention = { source: { ...node(39), headRefName: 'fix', author: { __typename: 'User', login: 'alice' } } }
    searched(
      issueNode(31, { timelineItems: { nodes: [mention] } }),
      issueNode(32, { timelineItems: { nodes: [mention] } }),
    )
    opened('open', node(40))
    const found = await tracker().search(source)
    expect(found.map((c) => c.inFlight?.ref)).toEqual(['#40', '#39'])
  })

  it('fails the search where its own cannot be listed, rather than showing the item as free', async () => {
    searched(issueNode(31))
    fails(LISTED('open'), 502)
    await expect(tracker().search(source)).rejects.toThrow('502')
  })

  it("leaves out a fork's, another App's, another role's and another item's", async () => {
    opened(
      'all',
      node(41, { isCrossRepository: true }),
      // The same login on another account id: a name proves nothing.
      node(42, { author: { __typename: 'Bot', login: 'igor-frontend', databaseId: 7 } }),
      node(43, { author: { __typename: 'User', login: 'igor-frontend', databaseId: 99 } }),
      node(44, { headRefName: 'igor/front/31-export' }),
      node(45, { headRefName: 'igor/frontend/310-export' }),
      node(46, { headRefName: 'igor/frontend/31' }),
      node(47, { headRefName: 'x/igor/frontend/31-export' }),
    )
    expect(await pulls().ownFor(item)).toEqual([])
  })

  it('gives every one of an item, newest first, with how it ended', async () => {
    opened(
      'all',
      node(40, { state: 'MERGED', closedAt: '2026-12-05T00:00:00Z' }),
      node(52),
      node(44, { state: 'CLOSED', closedAt: '2026-12-06T00:00:00Z' }),
    )
    const own = await pulls().ownFor(item)
    expect(own.map((p) => [p.number, p.state, p.closedAt])).toEqual([
      [52, 'open', undefined],
      [44, 'closed', '2026-12-06T00:00:00Z'],
      [40, 'merged', '2026-12-05T00:00:00Z'],
    ])
  })

  it('asks for more than a hundred in several requests and loses none', async () => {
    opened('all', ...Array.from({ length: 101 }, (_, i) => node(100 + i)))
    expect(await pulls().ownFor(item)).toHaveLength(101)
    expect(host.calls.filter((c) => c.key === 'graphql nodes')).toHaveLength(2)
  })

  it('gives none where the App has opened none', async () => {
    opened('all')
    expect(await pulls().ownFor(item)).toEqual([])
  })

  it('lists the open ones with their items, without one whose issue is gone', async () => {
    opened('open', node(40), node(41, { headRefName: 'igor/frontend/32-gone' }), node(42, { state: 'CLOSED' }))
    host.graphql.issue = ({ number }) => {
      if (number === 31) return { repository: { issue: issueNode(31) } }
      throw new GhError('gh api graphql failed: gh: Could not resolve to an Issue with the number of 32.')
    }
    const own = await pulls().openOwn('o/r')
    expect(own.map((o) => [o.item.native, o.item.inFlight?.ref, o.pull.number])).toEqual([['31', '#40', 40]])
  })

  it('throws where an item cannot be read, rather than passing its pull request over', async () => {
    opened('open', node(40))
    host.graphql.issue = () => {
      throw new GhError('gh api graphql failed: HTTP 502')
    }
    await expect(pulls().openOwn('o/r')).rejects.toThrow('502')
  })
})

const PULL: OwnPull = {
  repo: 'o/r',
  number: 40,
  url: 'https://github.com/o/r/pull/40',
  state: 'open',
  draft: false,
  branch: 'igor/frontend/31-export-invoices',
  base: 'main',
}

const rawPull = (over: Record<string, unknown> = {}) => ({
  number: 40,
  html_url: PULL.url,
  title: 'SPEC: Export invoices',
  body: null,
  state: 'open',
  merged: false,
  draft: true,
  closed_at: null,
  mergeable: true,
  commits: 1,
  changed_files: 1,
  head: { ref: PULL.branch, sha: 'c1', repo: { id: 5 } },
  base: { ref: 'main', repo: { id: 5 } },
  ...over,
})

const rawCommit = (sha: string, over: Record<string, unknown> = {}) => ({
  sha,
  parents: [{ sha: 'base' }],
  commit: { message: 'Add a change\n\nIgor-Phase: one', committer: { date: '2026-12-03T00:00:00Z' } },
  author: BOT,
  committer: BOT,
  ...over,
})

const marked = (phase: string) => ({
  commit: { message: `Work\n\nIgor-Phase: ${phase}`, committer: { date: '2026-12-04T00:00:00Z' } },
})

const timelinePage = (nodes: unknown[], next?: string, pull: Record<string, unknown> = {}) => ({
  repository: {
    pullRequest: {
      baseRefOid: 'old-base',
      baseRef: { target: { oid: 'tip' } },
      timelineItems: { pageInfo: { hasNextPage: next !== undefined, endCursor: next ?? '' }, nodes },
      ...pull,
    },
  },
})

/** A pull request of one commit and one file, and what a test changes of it. */
function pullOf(over: {
  pull?: Record<string, unknown>
  commits?: unknown[]
  files?: unknown[]
  reviews?: unknown[]
  comments?: unknown[]
  conversation?: unknown[]
  timeline?: unknown[]
}): void {
  const commits = over.commits ?? [rawCommit('c1')]
  const files = over.files ?? [{ filename: 'openspec/changes/x/proposal.md', status: 'added' }]
  on('GET repos/o/r/pulls/40', rawPull({ commits: commits.length, changed_files: files.length, ...over.pull }))
  on('GET repos/o/r/pulls/40/commits?per_page=100', [commits])
  on('GET repos/o/r/pulls/40/files?per_page=100', [files])
  on('GET repos/o/r/pulls/40/reviews?per_page=100', [over.reviews ?? []])
  on('GET repos/o/r/pulls/40/comments?per_page=100', [over.comments ?? []])
  on('GET repos/o/r/issues/40/comments?per_page=100', [over.conversation ?? []])
  host.graphql.timeline = () => timelinePage(over.timeline ?? [])
}

const forced = (oid: string | null) => ({
  __typename: 'HeadRefForcePushedEvent',
  createdAt: '2026-12-05T00:00:00Z',
  beforeCommit: oid === null ? null : { oid },
})

describe('reading a pull request', () => {
  it('takes title, body, state and head from the last request of the reading', async () => {
    pullOf({})
    let asked = 0
    host.answers.set('GET repos/o/r/pulls/40', () =>
      (asked += 1) === 1 ? rawPull({ mergeable: null }) : rawPull({ title: 'SPEC: Renamed', mergeable: false }),
    )
    expect(await pulls().read(PULL)).toMatchObject({
      title: 'SPEC: Renamed',
      body: '',
      state: 'open',
      draft: true,
      head: 'c1',
      mergeable: 'conflicting',
    })
    // GitHub computes `mergeable` only once the pull request is asked for, so it is asked for first and last.
    expect(host.calls.at(0)?.key).toBe('GET repos/o/r/pulls/40')
    expect(host.calls.at(-1)?.key).toBe('GET repos/o/r/pulls/40')
  })

  it('says unknown while GitHub still computes whether it merges', async () => {
    pullOf({ pull: { mergeable: null } })
    expect((await pulls().read(PULL)).mergeable).toBe('unknown')
  })

  it('throws where the head moves during the reading, so no commit list is paired with another head', async () => {
    pullOf({})
    let asked = 0
    host.answers.set('GET repos/o/r/pulls/40', () =>
      (asked += 1) === 1 ? rawPull() : rawPull({ head: { ref: PULL.branch, sha: 'c2', repo: { id: 5 } } }),
    )
    await expect(pulls().read(PULL)).rejects.toThrow('changed while it was read')
  })

  it('throws where the base branch changes during the reading', async () => {
    pullOf({})
    let asked = 0
    host.answers.set('GET repos/o/r/pulls/40', () =>
      (asked += 1) === 1 ? rawPull() : rawPull({ base: { ref: 'dev', repo: { id: 5 } } }),
    )
    await expect(pulls().read(PULL)).rejects.toThrow('changed while it was read')
  })

  it('reads a closed one whose branch was reset to its base, by the commits that the reset took off', async () => {
    pullOf({
      pull: { state: 'closed', closed_at: '2026-12-06T00:00:00Z' },
      commits: [],
      files: [],
      timeline: [forced('old')],
    })
    on('GET repos/o/r/compare/tip...old?per_page=100', [{ total_commits: 1, commits: [rawCommit('old')] }])
    const pull = await pulls().read(PULL)
    expect(pull).toMatchObject({ state: 'closed', commits: [{ sha: 'old', onBranch: false }], paths: [] })
    expect(phaseOf(pull)).toBe('one')
  })

  it('throws past the caps of the commit and file lists, and on a list that lags behind the head', async () => {
    pullOf({ pull: { commits: 251 } })
    await expect(pulls().read(PULL)).rejects.toThrow('1 commits')
    pullOf({ pull: { changed_files: 3001 } })
    await expect(pulls().read(PULL)).rejects.toThrow('1 changed files')
    pullOf({ commits: [rawCommit('c0')] })
    await expect(pulls().read(PULL)).rejects.toThrow('commits')
  })

  it('gives both sides of a rename, and only the new path of a copy', async () => {
    pullOf({
      files: [
        { filename: 'openspec/changes/x/a.md', status: 'renamed', previous_filename: 'docs/a.md' },
        { filename: 'openspec/changes/x/b.md', status: 'copied', previous_filename: 'docs/b.md' },
        { filename: 'src/gone.ts', status: 'removed' },
      ],
    })
    expect((await pulls().read(PULL)).paths).toEqual([
      'docs/a.md',
      'openspec/changes/x/a.md',
      'openspec/changes/x/b.md',
      'src/gone.ts',
    ])
  })

  it("calls a commit its own only where both accounts are the App's", async () => {
    pullOf({
      pull: { head: { ref: PULL.branch, sha: 'c5', repo: { id: 5 } } },
      commits: [
        rawCommit('c1'),
        // Alice rebased a commit that the App wrote.
        rawCommit('c2', { committer: ALICE }),
        // The App rebased a commit that Alice wrote.
        rawCommit('c3', { author: ALICE }),
        rawCommit('c4', { author: null, committer: null }),
        rawCommit('c5', { author: { ...BOT, id: 7 }, committer: { ...BOT, id: 7 } }),
      ],
    })
    expect((await pulls().read(PULL)).commits.map((c) => c.own)).toEqual([true, false, false, false, false])
  })

  it('gives each submitted review with its inline comments, and no pending one', async () => {
    const review = (id: number, state: string, over: Record<string, unknown> = {}) => ({
      id, user: ALICE, state, body: 'text', commit_id: 'c1', submitted_at: '2026-12-05T00:00:00Z', ...over,
    })
    pullOf({
      reviews: [
        review(7, 'CHANGES_REQUESTED'),
        review(8, 'APPROVED', { user: BOT, body: null }),
        review(9, 'DISMISSED', { user: null, commit_id: null }),
        review(10, 'PENDING'),
      ],
      comments: [
        { pull_request_review_id: 7, path: 'a.md', line: 3, body: 'Why?' },
        { pull_request_review_id: 7, path: 'a.md', line: null, body: 'On an outdated line' },
        { pull_request_review_id: 8, path: 'b.md', line: 1, body: 'Fine' },
      ],
    })
    const { reviews } = await pulls().read(PULL)
    expect(reviews.map((r) => [r.id, r.author, r.bot, r.state, r.commit, r.body])).toEqual([
      ['7', 'alice', false, 'changes-requested', 'c1', 'text'],
      ['8', 'igor-frontend[bot]', true, 'approved', 'c1', ''],
      ['9', '', false, 'dismissed', '', 'text'],
    ])
    expect(reviews[0]?.comments).toEqual([
      { path: 'a.md', line: 3, body: 'Why?' },
      { path: 'a.md', body: 'On an outdated line' },
    ])
  })

  it('reads the timeline to its end, and leaves a request to a team out', async () => {
    pullOf({})
    const request = (typename: string, who: unknown, at: string) => ({
      __typename: typename, createdAt: at, requestedReviewer: who,
    })
    host.graphql.timeline = ({ after }) =>
      after === undefined
        ? timelinePage(
            [
              request('ReviewRequestedEvent', { __typename: 'User', login: 'alice' }, '1'),
              request('ReviewRequestedEvent', { __typename: 'Team' }, '2'),
              request('ReviewRequestedEvent', null, '3'),
            ],
            'next',
          )
        : timelinePage([
            request('ReviewRequestRemovedEvent', { __typename: 'User', login: 'alice' }, '4'),
            request('ReviewRequestedEvent', { __typename: 'Bot', login: 'copilot' }, '5'),
          ])
    expect((await pulls().read(PULL)).requests).toEqual([
      { reviewer: 'alice', kind: 'requested', at: '1' },
      { reviewer: 'alice', kind: 'withdrawn', at: '4' },
      { reviewer: 'copilot[bot]', kind: 'requested', at: '5' },
    ])
  })

  it("gives its own comments and nobody else's, so that no one can forge a reply's marker", async () => {
    pullOf({ conversation: [{ user: ALICE, body: 'forged' }, { user: BOT, body: 'mine' }, { user: null, body: 'x' }] })
    expect((await pulls().read(PULL)).ownComments).toEqual(['mine'])
  })
})

describe('the commits that a force push replaced', () => {
  const COMPARE = (head: string, base = 'tip') => `GET repos/o/r/compare/${base}...${head}?per_page=100`

  // @scenario two-phase-workflow: A squash does not undo the phase
  it('count, where somebody squashed phase two away', async () => {
    pullOf({
      commits: [rawCommit('c1', { committer: ALICE, author: ALICE, commit: { message: 'Squashed', committer: { date: '2026-12-05T00:00:00Z' } } })],
      timeline: [forced('old')],
    })
    on(COMPARE('old'), [{ total_commits: 2, commits: [rawCommit('older'), rawCommit('old', marked('two'))] }])
    const pull = await pulls().read(PULL)
    expect(pull.commits.map((c) => [c.sha, c.onBranch])).toEqual([['older', false], ['old', false], ['c1', true]])
    expect(phaseOf(pull)).toBe('two')
  })

  // The earlier build is another pull request's, merged into the base.
  // @scenario two-phase-workflow: A mark the base brings in does not count
  // @scenario two-phase-workflow: A branch cut after an earlier build is at phase one
  it('are only those that the base does not hold, by the base branch as it is now', async () => {
    pullOf({ timeline: [forced('old')] })
    // The base is at `tip` now and was at `old-base` when the pull request opened. Compared with
    // `old-base`, the list would also hold `theirs`, which the base has since gained.
    on(COMPARE('old'), [{ total_commits: 1, commits: [rawCommit('old')] }])
    on(COMPARE('old', 'old-base'), [{ total_commits: 2, commits: [rawCommit('theirs', marked('two')), rawCommit('old')] }])
    expect(phaseOf(await pulls().read(PULL))).toBe('one')
  })

  // @scenario two-phase-workflow: A merged pull request keeps its marks
  it('do not take the place of the commits of a merged pull request, whose base branch may be gone', async () => {
    pullOf({
      pull: { state: 'closed', merged: true, closed_at: '2026-12-06T00:00:00Z', mergeable: null },
      commits: [rawCommit('c1', marked('two'))],
    })
    host.graphql.timeline = () => timelinePage([forced('old')], undefined, { baseRef: null })
    on(COMPARE('old', 'old-base'), [{ total_commits: 0, commits: [] }])
    const pull = await pulls().read(PULL)
    expect([pull.state, pull.closedAt, phaseOf(pull)]).toEqual(['merged', '2026-12-06T00:00:00Z', 'two'])
  })

  it('stay on the branch where a later push brought them back', async () => {
    pullOf({ timeline: [forced('c1')] })
    on(COMPARE('c1'), [{ total_commits: 1, commits: [rawCommit('c1')] }])
    expect((await pulls().read(PULL)).commits.map((c) => [c.sha, c.onBranch])).toEqual([['c1', true]])
  })

  it('are read over every page, and a list cut short throws rather than hiding a mark', async () => {
    pullOf({ timeline: [forced('old')] })
    on(COMPARE('old'), [
      { total_commits: 2, commits: [rawCommit('older')] },
      { total_commits: 2, commits: [rawCommit('old')] },
    ])
    expect((await pulls().read(PULL)).commits).toHaveLength(3)
    on(COMPARE('old'), [{ total_commits: 2, commits: [rawCommit('older')] }])
    await expect(pulls().read(PULL)).rejects.toThrow('not all of them')
  })

  it('are all of a replaced head that shares no history with the base, which GitHub will never compare', async () => {
    pullOf({ timeline: [forced('orphan')] })
    host.answers.set(COMPARE('orphan'), () => {
      throw new GhError('gh api failed: gh: No common ancestor between tip and orphan. (HTTP 404)', 404)
    })
    on('GET repos/o/r/commits?sha=orphan&per_page=100', [[rawCommit('orphan', marked('two')), rawCommit('root')]])
    const pull = await pulls().read(PULL)
    expect(phaseOf(pull)).toBe('two')
    // GitHub's list of commits is newest first. A comparison is oldest first, and so is a reading.
    expect(pull.commits.map((c) => c.sha)).toEqual(['root', 'orphan', 'c1'])
    // Any other 404 doesn't say whether the base holds them.
    fails(COMPARE('orphan'), 404)
    await expect(pulls().read(PULL)).rejects.toThrow('404')
  })

  it('throw where GitHub no longer has the replaced head, because it may have held a mark', async () => {
    pullOf({ timeline: [forced(null)] })
    await expect(pulls().read(PULL)).rejects.toThrow('no longer has')
  })
})

describe('who may push', () => {
  const PERMISSION = 'GET repos/o/r/collaborators/alice/permission'

  it("is the push permission, and not the role's name", async () => {
    on(PERMISSION, { permission: 'write', user: { ...ALICE, permissions: { pull: true, push: true } } })
    expect(await pulls().canPush('o/r', 'alice')).toBe(true)
    on(PERMISSION, { permission: 'read', user: { ...ALICE, permissions: { pull: true, push: false } } })
    expect(await pulls().canPush('o/r', 'alice')).toBe(false)
  })

  it('is no for an account that does not exist, so that a deleted one holds nothing up for ever', async () => {
    fails(PERMISSION, 404)
    fails('GET users/alice', 404)
    expect(await pulls().canPush('o/r', 'alice')).toBe(false)
  })

  // @scenario two-phase-workflow: An access that cannot be read starts nothing
  it('throws on every other failure, which is neither a yes nor a no', async () => {
    fails(PERMISSION, 502)
    await expect(pulls().canPush('o/r', 'alice')).rejects.toThrow('502')
    // The account exists, so the 404 was about the repository.
    fails(PERMISSION, 404)
    on('GET users/alice', ALICE)
    await expect(pulls().canPush('o/r', 'alice')).rejects.toThrow('404')
    fails('GET users/alice', 403)
    await expect(pulls().canPush('o/r', 'alice')).rejects.toThrow('403')
    on(PERMISSION, { permission: 'write', user: null })
    await expect(pulls().canPush('o/r', 'alice')).rejects.toThrow('did not say')
  })

  it('asks about the login as one part of the path', async () => {
    fails('GET repos/o/r/collaborators/..%2F..%2Fx/permission', 404)
    fails('GET users/..%2F..%2Fx', 404)
    expect(await pulls().canPush('o/r', '../../x')).toBe(false)
  })
})

describe('writing to a pull request', () => {
  it('gives the address of a file at a commit, which no character of its path can end', () => {
    expect(pulls().fileUrl('o/r', 'c1', 'openspec/a b#1/(x)%.md')).toBe('https://github.com/o/r/blob/c1/openspec/a%20b%231/%28x%29%25.md')
  })

  const REQUEST = 'POST repos/o/r/pulls/40/requested_reviewers'

  it('asks one person, and throws where GitHub refuses or drops them', async () => {
    on(REQUEST, { requested_reviewers: [{ login: 'Alice' }] })
    await pulls().requestReview(PULL, 'alice')
    expect(host.calls).toEqual([{ key: REQUEST, body: { reviewers: ['alice'] } }])
    on(REQUEST, { requested_reviewers: [{ login: 'bob' }] })
    await expect(pulls().requestReview(PULL, 'alice')).rejects.toThrow('did not add them')
    fails(REQUEST, 422)
    await expect(pulls().requestReview(PULL, 'alice')).rejects.toThrow('422')
  })

  it('sends a title, a body and a comment as data, never as an argument', async () => {
    on('PATCH repos/o/r/pulls/40', {})
    on('POST repos/o/r/issues/40/comments', {})
    await pulls().edit(PULL, { title: '$(id)' })
    await pulls().comment(PULL, '@/etc/passwd')
    expect(host.calls).toEqual([
      { key: 'PATCH repos/o/r/pulls/40', body: { title: '$(id)' } },
      { key: 'POST repos/o/r/issues/40/comments', body: { body: '@/etc/passwd' } },
    ])
  })

  it('opens a pull request into the default branch', async () => {
    on('GET repos/o/r', { default_branch: 'trunk' })
    on('POST repos/o/r/pulls', { number: 41, html_url: 'https://github.com/o/r/pull/41' })
    const request = { repo: 'o/r', branch: 'igor/frontend/31-x', title: 't', body: 'b', draft: true }
    expect(await pulls().open(request)).toEqual({
      repo: 'o/r', number: 41, url: 'https://github.com/o/r/pull/41', state: 'open', draft: true,
      branch: 'igor/frontend/31-x', base: 'trunk',
    })
    expect(host.calls.at(-1)?.body).toEqual({ title: 't', head: 'igor/frontend/31-x', base: 'trunk', body: 'b', draft: true })
  })

  it('reads the state, head, title and body just before a write', async () => {
    on('GET repos/o/r/pulls/40', rawPull({ state: 'closed', merged: true }))
    expect(await pulls().now(PULL)).toEqual({ state: 'merged', head: 'c1', title: 'SPEC: Export invoices', body: '' })
  })

  it('takes the first branch name that is free', async () => {
    const refs = (...names: string[]) =>
      on('GET repos/o/r/git/matching-refs/heads/igor/frontend/31-x?per_page=100', [names.map((n) => ({ ref: `refs/heads/igor/frontend/${n}` }))])
    refs('31-xy')
    expect(await pulls().freeBranch('o/r', 'igor/frontend/31-x')).toBe('igor/frontend/31-x')
    refs('31-x', '31-x-2/sub', '31-x-4')
    expect(await pulls().freeBranch('o/r', 'igor/frontend/31-x')).toBe('igor/frontend/31-x-3')
  })
})

describe('the list of open pull requests, which GitHub pages by position', () => {
  const LIST = 'GET repos/o/r/pulls?state=open&per_page=100'
  // All from forks, so that only the count is needed and nothing is fetched.
  const fork = (number: number) => ({ ...rawPull(), number, head: { ref: 'x', sha: 'y', repo: null } })
  const open = Array.from({ length: 101 }, (_, i) => fork(300 - i))
  const without = (at: number) => open.filter((_, i) => i !== at)

  it('is read again where one closed during the read and pushed another out of it', async () => {
    // The list is #300 down to #200. #290 closes once the first page is read, so #200, alone on the
    // second page, moves onto the first and the first read misses it.
    const reads = [without(100), without(10), without(10)]
    host.answers.set(LIST, () => [reads.shift()])
    expect(await pulls().othersOpen('o/r', 200)).toEqual({ pulls: [], leftOut: 99 })
    expect(reads).toEqual([])
  })

  it('throws where it never settles, rather than leaving one out unsaid', async () => {
    let n = 0
    host.answers.set(LIST, () => [without((n += 1))])
    await expect(pulls().othersOpen('o/r')).rejects.toThrow('kept changing')
  })

  it('is read once where it fits on one page', async () => {
    on(LIST, [open.slice(0, 99)])
    expect((await pulls().othersOpen('o/r')).leftOut).toBe(99)
    expect(host.calls).toHaveLength(1)
  })
})

describe('the open changes at a commit', () => {
  const JQ = (sha: string) => `GET repos/o/r/git/trees/${sha}`
  const dir = (path: string, sha: string) => ({ path, type: 'tree', sha })
  const treeOf = (...tree: unknown[]) => ({ truncated: false, tree })

  it('are the directories under openspec/changes without the archive', async () => {
    on('GET repos/o/r/commits/igor/frontend/31-x', { commit: { tree: { sha: 'root' } } })
    on(JQ('root'), treeOf(dir('openspec', 'os')))
    on(JQ('os'), treeOf(dir('changes', 'ch')))
    on(JQ('ch'), treeOf(dir('add-billing', 'a'), dir('archive', 'b'), { path: 'README.md', type: 'blob', sha: 'c' }))
    expect(await pulls().changesAt('o/r', 'igor/frontend/31-x')).toEqual(['add-billing'])
    on(JQ('ch'), { truncated: true, tree: [] })
    await expect(pulls().changesAt('o/r', 'igor/frontend/31-x')).rejects.toThrow('too large')
  })

  it('are none where the path is not there, and an error where the commit is not', async () => {
    on('GET repos/o/r/commits/main', { commit: { tree: { sha: 'root' } } })
    on(JQ('root'), treeOf({ path: 'openspec', type: 'blob', sha: 'x' }))
    expect(await pulls().changesAt('o/r', 'main')).toEqual([])
    fails('GET repos/o/r/commits/gone', 422)
    await expect(pulls().changesAt('o/r', 'gone')).rejects.toThrow('422')
  })
})
