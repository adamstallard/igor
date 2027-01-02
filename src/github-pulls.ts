import { AdapterError, type Candidate, type OtherPull, type PullNow, type PullRequestHost } from './adapter.js'
import { gh, GhError, ghGraphql, ghPaginated } from './gh.js'
import { loginOf, type OwnIdentity, ownPulls, readIssue } from './github-adapter.js'
import { defaultBranch, directoriesUnder, openPullRequest, requestReviewer } from './github.js'
import type { OwnPull, PullCommit, PullReading, PullReview, RequestEvent } from './phases.js'
import { type Git, type GitToken, TreeError, withBareRepository } from './worktree.js'

/** An account as REST gives it, or null for one that is deleted. */
type Account = { login: string; id: number; type?: string } | null

/** What the list of pull requests gives of one. */
interface ListedPull {
  number: number
  title: string
  body: string | null
  /** The repository is null for a fork that is deleted. */
  head: { ref: string; sha: string; repo: { id: number } | null }
  base: { ref: string; repo: { id: number } }
}

interface RawPull extends ListedPull {
  html_url: string
  state: 'open' | 'closed'
  merged: boolean
  draft: boolean
  closed_at: string | null
  /** Null while GitHub computes it. */
  mergeable: boolean | null
  commits: number
  changed_files: number
}

interface RawCommit {
  sha: string
  parents: { sha: string }[]
  commit: { message: string; committer: { date: string } }
  /** The accounts that GitHub finds by the email addresses in the commit. */
  author: Account
  committer: Account
}

interface RawReview {
  id: number
  user: Account
  state: string
  body: string | null
  commit_id: string | null
  submitted_at: string
}

type RawEvent =
  | { __typename: 'HeadRefForcePushedEvent'; createdAt: string; beforeCommit: { oid: string } | null }
  | {
      __typename: 'ReviewRequestedEvent' | 'ReviewRequestRemovedEvent'
      createdAt: string
      /** A team has no login. Null where GitHub doesn't say who it was. */
      requestedReviewer: { __typename: string; login?: string } | null
    }

interface RawTimeline {
  repository: {
    pullRequest: {
      baseRefOid: string
      /** Null where the base branch is gone. */
      baseRef: { target: { oid: string } } | null
      timelineItems: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: RawEvent[] }
    }
  }
}

const TIMELINE = `
query($owner: String!, $name: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      baseRefOid
      baseRef { target { oid } }
      timelineItems(
        first: 100
        after: $after
        itemTypes: [HEAD_REF_FORCE_PUSHED_EVENT, REVIEW_REQUESTED_EVENT, REVIEW_REQUEST_REMOVED_EVENT]
      ) {
        pageInfo { hasNextPage endCursor }
        nodes {
          __typename
          ... on HeadRefForcePushedEvent { createdAt beforeCommit { oid } }
          ... on ReviewRequestedEvent { createdAt requestedReviewer { ...who } }
          ... on ReviewRequestRemovedEvent { createdAt requestedReviewer { ...who } }
        }
      }
    }
  }
}

fragment who on RequestedReviewer {
  __typename
  ... on User { login }
  ... on Bot { login }
  ... on Mannequin { login }
}`

/** `PENDING`, a review begun and not submitted, is left out. */
const REVIEW_STATES: Record<string, PullReview['state']> = {
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'changes-requested',
  DISMISSED: 'dismissed',
  COMMENTED: 'commented',
}

/** What `args` prints, or `undefined` where git's answer is no, which it gives by exiting with 1. */
const unlessNo = (git: Git, ...args: string[]): Promise<string | undefined> =>
  git(...args).catch((error: unknown) => {
    if (error instanceof TreeError && error.exitCode === 1) return undefined
    throw error
  })

/** The most entries that GitHub gives on one page. */
const PAGE = 100

/** How many times `listOpen` reads the list again before it throws. */
const SETTLE_READS = 5

/**
 * Every open pull request of `repo`. Throws where the list keeps changing while it is read.
 *
 * GitHub numbers this list's pages by position. If a pull request closes between two page
 * requests, every later one moves up a place, and the first of the next page moves onto a page
 * that was already read, so the read misses it. A list that may have had a second page is
 * therefore read again until two reads in a row give the same pull requests.
 */
async function listOpen(repo: string): Promise<ListedPull[]> {
  const read = (): Promise<ListedPull[]> =>
    ghPaginated<ListedPull>(['api', `repos/${repo}/pulls?state=open&per_page=${PAGE}`])
  let last = await read()
  // A list of exactly one page is read again too. There may have been a second page with a single
  // pull request on it, which moved onto the first page while that was being read.
  for (let again = 0; last.length >= PAGE; again += 1) {
    if (again === SETTLE_READS) throw new AdapterError(`the open pull requests of ${repo} kept changing while they were read`)
    const next = await read()
    if (next.length === last.length && next.every((pull, i) => pull.number === last[i]!.number)) break
    last = next
  }
  return last
}

