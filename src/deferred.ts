import { createHash } from 'node:crypto'
import type { Candidate, Comment } from './adapter.js'
import { announcedClaim, tookUp } from './claiming.js'
import type { Thread } from './comments.js'
import { readState, writeState } from './state.js'

/**
 * Why an Igor stays quiet on an item it would otherwise pick up: it handed the item back and
 * nothing has answered.
 *
 * A handoff releases the claim and leaves no pull request behind, so nothing downstream stops
 * the item returning — and the handoff comment itself lifts the item above the watermark,
 * which is what makes it return. The lane still admits it and the model gives the same verdict
 * on the same text, so the Igor re-claims and re-works it every poll interval, at full worker
 * cost, forever.
 *
 * A stop is not kept here. It is somebody else's message, sitting on the item and recognised
 * by `isStop`, so `dropStopped` reads it straight off the tracker before any claim. A handoff
 * is the Igor's own prose, which nothing could recognise without parsing it back — which is
 * why one of the two is a record and the other is not.
 */

export interface Deferral {
  /** The item's own fields as they stood, so an edit to any of them lifts the deferral. */
  fingerprint: string
  /** When it was handed back, which bounds the scan for a reply. */
  at: string
  reason: string
  /** The handoff comment's link, where the tracker gave one, by which a prompt marks it. */
  handoff?: string
}

/**
 * A role's triage having turned an item down on an answer. Triage was given the item's comments and
 * its fields as they then were. For that role, only a later comment or edit can reopen the item.
 */
export interface Declined {
  /** The item's fields and its `updatedAt`, as the cycle read them. */
  fingerprint: string
  updatedAt: string
  /** The last comment the cycle read. Absent where there was none. */
  last?: { link?: string; at: string }
  /** When the cycle began its reads. By it one can tell whether something that is no comment or edit, such as a pull request being closed, came later. */
  readAt: string
  /** When triage judged. */
  at: string
  /**
   * Set once something has answered this verdict. The item is then open to the role until triage
   * turns it down again. The answer has to be recorded, because it may have been an edit that a
   * later one undoes, and the item then looks as though nothing had answered.
   */
  answered?: true
}

/**
 * What is kept of one item: the handoff that deferred it, what each role's triage turned down since,
 * or both. A record without a handoff has none of the handoff's fields.
 */
export type ItemRecord = (Deferral | { [K in keyof Deferral]?: never }) & {
  /** By role name. A new handoff drops them all, by replacing the record. */
  declined?: Record<string, Declined>
}

export interface DeferralState {
  items: Record<string, ItemRecord>
}

/** The handoff an item's record holds, if it holds one. */
export function handoffIn(record: ItemRecord | undefined): Deferral | undefined {
  return record === undefined || record.at === undefined ? undefined : record
}

export const STATE_PATH = 'deferred.json'

/**
 * What an Igor with no state assumes, and why nothing is at stake in it.
 *
 * Everything here is a handoff, so losing the file costs one repeated handoff per item. It
 * cannot cost a re-claim of something a person stopped: that is read live off the tracker.
 */
export const NO_DEFERRALS: DeferralState = { items: {} }

const MAX_AGE_DAYS = 30
const MAX_ENTRIES = 500
const DAY = 24 * 60 * 60 * 1000

/**
 * Over the item's own fields and deliberately not its timestamp. The Igor's own handoff moves
 * `updatedAt`, which is the whole reason the item came back; a fingerprint including it would
 * match nothing and defer nothing.
 */
export function fingerprint(candidate: Candidate): string {
  const parts = [
    candidate.state,
    candidate.title,
    candidate.body,
    // Not the `igor:` labels. An Igor puts its own on as it claims an item and takes it off after, and
    // the release that takes it off can fail. None of that may pass for an edit that answers a handoff.
    candidate.labels.filter((l) => !candidate.holders.includes(l)).sort().join(','),
    [...candidate.assignees].sort().join(','),
  ]
  // The separator is written as an escape rather than a raw control character: a literal
  // NUL makes git treat this whole file as binary and hide it from every diff. It is part
  // of every fingerprint already stored, so changing it invalidates all of them.
  return createHash('sha256').update(parts.join('\0')).digest('hex').slice(0, 16)
}

