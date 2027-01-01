import { gh, GhError } from './gh.js'

/**
 * Machine output gets a machine venue. State lives on an orphan branch so `main` stays
 * purely human-meaningful, while state still survives a fresh clone and stays inspectable
 * with `git show <branch>:<path>`.
 */
export const STATE_BRANCH = 'igor-state'

export class StateError extends GhError {}

/** `updateState` could not read the file, so it wrote nothing. */
export class UnreadError extends StateError {}

const ghJson = gh

async function branchExists(repo: string, branch: string): Promise<boolean> {
  try {
    await ghJson(['api', `repos/${repo}/git/ref/heads/${branch}`, '--jq', '{ref}'])
    return true
  } catch {
    return false
  }
}

/**
 * Creates the state branch with no parent, so it shares no history with `main` and cannot be
 * merged into it by accident.
 */
async function createOrphanBranch(repo: string, branch: string): Promise<void> {
  const tree = (await ghJson(
    ['api', `repos/${repo}/git/trees`, '--method', 'POST', '--input', '-'],
    JSON.stringify({
      tree: [
        {
          path: 'README.md',
          mode: '100644',
          type: 'blob',
          content:
            '# igor state\n\nMachine-written. Watermarks, decisions, transcripts and budget\n' +
            'observations. Shares no history with `main` on purpose.\n\n' +
            'This is a **cache**: the tracker is the source of truth for what is claimed.\n' +
            'Deleting this branch costs re-examination, never a duplicate claim.\n',
        },
      ],
    }),
  )) as { sha: string }

  const commit = (await ghJson(
    ['api', `repos/${repo}/git/commits`, '--method', 'POST', '--input', '-'],
    JSON.stringify({ message: 'Initialize igor state', tree: tree.sha, parents: [] }),
  )) as { sha: string }

  await ghJson(
    ['api', `repos/${repo}/git/refs`, '--method', 'POST', '--input', '-'],
    JSON.stringify({ ref: `refs/heads/${branch}`, sha: commit.sha }),
  )
}

export async function ensureStateBranch(repo: string, branch = STATE_BRANCH): Promise<void> {
  if (!(await branchExists(repo, branch))) await createOrphanBranch(repo, branch)
}

/** Raw bytes, for the append-only logs that are newline-delimited rather than a JSON document. */
export async function readStateRaw(
  repo: string,
  path: string,
  branch = STATE_BRANCH,
): Promise<string | undefined> {
  try {
    const file = (await ghJson([
      'api',
      `repos/${repo}/contents/${path}?ref=${branch}`,
      '--jq',
      '{content}',
    ])) as { content: string }
    return Buffer.from(file.content, 'base64').toString('utf8')
  } catch {
    return undefined
  }
}

/**
 * Returns undefined rather than throwing when absent — state is a cache, not a dependency. A read that
 * fails returns undefined too, unless `failures` is `throw`. Only a 404 says that the file is absent.
 */
export async function readState<T>(
  repo: string,
  path: string,
  branch = STATE_BRANCH,
  failures: 'absent' | 'throw' = 'absent',
): Promise<T | undefined> {
  try {
    return (await readForUpdate<T>(repo, path, branch)).value
  } catch (error) {
    if (failures === 'throw') throw error
    return undefined
  }
}

/** What a file holds, and its `sha`, which a write that replaces it must name. Neither where there is no such file. Throws where the read fails. */
async function readForUpdate<T>(repo: string, path: string, branch: string): Promise<{ value?: T; sha?: string }> {
  let file: { content: string; sha: string }
  try {
    file = await ghJson(['api', `repos/${repo}/contents/${path}?ref=${branch}`, '--jq', '{content, sha}'])
  } catch (error) {
    if (error instanceof GhError && error.status === 404) return {}
    throw error
  }
  try {
    return { value: JSON.parse(Buffer.from(file.content, 'base64').toString('utf8')) as T, sha: file.sha }
  } catch {
    return { sha: file.sha }
  }
}

async function putFile(
  repo: string, path: string, content: string, sha: string | undefined, message: string, branch: string,
): Promise<void> {
  await ghJson(
    ['api', `repos/${repo}/contents/${path}`, '--method', 'PUT', '--input', '-'],
    JSON.stringify({
      message, branch, content: Buffer.from(content, 'utf8').toString('base64'), ...(sha === undefined ? {} : { sha }),
    }),
  )
}

async function currentSha(repo: string, path: string, branch: string): Promise<string | undefined> {
  try {
    const file = (await ghJson([
      'api',
      `repos/${repo}/contents/${path}?ref=${branch}`,
      '--jq',
      '{sha}',
    ])) as { sha: string }
    return file.sha
  } catch {
    return undefined
  }
}

const UPDATE_TRIES = 5

/**
 * Applies `change` to what the file holds now, for a file that several processes write.
 *
 * The write names the `sha` of the read that `change` was given, so GitHub refuses it where anybody
 * has written the file since. The file is then read again and `change` applied to that, so `change`
 * can run several times. `writeState` is no substitute: it reads the `sha` just before it writes, so it
 * replaces what another process wrote after `writeState`'s caller read the file.
 */
