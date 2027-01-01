import {
  AdapterError,
  type Candidate,
  type Comment,
  daysSince,
  type Discussion,
  extractPaths,
  type Mention,
  type MentionRef,
  type MentionSurface,
} from './adapter.js'
import { RECEIPT_MARKER } from './claiming.js'
import { announcesClaim } from './comments.js'
import { gh, ghGraphql, ghPaginated, ghRaw } from './gh.js'
import {
  type ClaimSelf,
  commentsFrom,
  type GitHubTracker,
  isHolderLabel,
  isSelf,
  loginOf,
  type RawComment,
  type RawEvent,
} from './github-adapter.js'
import { mentionsAccount, notifyingNobody } from './github-text.js'
import { branchSha, defaultBranch, mayWrite, readOnce, type WriteAccess } from './github.js'
import { type Accounts, withoutCommands } from './signals.js'

const AUTHOR = 'author { __typename login ... on User { databaseId } ... on Bot { databaseId } }'

/** An item with its reviews. Only GraphQL says when an item's body or a review's text last changed. */
const ITEM = `
query($owner: String!, $name: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    databaseId
    issueOrPullRequest(number: $number) {
      __typename
      ... on Issue {
        number url title body state createdAt updatedAt lastEditedAt ${AUTHOR}
        repository { databaseId nameWithOwner }
        labels(first: 50) { nodes { name } }
        assignees(first: 10) { nodes { login } }
      }
      ... on PullRequest {
        number url title body state createdAt updatedAt lastEditedAt ${AUTHOR}
        repository { databaseId nameWithOwner }
        labels(first: 50) { nodes { name } }
        assignees(first: 10) { nodes { login } }
        isCrossRepository
        headRepository { nameWithOwner }
        commits { totalCount }
        closingIssuesReferences(first: 10) { nodes { number url repository { nameWithOwner } } }
        reviews(first: 100, after: $after) {
          pageInfo { hasNextPage endCursor }
          nodes { databaseId url state body submittedAt lastEditedAt ${AUTHOR} }
        }
      }
    }
  }
}`

/**
 * Whether a run of this Igor may have held a claim on the item when `removed` took its label off. `events`
 * are those of the label, oldest first.
 *
 * A claim opens where the Igor puts its label on or posts a claim message, and closes where it takes the
 * label off or posts a stop's receipt. Where an opening and a closing share a second, the claim counts as
 * open. A run that updated the Igor's pull request and left a person's label on gives no sign of its end,
 * so its claim counts as open too: a mention held for a cooldown costs less than a missed stop.
 */
function claimedAt(removed: RawEvent, events: readonly RawEvent[], said: readonly Comment[], self: ClaimSelf): boolean {
  const at = Date.parse(removed.created_at)
  const mine = events.filter((e) => e.id < removed.id && e.actor !== null && isSelf(e.actor, self))
  const spoken = said.filter((c) => c.author === self.login)
  const latest = (event: string, comments: readonly Comment[]): number =>
    Math.max(-Infinity, ...mine.filter((e) => e.event === event).map((e) => Date.parse(e.created_at)), ...comments.map((c) => Date.parse(c.at)))
  const opened = latest('labeled', spoken.filter((c) => announcesClaim(c) && Date.parse(c.at) <= at))
  const closed = latest('unlabeled', spoken.filter((c) => c.body.includes(RECEIPT_MARKER) && Date.parse(c.at) < at))
  return opened !== -Infinity && opened >= closed
}

/** What the App opened, on some accounts: what is open now, and what was closed lately. */
const OPENED = `
query($open: String!, $closed: String!, $after: String, $closedAfter: String, $withClosed: Boolean!) {
  open: search(query: $open, type: ISSUE, first: 100, after: $after) { ...found }
  closed: search(query: $closed, type: ISSUE, first: 100, after: $closedAfter) @include(if: $withClosed) { ...found }
}
fragment found on SearchResultItemConnection {
  pageInfo { hasNextPage endCursor }
  nodes {
    ... on Issue { createdAt repository { nameWithOwner } }
    ... on PullRequest { createdAt repository { nameWithOwner } }
  }
}`

