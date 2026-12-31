import type { Candidate } from './adapter.js'
import { readState, StateError, UnreadError, updateState } from './state.js'

/**
 * Why an Igor stays quiet on an item it would otherwise pick up: it handed the item back and
 * nothing has answered.
 *
 * A handoff releases the claim and leaves no pull request behind, so nothing downstream stops
 * the item returning — and the handoff comment itself lifts the item above the watermark,
 * which is what makes it return. The lane still admits it and the model gives the same verdict
 * on the same text, so without this record the Igor would claim and work it again every poll
 * interval, at full worker cost, forever.
 *
 * A stop is not kept here. It is somebody else's message, sitting on the item and recognised
 * by `isStop`, so `dropStopped` reads it straight off the tracker before any claim. A handoff
 * is the Igor's own prose, which nothing could recognise without parsing it back — which is
 * why one of the two is a record and the other is not. A pull request of the Igor's that was closed
 * without being merged defers its item too, and shows on the item, so it is not kept here either.
 * `standingOf` says whether something answered.
 */

export interface Deferral {
  /** When it was handed back, which bounds the scan for a reply. */
  at: string
  reason: string
  /** The handoff comment's link, where the tracker gave one, by which a prompt marks it. */
  handoff?: string
}

/**
 * A role's triage having turned an item down on an answer. For that role, only a later comment that
 * answers sends the item to triage again, and an edit does not: it doesn't say to go ahead, and
 * triage would weigh the same answer again.
 */
export interface Declined {
  /** The last comment the cycle read. Absent where there was none. */
  last?: { link?: string; at: string }
  /** When the Igor's pull request for the item was last closed without being merged, by the tracker's clock, as the cycle read it. Absent where the cycle read no such close. */
  closedAt?: string
  /** When triage judged. */
  at: string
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

/** The item's id in lower case, since a person may type a repository's name with other capitals to `igor run --claim`. */
const keyOf = (candidate: Candidate): string => candidate.id.toLowerCase()

export const recordOf = (state: DeferralState, candidate: Candidate): ItemRecord | undefined => state.items[keyOf(candidate)]

/** The handoff an item's record holds, if it holds one. */
export function handoffIn(record: ItemRecord | undefined): Deferral | undefined {
  return record === undefined || record.at === undefined ? undefined : record
}

export const STATE_PATH = 'deferred.json'

/**
 * What an Igor with no state assumes, and why losing the state costs little.
 *
 * Losing the file costs one repeated handoff, or one triage call for each role, per item. It
 * cannot cost a re-claim of something a person stopped: that is read live off the tracker.
 */
export const NO_DEFERRALS: DeferralState = { items: {} }

const MAX_ENTRIES = 500

/** When a record last changed: its handoff or its newest verdict, whichever is later. */
function lastChange(record: ItemRecord): number {
  const times = [record.at, ...Object.values(record.declined ?? {}).map((v) => v.at)]
  return Math.max(...times.map((at) => (at === undefined ? NaN : Date.parse(at))).filter((t) => !Number.isNaN(t)))
}

/**
 * Drops the records that changed longest ago, past `MAX_ENTRIES`. Only this cap bounds the file. No
 * record is dropped for its age: its item waits for an answer, however long that takes.
 */
export function prune(state: DeferralState): DeferralState {
  const kept = Object.entries(state.items)
    .map(([id, record]) => ({ id, record, changed: lastChange(record) }))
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
    at: new Date(now).toISOString(), reason,
    ...(handoff === undefined ? {} : { handoff }),
  }
  return prune({ ...state, items: { ...state.items, [keyOf(candidate)]: entry } })
}

/**
 * The record. It is empty where the file does not exist, or holds no JSON and so no deferral that can be
 * read. Throws where GitHub gives no answer to the request for the file, since the file may be whole: a
 * cycle that took that for an empty record would work every handed-back item again.
 */
export async function loadDeferrals(repo: string): Promise<DeferralState> {
  const stored = await readState<DeferralState>(repo, STATE_PATH, undefined, 'throw').catch((error: unknown) => { throw unreadable(error) })
  return recordIn(stored)
}

const unreadable = (error: unknown): StateError =>
  new StateError(`the record of deferrals could not be read: ${error instanceof Error ? error.message : String(error)}`)

/** The record in what the file holds. Only `items` is taken, so the next write drops any other key the file has. */
const recordIn = (stored: DeferralState | undefined): DeferralState =>
  stored?.items === undefined ? NO_DEFERRALS : { items: stored.items }

/**
 * One item's deferral, by which the prompt of the item's run marks the handoff comment and the replies
 * that answer it. Reads the record at the call. Returns nothing where the record holds no handoff for the
 * item, and also where it cannot be read, though the item may be deferred: the prompt then has no marks,
 * and the run goes ahead, because a cycle that did read the record, or a person, has already chosen the item.
 */
export async function deferralOf(repo: string, candidate: Candidate): Promise<Deferral | undefined> {
  return handoffIn(recordOf(await loadDeferrals(repo).catch(() => NO_DEFERRALS), candidate))
}

/**
 * Saves the record by applying `change` to what the file holds at the save. Saving a changed copy of an
 * earlier read would erase what another role's process has saved since.
 */
async function updateDeferrals(repo: string, change: (state: DeferralState) => DeferralState): Promise<void> {
  await updateState<DeferralState>(repo, STATE_PATH, (stored) => change(recordIn(stored)), 'Update deferred items')
    .catch((error: unknown) => { throw error instanceof UnreadError ? unreadable(error) : error })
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
  await updateDeferrals(destination, (state) => defer(state, candidate, reason, now, handoff))
}

/** A verdict to store on an item. */
export interface Judged {
  candidate: Candidate
  /** The item's record, as the cycle read it. */
  record: ItemRecord | undefined
  declined: Declined
}

/**
 * Stores one cycle's verdicts for `role`.
 *
 * They are added to the file as it stands at the save, not as the cycle read it. An item handed back
 * since the cycle's read gets no verdict, because triage judged it before that handoff.
 */
export async function noteVerdicts(
  destination: string,
  role: string,
  judged: readonly Judged[],
): Promise<void> {
  if (judged.length === 0) return
  await updateDeferrals(destination, (state) => {
    const items = { ...state.items }
    for (const { candidate, record, declined } of judged) {
      const key = keyOf(candidate)
      const stored = items[key]
      if (stored?.at !== undefined && stored.at !== record?.at) continue
      items[key] = { ...stored, declined: { ...stored?.declined, [role]: declined } }
    }
    return prune({ items })
  })
}
