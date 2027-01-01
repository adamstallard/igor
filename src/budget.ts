import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { WINDOW_LENGTH, type NoFigure, type Observation, type SeatBound, type SeatBounds } from './capacity.js'
import { decryptKey, describeCondition, fileKey, FILENAME_KEY, isReadCleared, probeable, stops, type Condition } from './conditions.js'
import { resolveRecentReset } from './reset.js'
import { printable } from './printable.js'
import { isLogin, type SeatFault, type SeatFile } from './seat-file.js'
import { RUN_TOKEN, runSeatId } from './seat-token.js'

/**
 * Seats, and what an Igor is allowed to spend.
 *
 * How much of a seat is gone is answered in one of two ways, and which one a seat gets depends
 * on its credential.
 *
 * Where `claude -p '/usage'` answers the question, it is asked whenever it
 * matters and the answer is never stored: it costs nothing, it comes from that seat's own
 * token, and it counts the owner's consumption as well as Igor's. That path works in **percent
 * of the limit**, the unit the provider exposes.
 *
 * A `setup-token` credential resolves no subscription, so the provider reports no percentages
 * to it at all. Such a seat is judged on the readings the capacity log holds, each a percent of
 * the limit as well. The gate reads no log itself: `SeatBounds` hands it the newest reading of
 * each window that has not reset since. Dollars apportion a shared seat between roles and decide
 * nothing else.
 */

export class BudgetError extends Error {}

/**
 * A seat whose credential authenticates locally and carries no subscription, so no window will
 * ever be reported against it however often it is asked.
 *
 * Such a seat is judged on the log's readings, and so is one whose token variable is unset or
 * empty (`SeatUsage.tokenless`). Where the live `/usage` call fails in any other way, such as a
 * `claude` that is not on the path, the seat is passed over. Were it judged on the log, the gate
 * would choose it, and an Igor would claim an item with it every cycle and fail.
 *
 * What this does **not** separate is a valid `setup-token` from a revoked one. For a
 * `setup-token`, neither `/usage` nor `claude auth status` asks the provider anything, so both
 * answer identically for either. The record
 * of runs and seat probes the provider refused is what tells them apart: a seat's credential condition
 * (`credentialCure`).
 */
export class SeatUnmeasurableError extends BudgetError {}

export const EXECUTIONS_PATH = 'executions.ndjson'

/**
 * Where a seat's token comes from: the variable that holds it, or its file's ciphertext. No field
 * holds a decrypted token, so printing or serialising a seat never shows one.
 */
export interface TokenSource {
  /** Environment variable holding the token, from `claude setup-token`. */
  tokenEnv?: string
  /** The token as a lent seat's file carries it, encrypted. */
  encryptedToken?: string
  /**
   * The token Igor decrypted from the ciphertext the last time it read the seat's file. Throws,
   * saying why, where that read could not decrypt it. Absent where Igor decrypts no lent seat.
   */
  held?: () => string
}

export interface Seat extends SeatFile, TokenSource {}

/**
 * The token a source gives. It never decrypts: a lent seat's token is the one already held.
 *
 * Throws a message meant to follow a subject a caller supplies, such as `seat "x"`, so
 * `readUsage` and `workerEnv` keep their own wording around one resolution.
 */
export function resolveToken(source: TokenSource, env: NodeJS.ProcessEnv): string {
  if (source.held !== undefined) return source.held()
  if (source.tokenEnv === undefined) throw new Error('carries an encrypted token, and nothing has decrypted it')
  const token = env[source.tokenEnv]
  if (token === undefined || token === '') {
    throw new Error(
      `reads its token from ${source.tokenEnv}, which is ${token === undefined ? 'not set' : 'empty'}. ` +
        `Run \`claude setup-token\` signed in as that seat and export it.`,
    )
  }
  return token
}

/**
 * Which credential a run used, in a form safe to commit.
 *
 * `executions.ndjson` is committed to the destination repository, which other people can read,
 * so nothing derived from a token may be reversible. A full SHA-256 is not: the token is high-entropy, so there is nothing to guess
 * back from the digest. A prefix or a suffix would be credential material itself.
 *
 * Hex in full, never truncated. A short digest is cheap to collide, and a collision reads as
 * "the same credential resolved", which decides whether a credential condition still holds.
 */
export function fingerprintToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

/** The variables Claude Code takes a credential from. A seat's token goes in the first. */
export const CREDENTIAL_VARIABLES = ['CLAUDE_CODE_OAUTH_TOKEN', 'ANTHROPIC_API_KEY'] as const

/**
 * The key a run mints where the provider refused the seat's credential outright.
 *
 * A cure key because a person replacing the credential is what ends it, and naming one keeps
 * the item out of the deferral record: the item was never the problem.
 */
export function credentialCure(seat: string): string {
  return `seat:${seat}:credential`
}

/** The seats an Igor may spend, and what is wrong with each malformed seat file. */
export interface OrgBudget {
  seats: Seat[]
  /** Seat files that are malformed. No role draws on their seats. */
  faults: SeatFault[]
  /** Lent seats this Igor decrypts no token for, because its workers have no user of their own. */
  unused?: Seat[]
  /** Set under `igor run`, whose one seat serves whatever role it runs, with no reserve held back. */
  local?: true
}

/** Whether `igor serve` runs each worker as a user of its own, who cannot read the seat key. */
export const WORKER_USERS = false

/**
 * The seats an Igor may use. Where its workers run as its own user, lent seats are left out: such a
 * worker could read the seat key, and with it every lent token.
 */
export function usableSeats(budget: OrgBudget, workerUsers: boolean = WORKER_USERS): OrgBudget {
  if (workerUsers) return budget
  return {
    ...budget,
    seats: budget.seats.filter((s) => s.encryptedToken === undefined),
    unused: [...(budget.unused ?? []), ...budget.seats.filter((s) => s.encryptedToken !== undefined)],
  }
}

/** The budget of `igor run`: one seat with no file, whose token is `IGOR_RUN_TOKEN`. */
export function localBudget(env: NodeJS.ProcessEnv): OrgBudget {
  const token = env[RUN_TOKEN]
  if (token === undefined || token === '') {
    throw new BudgetError(
      `igor run needs a Claude token in ${RUN_TOKEN}. It spends that token and no other. To create one:\n` +
        '  1. In another terminal, run: claude setup-token\n' +
        '  2. Sign in with the Claude account whose subscription igor run should spend.\n' +
        `  3. Copy the token it prints, set ${RUN_TOKEN} to it, and run igor run again.`,
    )
  }
  return { seats: [{ id: runSeatId(fingerprintToken(token)), reserve: 0, roles: [], tokenEnv: RUN_TOKEN }], faults: [], local: true }
}

/** What serves a role: the seats it may draw on, and the malformed files that keep seats from it. */
export interface Serving {
  seats: Seat[]
  /** Malformed files of seats that serve the role. */
  faults: SeatFault[]
  /** Malformed files that may be meant for any role, where nothing else is known to serve this one. */
  unread: SeatFault[]
}

/** The seats whose files list the role, or the one of them its `seat` names. */
export function seatsServing(budget: OrgBudget, role: { name: string; seat?: string }): Serving {
  if (budget.local === true) return { seats: budget.seats, faults: [], unread: [] }
  const named = role.seat
  const lists = (s: { roles?: string[] }): boolean => s.roles?.includes(role.name) === true
  const listed = [...budget.seats, ...budget.faults, ...(budget.unused ?? [])].some(lists)
  const unread = listed ? [] : budget.faults.filter((f) => f.roles === undefined)
  if (named !== undefined) {
    // The named seat's malformed file is this role's fault whether or not the file's roles can be
    // read, since the role may draw on no other seat.
    const faults = budget.faults.filter((f) => f.id === named)
    return { seats: budget.seats.filter((s) => s.id === named && lists(s)), faults, unread: faults.length > 0 ? [] : unread }
  }
  return { seats: budget.seats.filter(lists), faults: budget.faults.filter(lists), unread }
}

export type Window = 'session' | 'week'

export interface Limit {
  percentUsed: number
  resetsAt?: string
}

export interface Usage {
  session: Limit
  week: Limit
  /**
   * Per-model weekly limits, which exist alongside the all-models one. Recorded rather than
   * enforced: a fleet concentrated on one model can exhaust a limit the other figures do not
   * show, and leaving it out of the report would make that failure unexplainable.
   */
  perModel: { model: string; percentUsed: number; resetsAt?: string }[]
}

/**
 * A row of `executions.ndjson`.
 *
 * A run carries no `kind`. Every other row does, and is a condition row: something no run shows.
 * Readers that count runs read `loadSpend`, which leaves those out.
 */
export interface SpendRecord {
  at: string
  /** Unique to the row, and how another row names it. */
  id?: string
  /**
   * - `probe`: an Igor asks to take the one item a condition's cooldown lets through. With `void`,
   *   the row asks for nothing: it ends the probe row whose id its `probe` field holds.
   * - `keepalive`: the Igor that wrote the probe row `probe` names is still working its item.
   * - `judgement`: what the probes of one cooldown showed, in `verdict`.
   * - `check`: an observation of one condition that spent no item, such as `serve`'s mint
   *   attempt for its App, or a read of a seat's file. `met` is true where the check found the
   *   condition holding.
   * - `seat-probe`: a seat probe, with its cost and its `answer`. It is spend on its seat and no
   *   role's, and it counts toward no condition.
   */
  kind?: 'probe' | 'keepalive' | 'judgement' | 'check' | 'seat-probe'
  seat?: string
  role?: string
  costUsd?: number
  /** Cure keys the run minted. */
  cures?: readonly string[]
  /**
   * Commands the sandbox refused the run's worker, each with the key that would cure it. The run
   * met each key named here, even where `cures` is absent: a run whose publish threw records no
   * `cures`, so that its item is deferred, but keeps its denials.
   */
  denials?: readonly { cure?: string }[]
  /** On a run whose `cures` include `seat:<id>:credential`: a full hash of the refused credential. */
  tokenFingerprint?: string
  /** On a run that started no worker: it observes only the conditions it meets. */
  workerless?: boolean
  /** On a run whose worker ended before the model answered it: the run counts only toward the conditions it meets. */
  unanswered?: boolean
  /** The item a run worked, or the item a probe row says is the probe. */
  item?: string
  /** On a condition row: the cure key it is about. */
  key?: string
  /** On a check: whether it met the condition. */
  met?: boolean
  /** On a check that opened a read-cleared condition: what the read found, and the cure. */
  report?: string
  /** On a check: what it was observed against, where the key does not say. */
  discriminator?: string
  /** On a probe or a judgement: the row that started the cooldown it belongs to. */
  occurrence?: string
  /** On a probe: this row ends the one `probe` names. */
  void?: boolean
  /** On a void row or a keepalive: the probe row it is about. */
  probe?: string
  /**
   * On a run: the probe rows by which its Igor took the item. On a judgement: every probe row of
   * the cooldown it judges.
   */
  probes?: readonly string[]
  /** On a judgement: whether the condition clears, or stops its scope for another cooldown. */
  verdict?: 'clear' | 'stop'
  /** On a run that a stop ended, a condition's or a person's. It observes no condition. */
  stopped?: boolean
  /** On a seat probe: what the provider answered. */
  answer?: ProbeAnswer
  /** On a seat probe: nothing was spawned, because its directories failed their check or could not be made. */
  notSpawned?: boolean
}

