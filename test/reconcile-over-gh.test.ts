import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Config } from '../src/config.js'
import type { Entry } from '../src/entry.js'
import { ENTRIES_DIR, REJECTED_DIR, loadEntry, serialize, writeEntry } from '../src/store.js'
import { templated } from './tmp.js'

/**
 * `reconcile` over the real `github.ts`, with only the `gh` process faked.
 *
 * `reconcile.test.ts` replaces `github.js` wholesale, so its mock decides for itself what a
 * pull request proposed — and cannot see a regression in how that is actually worked out. What
 * a pull request proposed is now the union of two API reads, and the case that needs proving
 * is the seam: the same pull request, the same commits, the same landed files, differing only
 * in which commit came first.
 */
class FakeGhError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

interface RawPull {
  number: number
  state: 'open' | 'closed'
  merged_at: string | null
  updated_at: string
  html_url: string
  assignees: { login: string }[]
  merged_by: { login: string } | null
}

const commits = new Map<number, string[]>()
const filesAt = new Map<string, { filename: string; status?: string }[]>()
const landed = new Map<number, { filename: string; status?: string }[]>()
/** `path@ref` to file text, as `fileAtRef` reads it back. */
const contentAt = new Map<string, string>()
let pulls: RawPull[] = []
/** Every endpoint asked for, because a fetch bound can only be shown by counting requests. */
const requests: string[] = []
/** Reopened between two closed pages, which is the one thing that shrinks the closed set. */
let reopenAfterFirstPage: number | undefined
/** Opened between two closed pages, which shrinks nothing and must not stop the scan settling. */
let openDuringScan: number | undefined
/** Whether reading one pull request by number fails, as a rate limit makes it fail. */
let refuseSinglePullRequest = false
/** Whether the state branch refuses the write, as a ruleset or a missing push right does. */
let refuseStateWrite = false

interface RawComment {
  user: { login: string }
  body: string
  created_at: string
  issue_url: string
}
/** Every conversation comment, on whichever pull request. */
let conversation: RawComment[] = []
/** The clock a posted comment is stamped with. */
let clock = '2026-01-01T00:00:00Z'
/** Who a posted comment is authored by: the job's actor, or a person running it locally. */
let poster = 'github-actions[bot]'
/** The status a post is refused with, as a token that may only read pull requests is refused. */
let refusePost: number | undefined
/** Whether reading comments fails, as a rate limit makes it fail. */
let refuseCommentRead = false
/** What a refused post says, which is not always a missing permission. */
let refusalMessage = 'Resource not accessible by integration'

/**
 * A comment as GitHub records it — and as GitHub records it, it is activity: the pull request's
 * `updated_at` becomes the comment's `created_at`, to the second.
 */
function postComment(number: number, body: string, at: string, author: string): void {
  conversation.push({
    user: { login: author },
    body,
    created_at: at,
    issue_url: `https://api.github.com/repos/org/lore/issues/${number}`,
  })
  const pull = pulls.find((p) => p.number === number)
  if (pull) pull.updated_at = at
}

function serveComments(endpoint: string): RawComment[] {
  if (refuseCommentRead) throw new FakeGhError('rate limited', 403)
  const one = /^repos\/org\/lore\/issues\/(\d+)\/comments\?/.exec(endpoint)
  if (one) return conversation.filter((c) => c.issue_url.endsWith(`/issues/${one[1]}`))
  const since = /^repos\/org\/lore\/issues\/comments\?since=([^&]+)&/.exec(endpoint)
  if (since) return conversation.filter((c) => Date.parse(c.created_at) >= Date.parse(since[1] as string))
  throw new FakeGhError(`unexpected endpoint: ${endpoint}`)
}