interface Page {
  hasNextPage: boolean
  endCursor: string | null
}

interface Author {
  __typename?: string
  login: string
  databaseId?: number
}

interface RawReview {
  databaseId: number
  url: string
  state: string
  body: string | null
  submittedAt: string | null
  lastEditedAt: string | null
  author: Author | null
}

interface RawItem {
  __typename: 'Issue' | 'PullRequest'
  number: number
  url: string
  title: string
  body: string | null
  state: 'OPEN' | 'CLOSED' | 'MERGED'
  createdAt: string
  updatedAt: string
  lastEditedAt: string | null
  author: Author | null
  /** Where the item is now. After a transfer that is not the repository asked for. */
  repository: { databaseId: number; nameWithOwner: string }
  labels: { nodes: { name: string }[] }
  assignees: { nodes: { login: string }[] }
  isCrossRepository?: boolean
  headRepository?: { nameWithOwner: string } | null
  commits?: { totalCount: number }
  closingIssuesReferences?: { nodes: ({ number: number; url: string; repository: { nameWithOwner: string } } | null)[] }
  reviews?: { pageInfo: Page; nodes: (RawReview | null)[] }
}

interface ItemRead {
  repository: { databaseId: number; issueOrPullRequest: RawItem | null } | null
}

interface Item {
  repo: string
  repoId: number
  raw: RawItem
  reviews: RawReview[]
}

/** A comment on an item or on a line of a pull request, as REST gives one. */
interface RestComment extends RawComment {
  id: number
  url: string
  html_url: string
  updated_at: string
  issue_url?: string
  pull_request_url?: string
  path?: string
  line?: number | null
  original_line?: number | null
  in_reply_to_id?: number
  pull_request_review_id?: number | null
}

interface RestItem {
  number: number
  body: string | null
  pull_request?: unknown
}

/** A commit as REST gives one. An account is null, or has no fields, where GitHub links none to it. */
interface RawCommit {
  sha: string
  author: { login?: string; id?: number; type?: string } | null
  committer: { login?: string; id?: number; type?: string } | null
  commit?: { verification?: { verified?: boolean } }
}

/** One page of what GitHub gives for `compare/A...B`: some of the commits that B holds and A does not. */
interface Comparison {
  /** How many there are over all the pages. */
  total_commits: number
  commits: RawCommit[]
}

interface Found {
  repository: { nameWithOwner: string }
  createdAt: string
}
interface FoundPage {
  pageInfo: Page
  nodes: (Found | Record<string, never> | null)[]
}

const VERDICTS: Readonly<Record<string, string>> = {
  APPROVED: 'approved', CHANGES_REQUESTED: 'changes requested', COMMENTED: 'commented', DISMISSED: 'dismissed',
}

/** GitHub counts and lists no more commits than this in one comparison. */
const MOST_COMPARED = 10_000

const SEAT_FILE = /^seats\/[^/]+\.ya?ml$/

/** The last part of an API address, which is the number of what it names. */
const numberIn = (url: string | undefined): string => {
  const number = /\/(\d+)$/.exec(url ?? '')?.[1]
  if (number === undefined) throw new AdapterError(`GitHub gave an address with no number: ${url ?? 'none'}`)
  return number
}

/** The repository an API address is in, which is the current name of a renamed one. */
const repositoryIn = (url: string): string => {
  const repo = /\/repos\/([^/]+\/[^/]+)\//.exec(url)?.[1]
  if (repo === undefined) throw new AdapterError(`GitHub gave an address with no repository: ${url}`)
  return repo
}