const stateFrom = (pull: RawPull): OwnPull['state'] => (pull.merged ? 'merged' : pull.state)

/**
 * One Igor's own pull requests on GitHub, for a role whose work goes in two phases on one pull
 * request: a specification, then its implementation.
 */
export class GitHubPulls implements PullRequestHost {
  constructor(
    private readonly self: OwnIdentity,
    /** Authenticates the fetches that `cleanMerges` and `othersOpen` make. */
    private readonly token: GitToken,
  ) {}

  async openOwn(repo: string): Promise<{ item: Candidate; pull: OwnPull }[]> {
    const own = await ownPulls(repo, this.self, 'open')
    const out: { item: Candidate; pull: OwnPull }[] = []
    for (const { item: number, pull } of own) {
      const item = await readIssue(repo, number)
      // `undefined` means that the issue was deleted or moved to another repository. Its pull request is
      // left out, and the others are still returned.
      if (item === undefined) continue
      out.push({ item: { ...item, inFlight: own.find((o) => o.item === number)!.inFlight }, pull })
    }
    return out
  }

  async ownFor(item: Candidate): Promise<OwnPull[]> {
    return (await ownPulls(item.repo, this.self, 'all')).filter((o) => o.item === item.native).map((o) => o.pull)
  }

  async read(pull: OwnPull): Promise<PullReading> {
    const at = `repos/${pull.repo}/pulls/${pull.number}`
    // Asked for first, because GitHub starts to compute `mergeable` when it is asked.
    const before = await this.get(pull)
    const [commits, files, reviews, comments, timeline, conversation] = await Promise.all([
      ghPaginated<RawCommit>(['api', `${at}/commits?per_page=100`]),
      ghPaginated<{ filename: string; status: string; previous_filename?: string }>(['api', `${at}/files?per_page=100`]),
      ghPaginated<RawReview>(['api', `${at}/reviews?per_page=100`]),
      ghPaginated<{ pull_request_review_id: number | null; path: string; line?: number | null; body: string }>([
        'api',
        `${at}/comments?per_page=100`,
      ]),
      this.timeline(pull),
      ghPaginated<{ user: Account; body: string | null }>([
        'api',
        `repos/${pull.repo}/issues/${pull.number}/comments?per_page=100`,
      ]),
    ])
    const replaced = await this.replaced(pull.repo, timeline.base, timeline.replacedHeads)
    const now = await this.get(pull)

    if (now.head.sha !== before.head.sha || now.base.ref !== before.base.ref) {
      throw new AdapterError(`${pull.url} changed while it was read`)
    }
    // GitHub lists at most 250 commits and 3,000 files of a pull request, and doesn't say that it stopped.
    if (commits.length !== now.commits || (now.commits > 0 && !commits.some((c) => c.sha === now.head.sha))) {
      throw new AdapterError(`GitHub listed ${commits.length} commits of ${pull.url}, which has ${now.commits}`)
    }
    if (files.length !== now.changed_files) {
      throw new AdapterError(`GitHub listed ${files.length} changed files of ${pull.url}, which has ${now.changed_files}`)
    }

    const current = new Set(commits.map((c) => c.sha))
    return {
      repo: pull.repo,
      number: now.number,
      url: now.html_url,
      state: stateFrom(now),
      draft: now.draft,
      branch: now.head.ref,
      base: now.base.ref,
      ...(now.closed_at === null ? {} : { closedAt: now.closed_at }),
      title: now.title,
      body: now.body ?? '',
      head: now.head.sha,
      mergeable: now.mergeable === null ? 'unknown' : now.mergeable ? 'clean' : 'conflicting',
      commits: [
        ...replaced.filter((c) => !current.has(c.sha)).map((c) => this.commit(c, false)),
        ...commits.map((c) => this.commit(c, true)),
      ],
      reviews: reviews.flatMap((r) => {
        const state = REVIEW_STATES[r.state]
        if (state === undefined) return []
        return {
          id: String(r.id),
          author: r.user?.login ?? '',
          bot: r.user?.type === 'Bot',
          state,
          commit: r.commit_id ?? '',
          at: r.submitted_at,
          body: r.body ?? '',
          comments: comments
            .filter((c) => c.pull_request_review_id === r.id)
            .map((c) => ({ path: c.path, ...(c.line == null ? {} : { line: c.line }), body: c.body })),
        }
      }),
      requests: timeline.requests,
      ownComments: conversation.filter((c) => this.isSelf(c.user)).map((c) => c.body ?? ''),
      // A copied file names its source too, but doesn't change it.
      paths: files.flatMap((f) =>
        f.status === 'renamed' && f.previous_filename !== undefined ? [f.previous_filename, f.filename] : [f.filename],
      ),
    }
  }

