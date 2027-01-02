import type { Candidate, PullRequestHost, Tracker } from './adapter.js'
import type { Gate, TokenSource } from './budget.js'
import {
  branchFor, DEFAULT_LIMITS, ExecutionError, EXECUTION_MODEL, outOfCapacity, permits, structuralLimit, usageLimit, watchSession,
  workerSystemPrompt, type ExecuteOptions, type ExecutionResult, type WorkerInput, type WorkerOutput,
} from './execute.js'
import type { HandoffReason } from './handoff.js'
import { LoopTree, shown, type Author } from './loop-tree.js'
import type { TwoPhaseStart } from './loop.js'
import { historyOf, readOpen } from './own-pulls.js'
import { buildPrompt, catchUpPrompt, revisionPrompt, specificationPrompt } from './phase-prompts.js'
import {
  accessNeeded, decidersOf, itemChanges, onSpecificationPath, type DueRun, type OwnPull, type Phase, type PullReading,
} from './phases.js'
import {
  answerReply, buildHead, buildTitle, composeBody, describesSpecification, itemText, leftOpen, listed, notesOn, putBackNote, refreshBody, specHead, specTitle, unwrittenHead, withoutClosers,
} from './pull-text.js'
import { asCode, cut } from './quote.js'
import type { Role } from './role.js'
import { finishRun, openIn, StepError, type SpecOutcome, type SpecRun, type StepInput, type Work } from './spec-steps.js'
import { withTree, type GitToken, type TreeProvider, type WorkingTree } from './worktree.js'

/**
 * One run of a two-phase role, from the claim to the pull request. `own-pulls.ts` says which run an
 * open pull request is due, and `spec-steps.ts` turns a worker's files into commits.
 *
 * Nothing is published before the last model step has ended, and then everything at once. So a run that
 * ends early, by an error or by its process dying, leaves nothing behind, and a later cycle starts over.
 */

/** What a two-phase run needs that no other run does. */
export interface TwoPhaseTools {
  pulls: PullRequestHost
  /** Authenticates the loop's own clone and its push. */
  token: GitToken
  /** The App's account, by which the commits are known as this Igor's. */
  author: Author
  /** Where spec-check's script is installed. */
  script: string
  /** Where to clone from, for a test. */
  url?: string
}

export interface PhaseOptions extends ExecuteOptions {
  /** The gate that admitted the run. Its worker runs on the seat and the token that this names. */
  budget?: Pick<Gate, 'seat'> & { token?: TokenSource }
  /** Asked again before each later model step. Absent, no budget is enforced. */
  gate?: (running?: boolean) => Promise<Gate>
  probe?: (keys: readonly string[], outcome: 'taken' | 'void', item: string) => Promise<void>
  /** Records one model session as it ends. */
  invoked?: (execution: ExecutionResult, seat?: string) => Promise<void>
  /** Called once the work is on a pull request. */
  onPublished?: (pull: OwnPull, opened: boolean) => void
}

/** What a run spent and met, whatever became of it. */
export interface Spent {
  /** What its sessions reported, and undefined where none of them did. */
  costUsd?: number
  /** How many sessions it started or was refused. */
  sessions: number
  /** Whether any of them had a process. */
  started: boolean
  /**
   * Whether the run's worker finished. A spent budget then counts as a failed run, because each retry
   * pays for a whole worker.
   */
  worked: boolean
  /** The cure keys that its sessions met. */
  cures: Set<string>
  /**
   * Those of `cures` that name what ended the run. The key of a command that was refused to a session
   * that went on is not among them.
   */
  fault: Set<string>
}

/** The budget ended the run. */
export class BudgetEnd extends Error {
  constructor(readonly reason: Extract<HandoffReason, { kind: 'budget' }>) {
    super('the budget is spent')
  }
}

export type PhaseEnd =
  | { end: 'published'; pull: OwnPull; opened: boolean; reason: string }
  /** No run is due any more, or the pull request was closed or pushed to before this one began. */
  | { end: 'not-due'; why: string }
  /** A person has to look. */
  | { end: 'handed-back'; kind: 'failure' | 'nothing-to-do'; detail: string; said?: string; pull?: OwnPull }

/** What a run is to do, before a tree says which changes it starts from. */
interface Job {
  kind: 'first' | 'after-merge' | DueRun['kind']
  due?: DueRun
  /** The open pull request the run works on. */
  pull?: PullReading
  phase: Phase
  merged: readonly PullReading[]
}

