import { chmodSync, copyFileSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, ClaimVerdict, Comment, OtherPull, PullRequestHost, Tracker } from '../src/adapter.js'
import type { Gate } from '../src/budget.js'
import { ExecutionError, type ExecutionResult, type WorkerInput, type WorkerOutput } from '../src/execute.js'
import { GhError } from '../src/gh.js'
import type { PullReading, PullReview } from '../src/phases.js'
import type { Role } from '../src/role.js'
import type { TreeProvider } from '../src/worktree.js'
import { commit, git, upstream, workerTree, write } from './support/two-phase.js'
import { tempDir } from './tmp.js'

/**
 * Whole two-phase runs, from the claim to the pull request: a real git repository stands in for the
 * one on GitHub, and GitHub, the model, spec-check's script and `openspec` are fakes.
 */

vi.mock('../src/state.js', () => ({
  readState: async () => undefined, writeState: async () => true, appendRecord: async () => undefined,
}))

const { leavesRow, planCycle, runItem, startNamed } = await import('../src/loop.js')
const { HANDED_BACK_MARKER } = await import('../src/handoff.js')
type RunOptions = import('../src/loop.js').RunOptions
type TwoPhaseStart = import('../src/loop.js').TwoPhaseStart
type Triage = typeof import('../src/triage.js').triageBatch

const FAKE = join(dirname(fileURLToPath(import.meta.url)), 'support/fake-spec-check')
const AUTHOR = { name: 'igor-bot', email: '1+igor-bot@users.noreply.github.com' }
const LABEL = 'igor:frontend'
const X = 'openspec/changes/export'
const DELTA = '## ADDED Requirements\n\n### Requirement: Export\n\nThe system SHALL export.\n'
const CHANGE = { [`${X}/proposal.md`]: '# Export\n', [`${X}/tasks.md`]: '- [ ] 1.1 Build it\n', [`${X}/specs/export/spec.md`]: DELTA }
const DONE = { [`${X}/tasks.md`]: '- [x] 1.1 Build it\n' }
const CLEAN = Array.from({ length: 18 }, (_, n) => `[${n + 1}] nothing found`).join('\n')
const finding = (why: string): string =>
  `Finding 1 [1] ${X}/specs/export/spec.md:5\n  Change: «x»\n  Why: ${why}\n  Who decides: author`
const YES = 'Built the export.\n\nRequirements met: yes'

let path: string | undefined
beforeEach(() => {
  path = process.env.PATH
  const bin = tempDir('igor-two-phase-')
  copyFileSync(join(FAKE, 'openspec'), join(bin, 'openspec.mjs'))
  writeFileSync(join(bin, 'openspec'), `#!/bin/sh\nexec node "${join(bin, 'openspec.mjs')}" "$@"\n`, { mode: 0o755 })
  process.env.PATH = `${bin}${delimiter}${path}`
})
afterEach(() => {
  process.env.PATH = path
})

const item = (over: Partial<Candidate> = {}): Candidate => ({
  id: 'github:o/r#31', tracker: 'github', repo: 'o/r', native: '31', url: 'https://x/31', title: 'Export invoices',
  body: 'Please.', author: 'reporter', state: 'open', labels: [], assignees: [], holders: [], paths: [],
  createdAt: '2027-01-01T00:00:00Z', updatedAt: '2027-01-01T00:00:00Z', ageDays: 0, idleDays: 0, ...over,
})
const role = (over: Partial<Role> = {}): Role => ({
  name: 'frontend', workflow: 'two-phase', sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue' }], lane: {},
  instructions: ['Write tests first.'], reviewers: ['rev'], allow: ['pr'], commands: [], settleSeconds: 0,
  cooldownMinutes: 60, pollMinutes: 10, ...over,
}) as unknown as Role

/** What a session does: it may change its directory, and it answers. */
type Session = (input: WorkerInput) => string | WorkerOutput | Promise<string | WorkerOutput>

