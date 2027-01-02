import type { SpendRecord } from './budget.js'
import { variableOf } from './seat-token.js'

/**
 * Conditions: an Igor stuck on its own configuration, recorded against the key that would cure
 * it, and stopping exactly what that cure governs once it recurs.
 *
 * **Nothing here is stored.** Every condition is rebuilt from `executions.ndjson` each time it
 * is asked about: from the run rows that carry its cure key, and from the other rows that name the
 * key, such as probe rows. A summary kept beside the log could disagree with it, and
 * appends from several Igors cannot overwrite each other the way writes to one record can.
 *
 * **Counted, never graded.** A condition stops its scope on recurrence alone. No configuration
 * may call one fatal or degraded, because how bad a condition's consequence is cannot be known in
 * advance: a refused test command yields pull requests nobody verified, and whether that is worse
 * than yielding nothing depends on the repository, the reviewer and the week. A wrong grade either
 * stops a working fleet or lets the repetition this exists to end go on.
 */

/** How many occurrences stop a scope, and how long it then waits before one item may probe. */
export interface ConditionSettings {
  threshold: number
  cooldownMs: number
  maxCooldownMs: number
}

/**
 * Provisional, all three: no run history has been fitted to them. They start from the reasoning
 * of the credential stop #65 built, which this mechanism absorbed:
 *
 * - **A threshold of 3.** The unit of cost is a burned item, so the threshold is the price of
 *   being sure: one occurrence trips on a blip, two can be coincidence, and three items is a
 *   tolerable cost against holding a working scope out.
 * - **A cooldown of 15 minutes, doubling to a ceiling of 6 hours.** A revoked credential can stay
 *   revoked for days: a fixed hour spends twenty-four items a day for as long as it lasts, where
 *   doubling spends about six in total, and a transient outage still clears in fifteen minutes.
 *   The ceiling means a condition fixed overnight is retested within 6 hours, not after a wait
 *   that has kept doubling all night.
 *
 * What a wasted repetition costs is not known to within an order of magnitude: the two items
 * whose cost is recorded are $1.19 and $11.18.
 */
export const CONDITION_DEFAULTS: ConditionSettings = {
  threshold: 3,
  cooldownMs: 15 * 60_000,
  maxCooldownMs: 6 * 60 * 60_000,
}

/**
 * The timings of a probe. They are fixed here, not configured, because each Igor relies on the
 * others keeping them: with different values, two Igors could take one probe both, or one could end
 * the probe row of another that still works its item.
 */

/** How long an Igor waits for the append of a probe row or a keepalive before it counts as failed. */
export const APPEND_DEADLINE_MS = 30_000

/**
 * The probe settle interval: how long after its probe row lands an Igor rereads the log to see
 * whether the row won, and how long after it first sees a cooldown's outcome it may judge that
 * cooldown. The longer of two bounds: twice the append deadline, and the deadline plus the 5 minutes
 * by which two Igors' clocks may differ. The second is for midnight UTC, when an Igor on a slower
 * clock still files its rows under the day before, ahead of rows already in the new day.
 */
export const PROBE_SETTLE_MS = Math.max(2 * APPEND_DEADLINE_MS, APPEND_DEADLINE_MS + 5 * 60_000)

/** How often an Igor shows that it still holds its probe row, and how often a run rereads the log. */
export const KEEPALIVE_MS = 5 * 60_000

/** A probe row is stale once its newest stamp, its own or a keepalive's, is older than this. */
export const PROBE_LAPSE_MS = 20 * 60_000

/**
 * How far an Igor's clock may be from GitHub's. Further off, it bids for no probe, shows no probe row
 * of its own alive, ends no other Igor's and judges no cooldown.
 */
export const CLOCK_SKEW_MS = 2.5 * 60_000

/**
 * Why no configuration may grade a condition, said wherever one tries. The refusal gives the
 * reason rather than naming an unknown key, because the reader is about to argue with the rule,
 * not to fix a spelling.
 */
export const COUNTED_NOT_GRADED =
  'conditions are counted, not graded: each one stops its scope on recurrence alone, and none may ' +
  'be declared fatal, degraded or otherwise ranked, because whether one outcome is worse than ' +
  'another depends on the repository, the reviewer and the week. Only threshold, cooldown_minutes ' +
  'and max_cooldown_minutes may be set, in igor.config.yaml under conditions, for every condition at once'

/** The one condition shared by every file under `seats/` whose name is not a seat id. */
export const FILENAME_KEY = 'seats:filename'

/** The condition of a seat whose file is malformed. */
export const fileKey = (seat: string): string => `seat:${seat}:file`

/** The condition of a seat whose token Igor could not decrypt. */
export const decryptKey = (seat: string): string => `seat:${seat}:decrypt`

/**
 * Whether the condition is *read-cleared*: about something Igor reads, so that a read opens it and a
 * read clears it. It has no threshold, no cooldown and no probe item. It stops no role by itself:
 * the gate only passes its seat over.
 */
export const isReadCleared = (key: string): boolean => key === FILENAME_KEY || /^seat:[^:]+:(file|decrypt)$/.test(key)

/** What a condition stops. Derived from the key, never declared beside it. */
export interface Scope {
  /** `seats` is the scope of `seats:filename` alone: a file that names no seat, so no seat or role is its scope. */
  kind: 'role' | 'seat' | 'igor' | 'seats'
  /** The role, the seat, or the Igor's App identity, which is its role's name. */
  name: string
}

