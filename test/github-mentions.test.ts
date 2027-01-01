import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mentionCandidate, type MentionRef } from '../src/adapter.js'
import { isGoAhead, isStop, withoutCommands } from '../src/signals.js'

/** A stand-in for GitHub. `rest` holds REST answers by their path, with no `?` part, and `items` GraphQL answers by item. */
const github = vi.hoisted(() => ({
  rest: new Map<string, unknown>(),
  items: new Map<string, Record<string, unknown> | undefined>(),
  searches: [] as unknown[],
  calls: [] as string[],
  sent: [] as string[],
}))
vi.mock('../src/gh.js', async (actual) => {
  const real = await actual<typeof import('../src/gh.js')>()
  const rest = async (args: readonly string[], input = ''): Promise<unknown> => {
    const path = args.find((a) => a.includes('/') || a === 'rate_limit')!
    const method = args.includes('--method') ? args[args.indexOf('--method') + 1]! : 'GET'
    github.calls.push(method === 'GET' ? path : `${method} ${path}`)
    if (method !== 'GET') github.sent.push(input)
    const answer = github.rest.get(`${method === 'GET' ? '' : `${method} `}${path.replace(/\?.*/, '')}`)
    if (answer instanceof Error) throw answer
    return answer ?? (method === 'GET' ? [] : { html_url: 'https://github.com/o/r/issues/7#issuecomment-50' })
  }
  return {
    ...real, gh: rest, ghPaginated: rest, ghRaw: rest,
    ghGraphql: async (query: string, vars: Record<string, unknown>) => {
      if (query.includes('search(')) {
        const from = (cursor: unknown): string => (cursor === null ? '' : ` @${String(cursor)}`)
        github.calls.push(`search ${String(vars['open'])}${from(vars['after'])}` +
          (vars['withClosed'] === true ? ` | ${String(vars['closed'])}${from(vars['closedAfter'])}` : ''))
        const none = { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] }
        return { open: none, closed: none, ...(github.searches.shift() as object) }
      }
      const repo = `${String(vars['owner'])}/${String(vars['name'])}`
      const page = vars['after'] === null ? '' : `@${String(vars['after'])}`
      github.calls.push(`item ${repo}#${String(vars['number'])}${page}`)
      const item = github.items.get(`${repo}#${String(vars['number'])}${page}`)
      if (item === undefined) return { repository: null }
      const { repoId = 9, nameWithOwner = repo, askedId = repoId, ...raw } = item
      return { repository: { databaseId: askedId, issueOrPullRequest: { ...raw, repository: { databaseId: repoId, nameWithOwner } } } }
    },
  }
})

const { GitHubTracker } = await import('../src/github-adapter.js')
const { GhError } = await import('../src/gh.js')
const { GitHubMentions } = await import('../src/github-mentions.js')
const { answerMention } = await import('../src/answering.js')
const { AnswerRuns } = await import('../src/mentions.js')
const { roleNamed } = await import('./github-world.js')
const { World } = await import('./mentions-world.js')

const ME = { login: 'acme-backend[bot]', id: 99, type: 'Bot' }
const DANA = { login: 'dana', id: 5, type: 'User' }
const T = (time: string): string => `2026-12-20T${time}:00Z`
const reader = (): InstanceType<typeof GitHubMentions> =>
  new GitHubMentions(new GitHubTracker({ role: 'backend', account: { login: ME.login, id: ME.id } }))

const byGraphql = (who: typeof DANA) => ({ __typename: who.type, login: who.login.replace('[bot]', ''), databaseId: who.id })
const issue = (over: Record<string, unknown> = {}) => ({
  __typename: 'Issue', number: 7, url: 'https://github.com/o/r/issues/7', title: 'Totals', body: 'Fix `src/total.ts`',
  state: 'OPEN', createdAt: T('09:00'), updatedAt: T('10:05'), lastEditedAt: null, author: byGraphql(DANA),
  labels: { nodes: [] }, assignees: { nodes: [] }, ...over,
})
const review = (over: Record<string, unknown> = {}) => ({
  databaseId: 31, url: 'https://github.com/o/r/pull/7#pullrequestreview-31', state: 'COMMENTED',
  body: '@acme-backend why?', submittedAt: T('10:00'), lastEditedAt: null, author: byGraphql(DANA), ...over,
})
const pull = (over: Record<string, unknown> = {}, reviews: unknown[] = []) => issue({
  __typename: 'PullRequest', url: 'https://github.com/o/r/pull/7', isCrossRepository: false,
  headRepository: { nameWithOwner: 'o/r' }, commits: { totalCount: 1 }, closingIssuesReferences: { nodes: [] },
  reviews: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: reviews }, ...over,
})
const comment = (over: Record<string, unknown> = {}) => ({
  id: 21, url: 'https://api.github.com/repos/o/r/issues/comments/21', html_url: 'https://github.com/o/r/issues/7#issuecomment-21',
  issue_url: 'https://api.github.com/repos/o/r/issues/7', body: '@acme-backend can you look at this?', user: DANA,
  created_at: T('10:00'), updated_at: T('10:00'), ...over,
})
const lineComment = (over: Record<string, unknown> = {}) => ({
  id: 41, url: 'https://api.github.com/repos/o/r/pulls/comments/41', html_url: 'https://github.com/o/r/pull/7#discussion_r41',
  pull_request_url: 'https://api.github.com/repos/o/r/pulls/7', body: '@acme-backend this line?', user: DANA,
  created_at: T('10:00'), updated_at: T('10:00'), path: 'src/total.ts', line: 3, ...over,
})
const listed = (over: Record<string, unknown> = {}) => ({ number: 7, body: 'Fix it', ...over })
const at = (path: string, answer: unknown): void => void github.rest.set(path, answer)
const itemIs = (item: Record<string, unknown> | undefined, key = 'o/r#7'): void => void github.items.set(key, item)

