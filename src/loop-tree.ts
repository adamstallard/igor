import { spawn } from 'node:child_process'
import { lstat, mkdir, mkdtemp, open, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import { FORWARDED } from './execute.js'
import { hostAnswers } from './host-answers.js'
import {
  gitEnv, minted, named, nulSeparated, overNetwork, repositoryUrl, showName, TREE_PREFIX, TreeError,
  type GitToken, type HostCheck,
} from './worktree.js'

/**
 * The loop's own clone for a two-phase run. The loop checks, archives and commits here, and never in
 * the directory a worker wrote to.
 *
 * **Never run git on a worker's own `.git`, and never check its files out with git settings of its
 * own.** A worker can write `.git/config`, and several of its keys name a program that the next git
 * command runs. So git reads the worker's files with this clone's `.git` and its configuration, and no
 * hook ever runs.
 */

/**
 * A path as git names it. Where its bytes are not valid UTF-8, `rawName` holds them, and `path` is only
 * their nearest text, so never use that as a path. `shown` gives a name to print.
 */
export interface PathName {
  path: string
  rawName?: Buffer
}

/** One path that a worker changed. Without `mode` and `blob` it was removed. */
export interface Change extends PathName {
  mode?: string
  blob?: string
}

/** A merge of the base, as git itself makes it. */
export interface BaseMerge {
  /** The base's commit that is merged in. */
  broughtIn: string
  /** The merged files, with conflict markers where the two sides conflict. */
  tree: string
  conflicts: PathName[]
}

/** What the worker's directory held at one moment. */
export interface Snapshot {
  tree: string
  /** Paths that could not be read, in `latin1`, so that distinct bytes stay distinct. */
  unreadable: ReadonlySet<string>
}

export interface Author {
  name: string
  email: string
}

export interface NewCommit {
  tree: string
  message: string
}

interface Ran {
  code: number
  stdout: Buffer
  stderr: string
}

/** How long one program may run. spec-check gives each `openspec` it starts a shorter limit of its own. */
const PROGRAM_LIMIT_MS = 15 * 60 * 1000

/** A tree entry whose mode says it is a commit of another repository. */
export const GITLINK = '160000'
export const SYMLINK = '120000'
const isFile = (mode: string): boolean => mode.startsWith('100')

/**
 * Attributes that outrank every `.gitattributes` in the repository. spec-check's script reads a
 * change through `git archive`, which could otherwise hide a file from it, or give it other text than GitHub shows.
 */
const ATTRIBUTES = '* !export-ignore !export-subst\nopenspec/** !working-tree-encoding\n'

const latin1 = (name: Buffer): string => name.toString('latin1')
const bytes = (name: string): Buffer => Buffer.from(name, 'latin1')
const nulList = (names: readonly Buffer[]): Buffer => Buffer.concat(names.flatMap((n) => [n, Buffer.from([0])]))

/** Runs a program to its end, with exactly the environment given. */
export function runProgram(
  command: string,
  args: readonly string[],
  options: { cwd: string; env: NodeJS.ProcessEnv; input?: Buffer },
): Promise<Ran> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: PROGRAM_LIMIT_MS,
      killSignal: 'SIGKILL',
    })
    const out: Buffer[] = []
    const err: Buffer[] = []
    child.stdout.on('data', (c: Buffer) => out.push(c))
    child.stderr.on('data', (c: Buffer) => err.push(c))
    // A program that exits without reading its input closes the pipe. Its exit code says what happened.
    child.stdin.on('error', () => undefined)
    child.stdin.end(options.input)
    child.on('error', reject)
    child.on('close', (code, signal) => {
      if (code === null) return reject(new TreeError(`${command} ${args[0] ?? ''} was ended by ${signal}`))
      resolve({ code, stdout: Buffer.concat(out), stderr: Buffer.concat(err).toString('utf8') })
    })
  })
}

/**
 * The environment of each program the loop runs here. A git command may get a few more variables, such
 * as the token for one that reaches GitHub. `home` is an empty directory, so no
 * personal configuration is found. Relative `PATH` entries are left out: one would name a directory
 * inside the repository.
 */