/**
 * Pure. A handoff's deferral holds only while the item is unchanged, no comment has answered *and* the
 * Igor has not claimed the item for new work again.
 *
 * An unchanged item alone is not enough, because a handoff asks for a reply. Were a changed field the
 * only way back, the Igor would stay silent on exactly the items where a person supplied the missing
 * context in a comment.
 */
export function stillDeferred(
  entry: Deferral | undefined,
  candidate: Candidate,
  spoken: readonly Comment[],
  as: string,
): boolean {
  if (entry === undefined) return false
  if (entry.fingerprint !== fingerprint(candidate)) return false
  if (answersTo(entry, spoken, as).length > 0) return false
  // This Igor's own later claim for new work ends it too, unless its run was stopped. The claim of the
  // run that handed the item back must not, or the item would be worked again every cycle. That claim
  // comes before the handoff comment. Their order in the thread shows it and their times do not,
  // because `entry.at` is from this machine's clock and a comment's time from the tracker's. So
  // without a link to the handoff comment, no claim counts.
  if (entry.handoff === undefined) return true
  return !tookUp(spoken.slice(spoken.findIndex((c) => c.link === entry.handoff) + 1), as)
}

/**
 * Whether a comment can answer: its author is anyone but this Igor, and it is no claim message. Another
 * Igor's claim says that its own role may work on the item, and nothing about this one's.
 */
const mayAnswer = (comment: Comment, as: string): boolean =>
  comment.author !== as && announcedClaim(comment) === undefined

/**
 * Whether a comment that answers, or this Igor's own claim for new work, came after the comments that
 * a role's triage was given when it turned the item down. The claim counts because an Igor claims
 * such an item only once somebody answered or handed it over. `spoken` reaches back at least to the
 * last comment triage was given.
 *
 * By place in the thread, since two comments can share a second. Only where that last comment is
 * gone, or has no link, are times compared.
 */
export function answeredSince(verdict: Declined, spoken: readonly Comment[], as: string): boolean {
  const { last } = verdict
  const place = last?.link === undefined ? -1 : spoken.findIndex((c) => c.link === last.link)
  const after = last === undefined || place >= 0
    ? spoken.slice(place + 1)
    : spoken.filter((c) => Date.parse(c.at) > Date.parse(last.at))
  return after.some((c) => mayAnswer(c, as)) || tookUp(after, as)
}

/**
 * Which of `spoken` answer a deferral: every comment since it by anyone but this Igor, save the
 * handoff itself. Both the deferral gate and the marks in the prompts ask here, so they agree on
 * what an answer is.
 *
 * By time and not by place after the handoff comment. The Igor that handed the item back may post
 * once more before the deferral is recorded, to say that its label is still there. Another Igor
 * reading the thread must not take that note for an answer.
 */
export function answersTo(entry: Deferral, spoken: readonly Comment[], as: string): Comment[] {
  const since = Date.parse(entry.at)
  return spoken.filter(
    (c) =>
      mayAnswer(c, as) &&
      (entry.handoff === undefined || c.link !== entry.handoff) &&
      // A comment whose time cannot be read counts.
      !(Date.parse(c.at) < since),
  )
}

/** An item's comments for a prompt. They are marked by `entry`: which one is its handoff, and which answer that. */
export function threadFor(entry: Deferral | undefined, comments: readonly Comment[], as: string): Thread {
  if (entry === undefined) return { comments, answers: [] }
  return {
    comments,
    answers: answersTo(entry, comments, as),
    ...(entry.handoff === undefined ? {} : { handoff: entry.handoff }),
  }
}

/** When a record last changed: its handoff or its newest verdict, whichever is later. */
function lastChange(record: ItemRecord): number {
  const times = [record.at, ...Object.values(record.declined ?? {}).map((v) => v.at)]
  return Math.max(...times.map((at) => (at === undefined ? NaN : Date.parse(at))).filter((t) => !Number.isNaN(t)))
}