/**
 * What a seat probe got back: a readable `rate_limit_event`, a refusal for a usage limit, an
 * authentication failure, or none of these.
 */
export type ProbeAnswer = 'event' | 'limit' | 'auth' | 'none'

const LINE = /^Current (session|week)(?:\s*\(([^)]+)\))?:\s*(\d+(?:\.\d+)?)%\s*used(?:\s*·\s*resets\s+(.+?))?\s*$/gim

/**
 * Reads the shapes `/usage` prints. Unrecognised lines are ignored rather than fatal: the
 * format is not a contract, and a new line in it should not take the budget report down.
 */
export function parseUsage(text: string): Usage {
  const usage: Usage = { session: { percentUsed: 0 }, week: { percentUsed: 0 }, perModel: [] }
  let recognised = false

  for (const m of text.matchAll(LINE)) {
    const [, kind, qualifier, percent, resets] = m
    const limit: Limit = {
      percentUsed: Number(percent),
      ...(resets === undefined ? {} : { resetsAt: resets.trim() }),
    }
    recognised = true
    if (kind === 'session') {
      usage.session = limit
    } else if (qualifier === undefined || /all models/i.test(qualifier)) {
      usage.week = limit
    } else {
      usage.perModel.push({ model: qualifier, ...limit })
    }
  }

  if (!recognised) throw new BudgetError(`no usage figures in output: ${text.slice(0, 200)}`)
  return usage
}

export function limitFor(usage: Usage, window: Window): Limit {
  return window === 'session' ? usage.session : usage.week
}

function runUsage(env: NodeJS.ProcessEnv): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('claude', ['-p', '/usage', '--output-format', 'json', '--allowed-tools', ''], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    let out = ''
    let err = ''
    child.stdout.on('data', (c) => (out += c))
    child.stderr.on('data', (c) => (err += c))
    child.on('error', reject)
    child.on('close', (code) => {
      if (code !== 0) return reject(new BudgetError(err.trim() || `claude exited ${code}`))
      try {
        resolve((JSON.parse(out) as { result?: string }).result ?? '')
      } catch {
        reject(new BudgetError(`unparseable output from claude: ${out.slice(0, 200)}`))
      }
    })
  })
}

/**
 * Asks the seat's own credential.
 *
 * A seat naming a token source it cannot read is an error, never a fall-through to whatever
 * login happens to be ambient. Reading one seat and recording it as another is exactly the
 * mistake asking-per-seat exists to make impossible.
 */
export async function readUsage(
  seat: Seat,
  env: NodeJS.ProcessEnv = process.env,
  run: (env: NodeJS.ProcessEnv) => Promise<string> = runUsage,
  describe: (env: NodeJS.ProcessEnv) => Promise<AuthContext | undefined> = runAuthStatus,
): Promise<Usage> {
  let token: string
  try {
    token = resolveToken(seat, env)
  } catch (e) {
    throw new BudgetError(`seat "${seat.id}" ${(e as Error).message}`)
  }
  return usageUnder(token, env, seat.id, run, describe)
}

/**
 * The reading itself, once the credential is in hand.
 *
 * A function separate from resolving the token, so `readAllSeats` can resolve once and keep the
 * hash of what it resolved.
 */
async function usageUnder(
  token: string,
  env: NodeJS.ProcessEnv,
  seatId: string,
  run: (env: NodeJS.ProcessEnv) => Promise<string> = runUsage,
  describe: (env: NodeJS.ProcessEnv) => Promise<AuthContext | undefined> = runAuthStatus,
): Promise<Usage> {
  const childEnv = { ...env }
  for (const name of CREDENTIAL_VARIABLES) delete childEnv[name]
  childEnv['CLAUDE_CODE_OAUTH_TOKEN'] = token

  // Outside the try: a command that failed to run is already its own message, and running it
  // through the diagnosis below would relabel it as something it is not.
  const text = await run(childEnv)
  try {
    return parseUsage(text)
  } catch (error) {
    if (!(error instanceof BudgetError)) throw error
    const auth = await describe(childEnv)
    if (auth === undefined || hasSubscription(auth)) throw error
    throw new SeatUnmeasurableError(
      `seat "${seatId}" is authenticated${auth.authMethod === undefined ? '' : ` as ${auth.authMethod}`} ` +
        `but its credential carries no subscription, so \`/usage\` reports no window to it. ` +
        `The seat can still spend.`,
    )
  }
}

/** The part of `claude auth status` that decides whether a window can exist. */
export interface AuthContext {
  authMethod?: string
  subscriptionType?: string
}

/**
 * Whether a credential resolves to a subscription at all.
 *
 * Measured: an interactive login reports `authMethod: "claude.ai"` with a `subscriptionType`,
 * while a `claude setup-token` credential reports `authMethod: "oauth_token"` and no identity
 * fields whatever. `/usage` reports windows against a subscription, so the second gets a
 * session cost summary instead and `parseUsage` finds no figures in it.
 *
 * Without this the seat is reported unreadable with the text of the cost summary attached,
 * which reads like a parser that needs fixing rather than a credential that cannot answer.
 */
export function hasSubscription(auth: AuthContext): boolean {
  return typeof auth.subscriptionType === 'string' && auth.subscriptionType !== ''
}

/** Never rejects: a diagnosis that fails leaves the original error standing, never replaces it. */
function runAuthStatus(env: NodeJS.ProcessEnv): Promise<AuthContext | undefined> {
  return new Promise((resolve) => {
    const child = spawn('claude', ['auth', 'status'], { env, stdio: ['ignore', 'pipe', 'ignore'] })
    child.stdout.setEncoding('utf8')
    let out = ''
    child.stdout.on('data', (c) => (out += c))
    child.on('error', () => resolve(undefined))
    child.on('close', () => {
      try {
        resolve(JSON.parse(out) as AuthContext)
      } catch {
        resolve(undefined)
      }
    })
  })
}

export interface SeatUsage {
  seat: Seat
  usage?: Usage
  error?: string
  /** No window was reported to the seat, and what the log records of it may still decide: its
   *  credential answered and carries no subscription, or it is `tokenless`. Unset for every other failure,
   *  where the credential itself is in doubt and nothing a record says makes the seat safe to
   *  spend. */
  unmeasured?: boolean
  /**
   * The seat's token variable is unset or empty. That alone takes no seat out, so the seat is judged on its
   * recorded readings. Work given to it fails before it starts, naming the variable, so that somebody
   * sets it. The gate therefore chooses it only where it can choose no seat that has a token.
   */
  tokenless?: boolean
  /** The key at this path could not be read by the person running the command, so whether this
   *  lent seat's token decrypts was not checked. */
  notChecked?: string
  /** A full hash of the seat's token, so a condition observed against another one is seen to be
   *  cured. Absent where no token could be had. */
  fingerprint?: string
}

/** A hash of the token a worker on this seat would get now, or undefined where there is none. */
export function seatCredential(seat: Seat, env: NodeJS.ProcessEnv = process.env): string | undefined {
  try {
    return fingerprintToken(resolveToken(seat, env))
  } catch {
    return undefined
  }
}

/** Tolerates individual failures, so one bad token does not blind the whole report. */
export async function readAllSeats(
  seats: readonly Seat[],
  env: NodeJS.ProcessEnv = process.env,
  run?: (env: NodeJS.ProcessEnv) => Promise<string>,
  describe?: (env: NodeJS.ProcessEnv) => Promise<AuthContext | undefined>,
): Promise<SeatUsage[]> {
  return Promise.all(
    seats.map(async (seat) => {
      // Resolved here rather than inside the reading, because the hash has to survive a reading
      // that throws: a refused credential is exactly the one whose reading fails.
      let token: string
      try {
        token = resolveToken(seat, env)
      } catch (e) {
        return {
          seat,
          error: `seat "${seat.id}" ${(e as Error).message}`,
          ...(seat.tokenEnv === undefined ? {} : { unmeasured: true, tokenless: true }),
        }
      }
      const fingerprint = fingerprintToken(token)
      try {
        return { seat, fingerprint, usage: await usageUnder(token, env, seat.id, run, describe) }
      } catch (e) {
        return {
          seat,
          fingerprint,
          error: e instanceof Error ? e.message : String(e),
          ...(e instanceof SeatUnmeasurableError ? { unmeasured: true } : {}),
        }
      }
    }),
  )
}

export interface SeatStatus {
  seat: Seat
  window: Window
  percentUsed: number
  reservePercent: number
  /** The window's reserve line at `now`, in percent of the window. */
  linePercent: number
  /** Percentage points between the reading and the line, and 0 at or past it. */
  headroomPercent: number
  /** The reset as the provider printed it. */
  resetsAt?: string
  /** The same reset as an ISO instant, where the phrase resolves. */
  resolvedReset?: string
}

/**
 * One window of a seat whose usage was read live, against its reserve line. `reserve` is the
 * `r` of the line and is used as given. It defaults to the seat's own, and a caller judging the
 * seat for a role passes `reserveFor`'s result.
 */
export function seatStatus(
  seat: Seat,
  usage: Usage,
  window: Window,
  now: string = Temporal.Now.instant().toString({ fractionalSecondDigits: 3 }),
  reserve: number = seat.reserve,
): SeatStatus {
  const limit = limitFor(usage, window)
  const resolved =
    limit.resetsAt === undefined ? undefined : resetInstant(limit.resetsAt, now)?.toString({ fractionalSecondDigits: 3 })
  const linePercent = lineFor(reserve, resolved, WINDOW_LENGTH[window], now) * 100
  return {
    seat,
    window,
    percentUsed: limit.percentUsed,
    reservePercent: reserve * 100,
    linePercent,
    headroomPercent: Math.max(0, linePercent - limit.percentUsed),
    ...(limit.resetsAt === undefined ? {} : { resetsAt: limit.resetsAt }),
    ...(resolved === undefined ? {} : { resolvedReset: resolved }),
  }
}

