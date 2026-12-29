import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { gh, ghPaginated, GhError } from './gh.js'

const run = promisify(execFile)

export class GitHubError extends GhError {}

/** Reads `owner/name` from a checkout's origin remote, so it cannot drift from config. */
export async function repoFromCheckout(dir: string): Promise<string> {
  let url: string
  try {
    const { stdout } = await run('git', ['-C', dir, 'remote', 'get-url', 'origin'])
    url = stdout.trim()
  } catch {
    throw new GitHubError(
      `${dir} has no origin remote — the lore destination must be a checkout of the repository pull requests are opened against`,
    )
  }
  const match = url.match(/github\.com[:/](?<owner>[^/]+)\/(?<name>[^/.]+)(\.git)?$/)
  if (!match?.groups) throw new GitHubError(`cannot read a GitHub repository from ${url}`)
  return `${match.groups['owner']}/${match.groups['name']}`
}

export async function isPublic(repo: string): Promise<boolean> {
  const data = (await gh(['api', `repos/${repo}`, '--jq', '{private}'])) as { private: boolean }
  return !data.private
}

/**
 * Whether `login` may push to `repo`, by GitHub's own permission record.
 *
 * Read from `user.permissions.push`, never from the `permission` string at the top of the same
 * answer: that says `admin` for an admin, so comparing it with `write` would leave out whoever has the
 * most access.
 *
 * Throws where the request fails, or where the answer does not hold the permission. One 404 is not a
 * failure: where no account has the login, GitHub says that it "is not a user", which means no
 * access. Any other 404, such as the one for a repository the token cannot see, throws.
 */
export async function mayWrite(repo: string, login: string): Promise<boolean> {
  try {
    const answer = await gh<{ user?: { permissions?: { push?: boolean } } | null } | null>([
      'api', `repos/${repo}/collaborators/${encodeURIComponent(login)}/permission`,
    ])
    const push = answer?.user?.permissions?.push
    if (typeof push !== 'boolean') throw new GitHubError(`GitHub did not say whether ${login} may write to ${repo}`)
    return push
  } catch (error) {
    if (error instanceof GhError && error.status === 404 && /is not a user/i.test(error.message)) return false
    throw error
  }
}

/** Reads whether an account may write to a repository. Throws where that could not be read. */
export type WriteAccess = (repo: string, login: string) => Promise<boolean>

/**
 * Wraps `read` so that it is called at most once for each account and repository, for as long as the
 * caller keeps the function this returns. A failure is kept as an answer is, so every caller of that
 * function sees the same result.
 */
export function readOnce(read: WriteAccess): WriteAccess {
  const held = new Map<string, Promise<boolean>>()
  return (repo, login) => {
    // Without case, since GitHub ignores it in the names of accounts and of repositories.
    const key = `${repo} ${login}`.toLowerCase()
    const answer = held.get(key) ?? read(repo, login)
    held.set(key, answer)
    return answer
  }
}

export async function defaultBranch(repo: string): Promise<string> {
  const data = (await gh(['api', `repos/${repo}`, '--jq', '{default_branch}'])) as {
    default_branch: string
  }
  return data.default_branch
}

export async function branchSha(repo: string, branch: string): Promise<string> {
  const data = (await gh(['api', `repos/${repo}/git/ref/heads/${branch}`, '--jq',
    '{sha: .object.sha}'])) as { sha: string }
  return data.sha
}

export interface FileToCommit {
  path: string
  content: string
  /**
   * Written as the entry's mode. Both publishing paths lay entries over a tree that may already
   * hold the path, and the entry's mode replaces the one there: a script sent without this
   * loses its executable bit.
   */
  executable?: boolean
}

function modeOf(file: FileToCommit): '100755' | '100644' {
  return file.executable === true ? '100755' : '100644'
}

/**
 * Creates a branch carrying the given files and removals as one commit. Uses the tree API
 * rather than a checkout, so nothing has to be cloned.
 *
 * The tree is `baseSha`'s with `files` laid over it and `deletions` dropped out of it, built
 * by the same call `commitOnBranch` makes. The sibling of that function, and separate because
 * the last step differs: this one creates a ref, and never moves or deletes one that is there.
 *
 * Where the branch is there already, this fails, unless `numbered` is set. With `numbered`, a name
 * that is taken is tried again with `-2` added, then `-3`, and so on, and the answer holds the name
 * created. The names are not looked up first, because another process could take one between that
 * read and the creation.
 */