/**
 * The scope a cure key names: `role:<name>:<setting>` a role, `seat:<id>:<setting>` every role
 * drawing on that seat, and `app:<identity>:credential` the Igor acting as that App. A key of any
 * other shape names no scope, and nothing stops on it.
 */
export function scopeOf(key: string): Scope | undefined {
  if (key === FILENAME_KEY) return { kind: 'seats', name: 'filename' }
  const match = /^(role|seat|app):(.+):([^:]+)$/.exec(key)
  if (match === null) return undefined
  const kind = match[1] === 'app' ? 'igor' : (match[1] as 'role' | 'seat')
  return { kind, name: match[2]! }
}

/**
 * Whether the key leaves out what is stuck. `seat:<id>:credential` names the seat and not the
 * credential, so one seat's two tokens produce the same key, and each occurrence carries a full
 * hash of the credential it was observed against. Every other key already says what is stuck.
 */
export function carriesDiscriminator(key: string): boolean {
  return key.endsWith(':credential')
}

/** The key a refused GitHub App credential opens. */
export function appCredentialKey(identity: string): string {
  return `app:${identity}:credential`
}

/**
 * Occurrences that stop the scope. A refused App credential stops at its first: `app-identity`
 * requires an Igor whose App is refused to take no new item, and a refused App can do nothing on
 * GitHub, so no item it took could find the cure.
 */
function thresholdFor(key: string, settings: ConditionSettings): number {
  return scopeOf(key)?.kind === 'igor' ? 1 : settings.threshold
}

export interface Condition {
  key: string
  scope: Scope
  /** What the open occurrence was observed against, where the key does not say. */
  discriminator?: string
  /** How many times in a row the key was met. While the scope is stopped, a cooldown adds one at most. */
  count: number
  first: string
  last: string
  /**
   * - `counting`: met, and short of the threshold, so work continues.
   * - `open`: the scope takes no new item until `probeAt`.
   * - `due`: the cooldown has passed and no probe row holds the scope, so one item may be taken.
   * - `probing`: a probe row holds the scope.
   * - `judging`: a probe ran without meeting the condition, and no judgement row says so yet.
   */
  state: 'counting' | 'open' | 'due' | 'probing' | 'judging'
  /** When one item may be taken to find out whether the condition holds. Absent where a check does that. */
  probeAt?: string
  /** What the log says of its probes. Absent while counting, and where a check clears it instead. */
  probe?: ProbeState
  /** On a read-cleared condition: what the read that opened it found, and the cure. */
  report?: string
  /** What will show next whether it still holds. */
  next: NextTest
}

/** The probes of an open condition, as one read of the log shows them. */
export interface ProbeState {
  /** The identifier of the row that started the current cooldown, which a bid names. */
  occurrence?: string
  /** The item in work when the condition opened, the same in every cooldown. It is the probe only where an Igor can take no other. */
  item?: string
  /** Every probe row that has not ended, in storage order. */
  standing: readonly StandingProbe[]
  /** The one of them that holds the scope. */
  holder?: StandingProbe
  /** Whether a probe of the current cooldown has shown the condition gone, so none is bid for. */
  settled: boolean
  /** Cooldowns whose probes have an outcome that no judgement row records. */
  unjudged: readonly Unjudged[]
}

export interface StandingProbe {
  id: string
  /** The newest stamp of the row and its keepalives, in milliseconds. */
  newest: number
  /** Whether it names the current cooldown's occurrence, rather than an earlier one's. */
  current: boolean
}

export interface Unjudged {
  occurrence: string
  verdict: Verdict
  /** Every probe row of the cooldown, to be named in the judgement. */
  probes: readonly string[]
  /** Whether all of them have ended. Until then the cooldown is not judged. */
  ended: boolean
}

/** What a cooldown's probes showed: the fault is gone, or the scope stops for another cooldown. */
export type Verdict = 'clear' | 'stop'

/**
 * What will show next whether a condition still holds, and when, or why this Igor can name nothing that will.
 *
 * - `run`: it is still counting, and every run on its scope says.
 * - `read`: the next read of the seat files says.
 * - `check`: a check made each cycle says, and spends no item.
 * - `item`: the next item in its scope is its probe. With `at`, no item runs before that time. With
 *   `until`, no item runs on the seat before what it names holds.
 * - `seat probe`: a seat probe says, at `at`, which comes before any item may.
 * - `probe`: an item that probes it is under way.
 * - `judgement`: that item has run, and its outcome is not judged yet.
 * - `nothing`: this Igor cannot test it now with the item it has, and `why` says what prevents that.
 *   Another item or another Igor may be able to.
 */
export type NextTest =
  | { by: 'run' | 'read' | 'check' | 'probe' | 'judgement' }
  | { by: 'item'; at?: string; until?: string }
  | { by: 'seat probe'; at: string }
  | { by: 'nothing'; why: string }

/**
 * Facts that a caller gives because the execution log does not hold them. All but `showedGone` decide a
 * condition's next test. They have no default in the functions that take them, so that no caller forgets
 * them and reports a wrong next test. A caller with none to give passes `{}`.
 */
