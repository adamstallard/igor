import { execFileSync } from 'node:child_process'
import {
  chmodSync, existsSync, mkdirSync, renameSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  ArtifactRequest, Candidate, ClaimVerdict, CodeHost, ResolutionRequest, Tracker,
} from '../src/adapter.js'
import { claudeWorker, recordExecution, type ExecuteOptions, type ExecutionResult } from '../src/execute.js'
import { runItem } from '../src/loop.js'
import type { Role } from '../src/role.js'
import { sweepAbandonedTrees } from '../src/sweep.js'
import { ClonedTree, codeSpan, unreadableIn, type ChangedFile, type TreeProvider } from '../src/worktree.js'
import { close, tempDir } from './tmp.js'

const ledger = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  appendRecord: async (_destination: string, _path: string, row: Record<string, unknown>) => {
    ledger.rows.push(row)
  },
  writeState: async () => {},
}))
beforeEach(() => {
  ledger.rows.length = 0
})

/** Root reads a file and enters a directory whatever their modes say, so none can be closed to it. */
const asRoot = process.getuid?.() === 0
const closable = (name: string, test: () => Promise<void>): void => {
  if (!asRoot) return void it(name, test)
  // The default reporter prints no name for a skipped test, so this names it.
  console.warn(`not run, because root can read a file without read permission: ${name}`)
  it.skip(name, test)
}

const candidate = {
  id: 'github:o/r#7', tracker: 'github', repo: 'o/r', native: '7', title: 'A bug', body: '',
  author: 'reporter', assignees: [], holders: [], labels: [], paths: [], state: 'open',
} as unknown as Candidate

const role = {
  name: 'triage', reviewers: ['alice'], allow: ['comment', 'draft-pr'], commands: [], instructions: [],
  settleSeconds: 0, cooldownMinutes: 60,
} as unknown as Role

const git = (dir: string, ...args: string[]): string =>
  execFileSync('git', ['-C', dir, '-c', 'user.name=test', '-c', 'user.email=t@example.invalid', ...args], {
    encoding: 'utf8',
  })

const put = (dir: string, files: Record<string, string>): void => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true })
    writeFileSync(join(dir, path), content)
  }
}

/**
 * A repository on `main` holding `files` and a `kept.md`. With `base`, the branch `artifact` is
 * an open pull request cut from that commit, and `main` then moved on by what `base` does.
 */