export async function createBranchWithFiles(
  repo: string,
  branch: string,
  baseSha: string,
  files: readonly FileToCommit[],
  deletions: readonly string[],
  message: string,
  options: { numbered?: boolean } = {},
): Promise<{ sha: string; branch: string }> {
  const blobs: { path: string; mode: string; sha: string }[] = []
  for (const file of files) {
    const blob = (await gh(
      ['api', `repos/${repo}/git/blobs`, '--method', 'POST', '--input', '-'],
      JSON.stringify({ content: file.content, encoding: 'utf-8' }),
    )) as { sha: string }
    blobs.push({ path: file.path, mode: modeOf(file), sha: blob.sha })
  }

  const tree = (await gh(
    ['api', `repos/${repo}/git/trees`, '--method', 'POST', '--input', '-'],
    JSON.stringify({
      base_tree: baseSha,
      tree: [
        ...blobs.map((b) => ({ path: b.path, mode: b.mode, type: 'blob', sha: b.sha })),
        // A null sha is how the tree API says "not in this tree".
        ...deletions.map((path) => ({ path, mode: '100644', type: 'blob', sha: null })),
      ],
    }),
  )) as { sha: string }

  const commit = (await gh(
    ['api', `repos/${repo}/git/commits`, '--method', 'POST', '--input', '-'],
    JSON.stringify({ message, tree: tree.sha, parents: [baseSha] }),
  )) as { sha: string }

  for (let n = 1; ; n += 1) {
    const name = n === 1 ? branch : `${branch}-${n}`
    try {
      await gh(
        ['api', `repos/${repo}/git/refs`, '--method', 'POST', '--input', '-'],
        JSON.stringify({ ref: `refs/heads/${name}`, sha: commit.sha }),
      )
      return { sha: commit.sha, branch: name }
    } catch (error) {
      if (options.numbered !== true || !isTaken(error)) throw error
    }
  }
}

/** Whether GitHub refused to create a ref because one of that name exists. A 422 with another message is a fault. */
const isTaken = (error: unknown): boolean =>
  error instanceof GhError && error.status === 422 && /Reference already exists/i.test(error.message)

/**
 * Merges `head` into `branch`, server-side.
 *
 * A write, not a scan: one request per artifact per cycle, whatever the size of the
 * destination. GitHub answers 201 with the merge commit, 204 when there was nothing to bring
 * in, and 409 when it conflicts — so the host reports a conflict rather than producing one,
 * and the common case never reaches a clone.
 *
 * Only 409 is read as a conflict. Every other status is a fault and is thrown, because a
 * caller that treated any failure as a conflict would send a worker at a rate limit.
 */
export async function mergeIntoBranch(
  repo: string,
  branch: string,
  head: string,
): Promise<{ outcome: 'merged'; sha: string } | { outcome: 'already-current' } | { outcome: 'conflict' }> {
  try {
    const merge = (await gh(
      ['api', `repos/${repo}/merges`, '--method', 'POST', '--input', '-'],
      JSON.stringify({ base: branch, head, commit_message: `Merge ${head} into ${branch}` }),
    )) as { sha: string } | null
    // 204 carries no body, and `gh` hands back an empty string that `gh()` reads as null.
    return merge === null ? { outcome: 'already-current' } : { outcome: 'merged', sha: merge.sha }
  } catch (error) {
    if (error instanceof GhError && error.status === 409) return { outcome: 'conflict' }
    throw error
  }
}

/**
 * Commits `files` onto an existing branch, with the parents given.
 *
 * The sibling of `createBranchWithFiles`, and separate because the last step differs where it
 * matters: that one creates a ref and fails if the branch is there, this one moves a ref that
 * must be. Nothing here creates a branch, so a resolution can never land somewhere other than
 * the artifact it belongs to.
 *
 * The tree is `parents[0]`'s with `files` laid over it and `deletions` removed from it. The
 * removals matter more here than on the artifact path: this commit names the base as a parent,
 * so a path the base deleted and this tree keeps is a revert of that deletion, landing the
 * moment the artifact merges.
 */