/**
 * Whether the gate may spend this seat, asked at the precision the report prints.
 *
 * The line less the reading is float arithmetic, and at a 0.57 reserve and 43% used, with the
 * whole reserve held, it lands on 7.1e-15 rather than on nothing. A bare `> 0` spends a seat
 * sitting exactly on its line while its row reads `0%`: the report and the gate saying opposite
 * things about the same seat, with nothing on the row to show it. This function and `percent`,
 * which prints the figure, round to the same `PERCENT_DP`, so a sliver too small to print is
 * refused as the nothing it prints as.
 *
 * The rounding is here and not in `seatStatus`, so `headroomPercent` itself stays unrounded for
 * whatever else reads it.
 */
export const hasHeadroom = (s: SeatStatus): boolean => Number(s.headroomPercent.toFixed(PERCENT_DP)) > 0

export function spendByRole(
  records: readonly SpendRecord[],
  seat: string,
): { total: number; byRole: Map<string, number> } {
  const byRole = new Map<string, number>()
  let total = 0
  for (const r of records) {
    if (r.seat !== seat) continue
    const cost = r.costUsd ?? 0
    const role = r.role ?? '(unknown)'
    total += cost
    byRole.set(role, (byRole.get(role) ?? 0) + cost)
  }
  return { total, byRole }
}

/**
 * A role's share of the seat, in percentage points of the limit.
 *
 * Igor knows what each role cost in dollars and what fraction of the limit is gone, but not
 * the rate between them. Their ratio suffices: a role responsible for half of Igor's spend
 * accounts for half of Igor's share of the limit. On a seat a person also uses this counts
 * only Igor's consumption, which is the part a ceiling is meant to bound.
 */
export function roleSharePercent(
  records: readonly SpendRecord[],
  seat: string,
  role: string,
  percentUsed: number,
): number {
  const { total, byRole } = spendByRole(records, seat)
  if (total <= 0) return 0
  return ((byRole.get(role) ?? 0) / total) * percentUsed
}

/**
 * What became of a seat the gate looked at, in a word rather than a sentence.
 *
 * `why` is for a person and cannot be branched on: code that built a handoff by matching its
 * prose would be guessing at a distinction the gate already knows. Each verdict sends its
 * reader somewhere different: `spent` to a clock, `credential` to configuration, `holding` to
 * the hour the line passes the reading, `unread` to a run or a seat probe that reads the seat,
 * `share` to the role's own ceiling. A caller told only that no seat was chosen
 * cannot tell which of these to look at.
 *
 * New members are expected: a new reason to pass a seat over gets a member here and a case
 * wherever this is switched on. `credential` and `rejected` are the pair that most needs keeping
 * apart: one is a token
 * this machine could not read, the other a token the provider read and refused, and they are
 * fixed by different people in different places. `decrypt` is a lent seat whose token Igor could
 * not decrypt, and `file` a seat whose file is malformed. `outranked` is a seat that could be
 * spent while another had more headroom.
 */
export type SeatVerdict =
  | 'chosen'
  | 'outranked'
  | 'absent'
  | 'credential'
  | 'decrypt'
  | 'file'
  | 'rejected'
  | 'unread'
  | 'holding'
  | 'spent'
  | 'share'

export interface Choice {
  seat?: Seat
  reason: string
  /** Every seat considered, by id, with why each was passed over. `conditions` holds the open
   *  conditions, where they are the reason. */
  considered: { seat: string; why: string; verdict: SeatVerdict; conditions?: readonly Condition[] }[]
  /** The keys of the chosen seat's conditions whose cooldown has passed: this item is their probe. */
  probes?: string[]
}

/**
 * What stopped a role's seats, where none was chosen.
 *
 * `spent` wins outright: where one seat really ran out, the role's budget is what ran out,
 * whatever else is wrong with its other seats. Then `holding`, because a seat holding back
 * its reserve comes back on a clock as a spent one does, and then `share`, because a role at its
 * own ceiling is the next most specific thing to say: without it, another seat's unreadable token
 * could come first, and the sentence would say nothing had been spent on a seat whose spend was
 * the whole problem. Otherwise the first seat by id answers.
 */
function verdictOf(considered: Choice['considered']): SeatVerdict | undefined {
  for (const winner of ['spent', 'holding', 'share'] as const) {
    if (considered.some((c) => c.verdict === winner)) return winner
  }
  return considered[0]?.verdict
}

/**
 * A window's reserve line, as a fraction of the window: `1 − reserve × remaining`, where
 * `remaining` is the share of the window still ahead of its reset, clamped to [0, 1]. Work starts
 * on a seat only while its reading of the window is below the line. The line is computed nowhere
 * else.
 *
 * A reset that is absent or does not resolve leaves `remaining` at 1. That holds back the whole
 * reserve: with no reset known, releasing any of it could spend what the seat's owner kept.
 */
export function lineFor(reserve: number, resetsAt: string | undefined, length: Temporal.Duration, now: string): number {
  const reset = resetsAt === undefined ? Number.NaN : Date.parse(resetsAt)
  const left = (reset - Date.parse(now)) / length.total('milliseconds')
  const remaining = Number.isFinite(left) ? Math.min(1, Math.max(0, left)) : 1
  return 1 - reserve * remaining
}

/** The `r` of a seat's line for a role: the larger of the seat's reserve and the role's. */
const reserveFor = (seat: Seat, role: { reserve?: number }): number => Math.max(seat.reserve, role.reserve ?? 0)

/**
 * The instant a window's line rises to a reading that is at or past it now:
 * `resetsAt − (1 − percentUsed ÷ 100) ÷ r × length`. `undefined` where the reset does not resolve or
 * nothing is reserved.
 */
export function crossingOf(
  reserve: number,
  percentUsed: number,
  resetsAt: string,
  length: Temporal.Duration,
): string | undefined {
  const reset = Date.parse(resetsAt)
  if (!Number.isFinite(reset) || reserve <= 0) return undefined
  return new Date(reset - ((1 - percentUsed / 100) / reserve) * length.total('milliseconds')).toISOString()
}

/** The spend records of the one window length that ends at `end`. */
function costInWindow(records: readonly SpendRecord[], end: string, window: Window): SpendRecord[] {
  const until = Date.parse(end)
  const from = until - WINDOW_LENGTH[window].total('milliseconds')
  return records.filter((r) => {
    const at = Date.parse(r.at)
    return at > from && at <= until
  })
}

/** When a shut window gives its seat back. `resetAt` is absent where nothing places the return. */
interface WindowReturn {
  resetAt?: string
  /** True for a line's crossing, and for the expiry of a reading with no resolved reset, one
   *  window length after it was taken. Neither is a reset the provider stated. False for a
   *  reset the provider stated. */
  estimated: boolean
}

/**
 * When a window of a seat read live gives the seat back, or `undefined` for a window that is not
 * shut. A window at 100% returns at its reset, in the provider's words, and places no return
 * where the provider named none. A window below 100% that its line shut returns when the line
 * passes the reading, which is approximate. Where its reset does not resolve it returns when
 * the reading expires, one window length after `now`, when a live reading is taken. That is
 * approximate too. Where nothing is reserved the line never moves, and the window returns at
 * its reset.
 */
function liveReturn(s: SeatStatus, reserve: number, now: string): WindowReturn | undefined {
  if (hasHeadroom(s)) return undefined
  if (s.percentUsed >= 100) return { ...(s.resetsAt === undefined ? {} : { resetAt: s.resetsAt }), estimated: false }
  const length = WINDOW_LENGTH[s.window]
  const crossing = s.resolvedReset === undefined ? undefined : crossingOf(reserve, s.percentUsed, s.resolvedReset, length)
  if (crossing !== undefined) return { resetAt: crossing, estimated: true }
  if (s.resolvedReset !== undefined) return { resetAt: s.resetsAt ?? s.resolvedReset, estimated: false }
  return { resetAt: new Date(Date.parse(now) + length.total('milliseconds')).toISOString(), estimated: true }
}

/**
 * One window of a seat whose usage could not be read live. The log's reading of the window is
 * compared with the window's reserve line. No capacity figure enters it.
 */
function derivedWindow(
  seat: Seat,
  window: Window,
  bound: SeatBound | undefined,
  reserve: number = seat.reserve,
): {
  /** Percentage points between the reading and the line. Present only where a reading is below
   *  its line: absent for a blocked window and for one nothing has read. */
  headroomPercent?: number
  blocked?: string
  /** Which way the window is blocked, so a caller never reads it out of `blocked`. */
  verdict?: Extract<SeatVerdict, 'spent' | 'holding' | 'unread'>
  /** When the window gives the seat back: its reset, or the hour its line passes the reading. */
  resetAt?: string
  estimated?: boolean
} {
  const reading = bound?.reading
  if (reading === undefined) {
    // A seat with no session window is judged on its week alone. A seat with nothing reserved has
    // a line that is the whole window and needs no reading: the provider's refusal is what
    // stops it.
    if (bound?.noSession === true || reserve <= 0) return {}
    return {
      blocked:
        `nothing has read its ${window} since that window last reset, and a ` +
        `${percent(reserve * 100)} reserve stands against it`,
      verdict: 'unread',
    }
  }

  const { from, expiresAt, estimated, asOf } = reading
  const seen = `its ${window} was ${percent(from.percentUsed)} used when observed at ${from.at}`
  if (from.percentUsed >= 100) {
    return {
      blocked:
        `${seen}, and ` +
        (estimated
          ? `the provider named no reset, so it stands until ${expiresAt} at the latest`
          : `does not reset until ${expiresAt}`),
      verdict: 'spent',
      resetAt: expiresAt,
      estimated,
    }
  }

  // The room below the line is rounded to the decimals a percent prints with before it is
  // compared, as `hasHeadroom` rounds. Float arithmetic can put a line a hair above the figure
  // it prints as, 55.00000000000001 for 55, and a reading of 55 is on that line, not below it.
  const length = WINDOW_LENGTH[window]
  const line = lineFor(reserve, estimated ? undefined : expiresAt, length, asOf) * 100
  const headroomPercent = line - from.percentUsed
  if (Number(headroomPercent.toFixed(PERCENT_DP)) > 0) return { headroomPercent }

  // The seat is back when the line passes the reading, which is before the reset. A reading
  // whose reset did not resolve holds the whole reserve until it expires.
  const crossing = estimated ? undefined : crossingOf(reserve, from.percentUsed, expiresAt, length)
  return {
    blocked: `${seen}, at or past its line of ${percent(line)}`,
    verdict: 'holding',
    resetAt: crossing ?? expiresAt,
    // A crossing is approximate, and so is the expiry of a reading with no resolved reset. With
    // nothing reserved there is no crossing, and the window returns at its stated reset.
    estimated: crossing !== undefined || estimated,
  }
}

