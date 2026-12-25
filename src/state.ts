import { randomUUID } from 'node:crypto'
import { gh, ghDated, GhError } from './gh.js'
import { tree } from './github.js'

/**
 * Machine output gets a machine venue. State lives on an orphan branch so `main` stays
 * purely human-meaningful, while state still survives a fresh clone and stays inspectable
 * with `git show <branch>:<path>`.
 */
export const STATE_BRANCH = 'igor-state'

export class StateError extends GhError {}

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

/** Returns undefined rather than throwing when absent — state is a cache, not a dependency. */
export async function readState<T>(
  repo: string,
  path: string,
  branch = STATE_BRANCH,
): Promise<T | undefined> {
  try {
    const file = (await ghJson([
      'api',
      `repos/${repo}/contents/${path}?ref=${branch}`,
      '--jq',
      '{content}',
    ])) as { content: string }
    return JSON.parse(Buffer.from(file.content, 'base64').toString('utf8')) as T
  } catch {
    return undefined
  }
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

  const sha = await currentSha(repo, path, branch)
  await ghJson(
    ['api', `repos/${repo}/contents/${path}`, '--method', 'PUT', '--input', '-'],
    JSON.stringify({
      message,
      branch,
      content: Buffer.from(next, 'utf8').toString('base64'),
      ...(sha === undefined ? {} : { sha }),
    }),
  )
  return true
}

/**
 * Where a record stamped `at` belongs. One file per UTC day, so a log stops growing at
 * midnight and an append re-uploads a day of traffic rather than all of history.
 */
export function partitionPath(path: string, at: string): string {
  return `${path.replace(/\.ndjson$/, '')}/${at.slice(0, 10)}.ndjson`
}

/**
 * How many milliseconds this machine's clock is ahead of GitHub's: its reading as `headOf`'s latest
 * dated answer arrived, less that answer's `Date` header.
 */
let offset: number | undefined

/**
 * Asks GitHub for the time and returns how far ahead of it this machine's clock is, negative where
 * it is behind. Where the answer gives no time, returns the last offset measured, or undefined if none
 * has been.
 */
export async function clockOffset(repo: string, branch = STATE_BRANCH): Promise<number | undefined> {
  await headOf(repo, branch).catch(() => undefined)
  return offset
}

/**
 * The commit the state branch names now, or nothing where there is no branch yet. GitHub answers 404
 * both for a missing branch and for a repository this credential cannot see, and the second throws.
 */
async function headOf(repo: string, branch: string): Promise<string | undefined> {
  try {
    const { body, date } = await ghDated<{ sha: string }>([
      'api', `repos/${repo}/git/ref/heads/${branch}`, '--jq', '{sha: .object.sha}',
    ])
    if (date !== undefined) offset = Date.now() - date
    return body.sha
  } catch (error) {
    if (!(error instanceof GhError) || error.status !== 404) throw error
    await gh(['api', `repos/${repo}`, '--jq', '{name}'])
    return undefined
  }
}

/**
 * Names of the `.ndjson` files in a directory, sorted. A branch or directory that does not exist
 * reads as empty; a list that cannot be read, or that GitHub cut short, throws.
 *
 * Listed from the tree of the commit the branch names, because the contents API returns at most
 * 1,000 entries of a directory and says nothing of the rest.
 */
async function listPartitions(repo: string, dir: string, branch: string): Promise<string[]> {
  let sha = await headOf(repo, branch)
  for (const name of dir.split('/')) {
    if (sha === undefined) return []
    sha = (await tree(repo, sha)).tree.find((e) => e.path === name && e.type === 'tree')?.sha
  }
  if (sha === undefined) return []
  return (await tree(repo, sha)).tree
    .filter((e) => e.type === 'blob' && e.path.endsWith('.ndjson'))
    .map((e) => e.path)
    .sort()
}

