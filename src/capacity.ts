import { appendRecord } from './state.js'
import { resolveReset } from './reset.js'
import {
  BudgetError,
  parseNdjson,
  percent,
  readUsage,
  type AuthContext,
  type Limit,
  type Seat,
  type SpendRecord,
  type Window,
} from './budget.js'

/**
 * How full a window was, and when it resets — one shape whether the figure came from a
 * `/usage` reading or a provider limit error, per `capacity-from-observation` §1.
 */
export interface Observation {
  /** ISO instant the observation was taken. */
  at: string
  seat: string
  window: Window
  percentUsed: number
  /** ISO instant, present only when `resetsPhrase` resolved. */
  resetsAt?: string
  /** What the provider actually printed. Kept even when `resetsAt` resolves, and always kept
   *  when it does not. */
  resetsPhrase?: string
  /**
   * - `stream`: read from a `rate_limit_event` in a model session's stream.
   * - `limit`: a refusal read from a run's terminal envelope.
   * - `usage`: read from the output of the CLI's `/usage` command.
   */
  source: 'usage' | 'limit' | 'stream'
  /** Set only where the window is scoped to one model, never for the all-models `week`. */
  model?: string
  /** On a `stream` row: this row's window is the one the event's `rateLimitType` named. */
  named?: true
  /** The event's status, on the row of the window it named: `allowed`, `allowed_warning` or `rejected`. */
  status?: string
  /** The fraction the provider warned at, on the row of the window the event named. */
  surpassedThreshold?: number
  /** On every row of an event that carried the flag: whether the event said extra usage is being spent. */
  isUsingOverage?: boolean
  /**
   * On the week row of a `stream` event: true where the event showed that the seat has no session
   * window, false where it reported one. A row without it shows neither.
   */
  noSession?: boolean
}

/** Re-exported so the observation's own module answers for the phrase it stores. */
export { resolveReset }

export const CAPACITY_PATH = 'capacity.ndjson'

/** Appends one observation to `capacity.ndjson`, day-partitioned by `appendRecord`. Never
 *  rewrites or deletes a row — see `capacity-from-observation` §1. */
export async function recordObservation(
  destination: string,
  observation: Observation,
  write: typeof appendRecord = appendRecord,
): Promise<void> {
  await write(
    destination,
    CAPACITY_PATH,
    { ...observation },
    `Record capacity: seat "${observation.seat}" ${observation.window}`,
  )
}

const SOURCES: ReadonlySet<unknown> = new Set(['usage', 'limit', 'stream'])

/**
 * Whether a row of the log can be read as an observation. A row whose source Igor does not know
 * bears on nothing, and neither does one whose figure is not a finite number: JSON writes a
 * figure that overflowed as `null`.
 */
function isObservation(row: unknown): row is Observation {
  if (typeof row !== 'object' || row === null) return false
  const { source, percentUsed } = row as Partial<Observation>
  return SOURCES.has(source) && typeof percentUsed === 'number' && Number.isFinite(percentUsed)
}

/** The observation log in the order its rows were appended, less the rows `isObservation` refuses. */
export async function loadObservations(read: (path: string) => Promise<string | undefined>): Promise<Observation[]> {
  return parseNdjson<unknown>((await read(CAPACITY_PATH)) ?? '').filter(isObservation)
}

/**
 * How long each window runs, per `capacity-from-observation` §3.
 *
 * Session is measured rather than guessed: two readings one afternoon reset at 2:30pm and then
 * at 7:30pm (`scheduled-observation/design.md`). Week is the plain reading of "Current week",
 * which nothing has measured yet. Both are built in, not configurable — `scheduled-observation`
 * §4 derives a length from the gap between two observed resets and supersedes this.
 *
 * Expressed in hours because a cadence fixed in exact time is what lets one observed reset fix
 * every boundary either side of it, and because `Temporal.Instant` arithmetic refuses date
 * units for exactly that reason: a "day" is a calendar quantity and two of them are 23 hours
 * long each year.
 */
export const WINDOW_LENGTH: Record<Window, Temporal.Duration> = {
  session: Temporal.Duration.from({ hours: 5 }),
  week: Temporal.Duration.from({ hours: 7 * 24 }),
}

export interface InstanceBounds {
  /** ISO instant the instance began. Counted. */
  start: string
  /** ISO instant the instance resets. Not counted: it is the next instance's `start`. */
  end: string
}