/** A seat the gate could choose now. */
interface Eligible {
  seat: Seat
  /** The smallest, over the windows the seat has, of the role's line less the reading, in points. */
  headroom: number
  /** When the week window resets, in milliseconds, where that is known. */
  weekReset?: number
  /** The keys of its conditions whose cooldown has passed. */
  probes: string[]
  tokenless: boolean
}

/** A figure at the precision the report prints, so that two seats printed alike rank alike. */
const rounded = (n: number): number => Number(n.toFixed(PERCENT_DP))

/** Ranks two eligible seats, as `chooseSeat` states. */
function byHeadroom(a: Eligible, b: Eligible): number {
  if (a.tokenless !== b.tokenless) return a.tokenless ? 1 : -1
  const [m, n] = [rounded(a.headroom), rounded(b.headroom)]
  if (m !== n) return n - m
  const [first, second] = [a.weekReset ?? Infinity, b.weekReset ?? Infinity]
  if (first !== second) return first < second ? -1 : 1
  return a.seat.id < b.seat.id ? -1 : 1
}

/** Why the first of the ranked seats was chosen over the second. */
function whyChosen(role: string, best: Eligible, next: Eligible | undefined): string {
  const [a, n] = [best.seat.id, rounded(best.headroom)]
  if (next === undefined) return `${a} has ${n} points of headroom, and is the only seat ${role} can draw on now`
  const [b, m] = [next.seat.id, rounded(next.headroom)]
  if (next.tokenless && !best.tokenless) {
    return `${a} has ${n} points of headroom. The next seat, ${b}, has ${m} points and no token, and a seat with no token ranks below every seat with one, whatever its headroom`
  }
  if (n !== m) return `${a} has ${n} points of headroom, the most of the seats serving ${role} (next: ${b}, ${m})`
  const both = `${a} and ${b} both have ${n} points of headroom`
  if (best.weekReset === next.weekReset) return `${both}, and neither's week is known to reset sooner; ${a} comes first by id`
  return next.weekReset === undefined ? `${both}; only ${a}'s week has a known reset` : `${both}; ${a}'s week resets sooner`
}

/** The word for a seat its open conditions pass over. */
function verdictUnder(open: readonly Condition[]): SeatVerdict {
  // `rejected` only for a credential the provider refused. Another seat key, such as
  // `seat:<id>:token` for a token this machine could not read, is `credential`: calling it a
  // refusal would send the reader to replace a credential never presented.
  if (open.some((c) => c.key.endsWith(':credential'))) return 'rejected'
  if (open.some((c) => c.key === decryptKey(c.scope.name))) return 'decrypt'
  if (open.some((c) => c.key === fileKey(c.scope.name))) return 'file'
  return 'credential'
}

/**
 * Of the seats serving a role that may be spent now, picks the one with the most headroom. A tie
 * goes to the seat whose week resets soonest, a seat with no known week reset coming last, and
 * then to the first by id. A seat with no token to spend comes after every seat that has one.
 *
 * A seat may be spent only with room in **every** window it has. The session limit bites first
 * and the weekly one bites longest, so its headroom is the smaller of the two. Each window is
 * judged on its own reading, so a seat read in one window and not the other is still passed over
 * for the unread one where it carries a reserve. Where nothing is reserved, an unread window
 * counts as 0% used.
 *
 * A seat whose usage could be read is judged on that reading. A seat whose `/usage` reports no
 * window (`unmeasured`) is judged on the readings `bounds` holds from the log, and one whose
 * read failed any other way is passed over as `credential`, or as `decrypt` where its token could
 * not be decrypted. A live reading and a logged one are judged against the same reserve line of
 * the window, whose `r` is the larger of the seat's reserve and the role's.
 *
 * `budget_share` is a ceiling on what one role may draw, not capacity set aside for it:
 * several roles may declare the same one, an idle role holds nothing back, and adding an Igor
 * requires editing no other role.
 *
 * `conditions` are the stuck conditions the caller built from the log with `conditionsFrom`,
 * including ones met on fewer runs than it takes to stop a seat. A credential condition counts
 * only the runs made on the credential the seat resolves now. A seat a condition stops is
 * passed over before anything its reading says.
 */
export function chooseSeat(
  serving: Pick<Serving, 'seats' | 'faults'>,
  readings: readonly SeatUsage[],
  records: readonly SpendRecord[],
  role: { name: string; budgetShare?: number; reserve?: number },
  bounds: SeatBounds = new Map(),
  conditions: readonly Condition[] = [],
  now: string = Temporal.Now.instant().toString({ fractionalSecondDigits: 3 }),
): Choice {
  const considered: Choice['considered'] = []
  const eligible: Eligible[] = []
  const openOn = (id: string): Condition[] =>
    conditions.filter((c) => c.scope.kind === 'seat' && c.scope.name === id && stops(c))
  const passUnder = (id: string, open: readonly Condition[]): void => {
    considered.push({ seat: id, why: open.map(describeStop).join('; and '), verdict: verdictUnder(open), conditions: open })
  }

  for (const fault of serving.faults) {
    if (fault.id === undefined) continue
    const open = openOn(fault.id)
    if (open.length > 0) passUnder(fault.id, open)
    else considered.push({ seat: fault.id, why: `${fault.file} is malformed`, verdict: 'file' })
  }

  for (const seat of serving.seats) {
    const { id } = seat
    // The seat's conditions are checked before its reading, whether or not the reading succeeded.
    // Nothing local separates a revoked credential from a working one, since `/usage` and
    // `claude auth status` answer the same for either, so only the record of runs and seat probes
    // the provider refused shows a revoked credential, and a seat chosen on its reading alone
    // claims an item and burns it.
    const open = openOn(id)
    if (open.length > 0) {
      passUnder(id, open)
      continue
    }
    const reading = readings.find((r) => r.seat.id === id)
    // The log's readings judge only a seat whose credential answered and reported no window, or
    // whose token variable is unset. Anything else that stopped the reading leaves the credential
    // in doubt: judged on the log, the seat would be chosen, claim an item, fail when the worker
    // starts, and do it again next cycle.
    if (reading === undefined || (reading.usage === undefined && reading.unmeasured !== true)) {
      const undecrypted = seat.encryptedToken !== undefined && reading?.fingerprint === undefined
      considered.push({
        seat: id,
        why: reading?.error ?? 'its usage could not be read',
        verdict: undecrypted ? 'decrypt' : 'credential',
      })
      continue
    }

    const judged = judge(seat, reading, records, role, bounds.get(id), now)
    if ('why' in judged) {
      considered.push({ seat: id, ...judged })
      continue
    }
    eligible.push({
      seat,
      ...judged,
      probes: conditions
        .filter((c) => c.scope.kind === 'seat' && c.scope.name === id && c.state === 'due')
        .map((c) => c.key),
      tokenless: reading.tokenless === true,
    })
  }

  const [best, ...others] = eligible.sort(byHeadroom)
  if (best !== undefined) considered.push({ seat: best.seat.id, why: 'chosen', verdict: 'chosen' })
  for (const e of others) {
    considered.push({ seat: e.seat.id, why: `has ${rounded(e.headroom)} points of headroom`, verdict: 'outranked' })
  }
  considered.sort((a, b) => (a.seat < b.seat ? -1 : a.seat > b.seat ? 1 : 0))
  if (best !== undefined) {
    return {
      seat: best.seat,
      reason: whyChosen(role.name, best, others[0]),
      considered,
      ...(best.probes.length === 0 ? {} : { probes: best.probes }),
    }
  }

  // One sentence about the seats only where it is true of every one of them: "no headroom" where
  // every seat ran out, "holding back" where every seat is at its line. Where the seats were
  // passed over for different reasons, each is named with its own reason. Seats that could not be
  // read may have headroom that nobody counted, and reporting them as spent would send the reader
  // to look at spend when the fix is a credential.
  const verdict = verdictOf(considered)
  const alike = considered.every((c) => c.verdict === verdict)
  return {
    reason:
      considered.length === 0
        ? `no seat serves role "${role.name}"`
        : alike && verdict === 'spent'
          ? `no seat serving role "${role.name}" has headroom`
          : alike && verdict === 'holding'
            ? `every seat serving role "${role.name}" is holding back at its reserve line`
            : `no seat serving role "${role.name}" could be used: ${considered.map((c) => `${c.seat} — ${c.why}`).join('; ')}`,
    considered,
  }
}

/** A seat's headroom for a role by its reading alone, or why the reading keeps the role off it. */
function judge(
  seat: Seat,
  reading: SeatUsage,
  records: readonly SpendRecord[],
  role: { name: string; budgetShare?: number; reserve?: number },
  bounds: Partial<Record<Window, SeatBound>> | undefined,
  now: string,
): Pick<Eligible, 'headroom' | 'weekReset'> | { why: string; verdict: SeatVerdict } {
  const r = reserveFor(seat, role)
  const ceiling = (role.budgetShare ?? Infinity) * 100
  const atCeiling = (window: Window) => ({
    why: `role "${role.name}" is at its ${role.budgetShare} ceiling for the ${window}`,
    verdict: 'share' as const,
  })
  const placed = (headroom: number, week: string | undefined): Pick<Eligible, 'headroom' | 'weekReset'> => ({
    headroom,
    ...(week === undefined ? {} : { weekReset: Date.parse(week) }),
  })

  if (reading.usage !== undefined) {
    const usage = reading.usage
    const statuses = WINDOWS.map((w) => seatStatus(seat, usage, w, now, r))
    const shut = statuses.filter((s) => !hasHeadroom(s))
    const blocked = shut.find((s) => s.percentUsed >= 100) ?? shut[0]
    if (blocked) {
      return {
        why:
          `${blocked.window} is ${percent(blocked.percentUsed)} used, ` +
          `at or past its line of ${percent(blocked.linePercent)}`,
        verdict: blocked.percentUsed >= 100 ? 'spent' : 'holding',
      }
    }
    // A role's share is its part of the cost recorded in the current window, which ends at the
    // reading's reset, or now where that reset does not resolve.
    const over = statuses.find(
      (s) => roleSharePercent(costInWindow(records, s.resolvedReset ?? now, s.window), seat.id, role.name, s.percentUsed) >= ceiling,
    )
    if (over) return atCeiling(over.window)
    return placed(Math.min(...statuses.map((s) => s.headroomPercent)), statuses.find((s) => s.window === 'week')?.resolvedReset)
  }

  // A session the seat does not have is dropped here, so neither the role's share nor the seat's
  // headroom is taken from it.
  const derived = WINDOWS.map((window) => ({
    window, bound: bounds?.[window], ...derivedWindow(seat, window, bounds?.[window], r),
  })).filter((d) => !(d.bound?.noSession === true && d.bound.reading === undefined))

  // A seat shut in both windows gets one verdict. `spent` is chosen before `holding`, and
  // either before `unread`, since reading the unread window would not open the seat.
  const shut = derived.filter((d) => d.blocked !== undefined)
  const stopped = shut.find((d) => d.verdict === 'spent') ?? shut.find((d) => d.verdict === 'holding') ?? shut[0]
  if (stopped) return { why: stopped.blocked!, verdict: stopped.verdict ?? 'spent' }

  // The role's share of the reading, taken from the spend recorded in the window the
  // reading is of. A window nothing has read gives the ceiling nothing to measure.
  const over = derived.find((d) => {
    const standing = d.bound?.reading
    if (standing === undefined) return false
    const cost = costInWindow(records, standing.estimated ? standing.from.at : standing.expiresAt, d.window)
    return roleSharePercent(cost, seat.id, role.name, standing.from.percentUsed) >= ceiling
  })
  if (over) return atCeiling(over.window)

  // A window nothing has read gets this far only where its line is the whole window, so its
  // headroom is all of it.
  const week = bounds?.week?.reading
  return placed(
    Math.min(...derived.map((d) => d.headroomPercent ?? 100)),
    week === undefined || week.estimated ? undefined : week.expiresAt,
  )
}