export async function commitOnBranch(
  repo: string,
  branch: string,
  parents: readonly string[],
  files: readonly FileToCommit[],
  deletions: readonly string[],
  message: string,
): Promise<string> {
  const first = parents[0]
  if (first === undefined) throw new GitHubError('a commit on an existing branch needs a parent')
  const blobs: { path: string; mode: string; sha: string }[] = []
  for (const file of files) {
    const blob = (await gh(
      ['api', `repos/${repo}/git/blobs`, '--method', 'POST', '--input', '-'],
      JSON.stringify({ content: file.content, encoding: 'utf-8' }),
    )) as { sha: string }
    blobs.push({ path: file.path, mode: modeOf(file), sha: blob.sha })
  }

  const tree = (await gh(
    ['api', `repos/${repo}/git/trees`, '--method', 'POST', '--input', '-'],
    JSON.stringify({
      base_tree: first,
      tree: [
        ...blobs.map((b) => ({ path: b.path, mode: b.mode, type: 'blob', sha: b.sha })),
        // A null sha is how the tree API says "not in this tree".
        ...deletions.map((path) => ({ path, mode: '100644', type: 'blob', sha: null })),
      ],
    }),
  )) as { sha: string }

  const commit = (await gh(
    ['api', `repos/${repo}/git/commits`, '--method', 'POST', '--input', '-'],
    JSON.stringify({ message, tree: tree.sha, parents: [...parents] }),
  )) as { sha: string }

  await gh(
    ['api', `repos/${repo}/git/refs/heads/${branch}`, '--method', 'PATCH', '--input', '-'],
    JSON.stringify({ sha: commit.sha }),
  )
  return commit.sha
}

export interface OpenedPr {
  number: number
  url: string
}

export async function openPullRequest(
  repo: string,
  head: string,
  base: string,
  title: string,
  body: string,
  draft = false,
): Promise<OpenedPr> {
  const pr = (await gh(
    ['api', `repos/${repo}/pulls`, '--method', 'POST', '--input', '-'],
    JSON.stringify({ title, head, base, body, draft }),
  )) as { number: number; html_url: string }
  return { number: pr.number, url: pr.html_url }
}

/**
 * Assigns and reports who was actually assigned. GitHub accepts a request naming a
 * non-collaborator and silently drops them, so the caller has to read the result back rather
 * than trust that the call succeeded.
 */
export async function assign(
  repo: string,
  number: number,
  logins: readonly string[],
): Promise<string[]> {
  if (logins.length === 0) return []
  const issue = (await gh(
    ['api', `repos/${repo}/issues/${number}/assignees`, '--method', 'POST', '--input', '-'],
    JSON.stringify({ assignees: logins }),
  )) as { assignees: { login: string }[] }
  return issue.assignees.map((a) => a.login)
}

export async function requestReviewers(
  repo: string,
  number: number,
  logins: readonly string[],
): Promise<void> {
  if (logins.length === 0) return
  try {
    await gh(
      ['api', `repos/${repo}/pulls/${number}/requested_reviewers`, '--method', 'POST', '--input', '-'],
      JSON.stringify({ reviewers: logins }),
    )
  } catch {
    // GitHub refuses a review request for the PR author and for non-collaborators. Assignment
    // already puts the PR in front of them, so this is not worth failing the run over.
  }
}

export interface PrState {
  number: number
  state: 'open' | 'closed'
  merged: boolean
  mergedBy?: string
  mergedAt?: string
  /** The activity date, which is what staleness and every report are stated in. */
  updatedAt: string
  /**
   * The same activity as GitHub reports it, to the second. A watermark compares against this
   * and never against `updatedAt`: truncating to a day would re-examine a day of pull requests
   * on every run, or skip one, depending on which way the comparison rounded.
   */
  updatedAtInstant: string
  assignees: string[]
  url: string
}

interface RawPr {
  number: number
  state: 'open' | 'closed'
  merged_at: string | null
  updated_at: string
  html_url: string
  assignees: { login: string }[]
  merged_by: { login: string } | null
}

function toPrState(p: RawPr): PrState {
  return {
    number: p.number,
    state: p.state,
    merged: p.merged_at !== null,
    ...(p.merged_by ? { mergedBy: p.merged_by.login } : {}),
    ...(p.merged_at ? { mergedAt: p.merged_at.slice(0, 10) } : {}),
    updatedAt: p.updated_at.slice(0, 10),
    updatedAtInstant: p.updated_at,
    assignees: p.assignees.map((a) => a.login),
    url: p.html_url,
  }
}