function fixedEnv(home: string, from: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {}
  for (const name of ['TMPDIR', ...FORWARDED]) if (from[name]) out[name] = from[name]
  return {
    ...out,
    PATH: (from['PATH'] ?? '').split(delimiter).filter(isAbsolute).join(delimiter),
    HOME: home,
    LC_ALL: 'C',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_ATTR_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    OPENSPEC_TELEMETRY: '0',
    DO_NOT_TRACK: '1',
  }
}

export interface LoopTreeOptions {
  repo: string
  /** The branch the pull request merges into. */
  base: string
  /** The commit that the worker's directory was made from. */
  start: string
  token: GitToken
  answers?: HostCheck
  /** Where to clone from, for a test. */
  url?: string
}

export class LoopTree {
  private made = 0

  private constructor(
    /** Holds the clone and everything made for the run beside it, and is removed whole. */
    private readonly root: string,
    /** The clone, with its files checked out. */
    readonly path: string,
    /** The environment for `openspec` and the script. It holds no credential. */
    readonly env: NodeJS.ProcessEnv,
    readonly start: string,
    /** The base branch, as in `origin/main`. */
    readonly baseRef: string,
    private readonly options: LoopTreeOptions,
  ) {}

  static async open(options: LoopTreeOptions): Promise<LoopTree> {
    const root = await realpath(await mkdtemp(join(tmpdir(), TREE_PREFIX)))
    try {
      const home = join(root, 'home')
      await mkdir(home)
      const path = join(root, 'repo')
      const env = fixedEnv(home, process.env)
      const tree = new LoopTree(root, path, env, options.start, `origin/${options.base}`, options)
      // The whole history: the script looks in the commit messages for the consistency reads
      // already made, and it looks for the merge base.
      await tree.network([
        'clone', '--quiet', '--no-checkout', '--no-tags', '--template=',
        '-c', 'core.symlinks=false', '-c', 'core.hooksPath=/dev/null', '-c', 'maintenance.auto=false',
        options.url ?? repositoryUrl(options.repo), path,
      ])
      await mkdir(join(path, '.git', 'info'), { recursive: true })
      await writeFile(join(path, '.git', 'info', 'attributes'), ATTRIBUTES)
      await tree.moveHead(options.start)
      return tree
    } catch (error) {
      await rm(root, { recursive: true, force: true })
      throw error
    }
  }

  /** Runs git in the clone, and throws where it fails. */
  async git(args: readonly string[], options: { input?: Buffer; env?: NodeJS.ProcessEnv } = {}): Promise<Buffer> {
    const ran = await this.tryGit(args, options)
    if (ran.code !== 0) throw new TreeError(`git ${args[0]}: ${ran.stderr.trim() || ran.code}`)
    return ran.stdout
  }

  private tryGit(args: readonly string[], options: { input?: Buffer; env?: NodeJS.ProcessEnv } = {}): Promise<Ran> {
    return runProgram('git', args, {
      cwd: this.path,
      env: { ...this.env, ...options.env },
      ...(options.input === undefined ? {} : { input: options.input }),
    })
  }

  private async network(args: readonly string[]): Promise<void> {
    const token = await minted(this.options.token)
    await overNetwork(args, this.options.repo, gitEnv(this.env, token), this.options.answers ?? hostAnswers)
  }

  private async line(...args: string[]): Promise<string> {
    return (await this.git(args)).toString('utf8').trim()
  }

  /** Makes `commit` the one that the script takes as the branch's last, without touching any file. */
  async moveHead(commit: string): Promise<void> {
    await this.git(['update-ref', '--no-deref', 'HEAD', `${commit}^{commit}`])
  }

  treeOf(commit: string): Promise<string> {
    return this.line('rev-parse', '--verify', `${commit}^{tree}`)
  }

  async contains(commit: string, ancestor: string): Promise<boolean> {
    const ran = await this.tryGit(['merge-base', '--is-ancestor', ancestor, commit])
    if (ran.code > 1) throw new TreeError(`git merge-base: ${ran.stderr.trim()}`)
    return ran.code === 0
  }