const byAuthor = (author: Author | null): RawComment['user'] =>
  author === null
    ? null
    : {
        login: loginOf(author),
        ...(author.databaseId === undefined ? {} : { id: author.databaseId }),
        ...(author.__typename === undefined ? {} : { type: author.__typename }),
      }

/**
 * Reads GitHub for the mentions source, and for the runs that answer mentions.
 *
 * **Make a new one each time the mentions source looks for mentions, and each time an answering run,
 * about to post its reply, checks the item for a new stop.** It keeps what it read of an item, a repository's id and a person's write access, so that
 * ten mentions on one item share its reads. It gives each item's discussion as it was when first asked
 * for.
 *
 * Nothing here searches for mentions: GitHub's search does not find a mention of an App's bot account.
 */
export class GitHubMentions implements MentionSurface {
  private readonly items = new Map<string, Promise<Item>>()
  private readonly discussions = new Map<string, Promise<Discussion>>()
  private readonly ids = new Map<string, Promise<number>>()
  readonly mayWrite: WriteAccess

  constructor(
    private readonly tracker: Pick<GitHubTracker, 'claimSelf' | 'covered' | 'accountsIn'>,
    access: WriteAccess = mayWrite,
  ) {
    const read = readOnce(access)
    // An account that is gone has no login to ask about, and no access.
    this.mayWrite = async (repo, login) => login !== '' && read(repo, login)
  }

  async time(): Promise<string> {
    // A read of the rate limit counts toward none of GitHub's limits.
    const answer = await ghRaw(['api', '--include', 'rate_limit'])
    const at = Date.parse(/^date:\s*(.+?)\s*$/im.exec(answer)?.[1] ?? '')
    if (Number.isNaN(at)) throw new AdapterError('GitHub did not say what time it is')
    return new Date(at).toISOString()
  }

  async repositoriesOpenedIn(
    sources: readonly string[],
    closedSince?: string,
  ): Promise<{ repo: string; oldest: string }[]> {
    const accounts = [...new Set(sources.map((repo) => repo.split('/')[0]!.toLowerCase()))]
    if (accounts.length === 0) return []
    const app = this.tracker.claimSelf().login.replace(/\[bot\]$/, '')
    const scope = `author:app/${app} ${accounts.map((account) => `user:${account}`).join(' ')}`
    const known = new Set(sources.map((repo) => repo.toLowerCase()))
    const found = new Map<string, { repo: string; oldest: string }>()
    const take = (page: FoundPage | undefined): void => {
      for (const node of page?.nodes ?? []) {
        if (node === null || node.repository === undefined) continue
        const repo = node.repository.nameWithOwner
        if (known.has(repo.toLowerCase())) continue
        const held = found.get(repo.toLowerCase()) ?? { repo, oldest: node.createdAt }
        if (node.createdAt < held.oldest) held.oldest = node.createdAt
        found.set(repo.toLowerCase(), held)
      }
    }
    let after: string | null = null
    let closedAfter: string | null = null
    for (let open = true, closed = closedSince !== undefined; open || closed; ) {
      const data: { open: FoundPage; closed?: FoundPage } = await ghGraphql(OPENED, {
        open: `is:open ${scope}`,
        closed: `is:closed closed:>=${closedSince ?? ''} ${scope}`,
        after, closedAfter, withClosed: closed,
      })
      take(data.open)
      take(data.closed)
      // Both searches go in one request. Where only one has more pages, the other asks again from its
      // last cursor, and gets no items.
      open = data.open.pageInfo.hasNextPage
      after = data.open.pageInfo.endCursor ?? after
      closed = data.closed?.pageInfo.hasNextPage === true
      closedAfter = data.closed?.pageInfo.endCursor ?? closedAfter
    }
    if (found.size === 0) return []
    const covered = await this.tracker.covered()
    return [...found].filter(([name]) => covered.has(name)).map(([, repo]) => repo)
  }

