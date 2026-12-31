import type { Attempt, Candidate, Comment, Edit, InFlight, Tracker } from './adapter.js'
import { isLinkOf, type Thread } from './comments.js'
import { handoffIn, type Declined, type Deferral, type ItemRecord } from './deferred.js'
import { readOnce } from './github.js'
import { isStop } from './signals.js'

/**
 * What defers an item, and whether something has answered.
 *
 * Two things defer an item: a pull request of this Igor's for it that was closed without being
 * merged, and a handoff that `deferred.json` records. The later of the two is the item's deferral.
 * Every function below reads the item itself for whether that was answered, and they share the
 * rules for what an answer is. So the check before triage, the question about a close and the marks
 * in the prompts agree.
 */

/** The reads an answer is judged by. A cycle shares each read between all that ask; see `readsOf`. */
export interface Reads {
  /** The item's whole thread, in creation order. */
  comments(candidate: Candidate): Promise<readonly Comment[]>
  editsSince: Tracker['editsSince']
  mayWrite: Tracker['mayWrite']
}

/**
 * `tracker`'s reads, each made at most once, so that everything that asks about an item in one cycle
 * sees the same result. A failed read stays failed, since a tracker that just failed most likely
 * would again.
 */
export function readsOf(
  tracker: Pick<Tracker, 'commentsSince' | 'editsSince' | 'mayWrite'>,
  comments: Reads['comments'] = (c) => tracker.commentsSince(c, c.createdAt),
): Reads {
  const spoken = new Map<string, ReturnType<Reads['comments']>>()
  const edits = new Map<string, ReturnType<Reads['editsSince']>>()
  const once = <T>(held: Map<string, T>, key: string, read: () => T): T => {
    const have = held.get(key)
    if (have !== undefined) return have
    const made = read()
    held.set(key, made)
    return made
  }
  return {
    comments: (c) => once(spoken, c.id, () => comments(c)),
    editsSince: (c, since) => once(edits, `${c.id} ${since}`, () => tracker.editsSince(c, since)),
    mayWrite: readOnce((repo, login) => tracker.mayWrite(repo, login)),
  }
}

/** This Igor, as the tracker's comments, pull requests and events name it. */
export interface Self {
  role: string
  /** Its login, which its comments and pull requests carry. */
  identity: string
  /** What the holder field shows for it: `igor:<role>` on GitHub. */
  holder: string
}

/** A time that cannot be parsed becomes NaN, and every comparison with NaN is false. */
const instant = (iso: string): number => Date.parse(iso)

/** Whether the pull request at `url` is this Igor's own, for this item and not only one that mentions it. */
export const isOwnFor = (candidate: Candidate, url: string, self: Pick<Self, 'role' | 'identity'>): boolean =>
  ownAttempts(candidate, self).some((a) => a.url === url)

/** This Igor's own pull requests for the item, by the branch names that `branchFor` gives. */
function ownAttempts(candidate: Candidate, self: Pick<Self, 'role' | 'identity'>): Attempt[] {
  return (candidate.attempts ?? []).filter(
    // An unknown identity is empty, and so is the author where the account that opened it is deleted.
    (a) => self.identity !== '' && a.author === self.identity && a.branch.startsWith(`igor/${self.role}/${candidate.native}-`),
  )
}

/** The pull requests any Igor opened for the item, whichever its role. */
function anyIgorsAttempts(candidate: Candidate): Attempt[] {
  return (candidate.attempts ?? []).filter((a) => {
    const [prefix, role, rest] = a.branch.split('/')
    return a.author.endsWith('[bot]') && prefix === 'igor' && role !== '' && rest?.startsWith(`${candidate.native}-`) === true
  })
}

/** A pull request that was closed without being merged. */
export type Close = Attempt & { closedAt: string }

function newestClose(attempts: readonly Attempt[]): Close | undefined {
  let newest: Close | undefined
  for (const a of attempts) {
    if (a.state !== 'closed' || a.closedAt === undefined) continue
    if (newest === undefined || instant(a.closedAt) > instant(newest.closedAt)) newest = { ...a, closedAt: a.closedAt }
  }
  return newest
}

