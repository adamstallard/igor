import { createHash } from 'node:crypto'
import { constants, createWriteStream, type BigIntStats } from 'node:fs'
import { lstat, mkdir, mkdtemp, open, readdir, readlink, realpath, rm, symlink, type FileHandle } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { runProgram } from './run-program.js'
import { nulSeparated, TreeError } from './worktree.js'

/**
 * What a directory that a worker could write to holds: one state for each path.
 *
 * **Nothing here runs git in that directory, or lets git open a file of it.** A worker can write a
 * `.git/config` that names a program, and can leave a pipe that blocks whoever opens it. So this code
 * lists the directory itself, follows no link, and copies what changed into a directory of the loop's
 * own. Git reads only that copy, in a git directory that is new each time and has no configuration.
 * What git stores is therefore exactly what was copied, whatever happens to the original meanwhile.
 *
 * Every name is held in `latin1`, so that distinct bytes stay distinct.
 */

/** One entry of a git tree. */
export interface Stored {
  mode: string
  blob: string
}

/**
 * What is at one path. A path with no state holds nothing. `blob` is set only where the path may have
 * changed since an earlier reading.
 */
export type PathState =
  | { kind: 'file'; stamp: string; executable: boolean; blob?: string; digest?: string }
  /** A symbolic link, wherever it leads. */
  | { kind: 'link'; stamp: string; blob?: string }
  /** The directory of a submodule. `holds` changes when anything inside it changes. */
  | { kind: 'submodule'; holds: string }
  /** Left out by a `.gitignore`. An ignored directory is one path, named with a `/` at its end. */
  | { kind: 'ignored' }
  /** Something that cannot be read, or that git cannot store as it is. A directory stands for all in it. */
  | { kind: 'unreadable'; stamp: string; why: string }

export interface Reading {
  /** The files of the tree that the directory was made from. */
  held: ReadonlyMap<string, Stored>
  paths: ReadonlyMap<string, PathState>
  /** When the reading began, in nanoseconds since 1970. */
  began: bigint
}

/** One path whose state or content differs between two readings. */
export interface PathChange {
  name: string
  before: PathState | undefined
  after: PathState | undefined
}

export interface ReadOptions {
  /** The tree that the directory was made from. Its attributes say how git converts a file. */
  over: string
  held: ReadonlyMap<string, Stored>
  /** The loop's own git directory, which holds `over`, and which gets the blobs. */
  gitDir: string
  env: NodeJS.ProcessEnv
  /** An existing directory of the loop's own, for what this makes on the way. */
  scratch: string
  /** The name of a directory in which no file counts as ignored. */
  unignored: string
  /** An earlier reading of the same directory. What did not change since is not read again. */
  earlier?: Reading
}

export const GITLINK = '160000'
export const SYMLINK = '120000'

const latin1 = (name: Buffer): string => name.toString('latin1')
const bytes = (name: string): Buffer => Buffer.from(name, 'latin1')
export const nulList = (names: readonly Buffer[]): Buffer => Buffer.concat(names.flatMap((n) => [n, Buffer.from([0])]))
const at = (directory: string, name: string): Buffer => Buffer.concat([Buffer.from(`${directory}/`), bytes(name)])
const parentOf = (name: string): string => name.slice(0, Math.max(0, name.lastIndexOf('/')))

/** Each directory above `name`, the nearest first. */
export function* above(name: string): Generator<string> {
  for (let up = parentOf(name); up !== ''; up = parentOf(up)) yield up
}

/**
 * Changes whenever a file does. A program can set a file's size, modification time and inode back to
 * what they were, but not its change time (`ctime`), which the system sets on every write, rename and
 * change of mode. Only somebody who can set the machine's clock can choose it.
 */
const stampOf = (s: BigIntStats): string => [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs, s.mode].join(':')

/**
 * How long before a reading a file must have last changed for its stamp to be trusted later. A system
 * may count a file's times in steps, of 10 ms at most on Linux, so two writes within one step can leave
 * the same stamp. Some file systems count in whole seconds. There the worker's first write could share its
 * second with the file's last write before it, and only the time that a worker takes to start prevents that.
 */
const SETTLED_NS = 20_000_000n

/** How many files are copied at the same time. */
const COPIES = 16

const GONE = new Set(['ENOENT', 'ENOTDIR'])
const isGone = (error: unknown): boolean => GONE.has((error as NodeJS.ErrnoException).code ?? '')

const NESTED = 'it is a git repository of its own'
const CLOSED = 'its permissions forbid reading it'
const MOVED = 'it changed while it was read'