/**
 * The next instant at which one of a role's seats that is judged on the log has room, for a
 * handoff to state.
 *
 * Per seat, the **latest** of its blocked windows: a seat shut out of the session until 15:00
 * and out of the week until Friday is back on Friday, and at 15:00 it would still be shut. Across the seats, the **earliest** of those, because the first seat back is the
 * first Igor back.
 *
 * Only the seats in `waiting` contribute, those passed over as spent or holding back. A seat
 * whose return is not on a clock is not among them: one passed over for a stuck condition, for
 * an unreadable credential, for a role's own ceiling, or with nothing shutting it but a window
 * nothing has read. Where no seat contributes, the handoff says when capacity returns is not known.
 */
function derivedReset(
  seats: readonly Seat[],
  readings: readonly SeatUsage[],
  bounds: SeatBounds,
  roleReserve: number,
  waiting: ReadonlySet<string>,
): { resetAt: string; estimated: boolean } | undefined {
  let soonest: { resetAt: string; estimated: boolean } | undefined
  for (const { id } of seats) {
    const reading = readings.find((r) => r.seat.id === id)
    if (reading === undefined || reading.usage !== undefined || reading.unmeasured !== true || !waiting.has(id)) continue

    const r = Math.max(reading.seat.reserve, roleReserve)
    const [session, week] = (['session', 'week'] as const).map((window) => {
      const outcome = derivedWindow(reading.seat, window, bounds.get(id)?.[window], r)
      return outcome.blocked === undefined ? undefined : outcome
    })
    // The later of the two where both are shut, since the seat is back once both clear. A shut
    // week that places no return takes the seat off the clock, since nothing bounds how long it
    // stays shut. Where it is the session that places none, the week's hour is stated,
    // approximate: the seat is not back before it.
    const only = week ?? session
    if (only === undefined || only.resetAt === undefined) continue
    let latest = { resetAt: only.resetAt, estimated: only.estimated === true }
    if (week !== undefined && session !== undefined) {
      const later =
        session.resetAt !== undefined && Date.parse(session.resetAt) > Date.parse(only.resetAt) ? session.resetAt : only.resetAt
      latest = {
        resetAt: later,
        estimated: session.resetAt === undefined || session.estimated === true || week.estimated === true,
      }
    }
    // Where two seats are back at the same instant, one on a stated reset and one on an
    // estimate, the stated one is kept, so the hour is not marked approximate.
    const gap = soonest === undefined ? -1 : Date.parse(latest.resetAt) - Date.parse(soonest.resetAt)
    if (gap < 0 || (gap === 0 && soonest?.estimated === true && !latest.estimated)) soonest = latest
  }
  return soonest
}

/**
 * The instant a reset names, whether it arrived as an ISO instant derived here or as the phrase
 * a provider printed. `undefined` for a reset neither reading places, which is left out of an
 * ordering rather than ordered arbitrarily.
 *
 * A phrase carries no year and a reading carries no timestamp, so it is read from the horizon
 * `resolveRecentReset` applies rather than from `now`: a reading is taken before the gate runs,
 * and the hour it names can already have gone by.
 */
function resetInstant(resetAt: string, now: string): Temporal.Instant | undefined {
  try {
    return Temporal.Instant.from(resetAt)
  } catch {
    const resolved = resolveRecentReset(resetAt, now)
    if (resolved === undefined) return undefined
    try {
      return Temporal.Instant.from(resolved)
    } catch {
      return undefined
    }
  }
}

/**
 * The earliest return among the candidates, stated in whatever words it arrived in.
 *
 * A candidate `resetInstant` cannot place sits the race out rather than being ordered on its
 * text: `"Friday 9am"` sorts before `"Sep 18 at 4pm (America/Los_Angeles)"` as a string and
 * after it as a moment. Where none can be placed, the first candidate answers. Candidates come in
 * order: the readable seats by id, then the derived figure. An unplaceable phrase is still the
 * provider's own answer for that seat, and dropping it says "not known" about an hour somebody
 * printed.
 */
function earliestReturn(
  candidates: readonly { resetAt: string; estimated: boolean }[],
  now: string,
): { resetAt: string; estimated: boolean } | undefined {
  let best: { candidate: { resetAt: string; estimated: boolean }; at: Temporal.Instant } | undefined
  for (const candidate of candidates) {
    const at = resetInstant(candidate.resetAt, now)
    if (at === undefined) continue
    if (best === undefined || Temporal.Instant.compare(at, best.at) < 0) best = { candidate, at }
  }
  return best?.candidate ?? candidates[0]
}

export interface Gate {
  exhausted: () => boolean
  seat?: string
  /**
   * The chosen seat's token source, from which the run takes the token that pays for it. It is
   * never the token itself, because a gate is passed through much code that needs no credential.
   */
  token?: TokenSource
  resetAt?: string
  /** No reset the provider stated fixes `resetAt`: a cadence ceiling where a refusal named
   *  none, or one window's hour named while another window also holding the seat named no
   *  return. It can be late or early, so the handoff hedges the hour rather than bounding it.
   *  A boundary tiled from a stated reset, and the later of two stated hours, are not marked:
   *  both are as exact as the reset they came from. */
  resetApproximate?: boolean
  /**
   * Why nothing was chosen, where nothing was. Absent on a gate that is not exhausted.
   *
   * A handoff is composed from this rather than from `reason`, which is prose for a log. Only
   * `spent` and `share` mean the budget ran out; the rest mean the seats could not be used, and
   * a reader sent to look at spend for one of those looks in the wrong place — #49.
   */
  blocked?: SeatVerdict
  /**
   * Every seat of the role passed over, with its own verdict, so a sentence composed from this
   * can be true of each of them, and not only of the seat whose verdict `blocked` gives.
   *
   * Verdict words only, never a seat's error text: that can quote whatever the provider
   * printed, and a handoff is posted where anyone can read it.
   */
  passedOver?: readonly { seat: string; verdict: SeatVerdict }[]
  /**
   * The open conditions on the role's seats, where no seat was chosen and at least one is open.
   * A handoff names each.
   */
  open?: readonly Condition[]
  /**
   * Set where the conditions in `open`, and no reading, are why no seat was chosen. The handoff
   * then gives them as its reason, and no return time.
   */
  heldByConditions?: true
  /**
   * The keys of the conditions this item is the probe for: their cooldown has passed, so the
   * item goes through with them still open. Whoever takes it bids for them first, so that
   * only one Igor probes them.
   */
  probes?: readonly string[]
  /**
   * Set where `exhausted()` holds for this item alone: it was in work when a condition opened, so
   * another item is the probe where the cycle has one. The caller goes on to the next item, and comes
   * back to this one if it could take no other.
   */
  notThisItem?: true
  /**
   * The condition that stops this role, where one does: one on the role itself, or one on its
   * seats where every seat serving it is under a condition and none is read-cleared.
   * `exhausted()` is then true although no budget ran out, and `reason` names the condition: a
   * role stopped on its own configuration is neither out of budget nor out of work.
   */
  condition?: Condition
  reason: string
}