/**
 * Whether a pull request that this Igor opened for the item was merged at `at` or later, by the
 * tracker's clock. A merge ends what deferred the item before it. A time that cannot be read ends nothing.
 */
const mergedSince = (candidate: Candidate, self: Pick<Self, 'role' | 'identity'>, at: string): boolean =>
  ownAttempts(candidate, self).some((a) => a.state === 'merged' && instant(a.closedAt ?? '') >= instant(at))

/**
 * The newest close of any Igor's pull request for the item, leaving out each close that a merge has
 * ended. That merge is of a pull request opened by the Igor whose pull request was closed, or by this Igor.
 */
function anyIgorsClose(candidate: Candidate, self: Pick<Self, 'role' | 'identity'>): Close | undefined {
  const standing = anyIgorsAttempts(candidate).filter(({ author, branch, closedAt }) => {
    const theirs = { role: branch.split('/')[1]!, identity: author }
    return closedAt === undefined || ![self, theirs].some((igor) => mergedSince(candidate, igor, closedAt))
  })
  return newestClose(standing)
}

/**
 * The newest close of a pull request that this Igor opened for the item. Returns nothing where one of
 * the Igor's was merged since. A pull request for the item can still be open.
 */
export function unmergedClose(candidate: Candidate, self: Pick<Self, 'role' | 'identity'>): Close | undefined {
  const close = newestClose(ownAttempts(candidate, self))
  return close !== undefined && mergedSince(candidate, self, close.closedAt) ? undefined : close
}

/**
 * The close that the item waits on: `unmergedClose`, or nothing where one of the Igor's pull requests for
 * the item is open.
 *
 * This does not look for somebody else's open pull request, though the Igor asks nothing and starts
 * nothing while one is open. The caller reads that from `inFlight`.
 */
export function closeOf(candidate: Candidate, self: Pick<Self, 'role' | 'identity'>): Close | undefined {
  return ownAttempts(candidate, self).some((a) => a.state === 'open') ? undefined : unmergedClose(candidate, self)
}

/**
 * Whether this Igor has asked about `close` in one of `comments`: its own comment since the close
 * whose last line is the marker for that pull request. A pull request that is reopened and closed
 * again is a new close, which an earlier question does not cover.
 */
function askedAbout(close: Close, comments: readonly Comment[], identity: string): boolean {
  return comments.some((c) => c.author === identity && isAfter(c.at, close.closedAt) && isQuestion(c, close))
}

function isQuestion(comment: Comment, close: Attempt): boolean {
  // By the number alone, since the repository can be renamed after the question is posted.
  const last = comment.body.trimEnd().split('\n').at(-1) ?? ''
  const about = /^<!-- igor:closed \S+#(\d+) -->$/.exec(last)
  return about !== null && Number(about[1]) === close.number
}

/** Whether another Igor asks in `comment` about its closed pull request for the item. */
const asksForAnother = (candidate: Candidate, comment: Comment, self: Pick<Self, 'identity'>): boolean =>
  comment.author !== self.identity && anyIgorsAttempts(candidate).some((a) => a.author === comment.author && isQuestion(comment, a))

/** Strictly later. A time that cannot be read counts as later, as an answer nobody can date is still one. */
const isAfter = (at: string, than: string): boolean => !(instant(at) <= instant(than))

/** Where a deferral began, and what has been said since. */
interface Point {
  at: string
  since: readonly Comment[]
}

const atClose = (close: Close, spoken: readonly Comment[]): Point => ({
  at: close.closedAt, since: spoken.filter((c) => isAfter(c.at, close.closedAt)),
})

/**
 * What came since the handoff is what comes after its comment in the thread, and the deferral began
 * at that comment's time, by the tracker's clock. Where the comment is gone, or the record holds no
 * link to it, the record's time counts, which is by this machine's clock.
 */