  /** A new empty directory, removed with this tree. */
  async directory(name: string): Promise<string> {
    const path = join(this.root, `${name}-${++this.made}`)
    await mkdir(path)
    return path
  }

  /** Stages exactly `tree`, without touching any file. */
  async stage(tree: string): Promise<void> {
    await this.git(['read-tree', tree])
  }

  /** Stages `tree` and makes the clone's files the same as it. */
  async checkOut(tree: string): Promise<void> {
    await this.git(['read-tree', '--reset', '-u', tree])
    await this.git(['clean', '-ffdxq'])
  }

  /**
   * The tree of the clone's files as they stand, after a program that changes only `openspec/`. A change
   * anywhere else is left out.
   */
  async treeOfSpecs(): Promise<string> {
    await this.git(['add', '-A', '-f', '--', 'openspec'])
    return this.line('write-tree')
  }

  /** Every file of `tree`, or of `under` in it. The keys are paths in `latin1`. */
  async files(tree: string, under?: string): Promise<Map<string, { mode: string; blob: string; name: PathName }>> {
    const listed = await this.git(['ls-tree', '-r', '-z', '--full-tree', tree, ...(under === undefined ? [] : ['--', under])])
    return new Map(
      nulSeparated(listed).map((entry) => {
        const tab = entry.indexOf(0x09)
        const [mode, , blob] = entry.subarray(0, tab).toString('latin1').split(' ')
        const name = entry.subarray(tab + 1)
        return [latin1(name), { mode: mode!, blob: blob!, name: named(name) }]
      }),
    )
  }

  async read(blob: string): Promise<string> {
    return (await this.git(['cat-file', 'blob', blob])).toString('utf8')
  }

  /** The text of one file in `tree`, or `undefined` where it has none. */
  async text(tree: string, path: string): Promise<string | undefined> {
    const entry = (await this.files(tree, `:(literal)${path}`)).get(latin1(Buffer.from(path)))
    return entry === undefined || entry.mode === GITLINK ? undefined : this.read(entry.blob)
  }

  /** What differs between two trees, a rename as a removal and an addition. */
  async difference(from: string, to: string): Promise<Change[]> {
    const raw = nulSeparated(
      await this.git(['diff-tree', '-r', '-z', '--raw', '--no-renames', '--no-abbrev', from, to]),
    )
    const out: Change[] = []
    for (let i = 0; i + 1 < raw.length; i += 2) {
      const [, mode, , blob] = raw[i]!.toString('latin1').split(' ')
      const name = named(raw[i + 1]!)
      out.push(mode === '000000' ? name : { ...name, mode: mode!, blob: blob! })
    }
    return out
  }

  /** Git's own merge of `broughtIn` into the commit the worker started from. */
  async merge(broughtIn: string): Promise<BaseMerge> {
    // Named `HEAD`, as in the worker's directory, because git puts the two names into the paths of
    // some conflicts, and the same conflict has to get the same path in both places.
    await this.moveHead(this.start)
    const ran = await this.tryGit(['merge-tree', '--write-tree', '-z', '--name-only', '--no-messages', 'HEAD', broughtIn])
    if (ran.code > 1) throw new TreeError(`git merge-tree: ${ran.stderr.trim()}`)
    const [tree, ...conflicts] = nulSeparated(ran.stdout)
    return { broughtIn, tree: tree!.toString('latin1').trim(), conflicts: conflicts.map(named) }
  }