function prNumber(endpoint: string): number {
  return Number(/\/pulls\/(\d+)\//.exec(endpoint)?.[1])
}

/**
 * A row as a page of the list endpoint actually carries it: `merged_by` is not null on it, it
 * is absent from the payload altogether. Only `pulls/{number}` answers who merged, and a fake
 * that handed the key back on a page would hide every consequence of that.
 */
function listRow(pull: RawPull): Omit<RawPull, 'merged_by'> {
  const { merged_by: _merger, ...page } = pull
  return page
}

/**
 * The list endpoint, answered per query rather than wholesale.
 *
 * A fake that returned every pull request whatever was asked for would let a query claiming a
 * bound keep the cost of one that has none, and the request count would prove nothing.
 */
function servePulls(query: URLSearchParams): unknown {
  // `state=open` is read with `--paginate --slurp`, which wraps the pages in an outer array.
  if (query.get('state') === 'open') return [pulls.filter((p) => p.state === 'open').map(listRow)]
  const closed = pulls
    .filter((p) => p.state === 'closed')
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
  const size = Number(query.get('per_page'))
  const page = Number(query.get('page'))
  const rows = closed.slice((page - 1) * size, page * size)
  if (page === 1 && reopenAfterFirstPage !== undefined) {
    const p = pulls.find((x) => x.number === reopenAfterFirstPage)
    if (p) p.state = 'open'
    reopenAfterFirstPage = undefined
  }
  if (page === 1 && openDuringScan !== undefined) {
    pulls.push({
      number: openDuringScan,
      state: 'open',
      merged_at: null,
      updated_at: '2026-06-01T10:00:00Z',
      html_url: `https://github.com/org/lore/pull/${openDuringScan}`,
      assignees: [],
      merged_by: null,
    })
    openDuringScan = undefined
  }
  return rows.map(listRow)
}

vi.mock('../src/gh.js', () => ({
  GhError: FakeGhError,
  gh: async (args: readonly string[], input?: string) => {
    const endpoint = args[1] ?? ''
    requests.push(endpoint)
    const post = /^repos\/org\/lore\/issues\/(\d+)\/comments$/.exec(endpoint)
    if (post && args.includes('POST')) {
      if (refusePost !== undefined) {
        throw new FakeGhError(refusalMessage, refusePost)
      }
      postComment(Number(post[1]), (JSON.parse(input ?? '{}') as { body: string }).body, clock, poster)
      return { id: conversation.length }
    }
    const list = /^repos\/org\/lore\/pulls\?(.+)$/.exec(endpoint)
    if (list) return servePulls(new URLSearchParams(list[1] as string))
    const one = /^repos\/org\/lore\/pulls\/(\d+)$/.exec(endpoint)
    if (one) {
      if (refuseSinglePullRequest) throw new FakeGhError('rate limited')
      const found = pulls.find((p) => p.number === Number(one[1]))
      if (found === undefined) throw new FakeGhError(`no such pull request: ${endpoint}`)
      return found
    }
    if (endpoint.endsWith('/commits')) return commits.get(prNumber(endpoint)) ?? []
    const contents = /^repos\/org\/lore\/contents\/(.+)\?ref=(.+)$/.exec(endpoint)
    if (contents) {
      const text = contentAt.get(`${contents[1]}@${contents[2]}`)
      if (text === undefined) throw new FakeGhError(`no such file: ${endpoint}`)
      return { content: Buffer.from(text, 'utf8').toString('base64') }
    }
    // Handed back whole, statuses and all: deciding which of them count is the code's job,
    // and a fake that filtered them first would be testing itself.
    const at = /\/commits\/(.+)$/.exec(endpoint)
    if (at) return filesAt.get(at[1] as string) ?? []
    throw new FakeGhError(`unexpected endpoint: ${endpoint}`)
  },
  ghPaginated: async (args: readonly string[]) => {
    requests.push(args[1] ?? '')
    if ((args[1] ?? '').includes('comments')) return serveComments(args[1] ?? '')
    return landed.get(prNumber(args[1] ?? '')) ?? []
  },
}))

/** The watermark, in memory: what it does to the fetch is the point, not where it is kept. */
let mark: unknown
vi.mock('../src/state.js', () => ({
  readState: async () => mark,
  writeState: async (_repo: string, _path: string, value: unknown) => {
    if (refuseStateWrite) throw new FakeGhError('protected branch')
    mark = value
    return true
  },
}))

const { reconcile, renderReconciliation } = await import('../src/reconcile.js')
const { comment, comments } = await import('../src/github.js')

function entry(id: string): Entry {
  return {
    id,
    claim: 'Fetch with the shared query hook rather than inside useEffect.',
    scope: 'role:frontend',
    status: 'provisional',
    conditions: { prose: 'When changing data fetching.' },
    provenance: [{ author: 'sarah', at: '2026-03-14' }],
    supersedes: [],
    body: 'Components that fetch in useEffect re-fetch on remount.',
  }
}

/** A checkout whose origin is the destination, which is where `repoFromCheckout` reads it. */
const checkout = templated((dir) => {
  execFileSync('git', ['-C', dir, 'init', '-q'])
  execFileSync('git', ['-C', dir, 'remote', 'add', 'origin', 'https://github.com/org/lore.git'])
  mkdirSync(join(dir, ENTRIES_DIR), { recursive: true })
})
const store = (): string => checkout('igor-over-gh-')

/** `/commits/{sha}` and `/pulls/N/files` both report a status per file; added is the default. */
function touched(...files: (string | [string, string])[]): { filename: string; status?: string }[] {
  return files.map((f) =>
    typeof f === 'string' ? { filename: f, status: 'added' } : { filename: f[0], status: f[1] },
  )
}

function config(destination: string): Config {
  return { destination, reviewers: ['abram'], experts: [], budget: { seats: [], pools: [] }, conditions: { threshold: 3, cooldownMs: 900_000, maxCooldownMs: 21_600_000 } }
}

function mergedPr(number: number): void {
  pulls = [
    {
      number,
      state: 'closed',
      merged_at: '2026-04-01T10:00:00Z',
      updated_at: '2026-04-01T10:00:00Z',
      html_url: `https://github.com/org/lore/pull/${number}`,
      assignees: [{ login: 'adam' }],
      merged_by: { login: 'adam' },
    },
  ]
}

beforeEach(() => {
  commits.clear()
  filesAt.clear()
  landed.clear()
  contentAt.clear()
  pulls = []
  requests.length = 0
  mark = undefined
  reopenAfterFirstPage = undefined
  openDuringScan = undefined
  refuseSinglePullRequest = false
  refuseStateWrite = false
  conversation = []
  clock = '2026-01-01T00:00:00Z'
  poster = 'github-actions[bot]'
  refusePost = undefined
  refuseCommentRead = false
  refusalMessage = 'Resource not accessible by integration'
})

describe('a pull request somebody opened by hand', () => {
  const path = `${ENTRIES_DIR}/use-query-hook.md`

  it('is promoted when its entry arrives in a later commit', async () => {
    const dir = store()
    writeEntry(dir, entry('use-query-hook'))
    mergedPr(7)
    commits.set(7, ['sha1', 'sha2'])
    filesAt.set('sha1', touched('README.md'))
    filesAt.set('sha2', touched(path))
    landed.set(7, touched('README.md', path))

    const result = await reconcile(config(dir))

    expect(result.promoted.map((p) => p.id)).toEqual(['use-query-hook'])
    expect(loadEntry(dir, 'use-query-hook').entry?.status).toBe('active')
  })

  it('is promoted just the same when its entry arrives first', async () => {
    // The control. Commit order is the only thing that differs, and it must not decide this.
    const dir = store()
    writeEntry(dir, entry('use-query-hook'))
    mergedPr(7)
    commits.set(7, ['sha1', 'sha2'])
    filesAt.set('sha1', touched(path))
    filesAt.set('sha2', touched('README.md'))
    landed.set(7, touched(path, 'README.md'))

    const result = await reconcile(config(dir))

    expect(result.promoted.map((p) => p.id)).toEqual(['use-query-hook'])
  })

  it('records a rejection for a candidate deleted on the branch, which never lands', async () => {
    const dir = store()
    mergedPr(7)
    commits.set(7, ['sha1'])
    filesAt.set('sha1', touched(path))
    landed.set(7, [])
    // Readable at the proposing commit and nowhere else, which is why that read is kept.
    contentAt.set(`${path}@sha1`, serialize(entry('use-query-hook')))

    const result = await reconcile(config(dir))

    expect(result.declined.map((d) => d.id)).toEqual(['use-query-hook'])
    expect(readFileSync(join(dir, REJECTED_DIR, 'use-query-hook.md'), 'utf8')).toContain(
      'Fetch with the shared query hook',
    )
  })
})

describe('a pull request that is not proposing anything', () => {
  const path = `${ENTRIES_DIR}/keep-migrations-reversible.md`

  it('retires an entry without that reading as a rejection or a stale checkout', async () => {
    // Deleting an entry on the default branch is retirement. proposal.md rejects widening
    // `--diff-filter` to `D` because it misreads retirement as rejection; recognizing a
    // proposal by its files must not reintroduce that under another name.
    const dir = store()
    mergedPr(7)
    commits.set(7, ['sha1'])
    filesAt.set('sha1', touched([path, 'removed']))
    landed.set(7, touched([path, 'removed']))

    const result = await reconcile(config(dir))

    expect(result.declined).toEqual([])
    expect(result.promoted).toEqual([])
    expect(result.missingLocally).toEqual([])
    expect(existsSync(join(dir, REJECTED_DIR))).toBe(false)
  })
})

describe('a candidate nobody validated', () => {
  it('records the rejection and keeps sweeping when its frontmatter will not parse', async () => {
    // An unquoted colon in a claim is the ordinary YAML mistake, and `matter` throws on it.
    // Every pull request the destination has ever had is swept, so one bad candidate in one
    // old proposal must not abort the run — it would abort every future run identically.
    const dir = store()
    const bad = `${ENTRIES_DIR}/scratch.md`
    const good = `${ENTRIES_DIR}/use-query-hook.md`
    writeEntry(dir, entry('use-query-hook'))
    pulls = [
      {
        number: 7,
        state: 'closed',
        merged_at: '2026-04-01T10:00:00Z',
        updated_at: '2026-04-01T10:00:00Z',
        html_url: 'https://github.com/org/lore/pull/7',
        assignees: [{ login: 'adam' }],
        merged_by: { login: 'adam' },
      },
    ]
    commits.set(7, ['sha1'])
    filesAt.set('sha1', touched(bad, good))
    landed.set(7, touched(good))
    contentAt.set(`${bad}@sha1`, '---\nclaim: Use the hook: it is better\n---\n\nBody.\n')

    const result = await reconcile(config(dir))

    expect(result.declined.map((d) => d.id)).toEqual(['scratch'])
    expect(result.promoted.map((p) => p.id)).toEqual(['use-query-hook'])
    const record = readFileSync(join(dir, REJECTED_DIR, 'scratch.md'), 'utf8')
    expect(record).toContain('id: scratch')
  })
})

describe('an entry that is there and cannot be read', () => {
  it('is named with the reason, not reported as a checkout that needs pulling', async () => {
    // `matter` throws on an unquoted colon. Before, that aborted the sweep; reporting it as
    // "behind" instead would send someone to pull a checkout that is already current — and in
    // the merge-triggered job the checkout is upstream, so the instruction cannot be followed.
    const dir = store()
    const path = `${ENTRIES_DIR}/use-query-hook.md`
    writeFileSync(
      join(dir, path),
      '---\nclaim: Use the hook: it is better\n---\n\nBody.\n',
      'utf8',
    )
    mergedPr(7)
    commits.set(7, ['sha1'])
    filesAt.set('sha1', touched(path))
    landed.set(7, touched(path))

    const result = await reconcile(config(dir))

    expect(result.missingLocally).toEqual([])
    expect(result.promoted).toEqual([])
    expect(result.unreadable.map((u) => u.id)).toEqual(['use-query-hook'])
    expect(result.unreadable[0]?.reason).toMatch(/mapping|yaml/i)
  })
})

describe('a pull request that edits an entry it did not write', () => {
  const path = `${ENTRIES_DIR}/use-query-hook.md`

  it('promotes nothing, because editing a file is not proposing the claim in it', async () => {
    // A formatting sweep, a licence header, a term renamed across `entries/`. Whoever merges it
    // never read the claim, and `reviewed.by` would name them as having approved it.
    const dir = store()
    writeEntry(dir, entry('use-query-hook'))
    mergedPr(7)
    commits.set(7, ['sha1'])
    filesAt.set('sha1', touched([path, 'modified']))
    landed.set(7, touched([path, 'modified']))

    const result = await reconcile(config(dir))

    expect(result.promoted).toEqual([])
    expect(result.declined).toEqual([])
    expect(result.missingLocally).toEqual([])
    expect(loadEntry(dir, 'use-query-hook').entry?.status).toBe('provisional')
  })

  it('is not reported as a quiet proposal once it has gone quiet', async () => {
    // The open path asks the same question, so the narrowing has to reach it too: a sweep
    // nobody has merged is not a proposal waiting on a reviewer.
    const dir = store()
    pulls = [
      {
        number: 7,
        state: 'open',
        merged_at: null,
        updated_at: '2026-04-01T10:00:00Z',
        html_url: 'https://github.com/org/lore/pull/7',
        assignees: [{ login: 'adam' }],
        merged_by: null,
      },
    ]
    commits.set(7, ['sha1'])
    filesAt.set('sha1', touched([path, 'modified']))
    landed.set(7, touched([path, 'modified']))

    const result = await reconcile(config(dir), { now: new Date('2026-05-01T10:00:00Z') })

    expect(result.stale).toEqual([])
  })
})

describe('an entry file that arrives as a rename', () => {
  const fresh = `${ENTRIES_DIR}/use-query-hook.md`
  const retired = `${ENTRIES_DIR}/old-fetch-rule.md`

  it('is promoted, because the path it lands at is an id nobody has reviewed', async () => {
    // Retiring an entry and replacing it in one pull request. GitHub pairs the deletion with
    // the addition and reports the pair as a single `renamed` row naming the new path — the
    // retired one gets no row of its own — so the new entry appears as `added` nowhere.
    // Dropping it leaves a claim that merged and never fires.
    const dir = store()
    writeEntry(dir, entry('use-query-hook'))
    mergedPr(7)
    commits.set(7, ['sha1'])
    filesAt.set('sha1', touched([fresh, 'renamed']))
    landed.set(7, touched([fresh, 'renamed']))

    const result = await reconcile(config(dir))

    expect(result.promoted.map((p) => p.id)).toEqual(['use-query-hook'])
    expect(result.declined).toEqual([])
    expect(loadEntry(dir, 'use-query-hook').entry?.status).toBe('active')
  })

  it('is reported as behind rather than rejected when the two reads disagree', async () => {
    // The proposing commit is diffed against its own parent and the landed files against the
    // merge base, so one commit adding the entry and a later one deleting something similar
    // makes the same file `added` in one read and `renamed` in the other. A predicate that
    // took only `added` would count it in the first and not the second, and `reconcile` reads
    // that difference as a reviewer's deletion — a permanent rejection of a live entry.
    //
    // The later commit has no fixture because only the first is ever fetched; it exists in the
    // landed read, as the deletion the rename is paired with.
    const dir = store()
    mergedPr(7)
    commits.set(7, ['sha1', 'sha2'])
    filesAt.set('sha1', touched(fresh))
    landed.set(7, touched([fresh, 'renamed']))

    const result = await reconcile(config(dir))

    expect(result.declined).toEqual([])
    expect(result.missingLocally).toEqual(['use-query-hook'])
    expect(existsSync(join(dir, REJECTED_DIR))).toBe(false)
  })
})

describe('a proposal the reviewer emptied only in part', () => {
  it('promotes what survived and records only what went', async () => {
    // The subtraction with a non-empty landed list: `kept` is in both reads, `cut` only in the
    // proposing commit. Getting the predicate wrong on either side moves a file between these
    // two outcomes, and one of them is permanent.
    const dir = store()
    const kept = `${ENTRIES_DIR}/use-query-hook.md`
    const cut = `${ENTRIES_DIR}/scratch.md`
    writeEntry(dir, entry('use-query-hook'))
    mergedPr(7)
    commits.set(7, ['sha1'])
    filesAt.set('sha1', touched(kept, cut))
    landed.set(7, touched(kept))
    contentAt.set(`${cut}@sha1`, serialize(entry('scratch')))

    const result = await reconcile(config(dir))

    expect(result.promoted.map((p) => p.id)).toEqual(['use-query-hook'])
    expect(result.declined.map((d) => d.id)).toEqual(['scratch'])
    expect(result.missingLocally).toEqual([])
  })
})

describe('an entry that reached the default branch while its proposal was open', () => {
  const path = `${ENTRIES_DIR}/use-query-hook.md`

  it('is reported as behind rather than rejected, because it is there at head', async () => {
    // The proposing commit adds the entry; the same entry then reaches the default branch
    // another way — committed directly, which the spec expects and leaves provisional — and
    // the author merges the default branch in. The merge base now has the file, so the landed
    // diff calls it `modified`. Recognition is right to pass over a modification, but the
    // landed read answers a second question — is the path there at head — and to that one the
    // answer is yes. Getting it wrong writes a permanent rejection of a live entry.
    const dir = store()
    mergedPr(7)
    commits.set(7, ['sha1'])
    filesAt.set('sha1', touched(path))
    landed.set(7, touched([path, 'modified']))

    const result = await reconcile(config(dir))

    expect(result.declined).toEqual([])
    expect(result.missingLocally).toEqual(['use-query-hook'])
    expect(existsSync(join(dir, REJECTED_DIR))).toBe(false)
  })
})

/** A pull request merged on `day` that proposes nothing — an ordinary change to the repository. */
function mergedOn(number: number, day: string): void {
  pulls.push({
    number,
    state: 'closed',
    merged_at: `${day}T10:00:00Z`,
    updated_at: `${day}T10:00:00Z`,
    html_url: `https://github.com/org/lore/pull/${number}`,
    assignees: [{ login: 'adam' }],
    merged_by: { login: 'adam' },
  })
  commits.set(number, [`sha${number}`])
  filesAt.set(`sha${number}`, touched('docs/architecture.md'))
  landed.set(number, touched('docs/architecture.md'))
}

function dayOf(n: number): string {
  return new Date(Date.parse('2026-01-01T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)
}

const listQueries = (): string[] => requests.filter((e) => /^repos\/org\/lore\/pulls\?/.test(e))
const perPullRequest = (): string[] => requests.filter((e) => !/^repos\/org\/lore\/pulls\?/.test(e))

describe('what a sweep costs a destination with a long history', () => {
  it('reads the whole of it where nothing says any of it has been reconciled', async () => {
    // The state this fixes. Nothing here is a proposal, and it still costs three requests per
    // pull request that has ever been merged, on every push to the default branch.
    const dir = store()
    for (let n = 1; n <= 250; n += 1) mergedOn(n, dayOf(n))

    const result = await reconcile(config(dir))

    // One page of open, three of closed, and the open page again — a multi-page closed scan
    // has to rule out a pull request having reopened under it before it can be vouched for.
    expect(listQueries().length).toBe(5)
    expect(perPullRequest().length).toBe(750)
    expect(result.scannedSince).toBeUndefined()
  })

  it('reads one page and two pull requests where the watermark says the rest is settled', async () => {
    const dir = store()
    for (let n = 1; n <= 250; n += 1) mergedOn(n, dayOf(n))
    mark = { closedSeen: `${dayOf(248)}T10:00:00Z` }
    requests.length = 0

    const result = await reconcile(config(dir))

    // Sorted by activity, newest first, so the page the scan stops on is the first one.
    expect(listQueries()).toEqual([
      'repos/org/lore/pulls?state=open&per_page=100',
      'repos/org/lore/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=1',
    ])
    expect(perPullRequest()).toEqual([
      'repos/org/lore/pulls/250/files?per_page=100',
      'repos/org/lore/pulls/250/commits',
      'repos/org/lore/commits/sha250',
      'repos/org/lore/pulls/249/files?per_page=100',
      'repos/org/lore/pulls/249/commits',
      'repos/org/lore/commits/sha249',
    ])
    expect(result.scannedSince).toBe(`${dayOf(248)}T10:00:00Z`)
  })

  it('reads every open pull request whatever the watermark says', async () => {
    // The open half is bounded by the review backlog and by nothing else. Hiding an old quiet
    // proposal behind the watermark would silence the escalation it exists to raise.
    const dir = store()
    const path = `${ENTRIES_DIR}/use-query-hook.md`
    mark = { closedSeen: '2026-06-01T00:00:00Z' }
    pulls.push({
      number: 5,
      state: 'open',
      merged_at: null,
      updated_at: '2026-01-05T10:00:00Z',
      html_url: 'https://github.com/org/lore/pull/5',
      assignees: [{ login: 'adam' }],
      merged_by: null,
    })
    commits.set(5, ['sha5'])
    filesAt.set('sha5', touched(path))
    landed.set(5, touched(path))

    const result = await reconcile(config(dir), { now: new Date('2026-06-10T00:00:00Z') })

    expect(result.stale.map((s) => s.pr)).toEqual([5])
  })
})

describe('how far the watermark moves', () => {
  it('advances to the newest pull request the run settled', async () => {
    const dir = store()
    mergedOn(7, '2026-04-01')
    mergedOn(8, '2026-04-02')

    await reconcile(config(dir))

    expect(mark).toEqual({ closedSeen: '2026-04-02T10:00:00Z' })
  })

  it('carries a pull request it wrote for by number, and drops it once the write has landed', async () => {
    // Promoting writes into the checkout and something else commits it — the destination's
    // workflow in a later step, or nobody, if the run died in between. So that pull request is
    // read again next run, by number, until it produces nothing: the entry is already active
    // and the second pass is a no-op. The floor moves regardless, which is the point of
    // carrying it rather than holding the floor behind it.
    const dir = store()
    const path = `${ENTRIES_DIR}/use-query-hook.md`
    writeEntry(dir, entry('use-query-hook'))
    mergedOn(7, '2026-04-01')
    mergedOn(8, '2026-04-02')
    filesAt.set('sha8', touched(path))
    landed.set(8, touched(path))

    const first = await reconcile(config(dir))

    expect(first.promoted.map((p) => p.id)).toEqual(['use-query-hook'])
    expect(mark).toEqual({ closedSeen: '2026-04-02T10:00:00Z', pending: [8] })

    requests.length = 0
    const second = await reconcile(config(dir))

    expect(second.promoted).toEqual([])
    expect(requests).toContain('repos/org/lore/pulls/8')
    expect(requests).toContain('repos/org/lore/pulls/8/files?per_page=100')
    // #7 is below the floor and is not read again, which is the bound doing its work.
    expect(requests).not.toContain('repos/org/lore/pulls/7/files?per_page=100')
    expect(mark).toEqual({ closedSeen: '2026-04-02T10:00:00Z' })
  })

  it('carries an unreadable entry, so the promotion it is owed survives the fix', async () => {
    // The floor passes this pull request the moment it is examined. Without carrying it by
    // number, fixing the frontmatter would promote nothing ever again — and the report naming
    // the broken file would stop appearing after the single run that first saw it.
    const dir = store()
    const path = `${ENTRIES_DIR}/use-query-hook.md`
    writeFileSync(join(dir, path), '---\nclaim: Use the hook: it is better\n---\n\nBody.\n', 'utf8')
    mergedOn(7, '2026-04-01')
    filesAt.set('sha7', touched(path))
    landed.set(7, touched(path))

    const first = await reconcile(config(dir))
    expect(first.unreadable.map((u) => u.id)).toEqual(['use-query-hook'])
    expect(mark).toEqual({ closedSeen: '2026-04-01T10:00:00Z', pending: [7] })

    // Still broken: it is still named, where before it was named once and then never again.
    expect((await reconcile(config(dir))).unreadable.map((u) => u.id)).toEqual(['use-query-hook'])

    writeEntry(dir, entry('use-query-hook'))
    const fixed = await reconcile(config(dir))

    expect(fixed.promoted.map((p) => p.id)).toEqual(['use-query-hook'])
    expect(loadEntry(dir, 'use-query-hook').entry?.status).toBe('active')
  })

  it('carries an entry the checkout was behind on, so pulling still promotes it', async () => {
    const dir = store()
    const path = `${ENTRIES_DIR}/use-query-hook.md`
    mergedOn(7, '2026-04-01')
    filesAt.set('sha7', touched(path))
    landed.set(7, touched(path))

    const first = await reconcile(config(dir))
    expect(first.missingLocally).toEqual(['use-query-hook'])

    writeEntry(dir, entry('use-query-hook'))
    const second = await reconcile(config(dir))

    expect(second.promoted.map((p) => p.id)).toEqual(['use-query-hook'])
  })

  it('keeps carrying a pull request the API would not hand over just now', async () => {
    // A failed read is not a pull request that is gone. Dropping it on a rate limit or a 502
    // abandons the promotion it is owed, and the floor has already passed it.
    const dir = store()
    const path = `${ENTRIES_DIR}/use-query-hook.md`
    mergedOn(7, '2026-04-01')
    filesAt.set('sha7', touched(path))
    landed.set(7, touched(path))

    expect((await reconcile(config(dir))).missingLocally).toEqual(['use-query-hook'])
    expect(mark).toEqual({ closedSeen: '2026-04-01T10:00:00Z', pending: [7] })

    refuseSinglePullRequest = true
    await reconcile(config(dir))
    expect(mark).toEqual({ closedSeen: '2026-04-01T10:00:00Z', pending: [7] })

    refuseSinglePullRequest = false
    writeEntry(dir, entry('use-query-hook'))
    expect((await reconcile(config(dir))).promoted.map((p) => p.id)).toEqual(['use-query-hook'])
  })

  it('is not stopped from ever settling by ordinary pull requests being opened', async () => {
    // The confirming read is looking for one that left the closed set. A pull request merely
    // opened is numbered above everything the scan saw, and counting it would strand the
    // bootstrap run — no floor is written, so the next run is another full history read.
    const dir = store()
    for (let n = 1; n <= 150; n += 1) mergedOn(n, dayOf(n))
    openDuringScan = 999

    await reconcile(config(dir))

    expect(mark).toEqual({ closedSeen: `${dayOf(150)}T10:00:00Z` })
  })

  it('moves nothing over a multi-page scan a pull request reopened under', async () => {
    // Offset paging over a set that can shrink: #100 reopening pulls every row behind it up
    // one, so the row on the page boundary is returned by no page. Marking the newest row seen
    // would put that pull request permanently below the floor, unexamined and unpromotable.
    const dir = store()
    const path = `${ENTRIES_DIR}/use-query-hook.md`
    writeEntry(dir, entry('use-query-hook'))
    for (let n = 1; n <= 150; n += 1) {
      mergedOn(n, dayOf(n))
      if (n === 50) {
        filesAt.set('sha50', touched(path))
        landed.set(50, touched(path))
      }
    }
    reopenAfterFirstPage = 100

    const first = await reconcile(config(dir))

    expect(first.promoted).toEqual([])
    expect(mark).toBeUndefined()

    const second = await reconcile(config(dir))

    expect(second.promoted.map((p) => p.id)).toEqual(['use-query-hook'])
  })

  it('advances past a closed unmerged proposal, which is settled the moment it is seen', async () => {
    // Deferral is a report rather than a record, and a pull request closed without merging
    // never changes again. Holding the mark behind one would rescan everything newer forever.
    const dir = store()
    const path = `${ENTRIES_DIR}/use-query-hook.md`
    pulls.push({
      number: 7,
      state: 'closed',
      merged_at: null,
      updated_at: '2026-04-01T10:00:00Z',
      html_url: 'https://github.com/org/lore/pull/7',
      assignees: [{ login: 'adam' }],
      merged_by: null,
    })
    commits.set(7, ['sha7'])
    filesAt.set('sha7', touched(path))
    landed.set(7, touched(path))

    const first = await reconcile(config(dir))

    expect(first.deferred).toEqual([7])
    expect(mark).toEqual({ closedSeen: '2026-04-01T10:00:00Z' })
    expect((await reconcile(config(dir))).deferred).toEqual([])
  })
})

describe('what a run says about work it is carrying', () => {
  const path = `${ENTRIES_DIR}/use-query-hook.md`

  it('names a carried pull request it could not read back', async () => {
    // Below the floor and readable by nobody else: if the report does not name it, the run
    // that owes a promotion is indistinguishable from the run that had nothing to do.
    const dir = store()
    mergedOn(7, '2026-04-01')
    filesAt.set('sha7', touched(path))
    landed.set(7, touched(path))
    await reconcile(config(dir))
    writeEntry(dir, entry('use-query-hook'))

    refuseSinglePullRequest = true
    const refused = await reconcile(config(dir))

    expect(refused.carried).toEqual([{ pr: 7, reason: 'pull-request' }])
    expect(refused.promoted).toEqual([])
    expect(refused.missingLocally).toEqual([])
  })

  it('names a merged proposal it could not attribute', async () => {
    const dir = store()
    writeEntry(dir, entry('use-query-hook'))
    mergedOn(7, '2026-04-01')
    filesAt.set('sha7', touched(path))
    landed.set(7, touched(path))
    refuseSinglePullRequest = true

    const result = await reconcile(config(dir))

    expect(result.carried).toEqual([{ pr: 7, reason: 'merger' }])
    expect(result.promoted).toEqual([])
  })
})

describe('what the cap on carried pull requests drops', () => {
  /** A merged proposal of one entry whose file has not reached this checkout yet. */
  function behind(number: number, day: string, id: string): void {
    const path = `${ENTRIES_DIR}/${id}.md`
    pulls.push({
      number,
      state: 'closed',
      merged_at: `${day}T10:00:00Z`,
      updated_at: `${day}T10:00:00Z`,
      html_url: `https://github.com/org/lore/pull/${number}`,
      assignees: [{ login: 'adam' }],
      merged_by: { login: 'adam' },
    })
    commits.set(number, [`sha${number}`])
    filesAt.set(`sha${number}`, touched(path))
    landed.set(number, touched(path))
  }

  /** 100 proposals idle since January, and one merged long after all of them. */
  function overTheCap(): void {
    for (let k = 0; k < 100; k += 1) behind(200 + k, dayOf(k + 1), `idle-${200 + k}`)
    behind(1, dayOf(200), 'merged-today')
  }

  it('drops the oldest standing condition, not the lowest number', async () => {
    const dir = store()
    overTheCap()

    const first = await reconcile(config(dir))

    expect(first.missingLocally).toHaveLength(101)
    const state = mark as { closedSeen: string; pending: number[] }
    expect(state.pending).toHaveLength(100)
    expect(state.pending).toContain(1)
    expect(first.evicted).toEqual([200])
    // The floor is past every one of them, so `pending` is the only way back to any of them.
    expect(state.closedSeen).toBe(`${dayOf(200)}T10:00:00Z`)
  })

  it('still promotes the low-numbered pull request merged today once the checkout catches up', async () => {
    // What ordering by number costs: #1 merged in July is sliced off in favour of #200 idle
    // since January, the floor moves past it, and no later run has anything left to find it
    // with. The promotion is not deferred — it is gone.
    const dir = store()
    overTheCap()

    await reconcile(config(dir))
    writeEntry(dir, entry('merged-today'))
    const second = await reconcile(config(dir))

    expect(second.promoted.map((p) => p.id)).toEqual(['merged-today'])
    expect(loadEntry(dir, 'merged-today').entry?.status).toBe('active')
  })

  it('keeps today\u2019s merge when every carried number has gone unreadable', async () => {
    // A carry full of numbers nothing can read must not crowd out the pull request that just
    // merged. They have no date to rank by, so they rank last and drain out of the carry a
    // little at a time, rather than holding every slot against work that is provably live.
    const dir = store()
    for (let k = 0; k < 100; k += 1) behind(200 + k, dayOf(k + 1), `idle-${200 + k}`)
    await reconcile(config(dir))
    expect((mark as { pending: number[] }).pending).toHaveLength(100)

    // Answering 404 now: a transfer, a rename, or numbers that were never real.
    pulls = []
    behind(500, dayOf(200), 'merged-today')
    const second = await reconcile(config(dir))

    expect(second.missingLocally).toEqual(['merged-today'])
    expect((mark as { pending: number[] }).pending).toContain(500)

    writeEntry(dir, entry('merged-today'))
    const third = await reconcile(config(dir))

    expect(third.promoted.map((p) => p.id)).toEqual(['merged-today'])
  })

  it('does not name the same pull request as both carried and dropped', async () => {
    // One says the next run will retry it and the other says nothing ever will. Only the
    // second is true of a number the cap cut, so the first has to go.
    const dir = store()
    overTheCap()
    refuseSinglePullRequest = true

    const result = await reconcile(config(dir))

    expect(result.evicted.length).toBeGreaterThan(0)
    const stillCarried = new Set(result.carried.map((c) => c.pr))
    expect(result.evicted.filter((n) => stillCarried.has(n))).toEqual([])
  })

  it('drops nothing the next scan will hand back anyway', async () => {
    // A scan that cannot be vouched for moves no floor, so everything it found is still above
    // the old one and the next run reads it again. Only what the floor has passed is lost, and
    // the cap cutting a number is not by itself what loses it.
    const dir = store()
    mark = { closedSeen: '2026-01-01T10:00:00Z' }
    for (let k = 0; k < 102; k += 1) behind(200 + k, dayOf(k + 1), `idle-${200 + k}`)
    // Not a proposal, and the row that leaves the closed set mid-scan.
    mergedOn(999, dayOf(103))
    reopenAfterFirstPage = 999

    const first = await reconcile(config(dir))

    // One row hid behind the page boundary the reopen shifted, which is why the floor is stuck.
    expect(first.missingLocally.length).toBeGreaterThan(100)
    expect((mark as { closedSeen: string }).closedSeen).toBe('2026-01-01T10:00:00Z')
    expect(first.evicted).toEqual([])

    writeEntry(dir, entry('idle-200'))
    const second = await reconcile(config(dir))

    expect(second.promoted.map((p) => p.id)).toEqual(['idle-200'])
  })

  it('drops nothing when the destination refused the write', async () => {
    // The previous state document survives whole, so the carry was never truncated. Reporting
    // a permanent loss here sends someone to audit work the next run picks up by itself.
    const dir = store()
    overTheCap()
    refuseStateWrite = true

    const result = await reconcile(config(dir))

    expect(result.evicted).toEqual([])
    expect(mark).toBeUndefined()
  })
})

describe('who a promotion is attributed to', () => {
  const path = `${ENTRIES_DIR}/use-query-hook.md`

  /** A merged proposal whose merger and assignee are whoever is named. */
  function proposal(number: number, assignee: string, merger: string): void {
    pulls.push({
      number,
      state: 'closed',
      merged_at: '2026-04-01T10:00:00Z',
      updated_at: '2026-04-01T10:00:00Z',
      html_url: `https://github.com/org/lore/pull/${number}`,
      assignees: [{ login: assignee }],
      merged_by: { login: merger },
    })
    commits.set(number, [`sha${number}`])
    filesAt.set(`sha${number}`, touched(path))
    landed.set(number, touched(path))
  }

  it('names whoever merged, not whoever was assigned to review', async () => {
    const dir = store()
    writeEntry(dir, entry('use-query-hook'))
    proposal(7, 'sarah', 'abram')

    const result = await reconcile(config(dir))

    expect(result.promoted).toEqual([
      { id: 'use-query-hook', by: 'abram', at: '2026-04-01', pr: 7, mergerWasNotAssigned: true },
    ])
    expect(loadEntry(dir, 'use-query-hook').entry?.reviewed).toEqual({
      by: 'abram',
      at: '2026-04-01',
    })
  })

  it('reads the merger back for one the scan found, since no page carries it', async () => {
    const dir = store()
    writeEntry(dir, entry('use-query-hook'))
    proposal(7, 'sarah', 'abram')

    await reconcile(config(dir))

    expect(requests).toContain('repos/org/lore/pulls/7')
  })

  it('attributes a carried pull request exactly as the scan attributed it', async () => {
    // The divergence this fixes: the same merge, found two ways. Carrying re-reads the pull
    // request by number and has always been right; the scan had only the assignee to go on.
    const dir = store()
    writeEntry(dir, entry('use-query-hook'))
    proposal(7, 'sarah', 'abram')

    const scanned = await reconcile(config(dir))
    expect(mark).toEqual({ closedSeen: '2026-04-01T10:00:00Z', pending: [7] })

    // The floor has passed #7, so the second run reaches it through `pending` alone.
    writeEntry(dir, entry('use-query-hook'))
    const carried = await reconcile(config(dir))

    expect(carried.promoted).toEqual(scanned.promoted)
  })

  it('does not flag a merger who was assigned to review it', async () => {
    const dir = store()
    writeEntry(dir, entry('use-query-hook'))
    proposal(7, 'abram', 'abram')

    expect((await reconcile(config(dir))).promoted).toEqual([
      { id: 'use-query-hook', by: 'abram', at: '2026-04-01', pr: 7 },
    ])
  })

  it('leaves the promotion for the next run when it cannot ask who merged', async () => {
    // `reviewed.by` is written into the entry permanently and no later run revisits it, so a
    // run that could not reach `pulls/{number}` must not fall back to the assignee. Carrying
    // the number is what the floor already does for every other unfinished condition.
    const dir = store()
    writeEntry(dir, entry('use-query-hook'))
    proposal(7, 'sarah', 'abram')
    refuseSinglePullRequest = true

    const refused = await reconcile(config(dir))

    expect(refused.promoted).toEqual([])
    expect(loadEntry(dir, 'use-query-hook').entry?.status).toBe('provisional')
    expect(mark).toEqual({ closedSeen: '2026-04-01T10:00:00Z', pending: [7] })

    refuseSinglePullRequest = false
    const retried = await reconcile(config(dir))

    expect(retried.promoted.map((p) => p.by)).toEqual(['abram'])
  })
})

describe('what asking who merged costs', () => {
  it('costs nothing on a pull request that proposed no entry', async () => {
    // The bound #46 bought is on the scan, and the scan is mostly pull requests that are not
    // proposals at all. None of them is read back by number.
    const dir = store()
    for (let n = 1; n <= 50; n += 1) mergedOn(n, dayOf(n))

    await reconcile(config(dir))

    expect(perPullRequest().length).toBe(150)
    expect(requests.filter((e) => /^repos\/org\/lore\/pulls\/\d+$/.test(e))).toEqual([])
  })

  it('costs one request on a pull request that did propose one', async () => {
    const dir = store()
    const path = `${ENTRIES_DIR}/use-query-hook.md`
    writeEntry(dir, entry('use-query-hook'))
    mergedOn(7, '2026-04-01')
    filesAt.set('sha7', touched(path))
    landed.set(7, touched(path))

    await reconcile(config(dir))

    expect(perPullRequest()).toEqual([
      'repos/org/lore/pulls/7/files?per_page=100',
      'repos/org/lore/pulls/7/commits',
      'repos/org/lore/commits/sha7',
      'repos/org/lore/pulls/7',
    ])
  })
})

describe('reading and writing a pull request’s comments', () => {
  it('reads none from a pull request nobody has commented on', async () => {
    expect(await comments('org/lore', 5)).toEqual([])
  })

  it('reads a nudge among several comments, with its author and its instant', async () => {
    postComment(5, 'Looks fine to me.', '2026-02-01T09:00:00Z', 'sarah')
    postComment(5, '<!-- igor:quiet-proposal quiet-since=2026-01-05 -->\nQuiet.', '2026-02-09T11:22:33Z', 'adam')
    postComment(6, 'Elsewhere.', '2026-02-10T09:00:00Z', 'sarah')

    const read = await comments('org/lore', 5)

    expect(read.map((c) => c.author)).toEqual(['sarah', 'adam'])
    expect(read[1]).toEqual({
      number: 5,
      author: 'adam',
      body: '<!-- igor:quiet-proposal quiet-since=2026-01-05 -->\nQuiet.',
      createdAt: '2026-02-09T11:22:33Z',
    })
  })

  it('refuses a post the token is not permitted to make, with the status', async () => {
    refusePost = 403
    await expect(comment('org/lore', 5, 'hello')).rejects.toMatchObject({ status: 403 })
    expect(conversation).toEqual([])
  })
})

describe('a quiet proposal is nudged once per quiet spell', () => {
  const path = `${ENTRIES_DIR}/use-query-hook.md`

  /** An open proposal last touched at `updatedAt`. */
  function quietProposal(number: number, updatedAt: string, assignees = ['sarah']): void {
    pulls.push({
      number,
      state: 'open',
      merged_at: null,
      updated_at: updatedAt,
      html_url: `https://github.com/org/lore/pull/${number}`,
      assignees: assignees.map((login) => ({ login })),
      merged_by: null,
    })
    commits.set(number, [`sha${number}`])
    filesAt.set(`sha${number}`, touched(path))
    landed.set(number, touched(path))
  }

  /** One run at `at`, posting as `who`. */
  async function runAt(dir: string, at: string, who = 'github-actions[bot]') {
    clock = at
    poster = who
    return reconcile(config(dir), { now: new Date(at) })
  }

  const nudges = (): RawComment[] => conversation.filter((c) => c.body.startsWith('<!-- igor:'))

  // @scenario lore-review: Quiet proposal reached from the merge-triggered job
  // @scenario lore-review: Many runs, one comment
  it('posts one nudge across five runs in a day', async () => {
    const dir = store()
    quietProposal(5, '2026-01-05T10:00:00Z')

    for (const hour of ['09', '11', '13', '15', '17']) {
      await runAt(dir, `2026-02-01T${hour}:00:00Z`)
    }

    expect(nudges()).toHaveLength(1)
    expect(nudges()[0]?.issue_url).toMatch(/\/issues\/5$/)
  })

  // @scenario lore-review: A local sweep adds nothing to what the job said
  it('adds nothing on a person’s local run after the job nudged', async () => {
    const dir = store()
    quietProposal(5, '2026-01-05T10:00:00Z')

    await runAt(dir, '2026-02-01T09:00:00Z')
    const local = await runAt(dir, '2026-02-01T15:00:00Z', 'sarah')

    expect(nudges()).toHaveLength(1)
    expect(local.nudged).toEqual([])
  })

  // @scenario lore-review: Two overlapping runs each nudged
  it('adds no third nudge after two overlapping runs each posted one', async () => {
    const dir = store()
    quietProposal(5, '2026-01-05T10:00:00Z')
    await runAt(dir, '2026-02-01T09:00:00Z')
    // Stands in for a person's run that overlapped the job's: it read the comments before the
    // job's nudge landed, and posted a nudge of its own.
    const [first] = nudges()
    postComment(5, first?.body ?? '', '2026-02-01T09:00:02Z', 'sarah')

    const soon = await runAt(dir, '2026-02-01T10:00:00Z')
    const later = await runAt(dir, '2026-03-01T10:00:00Z')

    expect(nudges()).toHaveLength(2)
    for (const run of [soon, later]) {
      expect(run.nudged).toEqual([])
      expect(run.stale).toEqual([expect.objectContaining({ pr: 5, lastActivity: '2026-01-05' })])
    }
  })

  // @scenario lore-review: The nudge was deleted
  it('nudges again once the nudge is deleted, keeping no other note of it', async () => {
    const dir = store()
    quietProposal(5, '2026-01-05T10:00:00Z')
    await runAt(dir, '2026-02-01T09:00:00Z')
    conversation.splice(0)

    const next = await runAt(dir, '2026-03-01T09:00:00Z')

    expect(next.nudged).toEqual([{ pr: 5, assignees: ['sarah'] }])
    expect(nudges()).toHaveLength(1)
  })

  // @scenario lore-review: Quiet proposal reached from a terminal
  it('nudges on a person’s run as on the job’s, and still prints the stale line', async () => {
    const dir = store()
    quietProposal(5, '2026-01-05T10:00:00Z')

    const local = await runAt(dir, '2026-02-01T09:00:00Z', 'sarah')

    expect(local.nudged).toEqual([{ pr: 5, assignees: ['sarah'] }])
    expect(nudges()).toHaveLength(1)
    expect(renderReconciliation(local, [])).toMatch(/^stale .*#5/m)
  })

  // @scenario lore-review: A person's run posted the nudge
  it('recognizes a nudge a person’s own run posted as ours', async () => {
    const dir = store()
    quietProposal(5, '2026-01-05T10:00:00Z')

    await runAt(dir, '2026-02-01T09:00:00Z', 'sarah')
    await runAt(dir, '2026-02-20T09:00:00Z')

    expect(nudges().map((c) => c.user.login)).toEqual(['sarah'])
  })

  // @scenario lore-review: A nudge does not make a proposal look active
  it('still reports a proposal whose only activity is the nudge, from when it went quiet', async () => {
    const dir = store()
    quietProposal(5, '2026-01-05T10:00:00Z')

    await runAt(dir, '2026-02-01T09:00:00Z')
    const next = await runAt(dir, '2026-02-02T09:00:00Z')

    expect(next.stale).toEqual([expect.objectContaining({ pr: 5, lastActivity: '2026-01-05' })])
  })

  // @scenario lore-review: Answered, then quiet again
  it('nudges again once somebody replies and the proposal goes quiet again', async () => {
    const dir = store()
    quietProposal(5, '2026-01-05T10:00:00Z')

    await runAt(dir, '2026-02-01T09:00:00Z')
    postComment(5, 'Sorry — will look.', '2026-02-03T08:00:00Z', 'sarah')
    // Inside the window after the reply: active, so neither reported nor nudged.
    const active = await runAt(dir, '2026-02-05T09:00:00Z')
    const quietAgain = await runAt(dir, '2026-02-20T09:00:00Z')

    expect(active.stale).toEqual([])
    expect(nudges()).toHaveLength(2)
    expect(nudges()[1]?.body).toContain('quiet-since=2026-02-03')
    expect(quietAgain.stale).toEqual([
      expect.objectContaining({ pr: 5, lastActivity: '2026-02-03' }),
    ])
  })

  // @scenario lore-review: A bot's label is activity
  it('nudges again once a bot labels the pull request and it goes quiet again', async () => {
    const dir = store()
    quietProposal(5, '2026-01-05T10:00:00Z')

    await runAt(dir, '2026-02-01T09:00:00Z')
    // A label adds no comment: all the list of pull requests shows is a later `updated_at`.
    for (const pull of pulls) pull.updated_at = '2026-02-03T08:00:00Z'
    await runAt(dir, '2026-02-05T09:00:00Z')
    expect(nudges()).toHaveLength(1)
    await runAt(dir, '2026-02-20T09:00:00Z')

    expect(nudges()).toHaveLength(2)
    expect(nudges()[1]?.body).toContain('quiet-since=2026-02-03')
  })

  // @scenario lore-review: Ignored forever
  it('never nudges again a proposal nobody answers, and goes on reporting it', async () => {
    const dir = store()
    quietProposal(5, '2026-01-05T10:00:00Z')

    const runs = []
    for (const at of [
      '2026-02-01T09:00:00Z',
      '2026-02-03T09:00:00Z',
      '2026-02-20T09:00:00Z',
      '2026-06-01T09:00:00Z',
      '2027-02-01T09:00:00Z',
    ]) {
      runs.push(await runAt(dir, at))
    }

    expect(nudges()).toHaveLength(1)
    for (const r of runs) {
      expect(r.stale).toEqual([expect.objectContaining({ pr: 5, lastActivity: '2026-01-05' })])
    }
  })

  // @scenario lore-review: Nobody is assigned
  it('posts where nobody is assigned, and says nobody was notified', async () => {
    const dir = store()
    quietProposal(5, '2026-01-05T10:00:00Z', [])

    const result = await runAt(dir, '2026-02-01T09:00:00Z')

    expect(nudges()).toHaveLength(1)
    expect(result.nudged).toEqual([{ pr: 5, assignees: [] }])
    expect(renderReconciliation(result, ['abram'])).toContain(
      'nudged    #5 — commented on the pull request, but nobody is assigned, so nobody was notified',
    )
  })

  // @scenario lore-review: The stale line is printed beside the nudge
  it('keeps the stale line exactly as it was', async () => {
    const dir = store()
    quietProposal(5, '2026-01-05T10:00:00Z')

    const report = renderReconciliation(await runAt(dir, '2026-02-01T09:00:00Z'), ['abram'])

    expect(report).toContain(
      'stale     #5 last active 2026-01-05, assigned sarah — escalate to abram\n  https://github.com/org/lore/pull/5\n',
    )
  })
})

describe('a nudge that cannot be posted fails the run', () => {
  const path = `${ENTRIES_DIR}/use-query-hook.md`

  function quietProposal(number: number): void {
    pulls.push({
      number,
      state: 'open',
      merged_at: null,
      updated_at: '2026-01-05T10:00:00Z',
      html_url: `https://github.com/org/lore/pull/${number}`,
      assignees: [{ login: 'sarah' }],
      merged_by: null,
    })
    commits.set(number, [`sha${number}`])
    filesAt.set(`sha${number}`, touched(`${ENTRIES_DIR}/other-${number}.md`))
    landed.set(number, touched(`${ENTRIES_DIR}/other-${number}.md`))
  }

  // @scenario lore-review: The job's token may not comment
  it('still promotes, and names the missing permission', async () => {
    const dir = store()
    writeEntry(dir, entry('use-query-hook'))
    mergedPr(7)
    commits.set(7, ['sha7'])
    filesAt.set('sha7', touched(path))
    landed.set(7, touched(path))
    quietProposal(5)
    refusePost = 403

    clock = '2026-02-01T09:00:00Z'
    const result = await reconcile(config(dir), { now: new Date(clock) })

    expect(result.promoted.map((p) => p.id)).toEqual(['use-query-hook'])
    expect(loadEntry(dir, 'use-query-hook').entry?.status).toBe('active')
    expect(result.nudged).toEqual([])
    expect(result.unnudged).toEqual([
      { pr: 5, reason: expect.stringContaining('`pull-requests: write`') },
    ])
    expect(renderReconciliation(result, [])).toMatch(/^unnudged {2}#5 — not permitted to comment/m)
  })

  // @scenario lore-review: The next run tries again
  it('posts on the next run once the permission is granted', async () => {
    const dir = store()
    quietProposal(5)
    refusePost = 403
    clock = '2026-02-01T09:00:00Z'
    await reconcile(config(dir), { now: new Date(clock) })

    refusePost = undefined
    clock = '2026-02-01T10:00:00Z'
    const next = await reconcile(config(dir), { now: new Date(clock) })

    expect(next.nudged).toEqual([{ pr: 5, assignees: ['sarah'] }])
    expect(next.unnudged).toEqual([])
    expect(conversation).toHaveLength(1)
  })

  // @scenario lore-review: One quiet proposal's comments cannot be read
  it('posts nothing where it cannot read whether it already nudged', async () => {
    const dir = store()
    quietProposal(5)
    refuseCommentRead = true

    clock = '2026-02-01T09:00:00Z'
    const result = await reconcile(config(dir), { now: new Date(clock) })

    expect(conversation).toEqual([])
    expect(result.stale).toEqual([])
    expect(result.unnudged).toEqual([
      { pr: 5, reason: expect.stringContaining('could not be read') },
    ])
    expect(result.unnudged[0]?.reason).toContain('https://github.com/org/lore/pull/5')
  })

  it('never dates a nudged proposal from its nudge when its comments cannot be read', async () => {
    const dir = store()
    quietProposal(5)
    clock = '2026-02-01T09:00:00Z'
    await reconcile(config(dir), { now: new Date(clock) })

    refuseCommentRead = true
    clock = '2026-02-20T09:00:00Z'
    const result = await reconcile(config(dir), { now: new Date(clock) })

    // The nudge moved the pull request's date to 2026-02-01, the day it was posted.
    expect(result.stale.filter((s) => s.lastActivity === '2026-02-01')).toEqual([])
    expect(result.unnudged.map((u) => u.pr)).toEqual([5])
  })

  // @scenario lore-review: The recent comments cannot be read
  it('says a nudged proposal may be missing when the recent comments cannot be read', async () => {
    const dir = store()
    quietProposal(5)
    clock = '2026-02-01T09:00:00Z'
    await reconcile(config(dir), { now: new Date(clock) })

    refuseCommentRead = true
    clock = '2026-02-03T09:00:00Z'
    const result = await reconcile(config(dir), { now: new Date(clock) })

    expect(conversation).toHaveLength(1)
    expect(result.unnudged).toEqual([
      { reason: expect.stringContaining('missing from the stale lines') },
    ])
  })

  // @scenario lore-review: GitHub refuses the comment for another reason
  it('says what GitHub said when a refusal is not a missing permission', async () => {
    const dir = store()
    quietProposal(5)
    refusePost = 403
    refusalMessage = 'You have exceeded a secondary rate limit'

    clock = '2026-02-01T09:00:00Z'
    const result = await reconcile(config(dir), { now: new Date(clock) })

    expect(result.unnudged[0]?.reason).toContain('secondary rate limit')
  })
})

describe('a window that is not a number of days', () => {
  it('posts nothing on a proposal active an hour ago', async () => {
    const dir = store()
    pulls.push({
      number: 5,
      state: 'open',
      merged_at: null,
      updated_at: '2026-02-01T08:00:00Z',
      html_url: 'https://github.com/org/lore/pull/5',
      assignees: [{ login: 'sarah' }],
      merged_by: null,
    })
    commits.set(5, ['sha5'])
    filesAt.set('sha5', touched(`${ENTRIES_DIR}/use-query-hook.md`))
    landed.set(5, touched(`${ENTRIES_DIR}/use-query-hook.md`))

    clock = '2026-02-01T09:00:00Z'
    // `--stale-after 7d` reaches here as NaN, and every comparison against NaN is false.
    for (const staleAfterDays of [Number('7d'), -7, 0]) {
      await reconcile(config(dir), { now: new Date(clock), staleAfterDays }).catch(() => undefined)
    }
    expect(conversation).toEqual([])
  })

  it('reads the recent comments rather than failing on a window longer than the calendar', async () => {
    const dir = store()
    pulls.push({
      number: 5,
      state: 'open',
      merged_at: null,
      updated_at: '2026-02-01T08:00:00Z',
      html_url: 'https://github.com/org/lore/pull/5',
      assignees: [{ login: 'sarah' }],
      merged_by: null,
    })

    clock = '2026-02-01T09:00:00Z'
    const result = await reconcile(config(dir), { now: new Date(clock), staleAfterDays: 1e9 })

    expect(result.unnudged).toEqual([])
    expect(conversation).toEqual([])
  })
})

describe('the window is measured from the instant of the last activity', () => {
  const path = `${ENTRIES_DIR}/use-query-hook.md`

  function proposal(updatedAt: string): void {
    pulls.push({
      number: 5,
      state: 'open',
      merged_at: null,
      updated_at: updatedAt,
      html_url: 'https://github.com/org/lore/pull/5',
      assignees: [{ login: 'sarah' }],
      merged_by: null,
    })
    commits.set(5, ['sha5'])
    filesAt.set('sha5', touched(path))
    landed.set(5, touched(path))
  }

  // @scenario lore-review: Activity late in a day counts from its instant
  it('leaves alone a proposal touched late on a day, a minute short of the window', async () => {
    const dir = store()
    proposal('2026-01-29T23:59:00Z')

    clock = '2026-02-05T23:58:00Z'
    const result = await reconcile(config(dir), { now: new Date(clock) })

    expect(result.stale).toEqual([])
    expect(conversation).toEqual([])
  })

  it('leaves alone a proposal touched a minute ago under a window of hours', async () => {
    const dir = store()
    proposal('2026-02-01T08:59:00Z')

    clock = '2026-02-01T09:00:00Z'
    const result = await reconcile(config(dir), { now: new Date(clock), staleAfterDays: 0.25 })

    expect(result.stale).toEqual([])
    expect(conversation).toEqual([])
  })

  it('nudges under a window of hours once those hours have passed, and once only', async () => {
    const dir = store()
    proposal('2026-02-01T03:00:00Z')

    for (const at of ['2026-02-01T09:01:00Z', '2026-02-01T09:30:00Z', '2026-02-01T16:00:00Z']) {
      clock = at
      const result = await reconcile(config(dir), { now: new Date(clock), staleAfterDays: 0.25 })
      expect(result.stale).toEqual([expect.objectContaining({ pr: 5, lastActivity: '2026-02-01' })])
    }
    expect(conversation).toHaveLength(1)
  })
})