beforeEach(() => {
  github.rest.clear()
  github.items.clear()
  github.searches.length = 0
  github.calls.length = 0
  github.sent.length = 0
  at('repos/o/r', { id: 9, default_branch: 'main' })
  at('repos/o/r/collaborators/dana/permission', { user: { permissions: { push: true } } })
  itemIs(issue())
})

describe('the mentions in a repository', () => {
  // @scenario surface-adapter: A mention arrives with its requester
  // @scenario surface-adapter: A mention of an App's account is found
  // @scenario surface-adapter: A mention's candidate carries its own time
  it('gives a comment with who wrote it, and the time its text last changed', async () => {
    at('repos/o/r/issues/comments', [comment({ created_at: T('09:30') })])
    const [mention, ...rest] = await reader().mentionsSince('o/r', T('10:00'))
    expect(rest).toEqual([])
    expect(mention).toEqual({
      id: 'comment:21', kind: 'comment', repo: 'o/r', repoId: 9, native: '7',
      link: 'https://github.com/o/r/issues/7#issuecomment-21', postedAt: T('09:30'), changedAt: T('10:00'),
      author: 'dana', authorId: 5, bot: false, text: '@acme-backend can you look at this?', accounts: {},
    })
    const { item } = await reader().discussion(mention!)
    expect(item.updatedAt).toBe(T('10:05'))
    expect(mentionCandidate(item, mention!)).toMatchObject({ id: 'github:o/r#7', updatedAt: T('10:00'), requester: { id: 'comment:21' } })
    expect(github.calls.some((c) => c.startsWith('search'))).toBe(false)
  })

  // @scenario surface-adapter: A mention in a pull request's line comment arrives
  it('gives a comment on a line of a diff', async () => {
    at('repos/o/r/pulls/comments', [lineComment()])
    expect(await reader().mentionsSince('o/r', T('09:00'))).toMatchObject([{ id: 'line:41', kind: 'line', native: '7' }])
  })

  // @scenario surface-adapter: A line comment drafted before its review carries the submission time
  it('times a comment on a line from when its review was submitted, and not from its draft', async () => {
    itemIs(pull({}, [review({ body: '' })]))
    const draft = lineComment({ created_at: T('08:50'), updated_at: T('10:00'), pull_request_review_id: 31 })
    at('repos/o/r/pulls/comments', [draft])
    expect(await reader().mentionsSince('o/r', T('09:00'))).toMatchObject([{ id: 'line:41', postedAt: T('10:00'), changedAt: T('10:00') }])
    at('repos/o/r/issues/7/comments', [comment({ created_at: T('09:30') })])
    at('repos/o/r/issues/7/events', [])
    at('repos/o/r/pulls/7/comments', [draft])
    expect((await reader().discussion({ repo: 'o/r', native: '7' })).comments.map((c) => c.at)).toEqual([T('09:30'), T('10:00')])
  })

  // @scenario directed-interaction: A stop drafted in a review counts from its submission
  it('holds a mention for the cooldown from when the review of a drafted stop was submitted', async () => {
    const w = await World.started((x) => x.start({ cooldownMinutes: 60 }))
    const minutes = (n: number): string => w.iso(w.now + n * 60_000)
    const submitted = minutes(-5)
    itemIs(pull({}, [review({ body: '', submittedAt: submitted })]))
    at('repos/o/r/issues/7/comments', [])
    at('repos/o/r/issues/7/events', [])
    at('repos/o/r/pulls/7/comments', [
      lineComment({ body: '@igor-backend stop', created_at: minutes(-125), updated_at: submitted, pull_request_review_id: 31 }),
    ])
    const [stop] = (await reader().discussion({ repo: 'o/r', native: '7' })).comments
    const item = w.item()
    item.discussion.comments.push(stop!)
    const m = w.mention(item)
    expect((await w.cycle()).report.held).toMatchObject([{ link: m.link, cause: 'stop' }])
    expect((await w.cycle(40)).on).toEqual([])
    expect((await w.cycle(10)).on).toEqual([m.id])
  })

  it('gives a review submitted after the listing read its pull request, with its line comments', async () => {
    at('repos/o/r/issues/comments', [])
    at('repos/o/r/issues', [listed({ pull_request: {}, body: '@acme-backend why?' })])
    at('repos/o/r/pulls/comments', [])
    at('repos/o/r/issues/7/comments', [])
    at('repos/o/r/issues/7/events', [])
    itemIs(pull({ body: '@acme-backend why?' }))
    const source = reader()
    expect(await source.mentionsSince('o/r', T('08:00'))).toHaveLength(1)
    itemIs(pull({ body: '@acme-backend why?' }, [review({ body: '@acme-backend stop', submittedAt: T('10:03') })]))
    at('repos/o/r/pulls/7/comments', [lineComment({ created_at: T('08:50'), updated_at: T('10:09'), pull_request_review_id: 31 })])
    const { comments } = await source.discussion({ repo: 'o/r', native: '7' })
    expect(comments.map((c) => [c.at, c.body])).toEqual([[T('10:03'), '@acme-backend stop'], [T('10:03'), '@acme-backend this line?']])
  })

  it('names a comment\'s repository as it is called now, since GitHub redirects no reply', async () => {
    const now = 'https://api.github.com/repos/o/new'
    at('repos/o/r/issues/comments', [comment({ url: `${now}/issues/comments/21`, issue_url: `${now}/issues/7` })])
    at('repos/o/new', { id: 9 })
    expect(await reader().mentionsSince('o/r', T('09:00'))).toMatchObject([{ repo: 'o/new', repoId: 9 }])
  })

  // @scenario surface-adapter: Two mentions on one item in one read
  it('gives each of two mentions on one item', async () => {
    at('repos/o/r/issues/comments', [comment(), comment({ id: 22, user: { login: 'eli', id: 6, type: 'User' } })])
    expect((await reader().mentionsSince('o/r', T('09:00'))).map((m) => [m.id, m.native, m.author]))
      .toEqual([['comment:21', '7', 'dana'], ['comment:22', '7', 'eli']])
  })

  // @scenario surface-adapter: A mention in a pull request review
  // @scenario surface-adapter: A review's mention carries its last edit time
  // @scenario surface-adapter: A mention added by editing a review is found
  it('gives a review submitted before the read and edited since', async () => {
    itemIs(pull({}, [review({ lastEditedAt: T('10:20') }), review({ databaseId: 32, body: 'fine' }), null]))
    at('repos/o/r/issues', [listed({ pull_request: {} })])
    expect(await reader().mentionsSince('o/r', T('10:10'))).toMatchObject([{ id: 'review:31', postedAt: T('10:00'), changedAt: T('10:20') }])
  })

  // @scenario surface-adapter: A review edited before it was submitted carries its submission time
  it('gives a review that was edited as a draft the time it was submitted', async () => {
    itemIs(pull({}, [review({ lastEditedAt: T('09:50') })]))
    at('repos/o/r/issues', [listed({ pull_request: {} })])
    expect(await reader().mentionsSince('o/r', T('09:55'))).toMatchObject([{ id: 'review:31', changedAt: T('10:00') }])
  })

  it('reads every page of the reviews, and passes over one not submitted yet', async () => {
    const more = { pageInfo: { hasNextPage: true, endCursor: 'p2' }, nodes: [review({ submittedAt: null })] }
    itemIs(pull({ reviews: more }))
    itemIs(pull({}, [review({ databaseId: 33 })]), 'o/r#7@p2')
    at('repos/o/r/issues', [listed({ pull_request: {} })])
    expect((await reader().mentionsSince('o/r', T('09:00'))).map((m) => m.id)).toEqual(['review:33'])
  })

  // @scenario surface-adapter: A mention in an issue's body
  // @scenario surface-adapter: A mention in a body never edited carries its item's creation time
  it('gives an item whose body mentions the Igor, with the time the body last changed', async () => {
    const body = '@acme-backend please'
    itemIs(issue({ body }))
    at('repos/o/r/issues', [listed({ body })])
    expect(await reader().mentionsSince('o/r', T('08:00'))).toMatchObject([
      { id: 'body:9#7', kind: 'body', link: 'https://github.com/o/r/issues/7', changedAt: T('09:00'), author: 'dana', authorId: 5, text: body },
    ])
    // The issue's own `updatedAt` is 10:05, as after a comment, but its body never changed.
    expect(await reader().mentionsSince('o/r', T('10:00'))).toEqual([])
    itemIs(issue({ body, lastEditedAt: T('10:02') }))
    expect(await reader().mentionsSince('o/r', T('10:00'))).toMatchObject([{ postedAt: T('09:00'), changedAt: T('10:02') }])
  })

  it.each([
    // @scenario surface-adapter: A mention in other letter case is found
    ['@Acme-Backend fix this', 1],
    // @scenario surface-adapter: An address with the name after an `@` is not a mention
    ['ops@acme-backend', 0],
    // @scenario surface-adapter: A quoted or code mention is not a mention
    ['> @acme-backend fix this', 0],
    ['ask with `@acme-backend`', 0],
    ['see https://example.com/@acme-backend', 0],
    // @scenario surface-adapter: A longer name is not a mention
    ['@acme-backend-2 fix this', 0],
  ])('reads %j as %i mentions', async (body, count) => {
    at('repos/o/r/issues/comments', [comment({ body })])
    expect(await reader().mentionsSince('o/r', T('09:00'))).toHaveLength(count)
  })

  it('says that a bot wrote one, and names nobody where the account is gone', async () => {
    at('repos/o/r/issues/comments', [comment({ user: { login: 'dependabot[bot]', id: 8, type: 'Bot' } }), comment({ id: 22, user: null })])
    expect(await reader().mentionsSince('o/r', T('09:00'))).toMatchObject([{ bot: true }, { bot: false, author: '', authorId: undefined }])
  })

  it('gives, of open items alone, what was posted since', async () => {
    at('repos/o/r/issues', [listed()])
    at('repos/o/r/issues/comments', [
      comment(), comment({ id: 22, created_at: T('08:00') }),
      comment({ id: 23, issue_url: 'https://api.github.com/repos/o/r/issues/8' }),
    ])
    expect((await reader().mentionsSince('o/r', T('09:30'), 'openItems')).map((m) => m.id)).toEqual(['comment:21'])
    expect(github.calls.find((c) => c.startsWith('repos/o/r/issues?'))).toContain('state=open')
  })

  it.each(['repos/o/r/issues/comments', 'repos/o/r/issues', 'repos/o/r/pulls/comments'])('throws where %s fails', async (path) => {
    at(path, new GhError('502', 502))
    await expect(reader().mentionsSince('o/r', T('09:00'))).rejects.toThrow('502')
  })

  it('makes three requests for a repository where nothing changed', async () => {
    await reader().mentionsSince('o/r', T('09:00'))
    expect(github.calls).toHaveLength(3)
  })
})

