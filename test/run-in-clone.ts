import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type {
  ArtifactRequest, Candidate, ClaimVerdict, CodeHost, ResolutionRequest, Tracker,
} from '../src/adapter.js'
import type { ExecuteOptions } from '../src/execute.js'
import { runItem } from '../src/loop.js'
import type { Role } from '../src/role.js'
import { ClonedTree, type ChangedFile, type TreeProvider, type WorkingTree } from '../src/worktree.js'
import { tempDir } from './tmp.js'

export const candidate = {
  id: 'github:o/r#7', tracker: 'github', repo: 'o/r', native: '7', title: 'A bug', body: '',
  author: 'reporter', assignees: [], holders: [], labels: [], paths: [], state: 'open',
} as unknown as Candidate

export const role = {
  name: 'triage', reviewers: ['alice'], allow: ['comment', 'draft-pr'], commands: [], instructions: [],
  settleSeconds: 0, cooldownMinutes: 60,
} as unknown as Role

export const git = (dir: string, ...args: string[]): string =>
  execFileSync('git', ['-C', dir, '-c', 'user.name=test', '-c', 'user.email=t@example.invalid', ...args], {
    encoding: 'utf8',
  })

export const put = (dir: string, files: Record<string, string>): void => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true })
    writeFileSync(join(dir, path), content)
  }
}

/**
 * A repository whose first commit, on `main`, holds `files` and a `kept.md`. With `base`, the branch
 * `artifact` is an open pull request cut from that commit, and `main` then moved on by what `base`
 * does.
 */
export function origin(files: Record<string, string>, base?: (dir: string) => void): string {
  const dir = tempDir('igor-unreadable-origin-')
  const commit = (message: string) => {
    git(dir, 'add', '-Af')
    git(dir, 'commit', '-qm', message)
  }
  git(dir, 'init', '-q', '-b', 'main', '.')
  put(dir, { 'kept.md': 'kept\n', ...files })
  commit('first')
  if (base !== undefined) {
    git(dir, 'checkout', '-qb', 'artifact')
    put(dir, { 'both.md': 'the artifact side\n' })
    commit('the artifact')
    git(dir, 'checkout', '-q', 'main')
    base(dir)
    commit('the base moved')
  }
  return dir
}

/**
 * A repository with a first commit, then one commit on the branch `artifact`, which is the pull
 * request, and one on `main`. `first`, `ours` and `theirs` change the files for each. This function
 * stages and commits what they change.
 */
export function forked(first: (dir: string) => void, ours: (dir: string) => void, theirs: (dir: string) => void): string {
  const dir = origin({ 'kept.md': 'kept\n' })
  const commit = (message: string) => {
    git(dir, 'commit', '-q', '--allow-empty', '-m', message)
  }
  const stage = (side: (dir: string) => void) => {
    side(dir)
    for (const path of readdirSync(dir)) if (path !== '.git' && path !== 'sub') git(dir, 'add', '-A', path)
    git(dir, 'add', '-u', ':!sub')
  }
  stage(first)
  commit('first')
  git(dir, 'checkout', '-qb', 'artifact')
  stage(ours)
  commit('the artifact')
  git(dir, 'checkout', '-q', '-f', 'main')
  git(dir, 'clean', '-qfd')
  stage(theirs)
  commit('the base')
  return dir
}

export interface Run {
  /**
   * What the worker does to its clone. `outbox` is the directory where the worker may declare
   * which changes of the base its resolution undoes.
   */
  work: (dir: string, outbox: string) => void
  /** What the claim is found to be once the worker has run. */
  found?: ClaimVerdict
  /** Bring the pull request `artifact` up to date instead of opening a new one. */
  catchUp?: boolean
  role?: Partial<Role>
  options?: ExecuteOptions
  /** After the worker has run, the first read of the claim succeeds and every later one fails. */
  claimReadsFail?: boolean
  /** What the worker ends with, in place of a plain success. */
  says?: Awaited<ReturnType<NonNullable<ExecuteOptions['worker']>>>
  /** Replaces what the tree reports as changed, to test a name this file system may refuse. */
  changes?: ChangedFile[]
  /** Makes the clone, in place of a plain `git clone` of `from`. */
  trees?: TreeProvider
}