/**
 * The window instance an observation belongs to: it ends at that observation's resolved reset
 * and began one window length earlier. `undefined` for a reset that is not an instant, which is
 * how an observation whose phrase never resolved derives nothing.
 *
 * Instances tile the timeline, so the interval is half-open: a moment on a boundary belongs to
 * the instance starting there and not to the one ending there, and no moment belongs to neither.
 */
export function instanceBounds(resetsAt: string, length: Temporal.Duration): InstanceBounds | undefined {
  let end: Temporal.Instant
  try {
    end = Temporal.Instant.from(resetsAt)
  } catch {
    return undefined
  }
  return {
    start: end.subtract(length).toString({ fractionalSecondDigits: 3 }),
    end: end.toString({ fractionalSecondDigits: 3 }),
  }
}

/**
 * Recorded Igor spend for one seat inside one window instance — the numerator of the division,
 * and not spend over all recorded history. `spendByRole` sums with no time filter at all, so it
 * answers a different question and cannot stand in here.
 *
 * A row with no cost, or a cost or instant the log cannot be trusted for, is skipped rather than
 * poisoning a figure a bound will later be computed from.
 */
export function spendInInstance(records: readonly SpendRecord[], seat: string, bounds: InstanceBounds): number {
  const start = Temporal.Instant.from(bounds.start)
  const end = Temporal.Instant.from(bounds.end)
  let total = 0
  for (const record of records) {
    if (record.seat !== seat) continue
    const cost = record.costUsd
    if (cost === undefined || !Number.isFinite(cost)) continue
    let at: Temporal.Instant
    try {
      at = Temporal.Instant.from(record.at)
    } catch {
      continue
    }
    if (Temporal.Instant.compare(at, start) < 0 || Temporal.Instant.compare(at, end) >= 0) continue
    total += cost
  }
  return total
}

/**
 * The capacity one observation implies: spend inside its instance over the fraction that
 * instance was consumed. The only place the division happens.
 *
 * `undefined` rather than a number where the instance holds no recorded spend, or where the
 * fraction is not a positive one. Dividing by an unrelated numerator produces a number, and
 * nothing about that number is true.
 *
 * A fraction above 100 is left uncapped. It can only lower the quotient, and low is the
 * direction that cannot overrun anybody's floor.
 */
export function capacityFrom(spendInInstanceUsd: number, percentUsed: number): number | undefined {
  if (!Number.isFinite(percentUsed) || percentUsed <= 0) return undefined
  if (!Number.isFinite(spendInInstanceUsd) || spendInInstanceUsd <= 0) return undefined
  return spendInInstanceUsd / (percentUsed / 100)
}

/** Where a capacity figure came from, so an assumption is never reported as a measurement. */
export type CapacityFigure =
  | { capacityUsd: number; basis: 'observed'; from: Observation }
  | { capacityUsd: number; basis: 'declared' }

/** `undefined` for an instant no comparison can be made against, so such a row is left out of
 *  the ordering rather than ordered arbitrarily. */
function instantOf(iso: string): Temporal.Instant | undefined {
  try {
    return Temporal.Instant.from(iso)
  } catch {
    return undefined
  }
}

/**
 * The part of an observation's instance the observation vouches for: from the instance start to
 * the moment the reading was taken.
 *
 * `percentUsed` is a snapshot at `at`, so spend recorded after it consumed none of that
 * fraction. Counting it would raise the estimate as Igor spends against it, and the bound
 * derived from the estimate would grow faster than the spend it exists to stop — a seat that
 * never stops rather than one that stops early.
 *
 * `undefined` where the reading precedes its own instance, which `resolveReset` permits: it
 * promises a reset at or after the reading, never one within a window of it.
 */
function observedSpan(observation: Observation, length: Temporal.Duration): InstanceBounds | undefined {
  if (observation.resetsAt === undefined) return undefined
  const instance = instanceBounds(observation.resetsAt, length)
  if (instance === undefined) return undefined
  const at = instantOf(observation.at)
  if (at === undefined) return undefined
  if (Temporal.Instant.compare(at, Temporal.Instant.from(instance.start)) <= 0) return undefined
  // Compared as instants: `at` comes from the log and may carry an offset, where text order and
  // instant order disagree.
  if (Temporal.Instant.compare(at, Temporal.Instant.from(instance.end)) >= 0) return instance
  return { start: instance.start, end: at.toString({ fractionalSecondDigits: 3 }) }
}

/**
 * The all-models observations of one seat's window, newest first.
 *
 * Reversing before a stable sort makes the row written last win a tie on `at`, which is the
 * append-only log's own answer to which of two simultaneous observations is the later. A row
 * whose `at` is not an instant is left out rather than ordered arbitrarily, and one scoped to a
 * single model because that cap is a separate window nothing here derives against.
 */
