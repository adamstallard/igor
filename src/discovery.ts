import { createHash } from 'node:crypto'
import type { Candidate, Source, Tracker } from './adapter.js'
import { messageOf } from './failure.js'
import { readState, writeState } from './state.js'

/**
 * Stage one of triage, plus the watermark that bounds how often stage three runs.
 *
 * Measured on a busy repository: an open-issue query returns a thousand candidates, of which
 * five were updated in the last day. So the watermark is not an optimization — it is the
 * difference between a few model calls a day and a few hundred every cycle. Correctness still
 * never depends on it: losing it costs re-examination, never a duplicate claim.
 */

/**
 * How far into a source's items Igor has read. The time of the run is left out, because it would change
 * the state on every cycle, and `saveDiscoveryState` commits only where something changed. When the run happened is a property of the run,
 * and belongs in its record rather than in the cache.
 */
export interface Watermark {
  /** Most recent `updatedAt` seen from this source. */
  lastSeen: string
}

export interface DiscoveryState {
  watermarks: Record<string, Watermark>
  /**
   * The candidates each source's mark has passed although their triage call failed, as ids under
   * the same keys as the marks, in the order they began to be carried. The next cycle offers them
   * to triage again.
   *
   * The ids are stored in the same file as the marks, so that one write saves both. With two files,
   * a cycle that wrote the marks and then failed would lose the candidates they had passed.
   */
  carried?: Record<string, readonly string[]>
}

/**
 * How many candidates a source carries before the longest carried is given up.
 *
 * A failed call is usually the provider's fault and succeeds next cycle, so a carried candidate
 * normally clears in the next cycle. The bound is for an item whose own content makes every call about it
 * fail. Such an item never clears, and it keeps using triage calls, of which a cycle has few
 * (`limit`, 10 unless the caller says otherwise). So the bound is small.
 *
 * Provisional. No triage call has yet been seen to fail the same way every time, so nothing
 * measured says how many such items a source collects.
 */
export const MAX_CARRIED = 3

/**
 * The most of a cycle's triage calls that go to carried candidates, as a share of its cap. Where the
 * cap is one call, a carried candidate gets it only if no new candidate wants it.
 *
 * Carried candidates are the oldest a cycle is offered, and triage takes the oldest first. Each
 * source may carry `MAX_CARRIED` of them, so without this limit a role with four sources could spend
 * all ten calls on items that fail every time. Half leaves new work at least as many calls.
 *
 * Provisional, for the reason `MAX_CARRIED` is.
 */
export const CARRIED_SHARE = 0.5

export const STATE_PATH = 'discovery.json'

/** Stable across runs and independent of declaration order, so a reordered config keeps its place. */
export function sourceKey(source: Source): string {
  const digest = createHash('sha256').update(source.query).digest('hex').slice(0, 8)
  return `${source.tracker}:${source.repo}:${digest}`
}

/**
 * How much history a source considers on its very first run.
 *
 * Without a bound, an Igor pointed at an established repository wakes up facing its entire
 * backlog — a thousand candidates, a few hundred surviving predicates, all triaged at once and
 * any of them claimable. That is both a cost spike and, worse, an Igor appearing to lay claim
 * to years of open work in its first minute. A first run therefore looks back a short way and
 * sets the watermark; the backlog is something a person can deliberately hand it later.
 */
export const COLD_START_DAYS = 7

const DAY = 24 * 60 * 60 * 1000

/**
 * Timestamps are compared as instants, never as strings. GitHub returns `...T00:00:00Z` while
 * anything generated here carries milliseconds, and lexicographically `.000Z` sorts before `Z` —
 * so string comparison would call an item fresh purely because of how its timestamp was
 * spelled. An unparseable timestamp sorts oldest, which re-examines rather than skips.
 */
function instant(iso: string): number {
  const t = Date.parse(iso)
  return Number.isNaN(t) ? -Infinity : t
}

/**
 * Pure, so the watermark's behaviour is testable without a tracker: given what a search
 * returned and what was seen last time, what still deserves triage?
 */
export function freshCandidates(
  candidates: readonly Candidate[],
  watermark: Watermark | undefined,
  now: number = Date.now(),
  coldStartDays: number = COLD_START_DAYS,
): Candidate[] {
  const floor =
    watermark === undefined ? now - coldStartDays * DAY : instant(watermark.lastSeen)
  return candidates.filter((c) => instant(c.updatedAt) > floor)
}

/** The high-water mark to record, which is the newest thing seen — not the time of the run. */
export function nextWatermark(
  candidates: readonly Candidate[],
  previous: Watermark | undefined,
  now: number = Date.now(),
): Watermark {
  let lastSeen = previous?.lastSeen ?? new Date(now - COLD_START_DAYS * DAY).toISOString()
  for (const c of candidates) if (instant(c.updatedAt) > instant(lastSeen)) lastSeen = c.updatedAt
  return { lastSeen }
}

