import type { Artifact, ArtifactRequest, Attempt, Candidate, CodeHost, Comment, Edit, HolderSetting, Tracker } from '../src/adapter.js'
import type { Gate } from '../src/budget.js'
import { CLAIM_MARKER } from '../src/claiming.js'
import type { Thread } from '../src/comments.js'
import { deferralOf, noteHandoff, shouldDefer } from '../src/deferred.js'
import type { WorkerInput } from '../src/execute.js'
import { githubPeople } from '../src/github-people.js'
import { type CycleDeps, type CycleReport, type ItemRun, type RunOptions, planCycle, runItem } from '../src/loop.js'
import type { Role } from '../src/role.js'
import { serve } from '../src/serve.js'
import { isStop } from '../src/signals.js'
import type { triageBatch } from '../src/triage.js'
import type { ChangedFile, TreeProvider, WorkingTree } from '../src/worktree.js'
import { tempDir } from './tmp.js'

/** Each Igor posts as the bot of an App of its own. */
export const botOf = (role: string): string => `igor-${role}[bot]`

export const roleNamed = (name: string, over: Partial<Role> = {}): Role => ({
  name, reviewers: [], allow: ['comment', 'draft-pr'], commands: [], instructions: [], settleSeconds: 0,
  cooldownMinutes: 60, pollMinutes: 10, lane: {}, sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue' }], ...over,
}) as unknown as Role

export const BACKEND = roleNamed('backend')
export const ME = botOf('backend')

export interface Issue {
  repo: string
  number: number
  title: string
  body: string
  state: 'open' | 'closed'
  labels: string[]
  assignees: string[]
  comments: Comment[]
  edits: Edit[]
  pulls: (Attempt & { createdAt: string })[]
  createdAt: string
  updatedAt: string
  /** Whether the query of the role's source returns it. */
  queried: boolean
}

/** Who acts, where it matters. `wren` can write to every repository, and `guest` to none. */
export interface Who { login?: string; bot?: true }
export const WRITER: Who = { login: 'wren' }
export const GUEST: Who = { login: 'guest' }

/**
 * A fake GitHub, and the cycles that Igors run against it. The state branch is not part of it.
 * Whatever is posted or changed takes a second, so that no two things share a time.
 */
export class GitHub {
  issues: Issue[] = []
  /** Reads and writes that fail while they are named here. */
  fails = new Set<'comments' | 'edits' | 'access' | 'waiting' | 'post' | 'who' | 'answer to a new pull request'>()
  /** The numbers of the pull requests that no longer merge into their base. */
  conflicting = new Set<number>()
  /** Runs once, right after the next search for waiting items has returned what it found. */
  afterSearch: (() => void) | undefined
  /** Runs once, as the next post is about to be made. */
  beforePost: (() => Promise<void>) | undefined
  /** Runs once, while the next triage call is at work. */
  duringTriage: (() => void) | undefined
  /** Runs once, while the next worker is at work. */
  duringWork: (() => void) | undefined
  /** What triage answers. A throw is a call that failed. */
  judge = (): 'proceed' | 'skip' => 'proceed'
  /** Whether a worker changes a file, so that its run opens a pull request, or finds nothing to do. */
  works = true
  triaged: { native: string; thread: Thread }[] = []
  workers: WorkerInput[] = []
  requests: Record<string, number> = {}
  private made = 0

  now(): string {
    return `${new Date(Date.now()).toISOString().slice(0, 19)}Z`
  }

  /** Moves the clock forward by a second and returns the new time. A test must have faked `Date`. */
  stamp(): string {
    this.sleep(1 / 60)
    return this.now()
  }

  sleep: (minutes: number) => void

  constructor(sleep: (minutes: number) => void) {
    this.sleep = sleep
  }

  issue(over: Partial<Issue> = {}): Issue {
    const at = this.stamp()
    this.made += 1
    const made: Issue = {
      repo: 'o/r', number: this.made, title: 'A bug', body: 'It breaks.', state: 'open', labels: [], assignees: [],
      comments: [], edits: [], pulls: [], createdAt: at, updatedAt: at, queried: true, ...over,
    }
    this.issues.push(made)
    return made
  }