function newestFirst(observations: readonly Observation[], seat: string, window: Window): Observation[] {
  const ordered = observations
    .filter((o) => o.seat === seat && o.window === window && o.model === undefined)
    .flatMap((o) => {
      const at = instantOf(o.at)
      return at === undefined ? [] : [{ o, at }]
    })
    .reverse()
  ordered.sort((a, b) => Temporal.Instant.compare(b.at, a.at))
  return ordered.map(({ o }) => o)
}

/**
 * Where the window sits: the reset from the most recent observation that resolved one, whatever
 * that observation measured.
 *
 * Never the row `capacityFor` divides by. Which row divides depends on where spend happened to
 * land, so anchoring on it makes the boundary a function of the spend log — the hour a handoff
 * states then swings on an unrelated dollar, and recording more spend can release a seat
 * earlier than recording less. A row that divides supplies a magnitude; a row with a resolved
 * reset supplies a position, and they are not the same news.
 *
 * `undefined` where nothing resolved one, which leaves the window with nothing to tile from.
 */
function resetAnchor(
  observations: readonly Observation[],
  seat: string,
  window: Window,
): string | undefined {
  for (const o of newestFirst(observations, seat, window)) {
    if (o.resetsAt === undefined || instantOf(o.resetsAt) === undefined) continue
    return o.resetsAt
  }
  return undefined
}

/**
 * A seat's capacity for a window: the figure implied by the most recent observation that yields
 * one, or the declared starting estimate until such an observation exists.
 *
 * Newest-wins is what makes the estimate self-correcting. A limit error is by construction the
 * newest observation at the moment it is written, so a refusal lowers whatever estimate
 * permitted the run, with nobody re-running a reading. Which observations to combine when there
 * are several is deliberately not decided here: `capacity-from-observation` §3 wants a season of
 * them first, and warns specifically against concluding that a shared seat is stuck with an
 * underestimate.
 *
 * The numerator is the spend the observation could have seen — inside its instance and no later
 * than the reading itself, per `observedSpan`.
 *
 * A declared figure is superseded outright rather than averaged — but only by an observation
 * that yields a figure. One whose reset never resolved "contributes neither an expiry nor a
 * capacity derivation", and erasing a declared figure would be contributing something.
 *
 * Observations scoped to a single model are skipped: a per-model limit is a separate cap from
 * the all-models one, and no bound is derived against it in this change.
 *
 * Where the seat has consumers Igor cannot see, the figure comes out below true capacity,
 * because the numerator counts only Igor's share of a denominator everybody moved. That is the
 * safe direction and is not corrected for.
 */
export function capacityFor(
  observations: readonly Observation[],
  records: readonly SpendRecord[],
  seat: string,
  window: Window,
  declaredUsd?: number,
): CapacityFigure | undefined {
  for (const o of newestFirst(observations, seat, window)) {
    const span = observedSpan(o, WINDOW_LENGTH[window])
    if (span === undefined) continue
    const capacityUsd = capacityFrom(spendInInstance(records, seat, span), o.percentUsed)
    if (capacityUsd === undefined) continue
    return { capacityUsd, basis: 'observed', from: o }
  }

  if (declaredUsd !== undefined && Number.isFinite(declaredUsd) && declaredUsd > 0) {
    return { capacityUsd: declaredUsd, basis: 'declared' }
  }
  return undefined
}

/** An observation of a window, and what stopped it yielding a capacity figure. */
export interface NoFigure {
  /** The newest all-models observation of the window. */
  from: Observation
  /** What stopped the division, as a clause completing "…, but ". */
  why: string
  /**
   * Igor spend inside the current instance of this window — the same sum `CapacityAndSpend` carries
   * for a window that has a figure, for one that does not.
   *
   * §5.1 asks for Igor spend per window, and a window nothing bounds has still been spent on.
   * Absent where no observation resolved a reset, because without one nothing places the
   * instance and a total over all history answers a different question.
   */
  spentUsd?: number
  /**
   * ISO instant the instance `spentUsd` was summed inside ends, and so the only reset this
   * window has to state.
   *
   * It comes from whichever row resolved a reset, which is frequently not the row `why`
   * explains: the newest observation supplies the explanation and an older one the position.
   * Present and absent exactly with `spentUsd`, both being facts about the same instance.
   */
  resetsAt?: string
}

