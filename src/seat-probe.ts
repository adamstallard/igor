import { spawn } from 'node:child_process'
import { lstat, mkdir, mkdtemp, readdir, realpath, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  credentialCure, credentialFingerprint, EXECUTIONS_PATH, resolveToken, type ProbeAnswer, type Seat, type SpendRecord,
  type Window,
} from './budget.js'
import { recordObservation, sessionlessSince, standingReading, type Observation } from './capacity.js'
import { conditionOf, type Condition, type ConditionSettings } from './conditions.js'
import {
  limitWindow, recordReading, runReading, streamObservations, usageLimit, workerEnv, type ArrivedEvent, type WorkerEvent, type WorkerOutput,
} from './execute.js'
import type { appendRecord } from './state.js'
import { TRIAGE_MODEL } from './triage.js'

/**
 * The seat probe: one minimal model call on a seat's own token, made by `igor serve`, whose
 * `rate_limit_event` is a reading of the seat's windows. It takes no item and belongs to no role.
 */

/** A seat is probed at most once in this long, counted from the newest probe any Igor recorded. */
export const PROBE_INTERVAL_MS = 60 * 60_000

/** After a probe that showed nothing, the seat is not probed again for this long. */
export const PROBE_BACKOFF_MS = 5 * 60 * 60_000

/** How long a probe may run before it is killed. It answers in seconds. */
export const PROBE_TIMEOUT_MS = 2 * 60_000

export const PROBE_PROMPT = 'Reply with the one word: ok'

/** The `kind` of the spend row every seat probe is recorded on. */
export const SEAT_PROBE = 'seat-probe'

const WINDOWS: readonly Window[] = ['session', 'week']

const isProbe = (row: SpendRecord, seat: string): boolean => row.kind === SEAT_PROBE && row.seat === seat

/** What decides whether one seat is probed now, beyond what the capacity log and the execution log hold. */
export interface ProbeSubject {
  seat: Seat
  /** The seat names a token and it resolved. A seat that fails either is never probed. */
  hasToken: boolean
  /**
   * The gate starts no work of this process's role on the seat because of what the log holds of
   * its windows: a reading at 100%, at or past its line or that puts the role at its ceiling, or a
   * window the gate finds unread.
   */
  held: boolean
  /** The seat's credential condition stops the seat. */
  credentialOpen: boolean
  /** A probe of the seat that this process started has not returned. */
  running: boolean
}

export type ProbeDue = 'credential' | 'unread' | 'held'
export type ProbeHeldOff = 'token' | 'overage' | 'running' | 'hour' | 'backoff'

/** `due` is why the seat should be probed, and `heldOff` what keeps a due probe from being made. */
export interface ProbeDecision {
  due?: ProbeDue
  heldOff?: ProbeHeldOff
}

/**
 * Whether a seat is probed now: it is where `due` is set and `heldOff` is not.
 *
 * `observations` is the capacity log and `rows` the execution log, each whole. The hourly limit
 * and the five-hour back-off are read from the `seat-probe` rows any Igor wrote, so they hold
 * across a restart and between Igors.
 */
export function probeDecision(
  subject: ProbeSubject,
  observations: readonly Observation[],
  rows: readonly SpendRecord[],
  now: number,
): ProbeDecision {
  const due = dueFor(subject, observations, now)
  if (due === undefined) return {}
  const heldOff = heldOffBy(subject, observations, rows, now)
  return heldOff === undefined ? { due } : { due, heldOff }
}

function dueFor(subject: ProbeSubject, observations: readonly Observation[], now: number): ProbeDue | undefined {
  if (subject.credentialOpen) return 'credential'
  const at = new Date(now).toISOString()
  const id = subject.seat.id
  const stream = observations.filter((o) => o.source === 'stream')
  // A seat with no session window has no session to read.
  const has = WINDOWS.filter((w) => w === 'week' || sessionlessSince(observations, id, at) === undefined)
  if (has.some((w) => standingReading(stream, id, w, at) === undefined)) return 'unread'
  return subject.held ? 'held' : undefined
}

