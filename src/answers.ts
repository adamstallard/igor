import type { Attempt, Candidate, Comment, Edit, InFlight, Tracker } from './adapter.js'
import { CLAIM_MARKER, RECEIPT_MARKER } from './claiming.js'
import type { Thread } from './comments.js'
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
 * The newest close of a pull request that this Igor opened for the item, unless a later pull request
 * of its own is open or was merged since. Something answered that close, or the Igor could not have
 * opened the later one, which now stands for the item.
 */
export function closeOf(candidate: Candidate, self: Pick<Self, 'role' | 'identity'>): Close | undefined {
  const own = ownAttempts(candidate, self)
  const close = newestClose(own)
  if (close === undefined) return undefined
  const replaced = own.some(
    (a) => a.number > close.number && a.state !== 'closed' && !(instant(a.closedAt ?? '') < instant(close.closedAt)),
  )
  return replaced ? undefined : close
}

/**
 * Whether this Igor has asked about `close` in one of `comments`: its own comment since the close
 * whose last line is the marker for that pull request. A pull request that is reopened and closed
 * again is a new close, which an earlier question does not cover.
 */
export function askedAbout(close: Close, comments: readonly Comment[], identity: string): boolean {
  return comments.some((c) => c.author === identity && isAfter(c.at, close.closedAt) && isQuestion(c, close))
}

function isQuestion(comment: Comment, close: Close): boolean {
  // By the number alone, since the repository can be renamed after the question is posted.
  const last = comment.body.trimEnd().split('\n').at(-1) ?? ''
  const about = /^<!-- igor:closed \S+#(\d+) -->$/.exec(last)
  return about !== null && Number(about[1]) === close.number
}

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
  const place = entry.handoff === undefined ? -1 : spoken.findIndex((c) => c.link === entry.handoff)
  return place < 0
    ? { at: entry.at, since: spoken.filter((c) => !(instant(c.at) < instant(entry.at))) }
    : { at: spoken[place]!.at, since: spoken.slice(place + 1) }
}

/** What was said after the last comment a verdict covers: by place, or by time where that comment is gone. */
function afterVerdict(verdict: Declined, spoken: readonly Comment[]): readonly Comment[] {
  const { last } = verdict
  if (last === undefined) return spoken
  const place = last.link === undefined ? -1 : spoken.findIndex((c) => c.link === last.link)
  return place >= 0 ? spoken.slice(place + 1) : spoken.filter((c) => isAfter(c.at, last.at))
}

/** Whether a verdict covers the item's newest close: only where the cycle that gave the verdict began to read after that close. */
function covers(verdict: Declined, close: Close | undefined): boolean {
  // The tracker writes a close to the second, so the start of the read is cut to its second too.
  return close === undefined || Math.floor(instant(verdict.readAt) / 1000) * 1000 > instant(close.closedAt)
}

/** `unreadable` where no answer was found and a read that could have shown one failed. */
export type Answer = 'answered' | 'unanswered' | 'unreadable'

/** An answer, and when it was given where there is one. A reply goes before an edit, and a newer one before an older. */
interface Found {
  answer: Answer
  at?: string
}

/** Whether the account behind a reply or an edit may answer: a person with write access. */
async function writes(repo: string, who: { login: string; bot: boolean }, reads: Pick<Reads, 'mayWrite'>): Promise<boolean | undefined> {
  if (who.bot || who.login === '') return false
  return reads.mayWrite(repo, who.login).catch(() => undefined)
}

/** Which of `comments` answer: each a writer's, and not a stop. */
async function replies(
  candidate: Candidate, comments: readonly Comment[], identity: string, reads: Pick<Reads, 'mayWrite'>,
): Promise<{ found: Comment[]; failed: boolean }> {
  const found: Comment[] = []
  let failed = false
  for (const c of comments) {
    if (isStop(c.body, identity, c.accounts)) continue
    const may = await writes(candidate.repo, { login: c.author, bot: c.bot === true || c.author === identity }, reads)
    if (may === undefined) failed = true
    else if (may) found.push(c)
  }
  return { found, failed }
}