/** Reads the item's pull requests and answers the run they call for, or why there is none. */
async function jobOf(host: PullRequestHost, role: Role, item: Candidate, start: TwoPhaseStart): Promise<Job | string> {
  const history = await historyOf(host, item)
  const { open, merged } = history
  if (start.from === 'pull-request') {
    if (open === undefined) return 'its pull request is no longer open'
    const work = await readOpen(host, role, item, history)
    if (work?.state.run === undefined) return `nothing is left to do on ${open.url}`
    const { run, phase } = work.state
    return { kind: run.kind, due: run, pull: work.pull, phase: run.kind === 'phase-two' ? 'two' : phase, merged }
  }
  if (open !== undefined) return `${open.url} is already open for it`
  if (start.from === 'item') {
    return merged.length > 0 ? 'its pull request merged, so only a new hand-over starts work on it' : { kind: 'first', phase: 'one', merged }
  }
  const late = start.by === 'named' || history.closedAt === undefined || Date.parse(start.at) > Date.parse(history.closedAt)
  return late ? { kind: 'after-merge', phase: 'two', merged } : 'its pull request closed after this was handed over'
}

/** Runs the item's due work and publishes it. It throws where the run cannot finish. */
export async function runPhase(
  deps: { tracker: Pick<Tracker, 'linkage' | 'reference'>; trees: TreeProvider; twoPhase: TwoPhaseTools },
  item: Candidate,
  role: Role,
  start: TwoPhaseStart,
  options: PhaseOptions,
  /** Filled as the run goes, so that a run that throws still tells it. */
  spent: Spent,
): Promise<PhaseEnd> {
  const { pulls, token, author, script, url } = deps.twoPhase
  // One deadline for every model step together. With one for each, a run could outlast the age at which
  // the sweep takes its tree for abandoned and removes it.
  const deadline = Date.now() + (options.limits?.ceilingMs ?? DEFAULT_LIMITS.ceilingMs)
  const job = await jobOf(pulls, role, item, start)
  if (typeof job === 'string') return { end: 'not-due', why: job }
  /** What the worker and the fix round said, for the record. */
  const said: string[] = []

  return withTree(deps.trees, item.repo, async (tree: WorkingTree) => {
    if (tree.head === undefined || tree.merge === undefined) throw new StepError(`the ${deps.trees.name} tree provider cannot do a two-phase run`)
    const from = await tree.head()
    if (job.pull !== undefined && from !== job.pull.head) return { end: 'not-due', why: `${job.pull.url} changed just now` }
    const merging = job.kind === 'catch-up' ? await tree.merge(job.pull!.base) : undefined
    const base = job.pull?.base ?? (await pulls.defaultBranch(item.repo))
    const loop = await LoopTree.open({ repo: item.repo, base, start: from, token, ...(url === undefined ? {} : { url }) })
    try {
      return await inTree(tree, loop, from, merging, base)
    } finally {
      await loop.release().catch(() => undefined)
    }
  }, job.pull?.branch)

  async function inTree(
    tree: WorkingTree,
    loop: LoopTree,
    from: string,
    merging: Awaited<ReturnType<NonNullable<WorkingTree['merge']>>> | undefined,
    base: string,
  ): Promise<PhaseEnd> {
    if (typeof job === 'string') throw new StepError(job)
    const { pull, due } = job
    const held = [...openIn(await loop.files(await loop.treeOf(from), 'openspec/changes'))]
    const changes = itemChanges([...(pull === undefined ? [] : [pull]), ...job.merged], held)
    // With nothing of the item's left on the base, a hand-over after a merge asks for a new specification.
    const first = job.kind === 'first' || (job.kind === 'after-merge' && changes.length === 0)
    const phase: Phase = first ? 'one' : job.phase
    const kind: SpecRun['kind'] = first ? 'first' : job.kind
    const text = itemText(deps.tracker, item)
    const newest = pull ?? job.merged[0]
    const handBack = (why: 'failure' | 'nothing-to-do', detail: string, said?: string | undefined): PhaseEnd => ({
      end: 'handed-back', kind: why, detail, ...(said === undefined ? {} : { said }), ...(newest === undefined ? {} : { pull: newest }),
    })

    const merge = merging === undefined ? undefined : { ...(await loop.merge(merging.broughtIn)), baseChanges: merging.baseChanges }
    const foreign = phase === 'one' ? (merge?.conflicts ?? []).filter(({ path }) => !onSpecificationPath(path)).map(shown) : []
    if (foreign.length > 0) {
      return handBack('failure', `the branch conflicts with ${base} outside the specification, in ${listed(foreign, asCode)}`)
    }

    const system = workerSystemPrompt(role, role.allow, options.lore ?? '')
    const before = await loop.snapshot(tree.path, merge?.tree ?? (await loop.treeOf(from)))
    const reference = phase === 'one' ? text.reference : text.linkage
    const prompt =
      due?.kind === 'catch-up'
        ? catchUpPrompt(item, phase, changes, { ref: `#${pull!.number}`, base }, tree.outbox, merge!.conflicts.map(shown), merge!.baseChanges)
        : due?.kind === 'revision'
          ? revisionPrompt(item, phase, changes, due.requests, reference)
          : first
            ? specificationPrompt(item, reference)
            : buildPrompt(item, changes, reference, due?.kind === 'phase-two' ? due.approval : undefined)

    let message: string | undefined
    // A merge that came out clean after all leaves a worker nothing to decide.
    if (merge === undefined || merge.conflicts.length > 0) {
      const output = await session(kind, { cwd: tree.path, outbox: tree.outbox, system, prompt }, 'worker')
      message = typeof output.result === 'string' ? output.result : ''
      spent.worked = true
    }

    const others = await pulls.othersOpen(item.repo, pull?.number)
    const title = phase === 'one' ? specTitle(item) : buildTitle(item)
    const run: SpecRun = {
      kind, phase, changes,
      answers: due?.kind === 'revision' ? due.requests.map((r) => r.id) : [],
      subject: withoutClosers(kind === 'catch-up' ? `Merge ${base} into ${pull!.branch}` : kind === 'revision' ? `Answer a review: ${title}` : title),
      author, script, others: others.pulls,
    }
    const work: Work = { directory: tree.path, outbox: tree.outbox, before, ...(message === undefined ? {} : { message }), ...(merge === undefined ? {} : { merge }) }
    const outcome = await finishRun(loop, run, work, (input: StepInput) =>
      input.step === 'read'
        ? session('consistency read', { cwd: input.cwd, system: input.system, prompt: input.prompt, reader: input.reader }, 'later')
        : session('fix round', { cwd: input.cwd, outbox: input.outbox, system, prompt: input.prompt }, 'later'),
    )
    if (outcome.kind === 'up-to-date') return { end: 'not-due', why: `${base} is already on the branch` }
    if (outcome.kind === 'stopped') {
      return handBack(...stoppedFor(outcome, base))
    }

    // Nothing was pushed until here, and from here nothing waits for a model.
    const status = (await options.claimStatus?.()) ?? 'held'
    if (status !== 'held') throw new StepError(`the claim was ${status} while it worked`)
    options.onPublish?.()
    const { facts, head } = outcome
    const link = (path: string): string => pulls.fileUrl(item.repo, head, path)
    const left = leftOpen(facts.open, link)
    const top = phase === 'one' ? specHead(role, text) : buildHead(role, text, left)
    const staysOpen = phase === 'one' || left.length > 0
    const noCode = phase === 'two' && !facts.changesCode
    const notes = notesOn(facts, others.leftOut, noCode, link)
    const clean = (words: string): string => (staysOpen ? withoutClosers(words) : words)
    // Make every text before the push: an error after it would leave a branch with no pull request.
    const body = composeBody(top, notes, facts.message, item, text, staysOpen, options.store)
    const warnings: string[] = []

    if (pull === undefined) {
      const branch = await pulls.freeBranch(item.repo, branchFor(role, item, options.branchPrefix))
      if ((await loop.push(branch, head, undefined)) === 'moved') throw new StepError(`somebody else made the branch ${branch} while it worked`)
      const opened = await pulls.open({ repo: item.repo, branch, title: clean(title), body, draft: !permits(role, 'pr') })
      options.onPublished?.(opened, true)
      await ask(opened, job.merged.flatMap(decidersOf), undefined, warnings)
      return { end: 'published', pull: opened, opened: true, reason: [`opened ${opened.url}`, ...warnings].join('; ') }
    }

    // Read again for whoever reviewed while the worker ran, who is then asked too.
    const seen = await pulls.read(pull).catch(() => pull)
    const now = await pulls.now(pull)
    if (now.state !== 'open') return { end: 'not-due', why: `${pull.url} was ${now.state} while it worked, so it published nothing` }
    const edit =
      kind === 'catch-up' ? { body: refreshBody(now.body, phase === 'two' && describesSpecification(now.body) ? unwrittenHead(role, text, left) : top, notes, staysOpen) } : { title: clean(title), body }
    const reply = due?.kind === 'revision' ? answerReply(pull, due.requests, head, facts.message, staysOpen) : undefined
    if (now.head !== from || (await loop.push(pull.branch, head, from)) === 'moved') {
      throw new StepError(`the branch of ${pull.url} changed while it worked, so it published nothing`)
    }
    options.onPublished?.(pull, false)
    await pulls.edit(pull, edit)
    if (reply !== undefined) {
      await pulls.comment(pull, reply).catch((error: unknown) => warnings.push(`could not reply to the review: ${why(error)}`))
    }
    await ask(pull, job.merged.flatMap(decidersOf), seen, warnings)
    return { end: 'published', pull, opened: false, reason: [`${kind} of ${pull.url}`, ...warnings].join('; ') }
  }

  /**
   * Runs one model session within the run's time, on the seat the gate names, and records it. It
   * throws where the session was refused, failed or was cut off.
   */
  async function session(
    name: string,
    input: Pick<WorkerInput, 'cwd' | 'outbox' | 'system' | 'prompt' | 'reader'>,
    kind: 'worker' | 'later',
  ): Promise<WorkerOutput> {
    if (deadline <= Date.now()) throw new StepError(`the time limit of a run passed before its ${name}`)
    let budget = options.budget
    // The gate admitted the run itself a moment ago, and with it the first session.
    if (spent.sessions++ > 0) {
      const gate = await options.gate?.(true)
      if (gate?.exhausted() === true) throw new BudgetEnd(budgetReason(gate))
      if (gate?.probes !== undefined && gate.probes.length > 0) await options.probe?.(gate.probes, 'taken', item.id)
      if (gate !== undefined) budget = gate
    }

    const watched = watchSession(role, {
      ...options,
      ...(budget?.seat === undefined ? {} : { seat: budget.seat }),
      ...(budget?.token === undefined ? {} : { seatToken: budget.token }),
    })
    let output: WorkerOutput | undefined
    let failure: unknown
    try {
      output = await watched.start({
        ...input, model: options.model ?? EXECUTION_MODEL,
        limits: { ...DEFAULT_LIMITS, ...options.limits, ceilingMs: Math.max(1, deadline - Date.now()) },
        ...(input.reader === undefined ? { allowedTools: role.commands.map((c) => `Bash(${c})`) } : {}),
      })
      if (output.is_error === true) failure = new StepError(`its ${name} ended with an error`)
    } catch (error) {
      failure = error
      if (error instanceof ExecutionError) {
        output = error.output
        if (error.cure !== undefined) watched.minted.add(error.cure)
      }
    }
    // A command that the sandbox refused a reader says nothing of the commands the role allows.
    const judged = input.reader === undefined || output === undefined ? output : { ...output, permission_denials: [] }
    const limit = usageLimit(output)
    const text = input.reader === undefined && typeof output?.result === 'string' ? output.result : ''
    if (text !== '') said.push(text)
    const record: ExecutionResult = {
      outcome: limit !== undefined ? 'budget' : failure !== undefined ? 'failed' : 'produced',
      changed: [], refusals: [],
      // The record of an item keeps one transcript, so a fix round's holds its worker's too.
      transcript: text === '' ? '' : said.join('\n\n---\n\n'),
      ...watched.spend(output),
      ...watched.trace(judged, failure === undefined),
      ...watched.evidence(failure === undefined ? undefined : output),
      ...watched.cured(),
      ...(output !== undefined && (limit !== undefined || (failure !== undefined && structuralLimit(output))) ? { limitEnvelope: output } : {}),
      ...(limit?.resetsAt === undefined ? {} : { resetsAt: limit.resetsAt }),
      reason: limit !== undefined ? outOfCapacity(limit.resetsAt) : failure === undefined ? `${name} ended` : `${name}: ${why(failure)}`,
    }
    if (record.costUsd !== undefined) spent.costUsd = (spent.costUsd ?? 0) + record.costUsd
    // Node sets `syscall` to `spawn …` on the error of a process that it could not start.
    if (failure instanceof Error && /^spawn/.test(String((failure as NodeJS.ErrnoException).syscall))) record.workerless = true
    if (record.workerless !== true) {
      spent.started = true
      record.kind = kind
    }
    const denied = new Set((record.denials ?? []).map((d) => d.cure))
    for (const cure of record.cures ?? []) {
      spent.cures.add(cure)
      if (failure !== undefined && !denied.has(cure)) spent.fault.add(cure)
    }
    await options.invoked?.(record, budget?.seat)
    if (watched.stopped()) throw new StepError('stopped while it worked')
    if (limit !== undefined) {
      throw new BudgetEnd({
        kind: 'budget',
        ...(budget?.seat === undefined ? {} : { seat: budget.seat }),
        ...(limit.resetsAt === undefined ? {} : { resetAt: limit.resetsAt }),
      })
    }
    if (failure !== undefined) throw failure
    return output ?? {}
  }

  /** Asks each person for a review. One whom the host refuses is asked again by the next cycle. */
  async function ask(pull: OwnPull, earlier: readonly string[], reviewed: PullReading | undefined, warnings: string[]): Promise<void> {
    const people = { reviewers: role.reviewers, earlierReviewers: earlier }
    for (const login of accessNeeded(reviewed ?? { reviews: [] }, people)) {
      try {
        if (await pulls.canPush(pull.repo, login)) await pulls.requestReview(pull, login)
      } catch (error) {
        warnings.push(`could not ask ${login} for a review: ${why(error)}`)
      }
    }
  }
}