  async mentionsSince(repo: string, since: string, only?: 'openItems'): Promise<Mention[]> {
    const open = only === 'openItems'
    const at = encodeURIComponent(since)
    // All three come in the order of creation, which GitHub uses for `issues/comments` unasked, so that
    // an item changed while the pages are read moves to no other page.
    const [comments, items, lines] = await Promise.all([
      ghPaginated<RestComment>(['api', `repos/${repo}/issues/comments?since=${at}&per_page=100`]),
      ghPaginated<RestItem>([
        'api', `repos/${repo}/issues?state=${open ? 'open' : 'all'}&since=${at}&sort=created&direction=asc&per_page=100`,
      ]),
      ghPaginated<RestComment>(['api', `repos/${repo}/pulls/comments?since=${at}&sort=created&direction=asc&per_page=100`]),
    ])
    const me = this.tracker.claimSelf().login
    const listed = new Set(items.map((item) => String(item.number)))
    const mentions: Mention[] = []
    for (const [kind, found] of [['comment', comments], ['line', lines]] as const) {
      for (const raw of found) {
        const native = numberIn(kind === 'comment' ? raw.issue_url : raw.pull_request_url)
        if (open && !listed.has(native)) continue
        if (mentionsAccount(raw.body ?? '', me)) mentions.push(await this.fromComment(kind, repositoryIn(raw.url), raw))
      }
    }
    for (const raw of items) {
      const native = String(raw.number)
      const inBody = mentionsAccount(raw.body ?? '', me)
      if (!inBody && raw.pull_request === undefined) continue
      const item = await this.item(repo, native)
      if (mentionsAccount(item.raw.body ?? '', me)) mentions.push(await this.fromBody(item))
      for (const review of item.reviews) {
        if (mentionsAccount(review.body ?? '', me)) mentions.push(await this.fromReview(item, review))
      }
    }
    const floor = Date.parse(since)
    return mentions.filter((m) => !(Date.parse(open ? m.postedAt : m.changedAt) < floor))
  }

  async readMention(ref: MentionRef): Promise<Mention> {
    if (ref.kind === 'comment' || ref.kind === 'line') {
      const id = ref.id.slice(ref.id.indexOf(':') + 1)
      const raw = await gh<RestComment>(['api', `repos/${ref.repo}/${ref.kind === 'line' ? 'pulls' : 'issues'}/comments/${id}`])
      const repo = repositoryIn(raw.url)
      // Where the repository's name is still the same, its id needs no read.
      if (repo.toLowerCase() !== ref.repo.toLowerCase() && (await this.repoId(repo)) !== ref.repoId) {
        throw new AdapterError(`${ref.link} is now in another repository`)
      }
      return this.fromComment(ref.kind, repo, raw, ref.repoId)
    }
    const item = await this.item(ref.repo, ref.native)
    if (item.repoId !== ref.repoId) throw new AdapterError(`${ref.link} is now in another repository`)
    if (ref.kind === 'body') return this.fromBody(item)
    const review = item.reviews.find((r) => `review:${r.databaseId}` === ref.id)
    if (review === undefined) throw new AdapterError(`${ref.link} was not found`)
    return this.fromReview(item, review)
  }

  discussion(ref: Pick<MentionRef, 'repo' | 'native'>): Promise<Discussion> {
    return kept(this.discussions, `${ref.repo}#${ref.native}`, () => this.readDiscussion(ref))
  }