describe('one mention read by its id', () => {
  const ref = (over: Partial<MentionRef> = {}): MentionRef => ({
    id: 'comment:21', kind: 'comment', repo: 'o/r', repoId: 9, native: '7', link: 'https://github.com/o/r/issues/7#issuecomment-21',
    postedAt: T('10:00'), ...over,
  })
  const COMMENT = 'repos/o/r/issues/comments/21'

  // @scenario surface-adapter: A mention read by its id gives its author and text
  it('gives the author, whether it is a bot, and the text', async () => {
    at(COMMENT, comment())
    at('repos/o/r/pulls/comments/41', lineComment())
    itemIs(pull({ body: 'hello' }, [review()]))
    expect(await reader().readMention(ref())).toMatchObject({ author: 'dana', bot: false, text: '@acme-backend can you look at this?' })
    expect(github.calls).toHaveLength(1)
    expect(await reader().readMention(ref({ id: 'line:41', kind: 'line' }))).toMatchObject({ id: 'line:41', text: '@acme-backend this line?' })
    expect(await reader().readMention(ref({ id: 'review:31', kind: 'review' }))).toMatchObject({ id: 'review:31', text: '@acme-backend why?' })
    expect(await reader().readMention(ref({ id: 'body:9#7', kind: 'body' }))).toMatchObject({ id: 'body:9#7', text: 'hello' })
  })

  // @scenario surface-adapter: A mention in a renamed repository is still read
  it('follows a rename, which keeps the repository\'s id', async () => {
    at(COMMENT, comment({ url: 'https://api.github.com/repos/o/renamed/issues/comments/21' }))
    at('repos/o/renamed', { id: 9 })
    itemIs(issue({ nameWithOwner: 'o/renamed' }))
    expect(await reader().readMention(ref())).toMatchObject({ repo: 'o/renamed', repoId: 9 })
    expect(await reader().readMention(ref({ id: 'body:9#7', kind: 'body' }))).toMatchObject({ repo: 'o/renamed' })
  })

  // @scenario surface-adapter: A mention in a transferred issue's body fails its read
  it('throws where the read reaches another repository', async () => {
    itemIs(issue({ nameWithOwner: 'o/other', repoId: 10 }))
    await expect(reader().readMention(ref({ id: 'body:9#7', kind: 'body' }))).rejects.toThrow('another repository')
    at(COMMENT, comment({ url: 'https://api.github.com/repos/o/other/issues/comments/21' }))
    at('repos/o/other', { id: 10 })
    await expect(reader().readMention(ref())).rejects.toThrow('another repository')
  })

  it('throws where the mention is gone', async () => {
    at(COMMENT, new GhError('Not Found', 404))
    await expect(reader().readMention(ref())).rejects.toThrow('Not Found')
    itemIs(pull({}, [review()]))
    await expect(reader().readMention(ref({ id: 'review:99', kind: 'review' }))).rejects.toThrow('not found')
    itemIs(undefined)
    await expect(reader().readMention(ref({ id: 'body:9#7', kind: 'body' }))).rejects.toThrow('could not be read')
  })
})