export function budgetGate(
  org: OrgBudget,
  role: { name: string; budgetShare?: number; reserve?: number; seat?: string },
  readings: readonly SeatUsage[],
  records: readonly SpendRecord[],
  bounds: SeatBounds = new Map(),
  now: string = Temporal.Now.instant().toString({ fractionalSecondDigits: 3 }),
  conditions: readonly Condition[] = [],
): Gate {
  // Under `igor run` nothing is held back: its seat has no reserve, and the role's is ignored.
  const asking = org.local === true ? { name: role.name, ...(role.budgetShare === undefined ? {} : { budgetShare: role.budgetShare }) } : role
  const serving = seatsServing(org, role)
  // Files that may be meant for this role are its only hope of a seat, so their conditions are
  // what holds it.
  const unread = conditions.filter((c) => serving.unread.some((f) => c.key === (f.id === undefined ? FILENAME_KEY : fileKey(f.id))))
  const choice = chooseSeat(serving, readings, records, asking, bounds, conditions, now)
  if (choice.seat === undefined) {
    const open = [...choice.considered.flatMap((c) => c.conditions ?? []), ...unread]
    // A condition due a probe does not hold its seat, but is named where something else does.
    const due = conditions.filter((c) => probeable(c) && c.scope.kind === 'seat' && serving.seats.some((s) => s.id === c.scope.name))
    const under = choice.considered.length > 0 && choice.considered.every((c) => (c.conditions ?? []).length > 0)
    if (under && !open.some((c) => isReadCleared(c.key))) {
      return {
        exhausted: () => true,
        condition: open[0]!,
        open,
        reason: `role "${role.name}" is stopped, because every seat serving it is under a condition: ${open.map(describeCondition).join('; and ')}`,
      }
    }
    // A seat that could be read live takes its return from that reading: the provider's own
    // words for a window at 100%, a computed instant for one its line holds. A seat whose
    // `/usage` reports no window takes it from the reading `bounds` holds from the log.
    //
    // Only a seat `chooseSeat` passed over as spent or holding back may answer. One passed over
    // for a role's `budget_share` ceiling, for a condition or for its credential is not
    // waiting on a reset, and its hour would displace the one another seat is back at.
    const waiting = new Set(
      choice.considered.filter((c) => c.verdict === 'spent' || c.verdict === 'holding').map((c) => c.seat),
    )
    const live = serving.seats.flatMap(({ id }) => {
      const reading = readings.find((r) => r.seat.id === id)
      const usage = reading?.usage
      if (reading === undefined || usage === undefined || !waiting.has(id)) return []
      const r = reserveFor(reading.seat, asking)
      const hourOf = (w: Window): WindowReturn | undefined => liveReturn(seatStatus(reading.seat, usage, w, now, r), r, now)
      const week = hourOf('week')
      const session = hourOf('session')
      if (week === undefined || session === undefined) {
        // At most one window holds the seat, so its own hour is the seat's. A window that named
        // none leaves nothing to state.
        const only = week ?? session
        return only?.resetAt === undefined ? [] : [{ resetAt: only.resetAt, estimated: only.estimated }]
      }

      const weekReset = week.resetAt
      const sessionReset = session.resetAt
      // A shut week that named no return takes the seat off the clock entirely, as it already
      // does on the derived path. Falling through to the session's would state the hour one
      // window opens while the week still holds the seat, which is early by up to a week.
      if (weekReset === undefined) return []

      // Both windows are shut, so the seat is back once the later of the two clears —
      // whichever window that is, rather than the week for being the week. Ordered as
      // instants and never as text: these can be provider phrases, and `"Friday 9am"` sorts
      // before an ISO instant as a string and after it as a moment. The hour is
      // approximate where either window's is: which of the two is later then rests on a guess.
      const weekAt = resetInstant(weekReset, now)
      const sessionAt = sessionReset === undefined ? undefined : resetInstant(sessionReset, now)
      if (sessionReset !== undefined && weekAt !== undefined && sessionAt !== undefined) {
        const estimated = session.estimated || week.estimated
        return Temporal.Instant.compare(sessionAt, weekAt) > 0
          ? [{ resetAt: sessionReset, estimated }]
          : [{ resetAt: weekReset, estimated }]
      }
      // Nothing to order against: one of the two named no return, or named one that places
      // nowhere. The week's hour stands, hedged — a session that named no reset is still
      // bounded by its own cadence, so the week is either the later of the two or under a
      // session-length early.
      //
      // Do not fold this into the comparison for symmetry. A week carries no such bound,
      // which is why a shut week naming none takes the seat off the clock instead, and what
      // an unplaceable return yields is argued on its own grounds.
      return [{ resetAt: weekReset, estimated: true }]
    })
    // Every seat's return in one race, however it was arrived at, because the first seat back
    // is the first Igor back. A reading answers for its own seat in the provider's words and a
    // derived figure for a seat nothing could read; `resetInstant` places both on one clock, so
    // neither wins by being the kind of figure it is.
    const derived = derivedReset(serving.seats, readings, bounds, asking.reserve ?? 0, waiting)
    const soonest = earliestReturn([...live, ...(derived === undefined ? [] : [derived])], now)
    // With no seat considered, a file that may serve the role is what could not be used, or the
    // role has no seat at all. Neither is a budget that ran out: there was never anything to spend.
    const blocked = verdictOf(choice.considered) ?? (serving.unread.length > 0 ? 'file' : 'absent')
    const onReading = choice.considered.some((c) => c.verdict === 'spent' || c.verdict === 'holding' || c.verdict === 'share')
    return {
      exhausted: () => true,
      ...(soonest === undefined ? {} : { resetAt: soonest.resetAt }),
      ...(soonest?.estimated === true ? { resetApproximate: true } : {}),
      blocked,
      passedOver: choice.considered.map((c) => ({ seat: c.seat, verdict: c.verdict })),
      ...(open.length + due.length === 0 ? {} : { open: [...open, ...due] }),
      ...(open.length === 0 || onReading ? {} : { heldByConditions: true }),
      reason:
        choice.considered.length === 0 && serving.unread.length > 0
          ? `no seat file is known to serve role "${role.name}", and these may be meant for it: ${serving.unread.map((f) => f.file).join(', ')}`
          : choice.reason,
    }
  }
  return {
    exhausted: () => false,
    seat: choice.seat.id,
    token: choice.seat.held === undefined ? { tokenEnv: choice.seat.tokenEnv! } : { held: choice.seat.held },
    ...(choice.probes === undefined ? {} : { probes: choice.probes }),
    reason: choice.reason,
  }
}

/** A seat's stop in a sentence, for the gate's reasons and the budget report. */
function describeStop(c: Condition): string {
  if (isReadCleared(c.key)) return c.report ?? `\`${c.key}\` is open`
  const refused = c.key.endsWith(':credential')
  const what = refused
    ? `the provider refused this credential ${c.count} ${c.count === 1 ? 'time' : 'times'} in a row, the last one counted at ${c.last}`
    : `\`${c.key}\` was met on the last ${c.count} runs, the most recent at ${c.last}`
  const next =
    c.barred ??
    (c.state === 'probing'
      ? 'one item is running to find out whether it still holds'
      : c.state === 'judging'
      ? 'one item ran without meeting it, and the log is read again before it is cleared'
      : c.seatProbeAt !== undefined
      ? `a seat probe is due at ${c.seatProbeAt} to find out`
      : `one item is let through at ${c.probeAt ?? 'the end of its cooldown'} to find out`)
  const clears = refused ? '; a different credential resolving for this seat clears it at once' : ''
  return `${what}. ${next[0]!.toUpperCase()}${next.slice(1)}${clears}`
}

/** A seat's open conditions. One still counting refusals is not open yet, so it is left out. */
const openOnSeat = (conditions: readonly Condition[], id: string): Condition[] =>
  conditions.filter((c) => c.scope.kind === 'seat' && c.scope.name === id && c.state !== 'counting')

/**
 * How an open condition stands on its seat, for a report. `readable` is false where the gate passes the seat
 * over because its usage cannot be read, so that no item goes through to be the probe.
 */
function standing(c: Condition, readable: boolean): string {
  if (stops(c)) return `stopped on \`${c.key}\`: ${describeStop(c)}`
  return readable
    ? `\`${c.key}\` is due a probe: the next item on this seat goes through to find out whether it still holds`
    : `\`${c.key}\` has served its cooldown, and its probe waits until the seat's usage can be read`
}

/**
 * The state of one window of a seat whose usage could not be read live, as the report names it.
 *
 * `spent` is a reading at 100%, `holding` one at or past the window's reserve line and below
 * 100%, `within` one below the line, and `unread` a window nothing has read since it last reset.
 * Each sends its reader somewhere different: to the reset, to the hour the line passes the
 * reading, nowhere, or to a run or a seat probe that reads the seat.
 *
 * A credential the provider has refused is not one of them. That is a fact about the seat, true
 * of both windows at once, so the report prints it once under the seat's rows, as it does an
 * unreadable credential.
 */
export type WindowState = 'spent' | 'holding' | 'within' | 'unread'

export interface WindowReport {
  state: WindowState
  /** Whether the gate would start work against this window. An unread window of a seat that
   *  carries no reserve is usable, and one of a reserved seat is not. */
  usable: boolean
  /** The reading, in percent of the window. */
  used?: string
  /** Percentage points between the reading and the line. */
  headroom?: string
  resets?: string
  /** The state in a sentence, with the reading it rests on, and the capacity figure as
   *  information. */
  note: string
}

/** Where every printed dollar figure is rounded. */
const MONEY_DP = 2

const money = (n: number): string => `$${n.toFixed(MONEY_DP)}`

/** Where every printed percentage is rounded, and where `hasHeadroom` asks its question. */
const PERCENT_DP = 4

/**
 * A percentage, without the noise a binary multiply leaves behind.
 *
 * A reserve is stored as the fraction it is written as, and `0.29 * 100` is
 * `28.999999999999996`; a subtraction from it carries the noise on into headroom. In a report
 * whose whole job is to be believed, that reads as an arithmetic bug rather than a rounding
 * one. Rounded here, where the figure is printed, and never in `seatStatus`, whose
 * `headroomPercent` is the raw arithmetic — `hasHeadroom` rounds the same way, so the gate and
 * the row cannot disagree about a seat.
 */
export const percent = (n: number): string => `${Number(n.toFixed(PERCENT_DP))}%`

/**
 * An observation in the two terms §5.1 asks for: what it said, and when it was taken.
 *
 * Neither is enough alone. "Headroom derived from a limit error an hour ago and headroom
 * derived from a month-old reading are not the same claim", and a figure printed without its
 * observation's age is a claim whose strength nobody can judge.
 */
const cameFrom = (o: Observation): string =>
  `${percent(o.percentUsed)} used at ${o.at} (${o.probe === true ? 'seat probe' : ROUTE[o.source]}${o.model === undefined ? '' : `, ${o.model}`})`

/** How a reading reached the log, as the report names it, by the row's source. `cameFrom`
 *  prints `seat probe` in its place for a row that a seat probe wrote. */
const ROUTE: Record<Observation['source'], string> = { limit: 'limit', stream: 'rate-limit event' }

/**
 * One window of a seat whose usage could not be read live: its reading against the window's
 * reserve line, as `derivedWindow` judges it. `reserve` is the reserve `lineFor` draws the line
 * with: the seat's own, or a role's where the report shows the line that role's Igor checks.
 *
 * The capacity figure and Igor's spend are in the note as information. Neither decides the
 * state. `bare` leaves them out, for a role's row, which sits under the seat's row that already
 * carries them.
 */