/**
 * Whether anything has answered since `point`: a writer's reply or edit, or a person putting the
 * Igor in the holder field with no stop since. With `claims`, the claim of a run that nobody stopped
 * answers too, as it does a close: a cycle claims only what was answered, and `igor run --claim` works
 * the item because a person named it.
 */
async function answeredSince(
  candidate: Candidate, point: Point, self: Self, reads: Reads, claims: boolean,
): Promise<Found> {
  const { found, failed } = await replies(candidate, point.since, self.identity, reads)
  if (found.length > 0) return { answer: 'answered', at: found.at(-1)!.at }
  let edits: Edit[]
  try {
    edits = (await reads.editsSince(candidate, point.at)).filter((e) => isAfter(e.at, point.at))
  } catch {
    return { answer: 'unreadable' }
  }
  const holding = edits.filter((e) => e.label === self.holder)
  const started = handedOver(point.since, holding, self) ?? (claims ? claimed(point.since, holding, self) : undefined)
  if (started !== undefined) return { answer: 'answered', at: started.at }
  let unread = failed
  for (const e of [...edits].reverse()) {
    if (e.label === self.holder) continue
    const may = await writes(candidate.repo, { login: e.login ?? '', bot: e.bot === true }, reads)
    if (may === true) return { answer: 'answered', at: e.at }
    if (may === undefined) unread = true
  }
  return { answer: unread ? 'unreadable' : 'unanswered' }
}

const isPerson = (e: Edit): boolean => e.login !== undefined && e.bot !== true

/**
 * A person putting this Igor in the holder field, with neither a person taking it out nor anybody
 * saying stop since. `holding` is the holder field's changes that name this Igor, oldest first.
 */
function handedOver(since: readonly Comment[], holding: readonly Edit[], self: Self): Edit | undefined {
  const last = holding.filter(isPerson).at(-1)
  if (last?.added !== true) return undefined
  return since.some((c) => !(instant(c.at) < instant(last.at)) && isStop(c.body, self.identity, c.accounts)) ? undefined : last
}

/**
 * This Igor's last claim to start new work that nobody stopped, if there is one.
 *
 * The Igor's next comment tells how the run ended: a receipt means that it was stopped. Posting a
 * receipt can fail, so the run also counts as stopped where, before that next comment, somebody said
 * stop or took the Igor's label off. What comes after the next comment is about something else.
 *
 * Where a run's last comment could not be posted, a later stop about something else counts against the
 * run. The Igor then asks one question too many, which is better than working an item nobody answered.
 */
function claimed(since: readonly Comment[], holding: readonly Edit[], self: Self): Comment | undefined {
  return since.filter((claim, i) => {
    if (claim.author !== self.identity || !claim.body.includes(CLAIM_MARKER)) return false
    const place = since.findIndex((c, k) => k > i && c.author === self.identity)
    const next = since[place]
    if (next?.body.includes(RECEIPT_MARKER) === true) return false
    const removed = holding.some(
      (e) => e.added === false && e.login !== self.identity && !(instant(e.at) < instant(claim.at)) &&
        (next === undefined || !(instant(e.at) > instant(next.at))),
    )
    return !removed && !since.slice(i + 1, next === undefined ? undefined : place).some((c) => isStop(c.body, self.identity, c.accounts))
  }).at(-1)
}

/** What an item's deferral lets the Igor do. */
export interface Standing {
  /** `none` where nothing defers the item. */
  deferral: 'none' | Answer
  /** Why the item waits, where `deferral` is `unanswered`. */
  waits?: string
  /** When the answer was given, where `deferral` is `answered`. */
  answeredAt?: string
  /** The close to ask about: nothing has answered it and this Igor has not asked. */
  ask?: Close
}

/**
 * Whether the item is deferred for this role, and whether the Igor owes a question about a close.
 *
 * A verdict by which the role's triage turned the item down is lifted only by a later reply, and
 * counts for nothing once a newer close has come. Whether the Igor has asked, and whether
 * anybody replied, is read from the item and never from the record, which can be lost.
 */