  say(issue: Issue, body: string, who: Who = WRITER): Comment {
    const at = this.stamp()
    this.made += 1
    const said: Comment = {
      author: who.login ?? '', at, body, link: `https://github.com/${issue.repo}/issues/${issue.number}#issuecomment-${this.made}`, accounts: {}, ...(who.bot === true ? { bot: true as const } : {}),
    }
    issue.comments.push(said)
    issue.updatedAt = at
    return said
  }

  /** Puts `name` in the links of the issue's comments, as GitHub does once the repository is renamed. `issue.repo` keeps the old name. */
  rename(issue: Issue, name: string): void {
    for (const c of issue.comments) c.link = c.link!.replace(`/${issue.repo}/`, `/${name}/`)
  }

  private edited(issue: Issue, who: Who, over: Partial<Edit> = {}): void {
    const at = this.stamp()
    issue.edits.push({ at, ...who, ...over })
    issue.updatedAt = at
  }

  rewrite(issue: Issue, who: Who = WRITER): void {
    issue.body += ' Again.'
    this.edited(issue, who)
  }

  label(issue: Issue, label = 'igor:backend', who: Who = GUEST): void {
    if (issue.labels.includes(label)) return
    issue.labels = [...issue.labels, label]
    this.edited(issue, who, { label, added: true })
  }

  unlabel(issue: Issue, label = 'igor:backend', who: Who = GUEST): void {
    if (!issue.labels.includes(label)) return
    issue.labels = issue.labels.filter((l) => l !== label)
    this.edited(issue, who, { label, added: false })
  }

  /** Removes the label and adds it again, which hands the item over anew. */
  relabel(issue: Issue, who: Who = GUEST): void {
    this.unlabel(issue, 'igor:backend', who)
    this.label(issue, 'igor:backend', who)
  }

  /** Opens a pull request that refers to the issue, and leaves the issue's `updatedAt` as it was. */
  pull(issue: Issue, over: Partial<Attempt> = {}): Attempt {
    const createdAt = this.stamp()
    this.made += 1
    const number = this.made
    const made = {
      ref: `#${number}`, number, url: `https://example.test/${issue.repo}/pull/${number}`, author: ME,
      branch: `igor/backend/${issue.number}-a-bug`, state: 'open' as const, createdAt, ...over,
    }
    issue.pulls.push(made)
    return made
  }

  close(pull: Attempt): void {
    pull.state = 'closed'
    pull.closedAt = this.stamp()
  }

  merge(pull: Attempt): void {
    pull.state = 'merged'
    pull.closedAt = this.stamp()
  }

  reopen(pull: Attempt): void {
    pull.state = 'open'
    delete pull.closedAt
    this.stamp()
  }

  /** An issue the Igor ran on, whose pull request was then closed without being merged. */
  closed(over: Partial<Issue> = {}, by = 'backend'): { issue: Issue; pull: Attempt } {
    const issue = this.issue(over)
    this.say(issue, `**${by}** claims this.\n\n${CLAIM_MARKER}`, { login: botOf(by), bot: true })
    const pull = this.pull(issue, { author: botOf(by), branch: `igor/${by}/${issue.number}-a-bug` })
    this.close(pull)
    return { issue, pull }
  }

  candidate(issue: Issue): Candidate {
    const open = issue.pulls.find((p) => p.state === 'open')
    return structuredClone({
      id: `github:${issue.repo}#${issue.number}`, tracker: 'github', repo: issue.repo, native: String(issue.number), title: issue.title,
      body: issue.body, author: 'guest', url: `https://example.test/${issue.repo}/issues/${issue.number}`, state: issue.state,
      labels: issue.labels, assignees: issue.assignees, holders: issue.labels.filter((l) => l.startsWith('igor:')), paths: [],
      createdAt: issue.createdAt, updatedAt: issue.updatedAt, ageDays: 0, idleDays: 0, attempts: issue.pulls,
      ...(open === undefined
        ? {}
        : { inFlight: { kind: 'pull-request' as const, ref: open.ref, url: open.url, draft: true, createdAt: open.createdAt, author: open.author, mergeable: (this.conflicting.has(open.number) ? 'conflicting' : 'clean') as never, branch: open.branch, base: 'main' } }),
    })
  }