  /**
   * Reads every file of a worker's directory into this clone. A link is read as a link and never
   * followed, and an ignored file is left out unless `over`, the tree the directory was made from,
   * holds it.
   */
  async snapshot(directory: string, over: string): Promise<Snapshot> {
    const env = { GIT_INDEX_FILE: join(await this.directory('index'), 'index') }
    const there = [
      // The attributes of the tree the worker was given, not those it may have written. They decide
      // how a line ending is stored, so new ones would make untouched files look changed.
      `--attr-source=${over}`,
      `--git-dir=${join(this.path, '.git')}`,
      `--work-tree=${directory}`,
      '-c', 'core.symlinks=true', '-c', 'core.fileMode=true', '-c', 'core.ignoreCase=false',
      '-c', 'core.precomposeUnicode=false', '-c', 'advice.addEmbeddedRepo=false',
    ]
    const git = async (args: string[], input?: Buffer, accepted = 0): Promise<Buffer> => {
      const ran = await runProgram('git', [...there, ...args], {
        cwd: directory,
        env: { ...this.env, ...env },
        ...(input === undefined ? {} : { input }),
      })
      if (ran.code > accepted) throw new TreeError(`git ${args[0]}: ${ran.stderr.trim() || ran.code}`)
      return ran.stdout
    }
    const ignored = async (names: readonly Buffer[]): Promise<Set<string>> =>
      names.length === 0
        ? new Set()
        : new Set(nulSeparated(await git(['check-ignore', '--no-index', '-z', '--stdin'], nulList(names), 1)).map(latin1))
    const listed = async (...args: string[]): Promise<string[]> =>
      nulSeparated(await git(['ls-files', '-z', ...args])).map(latin1)

    const written = async (): Promise<string> => (await git(['write-tree'])).toString('latin1').trim()

    const held = await this.files(over)
    const found = await unreadableIn(directory)
    const skipped = await ignored(found)
    const holds = (name: string): boolean => [...held.keys()].some((path) => path === name || path.startsWith(`${name}/`))
    const unreadable = new Set(found.map(latin1).filter((name) => !skipped.has(name) || holds(name)))

    // Into an empty index, so that a file whose name changed only in case is seen under its new name.
    const specs = (names: Iterable<string>, magic: string): Buffer[] =>
      [...names].map((name) => Buffer.concat([Buffer.from(magic), bytes(name)]))
    const fromList = ['--ignore-errors', '--pathspec-from-file=-', '--pathspec-file-nul']
    try {
      await git(['add', '-A', ...fromList], nulList([Buffer.from('.'), ...specs(unreadable, ':(exclude,literal)')]), 1)
    } catch {
      // An attribute can have git convert a file to another encoding. Where git cannot convert one file,
      // it adds none. So each file is added on its own, and the ones that git refuses are found below.
      for (const name of await listed('--others', '--exclude-standard')) {
        if (!unreadable.has(name)) await git(['add', ...fromList], nulList(specs([name], ':(literal)')), 128)
      }
    }

    // What is left is held by `over` and ignored, so `add` passed over it, or it is gone.
    const indexed = new Set(await listed())
    const missing: Buffer[] = []
    for (const name of held.keys()) {
      if (!indexed.has(name) && !unreadable.has(name) && (await isPlainFile(directory, bytes(name)))) missing.push(bytes(name))
    }
    const tracked = await ignored(missing)
    if (tracked.size > 0) await git(['add', '-f', ...fromList], nulList(specs(tracked, ':(literal)')), 1)

    // `add` passes over a submodule, whose directory is there but holds nothing that git may take.
    const modules = [...held].filter(([name, { mode }]) => mode === GITLINK && ![...indexed].some((path) => path.startsWith(`${name}/`)))
    for (const [name, { blob }] of modules) {
      if (!unreadable.has(name) && (await isDirectory(directory, bytes(name)))) {
        await git(['update-index', '-z', '--index-info'], nulList([Buffer.concat([Buffer.from(`${GITLINK} ${blob}\t`), bytes(name)])]))
      }
    }

    // For a file that git converts on its own judgement (`text=auto`), `add` keeps the line endings that
    // the index already holds for that path. So a changed file is added again over its earlier content.
    const before = (await this.difference(over, await written())).flatMap(({ path, rawName, mode }) => {
      const name = rawName ?? Buffer.from(path)
      const was = held.get(latin1(name))
      return was !== undefined && isFile(was.mode) && mode !== undefined && isFile(mode) ? [{ name, was }] : []
    })
    if (before.length > 0) {
      const entries = before.map(({ name, was }) => Buffer.concat([Buffer.from(`${was.mode} ${was.blob}\t`), name]))
      await git(['update-index', '-z', '--index-info'], nulList(entries))
      await git(['add', '-f', ...fromList], nulList(specs(before.map((b) => latin1(b.name)), ':(literal)')))
    }

    const now = new Set(await listed())
    for (const name of tracked) if (!now.has(name)) unreadable.add(name)
    // Anything still untracked is a path that git would not take.
    for (const name of await listed('--others', '--exclude-standard')) unreadable.add(name.replace(/\/$/, ''))
    return { tree: await written(), unreadable }
  }