/**
 * Why a window that has been observed still has no capacity figure.
 *
 * A seat read three times and still uncalibrated is not a seat nobody has read, and the two
 * want different things done: the first wants spend inside an instance, or a declared
 * `capacity`; the second wants `igor observe`. Reporting them as one sentence is what sends an
 * operator to run a reading they have already run.
 *
 * Only the newest observation is explained, and only meaningfully once `capacityFor` has
 * returned nothing — which is to say once every row failed, the newest among them included.
 */
export function whyNoFigure(
  observations: readonly Observation[],
  records: readonly SpendRecord[],
  seat: string,
  window: Window,
): NoFigure | undefined {
  const [newest] = newestFirst(observations, seat, window)
  if (newest === undefined) return undefined
  const span = observedSpan(newest, WINDOW_LENGTH[window])
  if (span === undefined) {
    return {
      from: newest,
      // Said of this reading and no other. An older row may well have resolved a reset and
      // placed the instance; what this one cannot do is divide inside it.
      why:
        newest.resetsAt === undefined
          ? `that reading's reset${newest.resetsPhrase === undefined ? '' : ` ("${newest.resetsPhrase}")`} ` +
            `resolved to no instant, so it places no instance to divide inside`
          : 'the reading precedes the instance its own reset places it in',
    }
  }
  if (!Number.isFinite(newest.percentUsed) || newest.percentUsed <= 0) {
    return { from: newest, why: `a window ${percent(newest.percentUsed)} used divides into no capacity` }
  }
  return {
    from: newest,
    why: 'no Igor spend is recorded inside the instance it observed, so there is nothing to divide',
  }
}

/**
 * The instance of a window containing `now`, stepped from an observed reset by whole window
 * lengths.
 *
 * Two different instances are in play and confusing them is the way to a bound that never
 * bites. Capacity's numerator is spend inside the *observation's* instance; the bound's sum is
 * spend inside the *current* one. A three-day-old observation's instance is not the current
 * one, and summing against it would let spend that has already reset count forever.
 *
 * Half-open, like `instanceBounds`: a moment on a boundary belongs to the instance starting
 * there. `undefined` for a reset or a `now` that is not an instant.
 */
export function currentInstance(resetsAt: string, length: Temporal.Duration, now: string): InstanceBounds | undefined {
  const observed = instanceBounds(resetsAt, length)
  const at = instantOf(now)
  if (observed === undefined || at === undefined) return undefined
  const lengthMs = length.total({ unit: 'milliseconds' })
  const observedEnd = Temporal.Instant.from(observed.end)
  // Whole lengths from the observed reset to the reset at or after `now`. Negative where the
  // observation is in the future of `now`, which steps backwards and is still the right answer.
  const steps = Math.floor((at.epochMilliseconds - observedEnd.epochMilliseconds) / lengthMs) + 1
  const start = observedEnd.add({ milliseconds: lengthMs * (steps - 1) })
  return {
    start: start.toString({ fractionalSecondDigits: 3 }),
    end: start.add({ milliseconds: lengthMs }).toString({ fractionalSecondDigits: 3 }),
  }
}

/**
 * The window a refusal closed, and when it opens again.
 *
 * Kept apart from the capacity figure because the two answer different questions of the same
 * rows: "how big is this window" is a division, "is it spent right now" is a scan. A seat can
 * be known spent with no capacity figure at all — a refusal on the first run of an instance
 * leaves nothing in the numerator — and the scan is what stops that seat being chosen.
 */
export interface SpentWindow {
  /** The unexpired observation at 100% that says so. */
  from: Observation
  /** ISO instant the window has room again. */
  resetsAt: string
  /** True where the provider named no reset and this is the cadence ceiling rather than a
   *  stated return: the window resets at most one length after the refusal, so the seat is
   *  held until then. Blocked for longer than necessary is the direction that cannot overrun
   *  anybody's floor; blocked forever, which is what an unexpiring row would mean, is not. */
  estimated: boolean
}

/**
 * What bounds one seat in one window: a capacity figure, and the Igor spend already counted
 * against it.
 *
 * The two arrive as separate fields from separate calls on purpose. Recomputing the capacity
 * from the same interval the spend is summed over makes the spend cancel out of
 * `spend ≥ (1 − reserve) × capacity`, leaving a comparison of the observed fraction against
 * the reserve that no amount of spending ever crosses.
 */
