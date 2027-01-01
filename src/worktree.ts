import { constants as limits } from 'node:buffer'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants, createReadStream, type Stats } from 'node:fs'
import { access, appendFile, chmod, copyFile, lstat, mkdir, mkdtemp, readdir, readFile, readlink, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { everyPath, type PathList } from './post.js'

/**
 * How execution gets a working copy. Only execution needs a checkout: discovery, triage,
 * claiming and state all go through the API. A tree is disposable and made per task, so nothing
 * may assume a checkout persists between tasks or is shared with another.
 *
 * **`TreeProvider` deliberately says nothing about how a tree is made.** One Igor running one
 * task at a time is well served by a throwaway clone; many Igors on one server would want a
 * shared object store with `git worktree add` per task, so fetching is paid for once rather than
 * per task. Naming a shape here would build in the clone-per-task assumption that arrangement
 * exists to avoid.
 */

export class TreeError extends Error {}

/** A command that was stopped because it gave no answer in the time it had. */
class TimedOut extends TreeError {}

/** The mode git gives a symbolic link. */
const LINK = '120000'

/** Every tree this module makes is named with it, and only these may ever be swept. */
export const TREE_PREFIX = 'igor-tree-'

/**
 * What git stores at one path, and so what an artifact publishes there: a regular file, a
 * symbolic link or a submodule.
 *
 * Code that takes every path to have `content`, or every `content` to be a string, does not
 * compile: each kind declares the others' fields as undefined, and a file that is not text holds
 * its bytes.
 */
export type Stored =
  | {
      /** The file's blob: a string where the blob is text (see `contentOf`), else its bytes. */
      content: string | Buffer
      /**
       * Whether the file has an executable bit on disk. Always set it from the disk: a new pull
       * request and a resolution both publish it as the file's mode, in place of the one the
       * branch has, and a file without it is published as not executable.
       */
      executable?: boolean
      link?: undefined
      submodule?: undefined
    }
  | {
      /** A symbolic link's target, as bytes, since a target need not be valid UTF-8. */
      link: Buffer
      content?: undefined
      executable?: undefined
      submodule?: undefined
    }
  | {
      /** The commit a submodule names. */
      submodule: string
      content?: undefined
      executable?: undefined
      link?: undefined
    }

/**
 * A blob's bytes in the form `Stored` carries them: a string only where encoding it again gives
 * the same bytes. A blob with a NUL byte stays bytes too: git takes one to be binary, so code that
 * handles a string as text is not given one.
 */
export function contentOf(bytes: Buffer): string | Buffer {
  const text = bytes.toString('utf8')
  return !bytes.includes(0) && Buffer.from(text, 'utf8').equals(bytes) ? text : bytes
}

/** A path the run changed: what it holds now, that it was deleted, or that it cannot be read. */
export type ChangedFile = ChangedName &
  (
    | (Stored & { kind: 'added' | 'modified' })
    | { kind: 'deleted'; content: ''; executable?: undefined }
    /**
     * A path in the working tree that Igor cannot read, or that git cannot store as the tree
     * holds it or Igor cannot send. `why` is the reason, in words that fit in brackets after the
     * name, and is left out where Igor could not read the path. A directory's `path` ends in `/`. Execution publishes nothing from a run that has one.
     */
    | { kind: 'unreadable'; content: ''; executable?: undefined; why?: string }
  )

interface ChangedName {
  path: string
  /**
   * The name's bytes as git wrote them, present only where they are not valid UTF-8, so `path`
   * is a lossy decoding with U+FFFD in place of the bytes that did not decode (`named` decides
   * this). Execution never publishes a file that has one: it stops, and names the file by these
   * bytes.
   */
  rawName?: Buffer
}

/**
 * Splits the changed files into the files an artifact writes and the paths it removes.
 *
 * A path can be reported both ways at once: a file removed with git and written back again is
 * a deletion record and an addition record for the one path. The file on disk wins, because a
 * tree carries each path once, and a removal sent beside its own blob either drops the file from
 * the artifact or makes the host reject the whole tree.
 *
 * Use this wherever the split is needed, including the handoff that tells a person what the run
 * changed: a count computed separately can disagree with the artifact, and send the reader
 * looking for a deletion that is not in the diff.
 *
 * An unreadable path is in neither list, since it has no content to write. A removal of that
 * same path is left out too, since the working tree still holds it.
 */
export function carried(changed: readonly ChangedFile[]): {
  written: (ChangedName & Stored)[]
  removed: string[]
} {
  const present = changed.filter((c) => c.kind !== 'deleted')
  const paths = new Set(present.map((c) => c.path))
  return {
    written: present.flatMap((c) => (c.kind === 'unreadable' ? [] : [c])),
    removed: changed.filter((c) => c.kind === 'deleted' && !paths.has(c.path)).map((c) => c.path),
  }
}

/**
 * One path the base changed since the merge base, as the blob names on three sides. A submodule
 * has no blob, so its three fields hold the commit it names on each side.
 *
 * Blob names rather than content: a resolution is checked against these, and the check asks
 * only whether two blobs are the same one. Holding content instead would keep the whole of the
 * base's diff in memory for a question three blob names answer.
 */
export interface BaseChange {
  /** The name decoded, and — only where decoding lost it — the bytes git wrote. */
  path: string
  rawName?: Buffer
  /** The blob at the merge base. Absent where the base added the path. */
  before?: string
  /** The blob the base holds. Absent where the base deleted the path. */
  after?: string
  /**
   * The blob the tree's own head holds: what a resolution publishes for this path unless it
   * writes or deletes the path. Absent where head does not hold the path.
   */
  head?: string
  /**
   * The sides that hold a symbolic link, absent where none does. A file that holds only a link's
   * target has the same blob as the link, so comparing blobs alone takes one for the other.
   */
  links?: readonly Side[]
  /**
   * Set where head's copy lacks a change the merge made to it without a conflict, so that
   * publishing head's copy would undo that change.
   */
  merged?: true
}

/** One side of a base change, named as the field of `BaseChange` that holds its blob. */
export type Side = 'before' | 'after' | 'head'

/**
 * What `merge()` leaves for a resolution: the paths still in conflict, the two commits the
 * resolution is parented on, and what the base changed.
 */
export interface MergeState {
  /**
   * Paths git left unmerged, including delete/modify conflicts, which have no markers. Empty
   * where the merge was clean.
   */
  conflicts: string[]
  /** The clone's HEAD, which `merge --no-commit` leaves unchanged: a resolution's first parent. */
  head: string
  /** The commit merged in, fetched from `ref`: a resolution's second parent. */
  broughtIn: string
  /**
   * What the base changed since the merge base. A resolution is checked against it for reverts
   * before it is published.
   *
   * Computed here, in the clone, rather than by the code host that publishes: the comparison
   * needs the merge base and two trees that only the clone holds.
   */
  baseChanges: BaseChange[]
}

/**
 * The name git would store `content` under: the digest of `blob <length in bytes>\0` followed by
 * the bytes. A string stands for its UTF-8 bytes, which is what a publish sends.
 */
export function blobSha(content: string | Buffer, algorithm: 'sha1' | 'sha256' = 'sha1'): string {
  const bytes = typeof content === 'string' ? Buffer.from(content, 'utf8') : content
  return createHash(algorithm).update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
}

/**
 * Whether `content` is the blob named `sha`, answered by hashing in memory rather than by
 * writing anything to the repository.
 *
 * The length of the name settles the algorithm, which is the only place a repository's object
 * format is visible from here: forty hex characters is sha1, sixty-four is sha256.
 */
export const sameBlob = (content: string | Buffer, sha: string): boolean =>
  blobSha(content, sha.length === 64 ? 'sha256' : 'sha1') === sha

/**
 * Whether what is published at a path is the object named `sha`: a file's blob, the blob a link's
 * target is stored as, or the commit a submodule names.
 */
export const isObject = (stored: Stored, sha: string): boolean =>
  stored.submodule !== undefined
    ? stored.submodule === sha
    : sameBlob(stored.link !== undefined ? stored.link : stored.content, sha)

export interface WorkingTree {
  readonly path: string
  readonly repo: string
  /**
   * Saves what `changes` needs from the clone's `.git`, which the worker can then change. Call it
   * after any merge, just before the worker starts.
   */
  beforeWorker?(): Promise<void>
  /** Files the worker touched, read back from the tree rather than from what it claimed. */
  changes(): Promise<ChangedFile[]>
  /**
   * The commit this tree was cut from, which is the tree an artifact built from it must be
   * laid over. Re-reading the branch head at publish time instead opens a window the length of
   * a worker run: a path the base branch deletes inside it, and the worker deletes too, is
   * published as a removal of a path the base tree no longer holds, and the host refuses the
   * whole request with `422 GitRPC::BadObjectState`.
   *
   * Optional on the same terms as `merge`: `TreeProvider` says nothing about how a tree is
   * made, and a publisher that is not given one falls back to reading the branch head.
   */
  head?(): Promise<string>
  /**
   * Merges `ref` in without committing, leaving conflict markers where it conflicts.
   *
   * Optional, because `TreeProvider` deliberately says nothing about how a tree is made and
   * not every arrangement can offer this. A caller that needs it and does not find it hands
   * off rather than guessing at a resolution it has no way to compute.
   */
  merge?(ref: string): Promise<MergeState>
  /**
   * Whether the worker abandoned the merge that `merge` started, as `git merge --abort` does. The
   * tree may then lack changes of the base or of head's branch, and a commit with both as parents
   * would undo them.
   */
  mergeAbandoned?(): Promise<boolean>
  /**
   * A directory the worker may write to that is not part of the repository: empty when the
   * worker is given it, and removed with the tree. A worker writes its revert declarations here,
   * as a message to Igor rather than a change for the artifact.
   *
   * **Don't move it into the tree.** A repository can commit a file at any path inside itself,
   * and a declaration committed there would be in every fresh clone and read as this run's, on
   * every run.
   *
   * What the outbox guarantees is *when*: nothing is in it until this run puts it there. It does
   * not show where the bytes came from, since a worker that can run commands can copy a
   * committed file in. That case has a worker acting; what it rules out is a declaration that
   * takes effect with nobody acting at all.
   */
  readonly outbox: string
  release(): Promise<void>
}

export interface TreeProvider {
  readonly name: string
  provision(repo: string, ref?: string): Promise<WorkingTree>
}

/**
 * The end of the outbox's directory name. The outbox sits beside the clone, never inside it, so
 * no path in the repository can reach it.
 *
 * Exported for the startup sweep. A crash runs no `release()`, and a sweep that matched only the
 * clone's name would leave the outbox, which holds the run's declarations, behind for good.
 */
export const OUTBOX_SUFFIX = '-outbox'

function runBytes(
  cmd: string,
  args: readonly string[],
  cwd?: string,
  env?: NodeJS.ProcessEnv,
  input?: Buffer,
  limitMs?: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      ...(env === undefined ? {} : { env }),
      ...(limitMs === undefined ? {} : { timeout: limitMs, killSignal: 'SIGKILL' }),
    })
    // A command that exits without reading its input closes the pipe, and the exit code says why.
    child.stdin.on('error', () => undefined)
    child.stdin.end(input)
    // Never decode a chunk as it arrives: a multi-byte character the pipe splits in two becomes
    // replacement characters on both sides of the boundary, so a path git listed or the reason
    // it refused comes back wrong and nothing raises. Bytes in, one decode at the end.
    const out: Buffer[] = []
    const err: Buffer[] = []
    child.stdout.on('data', (c: Buffer) => out.push(c))
    child.stderr.on('data', (c: Buffer) => err.push(c))
    child.on('error', reject)
    child.on('close', (code, signal) => {
      if (code === 0) return resolve(Buffer.concat(out))
      if (limitMs !== undefined && signal === 'SIGKILL') {
        return reject(new TimedOut(`${cmd} ${args[0]}: gave no answer in ${limitMs / 1000} s`))
      }
      const why = Buffer.concat(err).toString('utf8').trim()
      reject(new TreeError(`${cmd} ${args[0]}: ${why || code}`))
    })
  })
}