/** One item run through the loop over a real clone, with a fake tracker and code host. */
export async function run(from: string, opts: Run) {
  const posts: string[] = []
  const published: (ArtifactRequest | ResolutionRequest)[] = []
  let worked = false
  let reads = 0
  let tree: WorkingTree | undefined
  const tracker = {
    name: 'fake', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true },
    holder: 'igor:triage', identity: async () => 'igor-bot', search: async () => [], claim: async () => true,
    commentsSince: async () => [], holderSetBy: async () => undefined, directed: async () => [],
    findLinking: async () => undefined, createIssue: async () => '',
    verifyClaim: async () => {
      if (!worked) return { status: 'held' as const }
      reads += 1
      if (opts.claimReadsFail === true && reads > 1) throw new Error('503 reading the item')
      return opts.found ?? { status: 'held' as const }
    },
    report: async (_c: Candidate, message: string) => { posts.push(message) },
    release: async () => true,
    linkage: () => 'Closes #7',
  } satisfies Tracker
  const codeHost: CodeHost = {
    name: 'fake',
    produce: async (request) => {
      published.push(request)
      return { kind: 'pull-request', ref: '#9', url: 'https://example.test/9' }
    },
    catchUp: async () => ({ outcome: 'already-current' }),
    resolve: async (request) => {
      published.push(request)
      return 'resolvedsha'
    },
  }
  const trees: TreeProvider = {
    name: 'local',
    provision: async (repo, ref) => {
      if (opts.trees !== undefined) return (tree = await opts.trees.provision(repo, ref))
      const dir = tempDir('igor-unreadable-clone-')
      git(dir, 'clone', '-q', ...(ref === undefined ? [] : ['--branch', ref]), `file://${from}`, '.')
      const cloned = new ClonedTree(dir, 'o/r', tempDir('igor-unreadable-outbox-'))
      const { changes } = opts
      if (changes !== undefined) cloned.changes = async () => changes
      return (tree = cloned)
    },
  }
  const r = await runItem({ tracker, codeHost, trees }, candidate, { ...role, ...opts.role }, 'igor-bot', {
    claim: { wait: async () => {} },
    worker: async (input) => {
      opts.work(input.cwd, input.outbox ?? '')
      worked = true
      return opts.says ?? { result: 'Done.', total_cost_usd: 0.01 }
    },
    ...(opts.catchUp === true
      ? { catchUp: { ref: '#5', url: 'https://example.test/5', branch: 'artifact', base: 'main' } }
      : {}),
    ...opts.options,
  } as Parameters<typeof runItem>[4])
  const changed = (r.execution?.changed ?? []).map((c) => `${c.kind} ${c.path}`).sort()
  return { r, posts, last: posts.at(-1) ?? '', published, changed, dir: tree!.path }
}

/** What a request publishes at each path. */
export function sent(request: ArtifactRequest | ResolutionRequest | undefined): Record<string, unknown> {
  const at = (request?.files ?? []).map((f) => [
    f.path,
    f.link !== undefined
      ? `link to ${f.link.toString('latin1')}`
      : f.submodule !== undefined
        ? `submodule at ${f.submodule}`
        : f.executable === true
          ? { executable: f.content }
          : f.content,
  ])
  return Object.fromEntries([...at, ...(request?.deletions ?? []).map((path) => [path, 'removed'])])
}

/** A program that leaves a file behind when it runs. */
export function canary(): { program: string; ran: () => boolean } {
  const dir = tempDir('igor-carry-canary-')
  const program = join(dir, 'program')
  writeFileSync(program, `#!/bin/sh\necho ran >> '${dir}/ran'\ncat 2>/dev/null\n`)
  chmodSync(program, 0o755)
  return { program, ran: () => existsSync(join(dir, 'ran')) }
}

/** A repository with two commits, to be a submodule of another. */
export function inner(): { url: string; first: string; second: string } {
  const url = tempDir('igor-carry-inner-')
  git(url, 'init', '-q', '-b', 'main', '.')
  const commit = (text: string) => {
    put(url, { 'in.md': text, '.gitattributes': '*.md filter=inner\n' })
    git(url, 'add', '.')
    git(url, 'commit', '-qm', text)
    return git(url, 'rev-parse', 'HEAD').trim()
  }
  return { url, first: commit('first\n'), second: commit('second\n') }
}

/** Puts a submodule at `path` in the index of `dir`, naming `commit`. */
export const link = (dir: string, path: string, commit: string): string =>
  git(dir, 'update-index', '--add', '--cacheinfo', `160000,${commit},${path}`)
