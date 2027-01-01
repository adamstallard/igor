import { spawn } from 'node:child_process'

/**
 * One wrapper around the `gh` CLI, so every call goes through one place.
 *
 * Whom a call acts as depends on the command. `igor run` and `igor serve` name a token source
 * with `actAs`, and every call then authenticates as the Igor's GitHub App. A person's own
 * commands name none, so `gh` acts as whatever login that person set up.
 *
 * Always spawn rather than `execFile`: promisified `execFile` silently ignores an `input`
 * option — that belongs to `execFileSync` — so anything reading stdin hangs forever waiting on
 * input that never arrives.
 */
export class GhError extends Error {
  /**
   * The HTTP status, where `gh` named one. Callers act on a specific code — a merge that
   * conflicts answers 409 and is a routine outcome, not a fault — and reading it back off the
   * message at each call site would spread the same fragile parse over the codebase.
   */
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

/**
 * The HTTP status `gh` reports for a failing request. It is read from stderr only: stdout carries
 * the response body, which can contain any text, including something that looks like a status.
 *
 * `gh` prints one of two forms. Where the response body was JSON carrying a message, it prints
 * `gh: <message> (HTTP <code>)`, and the parenthesised `(HTTP <code>)` is distinctive enough to
 * match anywhere. Otherwise, such as for a proxy's HTML page or an empty JSON object, it prints a
 * bare `gh: HTTP <code>` line, which is matched only as a whole line so that `HTTP` and three
 * digits inside some other message are not read as a status.
 */
function statusFrom(stderr: string): number | undefined {
  const match = stderr.match(/\(HTTP (\d{3})\)/) ?? stderr.match(/^gh: HTTP (\d{3})\s*$/m)
  return match?.[1] === undefined ? undefined : Number(match[1])
}

/** Supplies the token every `gh` call authenticates with, or none for a person's own login. */
export type TokenSource = () => Promise<string>

let credential: TokenSource | undefined

/**
 * Makes every later `gh` call act as the holder of `source`'s token, or, given nothing, as the
 * person's own login again. The token is asked for per call, so a source that renews it is
 * always asked for a current one.
 */
export function actAs(source: TokenSource | undefined): void {
  credential = source
}

/**
 * Tokens `gh` would read before its stored login, or in place of `GH_TOKEN`. Removed from a call
 * that acts as the App, so an ambient token cannot win over the App's for any host.
 */
const AMBIENT = ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN'] as const

/** The environment of one `gh` child acting as `token`'s holder: the Igor's own, with only that token. */
export function ghEnv(base: NodeJS.ProcessEnv, token: string): NodeJS.ProcessEnv {
  const env = { ...base }
  for (const name of AMBIENT) delete env[name]
  env['GH_TOKEN'] = token
  return env
}

/**
 * How long one `gh` call may run by default. All the pages of a paged read are one call. The
 * slowest real call measured, a paged read of 37 MB, took 16 seconds.
 */
export const GH_LIMIT_MS = 120_000

/**
 * Runs `gh` and returns its stdout. If `gh` has not finished after `limitMs`, it is killed and the
 * call rejects with a `GhError` that has no status, as when GitHub does not answer. GitHub may still
 * have carried out a write that was cut off this way, so a caller that writes again must allow for
 * the first write being there.
 */
export async function ghRaw(
  args: readonly string[],
  input?: string,
  limitMs: number = GH_LIMIT_MS,
): Promise<string> {
  let env: NodeJS.ProcessEnv | undefined
  if (credential !== undefined) {
    try {
      env = ghEnv(process.env, await credential())
    } catch (error) {
      // A GhError like any failed call, because callers tell a read that did not happen from a
      // fault of their own by that class. Never falls through to the ambient login.
      throw new GhError(`gh ${args.slice(0, 2).join(' ')} was not run: ${(error as Error).message}`)
    }
  }
  return new Promise((resolve, reject) => {
    const child = spawn('gh', args, { stdio: ['pipe', 'pipe', 'pipe'], ...(env === undefined ? {} : { env }) })
    // A StringDecoder on each pipe, so a multi-byte character split across chunks arrives whole.
    // One search page carries every matching issue's title and body, far past the pipe buffer,
    // and a replacement character is legal inside a JSON string: the payload still parses and
    // the text inside it is silently wrong.
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => (stdout += chunk))
    child.stderr.on('data', (chunk) => (stderr += chunk))
    const limit = setTimeout(() => {
      reject(
        new GhError(
          `gh ${args.slice(0, 2).join(' ')} was stopped after ${limitMs / 1000}s without finishing; ` +
            `if it was a write, it may still have landed`,
        ),
      )
      // The rejection does not wait for `close`, because `close` waits for every process that holds
      // the pipes, and a process that `gh` started can outlive `gh`. The pipes are destroyed because,
      // left open, they would keep Igor from exiting until that process ends.
      for (const pipe of [child.stdin, child.stdout, child.stderr]) pipe.destroy()
      // Not SIGTERM, which a process can ignore.
      child.kill('SIGKILL')
    }, limitMs)
    child.on('error', () => clearTimeout(limit))
    child.on('close', () => clearTimeout(limit))
    // Wrapped, because `gh` missing from PATH rejects with a raw ENOENT, and a caller that
    // discriminates on GhError to tell a read that did not happen from a fault of its own
    // cannot see one through that.
    child.on('error', (error) => reject(new GhError(`gh could not be run: ${error.message}`)))
    child.on('close', (code) => {
      if (code === 0) resolve(stdout)
      else
        reject(
          new GhError(
            `gh ${args.slice(0, 2).join(' ')} failed: ${stderr.trim() || `exited ${code}`}`,
            statusFrom(stderr),
          ),
        )
    })
    // When `gh` exits before reading all of its input, this pipe can emit an error such as EPIPE, and
    // an `error` event with no listener ends Igor. The listener does nothing, because `gh`'s exit code
    // and stderr already say how the call went: `gh` exits 0 only once GitHub has answered with
    // success, whatever input is left, and otherwise says on stderr what failed.
    child.stdin.on('error', () => {})
    child.stdin.end(input ?? '')
  })
}