async function run(cmd: string, args: readonly string[], cwd?: string, env?: NodeJS.ProcessEnv): Promise<string> {
  return (await runBytes(cmd, args, cwd, env)).toString('utf8')
}

/** Supplies the token one git command authenticates to GitHub with. */
export type GitToken = () => Promise<string>

/** The config key both helper entries set. A URL-scoped key, so no other host is touched. */
const HELPER_KEY = 'credential.https://github.com.helper'

/**
 * The variable the helper reads the token from. It is set in one git child's environment and
 * nowhere else, so the token is never in an argument list, where `ps` would show it.
 */
const TOKEN_VARIABLE = 'IGOR_GIT_TOKEN'

/**
 * The environment of one git child that authenticates to GitHub with `token` and leaves nothing
 * behind. Nothing is written to a config file: a helper there would reach every git that reads
 * it, the worker's among them.
 *
 * `GIT_CONFIG_*` outranks every config file. Its first entry, an empty helper, clears any helper
 * a config file sets for `https://github.com`; the second answers git's `get` with the token.
 * Both are numbered after the `GIT_CONFIG_*` entries already in `base`, which keep working.
 *
 * **Without `configFiles`, for the clone and the fetches, no global or system config file is
 * read.** A file there can take a command off the token without naming a helper:
 * `url.<base>.insteadOf` turns `https://github.com/` into SSH, which authenticates as the host's
 * key, or into a URL carrying a person's token. So a proxy set only as `http.proxy` there does
 * not reach these commands; the environment's proxy variables do. The repository's own
 * `.git/config` is still read by the fetches `merge` makes, which run before the worker can
 * edit it.
 *
 * **With `configFiles`, for the checkout after the clone**, which fetches nothing through git
 * itself: the tree is made under the configuration every later git command in it reads, so a
 * smudge filter such as Git LFS's runs, and authenticates with the token where it fetches.
 */
export function gitEnv(
  base: NodeJS.ProcessEnv,
  token: string,
  options: { configFiles?: boolean } = {},
): NodeJS.ProcessEnv {
  const raw = (base['GIT_CONFIG_COUNT'] ?? '').trim()
  const offset = raw === '' ? 0 : Number(raw)
  if (!Number.isInteger(offset) || offset < 0) {
    throw new TreeError(`GIT_CONFIG_COUNT is "${raw}", which git refuses; fix or unset it`)
  }
  return {
    ...base,
    GIT_CONFIG_COUNT: String(offset + 2),
    [`GIT_CONFIG_KEY_${offset}`]: HELPER_KEY,
    [`GIT_CONFIG_VALUE_${offset}`]: '',
    [`GIT_CONFIG_KEY_${offset + 1}`]: HELPER_KEY,
    [`GIT_CONFIG_VALUE_${offset + 1}`]:
      `!f() { test "$1" = get || return 0; echo username=x-access-token; echo "password=$${TOKEN_VARIABLE}"; }; f`,
    [TOKEN_VARIABLE]: token,
    ...(options.configFiles === true ? {} : { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }),
    // A refused token fails the command rather than waiting on a prompt nobody will answer.
    GIT_TERMINAL_PROMPT: '0',
  }
}

/** The environment for one networked git command: as the token's holder, or as inherited without one. */
async function networkEnv(token: GitToken | undefined): Promise<NodeJS.ProcessEnv | undefined> {
  return token === undefined ? undefined : gitEnv(process.env, await token())
}

/**
 * The committer identity `ClonedTree.merge` gives git. Git refuses to merge without one, even
 * with `--no-commit`, and a host may have none configured. `ClonedTree.merge` makes no commit, so
 * this name and email are never published.
 */
const MERGE_IDENTITY = { GIT_COMMITTER_NAME: 'igor', GIT_COMMITTER_EMAIL: 'igor@localhost.invalid' }

/** One `git status -z` record: the two status columns, and the name as the bytes git wrote. */
export interface StatusRecord {
  flags: string
  path: Buffer
}

/** Splits `-z` output into its entries, dropping the empty one every trailing NUL leaves. */
function nulSeparated(out: Buffer): Buffer[] {
  const entries: Buffer[] = []
  for (let at = 0; at < out.length; ) {
    const nul = out.indexOf(0, at)
    const end = nul === -1 ? out.length : nul
    if (end > at) entries.push(out.subarray(at, end))
    at = end + 1
  }
  return entries
}

/**
 * How many bytes of pathspec go into one `ls-tree`. Well under `ARG_MAX` — 1 MiB on darwin, and
 * Linux caps a single argument at 128 KiB regardless of the total.
 */
const PATHSPEC_BUDGET = 100_000

/**
 * Which of `paths` the tree's own HEAD holds. A removal is valid only for a path HEAD holds,
 * because HEAD is the tree an artifact is laid over, and no status flag answers this reliably
 * (see `changes()`).
 *
 * **Keyed by the bytes git wrote, not by the decoded name.** Two names differing only in bytes
 * that do not decode share one string, so a set keyed on the string answers for one of them
 * with the other's entry.
 *
 * One process per `PATHSPEC_BUDGET` of names, and none at all where nothing is being removed:
 * the cost is proportional to the removals in hand, not to the size of the repository.
 */
async function heldByHead(git: OwnGit, paths: readonly Buffer[]): Promise<Set<string>> {
  // `:(literal)`, because a pathspec is a glob otherwise: `foo*` would match `foobar` and call a
  // path HEAD does not hold held, while `a[b].txt` would match nothing and call a path it does
  // hold absent. Joined in bytes, like `inside`, so the prefix cannot disturb the name.
  //
  // Every caller filters out names that are not text first. `spawn` takes arguments as strings
  // and writes them to `argv` as UTF-8, so bytes that did not decode cannot make the trip — they
  // would arrive as U+FFFD, match nothing, and turn a removal into a silent omission.
  const specs = paths.map((p) => Buffer.concat([Buffer.from(':(literal)'), p]).toString('utf8'))
  const held = new Set<string>()
  for (let at = 0; at < specs.length; ) {
    const batch: string[] = []
    for (let bytes = 0; at < specs.length; at += 1) {
      bytes += Buffer.byteLength(specs[at]!) + 1
      if (bytes > PATHSPEC_BUDGET && batch.length > 0) break
      batch.push(specs[at]!)
    }
    const listed = await git.run([
      'ls-tree',
      'HEAD',
      '-z',
      '-r',
      '--name-only',
      '--full-tree',
      '--',
      ...batch,
    ])
    for (const name of nulSeparated(listed)) held.add(name.toString('latin1'))
  }
  return held
}

/**
 * Splits `git status -z` output into records without decoding any name.
 *
 * A filename is bytes, and on ext4 the only ones it may not contain are `/` and NUL — which is
 * why `-z` separates on NUL. Decoded to a string first, a name that is not valid UTF-8 becomes
 * replacement characters, and the file under that name is one nothing can open.
 *
 * Exported so the parse can be tested against byte sequences no filesystem here will hold.
 */
export function statusRecords(status: Buffer): StatusRecord[] {
  const entries = nulSeparated(status)
  const records: StatusRecord[] = []
  for (let i = 0; i < entries.length; i += 1) {
    const flags = entries[i]!.subarray(0, 2).toString('latin1')
    // Each entry is one record. **This relies on `changes()` passing `--no-renames`:** with
    // rename detection, a rename or copy takes two entries, the new path and then the original
    // on its own, and reading the second as a status line cuts a path out of a filename.
    const path = entries[i]!.subarray(3)
    records.push({ flags, path })
  }
  return records
}

/**
 * Statuses that mean the file is gone: the work-tree column reads `D`, or the index says
 * deleted and the work tree has nothing to add.
 *
 * `MD` must count, like `AD`: a path the merge staged and the worker then removed is a deletion.
 * Missed, it would be treated as an unreadable file and dropped from both the files and the
 * deletions, so the resolution would keep the artifact's older copy and undo the base's change
 * to that path.
 */
const GONE = /^(?:.D|D )$/

/**
 * Either side of an unmerged entry, which is where a delete/modify conflict shows up. Tested
 * before `GONE`, because `UD` reads as gone by that shape while the file is still on disk:
 * reported deleted it would throw away the side the artifact edited.
 */