/** Newest kept. Age first, so a quiet Igor's record shrinks rather than only ever growing. */
export function prune(state: DeferralState, now: number = Date.now()): DeferralState {
  const floor = now - MAX_AGE_DAYS * DAY
  const kept = Object.entries(state.items)
    .map(([id, record]) => ({ id, record, changed: lastChange(record) }))
    .filter(({ changed }) => changed > floor)
    .sort((a, b) => b.changed - a.changed)
    .slice(0, MAX_ENTRIES)
  return { items: Object.fromEntries(kept.map(({ id, record }) => [id, record])) }
}

export function defer(
  state: DeferralState,
  candidate: Candidate,
  reason: string,
  now: number = Date.now(),
  handoff?: string,
): DeferralState {
  const entry: Deferral = {
    fingerprint: fingerprint(candidate), at: new Date(now).toISOString(), reason,
    ...(handoff === undefined ? {} : { handoff }),
  }
  return prune({ ...state, items: { ...state.items, [candidate.id]: entry } }, now)
}

export async function loadDeferrals(repo: string): Promise<DeferralState> {
  const stored = await readState<DeferralState>(repo, STATE_PATH).catch(() => undefined)
  if (stored?.items === undefined) return NO_DEFERRALS
  // Projected, not spread, so a key this no longer owns does not survive the next write.
  return { items: stored.items }
}

/** An item's own deferral, as recorded now. */
export async function deferralOf(repo: string, candidate: Candidate): Promise<Deferral | undefined> {
  return handoffIn((await loadDeferrals(repo)).items[candidate.id])
}

export async function saveDeferrals(repo: string, state: DeferralState): Promise<boolean> {
  return writeState(repo, STATE_PATH, state, 'Update deferred items')
}

/**
 * Which outcomes are about the item.
 *
 * Suppression follows from the item having produced the outcome, so a handoff carrying any
 * cure key is exempt: each key names a configuration, the next item meets it identically, and
 * no comment on this one would cure one. Money running out is the same case arriving without
 * a key. A handoff naming none is the item's, and an Igor would hand it back again on the
 * same text.
 *
 * Carrying a key rather than having been caused by it, because a refusal rides in the trace
 * of whatever the run went on to do and the two are indistinguishable from the item's side: a
 * worker the allowlist stopped and a worker refused something incidental both come back having
 * changed nothing. Read the other way round, one Igor misconfigured for an afternoon parks
 * every item it touched behind a cure nobody has been told to make.
 */
export function shouldDefer(outcome: string, kind?: string, cures: readonly string[] = []): boolean {
  return outcome === 'handed-off' && kind !== 'budget' && cures.length === 0
}

export async function noteHandoff(
  destination: string,
  candidate: Candidate,
  reason: string,
  handoff?: string,
  now: number = Date.now(),
): Promise<void> {
  const state = await loadDeferrals(destination)
  await saveDeferrals(destination, defer(state, candidate, reason, now, handoff))
}

/** A verdict to store on an item: a new one, or an earlier one now answered. */
export interface Judged {
  candidate: Candidate
  /** The item's record, as the cycle read it. */
  record: ItemRecord | undefined
  declined: Declined
}

/**
 * Stores one cycle's verdicts for `role`, a later one on the same item over an earlier one.
 *
 * They are added to the file as it stands now, not as the cycle read it. An item handed back again
 * since then is left alone: triage weighed an answer to its earlier handoff.
 */
export async function noteVerdicts(
  destination: string,
  role: string,
  judged: readonly Judged[],
  now: number = Date.now(),
): Promise<void> {
  if (judged.length === 0) return
  const items = { ...(await loadDeferrals(destination)).items }
  for (const { candidate, record, declined } of judged) {
    const stored = items[candidate.id]
    if (stored?.at !== undefined && stored.at !== record?.at) continue
    items[candidate.id] = { ...stored, declined: { ...stored?.declined, [role]: declined } }
  }
  await saveDeferrals(destination, prune({ items }, now))
}