function heldOffBy(
  subject: ProbeSubject,
  observations: readonly Observation[],
  rows: readonly SpendRecord[],
  now: number,
): ProbeHeldOff | undefined {
  if (!subject.hasToken) return 'token'
  if (spendingExtraUsage(observations, subject.seat.id, now)) return 'overage'
  if (subject.running) return 'running'
  const probes = rows.filter((row) => isProbe(row, subject.seat.id))
  const since = (row: SpendRecord): number => now - Date.parse(row.at)
  // A row whose time cannot be read is counted as just written: the limit errs toward waiting.
  const within = (row: SpendRecord, ms: number): boolean => !(since(row) >= ms)
  if (probes.some((row) => within(row, PROBE_INTERVAL_MS))) return 'hour'
  if (!subject.credentialOpen && probes.some((row) => within(row, PROBE_BACKOFF_MS) && showedNothing(row))) {
    return 'backoff'
  }
  return undefined
}

/** A probe that got no event and was refused neither for a usage limit nor for its credential. */
const showedNothing = (row: SpendRecord): boolean => row.answer === undefined || row.answer === 'none'

/**
 * Whether an unexpired reading of the seat reports extra usage being spent, which holds a probe
 * off since the probe could itself cost money. It holds until the window the reading's event
 * named resets. Where the event named neither window, it holds until both have reset.
 */
function spendingExtraUsage(observations: readonly Observation[], seat: string, now: number): boolean {
  const at = new Date(now).toISOString()
  // Only an event carries the flag, so only `stream` rows are asked: a later refusal read from
  // an envelope says nothing of extra usage, and does not end the hold.
  const stream = observations.filter((o) => o.source === 'stream')
  return WINDOWS.some((w) => {
    const from = standingReading(stream, seat, w, at)?.from
    if (from?.isUsingOverage !== true) return false
    if (from.named === true) return true
    return !observations.some((o) => o.seat === seat && o.at === from.at && o.source === 'stream' && o.named === true)
  })
}

/** When the seat may next be probed under the hourly limit: an hour after its newest probe, or now. */
export function nextProbeAt(rows: readonly SpendRecord[], seat: string, now: number): number {
  const times = rows.filter((row) => isProbe(row, seat)).map((row) => Date.parse(row.at)).filter(Number.isFinite)
  return times.length === 0 ? now : Math.max(now, Math.max(...times) + PROBE_INTERVAL_MS)
}

const namesToken = (seat: Seat): boolean =>
  seat.tokenEnv !== undefined || seat.tokenFile !== undefined || seat.tokenCommand !== undefined

/**
 * Returns the conditions it is given. To a seat's open credential condition it adds the hour of
 * the seat's next seat probe, where that probe tests the condition before its cooldown ends. A
 * seat that names no token is not probed, and neither is one a reading of extra usage holds, so
 * their conditions get no such hour.
 */
export function nextTests(
  conditions: readonly Condition[],
  seats: readonly Seat[],
  observations: readonly Observation[],
  rows: readonly SpendRecord[],
  now: number,
): Condition[] {
  return conditions.map((c) => {
    const seat = seats.find((s) => credentialCure(s.id) === c.key)
    if (seat === undefined || c.state !== 'open' || c.probeAt === undefined || !namesToken(seat)) return c
    if (spendingExtraUsage(observations, seat.id, now)) return c
    const at = nextProbeAt(rows, seat.id, now)
    return at < Date.parse(c.probeAt) ? { ...c, seatProbeAt: new Date(at).toISOString() } : c
  })
}

/**
 * Igor's state directory: `$STATE_DIRECTORY` where that is set, as the shipped systemd unit sets
 * it, otherwise `$XDG_STATE_HOME/igor`, or `~/.local/state/igor`.
 */
export function stateDir(env: NodeJS.ProcessEnv = process.env): string {
  const named = env['STATE_DIRECTORY']
  if (named !== undefined && named !== '') return named
  const xdg = env['XDG_STATE_HOME']
  if (xdg !== undefined && xdg !== '') return join(xdg, 'igor')
  const home = env['HOME']
  return join(home !== undefined && home !== '' ? home : homedir(), '.local', 'state', 'igor')
}

/** A process as a probe directory's name records it: its id, and when it started. */
export interface ProcessTag {
  pid: number
  startedMs: number
}