/** On a Mac, the flag by which `open` refuses a path with a link anywhere in it. Node gives it no name. */
const NO_LINK = process.platform === 'darwin' ? 0x20000000 : constants.O_NOFOLLOW

/**
 * Opens the regular file that `seen` describes, without waiting for a pipe or following a link. A process
 * that the worker left running could put a link in the place of a directory after it was listed, and so
 * have the loop read a file that the worker itself may not. `directory` holds no link.
 * Exported for its test.
 */
export async function openSeen(directory: string, name: string, seen: BigIntStats): Promise<FileHandle | undefined> {
  const path = at(directory, name)
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK | NO_LINK)
  const now = await file.stat({ bigint: true })
  // Linux says here where the open file really is.
  const real = process.platform === 'linux' ? await readlink(`/proc/self/fd/${file.fd}`, { encoding: 'buffer' }) : path
  if (now.isFile() && now.dev === seen.dev && now.ino === seen.ino && real.equals(path)) return file
  await file.close()
  return undefined
}

/** Git in a directory of its own, whose files are only those that this module copied there. */
class OwnGit {
  private constructor(
    private readonly root: string,
    private readonly options: ReadOptions,
  ) {}

  static async open(options: ReadOptions): Promise<OwnGit> {
    const git = new OwnGit(await mkdtemp(join(options.scratch, 'read-')), options)
    for (const name of ['rules', 'files']) await mkdir(join(git.root, name))
    const format = options.over.length === 64 ? 'sha256' : 'sha1'
    await git.run('rules', ['init', '--quiet', '--bare', '--template=', `--object-format=${format}`, git.dir])
    return git
  }

  private get dir(): string {
    return join(this.root, 'git')
  }

  /** `rules` holds the worker's `.gitignore` and `.gitattributes` files. `files` holds the files to store. */
  copyOf(which: 'rules' | 'files'): string {
    return join(this.root, which)
  }

  async run(which: 'rules' | 'files', args: readonly string[], input?: Buffer, accepted = 0): Promise<Buffer> {
    const settings = ['core.symlinks=true', 'core.fileMode=true', 'core.ignoreCase=false', 'core.precomposeUnicode=false', 'core.safecrlf=false']
    const init = args[0] === 'init'
    const ran = await runProgram('git', [...settings.flatMap((s) => ['-c', s]), ...args], {
      cwd: this.copyOf(which),
      env: {
        ...this.options.env,
        ...(init ? {} : { GIT_DIR: this.dir, GIT_WORK_TREE: this.copyOf(which), GIT_OBJECT_DIRECTORY: join(this.options.gitDir, 'objects') }),
      },
      ...(input === undefined ? {} : { input }),
    })
    if (ran.code > accepted) throw new TreeError(`git ${args.find((a) => !a.startsWith('-'))}: ${ran.stderr.trim() || ran.code}`)
    return ran.stdout
  }