describe('what is said on an item', () => {
  const on = { repo: 'o/r', native: '7' }

  it('gives comments, reviews and line comments in the order they were posted', async () => {
    itemIs(pull({}, [
      review({ state: 'CHANGES_REQUESTED', body: '', submittedAt: T('10:02') }), review({ databaseId: 32, body: '', submittedAt: T('10:03') }),
    ]))
    at('repos/o/r/issues/7/comments', [comment({ created_at: T('10:04') })])
    at('repos/o/r/pulls/7/comments', [
      lineComment(), lineComment({ id: 42, line: null, original_line: 8, in_reply_to_id: 41, created_at: T('10:01'), html_url: 'https://github.com/o/r/pull/7#discussion_r42' }),
    ])
    const { comments } = await reader().discussion(on)
    // Review 32 is left out: it has no words, and it neither approves nor asks for changes.
    expect(comments.map(({ at: time, verdict, file, line, thread }) => ({ time, verdict, file, line, thread }))).toEqual([
      { time: T('10:00'), file: 'src/total.ts', line: 3, thread: 'https://github.com/o/r/pull/7#discussion_r41' },
      { time: T('10:01'), file: 'src/total.ts', line: 8, thread: 'https://github.com/o/r/pull/7#discussion_r41' },
      { time: T('10:02'), verdict: 'changes requested' },
      { time: T('10:04') },
    ])
  })

  it('gives when others took the Igor\'s label off, and last put it on', async () => {
    const event = (id: number, kind: string, actor: object | null, name = 'igor:backend') =>
      ({ id, event: kind, actor, label: { name }, created_at: T(`10:0${id}`) })
    at('repos/o/r/issues/7/events', [
      event(5, 'unlabeled', null), event(1, 'labeled', DANA), event(2, 'unlabeled', DANA), event(3, 'labeled', ME),
      event(4, 'unlabeled', ME), event(6, 'unlabeled', DANA, 'bug'),
    ])
    expect(await reader().discussion(on)).toMatchObject({ handedOver: [T('10:01')] })
    expect((await reader().discussion(on)).removals).toEqual([
      { id: 2, at: T('10:02'), by: 'dana', unclaimed: true }, { id: 5, at: T('10:05'), unclaimed: true },
    ])
  })

  // @scenario directed-interaction: A bot's label frees no mention held for a stop
  // Where the account that added the label was deleted, GitHub names none, so nothing shows that a person added it.
  it.each<[string, object | null, string[]]>([
    ['a person', DANA, [T('10:05')]],
    ['another bot', { login: 'renovate[bot]', id: 77, type: 'Bot' }, []],
    ['this Igor', ME, []],
    ['an account GitHub no longer names', null, []],
  ])('gives a label added after a stop as a hand-over only from a person: %s', async (_who, actor, handedOver) => {
    at('repos/o/r/issues/7/comments', [comment({ body: '@igor-backend stop', created_at: T('10:04') })])
    at('repos/o/r/issues/7/events', [{ id: 1, event: 'labeled', actor, label: { name: 'igor:backend' }, created_at: T('10:05') }])
    expect((await reader().discussion(on)).handedOver).toEqual(handedOver)
  })

  it('gives a pull request as a candidate, with the issues it closes', async () => {
    const closes = [{ number: 3, url: 'https://github.com/o/r/issues/3', repository: { nameWithOwner: 'o/r' } }, null]
    itemIs(pull({ closingIssuesReferences: { nodes: closes }, state: 'MERGED', labels: { nodes: [{ name: 'bug' }, { name: 'igor:web' }] } }))
    expect((await reader().discussion(on)).item).toMatchObject({
      state: 'closed', holders: ['igor:web'], paths: ['src/total.ts'],
      pullRequest: { fork: false, commits: 1, closes: [{ repo: 'o/r', native: '3', url: 'https://github.com/o/r/issues/3' }] },
    })
    itemIs(pull({ headRepository: null }))
    expect((await reader().discussion(on)).item.pullRequest?.fork).toBe(true)
  })

  it.each(['repos/o/r/issues/7/comments', 'repos/o/r/pulls/7/comments', 'repos/o/r/issues/7/events'])('throws where %s fails', async (path) => {
    itemIs(pull())
    at(path, new GhError('502', 502))
    await expect(reader().discussion(on)).rejects.toThrow('502')
  })

  it('reads an item once for ten mentions on it', async () => {
    const read = reader()
    await Promise.all(Array.from({ length: 10 }, () => read.discussion(on)))
    expect(github.calls).toHaveLength(3)
  })

  it('reads nothing of an item that was transferred since', async () => {
    itemIs(issue({ nameWithOwner: 'o/secret', repoId: 10, askedId: 9 }))
    await expect(reader().discussion(on)).rejects.toThrow('another repository')
  })

  it('knows an open pull request that changes a seat file', async () => {
    const changes = (files: unknown[]): Promise<boolean> => {
      at('repos/o/r/pulls/7/files', files)
      return reader().changesSeatFile({ ...on, repoId: 9 }, 'o/r')
    }
    expect(await changes([{ filename: 'seats/dana.yaml' }])).toBe(false)
    itemIs(pull())
    expect(await changes([{ filename: 'seats/dana.yaml' }])).toBe(true)
    expect(await changes([{ filename: 'old.yml', previous_filename: 'seats/dana.yml' }])).toBe(true)
    expect(await changes([{ filename: 'seats/deep/x.yml' }, { filename: 'docs/seats/x.yml' }])).toBe(false)
    itemIs(pull({ state: 'MERGED' }))
    expect(await changes([{ filename: 'seats/dana.yaml' }])).toBe(false)
  })

  it('knows the lore store by its id where it was renamed, and no other repository', async () => {
    itemIs(pull())
    at('repos/o/r/pulls/7/files', [{ filename: 'seats/dana.yaml' }])
    at('repos/o/old', { id: 9 })
    at('repos/o/lore', { id: 10 })
    expect(await reader().changesSeatFile({ ...on, repoId: 9 }, 'o/old')).toBe(true)
    expect(await reader().changesSeatFile({ ...on, repoId: 9 }, 'o/lore')).toBe(false)
  })
})