/** This process. The start time tells it from an earlier process that had the same id. */
export const THIS_PROCESS: ProcessTag = { pid: process.pid, startedMs: Math.round(Date.now() - process.uptime() * 1000) }

const prefixOf = (tag: ProcessTag): string => `${tag.pid}-${tag.startedMs}-`

/** Where one role's `igor serve` makes its probes' directories. */
export const probesDir = (state: string, role: string): string => join(state, 'probes', encodeURIComponent(role))

/** A probe's working directory and its `HOME`: two new, empty directories of mode `0700`. */
export interface ProbeDirs {
  cwd: string
  home: string
}

/** Makes a probe's two directories in `probesDir`, creating that directory where it is missing. */
export async function makeProbeDirs(state: string, role: string, tag: ProcessTag = THIS_PROCESS): Promise<ProbeDirs> {
  const dir = probesDir(state, role)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const cwd = await mkdtemp(join(dir, prefixOf(tag)))
  try {
    return { cwd, home: await mkdtemp(join(dir, prefixOf(tag))) }
  } catch (error) {
    await rm(cwd, { recursive: true, force: true })
    throw error
  }
}

export async function removeProbeDirs(dirs: ProbeDirs): Promise<void> {
  await Promise.all([dirs.cwd, dirs.home].map((d) => rm(d, { recursive: true, force: true })))
}

const running = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // The process exists and belongs to another user.
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/**
 * Removes the probe directories that a process no longer running left in this role's directory,
 * and no other. A directory named for this process's id and another start time goes too: an earlier
 * process with the same id left it. In a restarted container, `igor serve` often gets its old id again.
 */
export async function sweepProbeDirs(
  state: string,
  role: string,
  self: ProcessTag = THIS_PROCESS,
  alive: (pid: number) => boolean = running,
): Promise<string[]> {
  const dir = probesDir(state, role)
  const names = await readdir(dir).catch(() => [] as string[])
  const removed: string[] = []
  for (const name of names) {
    const tag = /^(\d+)-(\d+)-/.exec(name)
    if (tag === null) continue
    const pid = Number(tag[1])
    const stale = pid === self.pid ? Number(tag[2]) !== self.startedMs : !alive(pid)
    if (!stale) continue
    await rm(join(dir, name), { recursive: true, force: true })
    removed.push(name)
  }
  return removed
}

/** The files and directories Claude Code loads settings, instructions and servers from. */
export const SETTINGS_ENTRIES = ['.claude', 'CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md', '.mcp.json'] as const

/** The file-system calls the directory check makes, injected in tests. */
export interface DirectoryFs {
  realpath: (path: string) => Promise<string>
  /** Never follows a link. Rejects where nothing is there. */
  lstat: (path: string) => Promise<{ uid: number; mode: number }>
}

const REAL_FS: DirectoryFs = { realpath, lstat }

/**
 * Checks every directory from a probe's working directory up to the root. Each must be owned by
 * root or by `uid`, be writable by neither its group nor others, and hold none of
 * `SETTINGS_ENTRIES`. Returns the first directory that fails, with the check it failed, or
 * nothing where all pass.
 */
export async function checkAncestors(
  cwd: string,
  uid: number | undefined = process.getuid?.(),
  fs: DirectoryFs = REAL_FS,
): Promise<string | undefined> {
  let dir = await fs.realpath(cwd)
  for (;;) {
    const stat = await fs.lstat(dir)
    if (stat.uid !== 0 && stat.uid !== uid) {
      return `${dir} is owned by user ${stat.uid}, which is neither root nor the user Igor runs as`
    }
    if ((stat.mode & 0o022) !== 0) return `${dir} can be written by its group or by every user`
    for (const name of SETTINGS_ENTRIES) {
      const held = await fs.lstat(join(dir, name)).then(
        () => true,
        () => false,
      )
      if (held) return `${dir} holds ${name}`
    }
    const parent = dirname(dir)
    if (parent === dir) return undefined
    dir = parent
  }
}

/** What a probe's call returned: its last `rate_limit_event`, and its terminal envelope. */
export interface ProbeRun {
  last?: ArrivedEvent
  envelope?: WorkerOutput
}

export interface ProbeInput {
  cwd: string
  /** The probe's whole environment. Nothing is inherited. */
  env: NodeJS.ProcessEnv
  model: string
}