export interface Circumstances {
  /** When a seat probe could next test this seat's credential, in milliseconds. Undefined where none will. */
  seatProbeAt?: (seat: string) => number | undefined
  /** Whether the seat's usage could not be read, so that no item runs on it. */
  unread?: (seat: string) => boolean
  /** Whether this machine's clock is too far off for this Igor to take a probe of the condition. */
  clockOff?: (c: Pick<Condition, 'scope'>) => boolean
  /**
   * The item in hand, given where the Igor may yet take a different one. An item cannot be the probe of
   * a condition that opened while that item was in work, so the next test waits for a different item.
   */
  item?: string
  /**
   * The ids of an ended run's probe rows. `conditionsFrom` does not return a condition that the run
   * showed gone, though the log has no judgement of that probe yet.
   */
  showedGone?: readonly string[]
}

/** The one place that works out a condition's next test. */
function nextTest(c: Recorded, here: Circumstances, unusable: boolean): NextTest {
  if (c.state === 'counting') return { by: 'run' }
  if (isReadCleared(c.key)) return { by: 'read' }
  if (unusable) {
    const until = "until Igor can use the seat's file"
    // The Igor that made the probe may have gone. No other probe can take its place while the file is
    // unusable, so the sentence does not say that one is running.
    if (c.state === 'probing' || c.state === 'judging') return { by: 'nothing', why: `the log holds a probe of it, and no other can be made ${until}` }
    return { by: 'nothing', why: `its cooldown ${c.state === 'open' ? 'ends' : 'ended'} at ${c.probeAt}, but no item can probe it ${until}` }
  }
  if (c.state === 'probing') return { by: 'probe' }
  if (c.state === 'judging') return { by: 'judgement' }
  if (c.probeAt === undefined) return { by: 'check' }
  const { kind, name } = c.scope
  if (c.state === 'open') {
    const probe = kind === 'seat' && carriesDiscriminator(c.key) ? here.seatProbeAt?.(name) : undefined
    return probe !== undefined && probe < Date.parse(c.probeAt) ? { by: 'seat probe', at: new Date(probe).toISOString() } : { by: 'item', at: c.probeAt }
  }
  if (here.clockOff?.(c) === true) return { by: 'nothing', why: "this machine's clock is too far off to take its probe" }
  if (here.item !== undefined && c.probe?.item === here.item) {
    return { by: 'nothing', why: 'this item was in work when it opened, so it is the probe only where a cycle finds no other to take' }
  }
  return { by: 'item', ...(kind === 'seat' && here.unread?.(name) === true ? { until: "the seat's usage can be read" } : {}) }
}

/** Whether the next item in its scope would be its probe. */
export const dueAnItem = (c: Condition): boolean => c.next.by === 'item' && c.next.at === undefined

/** Whether the condition keeps its scope from taking a new item. */
export const stops = (c: Condition): boolean => c.next.by !== 'run' && !dueAnItem(c)

/** Whether this probe row has won its bid, so that its Igor may take the item. */
export const decides = (c: Recorded | undefined, id: string): boolean =>
  c?.probe?.holder?.id === id && c.probe.holder.current && !c.probe.settled

/** Whether a probe item is what shows the condition gone, rather than a check. */
const clearsByProbe = (scope: Scope): boolean => scope.kind !== 'igor'

/** A run row carries no `kind`. Every other row says what it is. */
const isRun = (row: SpendRecord): boolean => row.kind === undefined

/**
 * Whether a row is an outcome this condition can read. A check speaks only to its own key. A run
 * speaks to every condition on its role and its seat, because a run that did not meet a condition
 * is the observation that clears it. No row of another kind is an outcome.
 *
 * A run that exercised nothing speaks only to a condition it meets: see `exercisedNothing`. A run
 * that a stop ended speaks to none, whatever it had met.
 */
function observes(row: SpendRecord, key: string, scope: Scope): boolean {
  if (row.kind === 'check') return row.key === key
  if (!isRun(row) || row.stopped === true) return false
  if (exercisedNothing(row) && !meets(row, key)) return false
  if (scope.kind === 'role') return row.role === scope.name
  if (scope.kind === 'seat') return row.seat === scope.name
  return false
}

/**
 * Whether a run ended before it could exercise anything a condition is about. A run that started
 * no worker presented no credential and ran no command. One whose worker the model never answered
 * ran no command and heard nothing of its credential, and one whose credential the provider refused
 * ran no command either. Each such run is an occurrence of a condition it meets, such as
 * `seat:<id>:token` or `seat:<id>:credential`, and no evidence about any other. If it counted toward
 * every condition on its role and seat, it would clear conditions it never tested.
 */
const exercisedNothing = (row: SpendRecord): boolean =>
  row.workerless === true || row.unanswered === true || keysOf(row).some(carriesDiscriminator)

/**
 * Every key a run met: those in its `cures` and those its worker's denials name. Read from both,
 * because a run whose publish threw records its denials but no `cures` (a handoff carrying a cure
 * key is never deferred, and that item should be), and it met the key all the same.
 */
const keysOf = (row: SpendRecord): string[] => [
  ...(row.cures ?? []),
  ...(row.denials ?? []).flatMap((d) => (d.cure === undefined ? [] : [d.cure])),
]

const meets = (row: SpendRecord, key: string): boolean =>
  row.kind === 'check' ? row.met === true : keysOf(row).includes(key)

const discriminatorOf = (row: SpendRecord): string | undefined =>
  row.kind === 'check' ? row.discriminator : row.tokenFingerprint