const UNMERGED = /^(?:U.|.U|AA|DD)$/

/**
 * Joins a name onto the tree it sits in, in bytes. `path.join` takes strings, and a name that
 * is not valid UTF-8 does not survive one: what comes back names no file on disk.
 */
const inside = (tree: string, name: Buffer): Buffer => Buffer.concat([Buffer.from(`${tree}/`), name])

/**
 * A name as a `ChangedFile` carries it: decoded, and — only where decoding lost it — the bytes
 * git actually wrote.
 *
 * The test is a **round trip**, not a search for U+FFFD. A file may legitimately be named with
 * that character, so a search refuses a name that publishes perfectly well; re-encoding the
 * decoded string and comparing it to the bytes has no such case, and no heuristic in it.
 */
export function named(name: Buffer): { path: string; rawName?: Buffer } {
  const path = name.toString('utf8')
  return Buffer.from(path, 'utf8').equals(name) ? { path } : { path, rawName: name }
}

/**
 * Writes a name that is not text so it can be read: printable ASCII as itself, every other byte
 * as `\xHH`, and the backslash doubled so no ordinary name can spell an escape.
 *
 * Distinct bytes give distinct renderings, which is the property that matters — two names
 * differing only in the bytes that did not decode are the case a refusal has to tell apart,
 * and naming both by their decoded spelling names one of them twice.
 *
 * **The backtick and the space are escaped too, although both are printable.** A refusal puts
 * the name inside a code span so markdown leaves the backslashes alone, and the span is what
 * makes those two unsafe: a backtick closes it early, dropping the rest of the name into body
 * text where `\\` collapses to `\`; and a span whose content begins and ends with a space has
 * one taken off each end, so ` \xe9 ` and `\xe9` arrive as the same name. Every other printable
 * byte is inert inside a span, and escaping those would only make the name harder to read.
 */
export function quoteName(name: Buffer): string {
  let out = ''
  for (const byte of name) {
    if (byte === 0x5c) out += '\\\\'
    else if (byte > 0x20 && byte <= 0x7e && byte !== 0x60) out += String.fromCharCode(byte)
    else out += `\\x${byte.toString(16).padStart(2, '0')}`
  }
  return out
}

/**
 * A changed file's name for a person to read: the bytes where the name is not text, and the
 * name itself — backslashes doubled — where it is.
 *
 * **Both sides, or neither.** A backslash is a legal byte in a filename, so doubling only
 * inside `quoteName` leaves a file really named `a\xe9.md` reading exactly like the escape of
 * one named with the byte `0xe9`. That is the collision the refusal exists to stop, reappearing
 * in the sentence that reports it.
 *
 * What keeps the two sides apart is the parity of each backslash run: an escape always carries
 * an odd one, a doubled name never can. Only the escaped side is safe inside a markdown code
 * span, because a backtick in an ordinary name passes through unescaped. The code spans
 * execution writes, the unnameable-file refusal and `Undone.path`, wrap only names with
 * `rawName`; a new site that wraps an ordinary name must escape that branch too.
 */
export const showName = (file: Pick<ChangedFile, 'path' | 'rawName'>): string =>
  file.rawName === undefined ? file.path.replaceAll('\\', '\\\\') : quoteName(file.rawName)

/**
 * A changed file's name as a markdown code span that nothing in the name can end or alter.
 *
 * The fence is one backtick longer than any run of them in the name, so a backtick shows as
 * itself. Control and invisible characters, and a space at either end, are written as their
 * bytes: two newlines would end the paragraph and the span with it, and markdown strips a space
 * from each end of a span.
 */