  /**
   * What a worker changed between two snapshots, and the paths it left that cannot be read: each of
   * those is in `unreadable` only, because nothing says what it holds. A change at a name that is not
   * text is among them too, because the rest of the run handles paths as text.
   */
  async changed(before: Snapshot, after: Snapshot): Promise<{ changes: Change[]; unreadable: PathName[] }> {
    const unread = [...after.unreadable].filter((name) => !before.unreadable.has(name))
    const covered = (name: string): boolean =>
      [...after.unreadable].some((path) => name === path || name.startsWith(`${path}/`))
    const changes = (await this.difference(before.tree, after.tree)).filter(
      (c) => !covered(latin1(c.rawName ?? Buffer.from(c.path))),
    )
    return {
      changes: changes.filter((c) => c.rawName === undefined && c.mode !== GITLINK),
      unreadable: [
        ...unread.map((name) => named(bytes(name))),
        ...changes.filter((c) => c.rawName !== undefined || c.mode === GITLINK).map(({ path, rawName }) => ({
          path,
          ...(rawName === undefined ? {} : { rawName }),
        })),
      ],
    }
  }

  /** `tree` with each changed file in the place of the one it had, and each removed file gone. */
  async lay(tree: string, changes: readonly Change[]): Promise<string> {
    await this.stage(tree)
    const entry = (c: Change): Buffer => Buffer.from(`${c.mode ?? '0'} ${c.blob ?? '0'.repeat(tree.length)}\t${c.path}`)
    const removed = changes.filter((c) => c.mode === undefined)
    const written = changes.filter((c) => c.mode !== undefined)
    // Removals first, so that a directory can become a file.
    await this.git(['update-index', '-z', '--index-info'], { input: nulList([...removed, ...written].map(entry)) })
    return this.line('write-tree')
  }

  /** Makes one commit that no branch holds. It runs no hook. */
  async commit(tree: string, parents: readonly string[], message: string, author: Author): Promise<string> {
    const made = await this.git(['commit-tree', tree, ...parents.flatMap((p) => ['-p', p]), '-F', '-'], {
      input: Buffer.from(message),
      env: {
        GIT_AUTHOR_NAME: author.name,
        GIT_AUTHOR_EMAIL: author.email,
        GIT_COMMITTER_NAME: author.name,
        GIT_COMMITTER_EMAIL: author.email,
      },
    })
    return made.toString('latin1').trim()
  }

  /**
   * A copy of `tree` for a model session to read, with the history and the base branch beside it. It
   * shares this clone's objects, and nothing in it is ever read back.
   */
  async copy(tree: string): Promise<string> {
    const path = await this.directory('copy')
    const git = async (...args: string[]): Promise<void> => {
      const ran = await runProgram('git', args, { cwd: path, env: this.env })
      if (ran.code !== 0) throw new TreeError(`git ${args[0]}: ${ran.stderr.trim()}`)
    }
    await git('init', '--quiet', '--template=', '.')
    await mkdir(join(path, '.git', 'objects', 'info'), { recursive: true })
    await writeFile(join(path, '.git', 'objects', 'info', 'alternates'), `${join(this.path, '.git', 'objects')}\n`)
    await mkdir(join(path, '.git', 'info'), { recursive: true })
    await writeFile(join(path, '.git', 'info', 'attributes'), ATTRIBUTES)
    await git('config', 'core.symlinks', 'false')
    await git('config', 'core.hooksPath', '/dev/null')
    const base = await this.line('rev-parse', '--verify', `refs/remotes/${this.baseRef}`)
    await git('update-ref', `refs/remotes/${this.baseRef}`, base)
    await git('update-ref', '--no-deref', 'HEAD', await this.line('rev-parse', 'HEAD'))
    await git('read-tree', '--reset', '-u', tree)
    return path
  }