export interface SourceResult {
  source: Source
  key: string
  /** Everything the query returned, before the watermark, so no caller re-runs the search. */
  candidates: Candidate[]
  returned: number
  /** What the watermark let through, and what triage will therefore consider. */
  fresh: Candidate[]
  watermark: Watermark
  /** The ids this source was carrying when the cycle began, whether or not the query returned them. */
  carrying: readonly string[]
  /** More may match the query than it returned, so an item missing from `candidates` may still match. */
  cutOff: boolean
  coldStart: boolean
  at: string
}

export async function discoverSource(
  tracker: Tracker,
  source: Source,
  state: DiscoveryState,
  now: number = Date.now(),
): Promise<SourceResult> {
  const key = sourceKey(source)
  const previous = state.watermarks[key]
  let cutOff = false
  const candidates = await tracker.search(source, () => {
    cutOff = true
  })
  return {
    source,
    key,
    candidates,
    returned: candidates.length,
    fresh: freshCandidates(candidates, previous, now),
    watermark: nextWatermark(candidates, previous, now),
    carrying: state.carried?.[key] ?? [],
    cutOff,
    coldStart: previous === undefined,
    at: new Date(now).toISOString(),
  }
}

/**
 * Runs every source a role declares. Sources are independent, so one tracker being down does
 * not cost the others their cycle — a failure is reported and the source's watermark is left
 * where it was, so nothing is skipped as a result.
 */
export async function discover(
  trackers: Record<string, Tracker>,
  sources: readonly Source[],
  state: DiscoveryState,
  now: number = Date.now(),
): Promise<{ results: SourceResult[]; failures: { source: Source; error: Error }[] }> {
  const results: SourceResult[] = []
  const failures: { source: Source; error: Error }[] = []

  for (const source of sources) {
    const tracker = trackers[source.tracker]
    if (tracker === undefined) {
      failures.push({ source, error: new Error(`no adapter for tracker "${source.tracker}"`) })
      continue
    }
    try {
      results.push(await discoverSource(tracker, source, state, now))
    } catch (error) {
      failures.push({ source, error: error instanceof Error ? error : new Error(messageOf(error), { cause: error }) })
    }
  }
  return { results, failures }
}

/**
 * Pulls each source's mark back below the oldest item nobody managed to look at.
 *
 * Not the same as refusing to move it. Everything older than that item was considered, and
 * making the next cycle reconsider it would cost the model call again for the same answer —
 * while letting the mark pass the item nothing looked at would drop it from the pool, since
 * nothing is going to touch it and make it fresh again.
 */
export function heldBelow(
  results: readonly SourceResult[],
  unexamined: ReadonlySet<string>,
): SourceResult[] {
  if (unexamined.size === 0) return [...results]
  return results.map((result) => {
    let oldest: number | undefined
    for (const candidate of result.candidates) {
      if (!unexamined.has(candidate.id)) continue
      const at = instant(candidate.updatedAt)
      if (oldest === undefined || at < oldest) oldest = at
    }
    if (oldest === undefined || !Number.isFinite(oldest)) return result
    if (instant(result.watermark.lastSeen) < oldest) return result
    return { ...result, watermark: { lastSeen: new Date(oldest - 1).toISOString() } }
  })
}

/** Folds results into the state to persist. Unchanged sources keep their previous entry. */
export function advance(state: DiscoveryState, results: readonly SourceResult[]): DiscoveryState {
  const watermarks = { ...state.watermarks }
  for (const result of results) watermarks[result.key] = result.watermark
  return { ...state, watermarks }
}

/** What became of the candidates a cycle offered, as ids. A candidate is in at most one of the last three. */
export interface Outcomes {
  /**
   * Either skipped only until time passes or the tracker answers, or approved by triage and not
   * taken by the code that works the cycle's items.
   */
  waiting: ReadonlySet<string>
  /**
   * Claimed, turned down by the tracker when claimed, skipped by triage, or skipped before triage for a reason that only a
   * change to the item can end, such as being closed.
   */
  finished: ReadonlySet<string>
  /** Triage gave a verdict, whichever it was. */
  decided: ReadonlySet<string>
  /** A triage call was made and failed. */
  failed: ReadonlySet<string>
  /** Reached the model stage, and no call was made. */
  unasked: ReadonlySet<string>
}

/** One source at the end of a cycle: where its mark goes, and which ids it starts and stops carrying. */
export interface SettledSource {
  result: SourceResult
  /** Oldest `updatedAt` first, which is the order the bound gives them up in. */
  starting: string[]
  stopping: ReadonlySet<string>
}

/**
 * Decides a source's mark and its carried candidates together, because each depends on the other:
 * a failed candidate is carried exactly where the mark passes it.
 *
 * - **Waiting and unasked** candidates hold the mark, since nothing else would bring them back. An
 *   unasked one updated at the same instant as a decided one does not, and is dropped until its item
 *   changes: a mark below both would triage the decided one again every cycle.
 * - **Failed** ones hold it only where they are newer than every decided one. Then the whole tail
 *   failed, as in a provider outage, which can fail more candidates than may be carried.
 * - **Carried** ones never hold it, whatever happened to them. The mark has already passed them, and
 *   moving it back below them would triage again everything decided since.
 *
 * `state` is the file as it stands when the cycle saves, and it alone says what is carried. It can
 * differ from what the cycle read at its start, because that read got no answer or because another
 * process has saved since. An item this cycle read as carried may then be missing from the file. Where
 * the file's mark is below the item's `updatedAt`, the other process decided about an older version,
 * so the item counts as new here: if it did not, nothing would triage the current version.
 */