export async function updateState<T>(
  repo: string,
  path: string,
  change: (stored: T | undefined) => T,
  message: string,
  branch = STATE_BRANCH,
): Promise<void> {
  for (let tries = 1; ; tries += 1) {
    const { value, sha } = await readForUpdate<T>(repo, path, branch).catch((error: unknown) => {
      throw new UnreadError((error as Error).message)
    })
    const next = `${JSON.stringify(change(value), null, 2)}\n`
    if (value !== undefined && `${JSON.stringify(value, null, 2)}\n` === next) return
    if (sha === undefined) await ensureStateBranch(repo, branch)
    try {
      await putFile(repo, path, next, sha, message, branch)
      return
    } catch (error) {
      // 409 where the file or the branch has changed since the read, and 422 where the file has been created since.
      const moved = error instanceof GhError && (error.status === 409 || error.status === 422)
      if (!moved || tries === UPDATE_TRIES) throw error
    }
  }
}

/**
 * Writes only when the content actually differs. Discovery runs on an interval and most
 * cycles change nothing; writing regardless would fill the branch with empty commits.
 */
export async function writeState(
  repo: string,
  path: string,
  value: unknown,
  message: string,
  branch = STATE_BRANCH,
): Promise<boolean> {
  await ensureStateBranch(repo, branch)
  const next = `${JSON.stringify(value, null, 2)}\n`
  const existing = await readState<unknown>(repo, path, branch)
  if (existing !== undefined && `${JSON.stringify(existing, null, 2)}\n` === next) return false

  await putFile(repo, path, next, await currentSha(repo, path, branch), message, branch)
  return true
}

/**
 * Where a record stamped `at` belongs. One file per UTC day, so a log stops growing at
 * midnight and an append re-uploads a day of traffic rather than all of history.
 */
export function partitionPath(path: string, at: string): string {
  return `${path.replace(/\.ndjson$/, '')}/${at.slice(0, 10)}.ndjson`
}

/** Names of the `.ndjson` files in a directory, sorted. An absent directory reads as empty. */
async function listPartitions(repo: string, dir: string, branch: string): Promise<string[]> {
  try {
    const entries = await ghJson<unknown>(['api', `repos/${repo}/contents/${dir}?ref=${branch}`])
    if (!Array.isArray(entries)) return []
    return (entries as { name?: unknown; type?: unknown }[])
      .filter((e) => e.type === 'file' && typeof e.name === 'string' && e.name.endsWith('.ndjson'))
      .map((e) => e.name as string)
      .sort()
  } catch {
    return []
  }
}

/**
 * A whole log, oldest first: the unpartitioned file, then every partition in date order.
 *
 * The unpartitioned file holds records written before this log was partitioned, so it leads.
 * Partition names are ISO dates, so sorting them by name orders them by time.
 */
/**
 * A past day's partition never changes, so it is read once per process.
 *
 * `loadSpend` reads the whole log on every budget gate, and `serve` gates once per item — so
 * an uncached read costs a request per day of history, every item. Sixty gates an hour against
 * a 5,000/hour REST budget reaches the limit in about eighty days, and sooner where several
 * processes share one account, since the limit is per account rather than per token.
 *
 * Today's partition and the directory listing are always re-read. Both are constant, and it is
 * the per-day term that grows.
 */
const settled = new Map<string, string>()

/** Tests share a process, so a fake repository's contents must not outlive its test. */
export function forgetSettledPartitions(): void {
  settled.clear()
}

export async function readLog(
  repo: string,
  path: string,
  branch = STATE_BRANCH,
  now: number = Date.now(),
): Promise<string> {
  const dir = path.replace(/\.ndjson$/, '')
  const today = new Date(now).toISOString().slice(0, 10)
  const names = await listPartitions(repo, dir, branch)
  const parts = await Promise.all(
    names.map(async (name) => {
      const key = `${repo}\u0000${branch}\u0000${dir}/${name}`
      const settledDay = name.replace(/\.ndjson$/, '') < today
      if (settledDay) {
        const hit = settled.get(key)
        if (hit !== undefined) return hit
      }
      const body = await readStateRaw(repo, `${dir}/${name}`, branch)
      if (settledDay && body !== undefined) settled.set(key, body)
      return body
    }),
  )
  // A part whose last line lost its newline must not glue itself onto the next part's first.
  return parts
    .filter((part): part is string => part !== undefined && part !== '')
    .map((part) => (part.endsWith('\n') ? part : `${part}\n`))
    .join('')
}

/**
 * Appends a timestamped record to a newline-delimited JSON log on the state branch.
 *
 * The Contents API has no append, so the day's partition is downloaded and re-uploaded with
 * the line on the end. Partitioning is what bounds that: the file being rewritten is one
 * day's, not the log's whole history. Read the log back with `readLog`, never by path.
 */
export async function appendRecord(
  repo: string,
  path: string,
  record: Record<string, unknown>,
  message: string,
  branch = STATE_BRANCH,
): Promise<void> {
  await ensureStateBranch(repo, branch)
  // One clock read: a write straddling midnight must not stamp a record outside its partition.
  const at = new Date().toISOString()
  const line = `${JSON.stringify({ at, ...record })}\n`
  const target = partitionPath(path, at)

  let existing = ''
  let sha: string | undefined
  try {
    const file = (await ghJson([
      'api',
      `repos/${repo}/contents/${target}?ref=${branch}`,
      '--jq',
      '{content, sha}',
    ])) as { content: string; sha: string }
    existing = Buffer.from(file.content, 'base64').toString('utf8')
    sha = file.sha
  } catch {
    // First record of the day for this log.
  }

  await ghJson(
    ['api', `repos/${repo}/contents/${target}`, '--method', 'PUT', '--input', '-'],
    JSON.stringify({
      message,
      branch,
      content: Buffer.from(existing + line, 'utf8').toString('base64'),
      ...(sha === undefined ? {} : { sha }),
    }),
  )
}
