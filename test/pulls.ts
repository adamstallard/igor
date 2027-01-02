import type { Candidate, PullRequestHost } from '../src/adapter.js'
import type { PullCommit, PullReading, PullReview } from '../src/phases.js'

/** A code host's pull requests in memory, for tests of a two-phase role. */

/** A time in minutes after midnight, so that a test reads as a sequence of events. */
export const at = (minute: number): string => new Date(Date.UTC(2027, 0, 1, 0, minute)).toISOString()

/** A commit as the loop makes one. */
export const igorCommit = (
  sha: string, minute: number, parents: string[], phase: 'one' | 'two', answers: string[] = [],
): PullCommit => ({
  sha, parents, own: true, at: at(minute), onBranch: true,
  message: ['Work', '', 'Spec-check: ✓', ...answers.map((id) => `Igor-Answers: ${id}`), `Igor-Phase: ${phase}`].join('\n'),
})

export const review = (
  id: string, author: string, state: PullReview['state'], on: string, minute: number, over: Partial<PullReview> = {},
): PullReview => ({ id, author, bot: false, state, commit: on, at: at(minute), body: '', comments: [], ...over })

/** An open specification pushed at minute 10, whose reviewer was asked a minute later. */
export const specification = (over: Partial<PullReading> = {}): PullReading => ({
  repo: 'o/r', number: 71, url: 'https://x/71', state: 'open', draft: false, branch: 'igor/frontend/31-export', base: 'main',
  title: 'SPEC: Export invoices', body: 'text', head: 's1', mergeable: 'clean',
  commits: [igorCommit('s1', 10, ['base'], 'one')], reviews: [],
  requests: [{ reviewer: 'rev', kind: 'requested', at: at(11) }], ownComments: [],
  paths: ['openspec/changes/export/proposal.md'], ...over,
})

export interface FakeHost extends PullRequestHost {
  pulls: PullReading[]
  /** Each write, in order. */
  wrote: string[]
  comments: string[]
}

/** `broken` names the calls that throw, each with what it was asked, such as `canPush ann`. */
export function pullHost(
  item: Candidate,
  pulls: PullReading[],
  over: { writers?: string[]; changes?: string[]; clean?: string[]; broken?: (call: string) => boolean } = {},
): FakeHost {
  const wrote: string[] = []
  const comments: string[] = []
  const answer = async <T>(call: string, value: () => T): Promise<T> => {
    if (over.broken?.(call) === true) throw new Error(`no answer to ${call}`)
    return value()
  }
  const found = (number: number): PullReading => pulls.find((p) => p.number === number)!
  const write = (call: string): Promise<void> => answer(call, () => void wrote.push(call))
  return {
    pulls, wrote, comments,
    openOwn: (repo) => answer(`openOwn ${repo}`, () => pulls.filter((p) => p.state === 'open').map((pull) => ({ item, pull }))),
    ownFor: (c) => answer(`ownFor ${c.id}`, () => (c.id === item.id ? [...pulls] : [])),
    read: (p) => answer(`read ${p.number}`, () => found(p.number)),
    now: (p) => answer(`now ${p.number}`, () => found(p.number)),
    canPush: (_repo, login) => answer(`canPush ${login}`, () => (over.writers ?? ['ann', 'bob', 'rev']).includes(login)),
    cleanMerges: () => answer('cleanMerges', () => new Set(over.clean)),
    defaultBranch: async () => 'main',
    changesAt: () => answer('changesAt', () => over.changes ?? ['export']),
    freeBranch: async (_repo, wanted) => wanted,
    open: async () => found(71),
    edit: async (p, change) => {
      await write(`edit ${p.number}`)
      Object.assign(found(p.number), change)
    },
    comment: async (p, body) => {
      await write(`comment ${p.number}`)
      comments.push(body)
      found(p.number).ownComments = [...found(p.number).ownComments, body]
    },
    requestReview: async (p, login) => {
      await write(`ask ${login}`)
      found(p.number).requests = [...found(p.number).requests, { reviewer: login, kind: 'requested', at: at(600) }]
    },
    fileUrl: (_repo, commit, path) => `https://host.invalid/${commit}/${path}`,
    othersOpen: async () => ({ pulls: [], leftOut: 0 }),
  }
}