function atHandoff(entry: Deferral, spoken: readonly Comment[]): Point {
  const place = spoken.findIndex((c) => isLinkOf(entry.handoff, c))
  return place < 0
    ? { at: entry.at, since: spoken.filter((c) => !(instant(c.at) < instant(entry.at))) }
    : { at: spoken[place]!.at, since: spoken.slice(place + 1) }
}

/** The recorded handoff, unless a merge has ended the deferral it began. */
function handoffStanding(
  candidate: Candidate, entry: Deferral | undefined, spoken: readonly Comment[], self: Pick<Self, 'role' | 'identity'>,
): Point | undefined {
  if (entry === undefined) return undefined
  const handoff = atHandoff(entry, spoken)
  return mergedSince(candidate, self, handoff.at) ? undefined : handoff
}

/**
 * Whether a merge has ended the deferral that a verdict keeps: it came no earlier than any of the things
 * the verdict rests on, which are the handoff, and the last comment and the close that its cycle had
 * read. The verdict's own time is by this machine's clock, so it isn't used. Triage stores a verdict only
 * on an item that a handoff or a close deferred, so at least one of the three times is always there.
 */
function verdictEnded(
  candidate: Candidate, verdict: Declined, handoff: Point | undefined, self: Pick<Self, 'role' | 'identity'>,
): boolean {
  return [verdict.last?.at, verdict.closedAt, handoff?.at].every((at) => at === undefined || mergedSince(candidate, self, at))
}

/** What was said after the last comment a verdict covers: by place, or by time where that comment is gone. */
function afterVerdict(verdict: Declined, spoken: readonly Comment[]): readonly Comment[] {
  const { last } = verdict
  if (last === undefined) return spoken
  const place = spoken.findIndex((c) => isLinkOf(last.link, c))
  return place >= 0 ? spoken.slice(place + 1) : spoken.filter((c) => isAfter(c.at, last.at))
}

/** Whether a verdict still counts: where the item has a close, only if the cycle that gave the verdict had read its newest. */
const covers = (verdict: Declined, close: Close | undefined): boolean =>
  close === undefined || (verdict.closedAt !== undefined && !isAfter(close.closedAt, verdict.closedAt))

/** `unreadable` where no answer was found and a read that could have shown one failed. */
export type Answer = 'answered' | 'unanswered' | 'unreadable'

/** Whether the account behind a reply or an edit may answer: a person with write access. */
async function writes(repo: string, who: { login: string; bot: boolean }, reads: Pick<Reads, 'mayWrite'>): Promise<boolean | undefined> {
  if (who.bot || who.login === '') return false
  return reads.mayWrite(repo, who.login).catch(() => undefined)
}

/** Which of `comments` are by somebody who may answer, and which of those answer: a stop does not. */
async function replies(
  candidate: Candidate, comments: readonly Comment[], identity: string, reads: Pick<Reads, 'mayWrite'>,
): Promise<{ byWriters: Comment[]; found: Comment[]; failed: boolean }> {
  const byWriters: Comment[] = []
  const found: Comment[] = []
  let failed = false
  for (const c of comments) {
    const stop = isStop(c.body, identity, c.accounts)
    const may = await writes(candidate.repo, { login: c.author, bot: c.bot === true || c.author === identity }, reads)
    if (may === true) {
      byWriters.push(c)
      if (!stop) found.push(c)
    } else if (may === undefined && !stop) failed = true
  }
  return { byWriters, found, failed }
}

/**
 * Whether anything has answered since `point`: a writer's reply or edit, or a person putting the
 * Igor in the holder field, where nobody has taken it out or said stop since (`handedOver`).
 */
async function answeredSince(
  candidate: Candidate, point: Point, self: Self, reads: Reads,
): Promise<Answer> {
  const { found, failed } = await replies(candidate, point.since, self.identity, reads)
  if (found.length > 0) return 'answered'
  let edits: Edit[]
  try {
    edits = (await reads.editsSince(candidate, point.at)).filter((e) => isAfter(e.at, point.at))
  } catch {
    return 'unreadable'
  }
  const holding = edits.filter((e) => e.label === self.holder)
  if (handedOver(point.since, holding, self)) return 'answered'
  let unread = failed
  for (const e of edits) {
    if (e.label === self.holder) continue
    const may = await writes(candidate.repo, { login: e.login ?? '', bot: e.bot === true }, reads)
    if (may === true) return 'answered'
    if (may === undefined) unread = true
  }
  return unread ? 'unreadable' : 'unanswered'
}

