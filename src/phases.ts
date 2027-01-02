/**
 * What a two-phase pull request needs next, worked out from one reading of it and nothing else.
 *
 * Nothing here calls a code host, a model or a clock. The adapter reads the pull request, the loop
 * reads who has write access and which merges are clean, and `stateOf` answers. The requirements
 * are in `openspec` under `two-phase-workflow`.
 */

import type { Mergeability } from './adapter.js'

export type Phase = 'one' | 'two'

/** One of this Igor's own pull requests, as a list of them gives it. */
export interface OwnPull {
  repo: string
  number: number
  url: string
  state: 'open' | 'closed' | 'merged'
  draft: boolean
  branch: string
  base: string
  /** When it was merged or closed; absent while it is open. */
  closedAt?: string
}

export interface PullCommit {
  sha: string
  parents: readonly string[]
  message: string
  /** Whether the GitHub accounts of its author and its committer are both this Igor's App. */
  own: boolean
  /** When it was committed. The loop commits just before it pushes, so for its commits this stands in for the time of the push. */
  at: string
  /** False for a commit that a force push took off the branch. */
  onBranch: boolean
}

export interface PullReview {
  id: string
  /** Empty for a deleted account. */
  author: string
  /** Whether the author's account type is `Bot`. */
  bot: boolean
  /** A `dismissed` one had approved or requested changes, because GitHub dismisses no other. */
  state: 'approved' | 'changes-requested' | 'dismissed' | 'commented'
  /** The commit it was given on. */
  commit: string
  at: string
  body: string
  comments: readonly { path: string; line?: number; body: string }[]
}

/** A review request made or withdrawn. */
export interface RequestEvent {
  reviewer: string
  kind: 'requested' | 'withdrawn'
  at: string
}

/** Everything `stateOf` reads of one pull request. Each list is in the order things happened. */
export interface PullReading extends OwnPull {
  title: string
  body: string
  head: string
  mergeable: Mergeability
  /**
   * The commits of the pull request, and those of each head that a force push replaced. Never one
   * that the branch got from its base: an `Igor-Phase` line there belongs to another pull request.
   */
  commits: readonly PullCommit[]
  reviews: readonly PullReview[]
  requests: readonly RequestEvent[]
  /** The bodies of this Igor's own comments on the pull request. */
  ownComments: readonly string[]
  /** Each changed path, and for a rename both of its sides. */
  paths: readonly string[]
}

/** What the loop reads beside the pull request. */
export interface Judged {
  /**
   * Whether each of `accessNeeded` may push to the repository, by the same spelling. Somebody whose
   * access could not be read is missing.
   */
  access: ReadonlyMap<string, boolean>
  /**
   * Those of `mergesToCheck` whose second parent is on the base branch, and whose tree is the one
   * that git's own merge of the two parents gives.
   */
  cleanMerges: ReadonlySet<string>
  /** The role's `reviewers`. */
  reviewers: readonly string[]
  /** Who decided on the item's merged two-phase pull requests; see `decidersOf`. */
  earlierReviewers?: readonly string[]
}

export type DueRun =
  | { kind: 'catch-up' }
  | { kind: 'revision'; requests: readonly PullReview[] }
  | { kind: 'phase-two'; approval: PullReview }

/** An approval that starts no build, and each reason why. */
export interface StaleApproval {
  review: PullReview
  /**
   * The branch's commits that the approved commit does not hold, clean merges of the base left out.
   * Empty where the branch was rewritten.
   */
  commits: readonly string[]
  /** Whether the commit it was given on is no longer on the branch. */
  rewritten: boolean
  /** The changed paths that are not on the specification path. */
  paths: readonly string[]
}

export interface PullState {
  phase: Phase
  /** The first run that is due. The role's lane may still hold it back, which the caller checks. */
  run?: DueRun
  /** The actionable reviews. A run acts on them now, or after the catch-up that is due first. */
  reviews: readonly PullReview[]
  /** The approvals to answer with a reply. Always empty while a run is due. */
  stale: readonly StaleApproval[]
  /** What of the title and body still says phase one, though the pull request is past it. */
  outdated: { title: boolean; body: boolean }
  /** Who is still to be asked for a review. */
  ask: readonly string[]
}

const MARK = /^Igor-Phase: (one|two)$/
const ANSWERS = /^Igor-Answers: (\S+)$/

/** The prefix of the title of a phase-one pull request. */
export const SPEC_TITLE = 'SPEC: '

/** The hidden comment that opens the loop's block at the top of a phase-one body. */
export const PHASE_ONE_BLOCK = '<!-- igor:phase-one -->'