/**
 * Every open pull request. Bounded by the review backlog rather than by history — a closed one
 * never reopens itself, so this is the half that has to be complete.
 */
async function listOpen(repo: string): Promise<PrState[]> {
  // `--slurp` cannot be combined with `--jq`, so the mapping happens here rather than in
  // the query. Pages come back as an array of arrays.
  const pages = (await gh([
    'api',
    `repos/${repo}/pulls?state=open&per_page=100`,
    '--paginate',
    '--slurp',
  ])) as RawPr[][] | null

  return (pages ?? []).flat().map(toPrState)
}

const CLOSED_PAGE_SIZE = 100

/**
 * Closed pull requests, newest activity first, stopping at `since`.
 *
 * Paged by hand because `--paginate` cannot stop: it follows Link headers to exhaustion and
 * only then returns, so the sort order buys nothing while it is in use. That is what made
 * every `reconcile` read the destination's whole history.
 *
 * Sorting on `updated` is what makes the stop sound: the key only ever increases, so a pull
 * request whose activity moves during the scan moves *up* the ordering and is handed back
 * twice rather than skipped — which is what the dedupe is for.
 *
 * **Activity moving is not the only thing that happens mid-scan.** A pull request reopened
 * while the scan is in flight *leaves* `state=closed` altogether, every row behind it shifts
 * up, and the row on a page boundary is then returned by no page at all. Offset paging cannot
 * see that, so `pages` is reported and the caller refuses to vouch for a multi-page scan it
 * cannot rule the shrink out for. Do not treat the dedupe as covering this — it cannot.
 */
async function listClosed(
  repo: string,
  since?: string,
): Promise<{ prs: PrState[]; pages: number }> {
  const floor = since === undefined ? undefined : Date.parse(since)
  const seen = new Set<number>()
  const found: PrState[] = []
  for (let page = 1; ; page += 1) {
    const rows =
      ((await gh([
        'api',
        `repos/${repo}/pulls?state=closed&sort=updated&direction=desc` +
          `&per_page=${CLOSED_PAGE_SIZE}&page=${page}`,
      ])) as RawPr[] | null) ?? []
    for (const row of rows) {
      if (floor !== undefined && Date.parse(row.updated_at) <= floor) {
        return { prs: found, pages: page }
      }
      if (seen.has(row.number)) continue
      seen.add(row.number)
      found.push(toPrState(row))
    }
    if (rows.length < CLOSED_PAGE_SIZE) return { prs: found, pages: page }
  }
}

export interface PullRequestScan {
  prs: PrState[]
  /**
   * Whether everything newer than the oldest row here was certainly read. False where a
   * multi-page closed scan ran while the closed set was shrinking, which can hide a pull
   * request behind a page boundary — so a watermark must not advance over this scan.
   */
  complete: boolean
}

/**
 * The pull requests reconciliation has to consider: every open one, and every closed one
 * touched since `since`.
 *
 * Which of them is a lore proposal is decided by the entry files it adds, and the list endpoint
 * carries no file list: `RawPr` is exactly the fields a page holds. So the caller filters, where
 * it can do it on files it was fetching anyway — and each pull request that reaches that filter
 * costs requests of its own, which is why the two halves are asked for separately rather than
 * as one `state=all` sweep.
 *
 * Omitting `since` reads the closed history in full, which is what a destination with no
 * watermark yet has to do once.
 */
export async function listPullRequests(repo: string, since?: string): Promise<PullRequestScan> {
  // Open first: a pull request closed between the two reads is then in both lists rather than
  // in neither, and the dedupe below keeps the closed reading of it.
  const open = await listOpen(repo)
  const closed = await listClosed(repo, since)
  const closedNumbers = new Set(closed.prs.map((p) => p.number))
  return {
    prs: [...open.filter((p) => !closedNumbers.has(p.number)), ...closed.prs],
    // One page is one request and cannot shift under itself, so the common scan is vouched for
    // free. Past that, the only thing that can hide a row is a pull request reopening mid-scan,
    // and a reopened one is in the open list — so re-reading it answers the question.
    complete: closed.pages === 1 || (await nothingLeftClosed(repo, open, closed.prs)),
  }
}