export interface CapacityAndSpend {
  capacityUsd: number
  /** `declared` for a figure somebody named, so an assumption is never reported as a
   *  measurement. */
  basis: 'observed' | 'declared'
  /** Recorded Igor spend inside the current instance of this window, across every role and
   *  every Igor on the seat — the one shared sum the reserve is a bound on. */
  spentUsd: number
  /** The observation the capacity came from. Absent for a declared figure. */
  from?: Observation
}

/** One window of one seat, as the gate is handed it. Both halves are optional and at least one
 *  is present: a window can be spent with no figure, or bounded without being spent. */
export interface SeatBound {
  capacity?: CapacityAndSpend
  spent?: SpentWindow
  /**
   * The reading the window is judged on: the window's newest, of any source, where that
   * reading's reset has not passed. A refusal is such a reading, at 100%. Absent where nothing
   * has read the window since it last reset.
   */
  reading?: StandingReading
  /** Only on a session: `sessionlessSince` finds that the seat has no session window. */
  noSession?: true
  /**
   * The newest observation of this window and why it divided into nothing, present only where
   * no `capacity` was derived. It changes no decision — a window with no figure is a window
   * with no figure — and it is what lets the gate and the report say *observed and still
   * uncalibrated* instead of *never observed*, which is a different thing to go and fix.
   */
  noFigure?: NoFigure
  /**
   * ISO instant the instance `capacity.spentUsd` was summed inside ends, and so when a window
   * stopped by the arithmetic has room again.
   *
   * Says nothing about a refusal, which expires on its own clock in `spent.resetsAt` and is
   * frequently the earlier of the two. Whichever of them is doing the blocking is the one a
   * handoff must state, and `derivedWindow` is where that is decided.
   *
   * Absent for a declared figure's rolling window, which ends at `now` rather than on a
   * boundary, and on the spent-only path, which sums nothing.
   */
  resetsAt?: string
}

/** Per seat id, per window. A window with no entry is neither spent nor bounded. */
export type SeatBounds = Map<string, Partial<Record<Window, SeatBound>>>

/**
 * The instant from which a seat is known to have no session window, or `undefined` where the log
 * does not show that.
 *
 * Read from the seat's `stream` rows that say something about its session: a session row, or a
 * week row that records whether its event showed a session window. Of those, only the rows that
 * share the latest `at` count, and a week row with `noSession: true` among them says the seat has
 * none. A week row keeps saying so after its own reset, until a newer session row, or a newer
 * week row with `noSession: false`, says the seat has one.
 */
export function sessionlessSince(
  observations: readonly Observation[],
  seat: string,
  now: string,
): string | undefined {
  const present = instantOf(now)
  if (present === undefined) return undefined
  let latest: Temporal.Instant | undefined
  let none = false
  for (const o of observations) {
    if (o.seat !== seat || o.source !== 'stream' || o.model !== undefined) continue
    const speaks = o.window === 'session' || (o.window === 'week' && typeof o.noSession === 'boolean')
    if (!speaks) continue
    const at = instantOf(o.at)
    if (at === undefined || Temporal.Instant.compare(at, present) > 0) continue
    const order = latest === undefined ? 1 : Temporal.Instant.compare(at, latest)
    if (order < 0) continue
    if (order > 0) none = false
    latest = at
    if (o.window === 'week' && o.noSession === true) none = true
  }
  return none && latest !== undefined ? latest.toString({ fractionalSecondDigits: 3 }) : undefined
}

/**
 * The instant of the seat's latest event that showed no session window, whatever came after it.
 * Every session row taken before it counts as reset. It stays reset once a later event reports a
 * session window again: that window is a new one, and a refusal of the old one says nothing of it.
 */
function sessionLapsedAt(
  observations: readonly Observation[],
  seat: string,
  present: Temporal.Instant,
): Temporal.Instant | undefined {
  let latest: Temporal.Instant | undefined
  for (const o of observations) {
    if (o.seat !== seat || o.source !== 'stream' || o.model !== undefined) continue
    if (o.window !== 'week' || o.noSession !== true) continue
    const at = instantOf(o.at)
    if (at === undefined || Temporal.Instant.compare(at, present) > 0) continue
    if (latest === undefined || Temporal.Instant.compare(at, latest) > 0) latest = at
  }
  return latest
}

/** The reading a window is judged on, and until when it bears on the window. */
export interface StandingReading {
  from: Observation
  /** The instant the window was judged at: the `now` the newest reading was chosen against. */
  asOf: string
  /**
   * ISO instant the reading stops bearing on the window: its reset, or, where `estimated`, one
   * window length after the reading was taken.
   */
  expiresAt: string
  /**
   * True where the reading names no reset, or names one that does not resolve. The window resets
   * at most one length after the reading was taken, so the reading bears until then and no longer.
   */
  estimated: boolean
}

