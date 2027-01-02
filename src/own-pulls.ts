import type { Candidate, PullRequestHost, Tracker } from './adapter.js'
import { heldByOthers, laneVerdict, type Holding } from './predicate.js'
import {
  accessNeeded, decidersOf, itemChanges, mergesToCheck, phaseOf, replied, SPEC_TITLE, stateOf,
  type OwnPull, type PullReading, type PullReview, type PullState,
} from './phases.js'
import { correctBody, heldReply, itemText, staleReply, unwrittenHead, withoutClosers, type LeftOpen } from './pull-text.js'
import { asCode } from './quote.js'
import type { Role } from './role.js'

/**
 * What the loop reads of this Igor's own two-phase pull requests, and the corrections it makes to
 * them by itself. `stateOf` decides what each pull request needs, from the facts read here.
 */

const why = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** This Igor's pull requests for one item. */
export interface History {
  /** The one that is open. */
  open?: OwnPull
  /** Its merged two-phase ones, newest first. */
  merged: readonly PullReading[]
  /** When the newest of all its pull requests, two-phase or not, merged or closed. Not set where one is open. */
  closedAt?: string
}

export async function historyOf(host: PullRequestHost, item: Candidate): Promise<History> {
  const pulls = await host.ownFor(item)
  const open = pulls.find((p) => p.state === 'open')
  const merged = await Promise.all(pulls.filter((p) => p.state === 'merged').map((p) => host.read(p)))
  const closedAt = pulls[0]?.closedAt
  return {
    ...(open === undefined ? {} : { open }),
    merged: merged.filter((p) => phaseOf(p) !== undefined),
    ...(open === undefined && closedAt !== undefined ? { closedAt } : {}),
  }
}

/** One open two-phase pull request, read and judged. */
export interface OpenWork {
  item: Candidate
  pull: PullReading
  merged: readonly PullReading[]
  state: PullState
  /** Each person whose write access the code host did not say, and why. */
  unread: readonly string[]
}

/** Reads and judges the open pull request of `history`. Answers nothing for a one-phase one. */
export async function readOpen(
  host: PullRequestHost,
  role: Role,
  item: Candidate,
  history: History,
): Promise<OpenWork | undefined> {
  if (history.open === undefined) return undefined
  const pull = await host.read(history.open)
  if (phaseOf(pull) === undefined) return undefined

  const people = { reviewers: role.reviewers, earlierReviewers: history.merged.flatMap(decidersOf) }
  const access = new Map<string, boolean>()
  const unread: string[] = []
  for (const login of accessNeeded(pull, people)) {
    try {
      access.set(login, await host.canPush(pull.repo, login))
    } catch (error) {
      unread.push(`could not read whether ${login} may push to ${pull.repo}, so no review of theirs counts: ${why(error)}`)
    }
  }
  const merges = mergesToCheck(pull)
  const cleanMerges = merges.length === 0 ? new Set<string>() : await host.cleanMerges(pull, merges)
  const state = stateOf(pull, { ...people, access, cleanMerges })
  return state === undefined ? undefined : { item, pull, merged: history.merged, state, unread }
}

/** What a cycle found of this Igor's open pull requests. */
export interface OpenWorks {
  work: ReadonlyMap<string, OpenWork>
  /** Whether the item has an open two-phase pull request, or an open one that could not be read and so may be. */
  covers: (item: Candidate) => boolean
}

/** Reads every open two-phase pull request of this Igor's. What cannot be read is reported and left alone. */
export async function openWorks(host: PullRequestHost, role: Role, failures: string[]): Promise<OpenWorks> {
  const work = new Map<string, OpenWork>()
  const unreadRepos = new Set<string>()
  const unreadItems = new Set<string>()
  for (const repo of new Set(role.sources.map((s) => s.repo))) {
    let found: Candidate[]
    try {
      found = (await host.openOwn(repo)).map((own) => own.item)
    } catch (error) {
      failures.push(`${repo}: could not list this Igor's open pull requests: ${why(error)}`)
      unreadRepos.add(repo)
      continue
    }
    for (const item of found) {
      if (work.has(item.id) || unreadItems.has(item.id)) continue
      try {
        const read = await readOpen(host, role, item, await historyOf(host, item))
        if (read === undefined) continue
        work.set(item.id, read)
        failures.push(...read.unread.map((line) => `${item.id}: ${line}`))
      } catch (error) {
        failures.push(`${item.id}: could not read this Igor's pull request: ${why(error)}`)
        unreadItems.add(item.id)
      }
    }
  }
  return {
    work,
    covers: (item) =>
      work.has(item.id) || unreadItems.has(item.id) || (unreadRepos.has(item.repo) && item.inFlight !== undefined),
  }
}