function origin(files: Record<string, string>, base?: (dir: string) => void): string {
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

interface Run {
  /** What the worker does to its clone. */
  work: (dir: string) => void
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
  /** What the tree reports as changed, for a name this file system may refuse. */
  changes?: ChangedFile[]
}

/** One item run through the loop over a real clone, with a fake tracker and code host. */
async function run(from: string, opts: Run) {
  const posts: string[] = []
  const published: (ArtifactRequest | ResolutionRequest)[] = []
  let worked = false
  let reads = 0
  let tree: ClonedTree | undefined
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
    provision: async (_repo, ref) => {
      const dir = tempDir('igor-unreadable-clone-')
      git(dir, 'clone', '-q', ...(ref === undefined ? [] : ['--branch', ref]), `file://${from}`, '.')
      tree = new ClonedTree(dir, 'o/r', tempDir('igor-unreadable-outbox-'))
      const { changes } = opts
      if (changes !== undefined) tree.changes = async () => changes
      return tree
    },
  }
  const r = await runItem({ tracker, codeHost, trees }, candidate, { ...role, ...opts.role }, 'igor-bot', {
    claim: { wait: async () => {} },
    worker: async (input) => {
      opts.work(input.cwd)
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

/** What the state branch records as changed. */
async function recorded(result: ExecutionResult | undefined): Promise<unknown> {
  await recordExecution('o/state', candidate, role, result!)
  return ledger.rows[0]?.['changed']
}

const lost: ClaimVerdict = { status: 'lost', by: 'bob' }

describe('a file execution cannot read', () => {
  // @scenario task-execution: A rename whose destination cannot be read
  closable('publishes nothing of a rename to it, not even the removal of the old path', async () => {
    const { r, last, published, changed } = await run(origin({ 'old.md': 'text\n' }), {
      work: (dir) => {
        renameSync(join(dir, 'old.md'), join(dir, 'new.md'))
        close(join(dir, 'new.md'))
      },
    })
    expect(changed).toEqual(['deleted old.md', 'unreadable new.md'])
    expect(published).toEqual([])
    expect(r.outcome).toBe('handed-off')
    expect(last).toContain('`new.md` could not be read by this Igor')
  })

  // @scenario task-execution: An addition that cannot be read
  // @scenario task-execution: A refused run still says what it changed
  closable('publishes nothing of a run that added it, and records it', async () => {
    const { r, last, published } = await run(origin({}), {
      work: (dir) => {
        put(dir, { 'kept.md': 'edited\n', 'docs/added.md': 'x\n' })
        close(join(dir, 'docs/added.md'))
      },
    })
    expect(published).toEqual([])
    expect(last).toContain('`docs/added.md` could not be read by this Igor')
    expect(await recorded(r.execution)).toEqual(['modified kept.md', 'unreadable docs/added.md'])
  })

  // @scenario task-execution: A path holding a backtick is not rendered as markup
  closable('is named so that markdown in the name stays text, with the claim held or lost', async () => {
    const name = 'a`**b**`.md'
    const work = (dir: string) => {
      put(dir, { [name]: 'x\n' })
      close(join(dir, name))
    }
    for (const found of [undefined, lost]) {
      const { last } = await run(origin({}), { work, ...(found === undefined ? {} : { found }) })
      expect(last).toContain('``a`**b**`.md`` could not be read')
    }
  })

  // @scenario task-execution: A lost claim publishes nothing either
  closable('publishes nothing after a lost claim, and tells whoever took the item', async () => {
    const { r, posts, published } = await run(origin({}), {
      found: lost,
      work: (dir) => {
        put(dir, { 'kept.md': 'edited\n', 'added.md': 'x\n' })
        close(join(dir, 'added.md'))
      },
    })
    expect(published).toEqual([])
    expect(r.outcome).toBe('lost')
    expect(r.spoke).toBe(true)
    expect(posts.at(-1)).toBe(
      '**triage** was working this and has released it. bob has it now. ' +
        'Nothing was published: `added.md` could not be read by this Igor.',
    )
  })

  // @scenario task-execution: A lost claim publishes nothing either
  closable('publishes no merge of the base after a lost claim either', async () => {
    const from = origin({ 'both.md': 'first\n' }, (dir) => put(dir, { 'both.md': 'the base side\n' }))
    const { last, published } = await run(from, {
      catchUp: true,
      found: lost,
      work: (dir) => {
        put(dir, { 'both.md': 'both sides\n', 'added.md': 'x\n' })
        close(join(dir, 'added.md'))
      },
    })
    expect(published).toEqual([])
    expect(last).toContain('`added.md` could not be read by this Igor')
  })

  closable('still tells whoever took the item where the next read of the claim fails', async () => {
    const { r, last } = await run(origin({}), {
      found: lost,
      claimReadsFail: true,
      work: (dir) => {
        put(dir, { 'added.md': 'x\n' })
        close(join(dir, 'added.md'))
      },
    })
    expect(r.outcome).toBe('lost')
    expect(r.spoke).toBe(true)
    expect(last).toContain('`added.md` could not be read by this Igor')
  })

  // @scenario task-execution: A handoff for another refusal names the path too
  closable('is named in the handoff where the role may not open a pull request', async () => {
    const { last, published } = await run(origin({}), {
      role: { allow: ['comment'] },
      work: (dir) => {
        put(dir, { 'added.md': 'x\n' })
        close(join(dir, 'added.md'))
      },
    })
    expect(published).toEqual([])
    expect(last).toContain('may not open a pull request')
    expect(last).toContain('`added.md` could not be read by this Igor')
  })

  // @scenario task-execution: A spent usage limit is the only reason given
  closable('leaves a run whose seat ran out to return with the seat’s capacity', async () => {
    // The one change cannot be read, so handing off for the limit loses no work that could have
    // been published.
    const { r, last } = await run(origin({}), {
      work: (dir) => {
        mkdirSync(join(dir, 'new'))
        close(join(dir, 'new'))
      },
      says: { is_error: true, api_error_status: 429, result: "You've hit your limit", terminal_reason: 'usage_limit' },
    })
    expect(r.handoff).toBe('budget')
    expect(last).toContain('budget')
    expect(last).not.toContain('new/')
    expect(await recorded(r.execution)).toEqual(['unreadable new/'])
  })

  closable('is told to whoever took the item where the seat ran out as well', async () => {
    const { r, last } = await run(origin({}), {
      found: lost,
      work: (dir) => {
        put(dir, { 'added.md': 'x\n' })
        close(join(dir, 'added.md'))
      },
      says: { is_error: true, api_error_status: 429, result: "You've hit your limit", terminal_reason: 'usage_limit' },
    })
    expect(r.outcome).toBe('lost')
    expect(last).toContain('`added.md` could not be read by this Igor')
  })

  // @scenario task-execution: A lost claim's message names the unreadable path
  it('reaches whoever took the item where its own name is not text', async () => {
    const { r, last } = await run(origin({}), {
      found: lost,
      work: () => {},
      changes: [
        { path: 'caf\ufffd/', rawName: Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x2f]), content: '', kind: 'unreadable' },
      ],
    })
    expect(r.outcome).toBe('lost')
    expect(last).toContain('bob has it now. Nothing was published: `caf\\xe9/` could not be read')
  })

  // @scenario task-execution: A lost claim's message names the unreadable path
  it.each([
    { what: 'its role may not open a pull request', role: { allow: ['comment'] } as Partial<Role>, others: [] },
    {
      what: 'another path has a name that is not text', role: {},
      others: [{ path: 'caf\ufffd', rawName: Buffer.from([0x63, 0x61, 0x66, 0xe9]), content: 'x', kind: 'added' as const }],
    },
  ])('is what the message after a lost claim names where $what', async ({ role, others }) => {
    const { r, last } = await run(origin({}), {
      found: lost, role, work: () => {}, changes: [...others, { path: 'added.md', content: '', kind: 'unreadable' }],
    })
    expect(r.outcome).toBe('lost')
    expect(last).toContain('bob has it now. Nothing was published: `added.md` could not be read')
  })

  // @scenario task-execution: A handoff for another refusal names the path too
  it('is named in the handoff where another path has a name that is not text', async () => {
    const { last, published } = await run(origin({}), {
      work: () => {},
      changes: [
        { path: 'caf\ufffd', rawName: Buffer.from([0x63, 0x61, 0x66, 0xe9]), content: 'x', kind: 'added' },
        { path: 'added.md', content: '', kind: 'unreadable' },
      ],
    })
    expect(published).toEqual([])
    expect(last).toContain('`caf\\xe9` is named in bytes that are not text')
    expect(last).toContain('`added.md` could not be read by this Igor')
  })

  // @scenario task-execution: A stopped run is not handed off for the path
  closable('gets no handoff where the run was stopped', async () => {
    const { r, posts, published } = await run(origin({}), {
      found: { status: 'stopped', by: 'bob' },
      work: (dir) => {
        put(dir, { 'added.md': 'x\n' })
        close(join(dir, 'added.md'))
      },
    })
    expect(r.outcome).toBe('stopped')
    expect(published).toEqual([])
    expect(posts.at(-1)).toMatch(/stopped at bob's request/)
    expect(posts.join('\n')).not.toMatch(/could not be read|Left:|Still to do/)
  })

  // @scenario task-execution: A killed run is handed off for its limit alone
  // @scenario task-execution: A killed run still names the unreadable path
  // The run's record names the path. Its handoff does not.
  closable('is recorded by a run killed for a limit, whose handoff names the limit alone', async () => {
    const bin = join(tempDir('igor-unreadable-bin-'), 'claude')
    writeFileSync(bin, '#!/bin/sh\necho x > added.md\nchmod 000 added.md\nexec sleep 60\n')
    chmodSync(bin, 0o755)
    const { r, posts, published } = await run(origin({}), {
      work: () => {},
      options: {
        worker: claudeWorker(bin),
        limits: { modelMs: 1500, toolMs: 20_000, ceilingMs: 20_000 },
      },
    })
    expect(published).toEqual([])
    const handoffs = posts.filter((p) => p.includes('released this'))
    expect(handoffs).toHaveLength(1)
    expect(handoffs[0]).toMatch(/worker produced nothing for .* and was killed/)
    expect(handoffs[0]).not.toContain('could not be read')
    expect(await recorded(r.execution)).toEqual(['unreadable added.md'])
  })
})

// @scenario task-execution: More unreadable paths than a comment can hold
describe('a post that names more paths than a comment can hold', () => {
  const bytes = (text: string) => Buffer.byteLength(text, 'utf8')
  const unreadable = (path: string): ChangedFile => ({ path, content: '', kind: 'unreadable' })
  const notText = (n: number): ChangedFile => ({
    path: `n${n}\ufffd`, rawName: Buffer.concat([Buffer.from(`n${n}`), Buffer.from([0xe9])]), content: '', kind: 'added',
  })
  // Four bytes to a character, so a limit that counted characters would allow a post of too many bytes.
  const many = Array.from({ length: 3000 }, (_, n) => unreadable(`src/${'\u{1f600}'.repeat(10)}/${n + 1000}.ts`))
  const post = async (changes: ChangedFile[], opts: Partial<Run> = {}) => {
    const { r, posts, last, published } = await run(origin({}), { work: () => {}, changes, ...opts })
    expect(published).toEqual([])
    for (const text of posts) expect(bytes(text)).toBeLessThanOrEqual(65_536)
    return { r, last, named: last.match(/`src\/[^`]*`/gu) ?? [] }
  }

  it.each([
    { what: 'a handoff', opts: {} },
    { what: 'the message after a lost claim', opts: { found: lost } },
    { what: 'the handoff for a role that may not open a pull request', opts: { role: { allow: ['comment'] } as Partial<Role> } },
    { what: 'a handoff that suggests many people', opts: { role: { reviewers: Array.from({ length: 900 }, (_, n) => `reviewer-${n}`) } } },
  ])('gives in $what as many whole paths as fit, in order, and the number left out', async ({ opts }) => {
    const { r, last, named } = await post(many, opts)
    const spans = many.map((c) => `\`${c.path}\``)
    expect(named).toEqual(spans.slice(0, named.length))
    expect(last).toContain(`${named.at(-1)} and ${3000 - named.length} more paths not named here could not be read by this Igor`)
    // `fitPost` allows a post 64,000 bytes, and one more path would have gone over that.
    expect(bytes(last) + bytes(`, ${spans[named.length]}`)).toBeGreaterThan(64_000)
    expect(r.execution?.changed).toHaveLength(3000)
    expect(await recorded(r.execution)).toHaveLength(3000)
  })

  // @scenario task-execution: More names that are not text than a comment can hold
  it('counts both lists of a handoff for names that are not text, and names all it can of each', async () => {
    const odd = Array.from({ length: 9000 }, (_, n) => notText(n))
    // `src/a/long/path.ts` is the longest path of all, so keeping the shortest would leave it out.
    // It still fits, because naming it takes less room than the words `1 path not named here`.
    const { last } = await post([...odd, unreadable('src/a/long/path.ts')])
    const names = last.match(/`n\d+\\xe9`/g) ?? []
    expect(names).toEqual(odd.slice(0, names.length).map((_, n) => `\`n${n}\\xe9\``))
    expect(last).toContain(`and ${9000 - names.length} more paths not named here are named in bytes that are not text`)
    expect(last).toContain('Also, `src/a/long/path.ts` could not be read by this Igor')

    expect((await post(odd)).last).toMatch(/and \d+ more paths not named here are named in bytes that are not text/)
  })

  it.each([
    { what: 'a handoff', opts: {} },
    { what: 'the message after a lost claim', opts: { found: lost } },
  ])('posts $what for a run that left 200,000 paths', async ({ opts }) => {
    const { named } = await post(Array.from({ length: 200_000 }, (_, n) => unreadable(`src/${n}.ts`)), opts)
    expect(named.length).toBeGreaterThan(1000)
  })

  it('leaves out a path too long to fit, never part of it, and names the others', async () => {
    const long = unreadable(`src/${'x'.repeat(70_000)}`)
    const { last } = await post([unreadable('src/a.ts'), long, unreadable('src/b.ts')])
    expect(last).toContain('`src/a.ts`, `src/b.ts` and 1 more path not named here could not be read by this Igor')
    expect(last).not.toContain('xxx')

    expect((await post([long])).last).toContain('1 path not named here could not be read by this Igor')
    expect((await post([long, unreadable(`src/${'y'.repeat(70_000)}`)], { found: lost })).last)
      .toContain('2 paths not named here could not be read by this Igor')
  })

  it('names every path where all of them fit', async () => {
    const { last, named } = await post(many.slice(0, 1000))
    expect(named).toHaveLength(1000)
    expect(last).not.toContain('more path')
  })
})

describe('what a merge of the base leaves unreadable', () => {
  // @scenario task-execution: An unmerged path still present is not read as a removal
  closable('reads a resolved path the worker closed as unreadable, not as removed', async () => {
    const from = origin({ 'both.md': 'first\n' }, (dir) => put(dir, { 'both.md': 'the base side\n' }))
    const { last, published, changed } = await run(from, {
      catchUp: true,
      work: (dir) => {
        put(dir, { 'both.md': 'both sides\n' })
        close(join(dir, 'both.md'))
      },
    })
    expect(changed).toEqual(['unreadable both.md'])
    expect(published).toEqual([])
    expect(last).toContain('`both.md` could not be read by this Igor')
  })

  // @scenario task-execution: A path only the merge brought in cannot be read
  closable('refuses on a path that only the base changed', async () => {
    const from = origin({ 'both.md': 'first\n' }, (dir) =>
      put(dir, { 'both.md': 'the base side\n', 'incoming.md': 'from the base\n' }),
    )
    const { last, published } = await run(from, {
      catchUp: true,
      work: (dir) => {
        put(dir, { 'both.md': 'both sides\n' })
        close(join(dir, 'incoming.md'))
      },
    })
    expect(published).toEqual([])
    expect(last).toContain('`incoming.md` could not be read by this Igor')
  })

  // @scenario task-execution: A removal is not a path that cannot be read
  it('refuses nothing for a path the worker deleted, unmerged or not', async () => {
    // `DU`: the pull request's branch deleted the path and the base changed it.
    const from = origin({ 'both.md': 'first\n', 'gone.md': 'first\n' }, (dir) =>
      put(dir, { 'both.md': 'the base side\n', 'gone.md': 'changed by the base\n' }),
    )
    git(from, 'checkout', '-q', 'artifact')
    git(from, 'rm', '-q', 'gone.md')
    git(from, 'commit', '-qm', 'the artifact removes it')
    const { r, published } = await run(from, {
      catchUp: true,
      work: (dir) => {
        put(dir, { 'both.md': 'both sides\n' })
        unlinkSync(join(dir, 'gone.md'))
        unlinkSync(join(dir, 'kept.md'))
      },
    })
    expect(r.reason).not.toMatch(/could not be read/)
    expect(r.execution?.changed.map((c) => `${c.kind} ${c.path}`).sort()).toEqual([
      'deleted kept.md', 'modified both.md',
    ])
    expect(published).toHaveLength(1)
  })
})

// @scenario task-execution: A removal is not a path that cannot be read
// @scenario task-execution: A directory in a conflicted file's place does not count as unreadable
it('takes a conflicted file replaced by a directory as removed, and a conflicted submodule as unreadable', async () => {
  const from = origin({ 'both.md': 'first\n' }, (dir) => put(dir, { 'both.md': 'the base side\n' }))
  const { published, changed } = await run(from, {
    catchUp: true,
    work: (dir) => {
      unlinkSync(join(dir, 'both.md'))
      put(dir, { 'both.md/a.md': 'one half\n', 'both.md/b.md': 'the other\n' })
    },
  })
  expect(changed).toEqual(['added both.md/a.md', 'added both.md/b.md', 'deleted both.md'])
  expect(published).toHaveLength(1)

  const dir = origin({})
  const [head, other] = ['1'.repeat(40), '2'.repeat(40)]
  execFileSync('git', ['-C', dir, 'update-index', '--index-info'], {
    input: `160000 ${head} 2\tsub\n160000 ${other} 3\tsub\n`,
  })
  mkdirSync(join(dir, 'sub'))
  expect((await new ClonedTree(dir, 'o/r').changes()).map((c) => `${c.kind} ${c.path}`)).toEqual(['unreadable sub'])
})

// @scenario task-execution: An unmerged path still present is not read as a removal
// @scenario task-execution: A removed file's place holds another git repository
it.each([
  { where: 'a tracked file', catchUp: false, commit: false },
  { where: 'a tracked file, with a commit', catchUp: false, commit: true },
  { where: 'a file the base removed', catchUp: true, commit: false },
])('publishes no lone removal where a git repository now stands at $where', async ({ catchUp, commit }) => {
  // While the new repository has no commit, `git status` in the clone reports only the file as gone.
  const from = catchUp
    ? origin({ 'both.md': 'first\n' }, (dir) => unlinkSync(join(dir, 'both.md')))
    : origin({ 'both.md': 'first\n' })
  const { published, r, last, changed } = await run(from, {
    catchUp,
    work: (dir) => {
      rmSync(join(dir, 'both.md'), { force: true })
      put(dir, { 'both.md/z': 'work\n' })
      execFileSync('git', ['init', '-q', join(dir, 'both.md')])
      if (commit) git(join(dir, 'both.md'), 'commit', '-q', '--allow-empty', '-m', 'work')
    },
  })
  expect(changed).toEqual(['unreadable both.md'])
  expect(published).toEqual([])
  expect(r.outcome).toBe('handed-off')
  expect(last).toContain('`both.md` could not be read by this Igor')
})

describe('a directory execution cannot list or enter', () => {
  const tracked = { 'src/a.ts': 'a\n' }
  const cases: [string, string, (dir: string) => void][] = [
    ['a new one that holds a file', 'new/', (dir) => {
      put(dir, { 'new/f': 'x\n' })
      close(join(dir, 'new'))
    }],
    ['one that holds a tracked file the worker changed', 'src/', (dir) => {
      put(dir, { 'src/a.ts': 'changed\n' })
      close(join(dir, 'src'))
    }],
    ['one in which nothing changed', 'src/', (dir) => close(join(dir, 'src'))],
    ['a new one that can be entered but not listed', 'new/', (dir) => {
      put(dir, { 'new/f': 'x\n' })
      close(join(dir, 'new'), 0o111)
    }],
    ['a new one that can be listed but not entered', 'new/', (dir) => {
      put(dir, { 'new/f': 'x\n' })
      close(join(dir, 'new'), 0o444)
    }],
    ['a closed one inside a new one', 'new/deep/', (dir) => {
      put(dir, { 'new/deep/f': 'x\n' })
      close(join(dir, 'new/deep'))
    }],
    ['one whose name git would read as a pattern', ':(top)new/', (dir) => {
      put(dir, { ':(top)new/f': 'x\n' })
      close(join(dir, ':(top)new'))
    }],
  ]
  for (const [what, name, work] of cases) {
    // @scenario task-execution: A directory execution cannot enter
    // @scenario task-execution: A directory execution cannot enter is recorded
    closable(`publishes nothing because of ${what}`, async () => {
      const { r, last, published } = await run(origin(tracked), { work })
      expect(published).toEqual([])
      expect(r.outcome).toBe('handed-off')
      expect(last).toContain(`\`${name}\``)
      expect(await recorded(r.execution)).toContain(`unreadable ${name}`)
    })
  }

  // @scenario task-execution: A file moved into a directory execution cannot enter
  closable('publishes no removal of a file the worker moved into one', async () => {
    const { last, published, changed } = await run(origin(tracked), {
      work: (dir) => {
        mkdirSync(join(dir, 'new'))
        renameSync(join(dir, 'src/a.ts'), join(dir, 'new/a.ts'))
        close(join(dir, 'new'))
      },
    })
    expect(changed).toEqual(['deleted src/a.ts', 'unreadable new/'])
    expect(published).toEqual([])
    expect(last).toContain('`new/` could not be read by this Igor')
  })

  // @scenario task-execution: An ignored directory that holds nothing tracked does not count as unreadable
  closable('refuses nothing for one git ignores, at any depth', async () => {
    const { r, published } = await run(origin({ '.gitignore': 'cache/\n' }), {
      work: (dir) => {
        put(dir, { 'kept.md': 'edited\n', 'cache/f': 'x\n', 'pkg/cache/deep/f': 'x\n' })
        close(join(dir, 'cache'))
        close(join(dir, 'pkg/cache/deep'))
      },
    })
    expect(r.outcome).toBe('produced')
    expect(published).toHaveLength(1)
  })

  // @scenario task-execution: An ignored directory that holds a tracked file counts
  closable('refuses for an ignored one that holds a tracked file, beside one that does not', async () => {
    const { changed, published } = await run(origin({ '.gitignore': 'cache/\n', 'cache/in/tracked': 'x\n' }), {
      work: (dir) => {
        put(dir, { 'cache/out/f': 'x\n' })
        close(join(dir, 'cache/in'))
        close(join(dir, 'cache/out'))
      },
    })
    expect(changed).toEqual(['unreadable cache/in/'])
    expect(published).toEqual([])
  })

  closable('refuses nothing for an ignored one whose name, read as a pattern, matches a tracked path', async () => {
    const dir = origin({ '.gitignore': 'cache/\n/pages/\\[id\\]/\n', 'cache/tracked': 'x\n', 'pages/i': 'x\n' })
    for (const path of ['cache/*', 'pages/[id]']) {
      mkdirSync(join(dir, path))
      close(join(dir, path))
    }
    expect(await new ClonedTree(dir, 'o/r').changes()).toEqual([])
  })

  closable('refuses nothing for an ignored one in the place of a tracked file', async () => {
    const dir = origin({ '.gitignore': 'cache/\n', cache: 'x\n' })
    unlinkSync(join(dir, 'cache'))
    mkdirSync(join(dir, 'cache'))
    close(join(dir, 'cache'))
    expect((await new ClonedTree(dir, 'o/r').changes()).map((c) => `${c.kind} ${c.path}`)).toEqual(['deleted cache'])
  })

  if (process.platform === 'darwin') {
    closable('knows a directory by any spelling macOS takes for it', async () => {
      // Composed in git and decomposed on disk, as macOS can keep a name.
      const [composed, decomposed] = ['caf\u00e9', 'cafe\u0301']
      const ignored = origin({ '.gitignore': `${composed}/\n` })
      mkdirSync(join(ignored, decomposed))
      close(join(ignored, decomposed))
      expect(await new ClonedTree(ignored, 'o/r').changes()).toEqual([])

      const holding = origin({ '.gitignore': 'caf*/\n[Cc]ache/\n', [`${decomposed}/f`]: 'x\n', 'cache/f': 'x\n' })
      renameSync(join(holding, 'cache'), join(holding, 'Cache'))
      close(join(holding, decomposed))
      close(join(holding, 'Cache'))
      expect((await new ClonedTree(holding, 'o/r').changes()).map((c) => c.path)).toEqual([
        'Cache/', `${composed}/`,
      ])
    })
  }

  closable('names several in the order of their names', async () => {
    const dir = origin({ 'a/b/f': 'x\n', 'z/f': 'x\n' })
    close(join(dir, 'a/b'))
    close(join(dir, 'z'))
    expect(unreadableIn(await new ClonedTree(dir, 'o/r').changes())).toBe(
      '`a/b/`, `z/` could not be read by this Igor',
    )
  })

  // @scenario task-execution: A directory inside a submodule does not count as unreadable
  closable('looks at a submodule’s own directory but not inside it, nor in `.git`', async () => {
    const dir = origin({})
    const sub = join(dir, 'sub')
    mkdirSync(sub)
    git(sub, 'init', '-q', '.')
    git(sub, 'commit', '-q', '--allow-empty', '-m', 'x')
    git(dir, 'update-index', '--add', '--cacheinfo', `160000,${git(sub, 'rev-parse', 'HEAD').trim()},sub`)
    git(dir, 'commit', '-qm', 'a submodule')
    mkdirSync(join(sub, 'inner'))
    close(join(sub, 'inner'))
    mkdirSync(join(dir, '.git/inner'))
    close(join(dir, '.git/inner'))
    const tree = new ClonedTree(dir, 'o/r')
    expect(await tree.changes()).toEqual([])

    close(sub)
    expect((await tree.changes()).map((c) => c.path)).toContain('sub/')
  })

  // macOS refuses to make a name that is not valid UTF-8.
  if (process.platform === 'linux') {
    closable('names one whose name is not text by its bytes', async () => {
      const dir = origin({})
      const name = Buffer.concat([Buffer.from(`${dir}/caf`), Buffer.from([0xe9])])
      mkdirSync(name)
      chmodSync(name, 0o000)
      try {
        const changed = await new ClonedTree(dir, 'o/r').changes()
        expect(unreadableIn(changed)).toBe('`caf\\xe9/` could not be read by this Igor')
      } finally {
        chmodSync(name, 0o700)
      }
    })
  }

  closable('does not follow a symbolic link to one', async () => {
    const outside = tempDir('igor-unreadable-outside-')
    close(outside)
    const dir = origin({})
    symlinkSync(outside, join(dir, 'link'))
    // The link itself counts, because `readFile` follows it to a directory and fails.
    expect((await new ClonedTree(dir, 'o/r').changes()).map((c) => c.path)).toEqual(['link'])
  })
})

// @scenario task-execution: Every changed path readable
it('refuses nothing where every path reads', async () => {
  const { r, published } = await run(origin({ 'old.md': 'text\n' }), {
    work: (dir) => {
      renameSync(join(dir, 'old.md'), join(dir, 'new.md'))
      put(dir, { 'docs/added.md': 'x\n' })
    },
  })
  expect(r.outcome).toBe('produced')
  const [request] = published
  expect(request?.files.map((f) => f.path).sort()).toEqual(['docs/added.md', 'new.md'])
  expect(request?.deletions).toEqual(['old.md'])
})

describe('deleting a working tree that holds a closed directory', () => {
  closable('leaves nothing on disk, with one closed directory inside another', async () => {
    const { dir } = await run(origin({ '.gitignore': 'cache/\n' }), {
      work: (dir) => {
        put(dir, { 'new/f': 'x\n', 'cache/deep/er/f': 'x\n' })
        close(join(dir, 'new'))
        close(join(dir, 'cache/deep/er'))
        close(join(dir, 'cache/deep'), 0o444)
        close(join(dir, 'cache'), 0o111)
      },
    })
    expect(existsSync(dir)).toBe(false)
  })

  closable('leaves nothing on disk where the startup sweep deletes the tree of a dead process', async () => {
    const root = tempDir('igor-unreadable-sweep-')
    const abandoned = join(root, 'igor-tree-abc123')
    put(abandoned, { 'new/f': 'x\n' })
    close(join(abandoned, 'new'))
    const swept = await sweepAbandonedTrees({ say: () => {}, warn: () => {} }, {
      root, now: Date.now() + 1000, olderThanMs: 0,
    })
    expect(swept).toMatchObject({ removed: 1, failed: 0 })
    expect(existsSync(abandoned)).toBe(false)
  })

  closable('opens nothing outside the tree, through a link in it or in its place', async () => {
    const outside = tempDir('igor-unreadable-outside-')
    const shut = join(outside, 'shut')
    mkdirSync(shut)
    close(shut)
    const mode = () => statSync(shut).mode & 0o777

    const dir = origin({})
    symlinkSync(shut, join(dir, 'straight'))
    symlinkSync(outside, join(dir, 'above'))
    mkdirSync(join(dir, 'shut'))
    symlinkSync(shut, join(dir, 'shut/inside'))
    close(join(dir, 'shut'))
    await new ClonedTree(dir, 'o/r').release()
    expect(existsSync(dir)).toBe(false)
    expect(mode()).toBe(0)

    const replaced = tempDir('igor-unreadable-replaced-')
    rmSync(replaced, { recursive: true })
    symlinkSync(outside, replaced)
    await new ClonedTree(replaced, 'o/r').release()
    expect(existsSync(replaced)).toBe(false)
    expect(mode()).toBe(0)
  })
})

describe('a name as a code span', () => {
  it('keeps every character of the name inside one span', () => {
    expect(codeSpan({ path: 'src/a b.ts' })).toBe('`src/a b.ts`')
    expect(codeSpan({ path: 'café.md' })).toBe('`café.md`')
    expect(codeSpan({ path: 'a`b``c' })).toBe('```a`b``c```')
    expect(codeSpan({ path: '`a`' })).toBe('`` `a` ``')
    expect(codeSpan({ path: '`a' })).toBe('`` `a ``')
    expect(codeSpan({ path: 'a`' })).toBe('`` a` ``')
    expect(codeSpan({ path: 'a\n\n# b' })).toBe('`a\\x0a\\x0a# b`')
    expect(codeSpan({ path: ' a ' })).toBe('`\\x20a\\x20`')
    expect(codeSpan({ path: 'a\u202eb' })).toBe('`a\\xe2\\x80\\xaeb`')
  })

  it('tells a name holding a backslash from the escape it spells', () => {
    expect(codeSpan({ path: 'a\\x0a' })).toBe('`a\\\\x0a`')
  })
})