  private async readDiscussion({ repo, native }: Pick<MentionRef, 'repo' | 'native'>): Promise<Discussion> {
    const self = this.tracker.claimSelf()
    const pull = (await this.item(repo, native)).raw.__typename === 'PullRequest'
    const [comments, events, lines] = await Promise.all([
      ghPaginated<RawComment>(['api', `repos/${repo}/issues/${native}/comments?per_page=100`]),
      ghPaginated<RawEvent>(['api', `repos/${repo}/issues/${native}/events?per_page=100`]),
      pull ? ghPaginated<RestComment>(['api', `repos/${repo}/pulls/${native}/comments?per_page=100`]) : [],
    ])
    // Read a pull request again, after its line comments: its reviews then hold the review of each, and
    // a stop given in a review since the first read is not missed.
    const item = pull ? await this.readItem(repo, native) : await this.item(repo, native)
    // GitHub puts line comments in a review, which may have no words of its own. Such a review is left
    // out: `lines` holds its comments.
    const reviews = item.reviews.filter((r) => (r.body ?? '') !== '' || r.state !== 'COMMENTED')
    const raw: { comment: RawComment; more: Pick<Comment, 'verdict' | 'file' | 'line' | 'thread'> }[] = [
      ...comments.map((comment) => ({ comment, more: {} })),
      ...reviews.map((r) => ({
        comment: { body: r.body, user: byAuthor(r.author), created_at: r.submittedAt ?? '', html_url: r.url },
        more: { verdict: VERDICTS[r.state] ?? r.state.toLowerCase() },
      })),
      ...lines.map((comment) => {
        const line = comment.line ?? comment.original_line
        // Every reply in a thread names the comment that began it, which may since have been deleted.
        const first = comment.in_reply_to_id ?? comment.id
        return {
          comment: { ...comment, created_at: shownAt(item, comment) },
          more: {
            thread: comment.html_url.replace(/\d+$/, String(first)),
            ...(comment.path === undefined ? {} : { file: comment.path }), ...(line == null ? {} : { line }),
          },
        }
      }),
    ]
    const accounts = await this.tracker.accountsIn(raw.map(({ comment }) => comment.body ?? ''))
    const said = commentsFrom(raw.map(({ comment }) => comment), accounts).map((c, i) => ({ ...c, ...raw[i]!.more }))
    const own = events.filter((e) => e.label?.name === self.holder).sort((a, b) => a.id - b.id)
    const theirs = own.filter((e) => e.actor === null || !isSelf(e.actor, self))
    return {
      item: candidateFrom(repo, item.raw),
      // The sort is stable, so comments of one kind posted in one second keep the order GitHub gave them.
      comments: said.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
      removals: theirs.filter((e) => e.event === 'unlabeled').map((e) => ({
        id: e.id, at: e.created_at, ...(e.actor === null ? {} : { by: e.actor.login }),
        ...(claimedAt(e, own, said, self) ? {} : { unclaimed: true as const }),
      })),
      // Where GitHub no longer names the account that added the label, that account may have been a bot's.
      handedOver: theirs.filter((e) => e.event === 'labeled' && e.actor !== null && e.actor.type !== 'Bot').map((e) => e.created_at),
    }
  }

  async changesSeatFile({ repo, repoId, native }: Pick<MentionRef, 'repo' | 'repoId' | 'native'>, store: string): Promise<boolean> {
    // The store may have been renamed since it was configured, so where the names differ, the ids decide.
    if (repo.toLowerCase() !== store.toLowerCase() && (await this.repoId(store)) !== repoId) return false
    const { raw } = await this.item(repo, native)
    if (raw.__typename !== 'PullRequest' || raw.state !== 'OPEN') return false
    const files = await ghPaginated<{ filename: string; previous_filename?: string }>([
      'api', `repos/${repo}/pulls/${native}/files?per_page=100`,
    ])
    return files.some((f) => SEAT_FILE.test(f.filename) || SEAT_FILE.test(f.previous_filename ?? ''))
  }