describe('a mention after the Igor\'s label was taken off', () => {
  const CLAIM = 'I picked this up.\n\n<!-- igor:claim -->'
  const CATCH_UP = 'I picked this up.\n\n<!-- igor:catch-up -->'
  const RECEIPT = 'I released this.\n\n<!-- igor:receipt -->'
  const STOPPED = 'I released this.\n\n<!-- igor:stopped -->\n\n<!-- igor:receipt -->'
  const IGOR = { ...ME, login: 'igor-backend[bot]' }
  const OTHER = { login: 'igor-frontend[bot]', id: 98, type: 'Bot' }
  type Step = [who: object, act: 'labeled' | 'unlabeled' | { says: string }, when?: 'in the same second']

  /** Whether a mention made after the steps is handed on. The steps are a minute apart unless one says otherwise. */
  const answered = async (steps: readonly Step[]): Promise<boolean> => {
    const w = await World.started()
    const events: unknown[] = []
    const said: unknown[] = []
    steps.forEach(([who, act, when], n) => {
      if (when === undefined) w.now += 60_000
      const made = { id: n + 1, created_at: w.iso() }
      if (typeof act === 'string') events.push({ ...made, event: act, actor: who, label: { name: 'igor:backend' } })
      else said.push(comment({ ...made, user: who, body: act.says, html_url: `https://github.com/o/r/issues/7#issuecomment-${n + 1}` }))
    })
    at('repos/o/r/issues/7/events', events)
    at('repos/o/r/issues/7/comments', said)
    const surface = w.surface()
    const tracker = new GitHubTracker({ role: 'backend', account: { login: IGOR.login, id: IGOR.id } })
    w.surface = () => ({ ...surface, discussion: () => new GitHubMentions(tracker).discussion({ repo: 'o/r', native: '7' }) })
    const m = w.mention(w.item())
    const { on, report } = await w.cycle()
    if (on.length === 0) expect(report.held).toMatchObject([{ link: m.link, cause: 'stop' }])
    return on.includes(m.id)
  }

  // @scenario directed-interaction: A label taken off while no run is at work holds no mention
  it.each<[string, Step[]]>([
    ['no run ever claimed the item', [[DANA, 'labeled'], [DANA, 'unlabeled']]],
    ['only a person\'s comment has a claim\'s mark', [[DANA, 'labeled'], [DANA, { says: CLAIM }], [DANA, 'unlabeled']]],
    ['only another Igor had claimed the item', [[DANA, 'labeled'], [OTHER, { says: CLAIM }], [DANA, 'unlabeled']]],
    ['a run claimed the item only later, and gave it back', [[DANA, 'labeled'], [DANA, 'unlabeled'], [IGOR, 'labeled'], [IGOR, { says: CLAIM }], [IGOR, 'unlabeled']]],
  ])('is answered at once where %s', async (_name, steps) => {
    expect(await answered(steps)).toBe(true)
  })

  // @scenario directed-interaction: A label taken off after a claim has ended holds no mention
  it.each<[string, Step[]]>([
    ['gave its claim back', [[IGOR, 'labeled'], [IGOR, { says: CLAIM }], [IGOR, 'unlabeled'], [DANA, 'labeled'], [DANA, 'unlabeled']]],
    ['answered a stop', [[DANA, 'labeled'], [IGOR, { says: CLAIM }], [IGOR, { says: RECEIPT }], [DANA, 'labeled'], [DANA, 'unlabeled']]],
  ])('is answered at once where the last run %s', async (_name, steps) => {
    expect(await answered(steps)).toBe(true)
  })

  // @scenario directed-interaction: A label taken off during a claiming run holds a mention
  // @scenario directed-interaction: A label left on by a finished update holds a mention once taken off
  it.each<[string, Step[]]>([
    ['the Igor put the label on', [[IGOR, 'labeled'], [DANA, 'unlabeled']]],
    ['the Igor had claimed a person\'s hand-over, though it posted no receipt', [[DANA, 'labeled'], [IGOR, { says: CLAIM }], [DANA, 'unlabeled']]],
    ['the Igor was updating its pull request', [[DANA, 'labeled'], [IGOR, { says: CATCH_UP }], [DANA, 'unlabeled']]],
    ['the label was put back by a bot and taken off again', [
      [IGOR, 'labeled'], [IGOR, { says: CLAIM }], [DANA, 'unlabeled'], [{ login: 'renovate[bot]', id: 77, type: 'Bot' }, 'labeled'], [DANA, 'unlabeled'],
    ]],
    ['the Igor said something else during its run', [[IGOR, 'labeled'], [IGOR, { says: CLAIM }], [IGOR, { says: 'A note.' }], [DANA, 'unlabeled']]],
    ['another Igor stopped meanwhile', [[DANA, 'labeled'], [IGOR, { says: CLAIM }], [OTHER, { says: RECEIPT }], [DANA, 'unlabeled']]],
    ['a later run gave its own claim back', [[IGOR, 'labeled'], [DANA, 'unlabeled'], [IGOR, 'labeled'], [IGOR, 'unlabeled']]],
    ['the Igor posted its receipt later', [[DANA, 'labeled'], [IGOR, { says: CLAIM }], [DANA, 'unlabeled'], [IGOR, { says: RECEIPT }]]],
    ['the claim and the removal share a second', [[DANA, 'labeled'], [IGOR, { says: CLAIM }], [DANA, 'unlabeled', 'in the same second']]],
    ['the removal and the receipt share a second', [
      [DANA, 'labeled'], [IGOR, { says: CLAIM }], [DANA, 'unlabeled'], [IGOR, { says: RECEIPT }, 'in the same second'],
    ]],
    ['one claim ended and the next began in one second', [
      [IGOR, 'labeled'], [IGOR, 'unlabeled'], [DANA, 'labeled', 'in the same second'], [IGOR, { says: CLAIM }, 'in the same second'], [DANA, 'unlabeled'],
    ]],
    ['the Igor\'s receipt says so', [[DANA, 'labeled'], [DANA, 'unlabeled'], [IGOR, { says: STOPPED }]]],
  ])('is held where %s', async (_name, steps) => {
    expect(await answered(steps)).toBe(false)
  })
})