export async function standingOf(
  candidate: Candidate, record: ItemRecord | undefined, self: Self, reads: Reads,
): Promise<Standing> {
  const close = closeOf(candidate, self)
  const entry = handoffIn(record)
  const stored = record?.declined?.[self.role]
  const verdict = stored !== undefined && covers(stored, close) ? stored : undefined
  if (close === undefined && entry === undefined && verdict === undefined) return { deferral: 'none' }

  let spoken: readonly Comment[]
  try {
    spoken = await reads.comments(candidate)
  } catch {
    return { deferral: 'unreadable' }
  }
  const handoff = entry === undefined ? undefined : atHandoff(entry, spoken)
  const closed = close === undefined ? undefined : atClose(close, spoken)

  let of: Found
  let waits: string
  if (verdict !== undefined) {
    const { found, failed } = await replies(candidate, afterVerdict(verdict, spoken), self.identity, reads)
    of = found.length > 0 ? { answer: 'answered', at: found.at(-1)!.at } : { answer: failed ? 'unreadable' : 'unanswered' }
    waits = 'turned down on an answer, and no comment has answered since'
  } else if (handoff !== undefined && (closed === undefined || instant(handoff.at) > instant(closed.at))) {
    of = await answeredSince(candidate, handoff, self, reads, false)
    waits = `handed back, unanswered: ${entry!.reason}`
  } else {
    of = await answeredSince(candidate, closed!, self, reads, true)
    waits = `its pull request ${close!.ref} was closed without being merged, and nothing has answered`
  }

  // Whether the close was answered is checked apart from the deferral, since the item can wait on a later handoff while its close is still
  // unanswered. The reads are shared, so the second check makes none. A verdict that covers the close
  // was given on an answer to it, which may be gone from the item by now.
  const owed =
    verdict === undefined && close !== undefined && !askedAbout(close, spoken, self.identity) &&
    (await answeredSince(candidate, closed!, self, reads, true)).answer === 'unanswered'
  return {
    deferral: of.answer, ...(of.answer === 'unanswered' ? { waits } : {}), ...(of.at === undefined ? {} : { answeredAt: of.at }),
    ...(owed ? { ask: close } : {}),
  }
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
  const posted = entry.handoff === undefined ? undefined : spoken.find((c) => c.link === entry.handoff)
  if (posted !== undefined && posted.author !== self.identity) return { deferral: 'none' }
  const handoff = atHandoff(entry, spoken)
  if (instant(handoff.at) <= instant(pull.createdAt)) return { deferral: 'none' }
  const { answer: deferral } = await answeredSince(candidate, handoff, self, reads, false)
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
  return (await answeredSince(candidate, atClose(close, spoken), self, reads, true)).answer
}

/**
 * The item's comments for a prompt, with the deferral and the replies to it marked. The deferral is
 * the later of the recorded handoff and the newest close of any Igor's pull request for the item. A
 * close has no comment of its own, so the question about it is marked, where one was posted.
 */
export async function threadOf(
  candidate: Candidate, entry: Deferral | undefined, comments: readonly Comment[], identity: string,
  reads: Pick<Reads, 'mayWrite'>,
): Promise<Thread> {
  const close = newestClose(anyIgorsAttempts(candidate))
  const handoff = entry === undefined ? undefined : atHandoff(entry, comments)
  const closed = close === undefined ? undefined : atClose(close, comments)
  const byHandoff = handoff !== undefined && (closed === undefined || instant(handoff.at) > instant(closed.at))
  const point = byHandoff ? handoff : closed
  if (point === undefined) return { comments, answers: [] }
  const marked = byHandoff ? entry!.handoff : point.since.find((c) => c.bot === true && isQuestion(c, close!))?.link
  const { found } = await replies(candidate, point.since, identity, reads)
  return { comments, answers: found, ...(marked === undefined ? {} : { handoff: marked }) }
}