  /** Which of `names` the worker's `.gitignore` files leave out. The name of a directory ends in `/`. */
  async ignored(names: readonly string[]): Promise<Set<string>> {
    if (names.length === 0) return new Set()
    // A pattern such as `build/` fits only a directory, and git looks at the disk for that.
    for (const name of names) {
      if (!name.endsWith('/')) continue
      await mkdir(at(this.copyOf('rules'), name), { recursive: true }).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException).code !== 'ENAMETOOLONG') throw error
      })
    }
    // Git reads a name that starts with a colon as a pattern, which `./` in front of it prevents.
    const asked = new Map(names.map((name) => [name.replace(/\/$/, ''), name]))
    const found = await this.run('rules', ['check-ignore', '--no-index', '-z', '--stdin'], nulList([...asked.keys()].map((name) => bytes(`./${name}`))), 1)
    return new Set(nulSeparated(found).map((name) => asked.get(latin1(name).slice(2))!))
  }

  /**
   * Which of `names` git's attributes give a filter, such as one that encrypts. The attributes of `over`
   * count, and with `own` those that the worker wrote too.
   */
  async filtered(names: readonly string[], own: boolean): Promise<Set<string>> {
    const out = new Set<string>()
    if (names.length === 0) return out
    for (const source of own ? [[`--attr-source=${this.options.over}`], []] : [[`--attr-source=${this.options.over}`]]) {
      const answer = await this.run('rules', [...source, 'check-attr', '-z', '--stdin', 'filter'], nulList(names.map(bytes)))
      // Each answer is `<path>\0filter\0<value>\0`.
      const fields = latin1(answer).split('\0')
      for (let i = 0; i + 2 < fields.length; i += 3) {
        if (!['', 'set', 'unset', 'unspecified'].includes(fields[i + 2]!)) out.add(fields[i]!)
      }
    }
    return out
  }

  /** Stores the named files of `files`, as git converts them, and answers the entry of each that git took. */
  async store(names: readonly string[]): Promise<Map<string, Stored>> {
    if (names.length === 0) return new Map()
    // Where `text=auto` is set, git keeps the line endings of a file that the index already holds with
    // CRLF. So each file is stored over its earlier blob.
    const earlier = names.flatMap((name) => {
      const was = this.options.held.get(name)
      return was === undefined || !was.mode.startsWith('100') ? [] : [Buffer.concat([Buffer.from(`${was.mode} ${was.blob}\t`), bytes(name)])]
    })
    await this.run('files', ['update-index', '-z', '--index-info'], nulList(earlier))
    const refused = await this.add(names)
    const entries = nulSeparated(await this.run('files', ['ls-files', '-s', '-z'])).map((entry) => {
      const tab = entry.indexOf(0x09)
      const [mode, blob] = latin1(entry.subarray(0, tab)).split(' ')
      return [latin1(entry.subarray(tab + 1)), { mode: mode!, blob: blob! }] as const
    })
    return new Map(entries.filter(([name]) => !refused.has(name)))
  }

  /** Adds each file to the index, and answers those that git refused, such as one it cannot convert. */
  private async add(names: readonly string[]): Promise<Set<string>> {
    try {
      // The attributes are those of the tree that the worker was given. Attributes that it wrote would
      // make git convert files that nobody edited.
      await this.run('files', [`--attr-source=${this.options.over}`, 'update-index', '--add', '--replace', '-z', '--stdin'], nulList(names.map(bytes)))
      return new Set()
    } catch (error) {
      // One refused file fails the whole command, and git then stores none.
      if (names.length === 1) return new Set(names)
      if (!(error instanceof TreeError)) throw error
      const middle = Math.ceil(names.length / 2)
      const first = await this.add(names.slice(0, middle))
      return new Set([...first, ...(await this.add(names.slice(middle)))])
    }
  }

  close(): Promise<void> {
    return rm(this.root, { recursive: true, force: true })
  }
}

/** Reads the state of every path under `directory`. It throws only where the directory itself cannot be listed. */
export async function readPaths(directory: string, options: ReadOptions): Promise<Reading> {
  const git = await OwnGit.open(options)
  try {
    const reader = new Reader(await realpath(directory), options, git)
    await reader.list()
    await reader.settle()
    return { held: options.held, paths: reader.paths, began: reader.began }
  } finally {
    await git.close()
  }
}

class Reader {
  readonly paths = new Map<string, PathState>()
  readonly began = BigInt(Date.now()) * 1_000_000n
  private readonly stats = new Map<string, BigIntStats>()
  /** Every directory in which the tree holds a file. */
  private readonly heldIn = new Set<string>()
  private rules = false

  constructor(
    private readonly directory: string,
    private readonly options: ReadOptions,
    private readonly git: OwnGit,
  ) {
    for (const name of options.held.keys()) {
      for (const up of above(name)) {
        if (this.heldIn.has(up)) break
        this.heldIn.add(up)
      }
    }
  }

  /**
   * Lists the directory one level at a time. By the time git is asked whether a path is ignored, every
   * `.gitignore` above it has been copied.
   */
  async list(): Promise<void> {
    for (let level = ['']; level.length > 0; ) {
      const found = (await Promise.all(level.map((name) => this.visit(name)))).flat()
      const ignored = await this.git.ignored(found.filter((f) => f.maybe).map((f) => f.name))
      level = []
      for (const { name, state } of found) {
        if (ignored.has(name)) this.paths.set(name, { kind: 'ignored' })
        else if (state === undefined) level.push(name.slice(0, -1))
        else this.paths.set(name, state)
      }
    }
  }