function world(base: Record<string, string> = {}) {
  const origin = upstream({ 'src/a.ts': 'a\n', ...base })
  const pulls: (PullReading & { from: string })[] = []
  const log: string[] = []
  const posts: string[] = []
  const spoken: Comment[] = []
  const replies: string[] = []
  const rows: { execution: ExecutionResult; seat: string | undefined; run: string }[] = []
  const sessions: WorkerInput[] = []
  const state = {
    writers: ['ann', 'rev'], others: { pulls: [] as OtherPull[], leftOut: 0 }, claim: { status: 'held' } as ClaimVerdict,
    setting: undefined as { self: boolean; by: string; at: string } | undefined, failures: 0, broken: (_call: string) => false,
    review: 0, worked: [] as boolean[],
  }
  const ticking = { at: Date.parse('2027-01-01T00:00:00Z') }
  const tick = (): string => new Date((ticking.at += 60_000)).toISOString()
  const times = new Map<string, string>()
  const call = (name: string): void => {
    if (state.broken(name)) throw new Error(`no answer to ${name}`)
  }

  const read = (number: number): PullReading => {
    const pull = pulls.find((p) => p.number === number)!
    if (pull.state !== 'open') return pull
    const shas = git(origin, 'log', '--reverse', '--format=%H', `main..${pull.branch}`).split('\n').filter(Boolean)
    for (const sha of shas) {
      if (pull.commits.some((c) => c.sha === sha)) continue
      const [parents, email] = git(origin, 'log', '-1', '--format=%P%n%ae', sha).split('\n')
      if (!times.has(sha)) times.set(sha, tick())
      pull.commits = [...pull.commits, {
        sha, parents: parents!.split(' '), message: git(origin, 'log', '-1', '--format=%B', sha), own: email === AUTHOR.email,
        at: times.get(sha)!, onBranch: true,
      }]
    }
    pull.head = git(origin, 'rev-parse', pull.branch)
    pull.paths = git(origin, 'diff', '--name-only', `main...${pull.branch}`).split('\n').filter(Boolean)
    try {
      git(origin, 'merge-tree', '--write-tree', 'main', pull.branch)
      pull.mergeable = 'clean'
    } catch {
      pull.mergeable = 'conflicting'
    }
    return pull
  }
  const host: PullRequestHost = {
    openOwn: async () => pulls.filter((p) => p.state === 'open').map((p) => ({ item: item(), pull: read(p.number) })),
    ownFor: async () => pulls.map((p) => read(p.number)).reverse(),
    read: async (p) => structuredClone(read(p.number)),
    now: async (p) => read(p.number),
    canPush: async (_repo, login) => state.writers.includes(login),
    cleanMerges: async () => new Set(),
    changesAt: async (_repo, ref) => [
      ...new Set(git(origin, 'ls-tree', '--name-only', `${ref}:openspec/changes`).split('\n')),
    ].filter((n) => n !== 'archive'),
    defaultBranch: async () => 'main',
    freeBranch: async (_repo, wanted) => {
      const held = git(origin, 'branch', '--format=%(refname:short)').split('\n')
      let name = wanted
      for (let n = 2; held.includes(name); n += 1) name = `${wanted}-${n}`
      return name
    },
    open: async ({ branch, title, body, draft }) => {
      call('open')
      log.push('open')
      pulls.push({
        repo: 'o/r', number: 71 + pulls.length, url: `https://x/${71 + pulls.length}`, state: 'open', draft, branch, base: 'main',
        title, body, head: '', mergeable: 'clean', commits: [], reviews: [], requests: [], ownComments: [], paths: [], from: branch,
      })
      return read(70 + pulls.length)
    },
    edit: async (p, change) => {
      call('edit')
      log.push('edit')
      Object.assign(pulls.find((o) => o.number === p.number)!, change)
    },
    comment: async (_p, body) => {
      call('comment')
      log.push('reply')
      replies.push(body)
    },
    requestReview: async (p, login) => {
      call(`ask ${login}`)
      log.push(`ask ${login}`)
      const pull = pulls.find((o) => o.number === p.number)!
      pull.requests = [...pull.requests, { reviewer: login, kind: 'requested', at: tick() }]
    },
    fileUrl: (_repo, commit, path) => `https://host.invalid/${commit}/${path}`,
    othersOpen: async () => state.others,
  }
  const tracker = {
    name: 'github', holder: LABEL, holderField: { holds: 'list', distinctFromAssignee: true }, nativeHolderField: true,
    search: async () => [], directed: async () => [], holderSetBy: async () => state.setting,
    claim: async () => (log.push('claim'), true), verifyClaim: async () => state.claim,
    commentsSince: async () => spoken, report: async (_c: Candidate, m: string) => void posts.push(m),
    release: async () => (log.push('release'), true),
    linkage: () => 'Closes #31', reference: () => 'Answers #31',
  } as unknown as Tracker
  const trees: TreeProvider = {
    name: 'fake',
    provision: async (_repo, ref) => {
      const dir = workerTree(origin, ref ?? 'main')
      return {
        path: dir, repo: 'o/r', outbox: tempDir('igor-two-phase-'), changes: async () => [], release: async () => {},
        head: async () => git(dir, 'rev-parse', 'HEAD'),
        merge: async (into) => {
          const broughtIn = git(dir, 'rev-parse', `origin/${into}`)
          const head = git(dir, 'rev-parse', 'HEAD')
          const split = git(dir, 'merge-base', head, broughtIn)
          try {
            git(dir, 'merge', '--no-commit', '--no-ff', broughtIn)
          } catch {
            // It conflicts.
          }
          const blob = (at: string, file: string) => {
            try {
              return git(dir, 'rev-parse', `${at}:${file}`)
            } catch {
              return undefined
            }
          }
          const baseChanges = git(dir, 'diff', '--name-only', split, broughtIn).split('\n').filter(Boolean).map((file) => {
            const [before, after, mine] = [blob(split, file), blob(broughtIn, file), blob(head, file)]
            return {
              path: file, ...(before === undefined ? {} : { before }), ...(after === undefined ? {} : { after }),
              ...(mine === undefined ? {} : { head: mine }),
            }
          })
          return { head, broughtIn, baseChanges, conflicts: git(dir, 'diff', '--name-only', '--diff-filter=U').split('\n').filter(Boolean) }
        },
      }
    },
  }
  const deps = {
    tracker, trees, codeHost: {} as never, destination: 'o/state',
    twoPhase: { pulls: host, token: async () => 't', author: AUTHOR, script: join(FAKE, 'scripts/spec_check.py'), url: origin },
  }

  /** Runs the item. `work` and `fix` are its worker and its fix round, and `reads` are its reads' answers. */
  const run = async (
    start: TwoPhaseStart,
    { work = () => '', fix = () => '', reads = [], ...over }: { work?: Session; fix?: Session; reads?: (string | Session)[] } & RunOptions = {},
    on: { item?: Candidate; role?: Role } = {},
  ) => {
    const before = sessions.length
    const left = [...reads]
    return runItem(deps, on.item ?? item(), on.role ?? role(), 'igor-bot', {
      start,
      failed: async (_item, _run, _seat, worked) => (state.worked.push(worked === true), { recorded: true, inARow: ++state.failures }),
      invoked: async (_item, execution, seat, run) => void rows.push({ execution, seat, run }),
      worker: async (input) => {
        sessions.push(input)
        const next = input.reader !== undefined ? (left.shift() ?? CLEAN) : sessions.length === before + 1 ? work : fix
        const said = typeof next === 'string' ? next : await next(input)
        return typeof said === 'string' ? { result: said, total_cost_usd: 1, is_error: false } : said
      },
      ...over,
    })
  }
  const review = (author: string, verdict: PullReview['state'], body = '', over: Partial<PullReview> = {}): PullReview => {
    const pull = pulls.at(-1)!
    const made: PullReview = {
      id: String(++state.review), author, bot: false, state: verdict, commit: read(pull.number).head, at: tick(), body, comments: [], ...over,
    }
    pull.reviews = [...pull.reviews, made]
    return made
  }
  const merge = (): void => {
    const pull = pulls.at(-1)!
    read(pull.number)
    git(origin, 'merge', '-q', '--no-ff', '-m', 'merge', pull.branch)
    Object.assign(pull, { state: 'merged', closedAt: tick() })
  }
  /** What the next cycle plans. */
  const cycle = (on: Candidate = item()) =>
    planCycle({ ...deps, tracker: { ...tracker, directed: async () => (on.holders.includes(LABEL) ? [on] : []) } as Tracker } as never, role(), {
      identity: 'igor-bot', triage: (async () => ({ results: [], failures: [], costUsd: 0, costUnreported: 0 })) as unknown as Triage,
    })
  const file = (branch: string, name: string): string | undefined => {
    try {
      return git(origin, 'show', `${branch}:${name}`)
    } catch {
      return undefined
    }
  }
  const message = (ref: string): string => git(origin, 'log', '-1', '--format=%B', ref)
  return {
    edit: host.edit, origin, pulls, log, posts, spoken, replies, rows, sessions, state, deps, run, review, merge, cycle, file, message, tick,
    pull: () => read(pulls.at(-1)!.number),
  }
}

const ITEM = { from: 'item' } as const
const PULL = { from: 'pull-request' } as const
const specify: Session = ({ cwd }) => (write(cwd, CHANGE), 'Specified the export.')
const build: Session = ({ cwd }) => (write(cwd, { ...DONE, 'src/a.ts': 'export\n' }), YES)

/** A world whose specification is open and approved by ann. */
async function approved(base: Record<string, string> = {}) {
  const w = world(base)
  expect((await w.run(ITEM, { work: specify })).outcome).toBe('produced')
  w.review('ann', 'approved', 'Mind the decimals.')
  return w
}