/** Injected in tests, so the suite spawns nothing and calls no provider. */
export type SeatProbeRunner = (input: ProbeInput) => Promise<ProbeRun>

/** The arguments of a probe's call: the cheapest model, a trivial prompt, no tools, no settings but the user's. */
export const probeArgs = (model: string): string[] => [
  '-p', PROBE_PROMPT,
  '--model', model,
  // The stream is what carries the `rate_limit_event`, and the CLI refuses stream-json under -p
  // without --verbose.
  '--output-format', 'stream-json', '--verbose',
  '--tools', '',
  '--setting-sources', 'user',
  '--strict-mcp-config',
]

/** Runs the probe's call. A call that cannot be spawned or is killed returns what it had. */
export function claudeProbe(command = 'claude', timeoutMs = PROBE_TIMEOUT_MS): SeatProbeRunner {
  return ({ cwd, env, model }) =>
    new Promise<ProbeRun>((resolve) => {
      const run: ProbeRun = {}
      // Its own process group, so the time limit kills whatever the call started too.
      const child = spawn(command, probeArgs(model), { cwd, env, stdio: ['ignore', 'pipe', 'ignore'], detached: true })
      const timer = setTimeout(() => {
        try {
          if (child.pid !== undefined) process.kill(-child.pid, 'SIGKILL')
        } catch {
          // The group has already gone.
        }
      }, timeoutMs)
      child.stdout.setEncoding('utf8')
      let pending = ''
      const take = (line: string): void => {
        let event: WorkerEvent
        try {
          event = JSON.parse(line) as WorkerEvent
        } catch {
          return
        }
        if (event === null || typeof event !== 'object') return
        if (event.type === 'rate_limit_event') run.last = { event, at: new Date().toISOString() }
        if (event.type === 'result') run.envelope = event
      }
      child.stdout.on('data', (chunk: string) => {
        const lines = (pending + chunk).split('\n')
        pending = lines.pop() ?? ''
        for (const line of lines) if (line.trim() !== '') take(line)
      })
      const done = (): void => {
        clearTimeout(timer)
        if (pending.trim() !== '') take(pending)
        pending = ''
        resolve(run)
      }
      child.on('error', done)
      child.on('close', done)
    })
}

/** What a probe needs beyond the seat: where it runs, how it is recorded, and what to tell a person. */
export interface ProbeDeps {
  /** The repository whose state branch holds the logs. */
  destination: string
  /** The role of the `igor serve` process making the probe. The probe is made for no role. */
  role: string
  state: string
  settings: ConditionSettings
  run: SeatProbeRunner
  /** Appends one row to a log on the state branch. Every write of the probe goes through it. */
  write: typeof appendRecord
  /** Reads the execution log whole. */
  rows: () => Promise<SpendRecord[]>
  warn: (line: string) => void
  now?: () => number
  env?: NodeJS.ProcessEnv
  dirs?: {
    make: (state: string, role: string) => Promise<ProbeDirs>
    remove: (dirs: ProbeDirs) => Promise<void>
    check: (cwd: string) => Promise<string | undefined>
  }
}

const REAL_DIRS: NonNullable<ProbeDeps['dirs']> = {
  make: (state, role) => makeProbeDirs(state, role),
  remove: removeProbeDirs,
  check: (cwd) => checkAncestors(cwd),
}

/**
 * Probes one seat and records what came back. Every probe writes a `seat-probe` spend row
 * against the seat, with its cost and its answer. So does one not spawned because its directories
 * could not be made or failed their check.
 *
 * - A `rate_limit_event` that reads a window is recorded as `stream` rows, as a worker run's is.
 * - A usage-limit refusal that those rows do not record is recorded from the envelope, as a
 *   `limit` row.
 * - An authentication failure of a call that ended in error is recorded as a `check` row that found the seat's credential
 *   refused, and no observation.
 * - Anything else records no observation.
 *
 * A probe that got an event that reads a window also writes a `check` row that found the credential accepted, where
 * the log then shows any refusal counting toward the seat's credential condition.
 */