/** What keeps a run off an item that no person handed over: an assignee, or the role's lane. */
export interface Held {
  by: 'assignee' | 'lane'
  cause: string
}

/** The lane's `age` holds back no work on a pull request that is already open. */
export function heldBack(role: Role, item: Candidate, identity: string, holding: Holding): Held | undefined {
  const others = heldByOthers(item, identity, holding)
  if (others.length > 0) return { by: 'assignee', cause: `the item is assigned to ${others.map(asCode).join(', ')}` }
  const { age: _age, ...lane } = role.lane
  const verdict = laneVerdict(lane, item)
  return verdict.outcome === 'skip' ? { by: 'lane', cause: `the item is outside my lane: ${asCode(verdict.reason)}` } : undefined
}

/**
 * The actionable reviews that `held` keeps from starting a run, and that a hand-over would act on.
 * The lane holds back no catch-up, and resolving the conflict ends an approval. So an approval is
 * left out where a catch-up is due, and its author is not told to hand the item over.
 */
function heldReviews({ run, reviews }: PullState, held: Held | undefined): readonly PullReview[] {
  if (held === undefined) return []
  return held.by === 'lane' && run?.kind === 'catch-up' ? reviews.filter((r) => r.state === 'changes-requested') : reviews
}

/**
 * The assignee or lane that holds an open pull request's work back. That work is the run that is
 * due, or the reviews that wait behind a catch-up.
 */
export function heldRun(role: Role, { item, state }: OpenWork, identity: string, holding: Holding): Held | undefined {
  const held = heldBack(role, item, identity, holding)
  const free = state.run === undefined || (held?.by === 'lane' && state.run.kind === 'catch-up')
  return free && heldReviews(state, held).length === 0 ? undefined : held
}

/** The item's changes that are still open on a branch. Without a run, all that is known is that each is not archived. */
export async function stillOpen(
  host: PullRequestHost,
  pulls: readonly PullReading[],
  repo: string,
  ref: string,
): Promise<LeftOpen[]> {
  return itemChanges(pulls, await host.changesAt(repo, ref)).map((change) => ({ change, why: 'it is not archived' }))
}

/**
 * Makes what corrections one pull request needs, without a claim or a model. Each write is preceded
 * by a fresh look, and nothing more is written once the pull request is not open or its head has
 * moved, since the next cycle judges the new head. Each failure is reported, and the next cycle
 * finds the same correction due.
 */
export async function correct(
  deps: { tracker: Pick<Tracker, 'linkage' | 'reference'>; pulls: PullRequestHost },
  role: Role,
  { item, pull, merged, state }: OpenWork,
  /** Why the actionable reviews start no run, where a person could lift that by handing the item over. */
  held: Held | undefined,
  failures: string[],
): Promise<void> {
  const host = deps.pulls
  const text = itemText(deps.tracker, item)
  const fresh = async () => {
    const now = await host.now(pull)
    return now.state === 'open' && now.head === pull.head ? now : undefined
  }
  const attempt = async (what: string, write: () => Promise<void>): Promise<void> => {
    await write().catch((error: unknown) => failures.push(`${pull.url}: could not ${what}: ${why(error)}`))
  }

  if (state.outdated.title || state.outdated.body) {
    await attempt('correct the title and body', async () => {
      const left = await stillOpen(host, [pull, ...merged], pull.repo, pull.head)
      const now = await fresh()
      if (now === undefined) return
      const clean = (written: string): string => (left.length > 0 ? withoutClosers(written) : written)
      let title = now.title
      while (title.startsWith(SPEC_TITLE)) title = title.slice(SPEC_TITLE.length)
      await host.edit(pull, { title: clean(title), body: correctBody(clean(now.body), unwrittenHead(role, text, left)) })
    })
  }

  const replies = [
    ...state.stale.map((s) => staleReply(pull, s)),
    ...(held === undefined ? [] : heldReviews(state, held))
      .filter((r) => !replied(pull, r.id, 'held'))
      .map((r) => heldReply(pull, r, held!.cause, text)),
  ]
  for (const reply of replies) {
    await attempt('reply to a review', async () => {
      if ((await fresh()) !== undefined) await host.comment(pull, reply)
    })
  }
  for (const login of state.ask) {
    await attempt(`ask ${login} for a review`, async () => {
      if ((await fresh()) !== undefined) await host.requestReview(pull, login)
    })
  }
}