/**
 * The newest reading of a seat's window, where its reset has not passed: the one the window is
 * judged on. `undefined` where the window has no reading, or its newest has reset.
 *
 * The newest is the one taken last, by `at`, whatever the order the rows were recorded in. Rows
 * taken at the same instant are ordered by three rules, each used only where the ones before it
 * tie: the higher figure, then the reading that bears on the window for longer, then a stated
 * reset over an estimated one.
 *
 * An older row is never read in the newest one's place. The provider's newest word on a window
 * is the one believed, so a newer, lower reading replaces a refusal. An older row was taken in
 * the same span between two resets as the newest or in an earlier span, so once the newest has
 * reset the older rows have too.
 *
 * Expiry is a comparison made here, at read time, and never a state anyone maintains. Nothing in
 * this module deletes or rewrites a row, and `capacityFor` still derives a capacity from a row
 * that has expired.
 *
 * Skipped: a row dated after `now`, which is a mistyped `at` rather than news from the future; a
 * row scoped to a single model, whose cap is reported and not acted on; and every session row
 * taken before the instant `sessionLapsedAt` returns.
 */
export function standingReading(
  observations: readonly Observation[],
  seat: string,
  window: Window,
  now: string,
): StandingReading | undefined {
  const present = instantOf(now)
  if (present === undefined) return undefined
  const since = window === 'session' ? sessionLapsedAt(observations, seat, present) : undefined
  let newest: { o: Observation; at: Temporal.Instant; until: Temporal.Instant; estimated: boolean } | undefined
  for (const o of observations) {
    if (o.seat !== seat || o.window !== window || o.model !== undefined) continue
    if (!Number.isFinite(o.percentUsed)) continue
    const at = instantOf(o.at)
    if (at === undefined || Temporal.Instant.compare(at, present) > 0) continue
    if (since !== undefined && Temporal.Instant.compare(at, since) < 0) continue
    const stated = o.resetsAt === undefined ? undefined : instantOf(o.resetsAt)
    const until = stated ?? at.add(WINDOW_LENGTH[window])
    if (newest !== undefined) {
      const order =
        Temporal.Instant.compare(at, newest.at) ||
        Math.sign(o.percentUsed - newest.o.percentUsed) ||
        Temporal.Instant.compare(until, newest.until) ||
        Number(newest.estimated) - Number(stated === undefined)
      if (order <= 0) continue
    }
    newest = { o, at, until, estimated: stated === undefined }
  }
  if (newest === undefined || Temporal.Instant.compare(newest.until, present) <= 0) return undefined
  return {
    from: newest.o,
    asOf: present.toString({ fractionalSecondDigits: 3 }),
    expiresAt: newest.until.toString({ fractionalSecondDigits: 3 }),
    estimated: newest.estimated,
  }
}

/**
 * The reading at 100% holding a window shut, or `undefined` where none does: the window's
 * `standingReading`, where that is at 100% or over.
 *
 * Independent of any capacity figure: a reading at 100%, a refusal or not, is the provider
 * saying there is nothing left, which is a fact about the present, where a capacity is a fact
 * about the window's size.
 */
export function spentFor(
  observations: readonly Observation[],
  seat: string,
  window: Window,
  now: string,
): SpentWindow | undefined {
  const reading = standingReading(observations, seat, window, now)
  if (reading === undefined || reading.from.percentUsed < 100) return undefined
  return { from: reading.from, resetsAt: reading.expiresAt, estimated: reading.estimated }
}

/**
 * Everything the gate needs to bound the seats it cannot read, computed here and handed over
 * as data.
 *
 * `budget.ts` calls nothing in this module: this one imports `parseNdjson` from it, so an
 * import back would close a runtime cycle. The gate is left with policy — the reserve, pool
 * order, and what to say about a seat it passes over.
 */