/** Why a reply was posted: an approval that builds nothing, or an item that is not the Igor's to work. */
export type ReplyKind = 'stale' | 'held'

/** The hidden comment that ends a reply to a review, so that no later cycle posts it again. */
export const replyMarker = (review: string, kind: ReplyKind): string => `<!-- igor:reply ${kind} ${review} -->`

export const replied = (pull: Pick<PullReading, 'ownComments'>, review: string, kind: ReplyKind): boolean =>
  pull.ownComments.some((body) => body.includes(replyMarker(review, kind)))

/** Whether `path`, from the repository's root, is on the specification path. */
export function onSpecificationPath(path: string): boolean {
  return /^openspec\/changes\/./s.test(path) || /^openspec\/specs\/[^/]+\/decisions\.md$/.test(path)
}

/** The lines of the message's last paragraph, where the loop writes its marks. A subject alone has none. */
function marks(message: string): string[] {
  const paragraphs = message.trimEnd().split(/\n\s*\n/)
  return paragraphs.length < 2 ? [] : paragraphs[paragraphs.length - 1]!.split('\n')
}

function phaseMark(commit: PullCommit): Phase | undefined {
  if (!commit.own) return undefined
  const found = marks(commit.message).flatMap((line) => MARK.exec(line)?.[1] ?? [])
  return found.includes('two') ? 'two' : found.includes('one') ? 'one' : undefined
}

/** The pull request's phase, or `undefined` where it is not a two-phase one. */
export function phaseOf(pull: Pick<PullReading, 'commits'>): Phase | undefined {
  const found = pull.commits.map(phaseMark)
  return found.includes('two') ? 'two' : found.includes('one') ? 'one' : undefined
}

/** GitHub ignores case in a login, and a role's `reviewers` are typed by hand. */
const person = (login: string): string => login.toLowerCase()

/** Each person's latest review that approved or requested changes, dismissed or not. */
function decisions(pull: Pick<PullReading, 'reviews'>): PullReview[] {
  const latest = new Map<string, PullReview>()
  for (const review of pull.reviews) {
    if (review.state !== 'commented' && review.author !== '' && !review.bot) latest.set(person(review.author), review)
  }
  return [...latest.values()]
}

/** Every person who approved or requested changes, even where that review no longer stands. Bots are left out. */
export const decidersOf = (pull: Pick<PullReading, 'reviews'>): string[] => decisions(pull).map((r) => r.author)

/** Everyone whose write access `stateOf` needs, in lower case. */
export const accessNeeded = (pull: Pick<PullReading, 'reviews'>, judged: Pick<Judged, 'reviewers' | 'earlierReviewers'>): string[] => [
  ...new Set([...judged.reviewers, ...decidersOf(pull), ...(judged.earlierReviewers ?? [])].map(person)),
]

/** The branch's commits that `sha` does not hold, or `undefined` where `sha` is not on the branch. */
function landedAfter(pull: PullReading, sha: string): PullCommit[] | undefined {
  const branch = new Map(pull.commits.filter((c) => c.onBranch).map((c) => [c.sha, c]))
  if (!branch.has(sha)) return undefined
  const held = new Set<string>()
  const walk = [sha]
  for (let next = walk.pop(); next !== undefined; next = walk.pop()) {
    if (held.has(next)) continue
    held.add(next)
    walk.push(...(branch.get(next)?.parents ?? []))
  }
  return [...branch.values()].filter((c) => !held.has(c.sha))
}

const approvals = (pull: PullReading): PullReview[] => decisions(pull).filter((r) => r.state === 'approved')

/**
 * The merges whose cleanness decides whether an approval still stands. Each has two parents; any
 * other commit after an approval ends it. Empty past phase one, where no approval starts anything.
 */
export function mergesToCheck(pull: PullReading): PullCommit[] {
  if (phaseOf(pull) !== 'one') return []
  const found = approvals(pull).flatMap((r) => landedAfter(pull, r.commit) ?? [])
  return [...new Set(found)].filter((c) => c.parents.length === 2)
}

function staleness(pull: PullReading, review: PullReview, clean: ReadonlySet<string>): StaleApproval {
  const later = landedAfter(pull, review.commit)
  return {
    review,
    commits: (later ?? []).filter((c) => !clean.has(c.sha)).map((c) => c.sha),
    rewritten: later === undefined,
    paths: pull.paths.filter((path) => !onSpecificationPath(path)),
  }
}

const stands = (s: StaleApproval): boolean => !s.rewritten && s.commits.length === 0 && s.paths.length === 0