/** Whether a row, by itself, shows an open condition gone. */
export type ClearsAtOnce = (row: SpendRecord, key: string) => boolean

/**
 * Whether a row clears an open condition at once, with no probe. A check that found a seat's
 * credential accepted does: a seat probe writes one when it gets a `rate_limit_event`. A row
 * that carries another discriminator clears the condition too, but `conditionOf` tests for that
 * itself, and this function returns false for such a row.
 */
export const clearsAtOnce: ClearsAtOnce = (row, key) =>
  row.kind === 'check' && row.key === key && row.met === false && scopeOf(key)?.kind === 'seat' && key.endsWith(':credential')

/**
 * The condition one key names, as the log stands, or nothing where it is not met.
 *
 * `rows` is the whole log in storage order. That order alone decides which row came first. Stamps
 * only say how long a cooldown has run and how old a probe row is.
 *
 * `current` is the discriminator the scope yields now, such as the hash of the token a seat is set
 * up with. A condition observed against another one is closed by that alone, with no cooldown and no
 * item. For a key that carries a discriminator, no condition is returned where the scope yields none:
 * a credential that cannot be named cannot be the one refused.
 *
 * The returned condition has no `next` field, because one key's rows don't show everything that decides
 * the next test. Use `conditionsFrom` for conditions with that field.
 */
export function conditionOf(
  rows: readonly SpendRecord[],
  key: string,
  settings: ConditionSettings,
  now: number,
  current?: string,
  clears: ClearsAtOnce = clearsAtOnce,
): Recorded | undefined {
  const found = recorded(rows, key, settings, now, clears)
  return found !== undefined && carriesDiscriminator(key) && found.discriminator !== current ? undefined : found
}

/** A condition as the log alone shows it. */
export type Recorded = Omit<Condition, 'next'>

function recorded(
  rows: readonly SpendRecord[],
  key: string,
  settings: ConditionSettings,
  now: number,
  clears: ClearsAtOnce = clearsAtOnce,
): Recorded | undefined {
  const scope = scopeOf(key)
  if (scope === undefined) return undefined
  if (isReadCleared(key)) return readCleared(rows, key, scope)
  const threshold = thresholdFor(key, settings)
  const { count, first, last, discriminator, cooldowns } = walk(rows, key, scope, threshold, clears)
  if (count === 0) return undefined

  const base = { key, scope, ...(discriminator === undefined ? {} : { discriminator }), count, first, last }
  if (count < threshold) return { ...base, state: 'counting' }
  // A condition on an Igor's own credential: `serve`'s mint attempt checks it and spends no item, so
  // the condition has no cooldown to wait out and no probe item to take.
  if (cooldowns === undefined) return { ...base, state: 'open' }

  const probe = probeState(rows, cooldowns)
  const cooldown = Math.min(settings.cooldownMs * 2 ** (count - threshold), settings.maxCooldownMs)
  const probeAt = Date.parse(last) + cooldown
  const timed = { ...base, probeAt: new Date(probeAt).toISOString(), probe }
  if (now < probeAt) return { ...timed, state: 'open' }
  return { ...timed, state: probe.holder !== undefined ? 'probing' : probe.settled ? 'judging' : 'due' }
}

/** A read-cleared condition, whose rows say only that a read opened it or that one cleared it. */
function readCleared(rows: readonly SpendRecord[], key: string, scope: Scope): Recorded | undefined {
  const own = rows.filter((row) => row.kind === 'check' && row.key === key)
  const since = own.slice(own.map((row) => row.met === true).lastIndexOf(false) + 1)
  const first = since[0]
  if (first === undefined) return undefined
  return {
    key, scope, count: since.length, first: first.at, last: since.at(-1)!.at, state: 'open',
    ...(first.report === undefined ? {} : { report: first.report }),
  }
}

/** A probe row, with what became of it. */
interface Probe {
  id: string
  /** The identifier of the row that started the cooldown it was bid for in. */
  occurrence?: string
  /** Where it lies in the log. */
  at: number
  /** The first row its item's run wrote after it. */
  run?: { at: number; row: SpendRecord }
  /** Where the row that ended it lies: that run row or a void row, whichever comes first. */
  end?: number
  /** Its cooldown was judged without it, which ends it. */
  givenUp?: true
  /** Its condition cleared, without a probe, before this row ended. Its run counts as any other's. */
  cleared?: true
}

/** One wait of a stopped scope, and the probes bid for in it. */
interface Cooldown {
  /** The row that started it. */
  occurrence: SpendRecord
  /** The identifiers a probe row may name it by: that row's, and any later row's counted as the
   *  same recurrence. */
  ids: ReadonlySet<string>
  probes: readonly Probe[]
  /** What its probes' runs showed, in storage order. */
  outcomes: readonly { verdict: Verdict; row: SpendRecord }[]
  judgement?: { at: number; row: SpendRecord }
}

interface Walk {
  count: number
  first: string
  last: string
  discriminator?: string
  /** Every cooldown since the condition opened, where it is open and clears by a probe. */
  cooldowns?: readonly Cooldown[]
}

/**
 * Reads the log forward for one key.
 *
 * While the condition is closed, consecutive outcomes that meet the key, observed against one
 * discriminator, are counted. One that does not meet it starts the count again, and so does one
 * observed against another discriminator, counting itself first.
 *
 * Once the count reaches the threshold, only its own probes count, until the condition closes and
 * counting begins again with the rows after the one that closed it.
 */