export async function probeSeat(seat: Seat, deps: ProbeDeps): Promise<ProbeAnswer> {
  const env = deps.env ?? process.env
  const now = deps.now ?? Date.now
  const dirs = deps.dirs ?? REAL_DIRS
  const append = (row: Record<string, unknown>, message: string): Promise<void> =>
    deps.write(deps.destination, EXECUTIONS_PATH, row, message)
  const spend = (row: Record<string, unknown>): Promise<void> =>
    append({ kind: SEAT_PROBE, seat: seat.id, ...row }, `Record a seat probe of "${seat.id}"`)
  const notSpawned = async (why: string): Promise<ProbeAnswer> => {
    deps.warn(`seat "${seat.id}" was not probed: ${why}`)
    await spend({ costUsd: 0, answer: 'none', notSpawned: true })
    return 'none'
  }

  /** Every observation a probe writes says that a probe read it. */
  const observed: typeof appendRecord = (repo, path, row, message) => deps.write(repo, path, { ...row, probe: true }, message)

  let made: ProbeDirs
  try {
    made = await dirs.make(deps.state, deps.role)
  } catch (error) {
    const e = error as NodeJS.ErrnoException
    const path = e.path ?? probesDir(deps.state, deps.role)
    return notSpawned(`its directories could not be made in ${path}: ${e.message}`)
  }
  try {
    const failed = await dirs.check(made.cwd).catch((e: Error) => `${made.cwd} could not be checked: ${e.message}`)
    if (failed !== undefined) return await notSpawned(failed)

    const token = await resolveToken(seat, env)
    // The probe of a seat that names no token would run on whatever login the host holds, which is
    // not the seat's.
    if (token === undefined) throw new Error(`seat "${seat.id}" names no token, so it cannot be probed`)
    const fingerprint = credentialFingerprint({ CLAUDE_CODE_OAUTH_TOKEN: token })
    const probeEnv = { ...(await workerEnv(seat, env, seat.id)), HOME: made.home }
    const run = await deps.run({ cwd: made.cwd, env: probeEnv, model: TRIAGE_MODEL })

    const envelope = run.envelope
    const errored = envelope?.is_error !== false
    const event = runReading(run.last, errored)
    // An event that reads neither window shows nothing, as no event does.
    // An authentication failure says the credential was refused, whatever else arrived.
    const refused = errored && Number(envelope?.api_error_status) === 401
    const reading = !refused && event !== undefined && streamObservations(event, seat.id).length > 0 ? event : undefined
    // As for a worker run: the envelope records a refusal that the event's own rows do not.
    const limit = refused || reading?.refusal === true ? undefined : usageLimit(envelope, now())
    const answer: ProbeAnswer = refused ? 'auth' : limit !== undefined ? 'limit' : reading !== undefined ? 'event' : 'none'
    const cost = Number(envelope?.total_cost_usd)

    // The spend row goes first: the hourly limit and the back-off are read from it, so it is the
    // row whose loss would let the probe be made again at once.
    await spend({ costUsd: Number.isFinite(cost) ? Number(cost.toFixed(4)) : 0, answer })
    // The refusal's row goes before the event's. The first append to fail skips the rest, so the
    // row that shuts the seat is the one least likely to be lost.
    if (limit !== undefined) {
      const at = new Date(now()).toISOString()
      await recordObservation(deps.destination, {
        at,
        seat: seat.id,
        window: limitWindow(limit.resetsAt, now()),
        percentUsed: 100,
        ...(limit.resetsAt === undefined ? {} : { resetsAt: limit.resetsAt }),
        source: 'limit',
      }, observed)
    }

    if (reading !== undefined) await recordReading(deps.destination, reading, seat.id, observed)

    const key = credentialCure(seat.id)
    const check = (met: boolean, message: string): Promise<void> =>
      append({ kind: 'check', key, met, ...(fingerprint === undefined ? {} : { discriminator: fingerprint }) }, message)
    if (answer === 'auth') await check(true, `The provider refused the credential of seat "${seat.id}" on a seat probe`)
    if (reading !== undefined && conditionOf(await deps.rows(), key, deps.settings, now(), fingerprint) !== undefined) {
      await check(false, `The provider accepted the credential of seat "${seat.id}" on a seat probe`)
    }
    return answer
  } finally {
    await dirs.remove(made).catch((e: Error) => deps.warn(`could not remove a seat probe's directories: ${e.message}`))
  }
}