/**
 * Whether the open list gained a pull request that had been closed, which is the only way the
 * closed set shrinks under a scan.
 *
 * One opened meanwhile does not count, and the number is what tells them apart: GitHub issues
 * them in order, so one numbered above everything this scan saw is new — and a pull request
 * that was never closed cannot have moved a closed page. Counting it would be a false alarm
 * with nowhere to recover to: on the run that has no watermark yet, the scan is at its longest
 * and writes no floor, so the next run is another full history read on the same odds.
 *
 * The number is a proxy and it holds, because a reopen can only hide a row it sits *ahead* of:
 * paging forward, a removal shifts rows up into territory already read, so the one that left
 * was itself on a page this scan read and its number is in `highest`. One numbered above
 * everything seen sat past the cursor, where its leaving moves nothing already passed.
 */
async function nothingLeftClosed(
  repo: string,
  openBefore: readonly PrState[],
  closed: readonly PrState[],
): Promise<boolean> {
  const was = new Set(openBefore.map((p) => p.number))
  const highest = Math.max(0, ...was, ...closed.map((p) => p.number))
  return (await listOpen(repo)).every((p) => was.has(p.number) || p.number > highest)
}

/**
 * One pull request by number, for a caller holding a number rather than a scan. Undefined where
 * it is gone, so a stale reference drops out rather than failing the run.
 */
export async function pullRequest(repo: string, number: number): Promise<PrState | undefined> {
  try {
    return toPrState((await gh(['api', `repos/${repo}/pulls/${number}`])) as RawPr)
  } catch {
    return undefined
  }
}

export interface ProposingCommit {
  /** The proposing commit. A file the reviewer deleted survives at this ref and nowhere else. */
  commit?: string
  files: string[]
}

/**
 * Every status meaning the path was not in the base, which is not just `added`. GitHub pairs a
 * deletion with a sufficiently similar addition and reports the pair as one `renamed` row, so
 * a proposal that retires an entry and replaces it arrives carrying no `added` row at all.
 */
const NEW_PATH_STATUSES = new Set(['added', 'renamed', 'copied'])

/**
 * The paths a read put in the tree, which is what proposing an entry means. `modified`,
 * `changed` and `unchanged` amend a claim somebody already approved and `removed` retires one;
 * counting any of them promotes an entry under whoever merged the sweep that touched it. A
 * status GitHub does not report is dropped on the same principle — nothing is promoted on a
 * guess.
 *
 * Do not narrow this to `added`. The two reads see different diffs — the proposing commit
 * against its own parent, the landed files against the merge base — so the same file comes back
 * `added` in one and `renamed` in the other, and `reconcile` reads a file counted in one and
 * not the other as a candidate the reviewer deleted.
 *
 * Filtering here rather than in a `--jq` string, which no test can reach.
 */
function newPaths(files: readonly { filename: string; status?: string }[]): string[] {
  return files.filter((f) => NEW_PATH_STATUSES.has(f.status ?? '')).map((f) => f.filename)
}

/**
 * The first commit and what it put there — two requests, so callers that can avoid it should.
 *
 * Only what the commit put there, here and in `landedFiles`: see `newPaths`.
 */
export async function proposingCommitFiles(
  repo: string,
  number: number,
): Promise<ProposingCommit> {
  const commits = (await gh([
    'api', `repos/${repo}/pulls/${number}/commits`, '--jq', '[.[] | .sha]',
  ])) as string[]
  const first = commits[0]
  if (first === undefined) return { files: [] }
  const files = (await gh([
    'api', `repos/${repo}/commits/${first}`, '--jq', '[.files[] | {filename, status}]',
  ])) as { filename: string; status?: string }[]
  return { commit: first, files: newPaths(files) }
}

export interface Proposal extends ProposingCommit {
  /** Everything the pull request put forward, whether or not it survived review. */
  files: string[]
  /**
   * Paths the pull request left on the default branch, which is a wider set than `files`: a
   * file it only edited is there too. A proposed entry missing from here was deleted by the
   * reviewer, and that is recorded permanently, so this must not be narrowed to what `files`
   * counts.
   */
  landed: string[]
}

/**
 * What a pull request proposed: the union of its first commit and its base-to-head diff.
 *
 * Neither half is enough alone. The first commit is the only place a candidate the reviewer
 * deleted still exists. The diff is the only place an entry added by a *later* commit shows up,
 * which is the ordinary shape of a pull request somebody opened by hand — and recognizing those
 * is the point of judging a proposal by its files.
 */