function walk(
  rows: readonly SpendRecord[],
  key: string,
  scope: Scope,
  threshold: number,
  clears: ClearsAtOnce,
): Walk {
  const named = carriesDiscriminator(key)
  const probes = probesOf(rows, key)
  /** The occurrences whose cooldowns are over. */
  const over = new Set<string>()
  let count = 0
  let first = ''
  let last = ''
  let discriminator: string | undefined

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!
    if (!observes(row, key, scope)) continue
    const met = meets(row, key)
    const probe = (row.probes ?? []).map((id) => probes.get(id)).find((p) => p !== undefined)
    let reopens = false
    if (probe !== undefined && probe.cleared !== true) {
      // A probe's run speaks to the cooldown it was bid for in and to nothing after it. Where a row
      // filed late has undone that cooldown, a run that met the condition opens the condition, alone
      // and whatever the threshold.
      reopens = met && probe.end === i && !(probe.occurrence !== undefined && over.has(probe.occurrence))
      if (!reopens) continue
    }
    const seen = named ? discriminatorOf(row) : undefined
    // A refusal row that carries no hash of its token neither counts nor clears. Nothing says whether
    // the seat still has the credential that was refused.
    if (met && named && seen === undefined) continue
    // A cooldown measured from a moment nothing can place never ends, so such a row ends the
    // occurrence rather than extending it.
    if (!met || !Number.isFinite(Date.parse(row.at))) {
      count = 0
      continue
    }
    if (count === 0 || seen !== discriminator) {
      count = 0
      first = row.at
      discriminator = seen
    }
    count = reopens ? threshold : count + 1
    last = row.at
    if (count < threshold || !clearsByProbe(scope)) continue

    const { cooldowns, closed } = stopped(rows, i, key, scope, discriminator, probes, over, clears)
    if (closed === undefined) {
      return {
        count: count + cooldowns.length - 1, first, last: cooldowns.at(-1)!.occurrence.at, cooldowns,
        ...(discriminator === undefined ? {} : { discriminator }),
      }
    }
    for (const id of cooldowns.flatMap((c) => [...c.ids])) over.add(id)
    count = 0
    i = closed
  }
  return { count, first, last, ...(discriminator === undefined ? {} : { discriminator }) }
}

/** The key's probe rows by identifier, each with the row that ended it. */
function probesOf(rows: readonly SpendRecord[], key: string): Map<string, Probe> {
  const probes = new Map<string, Probe>()
  rows.forEach((row, at) => {
    if (row.kind !== 'probe' || row.key !== key || row.void === true || row.id === undefined) return
    probes.set(row.id, { id: row.id, at, ...(row.occurrence === undefined ? {} : { occurrence: row.occurrence }) })
  })
  rows.forEach((row, at) => {
    if (row.kind === 'probe' && row.void === true) {
      // A void row ends the probe it names even where it comes earlier in the log: the store can accept a
      // probe row after its Igor gave it up and voided it.
      const probe = probes.get(row.probe ?? '')
      if (probe !== undefined) probe.end ??= at
    }
    if (!isRun(row)) return
    for (const id of row.probes ?? []) {
      const probe = probes.get(id)
      // A run row ahead of the probe row it names was not written by the run that row took: an Igor
      // starts the run minutes after its probe row lands.
      if (probe === undefined || probe.run !== undefined || at < probe.at) continue
      probe.run = { at, row }
      probe.end ??= at
    }
  })
  return probes
}

/**
 * The cooldowns from the row that opened a condition on. Where the condition has since closed,
 * `closed` is the last row already dealt with: counting begins again with the row after it.
 *
 * A cooldown's probes are those that name its occurrence. The first whose run met the condition
 * starts the next cooldown, unless this one was judged as clearing before that row landed. Every
 * other row counts as nothing.
 */