  private find(c: Candidate): Issue {
    return this.issues.find((i) => i.repo.toLowerCase() === c.repo.toLowerCase() && String(i.number) === c.native)!
  }

  private asked(request: string, ...failing: string[]): void {
    this.requests[request] = (this.requests[request] ?? 0) + 1
    for (const f of failing) if ((this.fails as Set<string>).has(f)) throw new Error(`HTTP 502 (${f})`)
  }

  deps(role: Role = BACKEND): CycleDeps {
    const [self, holder]: [Who, string] = [{ login: botOf(role.name), bot: true }, `igor:${role.name}`]
    const tracker = {
      name: 'github', nativeHolderField: true, people: githubPeople, holderField: { holds: 'list', distinctFromAssignee: true }, holder,
      identity: async () => self.login!,
      search: async (source: { repo: string }) => {
        this.asked('search')
        return this.issues.filter((i) => i.queried && i.state === 'open' && i.repo === source.repo).map((i) => this.candidate(i))
      },
      directed: async (repo: string) => {
        this.asked('search')
        return this.issues.filter((i) => i.state === 'open' && i.repo === repo && i.labels.includes(holder)).map((i) => this.candidate(i))
      },
      commented: async () => {
        this.asked('search', 'waiting')
        const found = this.issues
          .filter((i) => i.state === 'open' && i.comments.some((c) => c.author === self.login))
          .map((i) => this.candidate(i))
        this.once('afterSearch')
        return found
      },
      read: async (c: Candidate) => { this.asked('read'); return this.candidate(this.find(c)) },
      holderSetBy: async (c: Candidate): Promise<HolderSetting | undefined> => {
        this.asked('events', 'who')
        const last = this.find(c).edits.filter((e) => e.label === holder).at(-1)
        if (last?.added !== true) return undefined
        return { self: last.login === self.login, by: last.login!, at: last.at, ...(last.bot === true ? { bot: true } : {}) }
      },
      commentsSince: async (c: Candidate, since: string) => {
        this.asked('comments', 'comments')
        return this.find(c).comments.filter((x) => !(Date.parse(x.at) < Date.parse(since)))
      },
      editsSince: async (c: Candidate, since: string) => {
        this.asked('edits', 'edits')
        return this.find(c).edits.filter((x) => !(Date.parse(x.at) < Date.parse(since)))
      },
      // A bot can have write access, and answers nothing all the same.
      mayWrite: async (_repo: string, login: string) => { this.asked('access', 'access'); return login !== GUEST.login },
      claim: async (c: Candidate) => { this.label(this.find(c), holder, self); return true },
      verifyClaim: async (c: Candidate, _as: string, since: string) => {
        const issue = this.find(c)
        const stop = issue.comments.find((x) => x.author !== self.login && Date.parse(x.at) >= Date.parse(since) && isStop(x.body, self.login!, x.accounts))
        if (stop !== undefined) return { status: 'stopped', by: stop.author, at: stop.at, reason: stop.body }
        const last = issue.edits.filter((e) => e.label === holder).at(-1)!
        return last.added === true ? { status: 'held' } : { status: 'stopped', by: last.login, at: last.at }
      },
      report: async (c: Candidate, body: string) => {
        const before = this.beforePost
        this.beforePost = undefined
        await before?.()
        this.asked('post', 'post')
        return this.say(this.find(c), body, self).link
      },
      release: async (c: Candidate) => { this.unlabel(this.find(c), holder, self); return true },
      findLinking: async () => undefined, createIssue: async () => '', linkage: (c: Candidate) => `Closes #${c.native}`,
    } as unknown as Tracker
    const codeHost = {
      name: 'github',
      produce: async (request: ArtifactRequest): Promise<Artifact> => {
        const number = /^igor\/[^/]+\/(\d+)-/.exec(request.branch)![1]
        const issue = this.issues.find((i) => i.repo.toLowerCase() === request.repo.toLowerCase() && String(i.number) === number)!
        const { ref, url } = this.pull(issue, { author: self.login!, branch: request.branch })
        this.asked('pull', 'answer to a new pull request')
        return { kind: 'pull-request', ref, url }
      },
    } as unknown as CodeHost
    const trees: TreeProvider = {
      name: 'fake',
      provision: async () => ({
        path: tempDir('igor-world-'), outbox: tempDir('igor-world-out-'), repo: 'o/r', release: async () => {},
        changes: async (): Promise<ChangedFile[]> => (this.works ? [{ path: 'a.ts', content: 'x', kind: 'modified' }] : []),
      }) as unknown as WorkingTree,
    }
    return { tracker, codeHost, trees, destination: 'o/lore' }
  }