  async trusts({ repo, native }: Pick<MentionRef, 'repo' | 'native'>, head: string): Promise<boolean> {
    const { raw } = await this.item(repo, native)
    // Where the head's repository is gone, nothing shows that it was not a fork.
    if (raw.isCrossRepository !== false || raw.headRepository == null) return false
    // Compared with the default branch because the checkout also holds the commits of the pull request's
    // base branch, which GitHub's list of the pull request's commits leaves out.
    const tip = await branchSha(repo, await defaultBranch(repo))
    const pages = await ghPaginated<Comparison>(['api', `repos/${repo}/compare/${tip}...${head}?per_page=100`])
    const commits = pages.flatMap((page) => page.commits)
    const total = pages[0]?.total_commits ?? MOST_COMPARED
    if (total >= MOST_COMPARED || commits.length !== total) return false
    const self = this.tracker.claimSelf()
    const isApp = (who: RawCommit['author']): boolean => who?.id !== undefined && isSelf({ id: who.id, ...(who.type === undefined ? {} : { type: who.type }) }, self)
    // Another bot is refused by its type: the access GitHub reports for a bot is no guide to what it can do.
    const writes = async (who: RawCommit['author']): Promise<boolean> =>
      isApp(who) || (who?.login !== undefined && who.type !== 'Bot' && (await this.mayWrite(repo, who.login).catch(() => false)))
    for (const { author, committer, commit } of commits) {
      // `web-flow` is GitHub's own account, the committer of commits made on its website and by the App
      // through its API. Whoever pushes a commit can also write that name into it, so in a commit that
      // isn't the App's, the name counts only with GitHub's valid signature.
      const committed = committer?.login === 'web-flow' ? isApp(author) || commit?.verification?.verified === true : await writes(committer)
      if (!committed || !(await writes(author))) return false
    }
    return true
  }

  async reply({ repo, native }: Pick<MentionRef, 'repo' | 'native'>, body: string, igors: readonly string[], mentionLine = ''): Promise<void> {
    const worded = withoutCommands(notifyingNobody(body), [this.tracker.claimSelf().login, ...igors])
    // Escaped again: where `withoutCommands` put `to ` into a URL, the space ends the URL, and an `@`
    // after it would notify somebody.
    const quiet = notifyingNobody(worded)
    const posted = await gh<{ html_url?: string }>(
      ['api', `repos/${repo}/issues/${native}/comments`, '--method', 'POST', '--input', '-'],
      JSON.stringify({ body: mentionLine === '' ? quiet : `${mentionLine}\n\n${quiet}` }),
    )
    if (typeof posted.html_url !== 'string') throw new AdapterError(`GitHub did not confirm the reply on ${repo}#${native}`)
  }

  /** An item under the name its repository now has, with every page of its reviews. */
  private item(repo: string, native: string): Promise<Item> {
    return kept(this.items, `${repo}#${native}`, () => this.readItem(repo, native))
  }

  private async readItem(repo: string, native: string): Promise<Item> {
    const [owner = '', name = ''] = repo.split('/')
    const reviews: RawReview[] = []
    let after: string | null = null
    for (;;) {
      const data: ItemRead = await ghGraphql(ITEM, { owner, name, number: Number(native), after })
      const raw = data.repository?.issueOrPullRequest
      if (raw == null) throw new AdapterError(`${repo}#${native} could not be read`)
      // The item was transferred. An answer would show its new repository's content here, to people who may
      // not be allowed to read that repository.
      if (raw.repository.databaseId !== data.repository!.databaseId) {
        throw new AdapterError(`${repo}#${native} is now in another repository`)
      }
      reviews.push(...(raw.reviews?.nodes ?? []).filter((r): r is RawReview => r !== null && r.submittedAt !== null))
      if (raw.reviews?.pageInfo.hasNextPage !== true) {
        return { repo: raw.repository.nameWithOwner, repoId: raw.repository.databaseId, raw, reviews }
      }
      after = raw.reviews.pageInfo.endCursor
    }
  }

  private repoId(repo: string): Promise<number> {
    return kept(this.ids, repo, async () => {
      const { id } = await gh<{ id: number }>(['api', `repos/${repo}`])
      if (typeof id !== 'number') throw new AdapterError(`GitHub gave no id for ${repo}`)
      return id
    })
  }