  async now(pull: OwnPull): Promise<PullNow> {
    const raw = await this.get(pull)
    return { state: stateFrom(raw), head: raw.head.sha, title: raw.title, body: raw.body ?? '' }
  }

  async canPush(repo: string, login: string): Promise<boolean> {
    const name = encodeURIComponent(login)
    try {
      const found = await gh<{ user?: { permissions?: { push?: boolean } } | null } | null>([
        'api',
        `repos/${repo}/collaborators/${name}/permission`,
      ])
      const push = found?.user?.permissions?.push
      if (typeof push !== 'boolean') throw new AdapterError(`GitHub did not say whether ${login} may push to ${repo}`)
      return push
    } catch (error) {
      if (!(error instanceof GhError && error.status === 404)) throw error
      // A 404 means either that no such account exists or that the App can't see the repository.
      // Only the first is a certain no, so the account itself is asked for.
      try {
        await gh(['api', `users/${name}`])
      } catch (missing) {
        if (missing instanceof GhError && missing.status === 404) return false
        throw missing
      }
      throw error
    }
  }

  async cleanMerges(pull: PullReading, merges: readonly PullCommit[]): Promise<ReadonlySet<string>> {
    const clean = new Set<string>()
    if (merges.length === 0) return clean
    const refspecs = [`+refs/heads/${pull.base}:refs/igor/base`, `+refs/pull/${pull.number}/head:refs/igor/head`]
    await withBareRepository(pull.repo, refspecs, this.token, async (git) => {
      for (const { sha } of merges) {
        const [tree, first, second, ...more] = (await git('log', '-1', '--format=%T %P', sha)).trim().split(' ')
        if (first === undefined || second === undefined || more.length > 0) continue
        if ((await unlessNo(git, 'merge-base', '--is-ancestor', second, 'refs/igor/base')) === undefined) continue
        // Git refuses to merge two commits that share no history, so such a merge isn't a clean one.
        if ((await unlessNo(git, 'merge-base', first, second)) === undefined) continue
        const merged = await unlessNo(git, 'merge-tree', '--write-tree', '--no-messages', first, second)
        if (merged?.trim() === tree) clean.add(sha)
      }
    })
    return clean
  }