const isPerson = (e: Edit): boolean => e.login !== undefined && e.bot !== true

/**
 * Whether a person put this Igor in the holder field, and nobody has taken it out or said stop since.
 * It is also taken back where a bot takes the Igor out, unless that bot is this Igor, releasing its claim.
 * `holding` is the holder field's changes that name this Igor, oldest first.
 */
function handedOver(since: readonly Comment[], holding: readonly Edit[], self: Self): boolean {
  const added = holding.filter((e) => e.added === true && isPerson(e)).at(-1)
  if (added === undefined) return false
  const later = holding.slice(holding.indexOf(added) + 1)
  if (later.some((e) => e.added === false && e.login !== self.identity)) return false
  return !since.some((c) => !(instant(c.at) < instant(added.at)) && isStop(c.body, self.identity, c.accounts))
}

/** What an item's deferral lets the Igor do. */
export interface Standing {
  /** `none` where nothing defers the item. */
  deferral: 'none' | Answer
  /** Why the item waits, where `deferral` is `unanswered`. */
  waits?: string
  /** The close to ask about: nothing has answered it and this Igor has not asked. */
  ask?: Close
}

/**
 * Whether the item is deferred for this role, and whether the Igor owes a question about a close.
 *
 * A verdict by which the role's triage turned the item down is lifted only by a later reply, and
 * counts for nothing once a newer close has come. A merge of this Igor's own pull request for the item
 * ends every deferral from before it, though the record still holds them. Whether the Igor has asked,
 * and whether anybody replied, is read from the item and never from the record, which can be lost.
 */
export async function standingOf(
  candidate: Candidate, record: ItemRecord | undefined, self: Self, reads: Reads,
): Promise<Standing> {
  const close = closeOf(candidate, self)
  const entry = handoffIn(record)
  const stored = record?.declined?.[self.role]
  if (close === undefined && entry === undefined && stored === undefined) return { deferral: 'none' }

  let spoken: readonly Comment[]
  try {
    spoken = await reads.comments(candidate)
  } catch {
    return { deferral: 'unreadable' }
  }
  const handoff = handoffStanding(candidate, entry, spoken, self)
  const closed = close === undefined ? undefined : atClose(close, spoken)
  const verdict =
    stored !== undefined && covers(stored, close) && !verdictEnded(candidate, stored, handoff, self) ? stored : undefined
  if (closed === undefined && handoff === undefined && verdict === undefined) return { deferral: 'none' }

  let deferral: Answer
  let waits: string
  if (verdict !== undefined) {
    const { found, failed } = await replies(candidate, afterVerdict(verdict, spoken), self.identity, reads)
    deferral = found.length > 0 ? 'answered' : failed ? 'unreadable' : 'unanswered'
    waits = 'turned down on an answer, and no comment has answered since'
  } else if (handoff !== undefined && (closed === undefined || instant(handoff.at) > instant(closed.at))) {
    deferral = await answeredSince(candidate, handoff, self, reads)
    waits = `handed back, unanswered: ${entry!.reason}`
  } else {
    deferral = await answeredSince(candidate, closed!, self, reads)
    waits = `its pull request ${close!.ref} was closed without being merged, and nothing has answered`
  }

  // Whether the close was answered is checked apart from the deferral, since the item can wait on a later handoff while its close is still
  // unanswered. The reads are shared, so the second check makes none. A verdict that covers the close
  // was given on an answer to it, which may be gone from the item by now.
  const owed =
    verdict === undefined && close !== undefined && !askedAbout(close, spoken, self.identity) &&
    (await answeredSince(candidate, closed!, self, reads)) === 'unanswered'
  return { deferral, ...(deferral === 'unanswered' ? { waits } : {}), ...(owed ? { ask: close } : {}) }
}