// @scenario directed-interaction: A failed read of the reviews leaves the mention waiting
it('leaves a mention waiting where a page of its pull request\'s reviews could not be read', async () => {
  itemIs(pull({ reviews: { pageInfo: { hasNextPage: true, endCursor: 'p2' }, nodes: [review()] } }))
  at('repos/o/r/issues/7/comments', [comment()])
  const w = await World.started()
  const surface = w.surface()
  w.surface = () => ({ ...surface, discussion: () => reader().discussion({ repo: 'o/r', native: '7' }) })
  w.start()
  const m = w.mention(w.item())
  expect((await w.cycle()).on).toEqual([])
  expect(w.waiting).toEqual([m.id])
  itemIs(pull({}, [review()]), 'o/r#7@p2')
  expect((await w.cycle()).on).toEqual([m.id])
})

describe('whether a pull request\'s commits are trusted', () => {
  const on = { repo: 'o/r', native: '7' }
  const WEB = { login: 'web-flow', id: 19864447, type: 'User' }
  const BOT = { login: 'dependabot[bot]', id: 8, type: 'Bot' }
  const commit = (author: unknown, committer: unknown = author, sha = 'head') => ({ sha, author, committer })
  /** A commit whose committer is `web-flow`, GitHub's own account: signed by GitHub, or only naming it. */
  const byGitHub = (author: unknown, verified = true) =>
    ({ ...commit(author, WEB), commit: { verification: { verified, reason: verified ? 'valid' : 'unsigned' } } })
  /** Sets the commits, and their count, that GitHub gives as held by `head` and not by the default branch. */
  const held = (commits: unknown[], total = commits.length): void => {
    const pages = Array.from({ length: Math.max(1, Math.ceil(commits.length / 100)) }, (_, n) => commits.slice(n * 100, (n + 1) * 100))
    at('repos/o/r/compare/tip...head', pages.map((page) => ({ total_commits: total, commits: page })))
  }
  const trusts = (...commits: unknown[]): Promise<boolean> => {
    held(commits)
    return reader().trusts(on, 'head')
  }
  const NONE = { user: { permissions: { push: false } } }
  beforeEach(() => {
    itemIs(pull())
    at('repos/o/r/git/ref/heads/main', { sha: 'tip' })
    for (const login of ['web-flow', 'guest', 'dependabot%5Bbot%5D', 'acme-backend%5Bbot%5D']) at(`repos/o/r/collaborators/${login}/permission`, NONE)
  })

  it('trusts commits by people with write access', async () => {
    expect(await trusts(commit(DANA, DANA, 'first'), commit(DANA))).toBe(true)
  })

  it('gives an account that is gone no access, without asking', async () => {
    expect(await reader().mayWrite('o/r', '')).toBe(false)
    expect(github.calls).toEqual([])
  })

  it('trusts the App\'s own commits, pushed or made through the API', async () => {
    expect(await trusts(commit(ME, WEB), commit(ME))).toBe(true)
  })

  it.each([
    ['a commit GitHub links to no account', null, DANA],
    ['a commit whose committer it links to none', DANA, {}],
    ['a commit whose committer is null', DANA, null],
    ['a commit by an account without write access', { login: 'guest', id: 6, type: 'User' }, DANA],
    ['another App\'s commit', BOT, WEB],
    ['a commit that names GitHub as its committer and carries no word on its signature', DANA, WEB],
    ['an account of another type with the App\'s number', { ...ME, type: 'User' }, ME],
  ])('does not trust %s, beside a trusted one', async (_name, author, committer) => {
    expect(await trusts(commit(author, committer), commit(DANA, DANA, 'second'))).toBe(false)
  })

  // @scenario directed-interaction: Another bot's commit runs no commands, whatever its access
  it.each([
    ['author', BOT, DANA],
    ['committer', DANA, BOT],
  ])('does not trust a commit whose %s is another bot with write access, nor read that access', async (_name, author, committer) => {
    const access = 'repos/o/r/collaborators/dependabot%5Bbot%5D/permission'
    at(access, { user: { permissions: { push: true } } })
    expect(await trusts(commit(author, committer))).toBe(false)
    expect(github.calls).not.toContain(access)
  })

  it('counts a failed read of an author\'s access as none', async () => {
    at('repos/o/r/collaborators/dana/permission', new GhError('502', 502))
    expect(await trusts(commit(DANA))).toBe(false)
  })

  it('trusts no pull request from a fork, nor one whose head repository is gone', async () => {
    itemIs(pull({ isCrossRepository: true }))
    expect(await trusts(commit(DANA))).toBe(false)
    itemIs(pull({ headRepository: null }))
    expect(await trusts(commit(DANA))).toBe(false)
  })

  it('trusts none where GitHub gives fewer commits than it counts, or may not count them all', async () => {
    held([commit(DANA)], 2)
    expect(await reader().trusts(on, 'head')).toBe(false)
    at('repos/o/r/compare/tip...head', [])
    expect(await reader().trusts(on, 'head')).toBe(false)
    expect(await trusts(...Array.from({ length: 9_999 }, () => commit(DANA)))).toBe(true)
    expect(await trusts(...Array.from({ length: 10_000 }, () => commit(DANA)))).toBe(false)
  })

  it('trusts a head that is on the default branch', async () => {
    expect(await trusts()).toBe(true)
  })

  /** The commands given to the worker of a run that answers a mention on the pull request `item`. */
  const commandsOf = async (item: Record<string, unknown>, ...commits: unknown[]): Promise<readonly string[] | undefined> => {
    itemIs(item)
    held(commits)
    at('repos/o/r/issues/7/comments', [comment()])
    at('repos/o/r/issues/comments', [comment()])
    let given: readonly string[] | undefined
    const read = reader()
    const [mention] = await read.mentionsSince('o/r', T('09:00'))
    const discussion = await read.discussion(on)
    await answerMention(new AnswerRuns(), { candidate: mentionCandidate(discussion.item, mention!), discussion }, {
      role: roleNamed('backend', { commands: ['npm test'] }), identity: ME.login, igors: [], lore: '', surface: reader,
      provider: { name: 'fake', provision: async () => ({ path: '/t', outbox: '/o', head: async () => 'head', release: async () => undefined }) as never },
      worker: async ({ allowedTools }) => { given = allowedTools; return { is_error: false, result: 'Read, not run.' } as never },
      visibility: async () => 'private', record: async () => undefined, notice: (error) => { throw error },
    })
    expect(JSON.parse(github.sent.at(-1)!)).toMatchObject({ body: expect.stringContaining('Read, not run.') })
    return given
  }

  it.each([
    // @scenario directed-interaction: A fork's pull request is answered without running its code
    ['from a fork', pull({ isCrossRepository: true }), [commit(DANA)]],
    // @scenario directed-interaction: A Dependabot pull request is answered without running its code
    ['by Dependabot', pull(), [byGitHub(BOT)]],
    // @scenario directed-interaction: A pull request with too many commits to read runs no commands
    // GitHub counts no further than 10,000, so there may be more.
    ['of 10,000 commits', pull(), Array.from({ length: 10_000 }, () => commit(DANA))],
    // @scenario directed-interaction: A commit linked to no account is treated as a bot's
    // No commands run on a bot's commit either: see Dependabot's, above.
    ['with a commit linked to no account', pull(), [commit(null)]],
    // @scenario directed-interaction: A commit naming web-flow without a valid signature runs no commands
    ['with an unsigned commit that names GitHub as its committer', pull(), [byGitHub(DANA, false)]],
    // @scenario directed-interaction: A website commit by someone without write access runs no commands
    ['with a website commit by someone without write access', pull(), [byGitHub({ login: 'guest', id: 6, type: 'User' })]],
  ])('answers on a pull request %s without running a command', async (_name, item, commits) => {
    expect(await commandsOf(item, ...commits)).toEqual([])
  })

  // @scenario directed-interaction: No commands run over a base branch's untrusted commit
  it('answers without running a command where only the base branch holds an untrusted commit', async () => {
    at('repos/o/r/pulls/7/commits', [commit(DANA)])
    expect(await commandsOf(pull(), byGitHub(BOT), commit(DANA))).toEqual([])
  })

  // @scenario directed-interaction: Commands may run on a long stack of trusted commits
  it('runs the role\'s commands on 300 commits by people with write access, and reads them all', async () => {
    const commits = Array.from({ length: 300 }, () => commit(DANA))
    expect(await commandsOf(pull(), ...commits)).toEqual(['Bash(npm test)'])
    expect(await commandsOf(pull(), ...commits, commit(BOT))).toEqual([])
  })

  // @scenario directed-interaction: A commit whose author's access cannot be read runs no commands
  it('answers without running a command where an author\'s access cannot be read', async () => {
    at('repos/o/r/collaborators/dana/permission', new GhError('502', 502))
    expect(await commandsOf(pull(), commit(DANA))).toEqual([])
  })

  // @scenario directed-interaction: Commands may run on a commit made on GitHub's website
  it('runs the role\'s commands on a website commit by someone with write access', async () => {
    expect(await commandsOf(pull(), byGitHub(DANA))).toEqual(['Bash(npm test)'])
  })

  // @scenario directed-interaction: Commands may run on the Igor's own pushed commits
  // An Igor pushes by asking GitHub's API to make each commit, and GitHub then names itself, `web-flow`,
  // as the committer.
  it('runs the role\'s commands on the App\'s own commits', async () => {
    expect(await commandsOf(pull(), commit(ME, WEB))).toEqual(['Bash(npm test)'])
  })
})

