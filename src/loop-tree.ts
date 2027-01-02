import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import { FORWARDED } from './execute.js'
import { hostAnswers } from './host-answers.js'
import { GITLINK, nulList, readPaths, type Reading, type Stored } from './path-state.js'
import { runProgram, type Ran } from './run-program.js'
import {
  gitEnv, minted, named, nulSeparated, overNetwork, repositoryUrl, showName, TREE_PREFIX, TreeError,
  type GitToken, type HostCheck,
} from './worktree.js'

/**
 * The loop's own clone for a two-phase run. The loop checks, archives and commits here, and never in
 * the directory a worker wrote to.
 *
 * **Never run git on a worker's own `.git`, and never check its files out with the git settings that it
 * wrote.** A worker can write `.git/config`, and several of its keys name a program that the next git
 * command runs. `path-state.ts` reads the worker's files without git, and no hook ever runs here.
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

export interface Author {
  name: string
  email: string
}

export interface NewCommit {
  tree: string
  message: string
}

/**
 * Attributes that outrank every `.gitattributes` in the repository. spec-check's script reads a
 * change through `git archive`, which could otherwise hide a file from it, or give it other text than GitHub shows.
 */
const ATTRIBUTES = '* !export-ignore !export-subst\nopenspec/** !working-tree-encoding\n'

const latin1 = (name: Buffer): string => name.toString('latin1')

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

  /** The commit at which this branch left the base, or last took it in. */
  leftBaseAt(): Promise<string> {
    return this.line('merge-base', this.start, `refs/remotes/${this.baseRef}`)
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
  async files(tree: string, under?: string): Promise<Map<string, Stored & { name: PathName }>> {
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
    // The attributes are those of the files that the worker's own merge starts from. They can name a way
    // to merge a file, and without them the two merges could differ in what conflicts.
    const ran = await this.tryGit([`--attr-source=${this.start}`, 'merge-tree', '--write-tree', '-z', '--name-only', '--no-messages', 'HEAD', broughtIn])
    if (ran.code > 1) throw new TreeError(`git merge-tree: ${ran.stderr.trim()}`)
    const [tree, ...conflicts] = nulSeparated(ran.stdout)
    return { broughtIn, tree: tree!.toString('latin1').trim(), conflicts: conflicts.map(named) }
  }

  /**
   * The state of every path in a worker's directory. `over` is the tree the directory was made from, and
   * `earlier` a reading from before the worker started. A file under `openspec/` never counts as ignored,
   * since leaving one out could split a specification.
   */
  async snapshot(directory: string, over: string, earlier?: Reading): Promise<Reading> {
    return readPaths(directory, {
      over, held: await this.files(over), gitDir: join(this.path, '.git'), env: this.env, scratch: this.root,
      unignored: 'openspec', ...(earlier === undefined ? {} : { earlier }),
    })
  }

  /** `tree` with each changed file in the place of the one it had, and each removed file gone. */
  async lay(tree: string, changes: readonly Change[]): Promise<string> {
    await this.stage(tree)
    const entry = (c: Change): Buffer =>
      Buffer.concat([Buffer.from(`${c.mode ?? '0'} ${c.blob ?? '0'.repeat(tree.length)}\t`), c.rawName ?? Buffer.from(c.path)])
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