  /**
   * What is in one directory. An entry without a state is a directory to list, with `/` after its name.
   * `maybe` says that the entry may be ignored: git tracks nothing there.
   */
  private async visit(here: string): Promise<{ name: string; state?: PathState; maybe: boolean }[]> {
    const path = here === '' ? Buffer.from(this.directory) : at(this.directory, here)
    const entries = await readdir(path, { encoding: 'buffer' }).catch((error: unknown) => {
      if (here === '') throw new TreeError(`cannot read ${this.directory}`, { cause: error })
      return isGone(error) ? [] : undefined
    })
    if (entries === undefined) return [{ name: here, state: await this.closed(here, CLOSED), maybe: false }]
    const names = entries.map(latin1)
    if (here !== '' && names.some((name) => /^\.git$/i.test(name))) {
      return [{ name: here, state: await this.closed(here, NESTED), maybe: false }]
    }
    const found = await Promise.all(names.map(async (entry) => {
      // Git keeps its own files here, and its history is not the worker's to change.
      if (here === '' && entry === '.git') return []
      const name = here === '' ? entry : `${here}/${entry}`
      const whole = name === this.options.unignored || name.startsWith(`${this.options.unignored}/`)
      let stats: BigIntStats
      try {
        stats = await lstat(at(this.directory, name), { bigint: true })
      } catch (error) {
        return isGone(error) ? [] : [{ name, state: { kind: 'unreadable', stamp: '', why: CLOSED } as const, maybe: false }]
      }
      if (stats.isDirectory()) {
        if (this.options.held.get(name)?.mode === GITLINK) {
          return [{ name, state: { kind: 'submodule', holds: await inside(at(this.directory, name)) } as const, maybe: false }]
        }
        return [{ name: `${name}/`, maybe: !whole && !this.heldIn.has(name) }]
      }
      this.stats.set(name, stats)
      const stamp = stampOf(stats)
      const state: PathState = stats.isSymbolicLink()
        ? { kind: 'link', stamp }
        : stats.isFile()
          ? { kind: 'file', stamp, executable: (stats.mode & 0o100n) !== 0n }
          : { kind: 'unreadable', stamp, why: 'it is no file, link or directory' }
      if (state.kind === 'file' && /^\.git(?:ignore|attributes)$/.test(entry)) await this.copyRules(name, stats)
      return [{ name, state, maybe: !whole && !this.options.held.has(name) }]
    }))
    return found.flat()
  }

  private async closed(name: string, why: string): Promise<PathState> {
    const stats = await lstat(at(this.directory, name), { bigint: true }).catch(() => undefined)
    return { kind: 'unreadable', stamp: stats === undefined ? '' : stampOf(stats), why }
  }

  /** Copies files of rules, such as `.gitignore`. One that cannot be copied has no effect, as git too passes over a file of rules that it cannot open. */
  private async copyRules(name: string, stats: BigIntStats): Promise<void> {
    this.rules = true
    await this.copy('rules', name, stats).catch(() => undefined)
  }

  /** Copies one file or link, and answers why it could not. */
  private async copy(which: 'rules' | 'files', name: string, stats: BigIntStats): Promise<string | undefined> {
    const [from, to] = [at(this.directory, name), at(this.git.copyOf(which), name)]
    try {
      const parent = parentOf(name)
      if (parent !== '') await mkdir(at(this.git.copyOf(which), parent), { recursive: true })
      if (stats.isSymbolicLink()) {
        const target = await readlink(from, { encoding: 'buffer' })
        await symlink(target, to)
        return undefined
      }
      const file = await openSeen(this.directory, name, stats)
      if (file === undefined) return MOVED
      const mode = (stats.mode & 0o100n) === 0n ? 0o600 : 0o700
      await pipeline(file.createReadStream(), createWriteStream(to, { mode }))
      return undefined
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException
      if (isGone(error)) return MOVED
      if (code === 'EACCES' || code === 'EPERM' || code === 'ELOOP') return CLOSED
      if (code === 'ENAMETOOLONG') return 'its name is too long'
      // Anything else, such as a full disk, says nothing of the worker's file.
      throw error
    }
  }

  /** The digest of one file's bytes, or `undefined` where it cannot be read. */
  private async digest(name: string): Promise<string | undefined> {
    const file = await openSeen(this.directory, name, this.stats.get(name)!).catch(() => undefined)
    if (file === undefined) return undefined
    const hash = createHash('sha256')
    await pipeline(file.createReadStream(), hash)
    return hash.digest('hex')
  }