describe('the repositories where the App has an item open', () => {
  const found = (nodes: unknown[], endCursor: string | null = null) => ({ pageInfo: { hasNextPage: endCursor !== null, endCursor }, nodes })
  const node = (repo: string, createdAt: string) => ({ createdAt, repository: { nameWithOwner: repo } })
  beforeEach(() => at('installation/repositories', [{ repositories: [{ full_name: 'O/Two' }, { full_name: 'o/three' }] }]))

  // @scenario directed-interaction: A repository the App cannot act in is not read
  // @scenario directed-interaction: A repository on an account no source is on is not read
  // The search is asked only for the accounts that own a source, so it finds nothing elsewhere.
  it('gives each outside the sources that the App can act in, with its oldest open item', async () => {
    github.searches.push(
      { open: found([node('O/two', T('09:00')), node('o/r', T('08:00')), node('o/hidden', T('08:00')), {}, null], 'p2'), closed: found([node('o/three', T('07:00'))], 'c2') },
      { open: found([node('o/Two', T('07:00'))]), closed: found([]) },
    )
    expect(await reader().repositoriesOpenedIn(['O/r'], T('06:00'))).toEqual([{ repo: 'O/two', oldest: T('07:00') }, { repo: 'o/three', oldest: T('07:00') }])
    expect(github.calls.slice(0, 2)).toEqual([
      `search is:open author:app/acme-backend user:o | is:closed closed:>=${T('06:00')} author:app/acme-backend user:o`,
      `search is:open author:app/acme-backend user:o @p2 | is:closed closed:>=${T('06:00')} author:app/acme-backend user:o @c2`,
    ])
  })

  it('gives none that is a source, which is read anyway', async () => {
    github.searches.push({ open: found([node('o/three', T('07:00'))]) })
    expect(await reader().repositoriesOpenedIn(['O/Three'])).toEqual([])
  })

  it('makes one request where there is none', async () => {
    expect(await reader().repositoriesOpenedIn(['o/r'])).toEqual([])
    expect(github.calls).toEqual(['search is:open author:app/acme-backend user:o'])
    expect(await reader().repositoriesOpenedIn([])).toEqual([])
    expect(github.calls).toHaveLength(1)
  })
})

