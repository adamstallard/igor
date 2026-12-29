import { createHash } from 'node:crypto'
import type { Candidate, Source, Tracker } from './adapter.js'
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
 * Only the high-water mark is persisted. Recording the time of the run here too would change
 * the state on every cycle, so every cycle would commit — which is exactly what "write only
 * when something changed" exists to prevent. When the run happened is a property of the run,
 * and belongs in its record rather than in the cache.
 */
export interface Watermark {
  /** Most recent `updatedAt` seen from this source. */
  lastSeen: string
}

export interface DiscoveryState {
  watermarks: Record<string, Watermark>
}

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
  coldStart: boolean
  at: string
}

/** Qualifiers that GitHub documents for issue searches, none of which can add another repository to a search. */
const NARROWING = new Set(
  (
    'type is in state reason author assignee mentions commenter involves team linked label milestone project ' +
    'status category no has head base language comments interactions reactions draft review reviewed-by ' +
    'review-requested review-involves user-review-requested team-review-requested team-review-requested-user ' +
    'created updated closed merged archived sort'
  ).split(' '),
)
const SCOPES = new Set(['repo', 'org', 'user'])

/**
 * A quoted text, a lone `*`, or a word, which may follow `<`, `>` or `=`. A word may hold a colon only between digits, as a time of day does. With
 * any colon allowed, `label:org:x` would be read as a label, though GitHub might search the owner x.
 */
const VALUE = String.raw`(?:"[^"\\\p{C}]*"|\*|[<>]?=?[a-z0-9_@.](?:[a-z0-9_@./*-]|(?<=\d):(?=\d))*)`
/** One term of a query: an optional `-`, an optional qualifier, a value, and any more values after commas. */
const TERM = new RegExp(String.raw`(-?)(?:([a-z][a-z-]*):)?(${VALUE})((?:,${VALUE})*)(?:[ \t\r\n]+|$)`, 'iuy')
/**
 * `OR` or `NOT`, standing alone or with punctuation beside it, where GitHub might read an operator
 * that lets the search reach further. It doesn't match in the middle of a
 * hyphenated word, as in `do-not-merge`, or at the start of a qualifier's hyphenated value, as in
 * `label:not-ready`.
 */
const OPERATOR = /(?<![a-z0-9_])(?:or|not)(?!-?[a-z0-9_])|(?<!:|[a-z0-9_]-?)(?:or|not)(?=-)/i

/**
 * Whether the source's query could return items of a repository other than `source.repo`. When a
 * search fails and this says yes, the caller keeps GitHub's error message off a state branch that is
 * not private, since the message can quote a repository that the branch's readers may not see.
 *
 * Igor puts `repo:<source.repo>` before every query. This says no only where each term has a form that,
 * by GitHub's documentation, adds no other repository to that search: a word, a qualifier in
 * `NARROWING`, `repo:` with the same repository, or a single repository or owner excluded with `-`.
 *
 * Keep this a list of safe forms. With a list of unsafe ones, a form missing from it could put a private
 * repository's text on the branch, while a safe form missing here only leaves an error message out.
 */
export function reachesFurther(source: Source): boolean {
  // `trim` would also drop characters such as a no-break space, which are sent to GitHub. GitHub may
  // not read one as a space, and then `-repo:x/y` after it may not exclude x/y.
  const query = source.query.replace(/^[ \t\r\n]+/, '')
  let negated = false
  for (TERM.lastIndex = 0; TERM.lastIndex < query.length; ) {
    const term = TERM.exec(query)
    if (term === null) return true
    const [, minus, qualifier, value, more] = term as unknown as [string, string, string | undefined, string, string]
    const operator = /^(?:and|not)\s*$/i.test(term[0])
    if (!operator && OPERATOR.test(term[0].replace(/"[^"]*"/g, '""'))) return true
    if (!stays(source.repo, minus !== '', qualifier?.toLowerCase(), value, more)) return true
    // GitHub documents `NOT` only before a word. `NOT -repo:x/y` might search x/y, and so might
    // `NOT "" -repo:x/y` if GitHub drops the empty word.
    if (negated && (minus !== '' || qualifier !== undefined || operator)) return true
    negated = operator ? value.toUpperCase() === 'NOT' : negated && !/[a-z0-9]/i.test(value)
  }
  return false
}

function stays(repo: string, excluded: boolean, qualifier: string | undefined, value: string, more: string): boolean {
  if (qualifier !== undefined && NARROWING.has(qualifier)) return true
  // GitHub doesn't document commas between several words, repositories or owners.
  if (more !== '') return false
  if (qualifier === undefined) return !value.startsWith('"') || !value.includes(':')
  if (!SCOPES.has(qualifier)) return false
  return excluded || (qualifier === 'repo' && value.replaceAll('"', '').toLowerCase() === repo.toLowerCase())
}

export async function discoverSource(
  tracker: Tracker,
  source: Source,
  state: DiscoveryState,
  now: number = Date.now(),
): Promise<SourceResult> {
  const key = sourceKey(source)
  const previous = state.watermarks[key]
  const candidates = (await tracker.search(source)).map((c) => ({ ...c, source: key }))
  return {
    source,
    key,
    candidates,
    returned: candidates.length,
    fresh: freshCandidates(candidates, previous, now),
    watermark: nextWatermark(candidates, previous, now),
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
      failures.push({ source, error: error instanceof Error ? error : new Error(String(error)) })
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
  return { watermarks }
}

export const EMPTY_STATE: DiscoveryState = { watermarks: {} }

/** Absent state is a cold start, not an error — the branch may not exist yet, or may be gone. */
export async function loadDiscoveryState(repo: string): Promise<DiscoveryState> {
  const stored = await readState<DiscoveryState>(repo, STATE_PATH)
  return stored?.watermarks === undefined ? EMPTY_STATE : stored
}

/**
 * Returns whether anything was actually written. Most cycles change nothing, and committing
 * regardless would fill the branch with empty commits.
 */
export async function saveDiscoveryState(repo: string, state: DiscoveryState): Promise<boolean> {
  return writeState(repo, STATE_PATH, state, 'Update discovery watermarks')
}