const why = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** What a handoff says where the gate refuses a run. */
export const budgetReason = (gate: Omit<Gate, 'exhausted' | 'reason'>): Extract<HandoffReason, { kind: 'budget' }> => ({
  kind: 'budget',
  ...(gate.seat === undefined ? {} : { seat: gate.seat }),
  ...(gate.resetAt === undefined ? {} : { resetAt: gate.resetAt }),
  ...(gate.resetApproximate === true ? { resetApproximate: true } : {}),
  // Carried so the handoff can say which way there was no seat. Without it every route to "no seat"
  // reads as a spent budget, including the one where no seat's usage could be read at all (#49).
  ...(gate.blocked === undefined ? {} : { blocked: gate.blocked }),
  ...(gate.passedOver === undefined ? {} : { passedOver: gate.passedOver }),
})

/** What a person is told of a run whose work cannot be published. */
function stoppedFor(stop: Extract<SpecOutcome, { kind: 'stopped' }>, base: string): ['failure' | 'nothing-to-do', string, (string | undefined)?] {
  const list = (items: readonly string[]): string => listed(items, asCode, 10_000)
  const about = list(stop.about)
  const dropped = stop.dropped.length === 0 ? '' : ` What it changed elsewhere was dropped: ${list(stop.dropped)}.`
  const unread = stop.unreadable.length === 0 ? '' : ` These paths could not be read: ${list(stop.unreadable)}.`
  const back = putBackNote(stop.putBack).map((note) => ` ${note}`).join('')
  const failed = (stop.archive ?? []).map((c) => `${asCode(c.name)} failed: ${asCode(cut(c.detail, 1_000))}`)
  const archive = failed.length === 0 ? '' : ` Archiving ${listed(failed, (text) => text, 10_000)}.`
  const said = stop.message.trim() === '' ? undefined : stop.message
  switch (stop.why) {
    case 'unreadable':
      return ['failure', `its worker left paths that cannot be read: ${about}`]
    case 'no-change':
      return ['nothing-to-do', `its worker wrote no OpenSpec change.${back}${dropped}${unread}`, said]
    case 'nothing-to-publish':
      return ['nothing-to-do', `its worker changed nothing that can be published.${back}${dropped}${unread}${archive}`, said]
    case 'script-errors':
      return ['failure', `spec-check's script still finds errors in the change after a fix round: ${about}`]
    case 'still-conflicts':
      return ['failure', `a conflict with ${base} is not resolved in ${about}`]
    case 'undoes-base':
      return ['failure', `it undoes what ${base} did, without saying that it means to: ${about}`]
  }
}