function stopped(
  rows: readonly SpendRecord[],
  opened: number,
  key: string,
  scope: Scope,
  discriminator: string | undefined,
  probes: ReadonlyMap<string, Probe>,
  /** The occurrences of cooldowns that were over before this condition opened. */
  over: ReadonlySet<string>,
  clears: ClearsAtOnce,
): { cooldowns: Cooldown[]; closed?: number } {
  const cleared = rows.findIndex((row, i) => i > opened && row.stopped !== true && (
    clears(row, key) ||
    (carriesDiscriminator(key) && observes(row, key, scope) && ![undefined, discriminator].includes(discriminatorOf(row)))
  ))
  const until = cleared === -1 ? rows.length : cleared
  const started = new Set<SpendRecord>()

  /** What a probe's run row shows of the condition, or nothing where it cannot say. */
  const outcomeOf = (row: SpendRecord): { verdict: Verdict; row: SpendRecord }[] => {
    if (!observes(row, key, scope)) return []
    if (!meets(row, key)) return [{ verdict: 'clear', row }]
    if (carriesDiscriminator(key) && discriminatorOf(row) === undefined) return []
    return Number.isFinite(Date.parse(row.at)) ? [{ verdict: 'stop', row }] : []
  }

  const cooldownAt = (occurrence: SpendRecord, same: readonly SpendRecord[]): Cooldown => {
    for (const row of [occurrence, ...same]) started.add(row)
    const ids = new Set([occurrence, ...same].flatMap((row) => row.id ?? []))
    const own = [...probes.values()].filter((p) => p.occurrence !== undefined && ids.has(p.occurrence))
    const at = rows.findIndex((row, i) =>
      i > opened && i < until && row.kind === 'judgement' && row.key === key && ids.has(row.occurrence ?? ''))
    const judgement = at === -1 ? undefined : { at, row: rows[at]! }
    if (judgement !== undefined) {
      for (const p of own) if (!(judgement.row.probes ?? []).includes(p.id)) p.givenUp = true
    }
    const ran = own
      .filter((p) => p.givenUp !== true && p.run !== undefined && p.run.at < until)
      .sort((a, b) => a.run!.at - b.run!.at)
    let outcomes = ran.filter((p) => p.end === p.run!.at).flatMap((p) => outcomeOf(p.run!.row))
    if (judgement?.row.verdict === 'stop' && !outcomes.some((o) => o.verdict === 'stop')) {
      // The judgement stands, though a void row filed late, ahead of the run it was made from, has
      // since become the end of that probe row. Which run it was made from shows in a later probe row,
      // if there is one, which names that run's row as its occurrence.
      const met = ran.flatMap((p) => outcomeOf(p.run!.row)).filter((o) => o.verdict === 'stop')
      const named = met.find((o) => [...probes.values()].some((p) => p.occurrence === o.row.id))
      outcomes = [named ?? met[0]].flatMap((o) => o ?? [])
    }
    return { occurrence, ids, probes: own, outcomes, ...(judgement === undefined ? {} : { judgement }) }
  }

  const cooldowns = [cooldownAt(rows[opened]!, [])]
  for (;;) {
    const { judgement, outcomes } = cooldowns.at(-1)!
    if (judgement?.row.verdict === 'clear') return { cooldowns, closed: judgement.at }
    // `started` keeps a log whose rows name one another in a circle from being followed for ever.
    const [next, ...same] = outcomes.filter((o) => o.verdict === 'stop' && !started.has(o.row)).map((o) => o.row)
    if (next === undefined) break
    cooldowns.push(cooldownAt(next, same))
  }
  if (cleared === -1) return { cooldowns }
  // Every probe row that names a row from before the clear has ended, though it landed after it, or
  // though a row filed late means the row it names starts no cooldown.
  const before = new Set(rows.slice(0, cleared).map((row) => row.id))
  for (const p of probes.values()) {
    if (p.occurrence === undefined || !before.has(p.occurrence) || over.has(p.occurrence)) continue
    if (p.givenUp !== true && (p.end === undefined || p.end >= cleared)) p.cleared = true
  }
  // The row that cleared it is read again: a refusal of a new credential is the first occurrence
  // of the next condition.
  return { cooldowns, closed: cleared - 1 }
}

function probeState(rows: readonly SpendRecord[], cooldowns: readonly Cooldown[]): ProbeState {
  const { occurrence, outcomes, probes: own } = cooldowns.at(-1)!
  const opened = cooldowns[0]!.occurrence
  const newest = new Map<string, number>()
  for (const row of rows) {
    const id = row.kind === 'keepalive' ? row.probe : row.kind === 'probe' && row.void !== true ? row.id : undefined
    const at = Date.parse(row.at)
    if (id !== undefined && Number.isFinite(at)) newest.set(id, Math.max(at, newest.get(id) ?? at))
  }
  const standing = cooldowns
    .flatMap((c) => c.probes)
    .filter((p) => p.end === undefined && p.givenUp !== true)
    .sort((a, b) => a.at - b.at)
    // A row with no stamp to read is as old as can be, so that it lapses rather than hold for good.
    .map((p) => ({ id: p.id, newest: newest.get(p.id) ?? 0, current: own.includes(p) }))
  const holder = standing.find((p) => !p.current) ?? standing[0]
  return {
    ...(occurrence.id === undefined ? {} : { occurrence: occurrence.id }),
    ...(opened.item === undefined ? {} : { item: opened.item }),
    standing,
    ...(holder === undefined ? {} : { holder }),
    settled: outcomes.length > 0,
    unjudged: cooldowns.flatMap((c) =>
      c.judgement !== undefined || c.outcomes.length === 0 || c.occurrence.id === undefined
        ? []
        : [{
            occurrence: c.occurrence.id,
            verdict: c.outcomes.some((o) => o.verdict === 'stop') ? ('stop' as const) : ('clear' as const),
            probes: c.probes.map((p) => p.id),
            ended: c.probes.every((p) => p.end !== undefined),
          }],
    ),
  }
}

/**
 * Every condition the log holds, open or counting.
 *
 * `current` gives, for the key of a condition on a credential, the hash of the credential its seat or App has
 * now.
 *
 * While the log has an open condition on a seat's file, the one on its credential stays open even where
 * no credential resolves: a credential that cannot be read is not shown to have been replaced.
 */
export function conditionsFrom(
  rows: readonly SpendRecord[],
  settings: ConditionSettings,
  now: number,
  current: (key: string) => string | undefined,
  here: Circumstances,
): Condition[] {
  const all = recordedConditions(rows, settings, now, here)
  return all.filter((c) => {
    const gone = c.probe?.unjudged.find((u) => u.occurrence === c.probe?.occurrence && u.verdict === 'clear')
    if (gone?.probes.some((id) => here.showedGone?.includes(id)) === true) return false
    const differs = otherCredential(c, current)
    return differs === undefined || (differs === 'unread' && c.scope.kind === 'seat' && fileUnusable(all, c.scope.name))
  })
}