/**
 * One partition's text and blob sha. Throws where it cannot be read, so no day goes missing
 * unnoticed. The contents API answers for a file over 1 MB with no content and the encoding
 * `none`, and the blobs API then serves it.
 */
async function readPartition(repo: string, path: string, branch: string): Promise<{ body: string; sha: string }> {
  const file = await gh<{ content: string; encoding?: string; sha: string }>([
    'api', `repos/${repo}/contents/${path}?ref=${branch}`, '--jq', '{content, encoding, sha}',
  ])
  const { content } =
    file.encoding === 'none'
      ? await gh<{ content: string }>(['api', `repos/${repo}/git/blobs/${file.sha}`, '--jq', '{content}'])
      : file
  return { body: Buffer.from(content, 'base64').toString('utf8'), sha: file.sha }
}

/**
 * Partitions older than the reader's yesterday, each read once per process.
 *
 * `loadSpend` reads the whole log on every budget gate, and `serve` gates once per item — so
 * an uncached read costs a request per day of history, every item. Sixty gates an hour against
 * a 5,000/hour REST budget reaches the limit in about eighty days, and sooner where several
 * processes share one account, since the limit is per account rather than per token.
 *
 * Yesterday's partition can still grow: a row stamped just before midnight can land after it, and
 * a host whose clock is behind goes on filing there. So yesterday's, every later one and the list
 * of partitions are read afresh each time, which costs the same however long the history is.
 */
const settled = new Map<string, string>()

/** Tests share a process, so a fake repository's contents must not outlive its test. */
export function forgetSettledPartitions(): void {
  settled.clear()
}

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Partitions read at once. GitHub refuses a client more than 100 requests at a time, and several
 * reads and several Igors can share one account.
 */
const READ_TOGETHER = 20

/**
 * A whole log in storage order: every partition, earlier days first, each in the order its rows
 * landed. Partition names are ISO dates, so sorting them by name orders them by day.
 *
 * Shows every row that landed before the read began, as long as none lands in a day older than
 * yesterday once this process has read it. Throws where the list of partitions or any one of them
 * cannot be read, rather than return a shorter log that looks whole.
 */
export async function readLog(
  repo: string,
  path: string,
  branch = STATE_BRANCH,
  now: number = Date.now(),
): Promise<string> {
  const dir = path.replace(/\.ndjson$/, '')
  const yesterday = new Date(now - DAY_MS).toISOString().slice(0, 10)
  const names = await listPartitions(repo, dir, branch)
  const partition = async (name: string): Promise<string> => {
    const key = `${repo}\u0000${branch}\u0000${dir}/${name}`
    const settledDay = name.replace(/\.ndjson$/, '') < yesterday
    const hit = settledDay ? settled.get(key) : undefined
    if (hit !== undefined) return hit
    const { body } = await readPartition(repo, `${dir}/${name}`, branch)
    if (settledDay) settled.set(key, body)
    return body
  }
  const parts: string[] = []
  for (let i = 0; i < names.length; i += READ_TOGETHER) {
    parts.push(...(await Promise.all(names.slice(i, i + READ_TOGETHER).map(partition))))
  }
  // A part whose last line lost its newline must not glue itself onto the next part's first.
  return parts
    .filter((part) => part !== '')
    .map((part) => (part.endsWith('\n') ? part : `${part}\n`))
    .join('')
}

/**
 * Appends a record to a newline-delimited JSON log on the state branch, stamped with the time and
 * an identifier no other row carries. A caller that must know the identifier before the row lands
 * sets `id` in the record itself.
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
  const line = `${JSON.stringify({ at, id: randomUUID(), ...record })}\n`
  const target = partitionPath(path, at)

  // A partition that cannot be read counts as empty, as it is on the day's first record. Where it
  // does exist, GitHub refuses the write below, because the write names no sha.
  const { body: existing, sha } = await readPartition(repo, target, branch).catch(() => ({ body: '', sha: undefined }))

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