const time = (iso: string): number => Date.parse(iso)
const newest = <T extends { at: string }>(items: readonly T[]): T | undefined =>
  items.reduce<T | undefined>((a, b) => (a === undefined || time(b.at) >= time(a.at) ? b : a), undefined)

/**
 * Whom to ask for a review, since `pushed`, the newest marked commit: each person with write access
 * who has no request from then or still open then, and who has not approved or requested changes since.
 */
function toAsk(pull: PullReading, judged: Judged, pushed: PullCommit): string[] {
  const since = (at: string): boolean => time(at) >= time(pushed.at)
  return accessNeeded(pull, judged).filter((login) => {
    if (judged.access.get(login) !== true) return false
    const reviews = pull.reviews.filter((r) => person(r.author) === login)
    if (reviews.some((r) => r.state !== 'commented' && since(r.at))) return false
    const requests = pull.requests.filter((r) => person(r.reviewer) === login)
    if (requests.some((r) => r.kind === 'requested' && since(r.at))) return false
    // Any review, a comment too, ends the request that it answers, and GitHub records no withdrawal.
    const last = newest(requests.filter((r) => !since(r.at)))
    const open = last?.kind === 'requested' && !reviews.some((r) => !since(r.at) && time(r.at) >= time(last.at))
    return !open
  })
}

/**
 * What an open two-phase pull request needs next. `undefined` where the pull request is closed or
 * merged, or is not a two-phase one. Call it only for a role whose `workflow` is `two-phase`.
 */
export function stateOf(pull: PullReading, judged: Judged): PullState | undefined {
  const phase = phaseOf(pull)
  if (pull.state !== 'open' || phase === undefined) return undefined
  const marked = pull.commits.filter((c) => phaseMark(c) !== undefined)
  const pushed = newest(marked)!

  const answered = new Set(
    pull.commits.filter((c) => c.own).flatMap((c) => marks(c.message).flatMap((line) => ANSWERS.exec(line)?.[1] ?? [])),
  )
  const standing = decisions(pull).filter((r) => !answered.has(r.id))
  const trusted = standing.filter((r) => judged.access.get(person(r.author)) === true)
  const requests = trusted.filter((r) => r.state === 'changes-requested')
  // Whether somebody requested changes whose access was not read. That request may outrank an
  // approval, so each approval then waits for a cycle that reads the access.
  const unsure = standing.some((r) => r.state === 'changes-requested' && !judged.access.has(person(r.author)))
  const approved =
    phase === 'one' && !unsure
      ? trusted.filter((r) => r.state === 'approved').map((r) => staleness(pull, r, judged.cleanMerges))
      : []
  const approval = newest(approved.filter(stands).map((s) => s.review))

  const run: DueRun | undefined =
    pull.mergeable === 'conflicting'
      ? { kind: 'catch-up' }
      : requests.length > 0
        ? { kind: 'revision', requests }
        : approval !== undefined
          ? { kind: 'phase-two', approval }
          : undefined

  return {
    phase,
    ...(run === undefined ? {} : { run }),
    reviews: requests.length > 0 ? requests : approval === undefined ? [] : [approval],
    stale:
      run === undefined
        ? approved.filter(
            // A run that pushed after the approval has asked for a review itself.
            (s) => !marked.some((c) => time(c.at) > time(s.review.at)) && !replied(pull, s.review.id, 'stale'),
          )
        : [],
    outdated: {
      title: phase === 'two' && pull.title.startsWith(SPEC_TITLE),
      body: phase === 'two' && pull.body.split(/\r?\n/).includes(PHASE_ONE_BLOCK),
    },
    ask: toAsk(pull, judged, pushed),
  }
}

/** The names of the OpenSpec changes that a pull request added or edited. */
export function changesIn(paths: readonly string[]): string[] {
  const names = paths.flatMap((path) => /^openspec\/changes\/([^/]+)\/./s.exec(path)?.[1] ?? [])
  return [...new Set(names)].filter((name) => name !== 'archive')
}

/**
 * The names of the item's OpenSpec changes. Each was added or edited by one of its two-phase pull
 * requests, open or merged, and is in `held`, the changes still on the branch that a run starts from.
 */
export function itemChanges(
  pulls: readonly Pick<PullReading, 'state' | 'paths' | 'commits'>[],
  held: readonly string[],
): string[] {
  const named = pulls.filter((p) => p.state !== 'closed' && phaseOf(p) !== undefined).flatMap((p) => changesIn(p.paths))
  return [...new Set(named)].filter((name) => held.includes(name))
}