  /** Finds what a changed file holds. Without an earlier reading, it only takes a digest of each file that has a filter. */
  async settle(): Promise<void> {
    const { earlier, held } = this.options
    const files = [...this.paths].filter(([, state]) => state.kind === 'file')
    if (earlier === undefined) {
      if (!this.rules) return
      const tracked = files.map(([name]) => name).filter((name) => held.has(name))
      await inTurn([...(await this.git.filtered(tracked, false))], async (name) => this.note(name, await this.digest(name)))
      return
    }
    const changed: string[] = []
    for (const [name, state] of this.paths) {
      if (state.kind !== 'file' && state.kind !== 'link') continue
      const was = earlier.paths.get(name)
      if (was?.kind === state.kind && was.stamp === state.stamp && this.stats.get(name)!.ctimeNs < earlier.began - SETTLED_NS) this.paths.set(name, was)
      else changed.push(name)
    }
    const regular = changed.filter((name) => this.paths.get(name)!.kind === 'file')
    const filtered = await this.git.filtered(regular, true)
    await inTurn([...filtered], async (name) => {
      // No filter runs here, and a filter may be there to encrypt. So a file that has one is never stored
      // from its bytes on disk. Where its bytes are as they were, it keeps the blob it had.
      const was = earlier.paths.get(name)
      const digest = await this.digest(name)
      const blob = held.get(name)?.blob
      if (was?.kind === 'file' && was.digest !== undefined && was.digest === digest && blob !== undefined) this.note(name, digest, blob)
      else this.refuse(name, "git's attributes give it a filter, which is not run here")
    })
    const copied: string[] = []
    await inTurn(changed.filter((name) => !filtered.has(name)), async (name) => {
      const why = await this.copy('files', name, this.stats.get(name)!)
      if (why === undefined) copied.push(name)
      else this.refuse(name, why)
    })
    const stored = await this.git.store(copied)
    for (const name of copied) {
      const entry = stored.get(name)
      const state = this.paths.get(name)!
      if (entry === undefined) this.refuse(name, 'git cannot store it')
      else if (state.kind === 'file' || state.kind === 'link') this.paths.set(name, { ...state, blob: entry.blob })
    }
  }

  private note(name: string, digest: string | undefined, blob?: string): void {
    const state = this.paths.get(name)
    if (state?.kind !== 'file' || digest === undefined) return
    this.paths.set(name, { ...state, digest, ...(blob === undefined ? {} : { blob }) })
  }

  private refuse(name: string, why: string): void {
    this.paths.set(name, { kind: 'unreadable', stamp: stampOf(this.stats.get(name)!), why })
  }
}

/** Runs `each` over `items`, a few at the same time. */
async function inTurn<T>(items: readonly T[], each: (item: T) => Promise<void>): Promise<void> {
  const left = items.values()
  await Promise.all(Array.from({ length: COPIES }, async () => {
    for (const item of left) await each(item)
  }))
}

/** A digest of everything in a submodule's directory, by name and stamp. No file in it is opened. */
async function inside(directory: Buffer): Promise<string> {
  const hash = createHash('sha256')
  const walk = [directory]
  for (let here = walk.pop(); here !== undefined; here = walk.pop()) {
    const entries = await readdir(here, { encoding: 'buffer' }).catch(() => undefined)
    hash.update(entries === undefined ? 'closed\0' : 'open\0')
    for (const entry of (entries ?? []).sort(Buffer.compare)) {
      const path: Buffer = Buffer.concat([here, Buffer.from('/'), entry])
      const stats = await lstat(path, { bigint: true }).catch(() => undefined)
      hash.update(path).update(`\0${stats === undefined ? '' : stats.isDirectory() ? 'directory' : stampOf(stats)}\0`)
      if (stats?.isDirectory() === true) walk.push(path)
    }
  }
  return hash.digest('hex')
}

/** What differs between two readings of one directory, in the order of the names' bytes. */
export function changesBetween(before: Reading, after: Reading): PathChange[] {
  const out: PathChange[] = []
  for (const name of new Set([...before.paths.keys(), ...after.paths.keys()])) {
    const change = { name, before: before.paths.get(name), after: after.paths.get(name) }
    if (!isSame(change, after)) out.push(change)
  }
  return out.sort((a, b) => (a.name < b.name ? -1 : 1))
}

function isSame({ name, before, after }: PathChange, { held, paths }: Reading): boolean {
  const stored = held.get(name)
  if (after === undefined) {
    // Nothing says what became of a path whose directory can no longer be listed: that directory is the change.
    return stored === undefined || [...above(name)].some((up) => paths.get(up)?.kind === 'unreadable')
  }
  if (before === after) return true
  switch (after.kind) {
    case 'file':
      return after.blob === stored?.blob && stored?.mode === (after.executable ? '100755' : '100644')
    case 'link':
      return after.blob === stored?.blob && stored?.mode === SYMLINK
    case 'submodule':
      return before?.kind === 'submodule' && before.holds === after.holds
    case 'ignored':
      return before?.kind === 'ignored'
    case 'unreadable':
      return before?.kind === 'unreadable' && before.stamp !== '' && before.stamp === after.stamp
  }
}
