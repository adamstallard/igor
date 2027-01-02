import { AppError } from './app.js'
import { BudgetError } from './budget.js'
import { ConfigError } from './config.js'
import { GhError } from './gh.js'
import { InitError } from './init.js'
import { ProvenanceInputError } from './entry.js'
import { ProposeError } from './propose.js'
import { RoleError } from './role.js'
import { SeatAddError } from './seat-add.js'
import { SeatFileError } from './seat-file.js'
import { untilSignalled } from './serve.js'
import { StoreError } from './store.js'
import { TriageError } from './triage.js'

/**
 * How `igor serve` and `igor run` end when a start check fails. Every check that can end a start runs
 * inside `startChecks`, so that the exit status tells the supervisor whether starting again can help.
 */

/** The exit status of a start refused for a fault in the setup, which starting again cannot fix: `EX_CONFIG` in sysexits.h. */
export const REFUSAL_STATUS = 78

/** How long a failed start waits before it exits, where `IGOR_REFUSAL_WAIT` is `1`. */
export const REFUSAL_WAIT_MS = 60_000

/** Errors whose message is a sentence written for whoever ran the command, who needs no stack trace. */
const REPORTED = [
  ConfigError, StoreError, ProposeError, InitError, AppError, RoleError, TriageError, BudgetError, SeatFileError,
  ProvenanceInputError, SeatAddError,
  // The superclass of GitHubError and StateError both.
  GhError,
] as const

/** What the system says of a file that is missing, of the wrong kind, or closed to this user. */
const UNREADABLE = ['ENOENT', 'EACCES', 'EPERM', 'EISDIR', 'ENOTDIR', 'ELOOP']

const isUnreadableFile = (error: unknown): error is Error => {
  const { code, syscall } = error as NodeJS.ErrnoException
  return error instanceof Error && syscall !== undefined && UNREADABLE.includes(code ?? '')
}

export const isReported = (error: unknown): error is Error => REPORTED.some((kind) => error instanceof kind)

/** A start check that failed. Its message is the check's own. */
export class FailedStart extends Error {
  /** 1 where starting again may work without a person fixing the setup first, otherwise 78. */
  readonly status: number

  constructor(failed: Error) {
    super(failed.message)
    this.status = failed instanceof AppError && failed.failure !== 'refused' ? 1 : REFUSAL_STATUS
  }
}

/**
 * Runs the checks of one start. Two kinds of error are a failed start: one that a check raises on
 * purpose, and the system's error for a file it cannot read. Any other is a crash, and passes through
 * unchanged, so that the supervisor restarts it like any other.
 */
export async function startChecks<T>(checks: () => Promise<T>): Promise<T> {
  try {
    return await checks()
  } catch (error) {
    throw isReported(error) || isUnreadableFile(error) ? new FailedStart(error) : error
  }
}

/**
 * Logs why a start failed and returns the status to exit with. Under `IGOR_REFUSAL_WAIT=1` it first
 * waits, since compose restarts every exit and could otherwise retry a bad setup at once. A
 * stop signal ends the wait, and the status is then 0, as it is when the same signal stops `igor serve`.
 */
export async function endFailedStart(
  failed: FailedStart,
  say: (text: string) => void,
  env: NodeJS.ProcessEnv = process.env,
  signalled: () => Promise<void> = untilSignalled,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<number> {
  say(`${failed.message}\n`)
  if (env['IGOR_REFUSAL_WAIT'] !== '1') return failed.status
  const stopped = signalled().then(() => 0)
  say(`The start failed. Exiting with status ${failed.status} in ${REFUSAL_WAIT_MS / 1000} seconds.\n`)
  return Promise.race([stopped, sleep(REFUSAL_WAIT_MS).then(() => failed.status)])
}
