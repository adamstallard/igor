import { createHash } from 'node:crypto'
import type { Candidate, Source, Tracker } from './adapter.js'
import { messageOf } from './failure.js'
import { GhError } from './gh.js'
import { redact, storedForm, stringifyRedacted } from './redact.js'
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
 * How far into a source's items Igor has read. The time of the run is left out, because it differs every
 * cycle, and a state that differs is committed: every cycle would add a commit. When the run happened
 * belongs in the run's record.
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

/**
 * Stable across runs and independent of declaration order, so a reordered config keeps its place.
 *
 * Redacted, because `writeState` redacts every key it writes: a repository name that holds a
 * registered value is stored redacted, and a lookup under the name as written would miss it,
 * so every cycle would start cold.
 */
export function sourceKey(source: Source): string {
  const digest = createHash('sha256').update(source.query).digest('hex').slice(0, 8)
  return redact(`${source.tracker}:${source.repo}:${digest}`)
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
  /**
   * Every item the query returned, whether or not the watermark lets it through, so no caller re-runs
   * the search. Each is here once, as the copy `latestVersions` chose from all the cycle's reads.
   * Sources that returned the same item hold the same object, which can be a later version than this
   * source's own search returned.
   */
  candidates: Candidate[]
  /** The ids of the items that `candidates` holds at a later version than this source's own search returned. */
  updatedSince: ReadonlySet<string>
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

/** What one source's search returned, before one copy of each item is chosen. */
interface Searched {
  source: Source
  returned: readonly Candidate[]
  cutOff: boolean
}

/**
 * Returns `later`, a newer copy of an item. If that copy says `unknown` for whether its pull request merges, the
 * answer from `earlier` is put in its place.
 *
 * GitHub answers `unknown` while it works out again whether a pull request merges, for example after a push to
 * the base branch. Without this, the cycle would forget a conflict that it read a moment before. The earlier
 * answer is used only for the same pull request with the same branch and base, since it was about those two.
 */
function keepingMergeability(later: Candidate, earlier: Candidate | undefined): Candidate {
  const work = later.inFlight
  const before = earlier?.inFlight
  if (work?.mergeable !== 'unknown' || before === undefined) return later
  const same = before.ref === work.ref && before.branch === work.branch && before.base === work.base
  return same ? { ...later, inFlight: { ...work, mergeable: before.mergeable } } : later
}

/**
 * The latest version of each item in `candidates`, which are in the order they were read. For the
 * call in `discover` that is everything the cycle read, and the whole cycle uses the copies it returns.
 *
 * A cycle can read an item more than once: a search reads its pages one after another, an item can match
 * two of a role's queries, and the search for items handed to the Igor can return it too. An edit between
 * two reads leaves two versions. Of two copies with the same `updatedAt` the one read later is kept. They
 * can differ: two edits can fall in one second, and `updatedAt` does not change when GitHub works out
 * whether an item's pull request merges.
 */
function latestVersions(candidates: readonly Candidate[]): Map<string, Candidate> {
  const latest = new Map<string, Candidate>()
  for (const c of candidates) {
    const other = latest.get(c.id)
    if (other === undefined || instant(c.updatedAt) >= instant(other.updatedAt)) {
      latest.set(c.id, keepingMergeability(c, other))
    }
  }
  return latest
}

/**
 * Replaces each carried id from a role's file with the id that the tracker gave the same candidate. The file
 * holds ids after credential redaction, which can have changed them, so an id from the file may not equal
 * the candidate's own. An id that belongs to none of `candidates` is returned as it is.
 */
function asReturned(carried: readonly string[], candidates: readonly Candidate[]): readonly string[] {
  if (carried.length === 0) return carried
  const named = new Map(candidates.map((c) => [storedForm(c.id), c.id]))
  return carried.map((id) => named.get(id) ?? id)
}

function resultOf(
  { source, returned, cutOff }: Searched,
  latest: ReadonlyMap<string, Candidate>,
  state: DiscoveryState,
  now: number,
): SourceResult {
  const key = sourceKey(source)
  const previous = state.watermarks[key]
  const own = latestVersions(returned)
  const candidates = [...own].map(([id, c]) => latest.get(id) ?? c)
  return {
    source,
    key,
    candidates,
    updatedSince: new Set(
      [...own].filter(([id, c]) => instant(latest.get(id)?.updatedAt ?? '') > instant(c.updatedAt)).map(([id]) => id)),
    returned: returned.length,
    fresh: freshCandidates(candidates, previous, now),
    // From the versions this search returned, not from `candidates`. A later version there comes from another
    // read. It would move the mark past any item edited after this search and before that read, although this
    // source has not returned that item's new version.
    watermark: nextWatermark(returned, previous, now),
    carrying: asReturned(state.carried?.[key] ?? [], candidates),
    cutOff,
    coldStart: previous === undefined,
    at: new Date(now).toISOString(),
  }
}

/**
 * Runs every source a role declares. Sources are independent, so one tracker being down does
 * not cost the others their cycle — a failure is reported and the source's watermark is left
 * where it was, so nothing is skipped as a result.
 *
 * `alsoRead` reads more items once every source has run. `latestVersions` then chooses one copy of
 * each item from what the sources and `alsoRead` returned. `also` holds the items `alsoRead` returned, each
 * as the copy chosen.
 */
export async function discover(
  trackers: Record<string, Tracker>,
  sources: readonly Source[],
  state: DiscoveryState,
  now: number = Date.now(),
  alsoRead: () => Promise<readonly Candidate[]> = async () => [],
): Promise<{ results: SourceResult[]; failures: { source: Source; error: Error }[]; also: Candidate[] }> {
  const searches: Searched[] = []
  const failures: { source: Source; error: Error }[] = []

  for (const source of sources) {
    const tracker = trackers[source.tracker]
    if (tracker === undefined) {
      failures.push({ source, error: new Error(`no adapter for tracker "${source.tracker}"`) })
      continue
    }
    let cutOff = false
    try {
      const returned = await tracker.search(source, () => {
        cutOff = true
      })
      searches.push({ source, returned, cutOff })
    } catch (error) {
      failures.push({ source, error: error instanceof Error ? error : new Error(messageOf(error), { cause: error }) })
    }
  }
  const others = await alsoRead()
  const latest = latestVersions([...searches.flatMap((s) => s.returned), ...others])
  return {
    results: searches.map((s) => resultOf(s, latest, state, now)),
    failures,
    also: others.map((c) => latest.get(c.id) ?? c),
  }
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

/** What became of the candidates a cycle offered, by id. A candidate is in at most one of the last three. */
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

/** A candidate that is no longer carried, because its source had more than `MAX_CARRIED`, and that the mark has passed. */
export interface ShedCandidate {
  /** The candidate's id. */
  item: string
  /** The source's key. */
  source: string
}

/**
 * Works out the state file after a cycle, and which candidates `MAX_CARRIED` made it stop carrying.
 *
 * `file` is the content the role's file has when the cycle saves. It can differ from what the cycle read
 * at its start, because another process of the role may have saved since, even where that first read found
 * no file or one that was not valid JSON. So the marks and the carried ids are taken from `file`, and only
 * the cycle's own changes are made to them. This does no I/O, so that a save can call it again where
 * another process wrote the file first.
 */
export function settle(
  file: DiscoveryState,
  results: readonly SourceResult[],
  outcomes: Outcomes,
): { state: DiscoveryState; shed: ShedCandidate[] } {
  // A source's key contains its repository's name, redacted. `result.key` was made when the cycle searched,
  // and Igor can read a secret after that, such as a seat's token. If the repository's name contains
  // that secret, the file's key is redacted and `result.key` is not, so the key is made again here.
  const settled = results.map((result) =>
    settleSource(file, { ...result, key: sourceKey(result.source) }, outcomes))
  const { carried: _replaced, ...marks } = advance(file, settled.map((s) => s.result))
  const lists = { ...file.carried, ...Object.fromEntries(settled.map((s) => [s.result.key, s.carried])) }
  const carried = Object.fromEntries(Object.entries(lists).filter(([, ids]) => ids.length > 0))
  return {
    state: { ...marks, ...(Object.keys(carried).length === 0 ? {} : { carried }) },
    shed: settled.flatMap((s) => s.shed),
  }
}

/**
 * Decides one source's mark and its carried candidates together, because each depends on the other:
 * a failed candidate is carried exactly where the mark passes it.
 *
 * - **Waiting and unasked** candidates hold the mark, since nothing else would bring them back. The
 *   exception is an unasked one updated at the same instant as a decided one. It is dropped until its
 *   item changes, because a mark below both would triage the decided one again every cycle.
 * - **Failed** ones hold it only where they are newer than every decided one. That is what a provider
 *   outage looks like, and it can fail more candidates than may be carried, so carrying them would lose some.
 * - **Missed** ones, which the cycle did not offer although the file's mark has not passed them, hold it.
 * - **Carried** ones never hold it, whatever happened to them. The mark has already passed them, and
 *   moving it back below them would triage again everything decided since.
 */
function settleSource(
  file: DiscoveryState,
  result: SourceResult,
  outcomes: Outcomes,
): { result: SourceResult; carried: string[]; shed: ShedCandidate[] } {
  const listed = asReturned(file.carried?.[result.key] ?? [], result.candidates)
  const passed = instant(file.watermarks[result.key]?.lastSeen ?? '')
  const fresh = new Set(result.fresh.map((c) => c.id))
  // The candidates that may hold the mark or start being carried. One that this cycle read as carried
  // can be missing from the file, because another process decided about it. If the candidate's
  // `updatedAt` is after the file's mark, that process decided about an older version. The candidate is
  // then included, since otherwise nothing would triage its current version.
  const open = result.candidates.filter((c) =>
    !listed.includes(c.id) &&
    (fresh.has(c.id) || (result.carrying.includes(c.id) && !(instant(c.updatedAt) <= passed))))

  // A cycle that found no file when it began, or one that was not valid JSON, ran as a first run, which
  // offers only what was updated in the last `COLD_START_DAYS`. Another process may have written the file
  // since, with a mark from before those days. `missed` is then the items that are newer than that mark
  // and too old for the first run to have offered.
  const missed = result.coldStart && file.watermarks[result.key] !== undefined
    ? result.candidates.filter((c) => !listed.includes(c.id) && !fresh.has(c.id) && instant(c.updatedAt) > passed)
    : []

  // The `updatedAt` of each item that got a verdict. An item in `updatedSince` is left out: its version is
  // usually above this source's mark, so the next cycle asks about it again anyway, and counting it here would
  // let the mark pass candidates that nobody decided about.
  const decided = new Set(result.candidates
    .filter((c) => outcomes.decided.has(c.id) && !result.updatedSince.has(c.id))
    .map((c) => instant(c.updatedAt)))
  const newestDecided = Math.max(-Infinity, ...decided)
  const holds = (c: Candidate): boolean =>
    outcomes.waiting.has(c.id) ||
    (outcomes.unasked.has(c.id) && !decided.has(instant(c.updatedAt))) ||
    (outcomes.failed.has(c.id) && instant(c.updatedAt) > newestDecided)
  const [settled = result] = heldBelow([result], new Set([...open.filter(holds), ...missed].map((c) => c.id)))
  const mark = instant(settled.watermark.lastSeen)

  // An item missing from the result stops being carried only if this cycle read it as carried. If
  // another process added it later, the search may have run before the item matched the query.
  const returned = new Set(result.candidates.map((c) => c.id))
  const gone = new Set(result.cutOff ? [] : result.carrying.filter((id) => !returned.has(id)))
  const starting = open
    .filter((c) => outcomes.failed.has(c.id) && instant(c.updatedAt) <= mark)
    .sort((a, b) => instant(a.updatedAt) - instant(b.updatedAt))
  const carried = [
    ...listed.filter((id) => !outcomes.finished.has(id) && !gone.has(id)),
    ...starting.map((c) => c.id),
  ]
  const over = carried.splice(0, Math.max(0, carried.length - MAX_CARRIED))
  // A candidate whose item was edited can be newer than the mark. The next cycle then offers it as new,
  // so it is not lost and is left out of `shed`.
  const above = new Set(result.candidates.filter((c) => instant(c.updatedAt) > mark).map((c) => c.id))
  return {
    result: settled,
    carried,
    shed: over.filter((id) => !above.has(id)).map((item) => ({ item, source: result.key })),
  }
}

export const EMPTY_STATE: DiscoveryState = { watermarks: {} }

const stateOf = (stored: DiscoveryState | undefined): DiscoveryState =>
  stored?.watermarks === undefined ? EMPTY_STATE : stored

/**
 * The path of the file that holds a role's marks and carried candidates. The role's name is percent-encoded
 * because the path goes into a request's URL, where a `?` or a `#` in the name would end the path. GitHub
 * decodes it, so on the branch the file is named with the role's name as it is.
 */
const pathOf = (role: string): string => `discovery/${encodeURIComponent(role)}.json`

/**
 * What the role's file holds. A file that does not exist, or that is not valid JSON, counts as empty, and a
 * cycle that finds it so is a first run. Throws where the file could not be read for any other reason.
 */
export async function loadDiscoveryState(repo: string, role: string): Promise<DiscoveryState> {
  return stateOf(await readState<DiscoveryState>(repo, pathOf(role), undefined, 'refuse'))
}

/** How many times a save is tried before it gives up, where other processes keep writing first. */
const SAVE_TRIES = 5

/**
 * The statuses of a write that another process got ahead of: 422 where that process created the file,
 * and otherwise 409.
 */
const OVERTAKEN: readonly (number | undefined)[] = [409, 422]

/**
 * Replaces the role's file with what `change` makes of its content, and returns what `change` returned.
 *
 * Another process of the role, such as `igor run` beside `igor serve`, may save at any moment. So where
 * one writes the file after this read it, nothing is overwritten: `change` is called again, on the
 * content that process wrote. If that happens in each of `SAVE_TRIES` tries, this throws.
 *
 * Throws too where the file could not be read. Taking that for an empty file would lose the role's marks.
 */
export async function updateDiscoveryState<T extends { state: DiscoveryState }>(
  repo: string,
  role: string,
  change: (file: DiscoveryState) => T,
): Promise<T> {
  const path = pathOf(role)
  for (let tries = 1; ; tries += 1) {
    const content = await readState<DiscoveryState>(repo, path, undefined, 'refuse')
    const changed = change(stateOf(content))
    try {
      await writeState(repo, path, changed.state, 'Update discovery watermarks', undefined, { content })
      return changed
    } catch (error) {
      const overtaken = error instanceof GhError && OVERTAKEN.includes(error.status)
      if (overtaken && tries < SAVE_TRIES) continue
      // An error does not prove that nothing was written: GitHub's answer can be lost after it made the
      // write. So the file is read back, and the write landed if the file holds the new state as `writeState`
      // stores it, redacted. The caller needs `changed` then, because the file does not say which carried
      // candidates were given up.
      if (!overtaken && JSON.stringify(await readState(repo, path)) === stringifyRedacted(changed.state)) return changed
      throw error
    }
  }
}