export async function gh<T = unknown>(
  args: readonly string[],
  input?: string,
  limitMs?: number,
): Promise<T> {
  const stdout = await ghRaw(args, input, limitMs)
  if (stdout.trim() === '') return null as T
  try {
    return JSON.parse(stdout) as T
  } catch {
    throw new GhError(`gh returned unparseable output: ${stdout.slice(0, 200)}`)
  }
}

/**
 * Every page of a list endpoint, flattened.
 *
 * `gh api --paginate` concatenates each page's JSON array into one stream, which is not a
 * document `JSON.parse` accepts. `--slurp` wraps them in an outer array instead, so one parse
 * yields pages and the flatten yields records.
 *
 * Worth the extra requests wherever truncation would be silent and wrong rather than merely
 * incomplete. GitHub returns issue comments oldest-first, so a single capped page drops the
 * *newest* — which is where a stop lives.
 */
export async function ghPaginated<T>(args: readonly string[], limitMs?: number): Promise<T[]> {
  const pages = await gh<T[][] | null>([...args, '--paginate', '--slurp'], undefined, limitMs)
  return (pages ?? []).flat()
}

/**
 * GraphQL is what makes discovery cheap: one request returns issues with their labels,
 * assignees and linked pull requests at a rate-limit cost of 1, where the REST equivalent is a
 * search plus a call per issue to find out whether work is already in flight.
 *
 * Errors arrive with HTTP 200 and an `errors` array, so they have to be checked for rather
 * than caught.
 */
export async function ghGraphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const args = ['api', 'graphql', '--input', '-']
  const body = await gh<{ data?: T; errors?: { message: string }[] }>(
    args,
    JSON.stringify({ query, variables }),
  )
  if (body?.errors?.length) {
    throw new GhError(`graphql: ${body.errors.map((e) => e.message).join('; ')}`)
  }
  if (body?.data === undefined) throw new GhError('graphql returned no data')
  return body.data
}