export function codeSpan(file: Pick<ChangedFile, 'path' | 'rawName'>): string {
  const name = showName(file).replace(/[\p{C}\p{Zl}\p{Zp}]|^ | $/gu, (c) => quoteName(Buffer.from(c)))
  const longest = Math.max(0, ...(name.match(/`+/g) ?? []).map((run) => run.length))
  const fence = '`'.repeat(longest + 1)
  const pad = name.startsWith('`') || name.endsWith('`') ? ' ' : ''
  return `${fence}${pad}${name}${pad}${fence}`
}

/**
 * A clause naming the unreadable paths in `changed`, or undefined where there is none. A path git
 * cannot store comes with its reason.
 */
export function unreadableIn(changed: readonly ChangedFile[], list: PathList = everyPath): string | undefined {
  const unread: string[] = []
  const unstorable: string[] = []
  for (const c of changed) {
    if (c.kind !== 'unreadable') continue
    if (c.why === undefined) unread.push(codeSpan(c))
    else unstorable.push(`${codeSpan(c)} (${c.why})`)
  }
  const clauses = [
    ...(unread.length === 0 ? [] : [`${list(unread)} could not be read by this Igor`]),
    ...(unstorable.length === 0 ? [] : [`${list(unstorable)} could not be published`]),
  ]
  return clauses.length === 0 ? undefined : clauses.join(', and ')
}

/** macOS takes composed and decomposed spellings, and by default both cases, for one name. */
const LOOSE_NAMES = process.platform === 'darwin'

/**
 * Has git on macOS use each name as the disk, the index or a command line gives it. Git's default
 * there is to compose every name it reads from the disk or from `argv`. A file that HEAD holds
 * under a decomposed name would then count as a new file under the composed one, and a pathspec
 * for the name HEAD holds would match nothing. Git on other systems ignores the setting.
 */
const NAMES_AS_GIVEN = { section: 'core', setting: 'precomposeunicode=false' } as const

/** A key that two paths share where the file system takes them for one. */
const pathKey = (name: Buffer): string =>
  LOOSE_NAMES ? name.toString('utf8').normalize('NFC').toLowerCase() : name.toString('latin1')

/** Whether a file system call failed because nothing is at the path any more. */
const isGone = (error: unknown): boolean =>
  ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')

/**
 * What is at `name` in `tree`. Where a directory above it is now a link, the answer is `gone`, as
 * git also treats it: following that link could lead out of the tree.
 */
async function lookAt(tree: string, name: Buffer): Promise<Stats | 'gone' | 'unknown'> {
  try {
    for (let at = name.indexOf(SLASH); at !== -1; at = name.indexOf(SLASH, at + 1)) {
      if ((await lstat(inside(tree, name.subarray(0, at)))).isSymbolicLink()) return 'gone'
    }
    return await lstat(inside(tree, name))
  } catch (error) {
    return isGone(error) ? 'gone' : 'unknown'
  }
}

/** Whether `name` is a directory in `tree`, and not a link to one. */
async function isDirectory(tree: string, name: Buffer): Promise<boolean> {
  const at = await lookAt(tree, name)
  return typeof at !== 'string' && at.isDirectory()
}

/** Whether this process may read the file at `path`. */
const readable = (path: Buffer): Promise<boolean> => access(path, constants.R_OK).then(() => true, () => false)

/**
 * Walks the directories under `tree`, itself included. A directory whose name `skip` accepts is
 * left out, with everything in it. Calls `closed` for each directory the walk reaches that this
 * process cannot list or cannot enter, with its path on disk and its name relative to `tree`.
 * Where `closed` answers true, it has opened the directory, and the walk goes into it.
 *
 * It never follows a symbolic link, `tree` included: a worker can leave one that leads out of
 * the tree, and `removeTree` changes the mode of what this finds.
 */
async function eachClosedDirectory(
  tree: string,
  skip: (name: Buffer) => boolean,
  closed: (path: Buffer, relative: Buffer) => Promise<boolean>,
): Promise<void> {
  const visit = async (relative: Buffer): Promise<Buffer[]> => {
    const path = relative.length === 0 ? Buffer.from(tree) : inside(tree, relative)
    const list = async () => {
      await access(path, constants.R_OK | constants.X_OK)
      return readdir(path, { withFileTypes: true, encoding: 'buffer' })
    }
    const entries = await list().catch(async (error: unknown) =>
      !isGone(error) && (await closed(path, relative)) ? list().catch(() => []) : [],
    )
    return entries
      .filter((entry) => entry.isDirectory() && !skip(entry.name))
      .map((entry) => (relative.length === 0 ? entry.name : Buffer.concat([relative, Buffer.from('/'), entry.name])))
  }
  if (!(await lstat(tree).catch(() => undefined))?.isDirectory()) return
  // One level at a time, so the directories of a level are checked side by side.
  let level: Buffer[] = [Buffer.alloc(0)]
  while (level.length > 0) level = (await Promise.all(level.map(visit))).flat()
}

/**
 * Removes a directory the worker could write to. First gives this process access again to that
 * directory and each one inside it, where it cannot list or enter them, because `rm` fails with
 * `EACCES` on a closed directory that holds a file, and everything around it would stay on disk.
 */
export async function removeTree(path: string): Promise<void> {
  await eachClosedDirectory(
    path,
    () => false,
    async (dir) => {
      try {
        await chmod(dir, ((await lstat(dir)).mode & 0o7777) | 0o700)
        return true
      } catch {
        // It stays closed, and the walk goes on to the others. If it holds a file, the `rm` below
        // fails on it.
        return false
      }
    },
  )
  await rm(path, { recursive: true, force: true })
}

/**
 * The markers that carry a label — the two ends of a hunk, and diff3's base. Each is followed
 * by a ref name, so it does not occur in ordinary source, and every file is read for it. Git
 * writes eight characters, not seven, in a file that each side renamed to another name. Eight `>`
 * are left out, because they can start a line quoted in a mail.
 */
export const CONFLICT_MARKER = /^(?:<{7,8} |\|{7,8} |>{7} )/m

/** One entry of git's index. `stage` is 0, or 1 to 3 for one version of a path in conflict. */
interface IndexEntry {
  path: Buffer
  mode: string
  object: string
  stage: number
}

/** The mode git gives a submodule. */
const SUBMODULE = '160000'

const SLASH = '/'.charCodeAt(0)

/** Why a repository inside the tree stops the run. */
const NESTED = 'a nested git repository'

/** The key a name is looked up by. latin1 gives distinct bytes distinct keys. */
const byBytes = (name: Buffer): string => name.toString('latin1')

/** How long one git command may take over a clone once the worker has exited. */
const GIT_LIMIT_MS = 600_000

/**
 * The largest file an artifact can carry. A request to the code host is one string, which must hold
 * the file in base64. Base64 is a third longer than the bytes, and half the limit leaves room.
 */
const LARGEST = Math.floor(limits.MAX_STRING_LENGTH / 2)

/** What decides how git reads a clone, as it was before the worker could write to the clone. */
interface Received {
  /** The commit to compare with, or empty in a repository that has none. */
  head: string
  /** The configuration in effect in the clone, as the text of a configuration file. */
  config: string
  /** `info/attributes` and `info/exclude`, where the clone has them from the machine's template directory. */
  attributes: Buffer
  exclude: Buffer
}

/**
 * Settings Igor's git must not have:
 * - a filter, a hook or `core.fsmonitor` is a program, and a relative path to one leads into the
 *   tree, where the program is the worker's;
 * - `core.worktree`, `core.bare` and `extensions.*` describe the clone's own git directory;
 * - the files that an include names are already part of what `configOf` lists;
 * - `core.safecrlf` can have git refuse a file whose line endings it could not convert back;
 * - `core.ignoreStat` has git treat files as unchanged without looking at them.
 */
const NOT_TAKEN =
  /^(?:filter\.|extensions\.|include\.|includeif\.|hook\.|core\.(?:fsmonitor|hookspath|worktree|bare|safecrlf|ignorestat)(?:\n|$))/

/**
 * The configuration git uses in `dir`, as the text of one file. This asks git instead of reading the
 * files, because a setting can depend on where the repository is or which branch is checked out.
 */
async function configOf(dir: string): Promise<string> {
  const quoted = (text: string) => `"${text.replace(/[\\"]/g, '\\$&').replaceAll('\n', '\\n')}"`
  // Each entry is `<key>\n<value>`, or only the key where the file gives no value, which means true.
  // Where `GIT_CONFIG` names a file, `git config` reads that file and no other. No other git
  // command does.
  const env = { ...process.env, GIT_CONFIG: undefined }
  return nulSeparated(await runBytes('git', ['config', '--list', '--includes', '-z'], dir, env))
    .map((entry) => entry.toString('latin1'))
    // Git lists a key above the first section too, and uses none.
    .filter((entry) => /^[^\n]+\./.test(entry) && !NOT_TAKEN.test(entry))
    .map((entry) => {
      const [key = '', ...value] = entry.split('\n')
      // A key is `<section>.<name>` or `<section>.<subsection>.<name>`, and only a subsection can hold a dot.
      const [first, last] = [key.indexOf('.'), key.lastIndexOf('.')]
      const section = first === last ? key.slice(0, first) : `${key.slice(0, first)} ${quoted(key.slice(first + 1, last))}`
      return `[${section}]\n\t${key.slice(last + 1)}${value.length === 0 ? '' : ` = ${quoted(value.join('\n'))}`}\n`
    })
    .join('')
}

/**
 * Git over a clone that a worker could write to, in which nothing the worker wrote decides which
 * program runs or which directory is read.
 *
 * **After the worker has exited, run git over its clone only through this.** The clone's `.git`
 * is the worker's to write. Its configuration can name a program for git to run, as a filter, as
 * `core.fsmonitor` or as a hook of any name, and no option turns all of them off. Its
 * `core.worktree` can point git at a directory outside the clone, whose files staging would then
 * publish.
 *
 * So each command runs in a git directory of Igor's own, made outside the clone once the worker
 * has exited, with the settings the clone had before the worker ran, less those in `NOT_TAKEN`. It
 * takes two things from the clone as it is now: a copy of the index, and the objects, which it only
 * reads. What Igor stages goes into that copy, and the clone is left as the worker left it.
 *
 * The index is the worker's too. It is needed for what only it holds, such as a submodule the
 * worker added, but nothing in it stands in for a file on disk (`reread`).
 */
class OwnGit {
  private constructor(
    private readonly tree: string,
    private readonly dir: string,
    /** The commit compared with, or empty in a repository that has none. */
    readonly head: string,
    private readonly limitMs: number,
  ) {}

  /** The paths, by `byBytes`, that the index holds and a sparse checkout keeps off the disk. */
  private readonly offDisk = new Set<string>()

  static async over(tree: string, received: Received, limitMs: number): Promise<OwnGit> {
    const { head, config, attributes, exclude } = received
    // Named as a tree is, so the startup sweep removes one that a crash left behind.
    const dir = await mkdtemp(join(tmpdir(), TREE_PREFIX))
    const git = new OwnGit(tree, dir, head, limitMs)
    try {
      const format = head.length === 64 ? 'sha256' : 'sha1'
      await git.run(['init', '--quiet', '--bare', '--template=', `--object-format=${format}`], undefined, {
        GIT_WORK_TREE: undefined,
        // In the other format, `reftable`, git ignores the HEAD file written below.
        GIT_DEFAULT_REF_FORMAT: 'files',
      })
      // Appended, so that the clone's settings win over what `git init` found of the file system.
      await appendFile(join(dir, 'config'), config, 'latin1')
      // `git init` has turned `core.precomposeunicode` on. The clone's settings turn it off only
      // where `beforeWorker` recorded them, so it is turned off here, after them.
      await appendFile(join(dir, 'config'), `[${NAMES_AS_GIVEN.section}]\n\t${NAMES_AS_GIVEN.setting}\n`)
      if (head !== '') await writeFile(join(dir, 'HEAD'), `${head}\n`)
      await mkdir(join(dir, 'objects', 'info'), { recursive: true })
      await writeFile(join(dir, 'objects', 'info', 'alternates'), `${join(tree, '.git', 'objects')}\n`)
      await mkdir(join(dir, 'info'), { recursive: true })
      await writeFile(join(dir, 'info', 'attributes'), attributes)
      await writeFile(join(dir, 'info', 'exclude'), exclude)
      await git.copyIndex()
      await git.clearFlags()
      return git
    } catch (error) {
      await git.close()
      throw error
    }
  }

  private async copyIndex(): Promise<void> {
    const from = join(this.tree, '.git')
    for (const name of await readdir(from)) {
      // A split index keeps most of its entries in a second file beside it.
      if (name !== 'index' && !name.startsWith('sharedindex.')) continue
      const stats = await lstat(join(from, name))
      // Opening a pipe the worker left there would wait for ever.
      if (!stats.isFile()) throw new TreeError(`the clone's .git/${name} is not a file`)
      await copyFile(join(from, name), join(this.dir, name))
      // **Never let the copy look newer than the original.** Git takes a file to be unchanged,
      // without reading it, where its size and times match its index entry and the file is older
      // than the index. An edit made in the second the index was written can leave the size and
      // times alone. With a newer time on the copy, git would not see that edit.
      const seconds = Math.floor(stats.mtimeMs / 1000)
      await utimes(join(this.dir, name), seconds, seconds)
    }
  }

  /**
   * Has git look at the files it was told not to. An index entry can carry a flag,
   * `skip-worktree` or `assume-unchanged`, that has `status` report no change to the file.
   *
   * `skip-worktree` stays where the file is not on disk: `git sparse-checkout` sets it on the files
   * it takes off the disk, which are not removals.
   */
  private async clearFlags(): Promise<void> {
    const seen: Buffer[] = []
    // Each record is `<tag> <path>`. The tag is `S` for `skip-worktree`, and in lower case for
    // `assume-unchanged`.
    for (const entry of nulSeparated(await this.run(['ls-files', '-v', '-z']))) {
      const tag = entry.subarray(0, 1).toString('latin1')
      if (!/[Sa-z]/.test(tag)) continue
      const path = entry.subarray(2)
      if (/s/i.test(tag) && (await lookAt(this.tree, path)) === 'gone') this.offDisk.add(byBytes(path))
      else seen.push(path)
    }
    await this.reread(seen)
  }

  /** Whether the index alone holds `path`, in a sparse checkout, so that staging must leave it. */
  holdsAlone(path: Buffer): boolean {
    return this.offDisk.has(byBytes(path))
  }

  /**
   * Has git take nothing from the index about these files but the mode and blob. An entry also
   * holds the size and times of the file it was made from, and may hold `skip-worktree` or
   * `assume-unchanged`. Where those say that the file is unchanged, staging leaves the entry as it
   * is without reading the file.
   */
  private async reread(paths: readonly Buffer[]): Promise<void> {
    if (paths.length === 0) return
    const asked = new Set(paths.map(byBytes))
    await this.put((await this.index()).filter((e) => e.stage === 0 && asked.has(byBytes(e.path))))
  }

  run(args: readonly string[], input?: Buffer, env: NodeJS.ProcessEnv = {}): Promise<Buffer> {
    const own = {
      ...process.env,
      GIT_DIR: this.dir,
      GIT_WORK_TREE: this.tree,
      // The machine's settings are in this directory's own file, as the clone had them.
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_COUNT: undefined,
      GIT_CONFIG_PARAMETERS: undefined,
      ...env,
    }
    return runBytes('git', args, this.tree, own, input, this.limitMs)
  }

  /** Every entry of the index. A path in conflict has one for each version git holds of it. */
  async index(): Promise<IndexEntry[]> {
    // Each record is `<mode> <object> <stage>\t<path>`.
    return nulSeparated(await this.run(['ls-files', '-s', '-z'])).map((entry) => {
      const tab = entry.indexOf('\t')
      const [mode, object, stage] = entry.subarray(0, tab).toString('latin1').split(' ')
      return { path: entry.subarray(tab + 1), mode: mode!, object: object!, stage: Number(stage) }
    })
  }

  /**
   * Adds each path to the index as the working tree holds it, and returns the ones git refused,
   * by `byBytes`.
   *
   * `update-index` and not `add`: `add` reads names as patterns, and runs git inside a submodule
   * whose commit the index already names. `update-index` leaves out some paths and still exits 0,
   * such as a submodule with no checkout, so check what the index holds afterwards.
   */
  async stage(paths: readonly Buffer[]): Promise<Set<string>> {
    await this.reread(paths)
    return this.add(paths)
  }

  private async add(paths: readonly Buffer[]): Promise<Set<string>> {
    if (paths.length === 0) return new Set()
    const input = Buffer.concat(paths.flatMap((path) => [path, Buffer.from([0])]))
    try {
      await this.run(['update-index', '--add', '--replace', '-z', '--stdin'], input)
      return new Set()
    } catch (error) {
      if (error instanceof TimedOut) throw error
      // One refused path fails the whole command and stages nothing, and the message naming it
      // has no fixed form. So each half is tried apart, down to the paths that fail alone.
      if (paths.length === 1) return new Set(paths.map(byBytes))
      const middle = Math.ceil(paths.length / 2)
      const first = await this.add(paths.slice(0, middle))
      return new Set([...first, ...(await this.add(paths.slice(middle)))])
    }
  }

  /**
   * The filter drivers that git's attributes name for each path, without running one. The keys are
   * the paths as `byBytes` gives them. A path with no driver has no key.
   *
   * Each path is asked about in the working tree and in each of `commits`, since a worker can take
   * a filter off a file by editing `.gitattributes`.
   */
  async filters(paths: readonly Buffer[], commits: readonly string[]): Promise<Map<string, string[]>> {
    const found = new Map<string, string[]>()
    if (paths.length === 0) return found
    const input = Buffer.concat(paths.flatMap((path) => [path, Buffer.from([0])]))
    const ask = ['check-attr', '-z', '--stdin', 'filter']
    const answers = [await this.run(ask, input)]
    for (const commit of commits) {
      // An index that holds the commit's tree and nothing else.
      const index = { GIT_INDEX_FILE: join(this.dir, 'commit-index') }
      await this.run(['read-tree', commit], undefined, index)
      answers.push(await this.run(['check-attr', '--cached', ...ask.slice(1)], input, index))
    }
    for (const answer of answers) {
      // Each answer is `<path>\0filter\0<value>\0`, and a value can be empty.
      const fields = answer.toString('latin1').split('\0')
      for (let i = 0; i + 2 < fields.length; i += 3) {
        const [path, value] = [fields[i]!, fields[i + 2]!]
        // What git prints where `filter` has no value, and so names no driver.
        if (['', 'set', 'unset', 'unspecified'].includes(value)) continue
        const names = found.get(path) ?? []
        if (!names.includes(value)) found.set(path, [...names, value])
      }
    }
    return found
  }

  /** Puts these entries in the index, in place of every version it holds of their paths. */
  async put(entries: readonly IndexEntry[]): Promise<void> {
    if (entries.length === 0) return
    const lines = entries.flatMap((e) => [Buffer.from(`${e.mode} ${e.object} 0\t`), e.path, Buffer.from([0])])
    await this.run(['update-index', '-z', '--index-info'], Buffer.concat(lines))
  }

  /** The paths, by `byBytes`, whose blob or mode in the index is not the one HEAD holds, or that are in conflict. */
  async unlikeHead(): Promise<Set<string>> {
    return new Set(nulSeparated(await this.run(['diff-index', '--cached', '--name-only', '-z', 'HEAD', '--'])).map(byBytes))
  }

  /** The bytes of each blob, leaving out one larger than an artifact can carry. */
  async blobs(objects: readonly string[]): Promise<Map<string, Buffer>> {
    const found = new Map<string, Buffer>()
    if (objects.length === 0) return found
    const ask = (how: string, of: readonly string[]) => this.run(['cat-file', how], Buffer.from(`${of.join('\n')}\n`))
    // Each answer is `<object> blob <size>`, or `<object> missing`.
    const sizes = (await ask('--batch-check', [...new Set(objects)])).toString('latin1').trimEnd().split('\n')
    // Read in parts, because `indexOf` gives a wrong answer past 2 GB of one buffer.
    const parts: string[][] = []
    let room = 0
    for (const answer of sizes) {
      const [object, type, size] = answer.split(' ')
      if (type !== 'blob') throw new TreeError(`git holds no blob ${object}`)
      if (Number(size) > LARGEST) continue
      if (parts.length === 0 || Number(size) > room) {
        parts.push([])
        room = LARGEST
      }
      parts.at(-1)!.push(object!)
      room -= Number(size)
    }
    for (const part of parts) {
      const out = await ask('--batch', part)
      // Each answer is `<object> blob <size>\n<bytes>\n`.
      for (let at = 0; at < out.length; ) {
        const line = out.indexOf('\n', at)
        const [object, , size] = out.subarray(at, line).toString('latin1').split(' ')
        const end = line + 1 + Number(size)
        found.set(object!, out.subarray(line + 1, end))
        at = end + 1
      }
    }
    return found
  }

  /**
   * Whether a git repository of its own is at `path`, by git's own test. A repository with no
   * commit counts. An empty directory named `.git`, or a file of that name that leads nowhere, makes none.
   */
  async isRepository(path: Buffer): Promise<boolean> {
    // `spawn` cannot pass a name that is not text. Such a run never publishes, so the answer
    // only decides how the path is listed.
    if (named(path).rawName !== undefined || !(await isDirectory(this.tree, path))) return false
    return this.run(['rev-parse', '--resolve-git-dir', `./${path.toString('utf8')}/.git`]).then(() => true, () => false)
  }

  /**
   * Whether a repository with a commit is at `path`, as a checked-out submodule is. Asked by staging the path in an index that holds nothing else.
   */
  async holdsCommit(path: Buffer): Promise<boolean> {
    const index = join(this.dir, 'one-path-index')
    const input = Buffer.concat([path, Buffer.from([0])])
    try {
      await this.run(['update-index', '--add', '-z', '--stdin'], input, { GIT_INDEX_FILE: index })
      return true
    } catch {
      return false
    } finally {
      await rm(index, { force: true })
    }
  }

  close(): Promise<void> {
    return rm(this.dir, { recursive: true, force: true })
  }
}

/** What is at a path, as `contentsAt` found it. */
interface Contents {
  /** A string that differs wherever the kind, a file's bytes or a link's target does. */
  is: string
  executable: boolean
}

/** What is at `name` in `tree`. Undefined where nothing is there or it cannot be read. */
async function contentsAt(tree: string, name: Buffer): Promise<Contents | undefined> {
  const at = await lookAt(tree, name)
  if (typeof at === 'string') return undefined
  const path = inside(tree, name)
  try {
    if (at.isSymbolicLink()) {
      return { is: `link ${byBytes(await readlink(path, { encoding: 'buffer' }))}`, executable: false }
    }
    if (at.isDirectory()) return { is: 'directory', executable: false }
    if (!at.isFile()) return undefined
    // Read as a stream, since a file kept out of git by a filter can be larger than one buffer.
    const hash = createHash('sha256')
    await pipeline(createReadStream(path), hash)
    return { is: `file ${hash.digest('hex')}`, executable: (at.mode & 0o100) !== 0 }
  } catch {
    return undefined
  }
}

/** Runs `work` on each item, 16 at a time, since each opens a file. */
async function eachOf<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  const waiting = items.values()
  const next = async () => {
    for (const item of waiting) await work(item)
  }
  await Promise.all(Array.from({ length: 16 }, next))
}

/** A path that a merge left in conflict without markers, as the merge left it. */
interface Unmarked {
  path: Buffer
  was: Contents
  /** Set only where git made up the name in `path`: the path that the conflict is over. */
  original?: Buffer
}

/** What `recordGiven` recorded of a file before the worker could edit it. */
interface Given {
  entry: IndexEntry
  /** What `Contents.is` gave for the file on disk, which differs wherever the bytes do. */
  was: string
}

/**
 * A `WorkingTree` over a local clone. Exported so `changes()` can be tested against a real
 * repository.
 */
export class ClonedTree implements WorkingTree {
  private released = false
  private cutFrom?: Promise<string>
  /** Recorded by `merge`, because a worker that stages its edits clears what git knows of a conflict. */
  private unmarked: Unmarked[] = []
  private received?: Received
  /** The commit `merge` brought in. */
  private broughtIn?: string
  /** What `recordGiven` recorded of each file. The keys are the paths as `byBytes` gives them. */
  private asGiven = new Map<string, Given>()
  /** Beside the clone rather than inside it, so no path in the repository can name it. */
  readonly outbox: string

  constructor(
    readonly path: string,
    readonly repo: string,
    outbox?: string,
    /** Authenticates the fetches `merge` makes; without it they use whatever git is configured with. */
    private readonly token?: GitToken,
    private readonly gitLimitMs = GIT_LIMIT_MS,
  ) {
    this.outbox = outbox ?? `${path}${OUTBOX_SUFFIX}`
  }

  async beforeWorker(): Promise<void> {
    const info = (name: string) => readFile(join(this.path, '.git', 'info', name)).catch(() => Buffer.alloc(0))
    this.received = {
      head: await this.startedFrom(),
      config: await configOf(this.path),
      attributes: await info('attributes'),
      exclude: await info('exclude'),
    }
    const git = await OwnGit.over(this.path, this.received, this.gitLimitMs)
    try {
      await this.recordGiven(git)
    } finally {
      await git.close()
    }
  }

  /**
   * Records the index entry and the bytes on disk of each file. Git can report a file that nobody
   * edited, where an attribute changed or a filter made what is on disk, and staging it could store
   * other bytes. Such a file is published from the entry recorded here instead. Every regular
   * file with one blob is recorded, because nothing says yet which ones git will report.
   */
  private async recordGiven(git: OwnGit): Promise<void> {
    // A path in conflict has a version for each side that holds it. Where only one side holds it, or
    // both hold the same blob with different modes, the file on disk was checked out from that blob.
    // Where the blobs differ, the file on disk is neither, and is not recorded. Stage 1 is the
    // version at the merge base, and is not a side's.
    const versions = new Map<string, IndexEntry[]>()
    for (const entry of await git.index()) {
      if (entry.stage === 1 || entry.mode === SUBMODULE || entry.mode === LINK) continue
      const key = byBytes(entry.path)
      versions.set(key, [...(versions.get(key) ?? []), { ...entry, stage: 0 }])
    }
    const single = [...versions].filter(([, entries]) => entries.every((e) => e.object === entries[0]!.object))
    await eachOf(single, async ([key, [entry]]) => {
      const was = await contentsAt(this.path, entry!.path)
      if (was !== undefined) this.asGiven.set(key, { entry: entry!, was: was.is })
    })
  }

  /** The commits whose attributes can name a filter for a file: the run's start and the base it merged. */
  private commits(git: OwnGit): string[] {
    return [git.head, this.broughtIn ?? ''].filter((commit) => commit !== '')
  }

  /** The commit this tree was cut from, or empty in a repository that has none. */
  private startedFrom(): Promise<string> {
    return this.head().catch(() => '')
  }

  async changes(): Promise<ChangedFile[]> {
    // With no `beforeWorker` call, nothing tells the clone's own settings from a worker's, so only
    // the machine's apply.
    const received = this.received ?? {
      head: await this.startedFrom(),
      config: await configOf(tmpdir()),
      attributes: Buffer.alloc(0),
      exclude: Buffer.alloc(0),
    }
    const git = await OwnGit.over(this.path, received, this.gitLimitMs)
    try {
      return await this.changesIn(git)
    } finally {
      await git.close()
    }
  }

  private async changesIn(git: OwnGit): Promise<ChangedFile[]> {
    // Read from the tree, never from the worker's own account: a worker that reports a change it
    // did not make, or leaves out one it did, cannot mislead the artifact.
    //
    // `-uall`, so an untracked directory is listed file by file. Without it porcelain reports
    // `?? openspec/` as one entry, and every file the worker created in a new directory would be
    // lost. Spec deltas are new files in new directories.
    //
    // `--no-renames`, because rename detection folds two paths into one record and can lose
    // one: where a merge leaves a path unmerged and the worker deletes a similar one, the pair
    // is reported as a rename of the unmerged path, and the deletion never appears. Nothing
    // downstream can recover a path that was never read. Without detection the two arrive as a
    // removal and an addition, which is what the tree API takes anyway: it removes or adds a
    // path and has no notion of a move.
    //
    // `--ignore-submodules=dirty`, because git otherwise runs `git status` inside each submodule,
    // under whatever configuration the worker gave it. A submodule at another commit is still
    // reported.
    const status = await git.run([
      'status',
      '--porcelain',
      '-z',
      '-uall',
      '--no-renames',
      '--ignore-submodules=dirty',
    ])
    const out: ChangedFile[] = []

    const records = statusRecords(status)

    // **Every removal is checked against HEAD before it is reported.** Both publishing paths lay
    // their tree over the commit this clone holds: `commitOnBranch` over `parents[0]`, the HEAD
    // `merge()` read before merging, and `produce` over `head()`; `merge --no-commit` leaves HEAD
    // where it was either way. The tree API refuses a removal of a path that base tree does not
    // hold, with `422 GitRPC::BadObjectState`, and refuses the whole request with it, so nothing
    // publishes, not even the correct changes.
    //
    // Only HEAD can answer this; no status flag does. An index column of `A` marks a path the
    // run created, but an intent-to-add path deleted before it was committed shows a space, like
    // a tracked file's unstaged deletion; and the unmerged codes whose "ours" side HEAD never had
    // (`DD`, `DU`, `AA`, `AU`, `UA`) can be told from `UD` and `UU`, which it had, only by HEAD.
    //
    // A name that is not valid UTF-8 is not checked, and its removal is kept: `spawn` cannot pass
    // those bytes in `argv`, and dropping the removal would turn a refusal that names the file
    // into a silent omission. Such a run never publishes: execution stops on any `rawName` first.
    const checkable = records.flatMap(({ flags, path }) =>
      path.length > 0 && (GONE.test(flags) || UNMERGED.test(flags)) && named(path).rawName === undefined
        ? [path]
        : [],
    )
    const inHead = checkable.length === 0 || git.head === '' ? new Set<string>() : await heldByHead(git, checkable)
    const removable = (name: { rawName?: Buffer }, path: Buffer): boolean =>
      name.rawName !== undefined || inHead.has(path.toString('latin1'))

    const index = await git.index()
    const submodules = index.flatMap((e) => (e.mode === SUBMODULE ? [e.path] : []))
    const isSubmodule = new Set(submodules.map(byBytes))

    // Paths that stop the run whatever git reports of them, with the reason.
    const stopped = new Map<string, { path: Buffer; why: string }>()
    for (const path of submodules) {
      if (await this.hasStrayFiles(git, path)) {
        const why = 'a submodule that is not checked out, with files written into its directory'
        stopped.set(byBytes(path), { path, why })
      }
    }

    for (const { path, was, original } of this.unmarked) {
      const now = await contentsAt(this.path, path)
      // A name git made up is never right to publish, so anything there stops the run.
      // So does a path the worker staged and a sparse checkout then hid, since nothing on disk shows
      // whether the worker resolved it.
      const unresolved =
        git.holdsAlone(path) ||
        (original !== undefined
          ? now !== undefined
          : now?.is === was.is &&
            now.executable === was.executable &&
            !(now.is === 'directory' && (await git.isRepository(path))))
      if (!unresolved) continue
      const why =
        original === undefined
          ? 'its conflict was not resolved'
          : `a name git made up for one side of the conflict in ${codeSpan(named(original))}, which was not resolved`
      stopped.set(byBytes(path), { path, why })
    }

    // What is at each path that was not added to `stopped` above, in the order git reports them. `entry`
    // is either what to report of it, or the kind of change, where the path is still to be staged
    // and then read from the index. `isFile` is set for a regular file, on disk or hidden by a sparse
    // checkout.
    const found: { path: Buffer; entry: ChangedFile | 'added' | 'modified'; isFile?: true }[] = []
    // A file the worker took out of the index, and that no rule ignores, has two records: one says
    // that it is gone and one that it is untracked. The file is still there, so it is no removal,
    // and HEAD holds it, so it is not new.
    const withFlags = (wanted: RegExp) =>
      new Set(records.flatMap(({ flags, path }) => (wanted.test(flags) ? [byBytes(path)] : [])))
    const gone = withFlags(GONE)
    const outOfIndex = new Set([...withFlags(/^\?\?$/)].filter((key) => gone.has(key)))
    for (const { flags, path } of records) {
      const code = flags.trim()
      if (path.length === 0 || stopped.has(byBytes(path))) continue
      // The name the artifact would publish under, and the bytes beside it where that name is
      // not the one on disk. Nothing is dropped here: the publishing path decides what to do
      // with a name that did not survive, and a run that never reaches it — a kill, a stop —
      // still owes an account of what changed.
      const name = named(path)
      const unreadable = (why?: string) =>
        found.push({ path, entry: { ...name, content: '', kind: 'unreadable', ...(why === undefined ? {} : { why }) } })
      const deleted = () => {
        if (removable(name, path)) found.push({ path, entry: { ...name, content: '', kind: 'deleted' } })
      }
      const unmerged = UNMERGED.test(flags)
      if (!unmerged && GONE.test(flags)) {
        // Git reports a file it tracks as gone where a repository has taken its place, and says
        // nothing of the repository.
        if (await git.isRepository(path)) unreadable(NESTED)
        else if (!outOfIndex.has(byBytes(path))) deleted()
        continue
      }
      // With `-uall`, git reports a directory as one path only where it is a repository.
      if (path.at(-1) === SLASH) {
        unreadable(NESTED)
        continue
      }
      const at = await lookAt(this.path, path)
      // A path still unmerged and gone from disk, or now a directory there, is a deletion the
      // worker made. The files in such a directory are records of their own. A delete/modify conflict has no markers, so deleting the file is the only
      // way a worker told not to run git can say "keep the deletion". If this left the path out,
      // the resolution would keep the artifact's copy, and the file the base deleted would come
      // back when the artifact merges.
      //
      // `deleted` checks HEAD first. Where the artifact branch deleted the path (`DU`), HEAD does
      // not hold it, and the worker who removes the base's copy, as `conflictPrompt` invites it
      // to, has changed nothing the artifact holds. The tree API would refuse the removal.
      if (at === 'gone') {
        if (unmerged) deleted()
        else if (git.holdsAlone(path)) found.push({ path, entry: code === 'A' ? 'added' : 'modified', isFile: true })
      } else if (at === 'unknown') unreadable()
      else if (at.isDirectory() && !isSubmodule.has(byBytes(path))) {
        if (await git.isRepository(path)) unreadable(NESTED)
        else if (unmerged) deleted()
        else unreadable()
      } else if (at.isFile() && !(await readable(inside(this.path, path)))) unreadable()
      else if (!at.isFile() && !at.isSymbolicLink() && !at.isDirectory()) unreadable()
      else {
        const isNew = code === 'A' || (code.includes('?') && !outOfIndex.has(byBytes(path)))
        found.push({ path, entry: isNew ? 'added' : 'modified', ...(at.isFile() ? { isFile: true as const } : {}) })
      }
    }

    // A file whose bytes are those recorded is published from its recorded entry, at the mode it now
    // has. Staging it would store what git's attributes make of the bytes, such as other line
    // endings, in a file nobody edited. Only the files git reported are compared, so the cost does
    // not grow with the repository.
    const given = new Map<string, IndexEntry>()
    const indexed = new Map(index.map((e) => [byBytes(e.path), e]))
    const touched: typeof found = []
    const files = found.filter((f) => f.isFile === true)
    await eachOf(files, async (f) => {
      const key = byBytes(f.path)
      const before = this.asGiven.get(key)
      const now = before === undefined ? undefined : await contentsAt(this.path, f.path)
      if (before !== undefined && now?.is === before.was) {
        given.set(key, { ...before.entry, mode: now.executable ? '100755' : '100644' })
        return
      }
      // A file that a sparse checkout hides is published from the index, and is untouched where the
      // index still holds the recorded blob.
      const hidden = git.holdsAlone(f.path) && before !== undefined && indexed.get(key)?.object === before.entry.object
      if (!hidden) touched.push(f)
    })
    // Any other file git reported whose attributes name a filter makes the run stop.
    const filters = await git.filters(touched.map((f) => f.path), this.commits(git))
    for (const f of touched) {
      const names = filters.get(byBytes(f.path))
      if (names === undefined) continue
      const drivers = names.map((name) => codeSpan(named(Buffer.from(name, 'latin1')))).join(', ')
      const why = `its git attributes name the filter ${drivers}, which Igor does not run`
      f.entry = { ...named(f.path), content: '', kind: 'unreadable', why }
    }
    await git.put([...given.values()])
    // `unchanged` is the files HEAD already holds as they would be published. The artifact leaves
    // them out.
    const differs = given.size === 0 ? undefined : await git.unlikeHead()
    const unchanged = new Set([...given.keys()].filter((key) => differs?.has(key) === false))

    const refused = await git.stage(
      found.flatMap(({ path, entry }) =>
        typeof entry === 'string' && !git.holdsAlone(path) && !given.has(byBytes(path)) ? [path] : [],
      ),
    )
    const staged = new Map((await git.index()).flatMap((e) => (e.stage === 0 ? [[byBytes(e.path), e] as const] : [])))
    const storedAt = (path: Buffer) => (refused.has(byBytes(path)) ? undefined : staged.get(byBytes(path)))
    const blobs = await git.blobs(
      found.flatMap(({ path, entry }) => {
        const stored = typeof entry === 'string' ? storedAt(path) : undefined
        return stored === undefined || stored.mode === SUBMODULE ? [] : [stored.object]
      }),
    )
    for (const { path, entry } of found) {
      if (typeof entry !== 'string') {
        out.push(entry)
        continue
      }
      if (unchanged.has(byBytes(path))) continue
      const name = named(path)
      const stored = storedAt(path)
      const bytes = stored === undefined || stored.mode === SUBMODULE ? Buffer.alloc(0) : blobs.get(stored.object)
      if (bytes === undefined) out.push({ ...name, content: '', kind: 'unreadable', why: 'too large to send' })
      else if (stored === undefined) out.push({ ...name, content: '', kind: 'unreadable', why: 'git refused to store it' })
      else if (stored.mode === SUBMODULE) out.push({ ...name, kind: entry, submodule: stored.object })
      else if (stored.mode === LINK) out.push({ ...name, kind: entry, link: bytes })
      else {
        out.push({
          ...name,
          content: contentOf(bytes),
          kind: entry,
          ...(stored.mode === '100755' ? { executable: true } : {}),
        })
      }
    }
    for (const { path, why } of stopped.values()) out.push({ ...named(path), content: '', kind: 'unreadable', why })
    for (const directory of await this.closedDirectories(git)) {
      const name = named(Buffer.concat([directory, Buffer.from('/')]))
      out.push({ ...name, content: '', kind: 'unreadable' })
    }
    return out
  }

  /**
   * Whether files are in a submodule's directory that is not a checkout of it. Git reports
   * nothing about them, so only listing the directory finds them.
   */
  private async hasStrayFiles(git: OwnGit, path: Buffer): Promise<boolean> {
    if (!(await isDirectory(this.path, path))) return false
    // One that cannot be listed is for `closedDirectories` to report.
    const entries = await readdir(inside(this.path, path)).catch(() => [])
    return entries.length > 0 && !(await git.holdsCommit(path))
  }

  /**
   * The directories Igor cannot list or cannot enter, except those git ignores and tracks
   * nothing in. `git status` leaves out changes inside such a directory and still exits 0, and
   * its warning is translated, so only looking at each directory finds them.
   *
   * Ignored directories are walked too, since one can hold a tracked file. The walk is cheap:
   * 0.12 s on macOS over 8,831 directories, most of them in `node_modules`.
   */
  private async closedDirectories(git: OwnGit): Promise<Buffer[]> {
    const found: Buffer[] = []
    await eachClosedDirectory(
      this.path,
      (name) => name.equals(Buffer.from('.git')),
      async (_path, relative) => {
        found.push(relative.length === 0 ? Buffer.from('.') : relative)
        return false
      },
    )
    if (found.length === 0) return found
    found.sort(Buffer.compare)

    // Every directory that holds a path git tracks, and the directory of every submodule.
    const tracked = new Set<string>()
    const submodules: string[] = []
    for (const { path, mode } of await git.index()) {
      const submodule = mode === SUBMODULE
      const key = submodule ? `${pathKey(path)}/` : pathKey(path)
      if (submodule) submodules.push(key)
      for (let at = key.lastIndexOf('/'); at !== -1; at = key.lastIndexOf('/', at - 1)) tracked.add(key.slice(0, at))
    }
    // What is inside a submodule is not part of this repository's tree.
    const own = found.filter((name) => !submodules.some((inner) => pathKey(name).startsWith(inner)))

    // `--no-index`, because `tracked` does the index's part: git matches each name against the
    // index as a pattern, so it would take an ignored directory whose name is literally `*` to
    // hold any tracked file beside it. `./`, because git
    // reads a name that starts with `:` as a pattern too. `check-ignore` exits 1 where nothing
    // is ignored, and then every directory counts, as it does if the check fails.
    const asked = own.map((name) => inside('.', name))
    const input = Buffer.concat(asked.flatMap((name) => [name, Buffer.from([0])]))
    const answer = await git
      .run(['check-ignore', '--no-index', '-z', '--stdin'], input)
      .catch(() => Buffer.alloc(0))
    const ignored = new Set(nulSeparated(answer).map((name) => name.toString('latin1')))
    return own.filter((name, i) => !ignored.has(asked[i]!.toString('latin1')) || tracked.has(pathKey(name)))
  }

  /**
   * The commit the clone was cut from. Nothing Igor does moves it: `merge` brings in the base
   * branch without committing.
   *
   * It is read once, before the worker starts (`beforeWorker`), since a worker that can run git
   * can move HEAD to a commit that only this clone holds.
   */
  head(): Promise<string> {
    this.cutFrom ??= run('git', ['-C', this.path, 'rev-parse', '--verify', 'HEAD']).then((sha) => sha.trim())
    return this.cutFrom
  }

  /**
   * Brings `ref` in and stops before the commit, so the tree holds the merge and nothing else
   * does — no local commit to push, no identity to configure, and the loop still publishes.
   *
   * The clone is deepened first. A depth-1 clone has no ancestor in common with anything, so
   * git refuses the merge outright rather than conflicting on it, and the worker would be
   * handed an error instead of the files it is here for.
   *
   * A conflict is not a failure of this call: git exits non-zero and leaves exactly the tree
   * that was asked for. Unmerged paths are what tells the two apart, rather than the exit
   * code, which a merge refused for some other reason shares.
   */
  async merge(ref: string): Promise<MergeState> {
    const git = (...args: string[]): Promise<string> => run('git', ['-C', this.path, ...args])
    const fetch = async (...args: string[]): Promise<string> =>
      run('git', ['-C', this.path, 'fetch', '--quiet', ...args], undefined, await networkEnv(this.token))
    if ((await git('rev-parse', '--is-shallow-repository')).trim() === 'true') {
      await fetch('--unshallow', 'origin')
    }
    await fetch('origin', ref)
    const head = (await git('rev-parse', 'HEAD')).trim()
    const broughtIn = (await git('rev-parse', 'FETCH_HEAD')).trim()
    let conflicts: string[]
    try {
      const env = { ...process.env, ...MERGE_IDENTITY }
      await run('git', ['-C', this.path, 'merge', '--no-commit', '--no-ff', broughtIn], undefined, env)
      conflicts = []
    } catch (error) {
      const unmerged = await git('diff', '--name-only', '--diff-filter=U', '-z').catch(() => '')
      conflicts = unmerged.split('\0').filter((p) => p !== '')
      if (conflicts.length === 0) throw error
    }
    this.broughtIn = broughtIn
    if (conflicts.length > 0) this.unmarked = await this.withoutMarkers(head, broughtIn)
    // Computed after the merge, though it needs only the two commits. Where the merge cannot
    // run at all (unrelated histories), the merge's own error is the one to raise, and
    // `merge-base` run first would fail instead, with an exit code and an empty stderr.
    return { conflicts, head, broughtIn, baseChanges: await this.baseChanges(head, broughtIn) }
  }

  /**
   * Read from the clone's `.git`, since nothing in the working tree shows it: a file looks the same
   * where the worker kept head's copy and where `git merge --abort` put it back.
   */
  async mergeAbandoned(): Promise<boolean> {
    const { broughtIn, received } = this
    if (broughtIn === undefined) return false
    const held = async (name: string): Promise<string> => {
      const path = join(this.path, '.git', name)
      // Opening a pipe the worker left there would wait for ever.
      const isFile = await lstat(path).then((stats) => stats.isFile(), () => false)
      return isFile ? (await readFile(path, 'latin1').catch(() => '')).trim() : ''
    }
    if ((await held('MERGE_HEAD')) === broughtIn) return false
    // `git commit` ends the merge too. Its commit contains both sides: one that contains the base's
    // alone, as after `git reset --hard MERGE_HEAD`, would undo what the artifact's branch did.
    //
    // **Don't ask git for the clone's HEAD.** It would open files in `.git`, and hang on a pipe that
    // the worker left there. The last line of HEAD's log is `<old> <new> <who and when>`.
    const commit = (await held('logs/HEAD')).split('\n').at(-1)!.split(' ')[1]
    if (received === undefined || commit === undefined || !/^[0-9a-f]+$/.test(commit)) return true
    const git = await OwnGit.over(this.path, received, this.gitLimitMs)
    try {
      const lacking = await git.run(['rev-list', '--max-count=1', received.head, broughtIn, `^${commit}`])
      return lacking.length > 0
    } finally {
      await git.close()
    }
  }

  /**
   * The paths in conflict that stop the run where the worker leaves them as they are. Git wrote no
   * markers in them, so nothing in the tree shows whether anyone resolved them. They are:
   * - a path that both sides have a version of;
   * - a submodule that at least one side has;
   * - a path under a name git made up because two things were to have one name, such as a link that
   *   one side made of a file and the file as the other side edited it.
   */
  private async withoutMarkers(head: string, broughtIn: string): Promise<Unmarked[]> {
    const git = (...args: string[]): Promise<Buffer> => runBytes('git', ['-C', this.path, ...args])
    const sides = new Map<string, { path: Buffer; stages: Set<string>; submodule?: boolean }>()
    for (const entry of nulSeparated(await git('ls-files', '-u', '-z'))) {
      const tab = entry.indexOf('\t')
      const path = entry.subarray(tab + 1)
      const at = sides.get(byBytes(path)) ?? { path, stages: new Set() }
      sides.set(byBytes(path), at)
      const [mode, , stage] = entry.subarray(0, tab).toString('latin1').split(' ')
      at.stages.add(stage!)
      // Stage 1 is the version at the merge base. It can be one that neither side still has.
      if (mode === SUBMODULE && stage !== '1') at.submodule = true
    }
    const madeUp = new RegExp(`^(.+)~(?:HEAD|${broughtIn})(?:_\\d+)?$`, 's')
    const unmarked: Unmarked[] = []
    const lastPart = (path: string): string => path.slice(path.lastIndexOf('/') + 1)
    let names: Set<string> | undefined
    for (const [key, { path, stages, submodule }] of sides) {
      const was = await contentsAt(this.path, path)
      if (was === undefined) continue
      const ending = madeUp.exec(key)
      const original = ending === null ? undefined : Buffer.from(ending[1]!, 'latin1')
      // A file's real name can end this way too. Then one of the two commits holds a path with the
      // same last part. The directory can differ, since git moves files along with a renamed
      // directory. Where neither commit holds one, git made the name up.
      if (original !== undefined) {
        names ??= new Set(
          (await Promise.all([head, broughtIn].map((commit) => git('ls-tree', '-r', '-z', '--name-only', '--full-tree', commit))))
            .flatMap(nulSeparated)
            .map((held) => lastPart(byBytes(held))),
        )
        if (!names.has(lastPart(key))) {
          unmarked.push({ path, was, original })
          continue
        }
      }
      // A file that one side alone has a version of is on disk as that side has it, and can be left
      // there. A submodule shows neither side's version: its directory is empty.
      if (submodule !== true && !(stages.has('2') && stages.has('3'))) continue
      const marked = was.is.startsWith('file ') && CONFLICT_MARKER.test(await readFile(inside(this.path, path), 'latin1').catch(() => ''))
      if (!marked) unmarked.push({ path, was })
    }
    return unmarked
  }

  /**
   * For each path the base branch (`broughtIn`) changed since the merge base, the three blobs
   * `undone()` compares: the merge base's (`before`), the base's (`after`) and head's (`head`).
   *
   * Computed from two `git diff --raw` runs off the merge base, one to `broughtIn` and one to
   * `head`, rather than one lookup per path. `--raw` gives both blob names of every changed path
   * in one pass. Head's blob for a path is in head's own diff if head changed it, and otherwise
   * is still the merge base's, `before`. The diffs also keep each name as the bytes git wrote; a
   * lookup per path would pass each name back through `argv`, where a name that is not valid
   * text cannot go.
   */
  private async baseChanges(head: string, broughtIn: string): Promise<BaseChange[]> {
    const mergeBase = (await run('git', ['-C', this.path, 'merge-base', head, broughtIn])).trim()
    type Held = { blob: string | undefined; link: boolean }
    type Sides = { before: Held; after: Held; name: Buffer }
    const diff = async (...between: string[]): Promise<Map<string, Sides>> => {
      // `--no-abbrev`, because `--raw` shortens blob names by default and a prefix is not the
      // name. `--abbrev=40` will not do: it cuts a sha256 repository's names to forty
      // characters, which `sameBlob` reads as sha1. `--no-renames` for the reason `changes()`
      // gives: rename detection can lose a path.
      const raw = await runBytes('git', [
        '-C',
        this.path,
        'diff',
        '--raw',
        '-z',
        '--no-renames',
        '--no-abbrev',
        // Otherwise a submodule whose `.gitmodules` entry says `ignore = all` is left out.
        '--ignore-submodules=dirty',
        ...between,
      ])
      // `:<srcmode> <dstmode> <srcsha> <dstsha> <status>\0<path>\0`, so the entries come in
      // pairs. An all-zero name is the side that does not hold the path.
      const entries = nulSeparated(raw)
      const changed = new Map<string, Sides>()
      for (let i = 0; i + 1 < entries.length; i += 2) {
        const fields = entries[i]!.toString('latin1').split(' ')
        const name = entries[i + 1]!
        // A path in conflict: the index holds no one version of it.
        if (fields[4]?.startsWith('U') === true) continue
        const held = (mode: string | undefined, sha: string | undefined): Held => ({
          blob: sha === undefined || /^0+$/.test(sha) ? undefined : sha,
          link: mode === LINK,
        })
        changed.set(name.toString('latin1'), {
          before: held(fields[0]?.slice(1), fields[2]),
          after: held(fields[1], fields[3]),
          name,
        })
      }
      return changed
    }
    const base = await diff(mergeBase, broughtIn)
    const ours = await diff(mergeBase, head)
    const merge = await diff('--cached', head)
    const rewrites = ({ before, after }: Sides): boolean =>
      before.blob !== undefined && after.blob !== undefined && (before.blob !== after.blob || before.link !== after.link)
    // Where head's branch renamed a file that the base changed, the merge puts the base's change in
    // the file under its new name, which the base never had.
    for (const [key, change] of merge) if (!base.has(key) && rewrites(change)) base.set(key, change)
    return [...base].map(([key, change]) => {
      // A path head's own diff does not mention stands where the merge base left it.
      const sides = { before: change.before, after: change.after, head: ours.get(key)?.after ?? change.before }
      const merged = merge.get(key)
      const links = (['before', 'after', 'head'] as const).filter((side) => sides[side].link)
      return {
        ...named(change.name),
        ...(sides.before.blob === undefined ? {} : { before: sides.before.blob }),
        ...(sides.after.blob === undefined ? {} : { after: sides.after.blob }),
        ...(sides.head.blob === undefined ? {} : { head: sides.head.blob }),
        ...(links.length === 0 ? {} : { links }),
        ...(merged !== undefined && rewrites(merged) ? { merged: true as const } : {}),
      }
    })
  }

  /**
   * Removes the outbox and the clone. A second call does nothing, even after a first that
   * failed; `withTree` calls it once, from a `finally`.
   */
  async release(): Promise<void> {
    if (this.released) return
    this.released = true
    // Both are attempted whichever fails, and the outbox first. A worker can leave a directory
    // inside the checkout that nothing may unlink from, and `force` swallows only ENOENT — so
    // removing the tree first and stopping on its error strands the outbox, the half the
    // startup sweep is least likely to reach and the one holding this run's declaration.
    const outcomes = await Promise.allSettled([
      removeTree(this.outbox),
      removeTree(this.path),
    ])
    const failed = outcomes.find((outcome) => outcome.status === 'rejected')
    if (failed !== undefined) throw failed.reason
  }
}

/**
 * A throwaway shallow clone per task. Correct for one Igor at a time, and the simplest thing
 * that cannot leak state between tasks — the tree is a fresh directory that did not exist a
 * moment ago and will not exist a moment later.
 */
export class CloneProvider implements TreeProvider {
  readonly name = 'clone'

  constructor(
    private readonly depth = 1,
    /** Authenticates the clone and the tree's later fetches, for one command each. */
    private readonly token?: GitToken,
  ) {}

  async provision(repo: string, ref?: string): Promise<WorkingTree> {
    const dir = await mkdtemp(join(tmpdir(), TREE_PREFIX))
    const names = `${NAMES_AS_GIVEN.section}.${NAMES_AS_GIVEN.setting}`
    // `mergeAbandoned` reads the file that holds HEAD's log. The machine's settings could turn the log
    // off, which this prevents, or keep it in a `reftable`, which the environment below prevents.
    const logs = 'core.logAllRefUpdates=true'
    const args = ['clone', '-c', names, '-c', logs, '--depth', String(this.depth), '--quiet', '--no-checkout']
    if (ref !== undefined) args.push('--branch', ref)
    args.push(`https://github.com/${repo}.git`, dir)
    // Made before the worker ever sees it and left empty: an outbox that already held something
    // would let whatever put it there speak as this run's worker.
    const outbox = `${dir}${OUTBOX_SUFFIX}`
    try {
      // One token for both commands: the checkout follows the clone at once.
      const token = this.token === undefined ? undefined : await this.token()
      const env = token === undefined ? process.env : gitEnv(process.env, token)
      await run('git', args, undefined, { ...env, GIT_DEFAULT_REF_FORMAT: 'files' })
      // Checked out apart from the clone, so the checkout reads the config files the clone
      // must not; see `gitEnv`. An empty repository has no HEAD and nothing to check out.
      const head = await run('git', ['-C', dir, 'rev-parse', '--quiet', '--verify', 'HEAD^{commit}']).catch(() => '')
      if (head.trim() !== '') {
        const checkout = token === undefined ? undefined : gitEnv(process.env, token, { configFiles: true })
        await run('git', ['-C', dir, 'reset', '-q', '--hard', 'HEAD'], undefined, checkout)
      }
      await mkdir(outbox, { recursive: true })
    } catch (error) {
      // Both removals are attempted whatever either does, and the original error is rethrown:
      // a failure to clean up is not the failure an operator needs to read, and a rejection on
      // the first removal must not skip the second. Keep this in step with `release()`, which
      // removes the same two directories the same way.
      await Promise.allSettled([
        removeTree(outbox),
        removeTree(dir),
      ])
      throw error
    }
    return new ClonedTree(dir, repo, outbox, this.token)
  }
}

/**
 * Runs work in a tree and releases it however the work ends.
 *
 * The release is the point: a task that throws, hands off, or is stopped must not leave a tree
 * behind, and putting that in a `finally` here means no caller can forget it.
 */
export async function withTree<T>(
  provider: TreeProvider,
  repo: string,
  fn: (tree: WorkingTree) => Promise<T>,
  ref?: string,
): Promise<T> {
  const tree = await provider.provision(repo, ref)
  try {
    return await fn(tree)
  } finally {
    await tree.release().catch(() => undefined)
  }
}