describe('a first run', () => {
  // @scenario two-phase-workflow: The title and body say what the pull request is
  // @scenario two-phase-workflow: Each review request follows a read
  it('opens a specification, and asks for a review last', async () => {
    const w = world()
    const r = await w.run(ITEM, { work: ({ cwd }) => (write(cwd, { ...CHANGE, 'src/b.ts': 'code\n' }), 'Specified it. Fixes #999') })
    expect([r.outcome, r.reason]).toEqual(['produced', 'opened https://x/71'])
    const pull = w.pull()
    expect([pull.title, pull.draft, pull.branch]).toEqual(['SPEC: Export invoices', false, 'igor/frontend/31-export-invoices'])
    expect(pull.body).toMatch(/^<!-- igor:phase-one -->\n\*\*This is a specification only\.\*\*[^]*\n\nAnswers #31\n/)
    expect(pull.body).toContain('were dropped: ` src/b.ts `')
    expect(pull.body).toContain('re #999')
    expect(pull.body).not.toMatch(/closes #31|fixes #/i)
    expect([...pull.paths].sort()).toEqual(Object.keys(CHANGE).sort())
    expect(w.message(pull.branch)).toMatch(/^SPEC: Export invoices\n\nSpec-check: ✓ .*read by a fresh subagent: export;.*\nIgor-Phase: one$/)
    expect(w.log).toEqual(['claim', 'open', 'ask rev', 'release'])
    expect([pull.commits[0]!.own, r.costUsd, r.execution?.artifact?.ref]).toEqual([true, 2, '#71'])
    expect(pull.body).not.toMatch(/No consistency read covers|changes no code/)
    expect(w.posts.join()).not.toContain('pushed its work')
  })

  // @scenario two-phase-workflow: A closing keyword in the item's title is taken out
  // @scenario two-phase-workflow: A role that may open only drafts
  it('is a draft where the role may open no more, and its title closes nothing', async () => {
    const w = world()
    await w.run(ITEM, { work: specify }, { item: item({ title: 'Fixes #12 for good' }), role: role({ allow: ['draft-pr'] }) })
    expect([w.pull().draft, w.pull().title]).toEqual([true, 'SPEC: re #12 for good'])
    expect(w.message(w.pull().branch)).not.toMatch(/fixes/i)
    expect(w.log).toContain('ask rev')
  })

  // @scenario two-phase-workflow: An older branch of the item is left alone
  it('takes a free branch name', async () => {
    const w = world()
    git(w.origin, 'branch', 'igor/frontend/31-export-invoices')
    await w.run(ITEM, { work: specify })
    expect(w.pull().branch).toBe('igor/frontend/31-export-invoices-2')
    expect(git(w.origin, 'rev-parse', 'igor/frontend/31-export-invoices')).toBe(git(w.origin, 'rev-parse', 'main'))
  })

  // @scenario two-phase-workflow: A worker that wrote only code publishes nothing
  it('hands the item off where its worker wrote no change', async () => {
    const w = world()
    const r = await w.run(ITEM, { work: ({ cwd }) => (write(cwd, { 'src/b.ts': 'code\n' }), 'I built it instead.') })
    expect([r.outcome, r.handoff, r.execution?.outcome, w.pulls.length]).toEqual(['handed-off', 'nothing-to-do', 'nothing-to-do', 0])
    expect(w.posts.at(-1)).toContain('` src/b.ts `')
    expect(w.posts.at(-1)).toContain('I built it instead')
    expect(w.state.failures).toBe(0)
  })

  it('is handed off where its worker left a specification file that cannot be read', async () => {
    const w = world()
    const r = await w.run(ITEM, { work: (input) => (specify(input), chmodSync(join(input.cwd, `${X}/tasks.md`), 0), 'done') })
    expect([r.outcome, r.handoff, w.pulls.length]).toEqual(['handed-off', 'failure', 0])
    expect(w.posts.at(-1)).toContain(`its worker left paths that cannot be read: \` ${X}/tasks.md \``)
  })

  // @scenario two-phase-workflow: An error the fix round left stops the run
  it('is handed off deferred where the script still reports an error', async () => {
    const w = world()
    const r = await w.run(ITEM, { work: ({ cwd }) => (write(cwd, { ...CHANGE, [`${X}/proposal.md`]: 'ERROR\n' }), 'done') })
    expect([r.outcome, r.handoff, r.execution?.outcome, r.cures, w.pulls.length]).toEqual(['handed-off', 'failure', 'failed', [], 0])
    expect(w.posts.at(-1)).toContain(`[fake] ${X}/proposal.md:1: says ERROR`)
  })

  // @scenario two-phase-workflow: A finding that only a person can decide becomes a question
  // @scenario two-phase-workflow: A stranger's pull request is left out
  it('counts the questions that its fix round left, and how many pull requests were not compared', async () => {
    const w = world()
    w.state.others.leftOut = 1
    await w.run(ITEM, {
      work: specify, fix: ({ cwd }) => (write(cwd, { [`${X}/design.md`]: '## Open Questions\n\n- Which format?\n' }), 'Asked one.\nFindings fixed: 1'),
      reads: [`${finding('fixes #12 @alice')}\n${CLEAN}`],
    })
    expect(w.sessions.map((s) => s.reader !== undefined)).toEqual([false, true, false])
    const link = `https://host.invalid/${git(w.origin, 'rev-parse', w.pull().branch)}/${X}/design.md`
    expect(w.pull().body).toContain(`\n\` export \` has [1 open question](${link}).\n`)
    expect(w.pull().body).toContain('\nAsked one.\n\n')
    expect(w.pull().body).not.toMatch(/fixes #12|@alice|Findings fixed|Which format/)
    expect(w.pull().body).toContain('1 open pull request from forks was not compared')
  })
})

describe('the sessions of a run', () => {
  // @scenario two-phase-workflow: The read knows nothing of the role
  // @scenario two-phase-workflow: A read on another seat goes on
  it('give a read neither the role nor its lore, and record each session with its seat', async () => {
    const w = world()
    const gates = ['two', 'three']
    const r = await w.run(ITEM, {
      work: specify, lore: 'LESSON', budget: { seat: 'one', exhausted: () => false, reason: '' } as unknown as Gate,
      gate: async () => ({ seat: gates.shift(), exhausted: () => false, reason: '' }) as unknown as Gate,
    })
    const [worker, read] = w.sessions
    expect(worker!.system).toContain('LESSON')
    expect(`${read!.system}${read!.prompt}`).not.toMatch(/LESSON|Write tests first|frontend/)
    expect(w.rows.map((r) => [r.seat, r.execution.outcome, r.execution.costUsd])).toEqual([['one', 'produced', 1], ['two', 'produced', 1]])
    // The log keeps one row for each id, so no session shares one with another or with the run.
    expect(new Set([r.run, ...w.rows.map((row) => row.run)]).size).toBe(3)
    expect(w.rows[0]!.execution.transcript).toContain('Specified the export.')
  })

  // @scenario two-phase-workflow: A long run is ended at the one ceiling
  it('share one time limit', async () => {
    const w = world()
    const now = vi.spyOn(Date, 'now')
    try {
      const r = await w.run(ITEM, {
        work: (input) => {
          const started = Date.now()
          now.mockImplementation(() => started + 5 * 3_600_000)
          return specify(input)
        },
      })
      expect(r.outcome).toBe('produced')
      const [worker, read] = w.sessions
      expect(worker!.limits.ceilingMs).toBeGreaterThan(5.9 * 3_600_000)
      expect(read!.limits.ceilingMs).toBeLessThan(3_600_000)
    } finally {
      now.mockRestore()
    }
  })

  it('are ended, and the run fails, once that limit has passed', async () => {
    const w = world()
    const now = vi.spyOn(Date, 'now')
    try {
      const r = await w.run(ITEM, {
        work: (input) => {
          const started = Date.now()
          now.mockImplementation(() => started + 7 * 3_600_000)
          return specify(input)
        },
      })
      expect([r.outcome, w.sessions.length, w.pulls.length, w.state.failures]).toEqual(['refused', 1, 0, 1])
    } finally {
      now.mockRestore()
    }
  })
})

describe('a run that cannot finish', () => {
  const spent = { seat: 'one', exhausted: () => true, reason: 'spent' } as unknown as Gate

  // @scenario two-phase-workflow: A read that gets no seat ends the run
  // @scenario two-phase-workflow: A read that never fits goes to a person
  it('counts as failed where its read gets no seat, and the third goes to a person', async () => {
    const w = world()
    for (const [n, outcome, kind] of [[1, 'handed-off', 'budget'], [2, 'handed-off', 'budget'], [3, 'handed-off', 'failure']] as const) {
      const r = await w.run(ITEM, { work: specify, gate: async () => spent })
      expect([r.outcome, r.handoff, w.state.failures, w.pulls.length]).toEqual([outcome, kind, n, 0])
    }
    expect(w.posts[1]).toContain('the budget on seat `one` is used up')
    expect(w.posts.at(-1)).toContain('It has failed 3 times in a row')
    expect(w.log.filter((l) => l === 'release')).toHaveLength(3)
  })

  // @scenario two-phase-workflow: A budget spent before the worker does not count
  it('does not count where the budget refuses its worker, or ends it', async () => {
    const w = world()
    const r = await w.run(ITEM, { work: specify, budget: spent })
    expect([r.outcome, r.handoff, w.sessions.length]).toEqual(['handed-off', 'budget', 0])
    const cut = await w.run(ITEM, { work: () => ({ is_error: true, result: 'usage limit reached', api_error_status: 429 }) })
    expect([cut.outcome, cut.handoff, w.state.failures]).toEqual(['handed-off', 'budget', 0])
  })

  const denied = (said: string): WorkerOutput => ({
    result: said, total_cost_usd: 1, is_error: false, permission_denials: [{ tool_name: 'Bash', tool_input: { command: 'npm install' } }],
  }) as unknown as WorkerOutput

  it('counts as failed though its worker was refused a command that did not end it', async () => {
    const w = world()
    for (const n of [1, 2, 3]) {
      const r = await w.run(ITEM, { work: (input) => (specify(input), denied('done')), gate: async () => spent })
      expect([w.state.failures, r.handoff]).toEqual([n, n < 3 ? 'budget' : 'failure'])
    }
  })

  it('waits for a person where the script finds errors, and for the setting where its worker lacked a command', async () => {
    const w = world()
    const wrong = await w.run(ITEM, { work: ({ cwd }) => (write(cwd, { ...CHANGE, [`${X}/proposal.md`]: 'ERROR\n' }), denied('done')) })
    expect([wrong.handoff, wrong.cures]).toEqual(['failure', []])
    const idle = await w.run(ITEM, { work: () => denied('I could not install it.') })
    expect([idle.handoff, idle.cures]).toEqual(['failure', ['role:frontend:commands']])
  })

  it('asks the gate as a run under way, and lets only its worker say that a condition has cleared', async () => {
    const w = world()
    const asked: unknown[] = []
    await w.run(ITEM, {
      work: specify, fix: () => denied('fixed'), reads: [`${finding('two rules conflict')}\n${CLEAN}`],
      gate: async (running) => (asked.push(running), { seat: 'one', exhausted: () => false, reason: '' }) as unknown as Gate,
    })
    expect(asked).toEqual([true, true])
    expect(w.rows.map((row) => [row.execution.kind, row.execution.cures])).toEqual([
      ['worker', undefined], ['later', undefined], ['later', ['role:frontend:commands']],
    ])
  })

  it('hands back what it came to where its claim cannot be read at the end', async () => {
    const w = world()
    const verify = w.deps.tracker.verifyClaim
    let broken = false
    w.deps.tracker.verifyClaim = async (...args) => {
      if (broken) throw new Error('bad gateway')
      return verify(...args)
    }
    const r = await w.run(ITEM, { work: () => ((broken = true), 'Nothing to do.') })
    expect([r.outcome, r.handoff]).toEqual(['handed-off', 'nothing-to-do'])
  })

  it('counts the time that the gate takes', async () => {
    const w = world()
    const now = vi.spyOn(Date, 'now')
    let started = 0
    try {
      await w.run(ITEM, {
        work: (input) => {
          started = Date.now()
          now.mockImplementation(() => started)
          return specify(input)
        },
        gate: async () => {
          now.mockImplementation(() => started + 3_600_000)
          return { exhausted: () => false, reason: '' } as unknown as Gate
        },
      })
      expect(w.sessions[1]!.limits.ceilingMs).toBeLessThanOrEqual(5 * 3_600_000)
    } finally {
      now.mockRestore()
    }
  })

  it('takes no probe for a session that its time limit keeps from starting', async () => {
    const w = world()
    const now = vi.spyOn(Date, 'now')
    const probed: string[] = []
    try {
      await w.run(ITEM, {
        work: (input) => {
          const started = Date.now()
          now.mockImplementation(() => started + 7 * 3_600_000)
          return specify(input)
        },
        gate: async () => ({ seat: 'one', exhausted: () => false, reason: '', probes: ['k'] }) as unknown as Gate,
        probe: async (_keys, outcome) => void probed.push(outcome),
      })
      expect(probed).toEqual([])
    } finally {
      now.mockRestore()
    }
  })

  it('fails where a session ends with an error, even if it left files', async () => {
    const w = world()
    const r = await w.run(ITEM, { work: (input) => (specify(input), { is_error: true, result: 'crashed' }) })
    expect([r.outcome, w.state.failures, w.pulls.length, r.costUsd]).toEqual(['refused', 1, 0, undefined])
    expect(w.posts.at(-1)).toContain('It will try again next cycle')
    expect([w.rows.map((x) => x.execution.outcome), w.state.worked]).toEqual([['failed'], [true]])
    expect(w.rows[0]!.execution.limitEnvelope).toBeUndefined()
  })

  it('shows the error that ended it as code, which cannot pass for a mark of its own', async () => {
    const w = world()
    await w.run(ITEM, { work: specify, reads: [`Note: @alice fixes #12 ${HANDED_BACK_MARKER}`] })
    expect(w.posts.at(-1)).toMatch(/```text\n[^`]*Note: @alice fixes #12 &lt;!-- igor:handed-back -->\n```\n\nIt will try again next cycle\./)
    expect(w.posts.at(-1)).not.toContain(HANDED_BACK_MARKER)
  })

  it('keeps its handoff within what a comment may hold, whatever its worker printed', async () => {
    const w = world()
    const failed = await w.run(ITEM, {
      work: () => {
        throw new ExecutionError('`x'.repeat(40_000))
      },
    })
    expect([failed.spoke, w.posts.at(-1)!.length < 10_000]).toEqual([true, true])
    await w.run(ITEM, { work: () => `Nothing. ${HANDED_BACK_MARKER} ${'y'.repeat(80_000)}` })
    expect([w.posts.at(-1)!.length < 60_000, w.posts.at(-1)!.includes(HANDED_BACK_MARKER)]).toEqual([true, false])
  })

  it("puts a worker's words after the paths it names, as code, so that no backtick in them takes in a path", async () => {
    const w = world()
    await w.run(ITEM, { work: ({ cwd }) => (write(cwd, { 'packages/@alice/b.ts': 'x\n' }), `No change: ${'why '.repeat(97)}\`packages/export.ts\` has it.`) })
    expect(w.posts.at(-1)).toMatch(/dropped: ` packages\/@alice\/b\.ts `\./)
    expect(w.posts.at(-1)).toMatch(/\n```text\nNo change: [^]*\n```$/)
  })

  it('does not count where the code host gives no answer, or a credential is refused', async () => {
    const w = world()
    w.state.broken = (call) => call === 'open'
    const mute = await w.run(ITEM, { work: specify })
    expect([mute.outcome, mute.surfaceFailed, w.state.failures]).toEqual(['refused', true, 0])
    const r = await w.run(ITEM, {
      work: () => {
        throw new ExecutionError('no login', undefined, 'seat:one:token')
      },
    })
    expect([r.outcome, r.cures, w.state.failures]).toEqual(['refused', ['seat:one:token'], 0])
  })

  it('counts an error from before its first session, as one that started no worker', async () => {
    const w = world()
    w.deps.twoPhase.url = '/nowhere'
    const r = await w.run(ITEM, { work: specify })
    expect([r.outcome, w.sessions.length, w.state.worked]).toEqual(['refused', 0, [false]])
  })

  it('counts a worker whose program cannot be started as one that never started', async () => {
    const w = world()
    await w.run(ITEM, {
      work: () => {
        throw Object.assign(new Error('spawn claude ENOENT'), { syscall: 'spawn claude' })
      },
    })
    expect([w.state.worked, w.rows.map((row) => row.execution.workerless)]).toEqual([[false], [true]])
  })

  it('answers a stop or a loss that it learns of only after a session failed or got no seat', async () => {
    for (const status of ['stopped', 'lost'] as const) {
      const gone = (w: ReturnType<typeof world>) => void (w.state.claim = { status, by: 'igor:api' })
      const refused = world()
      const r = await refused.run(ITEM, {
        work: (input) => (gone(refused), specify(input)),
        gate: async () => ({ exhausted: () => true, reason: 'spent', seat: 'one' }) as unknown as Gate,
      })
      const broken = world()
      const s = await broken.run(ITEM, { work: () => (gone(broken), { is_error: true, result: 'x' }) })
      expect([r.outcome, refused.state.failures, s.outcome, broken.state.failures]).toEqual([status, 0, status, 0])
    }
  })

  it('starts no further session once a stop is seen while one runs', async () => {
    const w = world()
    const r = await w.run(ITEM, {
      checkpointMs: 0,
      work: async (input) => {
        w.state.claim = { status: 'stopped', by: 'bob' }
        input.onEvent?.({ type: 'assistant', message: { content: [] } } as never)
        await new Promise((next) => setImmediate(next))
        return specify(input)
      },
    })
    expect([r.outcome, w.sessions.length]).toEqual(['stopped', 1])
  })

  // @scenario two-phase-workflow: A first run that lost its claim opens no pull request
  it('says that it published nothing where its claim is lost', async () => {
    const w = world()
    const r = await w.run(ITEM, { work: specify, reads: [() => ((w.state.claim = { status: 'lost', by: 'igor:api' }), CLEAN)] })
    expect([r.outcome, w.pulls.length, w.state.failures]).toEqual(['lost', 0, 0])
    expect(w.posts.at(-1)).toBe('**frontend** lost this to igor:api while it worked, so it published nothing.')
  })

  it('answers a stop with its receipt, and publishes nothing', async () => {
    const w = world()
    const r = await w.run(ITEM, { work: specify, reads: [() => ((w.state.claim = { status: 'stopped', by: 'bob' }), CLEAN)] })
    expect([r.outcome, w.pulls.length]).toEqual(['stopped', 0])
    // `leavesRow` is false only for a run that wrote no row. After one, `serve` writes that the run's probe
    // ended without an outcome, and that row would also end a probe that another Igor has taken since.
    expect([w.rows.length, leavesRow(r)]).toEqual([2, true])
  })

  it('answers a stop, or says that its claim was lost, where there was nothing to publish', async () => {
    const w = world()
    const stop = await w.run(ITEM, { work: () => ((w.state.claim = { status: 'stopped', by: 'bob' }), 'Nothing to do.') })
    expect([stop.outcome, stop.handoff, w.posts.at(-1)]).toEqual(['stopped', undefined, expect.stringContaining("stopped at bob's request")])
    w.state.claim = { status: 'held' }
    const loss = await w.run(ITEM, { work: () => ((w.state.claim = { status: 'lost', by: 'igor:api' }), 'Nothing to do.') })
    expect([loss.outcome, w.posts.at(-1)]).toEqual(['lost', expect.stringContaining('lost this to igor:api')])
  })
})

describe('phase two', () => {
  // @scenario two-phase-workflow: The implementation lands on the specification's pull request
  // @scenario two-phase-workflow: A finished change is archived in its pull request
  // @scenario two-phase-workflow: Phase two's pull request describes the code and closes the issue
  // @scenario two-phase-workflow: A phase two's last steps
  // @scenario two-phase-workflow: Phase two asks the person whose approval started it
  it('builds on the same branch, archives the change, and closes the issue', async () => {
    const w = await approved()
    const plan = await w.cycle()
    expect(plan.toContinue.map((c) => [c.reason, c.start])).toEqual([['https://x/71: phase-two', PULL]])
    w.log.length = 0
    const r = await w.run(PULL, { work: build })
    expect([r.outcome, r.reason, w.pulls.length]).toEqual(['produced', 'phase-two of https://x/71', 1])
    expect(w.sessions.at(-2)!.prompt).toContain('Mind the decimals.')
    const pull = w.pull()
    expect([pull.title, w.file(pull.branch, 'src/a.ts')]).toEqual(['Export invoices', 'export'])
    expect(w.file(pull.branch, 'openspec/specs/export/spec.md')).toContain('SHALL export')
    expect(w.file(pull.branch, `${X}/proposal.md`)).toBeUndefined()
    expect(pull.body).toContain('Built the export.')
    expect(pull.body).toContain('Closes #31')
    expect(pull.body).not.toMatch(/specification only|Answers #31/)
    expect(w.message(pull.branch)).toMatch(/\nIgor-Phase: two$/)
    expect(w.posts.at(-1)).toContain('pushed its work to [#71](https://x/71)')
    expect(w.log).toEqual(['claim', 'edit', 'ask rev', 'ask ann', 'release'])
    expect((await w.cycle()).toContinue).toEqual([])
  })

  // @scenario two-phase-workflow: An unfinished build leaves the issue open
  // @scenario two-phase-workflow: An unfinished task is counted for a person
  // @scenario two-phase-workflow: A revision that finishes the change closes the issue
  // @scenario two-phase-workflow: A revision of the implementation
  it('leaves the issue open while a task is left, and a revision that finishes it closes it', async () => {
    const w = await approved()
    await w.run(PULL, { work: ({ cwd }) => (write(cwd, { 'src/a.ts': 'half\n' }), 'Half. Fixes #31\n\nRequirements met: yes') })
    expect(w.pull().body).toContain('because ` export ` has work left: [1 of 1 task is unfinished](https://host.invalid/')
    expect(w.pull().body).not.toMatch(/(closes|fixes) #31/i)

    w.review('ann', 'changes-requested', 'Finish it.', { comments: [{ path: 'src/a.ts', line: 1, body: 'Half only.' }] as never })
    expect((await w.cycle()).toContinue[0]!.reason).toBe('https://x/71: revision')
    w.log.length = 0
    await w.run(PULL, { work: build })
    expect(w.sessions.at(-2)!.prompt).toMatch(/Finish it\.[^]*Half only\./)
    expect(w.pull().body).toContain('Closes #31')
    expect(w.pull().body).not.toContain('leaves #31 open')
    expect(w.log).toEqual(['claim', 'edit', 'reply', 'ask rev', 'ask ann', 'release'])
    expect(w.replies[0]).toMatch(/^[0-9a-f]{40} answers @ann \[this change request\]\(https:\/\/x\/71#pullrequestreview-2\)\.\n\nBuilt/)
    expect((await w.cycle()).toContinue).toEqual([])
  })

  it('leaves the issue open where its worker says that a requirement is not met, and quotes that', async () => {
    const w = await approved()
    await w.run(PULL, { work: (input) => (build(input), 'Built.\n\nRequirements met: no: the header row is missing') })
    expect(w.pull().body).toContain('has work left: its worker said that a requirement is not met.')
    expect(w.pull().body).toMatch(/Of the requirements, the worker said:\n\n```text\n.*the header row is missing/)
  })

  it('starts nothing on a branch that moved before its worker had a tree', async () => {
    const w = await approved()
    const provision = w.deps.trees.provision
    w.deps.trees.provision = async (...args) => {
      git(w.origin, 'checkout', '-q', w.pull().branch)
      commit(w.origin, { 'src/a.ts': 'theirs\n' })
      git(w.origin, 'checkout', '-q', 'main')
      return provision(...args)
    }
    const r = await w.run(PULL, { work: build })
    expect([r.outcome, r.reason, w.sessions.length]).toEqual(['refused', 'https://x/71 changed just now', 2])
  })

  // @scenario two-phase-workflow: A phase two that implements nothing publishes nothing
  it('is handed off where its worker built nothing, and links the pull request', async () => {
    const w = await approved()
    const r = await w.run(PULL, { work: ({ cwd }) => (write(cwd, DONE), 'Nothing to build.\n\nRequirements met: no: the API needs a key') })
    expect([r.outcome, r.handoff, w.pull().title]).toEqual(['handed-off', 'nothing-to-do', 'SPEC: Export invoices'])
    expect(w.posts.at(-1)).toMatch(/https:\/\/x\/71[^]*Nothing to build[^]*the API needs a key/)
  })

  // @scenario two-phase-workflow: A pull request merged during a run gets no commit
  it('pushes nothing onto a pull request that was merged while it worked', async () => {
    const w = await approved()
    const head = w.pull().head
    const r = await w.run(PULL, { work: (input) => (w.merge(), build(input)) })
    expect([r.outcome, w.state.failures, git(w.origin, 'rev-parse', w.pull().branch)]).toEqual(['refused', 0, head])
    expect(w.posts.at(-1)).toContain('https://x/71 was merged while it worked, so it published nothing')
  })

  // @scenario two-phase-workflow: A process that dies before the push leaves the approval standing
  it('leaves nothing behind where its process dies while the worker runs', async () => {
    const w = await approved()
    const before = w.pull().head
    w.log.length = 0
    // The session never ends, so the cycle below sees what a dead process would have left.
    await new Promise<void>((begun) => void w.run(PULL, { work: () => (begun(), new Promise<string>(() => undefined)) }))
    expect([w.pull().head, w.log]).toEqual([before, ['claim']])
    expect((await w.cycle()).toContinue.map((c) => c.reason)).toEqual(['https://x/71: phase-two'])
  })

  // @scenario two-phase-workflow: An approval outlives a lost claim
  it('leaves the pull request as it was where its claim is lost', async () => {
    const w = await approved()
    const before = { ...w.pull() }
    await w.run(PULL, { work: (input) => ((w.state.claim = { status: 'lost' }), build(input)) })
    expect([w.pull().head, w.pull().title]).toEqual([before.head, before.title])
    expect((await w.cycle()).toContinue[0]!.reason).toBe('https://x/71: phase-two')
  })

  // @scenario two-phase-workflow: A person's label outlasts phase two
  it("leaves a person's label standing", async () => {
    const w = await approved()
    w.state.setting = { self: false, by: 'adam', at: w.tick() }
    w.log.length = 0
    const held = item({ labels: [LABEL], holders: [LABEL] })
    const r = await w.run(PULL, { work: build }, { item: held })
    expect([r.outcome, r.candidate.labels]).toEqual(['produced', [LABEL]])
    expect(w.log).not.toContain('release')
  })

  it("returns the item without the Igor's own leftover label, once that is taken off", async () => {
    const w = await approved()
    w.state.setting = { self: true, by: 'igor-bot', at: w.tick() }
    const r = await w.run(PULL, { work: () => 'Nothing to build.' }, { item: item({ labels: [LABEL], holders: [LABEL] }) })
    expect([r.handoff, w.log.at(-1), r.candidate.labels, r.candidate.holders]).toEqual(['nothing-to-do', 'release', [], []])
  })

  it('claims nothing more where the pull request is due no run after all', async () => {
    const w = await approved()
    w.pulls[0]!.reviews = []
    const r = await w.run(PULL, { work: build })
    expect([r.outcome, r.reason, w.sessions.length, r.execution]).toEqual(['refused', 'nothing is left to do on https://x/71', 2, undefined])
    expect(w.log.at(-1)).toBe('release')
  })

  it('stands, and is corrected by the next cycle, where its edit gets no answer', async () => {
    const w = await approved()
    w.deps.twoPhase.pulls.edit = async () => {
      throw new GhError('gh: no (HTTP 422)', 422)
    }
    const edit = w.edit
    const r = await w.run(PULL, { work: build })
    expect([r.outcome, r.execution?.artifact?.ref, w.state.failures]).toEqual(['refused', '#71', 0])
    expect(w.posts.at(-1)).toContain('What it published stands')
    w.deps.twoPhase.pulls.edit = edit
    await w.cycle()
    expect(w.pull().title).toBe('Export invoices')
    expect(w.pull().body).toContain('**This pull request holds an implementation.**')
    expect(w.pull().requests.map((q) => q.reviewer)).toEqual(['rev', 'ann'])
  })
})

describe('a revision', () => {
  // @scenario two-phase-workflow: A revision of a specification
  // @scenario two-phase-workflow: A revised specification still says it is one
  // @scenario two-phase-workflow: An approver whose approval a revision ended is asked again
  it('of a specification carries no code, and asks everybody again', async () => {
    const w = await approved()
    w.state.writers.push('bob')
    const request = w.review('bob', 'changes-requested', 'Name the format, and build it.')
    w.state.writers.push('eve')
    w.log.length = 0
    // Eve reviews while the worker runs, and her approval ends with this revision too.
    await w.run(PULL, { work: ({ cwd }) => (w.review('eve', 'approved'), write(cwd, { [`${X}/proposal.md`]: '# CSV\n', 'src/a.ts': 'x\n' }), 'Named it. <!-- igor:reply stale 3 -->') })
    expect(w.replies[0]).not.toContain('<!-- igor:reply')
    expect([w.pull().title, w.file(w.pull().branch, 'src/a.ts')]).toEqual(['SPEC: Export invoices', 'a'])
    expect(w.pull().body).toMatch(/^<!-- igor:phase-one -->\n\*\*This is a specification only/)
    expect(w.message(w.pull().branch)).toMatch(new RegExp(`\\nIgor-Answers: ${request.id}\\nIgor-Phase: one$`))
    expect(w.log).toEqual(['claim', 'edit', 'reply', 'ask rev', 'ask ann', 'ask bob', 'ask eve', 'release'])
  })

  // @scenario two-phase-workflow: A person's commit during a run is not overwritten
  // @scenario two-phase-workflow: An item whose branch keeps moving goes to a person
  it('pushes nothing where a person pushed meanwhile, and the third time the item goes to a person', async () => {
    const w = await approved()
    w.review('ann', 'changes-requested', 'Once more.')
    for (const n of [1, 2, 3]) {
      const r = await w.run(PULL, {
        work: ({ cwd }) => {
          git(w.origin, 'checkout', '-q', w.pull().branch)
          commit(w.origin, { [`${X}/note.md`]: `${n}\n` }, `person ${n}`)
          git(w.origin, 'checkout', '-q', 'main')
          write(cwd, { [`${X}/proposal.md`]: '# CSV\n' })
          return 'done'
        },
      })
      expect([r.outcome, w.state.failures, w.message(w.pull().branch)]).toEqual([n < 3 ? 'refused' : 'handed-off', n, `person ${n}`])
      expect(w.posts.at(-1)).toContain('changed while it worked, so it published nothing')
    }
  })

  // @scenario two-phase-workflow: A revision that changes nothing is handed off
  it('is handed off where it changes nothing', async () => {
    const w = await approved()
    w.review('ann', 'changes-requested', 'Why so?')
    const r = await w.run(PULL, { work: () => 'It is right as it is.' })
    expect([r.outcome, r.handoff]).toEqual(['handed-off', 'nothing-to-do'])
    expect(w.posts.at(-1)).toMatch(/https:\/\/x\/71[^]*It is right as it is/)
  })
})

describe('a catch-up', () => {
  const conflicting = async () => {
    const w = await approved()
    git(w.origin, 'checkout', '-q', 'main')
    commit(w.origin, { [`${X}/proposal.md`]: '# Theirs\n', 'src/c.ts': 'c\n' }, 'base moves')
    return w
  }

  // @scenario two-phase-workflow: A catch-up keeps the description
  // @scenario two-phase-workflow: A catch-up's stray edit is dropped
  it('resolves the conflict, and keeps the title and description', async () => {
    const w = await conflicting()
    w.pulls[0]!.title = 'SPEC: My title'
    w.pulls[0]!.body = w.pulls[0]!.body.replace('Specified the export.', 'In my words.')
    expect((await w.cycle()).toContinue[0]!.reason).toBe('https://x/71: catch-up')
    await w.run(PULL, {
      work: ({ cwd }) => (write(cwd, { [`${X}/proposal.md`]: '# Both\n', 'src/c.ts': 'stray\n' }), 'Kept both.'),
      reads: [`${finding('unclear')}\n${CLEAN}`],
      fix: ({ cwd }) => (write(cwd, { [`${X}/design.md`]: '## Open Questions\n\n- Which format?\n' }), 'Asked one.'),
    })
    const pull = w.pull()
    expect([pull.title, pull.mergeable, w.file(pull.branch, 'src/c.ts')]).toEqual(['SPEC: My title', 'clean', 'c'])
    expect(w.file(pull.branch, `${X}/proposal.md`)).toBe('# Both')
    expect(pull.body).toContain('In my words.')
    expect(pull.body).toContain('` export ` has [1 open question](')
    expect(w.replies).toEqual([])
  })

  // @scenario two-phase-workflow: A clean merge of the base is no two-phase run
  it('is the code host\'s merge where that is clean, with no claim and no session', async () => {
    const w = await approved()
    const asked: unknown[] = []
    w.deps.codeHost = { name: 'github', catchUp: async (r: unknown) => (asked.push(r), { outcome: 'merged', sha: 'm1' }) } as never
    w.log.length = 0
    const inFlight = {
      kind: 'pull-request', ref: '#71', url: 'https://x/71', draft: false, author: 'igor-bot', mergeable: 'conflicting',
      branch: w.pull().branch, base: 'main',
    } as const
    const r = await w.run(PULL, {}, { item: item({ inFlight }) })
    expect([r.outcome, asked.length, w.log, w.sessions.length]).toEqual(['caught-up', 1, [], 2])
  })

  it('publishes a merge that git finds clean with no worker', async () => {
    const w = await approved()
    git(w.origin, 'checkout', '-q', 'main')
    const moved = commit(w.origin, { 'src/c.ts': 'c\n' })
    const read = w.deps.twoPhase.pulls.read
    w.deps.twoPhase.pulls.read = async (p) => ({ ...(await read(p)), mergeable: 'conflicting' })
    const r = await w.run(PULL)
    expect([r.outcome, w.sessions.slice(2).filter((s) => s.reader === undefined)]).toEqual(['produced', []])
    expect(w.pull().commits.at(-1)!.parents[1]).toBe(moved)
  })

  it('hands off a conflict that its worker left unresolved', async () => {
    const w = await conflicting()
    const r = await w.run(PULL, { work: () => 'I could not decide.' })
    expect([r.outcome, r.handoff]).toEqual(['handed-off', 'failure'])
    expect(w.posts.at(-1)).toContain(`a conflict with main is not resolved in \` ${X}/proposal.md \``)
  })

  // @scenario two-phase-workflow: A catch-up keeps the description
  it('still says that the description is of the specification, where phase two died before it wrote its own', async () => {
    const w = await approved()
    const edit = w.edit
    w.deps.twoPhase.pulls.edit = async () => { throw new GhError('gh: no (HTTP 422)', 422) }
    await w.run(PULL, { work: build })
    w.deps.twoPhase.pulls.edit = edit
    await w.cycle()
    const said = '**This pull request holds an implementation.**'
    expect(w.pull().body).toContain(said)
    git(w.origin, 'checkout', '-q', 'main')
    commit(w.origin, { 'src/a.ts': 'theirs\n' })
    await w.run(PULL, { work: ({ cwd }) => (write(cwd, { 'src/a.ts': 'both\n' }), 'Kept both.') })
    expect(w.pull().body).toContain(said)
  })

  // @scenario two-phase-workflow: A conflict in somebody's code goes to a person
  it('hands a conflict in code to a person at phase one', async () => {
    const w = await approved()
    git(w.origin, 'checkout', '-q', w.pull().branch)
    const head = commit(w.origin, { 'src/a.ts': 'mine\n' })
    git(w.origin, 'checkout', '-q', 'main')
    commit(w.origin, { 'src/a.ts': 'theirs\n' })
    const r = await w.run(PULL)
    expect([r.outcome, r.handoff, w.pull().head, w.sessions.length]).toEqual(['handed-off', 'failure', head, 2])
    expect(w.posts.at(-1)).toContain('` src/a.ts `')
  })
})

describe('a hand-over after a merge', () => {
  const label = (w: Awaited<ReturnType<typeof approved>>): TwoPhaseStart => ({ from: 'merge', by: 'label', at: w.tick() })

  // @scenario two-phase-workflow: A merged specification is built
  it('builds the merged change on a new pull request', async () => {
    const w = await approved()
    w.merge()
    const r = await w.run(label(w), { work: build })
    expect([r.outcome, w.pulls.length, w.pull().title, w.pull().branch]).toEqual([
      'produced', 2, 'Export invoices', 'igor/frontend/31-export-invoices-2',
    ])
    expect(w.pull().body).toContain('Closes #31')
    expect(w.pull().requests.map((q) => q.reviewer)).toEqual(['rev', 'ann'])
    expect(w.pull().body).not.toContain('changes no code')
  })

  // @scenario two-phase-workflow: An unfinished change goes on
  it('goes on with an implementation that merged unfinished', async () => {
    const w = await approved()
    await w.run(PULL, { work: ({ cwd }) => (write(cwd, { 'src/a.ts': 'half\n' }), YES) })
    w.merge()
    await w.run(label(w), { work: build })
    expect(w.sessions.at(-2)!.prompt).toContain('` openspec/changes/export `')
    expect([w.pulls.length, w.file(w.pull().branch, 'src/a.ts')]).toEqual([2, 'export'])
    expect(w.pull().body).toContain('Closes #31')
  })

  // @scenario two-phase-workflow: The last task needs no code
  it('publishes a tick and the archive alone, and says that it changes no code', async () => {
    const w = await approved()
    w.merge()
    await w.run(label(w), { work: ({ cwd }) => (write(cwd, DONE), YES) })
    expect(w.pull().body).toContain('This pull request changes no code. It ticks [1 task](https://host.invalid/')
    expect(w.pull().body).toContain('-export/tasks.md) of ` export `. It archives ` export `.')
  })

  it('goes on saying that it changes no code, after a revision and after a catch-up', async () => {
    const tasks = (first: string, more = '') => ({ [`${X}/tasks.md`]: `- [${first}] 1.1 Build it${more}\n- [ ] 1.2 Check\n` })
    const says = (files: Record<string, string | null>): Session => ({ cwd }) => (write(cwd, files), 'Done.\n\nRequirements met: yes')
    const w = world()
    await w.run(ITEM, { work: ({ cwd }) => (write(cwd, { ...CHANGE, ...tasks(' ') }), 'Specified.') })
    w.merge()
    await w.run({ from: 'merge', by: 'label', at: w.tick() }, { work: says(tasks('x')) })
    const bodies = [w.pull().body]
    w.review('ann', 'changes-requested', 'Say why.')
    await w.run(PULL, { work: says({ [`${X}/proposal.md`]: '# Export, why\n' }) })
    bodies.push(w.pull().body)
    git(w.origin, 'checkout', '-q', 'main')
    commit(w.origin, tasks(' ', ' all'))
    expect((await w.run(PULL, { work: says(tasks('x', ' all')) })).reason).toContain('catch-up')
    bodies.push(w.pull().body)
    // Code that one revision adds and the next takes out again, and an edit of a spec in force.
    for (const files of [{ 'src/b.ts': 'b\n' }, { 'src/b.ts': null, 'openspec/specs/other/spec.md': '# Other\n' }]) {
      w.review('ann', 'changes-requested', 'Another way.')
      await w.run(PULL, { work: says(files) })
      bodies.push(w.pull().body)
    }
    expect(bodies.map((body) => body.includes('This pull request changes no code.'))).toEqual([true, true, true, false, true])
  })

  /**
   * Somebody removes the merged change from the base before the item is handed over again.
   * @scenario two-phase-workflow: A change taken off the base is not built
   */
  it('asks for a specification again where the base no longer holds the change', async () => {
    const w = await approved()
    w.merge()
    commit(w.origin, { [X]: null }, 'dropped')
    await w.run(label(w), { work: specify })
    expect([w.pull().title, w.message(w.pull().branch).split('\n').at(-1)]).toEqual(['SPEC: Export invoices', 'Igor-Phase: one'])
  })

  it('starts nothing where the hand-over is older than the close, and nothing of its own accord', async () => {
    const w = await approved()
    const early = label(w)
    w.merge()
    const count = w.sessions.length
    const same: TwoPhaseStart = { from: 'merge', by: 'label', at: w.pulls[0]!.closedAt! }
    for (const start of [early, same, ITEM]) expect((await w.run(start, { work: build })).outcome).toBe('refused')
    expect([w.sessions.length, w.pulls.length]).toEqual([count, 1])
  })

  it('names a change that it put back, in the body and in a handoff', async () => {
    const w = await approved()
    w.merge()
    w.state.setting = { self: false, by: 'adam', at: w.tick() }
    const away = X.replace('changes/', 'changes/archive/2026-12-31-')
    const archived = (cwd: string, text: string) => write(cwd, {
      [X]: null, ...Object.fromEntries(Object.entries(CHANGE).map(([path, was]) => [path.replace(X, away), was])),
      'openspec/specs/export/spec.md': text,
    })
    const r = await w.run(label(w), { work: ({ cwd }) => (archived(cwd, 'merged\n'), 'Done.') })
    expect([r.outcome, w.pulls.length]).toEqual(['handed-off', 1])
    const back = 'The worker archived or deleted ` export `, which was put back. These specs are again what they were before the worker started: ` openspec/specs/export/spec.md `.'
    expect(w.posts.at(-1)).toContain(back)
    await w.run(label(w), { work: (input) => (archived(input.cwd, 'merged\n'), write(input.cwd, { 'src/export.ts': 'x\n' }), 'Done.') })
    expect([w.pulls.length, w.pull().body.includes(back)]).toEqual([2, true])
  })

  // @scenario two-phase-workflow: An unfinished build leaves the issue open
  it('leaves the issue open where the base gave the change another name', async () => {
    const renamed = 'openspec/changes/export-invoices'
    const list = '- [ ] 1.1 Build it\n- [ ] 1.2 Test it\n- [ ] 1.3 Document it\n'
    const w = world({ 'src/c.ts': 'c\n' })
    await w.run(ITEM, { work: ({ cwd }) => (write(cwd, { ...CHANGE, [`${X}/tasks.md`]: list }), 'Specified.') })
    w.merge()
    await w.run(label(w), { work: ({ cwd }) => (write(cwd, { [`${X}/tasks.md`]: list.replace('[ ]', '[x]'), 'src/c.ts': 'ours\n' }), 'Half.\n\nRequirements met: no: tests are left') })
    git(w.origin, 'checkout', '-q', 'main')
    git(w.origin, 'mv', X, renamed)
    commit(w.origin, { 'src/c.ts': 'theirs\n' }, 'rename the change')
    await w.run(PULL, { work: ({ cwd }) => (write(cwd, { 'src/c.ts': 'both\n' }), 'Kept both.\n\nRequirements met: no: tests are left') })
    expect(w.pull().body).toContain('` export-invoices ` has work left: [2 of 3 tasks are unfinished](')
    expect(w.pull().body).not.toContain('Closes #31')
  })

  it('gives the reason of a failed archive, however long it is', async () => {
    const w = await approved()
    w.merge()
    w.state.setting = { self: false, by: 'adam', at: w.tick() }
    commit(w.origin, { ...DONE, [`${X}/specs/export/spec.md`]: `${DELTA}${'ERROR\n'.repeat(400)}` })
    await w.run(label(w), { work: () => `${'why '.repeat(97)}\`packages/export.ts\` has it.\n\n${YES}` })
    expect(w.posts.at(-1)).toMatch(/Its pull request is https:[^`]*`igor:frontend`[^`]*```text\nwhy /)
    expect(w.posts.at(-1)).toMatch(/Archiving ` export ` failed: ` .*says ERROR/)
  })

  // @scenario two-phase-workflow: A build that neither ticks nor archives is handed off
  it('ends with its handoff, which gives the failure of the archive', async () => {
    const w = await approved()
    w.merge()
    w.state.setting = { self: false, by: 'adam', at: w.tick() }
    commit(w.origin, { ...DONE, [`${X}/proposal.md`]: 'REFUSE\n' })
    const r = await w.run(label(w), { work: ({ cwd }) => (write(cwd, { [`${X}/specs/export/spec.md`]: `${DELTA}More.\n` }), YES) })
    expect([r.outcome, r.handoff, w.pulls.length]).toEqual(['handed-off', 'nothing-to-do', 1])
    expect(w.posts.at(-1)).toContain('export cannot be archived')
    expect(w.posts.at(-1)).toContain(HANDED_BACK_MARKER)
  })
})

describe('igor run --claim', () => {
  it('names what it starts, or why it starts nothing', async () => {
    const w = world()
    expect(await startNamed(w.deps, role(), item())).toEqual({ start: ITEM })
    await w.run(ITEM, { work: specify })
    expect((await startNamed(w.deps, role(), item())).refusal).toBe('work already in flight: https://x/71')
    const canPush = w.deps.twoPhase.pulls.canPush
    w.deps.twoPhase.pulls.canPush = async () => {
      throw new Error('no answer')
    }
    w.review('eve', 'approved')
    expect((await startNamed(w.deps, role(), item())).refusal).toMatch(/^work already in flight: https:\/\/x\/71; .*eve.*no answer/)
    w.deps.twoPhase.pulls.canPush = canPush
    w.review('ann', 'approved')
    expect(await startNamed(w.deps, role({ lane: { labels: { includes: [['ui']] } } as never }), item({ assignees: ['carol'] }))).toEqual({ start: PULL })
    expect((await startNamed(w.deps, role(), item({ holders: ['igor:api'] }))).refusal).toBe('held by igor:api')
    w.merge()
    expect((await startNamed(w.deps, role(), item())).start).toMatchObject({ from: 'merge', by: 'named' })
  })
})