export function settleSource(result: SourceResult, outcomes: Outcomes, state: DiscoveryState): SettledSource {
  const carrying = new Set(state.carried?.[result.key])
  const passed = instant(state.watermarks[result.key]?.lastSeen ?? '')
  const decided = new Set(result.candidates.filter((c) => outcomes.decided.has(c.id)).map((c) => instant(c.updatedAt)))
  const newestDecided = Math.max(-Infinity, ...decided)
  const read = new Set(result.fresh.map((c) => c.id))
  const passable = result.candidates.filter((c) =>
    !carrying.has(c.id) &&
    (read.has(c.id) || (result.carrying.includes(c.id) && !(instant(c.updatedAt) <= passed))))
  const holds = (c: Candidate): boolean =>
    outcomes.waiting.has(c.id) ||
    (outcomes.unasked.has(c.id) && !decided.has(instant(c.updatedAt))) ||
    (outcomes.failed.has(c.id) && instant(c.updatedAt) > newestDecided)
  const [settled = result] = heldBelow([result], new Set(passable.filter(holds).map((c) => c.id)))

  const mark = instant(settled.watermark.lastSeen)
  const starting = passable
    .filter((c) => outcomes.failed.has(c.id) && instant(c.updatedAt) <= mark)
    .sort((a, b) => instant(a.updatedAt) - instant(b.updatedAt))
    .map((c) => c.id)
  const returned = new Set(result.candidates.map((c) => c.id))
  // An item missing from the result stops being carried only if this cycle read it as carried. If
  // another process added it later, the search may have run before the item matched the query.
  const gone = result.cutOff ? [] : result.carrying.filter((id) => !returned.has(id))
  return { result: settled, starting, stopping: new Set([...outcomes.finished, ...gone]) }
}

/**
 * A candidate dropped because its source carried too many, whose `updatedAt` the mark has passed, and
 * the key of that source.
 */
export interface ShedCandidate {
  item: string
  source: string
}

/**
 * Folds settled sources into the state to persist, and names what the bound shed. The ids are
 * changed on the state as it stands rather than replaced with what the cycle read, so one that
 * another process began to carry meanwhile is kept.
 */
export function settleState(
  state: DiscoveryState,
  settled: readonly SettledSource[],
): { state: DiscoveryState; shed: ShedCandidate[] } {
  const shed: ShedCandidate[] = []
  const lists: Record<string, readonly string[]> = { ...state.carried }
  for (const { result, starting, stopping } of settled) {
    const kept = (lists[result.key] ?? []).filter((id) => !stopping.has(id))
    // A tracker can return one item twice, on two pages, and it takes one place.
    const next = [...new Set([...kept, ...starting])]
    const over = Math.max(0, next.length - MAX_CARRIED)
    // A dropped candidate whose item was edited can be newer than the mark. The next cycle offers it
    // without its being carried, so it is not reported as lost.
    const mark = instant(result.watermark.lastSeen)
    const above = new Set(result.candidates.filter((c) => instant(c.updatedAt) > mark).map((c) => c.id))
    for (const item of next.slice(0, over)) {
      if (!above.has(item)) shed.push({ item, source: result.key })
    }
    lists[result.key] = next.slice(over)
  }
  const { carried: _replaced, ...marks } = advance(state, settled.map((s) => s.result))
  const carried = Object.fromEntries(Object.entries(lists).filter(([, ids]) => ids.length > 0))
  return { state: { ...marks, ...(Object.keys(carried).length === 0 ? {} : { carried }) }, shed }
}

export const EMPTY_STATE: DiscoveryState = { watermarks: {} }

/**
 * Absent state is a cold start, not an error — the branch may not exist yet, or may be gone.
 *
 * Pass `refuse` to throw where GitHub gave no answer about the file. The file holds every role's marks and
 * carried candidates, so a caller that will write it back must not take an outage for an empty file.
 */
export async function loadDiscoveryState(
  repo: string,
  unanswered: 'absent' | 'refuse' = 'absent',
): Promise<DiscoveryState> {
  const stored = await readState<DiscoveryState>(repo, STATE_PATH, undefined, unanswered)
  return stored?.watermarks === undefined ? EMPTY_STATE : stored
}

/**
 * Returns whether anything was actually written. Most cycles change nothing, and committing
 * regardless would fill the branch with empty commits.
 */
export async function saveDiscoveryState(repo: string, state: DiscoveryState): Promise<boolean> {
  return writeState(repo, STATE_PATH, state, 'Update discovery watermarks')
}