/** How this machine's credential differs from the one a condition is on: this machine can read none (`unread`), or has another (`replaced`). */
export type OtherCredential = 'unread' | 'replaced'

const otherCredential = (c: Recorded, current: (key: string) => string | undefined): OtherCredential | undefined => {
  if (c.discriminator === undefined) return undefined
  const resolved = current(c.key)
  return resolved === undefined ? 'unread' : resolved === c.discriminator ? undefined : 'replaced'
}

/** A condition as the reports of open conditions show it. */
export interface ReportedCondition extends Condition {
  otherCredential?: OtherCredential
}

/**
 * Every condition the log holds, for a report. `conditionsFrom` drops a condition where this
 * machine now resolves another credential, and mostly also where it can read none. This keeps both and
 * marks them, so that each report can name them or leave them out.
 */
export const reportedConditions = (
  rows: readonly SpendRecord[],
  settings: ConditionSettings,
  now: number,
  current: (key: string) => string | undefined,
  here: Circumstances,
): ReportedCondition[] =>
  recordedConditions(rows, settings, now, here).map((c) => {
    const differs = otherCredential(c, current)
    return differs === undefined ? c : { ...c, otherCredential: differs }
  })

/**
 * Every condition the log holds, including one on a credential that the seat has since replaced. For a
 * caller that resolves a seat's credential only after it finds a condition open on that seat.
 */
export function recordedConditions(
  rows: readonly SpendRecord[],
  settings: ConditionSettings,
  now: number,
  here: Circumstances,
): Condition[] {
  const keys = new Set<string>()
  for (const row of rows) {
    if (row.kind === 'check' && row.key !== undefined) keys.add(row.key)
    if (isRun(row)) for (const key of keysOf(row)) keys.add(key)
  }
  const found = [...keys].flatMap((key) => recorded(rows, key, settings, now) ?? [])
  return found.map((c) => ({ ...c, next: nextTest(c, here, c.scope.kind === 'seat' && fileUnusable(found, c.scope.name)) }))
}

/** Whether a seat is under the condition that its file is malformed, or that its token does not decrypt. */
export const fileUnusable = (conditions: readonly Pick<Condition, 'key'>[], seat: string): boolean =>
  conditions.some((c) => c.key === fileKey(seat) || c.key === decryptKey(seat))

/** The conditions that stop a role on its own: those on the role and on the Igor acting as it. */
export function roleConditions(conditions: readonly Condition[], role: string): Condition[] {
  return conditions.filter((c) => c.scope.name === role && (c.scope.kind === 'role' || c.scope.kind === 'igor'))
}

/** What a person would change to cure the key, in words that name where. */
export function cureFor(key: string): string {
  const scope = scopeOf(key)
  const setting = key.slice(key.lastIndexOf(':') + 1)
  if (scope?.kind === 'role' && setting === 'commands') {
    return `role "${scope.name}"'s \`commands\` allowing the command the sandbox refused`
  }
  if (scope?.kind === 'role' && setting === 'allow') {
    return `role "${scope.name}"'s \`allow\` granting the action it was refused`
  }
  if (scope?.kind === 'seat' && setting === 'token') {
    return `the seat's token being set, in \`${variableOf(scope.name)}\`, where the Igor runs`
  }
  if (scope?.kind === 'seat' && setting === 'decrypt') {
    return `re-lending the seat with \`igor seat add ${scope.name}\`, or fixing the server's seat key`
  }
  if (scope?.kind === 'seat' && setting === 'file') return `fixing or removing \`seats/${scope.name}.yaml\``
  if (scope?.kind === 'seats') return 'renaming or removing the file under `seats/` whose name is not a seat id'
  if (scope?.kind === 'seat' && setting === 'credential') {
    return (
      `a different credential resolving for seat "${scope.name}", which clears it at once, or a ` +
      `probe on this one that the provider does not refuse`
    )
  }
  if (scope?.kind === 'igor') return `GitHub minting a token for the App "${scope.name}" again`
  return `a change to \`${key}\``
}

/** A condition's next test, as a clause to put after the words that say how often and when it was met. */
function saysNext(next: NextTest): string {
  const why = 'to find out whether it still holds'
  switch (next.by) {
    case 'nothing': return next.why
    case 'probe': return `a probe item is running ${why}`
    case 'judgement': return 'a probe item ran without meeting it, and the log is read again before it is cleared'
    case 'seat probe': return `a seat probe is due at ${next.at} ${why}`
    case 'item':
      if (next.at !== undefined) return `one item is let through at ${next.at} ${why}`
      return next.until === undefined ? `the next item taken under it is its probe, ${why}` : `no item can probe it until ${next.until}`
    default: return 'it is checked again each cycle without spending an item'
  }
}