export function describeWindow(
  seat: Seat,
  window: Window,
  bound: SeatBound | undefined,
  reserve: number = seat.reserve,
  bare = false,
): WindowReport {
  const capacity = bound?.capacity
  const spentUsd = capacity?.spentUsd ?? bound?.noFigure?.spentUsd
  const information = bare ? '' : [
    spentUsd === undefined ? undefined : `Igors have spent ${money(spentUsd)} in the current ${window}`,
    capacity === undefined
      ? undefined
      : `${money(capacity.capacityUsd)} capacity observed, from ${cameFrom(capacity.from)}`,
  ]
    .filter((part) => part !== undefined)
    .map((part) => `; ${part}`)
    .join('')

  const reading = bound?.reading
  if (reading === undefined) {
    // `noFigure.from` is the window's newest row, a reading whose reset has passed. A capacity
    // figure's row is not named here: it is the newest row a figure came from, which can be
    // older than the newest reading.
    const last = bound?.noFigure?.from
    const why =
      last === undefined
        ? `nothing has read the ${window} since it last reset`
        : `the ${window}'s last reading, ${cameFrom(last)}, has passed its reset and says nothing of the present`
    const consequence =
      reserve > 0
        ? `Passed over while a ${percent(reserve * 100)} reserve stands against it, until a run or a seat probe reads it`
        : "It carries no reserve, so work starts on it and the provider's refusal is what stops it"
    return { state: 'unread', usable: reserve <= 0, note: `unread — ${why}. ${consequence}${information}` }
  }

  const { from, expiresAt, estimated, asOf } = reading
  // The `resets` column holds a reset the provider stated. A reading with none that resolved expires
  // one window length after it was taken, and the note says so.
  const figures = { used: percent(from.percentUsed), ...(estimated ? {} : { resets: expiresAt }) }
  if (from.percentUsed >= 100) {
    return {
      state: 'spent',
      usable: false,
      ...figures,
      headroom: percent(0),
      note:
        `spent — ${cameFrom(from)}; ` +
        (estimated
          ? `the provider named no reset, so it stands until ${expiresAt} at the latest`
          : `it resets at ${expiresAt}`) +
        information,
    }
  }

  const length = WINDOW_LENGTH[window]
  const line = lineFor(reserve, estimated ? undefined : expiresAt, length, asOf) * 100
  const room = line - from.percentUsed
  if (Number(room.toFixed(PERCENT_DP)) <= 0) {
    const crossing = estimated ? undefined : crossingOf(reserve, from.percentUsed, expiresAt, length)
    return {
      state: 'holding',
      usable: false,
      ...figures,
      headroom: percent(0),
      note:
        `holding back — ${cameFrom(from)}, at or past its line of ${percent(line)}; ` +
        (crossing === undefined ? `the reading expires at ${expiresAt}` : `the line passes it around ${crossing}`) +
        information,
    }
  }
  return {
    state: 'within',
    usable: true,
    ...figures,
    headroom: percent(room),
    note:
      `within its line — ${cameFrom(from)}, ${percent(room)} below its line of ${percent(line)}` +
      (estimated ? `; no reset of it resolved, and the reading expires at ${expiresAt}` : '') +
      information,
  }
}

/**
 * The report's column widths, and the only statement of them: the heading is printed through
 * the same `row`, so a column cannot be widened for the figures and left narrow in the heading.
 *
 * `used` and `headroom` are wide enough for a percentage printed to four decimals. A figure
 * wider than its column does not truncate: it pushes the rest of that row along, and the table
 * stops being one.
 */
const WIDTH = { seat: 16, window: 8, used: 9, reserve: 8, headroom: 9 } as const

const WINDOWS: readonly Window[] = ['session', 'week']

/** A role that declares a reserve, and the seats it may draw on, for the report. */
export interface RoleReserve {
  name: string
  reserve: number
  seats: readonly string[]
}

/**
 * Each role that declares a reserve, with the seats serving it.
 *
 * `renderBudget` shows a role's line only on a seat whose own reserve is smaller.
 */
export function roleReserves(
  org: OrgBudget,
  roles: readonly { name: string; reserve?: number; seat?: string }[],
): RoleReserve[] {
  return roles.flatMap((role) =>
    role.reserve === undefined
      ? []
      : [{ name: printable(role.name), reserve: role.reserve, seats: seatsServing(org, role).seats.map((s) => s.id) }],
  )
}

/** The session row of a seat that has no session window and no reading of one. */
const NO_SESSION_WINDOW = 'no session window — the provider reports only a week for this seat'

/**
 * Every seat, in the state it is actually in.
 *
 * What keeps work from starting on a seat has different remedies: a credential is fixed by the
 * operator, an unread seat by a run or a seat probe reading it, a spent one or one holding back
 * by waiting. The report names which.
 *
 * A seat that could be read is reported on its live reading alone, because that is what the
 * gate judges it on. A figure from the log printed beside it would be one the gate never
 * consults.
 *
 * Under a window's row, each reserve above the seat's own that a role in `roles` drawing on the
 * seat declares gets a row of its own: the same reading against the line that role's Igor checks.
 */
export function renderBudget(
  readings: readonly SeatUsage[],
  bounds: SeatBounds = new Map(),
  observations: readonly Observation[] = [],
  conditions: readonly Condition[] = [],
  now: string = Temporal.Now.instant().toString({ fractionalSecondDigits: 3 }),
  rows: readonly SpendRecord[] = [],
  roles: readonly RoleReserve[] = [],
  /** What `seats/` holds beyond the seats that were read: malformed files, and the lent seats that this version of igor serve does not use. */
  files: Partial<Pick<OrgBudget, 'faults' | 'unused'>> = {},
): string {
  const { faults = [], unused = [] } = files
  if (readings.length + faults.length + unused.length === 0) return 'no seats configured\n'
  /** The reserves above a seat's own that roles drawing on it declare, smallest first, each
   *  with the roles that declare it. */
  const roleLines = (seat: Seat): { reserve: number; label: string }[] => {
    const named = new Map<number, string[]>()
    for (const role of roles) {
      if (role.reserve <= seat.reserve || !role.seats.includes(seat.id)) continue
      named.set(role.reserve, [...(named.get(role.reserve) ?? []), `"${role.name}"`])
    }
    return [...named]
      .sort(([a], [b]) => a - b)
      .map(([reserve, names]) => ({ reserve, label: `${names.length === 1 ? 'role' : 'roles'} ${names.join(', ')}` }))
  }
  /**
   * One line for a seat whose newest seat probe got neither a reading nor a refusal, or was not
   * started. It tells that seat from one nothing has tried to read.
   */
  const probeLines = (id: string): string[] => {
    const last = rows.filter((p) => p.kind === 'seat-probe' && p.seat === id).at(-1)
    if (last === undefined || (last.answer !== undefined && last.answer !== 'none')) return []
    const what =
      last.notSpawned === true
        ? `a seat probe of "${id}" at ${last.at} was not started; Igor's log at that time names the cause`
        : `a seat probe of "${id}" at ${last.at} returned no reading`
    return [`${''.padEnd(WIDTH.seat)} !  ${what}`]
  }
  /** One window's row. An absent figure prints as a dash rather than a blank, so a column with
   *  nothing in it is visibly nothing rather than a hole in the table. */
  const row = (
    id: string,
    window: string,
    c: { used?: string; reserve: string; headroom?: string; resets?: string; state: string },
  ): string =>
    `${id.padEnd(WIDTH.seat)} ${window.padEnd(WIDTH.window)} ${(c.used ?? '—').padStart(WIDTH.used)} ` +
    `${c.reserve.padStart(WIDTH.reserve)} ${(c.headroom ?? '—').padStart(WIDTH.headroom)}  ` +
    `${c.resets ?? '—'}  ${c.state}`
  const heading = { used: 'used', reserve: 'reserve', headroom: 'headroom', resets: 'resets', state: '' }
  const lines = [row('seat', 'window', heading).trimEnd()]
  /**
   * A seat's conditions, said once under its rows rather than in each: a condition is true of the
   * whole seat, and the headroom above it is real and unspendable rather than wrong. A condition
   * due a probe stops nothing on a readable seat, whose next item is the probe. On a seat whose
   * reading failed it promises no probe, because the gate passes that seat over for its reading
   * and no item goes through.
   */
  const conditionLines = (id: string, readable: boolean): string[] =>
    openOnSeat(conditions, id).map((c) => `${''.padEnd(WIDTH.seat)} !  ${standing(c, readable)}`)
  const stopped = (id: string): boolean =>
    conditions.some((c) => c.scope.kind === 'seat' && c.scope.name === id && stops(c))
  /**
   * Who lent the seat, for the operator who has to ask them for a new token. The text is shown
   * only in a login's form: the file's writer chose it, and it could hold anything.
   */
  const ownerLines = (seat: Seat): string[] => {
    if (seat.encryptedToken === undefined && !underDecrypt(seat.id)) return []
    const owner =
      seat.owner === undefined
        ? 'its seat file names no owner'
        : isLogin(seat.owner)
          ? `its owner is ${printable(seat.owner)}`
          : 'its `owner` is not a GitHub login'
    return [`${''.padEnd(WIDTH.seat)} !  ${owner}`]
  }
  const underDecrypt = (id: string): boolean => conditions.some((c) => c.key === decryptKey(id))
  /** The provider's warnings on a seat's readings, one line a window. They decide nothing. */
  const warningLines = (id: string): string[] =>
    WINDOWS.flatMap((w) => {
      const from = bounds.get(id)?.[w]?.reading?.from
      if (from?.status !== 'allowed_warning') return []
      const past =
        from.surpassedThreshold === undefined
          ? `has passed a warning threshold of its ${w}`
          : `is past ${percent(from.surpassedThreshold * 100)} of its ${w}`
      return [`${''.padEnd(WIDTH.seat)} !  the provider warned at ${from.at} that seat "${id}" ${past}`]
    }).concat(probeLines(id))

  for (const r of readings) {
    if (r.usage === undefined) {
      if (r.notChecked !== undefined) {
        lines.push(
          `${r.seat.id.padEnd(WIDTH.seat)} —  not checked: its token is encrypted, and you cannot read the key at ` +
            `${r.notChecked}, though the server may`,
          ...conditionLines(r.seat.id, false),
          ...(underDecrypt(r.seat.id) ? ownerLines(r.seat) : []),
        )
        continue
      }
      if (r.unmeasured !== true) {
        // A reading that failed for any reason but a missing subscription. No record makes such a
        // seat spendable, so it gets no window rows: the credential itself is in doubt, the gate
        // passes the seat over whatever has been observed of it, and a headroom figure here would
        // be one nothing will ever spend.
        //
        // Where a condition stops the seat and its credential was hashed, the condition's line
        // replaces the "credential unreadable" line below: a refused credential can fail the
        // reading, and "unreadable" said of a token this machine read well enough to hash sends
        // its operator to the wrong fix. A condition only due a probe replaces nothing, since the
        // gate passes the seat over for its reading.
        const refusal = [
          ...warningLines(r.seat.id),
          ...conditionLines(r.seat.id, false),
          ...(r.fingerprint === undefined || underDecrypt(r.seat.id) ? ownerLines(r.seat) : []),
        ]
        if (stopped(r.seat.id) && r.fingerprint !== undefined) {
          lines.push(`${r.seat.id.padEnd(WIDTH.seat)} —  no reading: ${r.error ?? 'unreadable'}`, ...refusal)
          continue
        }
        lines.push(
          `${r.seat.id.padEnd(WIDTH.seat)} —  credential unreadable, so the seat is passed over whatever is ` +
            `recorded of it: ${r.error ?? 'unreadable'}`,
          ...refusal,
        )
        continue
      }
      const seatBounds = bounds.get(r.seat.id)
      for (const w of WINDOWS) {
        const bound = seatBounds?.[w]
        // A seat with no session window gets a session row that says so, never one that calls the
        // session unread. Where a run was refused for the session after the event that showed the
        // seat has none, that refusal is a reading, and the session gets an ordinary row.
        if (bound?.noSession === true && bound.reading === undefined) {
          lines.push(row(r.seat.id, w, { reserve: '—', state: NO_SESSION_WINDOW }))
          continue
        }
        const d = describeWindow(r.seat, w, bound)
        lines.push(row(r.seat.id, w, { ...d, reserve: percent(r.seat.reserve * 100), state: d.note }))
        for (const { reserve, label } of roleLines(r.seat)) {
          const own = describeWindow(r.seat, w, bound, reserve, true)
          lines.push(row('', w, { ...own, reserve: percent(reserve * 100), state: `${label}: ${own.note}` }))
        }
      }
      // The per-model cap the live path shows, from the log instead of from a reading. Igor
      // enforces neither; a fleet concentrated on one model exhausts one of these first, and a
      // report that dropped the rows would leave that invisible on the derived path alone.
      //
      // Log order, deliberately, where the seat's own rows above are ordered by `at`. Nothing
      // derives from a per-model row, and where the two orders disagree it is because two
      // machines disagree about the clock — in which case the row written last is the reading
      // taken last, and the `at` beside it lets a reader judge either way.
      const latest = new Map<string, Observation>()
      for (const o of observations) {
        if (o.seat === r.seat.id && o.model !== undefined) latest.set(o.model, o)
      }
      for (const [model, o] of latest) {
        lines.push(
          `${''.padEnd(WIDTH.seat)} ${`wk:${model}`.padEnd(WIDTH.window)} ` +
            `${percent(o.percentUsed).padStart(WIDTH.used)}  observed at ${o.at}`,
        )
      }
      // Printed only where neither window has an unexpired reading. Once a run or a probe has
      // reported a window, the rows above show that reading, and the line would be false.
      if (r.tokenless === true) {
        lines.push(
          `${''.padEnd(WIDTH.seat)} !  unreadable: ${r.error ?? ''} Until then a role draws on it only where no seat ` +
            'that has a token can be used, and the run fails',
        )
      } else if (WINDOWS.every((w) => seatBounds?.[w]?.reading === undefined)) {
        lines.push(
          `${''.padEnd(WIDTH.seat)} !  seat "${r.seat.id}" has no unexpired reading: /usage reports no window ` +
            'to its token, and no worker run or probe has read a window of it since that window last reset',
        )
      }
      lines.push(...warningLines(r.seat.id), ...conditionLines(r.seat.id, true), ...(underDecrypt(r.seat.id) ? ownerLines(r.seat) : []))
      continue
    }
    const usage = r.usage
    /** One window read live, against the line a reserve of `reserve` draws. */
    const live = (w: Window, reserve: number, id: string, label: string): string => {
      const s = seatStatus(r.seat, usage, w, now, reserve)
      const back = liveReturn(s, reserve, now)
      const line = `its line of ${percent(s.linePercent)}`
      const state =
        back === undefined
          ? `within its line — read live, ${percent(s.headroomPercent)} below ${line}`
          : s.percentUsed >= 100
            ? 'spent — read live'
            : `holding back — read live, at or past ${line}; ` +
              (s.resolvedReset === undefined
                ? `the reading expires at ${back.resetAt}`
                : `the line passes it around ${back.resetAt}`)
      return row(id, w, {
        used: percent(s.percentUsed),
        reserve: percent(s.reservePercent),
        headroom: percent(s.headroomPercent),
        ...(s.resetsAt === undefined ? {} : { resets: s.resetsAt }),
        state: `${label}${state}`,
      })
    }
    for (const w of WINDOWS) {
      lines.push(live(w, r.seat.reserve, r.seat.id, ''))
      for (const { reserve, label } of roleLines(r.seat)) lines.push(live(w, reserve, '', `${label}: `))
    }
    for (const m of r.usage.perModel) {
      lines.push(
        `${''.padEnd(WIDTH.seat)} ${`wk:${m.model}`.padEnd(WIDTH.window)} ` +
          `${percent(m.percentUsed).padStart(WIDTH.used)}`,
      )
    }
    lines.push(...warningLines(r.seat.id), ...conditionLines(r.seat.id, true), ...(underDecrypt(r.seat.id) ? ownerLines(r.seat) : []))
  }
  for (const f of faults) {
    lines.push(`${(f.id ?? '').padEnd(WIDTH.seat)} —  malformed, so no role draws on it: ${f.refusal}`)
    if (f.id !== undefined) lines.push(...conditionLines(f.id, false))
  }
  for (const c of conditions) {
    if (c.key === FILENAME_KEY) lines.push(`${''.padEnd(WIDTH.seat)} !  \`${c.key}\`: ${describeStop(c)}`)
  }
  for (const seat of unused) {
    lines.push(
      `${seat.id.padEnd(WIDTH.seat)} —  not used: its token is lent, and this version of igor serve has no worker ` +
        'users, so it decrypts no lent seat',
      ...conditionLines(seat.id, false),
      ...(underDecrypt(seat.id) ? ownerLines(seat) : []),
    )
  }
  // A file whose name is not valid as a seat id gets no row here. The report has already printed
  // its refusal.
  const listing = [...readings.map((r) => r.seat), ...faults, ...unused].flatMap(({ id, roles: listed }) => {
    if (id === undefined) return []
    const said = listed === undefined ? 'not known: see its line above' : listed.join(', ') || 'none'
    return [`${id.padEnd(WIDTH.seat)} ${said}`]
  })
  if (listing.length > 0) lines.push(`${'seat'.padEnd(WIDTH.seat)} roles its file lists`, ...listing)
  return `${lines.join('\n')}\n`
}