  private async fromComment(kind: 'comment' | 'line', repo: string, raw: RestComment, repoId?: number): Promise<Mention> {
    const native = numberIn(kind === 'comment' ? raw.issue_url : raw.pull_request_url)
    return {
      id: `${kind}:${raw.id}`, kind, repo, repoId: repoId ?? (await this.repoId(repo)), native, link: raw.html_url,
      postedAt: kind === 'line' ? shownAt(await this.item(repo, native), raw) : raw.created_at, changedAt: raw.updated_at, ...(await this.said(raw.body, raw.user)),
    }
  }

  private async fromBody({ repo, repoId, raw }: Item): Promise<Mention> {
    return {
      id: `body:${repoId}#${raw.number}`, kind: 'body', repo, repoId, native: String(raw.number), link: raw.url,
      postedAt: raw.createdAt, changedAt: raw.lastEditedAt ?? raw.createdAt,
      ...(await this.said(raw.body, byAuthor(raw.author))),
    }
  }

  private async fromReview({ repo, repoId, raw }: Item, review: RawReview): Promise<Mention> {
    return {
      id: `review:${review.databaseId}`, kind: 'review', repo, repoId, native: String(raw.number), link: review.url,
      postedAt: review.submittedAt!, 
      // One edited as a draft was last edited before anybody else could read it.
      changedAt: later(review.lastEditedAt, review.submittedAt!),
      ...(await this.said(review.body, byAuthor(review.author))),
    }
  }

  private async said(
    body: string | null,
    user: RawComment['user'],
  ): Promise<{ author: string; authorId: number | undefined; bot: boolean; text: string; accounts: Accounts }> {
    const text = body ?? ''
    return {
      author: user?.login ?? '', authorId: user?.id, bot: user?.type === 'Bot', text,
      accounts: await this.tracker.accountsIn([text]),
    }
  }
}

/**
 * When others could first read a comment on a line. GitHub gives the time it was drafted, and shows
 * the comment only once its review is submitted. Read the item after the comment, so that its reviews
 * hold this one's. Where they don't, `updated_at` stands in: submitting
 * the review updates it.
 */
const shownAt = ({ reviews }: Item, comment: RestComment): string => {
  const review = reviews.find((r) => r.databaseId === comment.pull_request_review_id)
  return later(review?.submittedAt ?? comment.updated_at, comment.created_at)
}

const later = (a: string | null, b: string): string => (a !== null && Date.parse(a) > Date.parse(b) ? a : b)

/** What `held` has for `key`, in any letter case, or else what `read` gives, which it then keeps, even a failure. */
function kept<T>(held: Map<string, Promise<T>>, key: string, read: () => Promise<T>): Promise<T> {
  const answer = held.get(key.toLowerCase()) ?? read()
  held.set(key.toLowerCase(), answer)
  return answer
}

function candidateFrom(repo: string, raw: RawItem): Candidate {
  const body = raw.body ?? ''
  const labels = raw.labels.nodes.map((l) => l.name)
  return {
    id: `github:${repo}#${raw.number}`, tracker: 'github', repo, native: String(raw.number), url: raw.url,
    title: raw.title, body, author: loginOf(raw.author), state: raw.state === 'OPEN' ? 'open' : 'closed',
    labels, assignees: raw.assignees.nodes.map((a) => a.login), holders: labels.filter(isHolderLabel),
    paths: extractPaths(raw.title, body), createdAt: raw.createdAt, updatedAt: raw.updatedAt,
    ageDays: daysSince(raw.createdAt), idleDays: daysSince(raw.updatedAt),
    ...(raw.__typename === 'Issue' ? {} : {
      pullRequest: {
        fork: raw.isCrossRepository !== false || raw.headRepository == null,
        commits: raw.commits?.totalCount ?? Infinity,
        closes: (raw.closingIssuesReferences?.nodes ?? []).flatMap((n) =>
          n === null ? [] : [{ repo: n.repository.nameWithOwner, native: String(n.number), url: n.url }]),
      },
    }),
  }
}