/** What clears a condition of any kind, in a sentence. */
export function clearedBy(key: string): string {
  const scope = scopeOf(key)
  const read = 'It clears when a running `igor serve`, not this command, makes a lore read that'
  if (scope?.kind === 'seats') return `${read} finds a seat id in the name of every seat file`
  if (scope?.kind === 'igor') return 'It clears when GitHub mints a token for the App again'
  if (scope?.kind === 'seat' && isReadCleared(key)) {
    return `${read} ${key === decryptKey(scope.name) ? 'decrypts' : 'finds no fault in'} \`seats/${scope.name}.yaml\`, or finds the file removed`
  }
  if (scope?.kind === 'seat' && carriesDiscriminator(key)) {
    return 'A different credential resolving for this seat clears it at once, and so does a probe of this one that the provider accepts'
  }
  const passes = key.endsWith(':commands') ? 'is refused no command' : 'does not meet it again'
  return `It clears when the model answers the run of a probe item, and that run ${passes}`
}

/** What an open condition stops or keeps out of use, or that it does neither: "stops role …". The condition is the subject, which the caller adds. */
function effectOf(c: Condition): string {
  const { kind, name } = c.scope
  if (kind === 'seats') return 'stops no role and keeps no seat out of use'
  if (isReadCleared(c.key)) return `keeps seat "${name}" out of use for every Igor, and stops no role by itself`
  if (!stops(c)) return `has served its cooldown, so it does not stop ${kind} "${name}" now`
  if (kind === 'igor') return `stops the Igor that acts as the App "${name}"`
  return kind === 'role' ? `stops role "${name}"` : `keeps seat "${name}" out of use`
}

const UNCHECKED = 'This machine could not check the credential'

/**
 * An open condition of this Igor, as the cycle report names it. For a condition on a seat it does not
 * say what tests it next: that depends on whether the seat's usage can be read and on which machine
 * holds the seat's token, and the report knows neither.
 */
export const describeForCycle = (c: ReportedCondition): string => {
  const text = c.scope.kind === 'seat' && !isReadCleared(c.key) ? `${met(c)}. Cured by ${cureFor(c.key)}` : describeCondition(c)
  return `${effectOf(c)}: ${text}${c.otherCredential === 'unread' ? `. ${UNCHECKED}` : ''}`
}

/** One open condition, as `igor conditions` lists it. */
export function describeForListing(c: ReportedCondition): string {
  const credential = c.scope.kind === 'seat' ? c.otherCredential : undefined
  return [
    `\`${c.key}\` ${effectOf(c)}`,
    isReadCleared(c.key)
      ? `Open since ${c.first}${c.report === undefined ? '' : `: ${c.report.replace(/\.$/, '')}`}`
      : `Met ${c.count} time${c.count === 1 ? '' : 's'} in a row, the most recent at ${c.last}`,
    `Cured by ${cureFor(c.key)}`,
    ...(c.probeAt === undefined
      ? []
      // A seat probe is named only where it comes before the cooldown ends. In every other state the listing
      // names the cooldown's end, and does not say that the next item is the probe: whether an item can run
      // on the seat depends on its usage, which `igor conditions` has not read.
      : c.next.by === 'seat probe'
        ? [capitalised(saysNext(c.next))]
        : [`Its cooldown passes at ${c.probeAt}, when its probe can first run`]),
    clearedBy(c.key),
    ...(credential === 'unread' ? [UNCHECKED] : []),
    ...(credential === 'replaced'
      ? ['This machine resolves another credential for the seat, and for an Igor that uses that one the condition is closed']
      : []),
  ].join('. ')
}

/** The condition for a report: how often and when it was met, its next test, and what cures it. One that a read clears gives its own report and its cure. */
export function describeCondition(c: Condition): string {
  if (isReadCleared(c.key)) {
    return `\`${c.key}\` open since ${c.first}${c.report === undefined ? '' : `: ${c.report.replace(/\.$/, '')}`}. Cured by ${cureFor(c.key)}`
  }
  return `${met(c)}; ${saysNext(c.next)}. Cured by ${cureFor(c.key)}`
}

const met = (c: Condition): string => `\`${c.key}\` met ${c.count} time${c.count === 1 ? '' : 's'} in a row, the most recent at ${c.last}`

/**
 * Why a condition stops its seat, for the gate's reasons and the budget report: how often and when it
 * was met, and its next test. One that a read clears gives its own report alone. Only a refused
 * credential's text also says what clears it.
 */
export function describeStop(c: Condition): string {
  if (isReadCleared(c.key)) return c.report ?? `\`${c.key}\` is open`
  const refused = c.key.endsWith(':credential')
  const what = refused
    ? `the provider refused this credential ${c.count} ${c.count === 1 ? 'time' : 'times'} in a row, the last one counted at ${c.last}`
    : `\`${c.key}\` was met on the last ${c.count} runs, the most recent at ${c.last}`
  return `${what}. ${capitalised(saysNext(c.next))}${refused ? `. ${clearedBy(c.key)}` : ''}`
}

const capitalised = (text: string): string => `${text[0]!.toUpperCase()}${text.slice(1)}`

/** How an open condition stands on its seat, for a report: whether it stops the seat, and what clears it. */
export function standing(c: ReportedCondition): string {
  const waits = c.next.by === 'item' && c.next.until !== undefined
  const how = stops(c)
    ? `stopped on \`${c.key}\`: ${describeStop(c)}`
    : `\`${c.key}\` ${waits ? 'has served its cooldown' : 'is due a probe'}, so it does not stop the seat now: ${saysNext(c.next)}`
  const clears = clearedBy(c.key)
  return [how.replace(/\.$/, ''), ...(how.includes(clears) ? [] : [clears]), ...(c.otherCredential === 'unread' ? [UNCHECKED] : [])].join('. ')
}