  fileUrl(repo: string, commit: string, path: string): string {
    // A parenthesis could end the link that a body makes of this address.
    const encoded = path.split('/').map((part) => encodeURIComponent(part).replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29')))
    return `https://github.com/${repo}/blob/${commit}/${encoded.join('/')}`
  }

  defaultBranch(repo: string): Promise<string> {
    return defaultBranch(repo)
  }

  async freeBranch(repo: string, wanted: string): Promise<string> {
    const refs = await ghPaginated<{ ref: string }>(['api', `repos/${repo}/git/matching-refs/heads/${wanted}?per_page=100`])
    // A branch `<name>/x` rules out `<name>` too, because git can't hold both.
    const taken = (name: string): boolean =>
      refs.some(({ ref }) => ref === `refs/heads/${name}` || ref.startsWith(`refs/heads/${name}/`))
    let name = wanted
    for (let n = 2; taken(name); n += 1) name = `${wanted}-${n}`
    return name
  }

  async open(request: { repo: string; branch: string; title: string; body: string; draft: boolean }): Promise<OwnPull> {
    const { repo, branch, title, body, draft } = request
    const base = await defaultBranch(repo)
    const { number, url } = await openPullRequest(repo, branch, base, title, body, draft)
    return { repo, number, url, state: 'open', draft, branch, base }
  }

  async edit(pull: OwnPull, change: { title?: string; body?: string }): Promise<void> {
    await gh(
      ['api', `repos/${pull.repo}/pulls/${pull.number}`, '--method', 'PATCH', '--input', '-'],
      JSON.stringify(change),
    )
  }

  async comment(pull: OwnPull, body: string): Promise<void> {
    await gh(
      ['api', `repos/${pull.repo}/issues/${pull.number}/comments`, '--method', 'POST', '--input', '-'],
      JSON.stringify({ body }),
    )
  }

  async requestReview(pull: OwnPull, login: string): Promise<void> {
    await requestReviewer(pull.repo, pull.number, login)
  }

  async othersOpen(repo: string, own?: number): Promise<{ pulls: OtherPull[]; leftOut: number }> {
    const open = (await listOpen(repo)).filter((p) => p.number !== own)
    const inside = open.filter((p) => p.head.repo?.id === p.base.repo.id)
    const leftOut = open.length - inside.length
    if (inside.length === 0) return { pulls: [], leftOut }
    const refspecs = [
      ...new Set(inside.map((p) => `+refs/heads/${p.base.ref}:refs/igor/base/${p.base.ref}`)),
      ...inside.map((p) => `+refs/pull/${p.number}/head:refs/igor/pull/${p.number}`),
    ]
    // Diffed by git, because GitHub's API leaves out the diff of a large file.
    const pulls = await withBareRepository(repo, refspecs, this.token, async (git) => {
      const out: OtherPull[] = []
      for (const p of inside) {
        const range = `refs/igor/base/${p.base.ref}...refs/igor/pull/${p.number}`
        const diff = await git('diff', '--no-ext-diff', '--no-textconv', range, '--', 'openspec/')
        out.push({ number: p.number, title: p.title, body: p.body ?? '', diff })
      }
      return out
    })
    return { pulls, leftOut }
  }

  async changesAt(repo: string, ref: string): Promise<string[]> {
    return (await directoriesUnder(repo, ref, 'openspec/changes')).filter((name) => name !== 'archive')
  }

  private async get(pull: OwnPull): Promise<RawPull> {
    return gh<RawPull>(['api', `repos/${pull.repo}/pulls/${pull.number}`])
  }

  private isSelf(account: Account): boolean {
    return account?.type === 'Bot' && account.id === this.self.account.id
  }

  /**
   * `own` is no proof that the App made the commit. GitHub finds a commit's author and committer
   * by the email addresses written in it, and anybody who can push to the branch can write the
   * App's address there.
   */
  private commit(raw: RawCommit, onBranch: boolean): PullCommit {
    return {
      sha: raw.sha,
      parents: raw.parents.map((p) => p.sha),
      message: raw.commit.message,
      own: this.isSelf(raw.author) && this.isSelf(raw.committer),
      at: raw.commit.committer.date,
      onBranch,
    }
  }

  private async timeline(pull: OwnPull): Promise<{ base: string; requests: RequestEvent[]; replacedHeads: string[] }> {
    const [owner, name] = pull.repo.split('/')
    const requests: RequestEvent[] = []
    const replacedHeads: string[] = []
    let after: string | undefined
    for (;;) {
      const data: RawTimeline = await ghGraphql<RawTimeline>(TIMELINE, {
        owner,
        name,
        number: pull.number,
        ...(after === undefined ? {} : { after }),
      })
      const { baseRef, baseRefOid, timelineItems } = data.repository.pullRequest
      for (const event of timelineItems.nodes) {
        if (event.__typename === 'HeadRefForcePushedEvent') {
          if (event.beforeCommit === null) {
            throw new AdapterError(`GitHub no longer has a commit that a force push took off ${pull.url}`)
          }
          replacedHeads.push(event.beforeCommit.oid)
          continue
        }
        const who = event.requestedReviewer
        if (who?.login === undefined) continue
        requests.push({
          reviewer: loginOf({ __typename: who.__typename, login: who.login }),
          kind: event.__typename === 'ReviewRequestedEvent' ? 'requested' : 'withdrawn',
          at: event.createdAt,
        })
      }
      if (!timelineItems.pageInfo.hasNextPage) return { base: baseRef?.target.oid ?? baseRefOid, requests, replacedHeads }
      after = timelineItems.pageInfo.endCursor
    }
  }

  /** What `since` gives for each of `heads`, each commit once. */
  private async replaced(repo: string, base: string, heads: readonly string[]): Promise<RawCommit[]> {
    const found = new Map<string, RawCommit>()
    for (const head of new Set(heads)) {
      for (const commit of await this.since(repo, base, head)) found.set(commit.sha, commit)
    }
    return [...found.values()]
  }

  /** The commits of `head` that `base` does not hold, oldest first. */
  private async since(repo: string, base: string, head: string): Promise<RawCommit[]> {
    let pages: { total_commits: number; commits: RawCommit[] }[]
    try {
      // Each page is one object, which carries the count of all the commits.
      pages = await ghPaginated(['api', `repos/${repo}/compare/${base}...${head}?per_page=100`])
    } catch (error) {
      // "No common ancestor" means that the head and the base share no history. The base then holds
      // none of the head's commits, so all of them are returned.
      if (!(error instanceof GhError && error.message.includes('No common ancestor'))) throw error
      // Reversed, because GitHub lists these newest first and a comparison oldest first.
      return (await ghPaginated<RawCommit>(['api', `repos/${repo}/commits?sha=${head}&per_page=100`])).reverse()
    }
    const commits = pages.flatMap((page) => page.commits)
    if (pages[0] === undefined || commits.length !== pages[0].total_commits) {
      throw new AdapterError(`GitHub listed ${commits.length} commits up to ${head} in ${repo}, and not all of them`)
    }
    return commits
  }
}
