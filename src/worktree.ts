import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { access, chmod, lstat, mkdir, mkdtemp, readdir, rm, readFile, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
     * A path the working tree holds and Igor cannot read: a file the run added or modified, or
     * a directory that cannot be listed or entered, whose `path` ends in `/`. Execution
     * publishes nothing from a run that has one.
     */
    | { kind: 'unreadable'; content: ''; executable?: undefined }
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
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], ...(env === undefined ? {} : { env }) })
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
    child.on('close', (code) => {
      if (code === 0) return resolve(Buffer.concat(out))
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
async function heldByHead(treePath: string, paths: readonly Buffer[]): Promise<Set<string>> {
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
    const listed = await runBytes('git', [
      '-C',
      treePath,
      // **On macOS git normalises pathspecs, so this turns that off.** `core.precomposeunicode`
      // is on by default there, and git precomposes `argv` before parsing it, so a name HEAD
      // holds in decomposed form matches no pathspec: the check would say HEAD lacks a path it
      // has, and silently drop a legitimate removal. Off, the bytes are compared as written.
      '-c',
      'core.precomposeunicode=false',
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

/** A clause naming the unreadable paths in `changed`, or undefined where there is none. */
export function unreadableIn(changed: readonly ChangedFile[], list: PathList = everyPath): string | undefined {
  const names = changed.filter((c) => c.kind === 'unreadable').map(codeSpan)
  return names.length === 0 ? undefined : `${list(names)} could not be read by this Igor`
}

/** macOS takes composed and decomposed spellings, and by default both cases, for one name. */
const LOOSE_NAMES = process.platform === 'darwin'

/** Converts a name read from disk to git's spelling of it, which on macOS is composed. */
const asGitSpells = (name: Buffer): Buffer =>
  LOOSE_NAMES ? Buffer.from(name.toString('utf8').normalize('NFC')) : name

/** A key that two paths share where the file system takes them for one. */
const pathKey = (name: Buffer): string =>
  LOOSE_NAMES ? name.toString('utf8').normalize('NFC').toLowerCase() : name.toString('latin1')

/** Whether a file system call failed because nothing is at the path any more. */
const isGone = (error: unknown): boolean =>
  ['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')

/** Whether nothing is at `path`. A path that cannot be looked up is not known to be gone. */
const gone = (path: Buffer): Promise<boolean> => lstat(path).then(() => false, isGone)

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
 * A `WorkingTree` over a local clone. Exported so `changes()` can be tested against a real
 * repository.
 */
export class ClonedTree implements WorkingTree {
  private released = false
  /** Beside the clone rather than inside it, so no path in the repository can name it. */
  readonly outbox: string

  constructor(
    readonly path: string,
    readonly repo: string,
    outbox?: string,
    /** Authenticates the fetches `merge` makes; without it they use whatever git is configured with. */
    private readonly token?: GitToken,
  ) {
    this.outbox = outbox ?? `${path}${OUTBOX_SUFFIX}`
  }

  async changes(): Promise<ChangedFile[]> {
    // Read from the tree, never from the worker's own account: a worker that reports a change it
    // did not make, or leaves out one it did, cannot mislead the artifact.
    //
    // `-uall`, so an untracked directory is listed file by file. Without it porcelain reports
    // `?? openspec/` as one entry, reading that throws EISDIR, the catch below skips it, and
    // every file the worker created in a new directory is silently lost. Spec deltas are new
    // files in new directories.
    //
    // `--no-renames`, because rename detection folds two paths into one record and can lose
    // one: where a merge leaves a path unmerged and the worker deletes a similar one, the pair
    // is reported as a rename of the unmerged path, and the deletion never appears. Nothing
    // downstream can recover a path that was never read. Without detection the two arrive as a
    // removal and an addition, which is what the tree API takes anyway: it removes or adds a
    // path and has no notion of a move.
    const status = await runBytes('git', [
      '-C',
      this.path,
      'status',
      '--porcelain',
      '-z',
      '-uall',
      '--no-renames',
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
    const inHead = checkable.length === 0 ? new Set<string>() : await heldByHead(this.path, checkable)
    const removable = (name: { rawName?: Buffer }, path: Buffer): boolean =>
      name.rawName !== undefined || inHead.has(path.toString('latin1'))

    for (const { flags, path } of records) {
      const code = flags.trim()
      if (path.length === 0) continue
      // The name the artifact would publish under, and the bytes beside it where that name is
      // not the one on disk. Nothing is dropped here: the publishing path decides what to do
      // with a name that did not survive, and a run that never reaches it — a kill, a stop —
      // still owes an account of what changed.
      const name = named(path)
      if (!UNMERGED.test(flags) && GONE.test(flags)) {
        if (await this.isRepository(path)) {
          out.push({ ...name, content: '', kind: 'unreadable' })
          continue
        }
        if (!removable(name, path)) continue
        out.push({ ...name, content: '', kind: 'deleted' })
        continue
      }
      let content: string
      let executable = false
      try {
        content = await readFile(inside(this.path, path), 'utf8')
        executable = ((await stat(inside(this.path, path))).mode & 0o111) !== 0
      } catch {
        // A path still on disk, or one that cannot be looked up, is kept as unreadable, except
        // the unmerged file that became a directory (below). Left out, it would be missing from
        // the artifact with nobody told, and a rename to it would publish as the removal of the
        // old path alone. A binary is not this case: `utf8`
        // substitutes U+FFFD rather than throwing, so a binary is read as mojibake and published
        // as text (`docs/architecture.md` §6.7.3 says why nothing stops that).
        const replaced = UNMERGED.test(flags) && (await this.isNowDirectory(path))
        if (!replaced && !(await gone(inside(this.path, path)))) {
          out.push({ ...name, content: '', kind: 'unreadable' })
          continue
        }
        // A path still unmerged and gone from disk, or now a directory there, is a deletion the
        // worker made. A delete/modify conflict has no markers, so deleting the file is the only
        // way a worker told not to run git can say "keep the deletion". If this left the path out,
        // the resolution would keep the artifact's copy, and the file the base deleted would come
        // back when the artifact merges.
        //
        // `DU` is why this needs the HEAD check too: the artifact branch deleted the path, so
        // HEAD does not hold it, and the base's copy in the tree is what `conflictPrompt` invites
        // the worker to remove.
        if (UNMERGED.test(flags) && removable(name, path)) {
          out.push({ ...name, content: '', kind: 'deleted' })
        }
        continue
      }
      out.push({
        ...name,
        content,
        kind: code.includes('?') || code === 'A' ? 'added' : 'modified',
        ...(executable ? { executable } : {}),
      })
    }
    for (const directory of await this.closedDirectories()) {
      const name = named(Buffer.concat([directory, Buffer.from('/')]))
      out.push({ ...name, content: '', kind: 'unreadable' })
    }
    return out
  }

  /** Every path git tracks, once for each side of one in conflict, and whether it is a submodule. */
  private async index(): Promise<{ path: Buffer; submodule: boolean }[]> {
    // Each entry is `<mode> <object> <stage>\t<path>`, and mode 160000 is a submodule.
    const listed = await runBytes('git', ['-C', this.path, 'ls-files', '-s', '-z'])
    return nulSeparated(listed).map((entry) => ({
      path: entry.subarray(entry.indexOf('\t') + 1),
      submodule: entry.subarray(0, 7).equals(Buffer.from('160000 ')),
    }))
  }

  /**
   * Whether a separate git repository is at `path`. Where git tracks a file there, git reports
   * the file as gone and can say nothing of the repository.
   */
  private isRepository(path: Buffer): Promise<boolean> {
    return lstat(inside(this.path, Buffer.concat([path, Buffer.from('/.git')]))).then(() => true, () => false)
  }

  /**
   * Whether a directory is where git tracks a file. Git lists what is in it as paths of their
   * own. A submodule or another repository is a directory too, and is not one of these.
   */
  private async isNowDirectory(path: Buffer): Promise<boolean> {
    const at = await lstat(inside(this.path, path)).catch(() => undefined)
    if (at?.isDirectory() !== true || (await this.isRepository(path))) return false
    return !(await this.index()).some((entry) => entry.submodule && entry.path.equals(path))
  }

  /**
   * The directories Igor cannot list or cannot enter, except those git ignores and tracks
   * nothing in. `git status` leaves out changes inside such a directory and still exits 0, and
   * its warning is translated, so only looking at each directory finds them.
   *
   * Ignored directories are walked too, since one can hold a tracked file. The walk is cheap:
   * 0.12 s on macOS over 8,831 directories, most of them in `node_modules`.
   */
  private async closedDirectories(): Promise<Buffer[]> {
    const found: Buffer[] = []
    await eachClosedDirectory(
      this.path,
      (name) => name.equals(Buffer.from('.git')),
      async (_path, relative) => {
        found.push(relative.length === 0 ? Buffer.from('.') : asGitSpells(relative))
        return false
      },
    )
    if (found.length === 0) return found
    found.sort(Buffer.compare)

    // Every directory that holds a path git tracks, and the directory of every submodule.
    const tracked = new Set<string>()
    const submodules: string[] = []
    for (const { path, submodule } of await this.index()) {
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
    const answer = await runBytes(
      'git',
      ['-C', this.path, 'check-ignore', '--no-index', '-z', '--stdin'],
      undefined,
      undefined,
      input,
    ).catch(() => Buffer.alloc(0))
    const ignored = new Set(nulSeparated(answer).map((name) => name.toString('latin1')))
    return own.filter((name, i) => !ignored.has(asked[i]!.toString('latin1')) || tracked.has(pathKey(name)))
  }

  /**
   * The clone's own commit, which stays the one it was cut from for the whole run: the worker
   * edits the working tree and Igor publishes, and `merge` brings its side in without
   * committing.
   */
  async head(): Promise<string> {
    return (await run('git', ['-C', this.path, 'rev-parse', 'HEAD'])).trim()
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
      await git('merge', '--no-commit', '--no-ff', broughtIn)
      conflicts = []
    } catch (error) {
      const unmerged = await git('diff', '--name-only', '--diff-filter=U', '-z').catch(() => '')
      conflicts = unmerged.split('\0').filter((p) => p !== '')
      if (conflicts.length === 0) throw error
    }
    // Computed after the merge, though it needs only the two commits. Where the merge cannot
    // run at all (unrelated histories), the merge's own error is the one to raise, and
    // `merge-base` run first would fail instead, with an exit code and an empty stderr.
    return { conflicts, head, broughtIn, baseChanges: await this.baseChanges(head, broughtIn) }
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
    const diff = async (to: string): Promise<Map<string, Sides>> => {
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
        mergeBase,
        to,
      ])
      // `:<srcmode> <dstmode> <srcsha> <dstsha> <status>\0<path>\0`, so the entries come in
      // pairs. An all-zero name is the side that does not hold the path.
      const entries = nulSeparated(raw)
      const changed = new Map<string, Sides>()
      for (let i = 0; i + 1 < entries.length; i += 2) {
        const fields = entries[i]!.toString('latin1').split(' ')
        const name = entries[i + 1]!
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
    const base = await diff(broughtIn)
    const ours = await diff(head)
    return [...base].map(([key, change]) => {
      // A path head's own diff does not mention stands where the merge base left it.
      const sides = { before: change.before, after: change.after, head: ours.get(key)?.after ?? change.before }
      const links = (['before', 'after', 'head'] as const).filter((side) => sides[side].link)
      return {
        ...named(change.name),
        ...(sides.before.blob === undefined ? {} : { before: sides.before.blob }),
        ...(sides.after.blob === undefined ? {} : { after: sides.after.blob }),
        ...(sides.head.blob === undefined ? {} : { head: sides.head.blob }),
        ...(links.length === 0 ? {} : { links }),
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
    const args = ['clone', '--depth', String(this.depth), '--quiet', '--no-checkout']
    if (ref !== undefined) args.push('--branch', ref)
    args.push(`https://github.com/${repo}.git`, dir)
    // Made before the worker ever sees it and left empty: an outbox that already held something
    // would let whatever put it there speak as this run's worker.
    const outbox = `${dir}${OUTBOX_SUFFIX}`
    try {
      // One token for both commands: the checkout follows the clone at once.
      const token = this.token === undefined ? undefined : await this.token()
      await run('git', args, undefined, token === undefined ? undefined : gitEnv(process.env, token))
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