export function boundsForSeats(
  observations: readonly Observation[],
  records: readonly SpendRecord[],
  seats: readonly { id: string; capacityEstimate?: { [W in Window]?: number } }[],
  now: string = Temporal.Now.instant().toString({ fractionalSecondDigits: 3 }),
): SeatBounds {
  const bounds: SeatBounds = new Map()
  const present = instantOf(now)
  if (present === undefined) return bounds

  // An observation cannot describe a moment that has not happened, and one dated ahead of `now`
  // is what a hand-written log produces on a mistyped `at`. `observedSpan` answers such a row
  // with its whole instance, which makes the capacity's numerator and the bound's sum the same
  // interval: the spend cancels out of `spend ≥ (1 − reserve) × capacity` and no amount of
  // spending ever crosses it.
  const vouched = observations.filter((o) => {
    const at = instantOf(o.at)
    return at === undefined || Temporal.Instant.compare(at, present) <= 0
  })

  for (const seat of seats) {
    const windows: Partial<Record<Window, SeatBound>> = {}
    for (const window of ['session', 'week'] as Window[]) {
      const reading = standingReading(vouched, seat.id, window, now)
      const spent = spentFor(vouched, seat.id, window, now)
      // What the gate checks against the window's reserve line: the reading, and whether the seat
      // has a session window at all. Both go on the window's bound whether or not it also holds a
      // capacity, a refusal or a `noFigure`.
      const judged = {
        ...(reading === undefined ? {} : { reading }),
        ...(window === 'session' && sessionlessSince(vouched, seat.id, now) !== undefined ? { noSession: true as const } : {}),
      }
      // A refusal with nothing in its instance to divide derives no capacity and still shuts
      // the window. Without an entry the gate sees a seat it knows nothing about, which it
      // lets run uncalibrated wherever no reserve is declared.
      const figure = capacityFor(vouched, records, seat.id, window, seat.capacityEstimate?.[window])
      // Carried whenever there is no figure, so that a window read and still uncalibrated is
      // never reported as one nobody has read. It is evidence rather than a bound: every
      // consumer keys off `capacity` and `spent`, so an entry holding only this leaves the gate
      // deciding exactly what it decided when there was no entry at all.
      const unexplained = figure === undefined ? whyNoFigure(vouched, records, seat.id, window) : undefined
      const uncalibratedAnchor = unexplained === undefined ? undefined : resetAnchor(vouched, seat.id, window)
      const uncalibratedInstance =
        uncalibratedAnchor === undefined ? undefined : currentInstance(uncalibratedAnchor, WINDOW_LENGTH[window], now)
      const noFigure =
        unexplained === undefined
          ? undefined
          : {
              ...unexplained,
              ...(uncalibratedInstance === undefined
                ? {}
                : {
                    spentUsd: spendInInstance(records, seat.id, uncalibratedInstance),
                    resetsAt: uncalibratedInstance.end,
                  }),
            }
      const shutOnly =
        spent === undefined && noFigure === undefined && Object.keys(judged).length === 0
          ? undefined
          : { ...(spent === undefined ? {} : { spent }), ...judged, ...(noFigure === undefined ? {} : { noFigure }) }
      if (figure === undefined) {
        if (shutOnly !== undefined) windows[window] = shutOnly
        continue
      }
      const length = WINDOW_LENGTH[window]
      // The boundary comes from `resetAnchor` rather than from the row the magnitude came
      // from, so that no spend record can move it.
      //
      // A declared figure is tiled too where an anchor exists. The anchor is a position, and a
      // position is as true of a window whose size was declared as of one that was measured;
      // the rolling window below is for the case where nothing has ever named a reset.
      //
      // Why rolling back one length is safe, where that is all there is: the elapsed part of the true instance began at
      // most one length ago and so is always inside it, making the sum an over-count rather
      // than an under-count. The cost is that spend late in one instance keeps counting into
      // the next until it ages out, which is an argument for observing a seat rather than
      // declaring at it.
      const anchor = resetAnchor(vouched, seat.id, window)
      const instance = anchor === undefined ? instanceBounds(now, length) : currentInstance(anchor, length, now)
      if (instance === undefined) {
        if (shutOnly !== undefined) windows[window] = shutOnly
        continue
      }
      // A rolling window's end is `now`, not a reset, so only a tiled instance names one.
      const tiled = anchor === undefined ? undefined : instance.end
      windows[window] = {
        capacity: {
          capacityUsd: figure.capacityUsd,
          basis: figure.basis,
          spentUsd: spendInInstance(records, seat.id, instance),
          ...(figure.basis === 'observed' ? { from: figure.from } : {}),
        },
        ...(spent === undefined ? {} : { spent }),
        ...judged,
        ...(tiled === undefined ? {} : { resetsAt: tiled }),
      }
    }
    if (Object.keys(windows).length > 0) bounds.set(seat.id, windows)
  }
  return bounds
}

/**
 * Which seat a reading is attributed to.
 *
 * Named on the command line, because the credential cannot say. `observeSeat` reads under
 * whatever login is ambient, and an ambient login names no seat — so the id is the operator's
 * assertion that the person signed in here is the one whose subscription this seat draws on.
 * The one-seat default is a convenience for that same operator, never a search: resolving a
 * seat by owner across several would guess at exactly the attribution this argument exists to
 * state.
 */