  private once(hook: 'afterSearch' | 'duringTriage' | 'duringWork'): void {
    const run = this[hook]
    this[hook] = undefined
    run?.()
  }

  private readonly work = async (input: WorkerInput) => {
    this.workers.push(input)
    this.once('duringWork')
    return { result: 'I could not reproduce this.', total_cost_usd: 0 }
  }

  triage = async (candidates: readonly Candidate[], threads: ReadonlyMap<string, Thread> | undefined) => {
    const answer: Awaited<ReturnType<typeof triageBatch>> = { results: [], failures: [], costUsd: 0, costUnreported: 0 }
    this.once('duringTriage')
    for (const candidate of candidates) {
      this.triaged.push({ native: candidate.native, thread: threads!.get(candidate.id)! })
      try {
        answer.results.push({ candidate, verdict: { outcome: this.judge(), stage: 'model', reason: 'judged' } })
      } catch (error) {
        answer.failures.push({ candidate, error: error as Error })
      }
    }
    return answer
  }

  readonly gate = (seat: boolean) => async (): Promise<Gate> =>
    (seat ? { exhausted: () => false, seat: 's', reason: 'room' } : { exhausted: () => true, reason: 'no seat', blocked: 'spent' }) as Gate

  /** One cycle of `igor serve`, some minutes after whatever came before it. */
  async cycle(role: Role = BACKEND, { seat = true, sinceDays }: { seat?: boolean; sinceDays?: number } = {}): Promise<CycleReport> {
    this.sleep(5)
    let report: CycleReport | undefined
    const failed: Error[] = []
    await serve(this.deps(role), role, botOf(role.name), {
      gate: this.gate(seat), loreFor: () => '', sleep: async () => {}, triageModel: 'unused', maxCycles: 1,
      ...(sinceDays === undefined ? {} : { sinceDays }),
      triage: (candidates, _system, _model, _env, _run, threads) => this.triage(candidates, threads),
      onEvent: (e) => {
        if (e.kind === 'planned') report = e.report
        if (e.kind === 'cycle-failed') failed.push(e.error)
      },
      worker: (input) => this.work(input),
    })
    if (report === undefined) throw failed[0] ?? new Error('the cycle planned nothing')
    return report
  }

  /** What `igor run --plan` would do. */
  async plan(role: Role = BACKEND): Promise<CycleReport> {
    this.sleep(5)
    return planCycle(this.deps(role), role, {
      identity: botOf(role.name), preview: true, gate: this.gate(true),
      triage: (candidates, _system, _model, _env, _run, threads) => this.triage(candidates, threads),
    })
  }

  /** `igor run --claim`, from after its gate, which `budget` stands in for. */
  async named(issue: Issue, role: Role = BACKEND, budget?: RunOptions['budget'], spelled = issue.repo): Promise<ItemRun> {
    this.sleep(5)
    const deps = this.deps(role)
    const candidate = { ...this.candidate(issue), repo: spelled, id: `github:${spelled}#${issue.number}` }
    const run = await runItem(deps, candidate, role, botOf(role.name), {
      ...(budget === undefined ? {} : { budget }),
      named: true, handedOverAt: this.now(), worker: (input) => this.work(input), deferral: () => deferralOf(deps.destination, candidate),
    })
    if (shouldDefer(run.outcome, run.handoff, run.cures)) await noteHandoff(deps.destination, candidate, run.reason, run.handoffLink)
    return run
  }

  /** Every question about a close on the issue, whichever Igor asked. */
  questions(issue: Issue): Comment[] {
    return issue.comments.filter((c) => /<!-- igor:closed \S+ -->$/.test(c.body))
  }

  /** The claims that Igors posted to start new work on the issue. */
  claims(issue: Issue): Comment[] {
    return issue.comments.filter((c) => c.bot === true && c.body.includes(CLAIM_MARKER))
  }
}