/**
 * Whether a handoff keeps the Igor from updating its open pull request `pull` for the item. One from
 * before the pull request was opened doesn't, nor does one whose comment another account posted. A
 * verdict or a close never keeps the Igor from updating it.
 */
export async function catchUpStanding(
  candidate: Candidate, pull: InFlight, record: ItemRecord | undefined, self: Self, reads: Reads,
): Promise<Standing> {
  const entry = handoffIn(record)
  if (entry === undefined) return { deferral: 'none' }
  let spoken: readonly Comment[]
  try {
    spoken = await reads.comments(candidate)
  } catch {
    return { deferral: 'unreadable' }
  }
  const posted = spoken.find((c) => isLinkOf(entry.handoff, c))
  if (posted !== undefined && posted.author !== self.identity) return { deferral: 'none' }
  const handoff = handoffStanding(candidate, entry, spoken, self)
  if (handoff === undefined || instant(handoff.at) <= instant(pull.createdAt)) return { deferral: 'none' }
  const deferral = await answeredSince(candidate, handoff, self, reads)
  return { deferral, ...(deferral === 'unanswered' ? { waits: `handed back, unanswered: ${entry.reason}` } : {}) }
}

/** Whether something has answered the newest close of this Igor's pull request, whatever the record holds. */
export async function closeAnswered(candidate: Candidate, close: Close, self: Self, reads: Reads): Promise<Answer> {
  let spoken: readonly Comment[]
  try {
    spoken = await reads.comments(candidate)
  } catch {
    return 'unreadable'
  }
  return answeredSince(candidate, atClose(close, spoken), self, reads)
}

/**
 * The item's comments for a prompt, with the deferral and the replies to it marked. The deferral is the
 * later of the recorded handoff and the newest close of this Igor's own pull request for the item, as
 * `standingOf` has it. Another Igor's close counts only where there is neither. Otherwise a writer's
 * "no" to this role would lose its mark once another role's pull request was closed, and triage could
 * accept what the writer refused. A close has no comment of its own, so the question about it is marked,
 * where one was posted. Nothing is marked for a deferral that the merge of a pull request of this Igor's
 * has ended, nor for another Igor's close once a pull request of that Igor's was merged after it. An old
 * "no" marked as an answer would have triage turn the item down on it again.
 *
 * `cannotAnswer` holds only comments after the marked one, so what somebody said between a close and
 * the question about it is not in it. Where no comment is marked, it goes back to the start of the
 * deferral. Another Igor's question about a close is never in it, so triage is shown that question: a
 * writer's reply can be to it.
 */
export async function threadOf(
  candidate: Candidate, entry: Deferral | undefined, comments: readonly Comment[], self: Pick<Self, 'role' | 'identity'>,
  reads: Pick<Reads, 'mayWrite'>,
): Promise<Thread> {
  const handoff = handoffStanding(candidate, entry, comments, self)
  const close = unmergedClose(candidate, self) ?? (handoff === undefined ? anyIgorsClose(candidate, self) : undefined)
  const closed = close === undefined ? undefined : atClose(close, comments)
  const byHandoff = handoff !== undefined && (closed === undefined || instant(handoff.at) > instant(closed.at))
  const point = byHandoff ? handoff : closed
  if (point === undefined) return { comments, answers: [] }
  const marked = byHandoff ? entry!.handoff : point.since.find((c) => c.author === close!.author && isQuestion(c, close!))?.link
  const { byWriters, found } = await replies(candidate, point.since, self.identity, reads)
  const place = point.since.findIndex((c) => isLinkOf(marked, c))
  const cannotAnswer = point.since.slice(place + 1).filter((c) => !byWriters.includes(c) && !asksForAnother(candidate, c, self))
  return { comments, answers: found, cannotAnswer, ...(marked === undefined ? {} : { handoff: marked }) }
}