export function seatToObserve(seats: readonly Seat[], id?: string): Seat {
  if (seats.length === 0) {
    throw new BudgetError(
      `no seats are declared. Declare the seat in \`budget.seats\` before observing it, ` +
        `since an observation is recorded against a declared seat's id.`,
    )
  }
  const declared = seats.map((s) => s.id).join(', ')
  if (id === undefined) {
    if (seats.length === 1) return seats[0] as Seat
    throw new BudgetError(`several seats are declared (${declared}); name the one to observe`)
  }
  const seat = seats.find((s) => s.id === id)
  if (seat === undefined) throw new BudgetError(`no seat "${id}" is declared. Declared seats: ${declared}`)
  return seat
}

/**
 * Whether the reading actually printed this window, as far as `Usage` can say.
 *
 * `parseUsage` starts `session` and `week` at zero and returns both whether or not the output
 * mentioned either, so the placeholder differs from a real line only in carrying no reset. A
 * window at 0% with no reset is therefore skipped: recording it would assert a fullness nobody
 * measured, and skipping it discards nothing, since such a row derives no capacity, anchors no
 * window and holds nothing shut.
 */
function reported(limit: Limit): boolean {
  return limit.percentUsed !== 0 || limit.resetsAt !== undefined
}

/**
 * Takes one usage reading and appends an observation per window it reports, returning the rows
 * it wrote.
 *
 * **Which credential.** The ambient interactive login, never the seat's declared token source —
 * the one path here that deliberately reads a seat through a credential the seat did not name,
 * per `scheduled-observation` §1. `/usage` reports windows against a subscription and a
 * `setup-token` credential resolves none, so the seat's own token cannot answer; the owner's
 * login reports the same windows the seat draws on, because a subscription has only one set of
 * them. The seat handed to `readUsage` therefore carries no token fields, which leaves
 * `CLAUDE_CODE_OAUTH_TOKEN` exactly as the environment already has it.
 *
 * **Whose reading it is.** Nothing verifies that the ambient login is the seat owner's, and
 * nothing can: the reading arrives as a subscription's figures with no seat identity on it.
 * Naming the seat is the operator's assertion, made at `seatToObserve`.
 *
 * **Failure.** A reading that cannot be taken throws, so nothing is written and no earlier
 * figure stands in for it. Rows go one at a time because `appendRecord` reads, modifies and
 * writes one file per day, and concurrent appends to it drop each other.
 */
export async function observeSeat(
  seat: Seat,
  destination: string,
  env: NodeJS.ProcessEnv = process.env,
  run?: (env: NodeJS.ProcessEnv) => Promise<string>,
  write: typeof appendRecord = appendRecord,
  describe?: (env: NodeJS.ProcessEnv) => Promise<AuthContext | undefined>,
): Promise<Observation[]> {
  // Read before the reading, not after, and once for every row.
  //
  // Before, because `resolveReset` takes the first occurrence of a phrase at or after the
  // instant it is given, and the provider prints the reset that is next as it answers. A
  // reading that straddles a reset — seconds, on a boundary that comes round every five hours —
  // resolves a full year out when it is read against the moment it came back.
  //
  // Once, because the rows describe a single moment; stamping them separately would order the
  // windows of one reading against each other.
  const at = new Date().toISOString()

  const usage = await readUsage({ id: seat.id, reserve: seat.reserve }, env, run, describe)
  const observation = (window: Window, limit: Limit, model?: string): Observation => {
    const phrase = limit.resetsAt
    const resolved = phrase === undefined ? undefined : resolveReset(phrase, at)
    return {
      at,
      seat: seat.id,
      window,
      percentUsed: limit.percentUsed,
      ...(resolved === undefined ? {} : { resetsAt: resolved }),
      ...(phrase === undefined ? {} : { resetsPhrase: phrase }),
      source: 'usage',
      ...(model === undefined ? {} : { model }),
    }
  }

  const rows: Observation[] = []
  if (reported(usage.session)) rows.push(observation('session', usage.session))
  if (reported(usage.week)) rows.push(observation('week', usage.week))
  // No placeholder exists for these: an entry is here only because a line matched, so there is
  // nothing to mistake a default for.
  for (const { model, ...limit } of usage.perModel) rows.push(observation('week', limit, model))

  for (const row of rows) await recordObservation(destination, row, write)
  return rows
}