  /**
   * Points `branch` at `commit` in the repository, in one update. `from` is the commit the branch has
   * to be at, or `undefined` where the branch must not exist yet. Where it is otherwise, nothing
   * changes and the answer is `moved`.
   */
  async push(branch: string, commit: string, from: string | undefined): Promise<'pushed' | 'moved'> {
    if (!(await this.contains(commit, this.start)) || (from !== undefined && !(await this.contains(commit, from)))) {
      throw new TreeError(`${commit} does not build on ${from ?? this.start}, so it is not pushed`)
    }
    const ref = `refs/heads/${branch}`
    try {
      // The lease is what compares the branch with `from`. The commit builds on `from`, so this never
      // takes a commit off the branch. A plain push would also move a branch that somebody had set
      // back, or a new branch that somebody had just made at an older commit.
      await this.network([
        '-C', this.path, 'push', '--quiet', `--force-with-lease=${ref}:${from ?? ''}`, 'origin', `${commit}:${ref}`,
      ])
      return 'pushed'
    } catch (error) {
      if (error instanceof TreeError && /\[rejected\]|cannot lock ref|reference already exists/.test(error.message)) return 'moved'
      throw error
    }
  }

  async release(): Promise<void> {
    await rm(this.root, { recursive: true, force: true })
  }
}

/** A name for a person to read. */
export const shown = (name: PathName): string => (name.rawName === undefined ? name.path : showName(name))

const isDirectory = (directory: string, name: Buffer): Promise<boolean> =>
  lstat(Buffer.concat([Buffer.from(`${directory}/`), name])).then((found) => found.isDirectory(), () => false)

/** Whether `name` is a file or a link of the directory itself, reached through no link. */
async function isPlainFile(directory: string, name: Buffer): Promise<boolean> {
  const parts = latin1(name).split('/')
  for (let n = 1; n <= parts.length; n++) {
    const at = Buffer.concat([Buffer.from(`${directory}/`), bytes(parts.slice(0, n).join('/'))])
    const found = await lstat(at).catch(() => undefined)
    if (found === undefined) return false
    if (n < parts.length ? !found.isDirectory() : found.isDirectory()) return false
  }
  return true
}

/**
 * The paths under `directory` that git would pass over without a word, or would fail on: a directory
 * or a file that cannot be opened, another repository, and anything that is no file, link or directory.
 */
async function unreadableIn(directory: string): Promise<Buffer[]> {
  const out: Buffer[] = []
  const at = (name: Buffer): Buffer => Buffer.concat([Buffer.from(`${directory}/`), name])
  const walk: Buffer[] = [Buffer.alloc(0)]
  for (let here = walk.pop(); here !== undefined; here = walk.pop()) {
    const top = here.length === 0
    const entries = await readdir(at(here), { withFileTypes: true, encoding: 'buffer' }).catch(() => undefined)
    if (entries === undefined) {
      if (top) throw new TreeError(`cannot read ${directory}`)
      out.push(here)
      continue
    }
    const repository = entries.some((e) => /^\.git$/i.test(latin1(e.name)))
    if (repository && !top) {
      out.push(here)
      continue
    }
    for (const entry of entries) {
      if (top && /^\.git$/i.test(latin1(entry.name))) continue
      const name = top ? entry.name : Buffer.concat([here, Buffer.from('/'), entry.name])
      if (entry.isDirectory()) walk.push(name)
      else if (entry.isSymbolicLink()) continue
      else if (!entry.isFile() || !(await opens(at(name)))) out.push(name)
    }
  }
  return out
}

async function opens(path: Buffer): Promise<boolean> {
  try {
    await (await open(path, 'r')).close()
    return true
  } catch {
    return false
  }
}