/**
 * Which credential resolves for each seat and what the log says about it, for an operator who
 * has just replaced a token and wants to know whether it took.
 *
 * Reading this changes nothing, and no command clears a condition. Replacing a refused credential
 * always means presenting a different string, and the next resolution's hash is that fact; a
 * command that cleared on request would clear for an operator who believed they had fixed it and
 * had not.
 *
 * The hash is printed whole. It is a SHA-256 of a high-entropy secret, so it discloses nothing,
 * and comparing it with the one on the log's rows is the point of printing it.
 */
export function renderCredentials(
  readings: readonly SeatUsage[],
  conditions: readonly Condition[],
  threshold: number,
  /** What `seats/` holds beyond the seats that were read: malformed files, and the lent seats that this version of igor serve does not use. */
  files: Partial<Pick<OrgBudget, 'faults' | 'unused'>> = {},
): string {
  const { faults = [], unused = [] } = files
  if (readings.length + faults.length + unused.length === 0) return 'no seats configured\n'
  const lines = [
    `credential conditions: a seat stops after the provider refuses one credential ${threshold} ${threshold === 1 ? 'time' : 'times'} ` +
      'in a row, and clears when a different credential resolves or when a probe on the same one is ' +
      'not refused',
  ]
  for (const r of readings) {
    const c = conditions.find((x) => x.key === credentialCure(r.seat.id))
    const open = openOnSeat(conditions, r.seat.id)
    const readable = r.usage !== undefined || r.unmeasured === true
    const state =
      r.fingerprint === undefined
        ? 'credential hash not computed, because its token could not be read'
        : c === undefined
          ? 'clear: no refusal of this credential on record'
          : c.state === 'counting'
            ? `refused ${c.count} ${c.count === 1 ? 'time' : 'times'} in a row, short of the ${threshold} that stop the seat`
            : probeable(c)
              ? `refused ${c.count} ${c.count === 1 ? 'time' : 'times'} in a row. ${standing(c, readable)}`
              : describeStop(c)
    lines.push(`${r.seat.id.padEnd(WIDTH.seat)} ${r.seat.tokenEnv ?? 'encrypted_token'}  ${r.fingerprint ?? '—'}`)
    const others = r.fingerprint === undefined ? open : open.filter((x) => x !== c)
    lines.push(...[state, ...others.map((x) => standing(x, readable))].map((line) => `${''.padEnd(WIDTH.seat)} ${line}`))
  }
  const unread = [
    ...faults.map((f) => ({ id: f.id, source: f.file, why: 'its file is malformed' })),
    ...unused.map((s) => ({ id: s.id, source: 'encrypted_token', why: 'this version of igor serve uses no lent seat' })),
  ]
  for (const { id, source, why } of unread) {
    if (id === undefined) continue
    lines.push(`${id.padEnd(WIDTH.seat)} ${source}  —`)
    const said = [`credential hash not computed, because ${why}`, ...openOnSeat(conditions, id).map((x) => standing(x, false))]
    lines.push(...said.map((line) => `${''.padEnd(WIDTH.seat)} ${line}`))
  }
  return `${lines.join('\n')}\n`
}

export function parseNdjson<T>(text: string): T[] {
  const out: T[] = []
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (t === '') continue
    try {
      out.push(JSON.parse(t) as T)
    } catch {
      // A truncated final line is not worth failing a budget report over.
    }
  }
  return out
}

/** Every row of the execution log, condition rows included, oldest first. */
export async function loadLog(read: (path: string) => Promise<string | undefined>): Promise<SpendRecord[]> {
  return parseNdjson<SpendRecord>((await read(EXECUTIONS_PATH)) ?? '')
}

/** The runs alone. A role's share of a seat counts runs, and no other row is one. */
export const runsOf = (rows: readonly SpendRecord[]): SpendRecord[] => rows.filter((r) => r.kind === undefined)

/**
 * Every row that is spend on a seat: the runs, and the seat probes. A seat's total for reporting
 * and its capacity figure count both. A role's share counts only `runsOf`, since a probe's cost
 * is no role's.
 */
export const spendOf = (rows: readonly SpendRecord[]): SpendRecord[] =>
  rows.filter((r) => r.kind === undefined || r.kind === 'seat-probe')

export async function loadSpend(read: (path: string) => Promise<string | undefined>): Promise<SpendRecord[]> {
  return runsOf(await loadLog(read))
}