describe('a reply', () => {
  const posted = async (body: string, igors: string[] = []): Promise<string> => {
    await reader().reply({ repo: 'o/r', native: '7' }, body, igors)
    expect(github.calls.at(-1)).toBe('POST repos/o/r/issues/7/comments')
    return (JSON.parse(github.sent.at(-1)!) as { body: string }).body
  }

  // @scenario graceful-handoff: A handoff that answers a mention
  it('posts the mention line of a handoff as it is, above words that notify nobody', async () => {
    const line = 'For @maya (assigned).'
    await reader().reply({ repo: 'o/r', native: '7' }, '**triage** released this: ask @sam.', [], line)
    expect((JSON.parse(github.sent.at(-1)!) as { body: string }).body).toBe(`${line}\n\n**triage** released this: ask @\u200Bsam.`)
  })

  it('notifies nobody', async () => {
    expect(await posted('ask @alice about `@types/node`')).toBe('ask @\u200Balice about `@types/node`')
  })

  // @scenario directed-interaction: An answer that begins with "stop" is reworded
  it('does not open with a stop', async () => {
    expect(await posted('Stop using the old API.')).toBe('Answer: Stop using the old API.')
  })

  // @scenario directed-interaction: An answer that begins with "go ahead" is reworded
  it('does not open with a go-ahead', async () => {
    expect(await posted('Go ahead with the merge.')).toBe('Answer: Go ahead with the merge.')
  })

  it('gives no Igor a stop in a command it shows', async () => {
    expect(await posted('Write this:\n\n```\n@acme-web stop\n```')).toBe('Write this:\n\n```\n@acme-web to stop\n```')
    expect(await posted('`@acme-web stop`\n`@acme-web stop`')).toBe('`@acme-web to stop`\n`@acme-web to stop`')
    expect(await posted('acme-web stop, please', ['acme-web[bot]'])).toBe('acme-web to stop, please')
    expect(await posted('`@to stop`')).toBe('`@to to stop`')
    expect(await posted('ask @alice to stop')).toBe('ask @\u200Balice to stop')
  })

  it.each(['&#64;acme-web stop', '@\u200Bacme-web stop', 'cc.@acme-web stop', 'x-@acme-web go ahead', 'a@b.com@acme-web stop'])(
    'gives no Igor a command in %s', async (text) => {
      const body = await posted(`${text} now`)
      expect(isStop(body, 'acme-web[bot]', {})).toBe(false)
      expect(isGoAhead(body, 'acme-web[bot]', {})).toBe(false)
      expect(body).toMatch(/ to (?:stop|go ahead) now$/)
    })

  it.each(['on the branch `@acme-web-stop`', 'push to @acme-web-resume first', '@acme-web--stop'])(
    'gives no Igor a command in a name that a hyphen joins to a verb: %s', async (text) => {
      const body = await posted(text)
      expect(isStop(body, 'acme-web[bot]', {}) || isGoAhead(body, 'acme-web[bot]', {})).toBe(false)
    })

  it('posts nothing where no wording keeps an Igor from reading a command', () => {
    expect(() => withoutCommands('to stop', ['to[bot]'])).toThrow('could not be worded')
  })

  it('notifies nobody where a reworded command stood in a URL', async () => {
    expect(await posted('See https://x.example.com/@acme-web:stop/@alice.'))
      .toBe('See https://x.example.com/@acme-web:to to stop/@\u200Balice.')
  })

  it('throws where GitHub does not confirm the post', async () => {
    at('POST repos/o/r/issues/7/comments', [comment()])
    await expect(reader().reply({ repo: 'o/r', native: '7' }, 'Hello', [])).rejects.toThrow('did not confirm')
  })
})

describe('GitHub\'s own time', () => {
  it('is read from an answer\'s Date header', async () => {
    at('rate_limit', 'HTTP/2.0 200 OK\r\nDate: Sun, 20 Dec 2026 10:00:05 GMT\r\n\r\n{"date":"x"}')
    expect(await reader().time()).toBe('2026-12-20T10:00:05.000Z')
    at('rate_limit', 'HTTP/2.0 200 OK\r\n\r\n{}')
    await expect(reader().time()).rejects.toThrow('what time it is')
  })
})