export async function proposedFiles(repo: string, number: number): Promise<Proposal> {
  const diff = await landedDiff(repo, number)
  const proposing = await proposingCommitFiles(repo, number)
  return {
    ...proposing,
    files: [...new Set([...proposing.files, ...diff.proposed])],
    landed: diff.atHead,
  }
}

/**
 * A pull request's base-to-head diff, read for the two different questions it answers.
 *
 * Keeping them apart is the point. `proposed` is recognition and must be narrow, or a
 * formatting sweep proposes every entry it reformatted. `atHead` is a fact about the tree, and
 * must not be: a caller absent from it is taken to have been deleted by the reviewer, and that
 * is written to `rejected/` permanently. An entry the pull request only modified is still
 * there, so narrowing `atHead` the way recognition is narrowed would reject a live entry.
 */
interface LandedDiff {
  /** Entry paths the pull request put there — recognition's half of the union. */
  proposed: string[]
  /** Paths the pull request left behind it, added or not. Only a deletion is missing. */
  atHead: string[]
}

async function landedDiff(repo: string, number: number): Promise<LandedDiff> {
  const files = await ghPaginated<{ filename: string; status?: string }>([
    'api', `repos/${repo}/pulls/${number}/files?per_page=100`,
  ])
  return {
    proposed: newPaths(files),
    atHead: files.filter((f) => f.status !== 'removed').map((f) => f.filename),
  }
}

/**
 * The entry files a pull request would put on the default branch — the diff half of
 * recognition, for a caller that only needs to know whether there is a proposal here at all.
 *
 * Shares `newPaths` with the proposing commit, and must: see there.
 */
export async function landedFiles(repo: string, number: number): Promise<string[]> {
  return (await landedDiff(repo, number)).proposed
}

/** A file's text at any ref — a commit, branch or tag. Undefined when it is not there. */
export async function fileAtRef(
  repo: string,
  path: string,
  ref: string,
): Promise<string | undefined> {
  try {
    const file = (await gh([
      'api', `repos/${repo}/contents/${path}?ref=${ref}`, '--jq', '{content}',
    ])) as { content: string }
    return Buffer.from(file.content, 'base64').toString('utf8')
  } catch {
    return undefined
  }
}

export async function fileExistsOnBranch(
  repo: string,
  path: string,
  branch: string,
): Promise<boolean> {
  try {
    await gh(['api', `repos/${repo}/contents/${path}?ref=${branch}`, '--jq', '{sha}'])
    return true
  } catch {
    return false
  }
}

interface RawTree {
  truncated: boolean
  tree: { path: string; type: string; sha: string }[]
}

async function tree(repo: string, sha: string): Promise<RawTree> {
  const raw = (await gh([
    'api', `repos/${repo}/git/trees/${sha}`,
    '--jq', '{truncated, tree: [.tree[] | {path, type, sha}]}',
  ])) as RawTree
  if (raw.truncated) {
    throw new GitHubError(
      `the tree ${sha} in ${repo} is too large to read in one request — a short read of it would ` +
        `report a path free that is there`,
    )
  }
  return raw
}

/**
 * The file names directly under each of `dirs` at one commit, keyed by directory. A directory
 * that is not there maps to nothing; one that is there but is not a directory is refused.
 *
 * One request for the commit's root tree and one per directory present — three at most for a
 * whole store, and none per file. The contents endpoint would answer the same question in two,
 * and caps a directory listing at a thousand files with nothing in the payload saying it did:
 * here a read that came back short is a path reported free that is already taken, which is the
 * failure this is used to prevent. `truncated` is refused rather than trimmed for the same
 * reason.
 *
 * `dirs` are paths at the root of the tree, not nested ones.
 */
export async function filesUnder(
  repo: string,
  sha: string,
  dirs: readonly string[],
): Promise<Map<string, string[]>> {
  const root = await tree(repo, sha)
  const found = new Map<string, string[]>()
  for (const dir of dirs) {
    const node = root.tree.find((e) => e.path === dir)
    if (node === undefined) continue
    if (node.type !== 'tree') {
      // A symlink or a submodule where a directory is expected. Reading it as absent would
      // hand back an empty listing, which is a caller told every path in it is free.
      throw new GitHubError(
        `${dir} at ${sha} in ${repo} is a ${node.type}, not a directory — it cannot be listed`,
      )
    }
    const listing = await tree(repo, node.sha)
    found.set(dir, listing.tree.filter((e) => e.type === 'blob').map((e) => e.path))
  }
  return found
}
