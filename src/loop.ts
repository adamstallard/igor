import type { Artifact, Candidate, ClaimVerdict, CodeHost, Comment, ReleaseHow, Tracker } from './adapter.js'
import type { Gate, SeatVerdict } from './budget.js'
import { recordObservation } from './capacity.js'
import { cureFor, describeCondition, type Condition } from './conditions.js'
import {
  checkpoint, CLAIM_MARKER, eligibleAfterStop, inFlightNotice, RECEIPT_MARKER, standDown, stillHeld, stopReceipt, STOPPED_MARKER, takeClaim,
  waitingMarker, waitingNotice,
  type ClaimOptions, type ClaimResult,
} from './claiming.js'
import {
  complete, denialsFrom, execute, headlessClaude, refusalPath, workerEnv, type ExecuteOptions, type ExecutionResult, type WorkerOutput,
} from './execute.js'
import { failureLine, failureOf, type CycleFailure } from './failure.js'
import { handOffFrom, type HandoffReason } from './handoff.js'
import type { Role } from './role.js'
import type { ChangedFile, TreeProvider } from './worktree.js'
import { appendRecord, writeState } from './state.js'
import {
  CARRIED_SHARE, discover, EMPTY_STATE, freshCandidates, loadDiscoveryState, MAX_CARRIED, settle,
  sourceKey, updateDiscoveryState, type ShedCandidate,
} from './discovery.js'
import { countStages, screen, staleOwnArtifact, universalSkip, type Holding } from './predicate.js'
import { isStop } from './signals.js'
import { fingerprint, loadDeferrals, stillDeferred, type DeferralState } from './deferred.js'
import { CallNotMadeError, systemPrompt, triageBatch, TRIAGE_MODEL, type TriageRefusal } from './triage.js'

/**
 * One claimed item, start to finish.
 *
 * The rule this exists to enforce: **an Igor never goes silent on something it claimed.** The
 * claim told other people to stand off, so every exit from here either produces an artifact,
 * posts a handoff, or posts a receipt. Releasing quietly is not among the outcomes.
 *
 * A failure is never retried in silence. Everyone has backed off a claimed item, so a quiet
 * retry loop leaves it with nothing happening and nothing said. Where a retry is cheap the item
 * is refused and tried again next cycle, with a handoff saying so; where it is not, the item is
 * handed off and waits for an answer.
 */

/**
 * Pulls the explanation out of a worker's report, which opens with a heading or a bare
 * statement and then elaborates. The first substantial paragraph is the answer; the rest is
 * detail the transcript keeps.
 */
export function declineReason(transcript: string, limit = 400): string {
  const cleaned = transcript
    .split('\n')
    .filter((l) => !/^\s*(#|\*\*Why:\*\*\s*$)/.test(l))
    .join('\n')
    .replace(/\*\*Why:\*\*\s*/i, '')
    .trim()
  if (cleaned === '') return 'it read this and found nothing it could usefully change'
  const paragraphs = cleaned.split(/\n\s*\n/).filter((p) => p.trim().length > 40)
  const first = (paragraphs[0] ?? cleaned).replace(/\s+/g, ' ').trim()
  if (first.length <= limit) return first
  const cut = first.slice(0, limit)
  const at = cut.lastIndexOf('. ')
  return at > limit / 2 ? cut.slice(0, at + 1) : `${cut.trimEnd()}…`
}

/**
 * What was left behind, for whoever took the item over. Deliberately makes no request: an Igor
 * that lost an item should not then appear in someone's review queue over it.
 */
export function handOverNote(role: Role, by: string | undefined, url: string): string {
  const who = by === undefined ? '' : ` ${by} has it now, and`
  return (
    `**${role.name}** was working this and has released it.${who} what exists so far is ${url}, ` +
    `left as a draft with no review requested. It is yours to keep, continue, or discard.`
  )
}

export interface ItemDeps {
  tracker: Tracker
  codeHost: CodeHost
  trees: TreeProvider
}

export type ItemOutcome =
  | 'produced'
  /** An artifact brought up to date by the code host alone — no worker, no model, no word. */
  | 'caught-up'
  | 'handed-off'
  | 'stopped'
  | 'lost'
  | 'refused'

export interface ItemRun {
  outcome: ItemOutcome
  candidate: Candidate
  reason: string
  execution?: ExecutionResult
  /** Undefined where the worker never reported one, which a killed run never does. */
  costUsd: number | undefined
  /**
   * Whether a message was left on the item. False is a bug on any outcome that took a claim,
   * because the claim told other people to stand off. A clean catch-up takes none and says
   * nothing on purpose, so there it is a state.
   */
  spoke: boolean
  /** Why it was handed back, where it was — a budget handoff says nothing about the item. */
  handoff?: HandoffReason['kind']
  /**
   * Every configuration of the Igor's own this run proved wrong, in the order the run met
   * them. A handoff carrying any is taken as the Igor's doing rather than the item's, so the
   * item is not suppressed over it — and all of them are kept, because a run can be refused
   * an action and denied a command at once, and each is a separate thing to fix.
   */
  cures: string[]
  /**
   * Set where a surface may have failed rather than the item: on every throw out of a claimed
   * run, which cannot tell the two apart. `serve` ends the cycle on the second consecutive one.
   * Without that, a tracker outage refuses and posts on every remaining item, two comments per
   * item per poll, indefinitely, which is enough volume to trip the rate limit that caused it.
   */
  surfaceFailed?: true
  /** Set where the claim was refused because the tracker gave no answer; see `ClaimResult`. */
  unanswered?: true
}

/**
 * Whether the discovery watermark may move past the item this run was for.
 *
 * The watermark is one timestamp per source, and discovery reconsiders only items updated after
 * it. It may move past this item unless the run was refused with nothing posted and the tracker
 * gave no answer (`unanswered`). Any other run either moved the item's `updatedAt`, so the next
 * cycle sees it anyway, or met a refusal the tracker answered, with a 4xx or by not recording the
 * claim. Every retry of that would meet the same refusal until the item or a permission changed,
 * and holding the mark below the item would triage every item updated after it again each cycle.
 *
 * A run `stoppedBy` refuses for a condition would pass too, so neither caller hands `runItem` a
 * gate carrying a condition: `serve` stops on `gate.exhausted()` and `igor run` on
 * `gate.condition` first, and the items left keep the mark below them as untaken.
 */
export const passesMark = (run: Pick<ItemRun, 'outcome' | 'spoke' | 'unanswered'>): boolean =>
  run.outcome !== 'refused' || run.spoke || run.unanswered !== true

export type Step = 'claiming' | 'settling' | 'working' | 'publishing' | 'completing'

export interface RunOptions extends ExecuteOptions {
  claim?: ClaimOptions
  /** Called as each stage begins. A worker can run for minutes; silence is not a status. */
  onStep?: (step: Step) => void
  /** Supplied by the budget layer once it exists; absent means budget is not being enforced. */
  budget?: {
    exhausted: () => boolean
    seat?: string
    token?: { tokenEnv?: string; tokenFile?: string; tokenCommand?: string }
    resetAt?: string
    resetApproximate?: boolean
    blocked?: SeatVerdict
    passedOver?: readonly { seat: string; verdict: SeatVerdict }[]
    /** The condition that stops this role, where one does. Nothing is claimed or requested. */
    condition?: Condition
  }
}

/**
 * Refuses an item outright where a condition stops the role, before any claim or host request.
 * Checked here as well as by each caller: a claim handed back on a condition posts a handoff
 * blaming the budget on an item that had nothing to do with it.
 */
function stoppedBy(candidate: Candidate, budget: RunOptions['budget']): ItemRun | undefined {
  if (budget?.condition === undefined) return undefined
  return {
    outcome: 'refused', candidate, reason: `stopped: ${describeCondition(budget.condition)}`,
    costUsd: 0, spoke: false, cures: [],
  }
}

export async function runItem(
  deps: ItemDeps,
  candidate: Candidate,
  role: Role,
  identity: string,
  options: RunOptions = {},
): Promise<ItemRun> {
  const { tracker } = deps
  const stopped = stoppedBy(candidate, options.budget)
  if (stopped !== undefined) return stopped

  const step = options.onStep ?? (() => {})
  step('claiming')
  const claim = await takeClaim(tracker, candidate, role, identity, {
    ...(options.claim ?? {}),
    ...(options.catchUp === undefined ? {} : { catchUp: true }),
    onSettle: () => step('settling'),
  })
  if (claim.outcome !== 'held') {
    // Nothing was claimed, someone else holds it, or the claim could not be finished. None owes
    // a handoff: on a lost claim somebody else is now visibly on it, and a stop gets a receipt
    // instead, because whoever issued it is presumably taking the work and composing a handoff
    // would only delay the release.
    //
    // **A refused claim is not necessarily a silent one.** `takeClaim` refuses where its claim
    // window threw. That path has already released the claim and, where the claim message may
    // have landed, withdrawn it on the item, so `spoke` carries what it said rather than false.
    //
    // The one reader of `spoke`, the run summary in `src/cli.ts`, skips `refused` and `lost`
    // runs, because both have released the claim. So any new `refused` path must release the
    // claim itself: one that ended still holding it would be silent, and nothing would report it.
    if (claim.outcome === 'stopped' && claim.verdict) {
      await tracker.report(candidate, stopReceipt(role, claim.verdict)).catch(() => undefined)
      // After the receipt, never before it. The receipt is what claims the release, and a
      // clause correcting it that stands above it answers nothing.
      if (claim.releaseStuck === true) {
        await tracker.report(candidate, stillHeld(role)).catch(() => undefined)
      }
      return { outcome: 'stopped', candidate, reason: claim.reason, costUsd: 0, spoke: true, cures: [] }
    }
    return {
      outcome: claim.outcome === 'lost' ? 'lost' : 'refused',
      candidate,
      reason: claim.reason,
      costUsd: 0,
      spoke: claim.spoke ?? false,
      cures: [],
      ...(claim.surfaceFailed === true ? { surfaceFailed: true as const } : {}),
      ...(claim.unanswered === true ? { unanswered: true as const } : {}),
    }
  }

  // **Everything from here runs with the claim held**, so this handler guards all of it.
  // Without it, a throw from provisioning a tree, from a checkpoint or from the release that ends
  // a finished run would leave the item claimed and announced, with only a cycle-level error
  // logged.
  //
  // The claim is given back as any other failure gives it back, by a handoff, which posts and
  // then releases. Whether the run is then reported as refused or handed off depends on what a
  // retry would cost: see the handler.
  //
  // **What the run reached is carried out with it.** A throw here does not always come before
  // the work. The last call of a successful run is the release of its claim, and a tracker that
  // fails it lands here with a draft already open. A handoff
  // composed without what the run reached would say "the work never started" beside that
  // draft, and link it nowhere.
  //
  // **`reached` says how far the run got, never whose fault the throw was.** `codeHost.produce`
  // runs inside `execute`, so an item's own `422` leaves `reached.result` empty, while the
  // tracker 503 above finds it full. Read as item versus surface, it gets both backwards.
  const reached: Reached = {}
  try {
    return await runClaimedItem(deps, candidate, role, identity, claim, options, reached)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    const ran = reached.result ?? standIn(reached, role, detail)
    // **Every return below spreads this**, so no exit can drop what the run spent: the ledger
    // records a run only where `execution` is present, and an exit that leaves it off loses a
    // paid worker from the budget.
    const ended = {
      candidate,
      // The result's own cost, even when it is undefined: a killed worker reports no cost, and
      // a zero would read as a run that was free.
      costUsd: ran === undefined ? 0 : ran.costUsd,
      ...(ran === undefined ? {} : { execution: ran }),
      cures: ran?.cures ?? [],
      surfaceFailed: true as const,
      reason: `${candidate.id} was claimed and the run could not finish: ${detail}`,
    }

    // **A stop or a loss the run already saw gets no failure handoff.** A stop gets its receipt,
    // since the graceful-handoff spec exempts a stop from a handoff. A loss gets silence, since
    // the item is now somebody else's. Both key on the verdict the run read, never on the
    // wording of a refusal.
    const verdict = reached.verdict
    if (verdict?.status === 'stopped' || verdict?.status === 'lost') {
      const clear = await standDown(tracker, candidate, identity, verdict)
      const artifact = reached.published?.artifact.url
      if (verdict.status === 'stopped') {
        await tracker.report(candidate, stopReceipt(role, verdict, artifact)).catch(() => undefined)
      } else if (artifact !== undefined) {
        await tracker.report(candidate, handOverNote(role, verdict.by, artifact)).catch(() => undefined)
      }
      // If the release did not take, say so in either case. A needless comment costs one
      // comment, but silence leaves the item held by this Igor with nobody told.
      if (!clear) await tracker.report(candidate, stillHeld(role)).catch(() => undefined)
      return {
        ...ended, outcome: verdict.status,
        spoke: verdict.status === 'stopped' || artifact !== undefined || !clear,
      }
    }

    // **What a retry would cost decides what happens next, not whose fault the throw was**,
    // which nothing here can tell. A retry is *dear* where it would spend the whole worker again
    // to reach the same failure: the worker ran and nothing was published. Then the item is
    // handed off and waits in the deferral record until someone other than the Igor replies to
    // it or the item is edited.
    //
    // Otherwise the item is refused and tried again next cycle. A retry is cheap in two cases:
    // - Before the worker ran, nothing has been spent.
    // - Once something is published, the in-flight rule keeps the item off the claim path anyway.
    //   Deferring it then would only stop a later cycle bringing that pull request up to date with
    //   its base (a catch-up).
    //
    // A run `execute` reported as refused reaches this handler only when something after it threw,
    // such as the release. It is never dear: a stop or a loss is handled above, and the only other
    // refusal is the role's action space. That refusal carries a cure key, so the handoff names
    // the setting to change and the item is not deferred.
    //
    // Decided before the handoff is composed, because the handoff says which way it went.
    const spent = reached.output !== undefined
    const published = reached.published !== undefined
    const retryIsDear = spent && !published && ran?.outcome !== 'refused'
    // A directed claim's handoff says how to hand the item over again instead, since the release
    // removes the label a person added; `handOffFrom` reads that off the claim.
    const next = retryIsDear ? {} : { next: published ? ('published' as const) : ('retry' as const) }
    const out = await handOffFrom(
      tracker, candidate, role, identity, claim, { kind: 'failure', detail, ...next }, ran,
    ).catch(() => ({ posted: false }))
    return {
      ...ended,
      outcome: retryIsDear ? 'handed-off' : 'refused',
      spoke: out.posted,
      ...(retryIsDear ? { handoff: 'failure' as const } : {}),
    }
  }
}

/**
 * What a run that threw before `execute` returned can still be shown to have done: the worker's
 * own report, what it left in the tree, and whatever the host accepted. Its outcome is always
 * `failed`, never `refused`, so the handler weighs the retry by whether the worker ran. It is
 * undefined where neither the worker nor the host was reached, so a run that never started
 * still says so.
 *
 * Carries the worker's denials for the record and its warning, and **no cures**: a cure cannot
 * clear the failure that brought the run here, and a handoff carrying one is not deferred, so
 * the worker would be paid again every cycle to meet the same failure.
 */
function standIn(reached: Reached, role: Role, detail: string): ExecutionResult | undefined {
  const { output, published, changed } = reached
  if (output === undefined && published === undefined) return undefined
  const cost = output?.total_cost_usd
  const denials = denialsFrom(output?.permission_denials, role.name)
  return {
    outcome: 'failed',
    changed: changed ?? [],
    refusals: [],
    transcript: typeof output?.result === 'string' ? output.result : '',
    costUsd: typeof cost === 'number' && Number.isFinite(cost) ? cost : undefined,
    ...(typeof output?.session_id === 'string' && output.session_id !== '' ? { session: output.session_id } : {}),
    ...(denials.length === 0 ? {} : { denials }),
    ...(published === undefined ? {} : { artifact: published.artifact, caughtUp: published.caughtUp }),
    // With no worker output, as after a clean merge, the run ran no command, so it is marked
    // `workerless` exactly as `execute` marks such a run: it observed no condition.
    ...(output === undefined ? { workerless: true as const } : {}),
    reason: detail,
  }
}

/**
 * How far a claimed run got, for the handler that meets a throw from it. Each field is recorded
 * where it happens rather than read off the result afterwards, because a throw from inside
 * `execute` — a publish, the check that a resolution took — escapes with no result at all.
 */
interface Reached {
  result?: ExecutionResult
  /** What the worker returned. Present means the worker was paid for. */
  output?: WorkerOutput
  /** What the worker left in the tree, read before anything was published. */
  changed?: ChangedFile[]
  /** What the code host accepted, a pull request or a resolution onto one. */
  published?: { artifact: Artifact; caughtUp: boolean }
  /** The last claim verdict the run read. */
  verdict?: ClaimVerdict
}


async function runClaimedItem(
  deps: ItemDeps,
  candidate: Candidate,
  role: Role,
  identity: string,
  claim: ClaimResult,
  options: RunOptions,
  /** Filled as each point is passed, so a throw after it still knows what the run reached. */
  reached: Reached,
): Promise<ItemRun> {
  const { tracker, codeHost, trees } = deps
  const step = options.onStep ?? (() => {})

  // Budget is checked after claiming and before spending, so an Igor that cannot afford the
  // work says so on the item rather than claiming and going quiet.
  if (options.budget?.exhausted()) {
    const reason: HandoffReason = {
      kind: 'budget',
      ...(options.budget.seat === undefined ? {} : { seat: options.budget.seat }),
      ...(options.budget.resetAt === undefined ? {} : { resetAt: options.budget.resetAt }),
      ...(options.budget.resetApproximate === true ? { resetApproximate: true } : {}),
      // Carried so the handoff can say which way there was no seat. Without it every route to
      // "no seat" reads as a spent budget, including the one where no seat's usage could be
      // read at all — #49.
      ...(options.budget.blocked === undefined ? {} : { blocked: options.budget.blocked }),
      ...(options.budget.passedOver === undefined ? {} : { passedOver: options.budget.passedOver }),
    }
    const out = await handOffFrom(tracker, candidate, role, identity, claim, reason)
    return {
      outcome: 'handed-off', candidate, reason: 'budget exhausted before starting',
      costUsd: 0, spoke: out.posted, handoff: 'budget', cures: [],
    }
  }

  step('working')
  // Recorded when the host answers, not when `execute` returns: a throw after a publish — the
  // check that a resolution took — escapes with the artifact already on the branch.
  const recording: CodeHost = {
    name: codeHost.name,
    produce: async (request) => {
      const artifact = await codeHost.produce(request)
      reached.published = { artifact, caughtUp: false }
      return artifact
    },
    resolve: async (request) => {
      const sha = await codeHost.resolve(request)
      // A resolution goes onto the artifact being caught up, which is the only caller of it.
      const onto = options.catchUp
      if (onto !== undefined) {
        reached.published = { artifact: { kind: 'pull-request', ref: onto.ref, url: onto.url }, caughtUp: true }
      }
      return sha
    },
    catchUp: (request) => codeHost.catchUp(request),
  }
  const execution = await execute(trees, tracker, recording, candidate, role, {
    ...options,
    ...(options.lore === undefined ? {} : { lore: options.lore }),
    // The worker must authenticate as the seat the gate chose, so its token is passed by name
    // rather than trusted to arrive through the spread above.
    ...(options.budget?.token === undefined ? {} : { seatToken: options.budget.token }),
    // Named alongside the token it goes with: a token source that cannot be read is the seat's
    // own misconfiguration, and the key that says so needs the seat's name.
    ...(options.budget?.seat === undefined ? {} : { seat: options.budget.seat }),
    // A pull request links its transcript only where the store reaches `execute`.
    ...(options.store === undefined ? {} : { store: options.store }),
    onPublish: () => step('publishing'),
    onChanges: (changed) => {
      reached.changed = changed
    },
    // The whole verdict is kept, not just its status, because a stop the handler meets after a
    // throw needs a receipt naming who stopped it.
    claimStatus: async () => {
      reached.verdict = await checkpoint(tracker, claim, identity)
      return reached.verdict.status
    },
    // Recorded the moment the worker returns, not when `execute` does: a publish that throws —
    // the 422 a branch left by a closed pull request produces — escapes `execute` with the
    // spend already made and no result to show for it.
    worker: async (input) => {
      const out = await (options.worker ?? headlessClaude)(input)
      reached.output = out
      return out
    },
  })
  reached.result = execution

  switch (execution.outcome) {
    case 'produced': {
      step('completing')
      await complete(tracker, candidate, role, identity)
      return {
        outcome: 'produced',
        candidate,
        reason: execution.reason,
        execution,
        costUsd: execution.costUsd,
        spoke: true,
        cures: execution.cures ?? [],
      }
    }

    case 'refused': {
      // The claim went away mid-execution. A stop, most likely — so a receipt, not a handoff.
      const verdict = await checkpoint(tracker, claim, identity)
      let stoodDown = true
      if (verdict.status === 'stopped' || verdict.status === 'lost') {
        // Released before anything is said, so the receipt is true by the time it can be read.
        // `takeClaim` does the same for a stand-down inside the settle window. Without it, the
        // Igor's name stays on an item it has just announced it released.
        //
        // The answer is kept, not discarded: the receipt below ends "and released this", and
        // where the holder did not clear that sentence is false on an item somebody is reading.
        stoodDown = await standDown(tracker, candidate, identity, verdict)
      }
      if (verdict.status === 'stopped') {
        const artifact = execution.artifact ? execution.artifact.url : undefined
        await tracker.report(candidate, stopReceipt(role, verdict, artifact)).catch(() => undefined)
        // After the receipt, never before it: a correction posted first corrects nothing and
        // leaves the false clause as the last word.
        if (!stoodDown) await tracker.report(candidate, stillHeld(role)).catch(() => undefined)
        return {
          outcome: 'stopped', candidate, reason: execution.reason, execution,
          costUsd: execution.costUsd, spoke: true, cures: execution.cures ?? [],
        }
      }
      if (verdict.status === 'lost') {
        // Silent where there is nothing to hand over: whoever took it is visibly on it, and a
        // message would only tell them what they just did. A draft left behind is different:
        // unannounced, it is work nobody knows exists.
        //
        // Never silent where the release did not take: this Igor's name is still on the item
        // beside whoever took it, and nothing else on the item explains the second name.
        const artifact = execution.artifact
        if (artifact !== undefined) {
          await tracker.report(candidate, handOverNote(role, verdict.by, artifact.url)).catch(() => undefined)
        }
        // A correction, never the standalone: a loss does not cut a run short — only a stop
        // does — so reaching here means the run finished and published, and there is always a
        // hand-over note above this to correct. `takeClaim` owns the standalone, for a loss
        // found in the settle window where nothing has been said.
        if (!stoodDown) await tracker.report(candidate, stillHeld(role)).catch(() => undefined)
        return {
          outcome: 'lost', candidate, reason: execution.reason, execution,
          costUsd: execution.costUsd, spoke: artifact !== undefined || !stoodDown, cures: execution.cures ?? [],
        }
      }
      // Still held, so the refusal was the action space rather than the claim: that is a
      // dead end the Igor cannot get past, which is what a handoff is for. An action space
      // with nothing in it names a cure of its own, and the run carries any it met on the way.
      const cures = execution.cures ?? []
      const out = await handOffFrom(
        tracker, candidate, role, identity, claim,
        { kind: 'failure', detail: execution.reason, ...(cures.length === 0 ? {} : { cures }) }, execution,
      )
      return {
        outcome: 'handed-off', candidate, reason: execution.reason, execution,
        costUsd: execution.costUsd, spoke: out.posted, handoff: 'failure', cures,
      }
    }

    case 'budget': {
      // Exhaustion found mid-run and exhaustion found before starting are one condition seen
      // at two moments, so they converge on one handoff — and on one kind, which is what keeps
      // the item out of the deferral record: nothing about it caused this, so it comes back
      // when capacity does.
      const reason: HandoffReason = {
        kind: 'budget',
        ...(options.budget?.seat === undefined ? {} : { seat: options.budget.seat }),
        ...(execution.resetsAt === undefined ? {} : { resetAt: execution.resetsAt }),
      }
      const out = await handOffFrom(tracker, candidate, role, identity, claim, reason, execution)
      return {
        outcome: 'handed-off', candidate, reason: execution.reason, execution,
        costUsd: execution.costUsd, spoke: out.posted, handoff: 'budget', cures: execution.cures ?? [],
      }
    }

    case 'failed':
    case 'nothing-to-do': {
      // "Nothing to do" still owes an explanation. The Igor claimed the item, so releasing it
      // unchanged and unremarked leaves it looking handled when nobody has handled it. It is
      // not a failure in the sense of something breaking, so it should not read as one.
      // The worker's own account of why it declined is the most useful sentence available,
      // and it is otherwise only in the transcript, which nobody reading the item will open.
      //
      // Whatever the run earned, in full: a worker that could not start for an unset seat
      // token and one the allowlist stopped both hand back here, and a run can carry more
      // than one key. Taking any single one of them parks the item behind the others.
      const cures = execution.cures ?? []
      const reason: HandoffReason =
        execution.outcome === 'nothing-to-do'
          ? { kind: 'nothing-to-do', detail: declineReason(execution.transcript) }
          : { kind: 'failure', detail: execution.reason, ...(cures.length === 0 ? {} : { cures }) }
      const out = await handOffFrom(tracker, candidate, role, identity, claim, reason, execution)
      return {
        outcome: 'handed-off', candidate, reason: execution.reason, execution,
        costUsd: execution.costUsd, spoke: out.posted, handoff: reason.kind, cures,
      }
    }
  }
}

/**
 * An artifact of the Igor's own that no longer merges, brought back up to date.
 *
 * Two paths, and the split is the point. The code host is asked to merge the base in, which is
 * one request and settles the ordinary case with no clone, no worker and no model call —
 * *and no word on the item*, because a catch-up nobody had to think about is not news. Only a
 * conflict the host reports back escalates, and then it escalates into the ordinary run: the
 * item is claimed, a worker is handed files with markers in them, and every outcome the claim
 * protocol owes is the one `runItem` already produces.
 *
 * Nothing is claimed on the quiet path. The claim exists to tell other people to stand off
 * work they might otherwise duplicate, and an assign-then-unassign per cycle on a merge nobody
 * would have raced is timeline noise bought for nothing.
 */
export async function catchUpItem(
  deps: ItemDeps,
  candidate: Candidate,
  role: Role,
  identity: string,
  options: RunOptions = {},
): Promise<ItemRun> {
  const stopped = stoppedBy(candidate, options.budget)
  if (stopped !== undefined) return stopped
  const artifact = candidate.inFlight
  if (artifact === undefined) {
    return {
      outcome: 'refused', candidate, reason: 'nothing in flight to catch up', costUsd: 0,
      spoke: false, cures: [],
    }
  }

  let caught
  try {
    caught = await deps.codeHost.catchUp({
      repo: candidate.repo,
      branch: artifact.branch,
      base: artifact.base,
    })
  } catch (error) {
    // Nothing was claimed and nobody was told to stand off, so there is no receipt owed and
    // no handoff to write. The next cycle asks again, which is what a rate limit wants.
    return {
      outcome: 'refused',
      candidate,
      reason: `could not ask ${deps.codeHost.name} to catch up ${artifact.ref}: ${
        error instanceof Error ? error.message : String(error)
      }`,
      costUsd: 0,
      spoke: false,
      cures: [],
    }
  }

  if (caught.outcome !== 'conflict') {
    return {
      outcome: 'caught-up',
      candidate,
      reason:
        caught.outcome === 'merged'
          ? `merged ${artifact.base} into ${artifact.ref}`
          : `${artifact.ref} was already current`,
      costUsd: 0,
      spoke: false,
      cures: [],
    }
  }

  // A person's label on the item is their hand-over, which a catch-up does not answer, so the
  // run gives back its claim through a tracker that leaves that label where it is, on every exit.
  // The earliest a stop of this run can have been said: the run's start less the settle interval.
  const floor = new Date((options.claim?.now ?? Date.now)() - role.settleSeconds * 1000).toISOString()
  const run = await runItem(
    { ...deps, tracker: keepingLabel(deps.tracker, floor) }, candidate, role, identity, { ...options, catchUp: artifact },
  )
  // The claim comment said the Igor picked the item up; nothing else would say what it then
  // did. An ordinary run ends in a pull request that announces itself, and a catch-up ends on
  // a branch that already exists — so without this the item goes quiet mid-sentence.
  //
  // Both branches speak, because by here a claim has been taken and the claim comment is
  // already on the item — silence after it is the very failure this exists to prevent, not
  // the quiet path's exemption, which claims nothing.
  //
  // What they say turns on whether a worker was handed a conflict, not on whether files
  // changed. A merge that came out clean in the clone changes plenty of files and resolved
  // nothing, and saying otherwise claims work nobody did.
  if (run.outcome === 'produced') {
    await deps.tracker
      .report(
        candidate,
        (run.execution?.conflictResolved === true
          ? resolvedNote(role, artifact.ref, artifact.url, artifact.base)
          : broughtCurrentNote(role, artifact.ref, artifact.url, artifact.base)) +
          undoneNote(run.execution?.reverts),
      )
      .catch(() => undefined)
  }
  return run
}

/**
 * The tracker as a catch-up sees it: giving back the claim removes the label only where this Igor
 * put it there, or where a person stopped the Igor, and otherwise leaves it and answers that the
 * claim is given back, which it is.
 *
 * Who set the label is read when the claim is given back, never from the cycle's candidate. A
 * person can add or remove the label between the cycle reading the item and the release, and the
 * claim itself puts back a label a person removed, which makes it this Igor's to remove.
 *
 * A stop of this run releases the label as any stop does, whether or not the run saw it: one that
 * lands after the run's last checkpoint, while the resolution is being pushed, is still a stop.
 * A stop of this run is one created at or after the hand-over, `floor`, the run's start less the
 * settle interval, and, where the claim's check found a stop a go-ahead lifted, that go-ahead. A
 * stop said before any of them belongs to something else, such as one a go-ahead or the cooldown
 * already lifted, and a catch-up that ends any other way keeps the label. Creation time decides,
 * never the read's `since`, which a surface may apply to when a comment was last edited. A comment
 * with no readable time counts. Where the comments cannot be read, the label is kept.
 *
 * Where who set it cannot be read, the cycle's candidate decides. A candidate without the label
 * means the claim put it there, so it is released as any claim is, and a release that does not
 * take is reported. A candidate with the label could be showing a person's hand-over, so the label
 * is kept: removing it is the mistake nothing on the item would explain, and saying it is still
 * there would tell that person to take back what they handed over.
 */
function keepingLabel(tracker: Tracker, floor: string): Tracker {
  // The go-ahead that lifted a stop the claim's check found, read off the check's held verdict.
  // Only the claim's check is liftable, so a checkpoint's verdict never sets it.
  let liftedAt: string | undefined
  return Object.assign(Object.create(tracker) as Tracker, {
    verifyClaim: async (...args: Parameters<Tracker['verifyClaim']>): Promise<ClaimVerdict> => {
      const verdict = await tracker.verifyClaim(...args)
      if (verdict.status === 'held' && verdict.liftedAt !== undefined) liftedAt = verdict.liftedAt
      return verdict
    },
    release: async (candidate: Candidate, as: string, how?: ReleaseHow): Promise<boolean> => {
      // A stop removes the label whoever put it there, as any stop removes this Igor from the
      // holder field: the person who stopped it hands it over again by adding the label anew.
      if (how?.stop === true) return tracker.release(candidate, as)
      const set = await tracker.holderSetBy(candidate).then(
        (setting) => setting,
        () => null,
      )
      // A failed read keeps a label the cycle saw, without asking whether a stop cancelled it.
      if (set === null) return candidate.holders.includes(tracker.holder) ? true : tracker.release(candidate, as)
      if (set?.self !== false) return tracker.release(candidate, as)
      const from = [set.at, liftedAt].reduce<string>(
        (a, b) => (b !== undefined && Date.parse(b) > Date.parse(a) ? b : a),
        floor,
      )
      const stopped = await tracker.commentsSince(candidate, from).then(
        (spoken) => notBefore(spoken, from).some((c) => isStop(c.body, as, c.accounts)),
        () => false,
      )
      return stopped ? tracker.release(candidate, as) : true
    },
  })
}

/**
 * What a resolution undid on purpose, where it undid anything.
 *
 * A declaration is not an exemption from being seen: the same sentence a refusal would have
 * put on the item says what was dropped instead, because an undone base change is invisible in
 * the diff whether or not somebody meant it.
 */
export const undoneNote = (reverts: readonly string[] = []): string =>
  reverts.length === 0 ? '' : ` It drops what the base did to ${reverts.join(', ')}, as declared.`

/** Short on purpose: the diff is on the artifact, and this is a pointer rather than a report. */
export function resolvedNote(role: Role, ref: string, url: string, base: string): string {
  return `**${role.name}** resolved a merge conflict on [${ref}](${url}) and brought it up to date with \`${base}\`.`
}

/**
 * What to say where no conflict was resolved: the base went in cleanly, or was already there.
 * Still owed a sentence, because the claim comment has gone out by the time this is known.
 */
export function broughtCurrentNote(role: Role, ref: string, url: string, base: string): string {
  return `**${role.name}** brought [${ref}](${url}) up to date with \`${base}\`. There was nothing to resolve.`
}

export interface CycleDeps extends ItemDeps {
  /** Repository holding the state branch — the lore destination, not the worked repository. */
  destination: string
}

export interface CycleCandidate {
  candidate: Candidate
  reason: string
  /** A person put this Igor in the holder field: claim it without the settle interval. */
  directed?: true
  /** For a waiting notice: the holders that keep this Igor off the item. */
  holders?: string[]
  /** For an item waiting on this Igor's word: what to post, once. */
  notice?: string
  /** For an item a person handed over: when, which is where its claim's stop scan starts. */
  handedOverAt?: string
  /** For a handed-over item stopped while nothing was running: the stop to answer. */
  stop?: ClaimVerdict
}

export interface CycleReport {
  role: string
  returned: number
  fresh: number
  /** Offered to triage again because an earlier cycle's call about them failed. Not in `fresh`. */
  carried: number
  skippedUniversal: number
  skippedLane: number
  /** Handed back earlier and nothing has answered, so not reconsidered. */
  skippedDeferred: number
  /** Carrying a stop the cooldown has not run out on. */
  skippedStopped: number
  /** Dropped unasked because the tracker stopped answering, which is not a stop. */
  skippedUnreadable: number
  /** The first error met while reading comments, for the failure entry that counts `skippedUnreadable`. */
  unreadable?: { fault: unknown }
  triaged: number
  /**
   * Candidates that reached the model stage and got no verdict, for example because nothing could
   * pay for the call, the cycle ran out of calls, or the call failed. They are not skips, since
   * nobody decided anything about them, and a later cycle normally asks about them.
   */
  untriaged: CycleCandidate[]
  /**
   * Why no seat could be found, where that is what stopped the model stage. Verdict words, not
   * prose: only `spent` and `share` mean the budget ran out, and a reader sent to look at spend
   * for a pool that could not be used at all looks in the wrong place (#49).
   */
  heldPool?: {
    blocked?: SeatVerdict
    resetAt?: string
    /** The hour is derived rather than stated, so a reader is owed "around" instead of "at". */
    resetApproximate?: boolean
    passedOver?: readonly { seat: string; verdict: SeatVerdict }[]
  }
  /**
   * The condition that stopped this role before triage, where one did. A fourth reason to be
   * idle, apart from a held pool, from pacing and from an empty queue: the role is stuck on its
   * own configuration, and the key says what would cure it.
   */
  condition?: Condition
  /**
   * Saves the discovery watermark and the carried candidates. `untaken` is the id of every
   * `toClaim` item the caller did not take. Each stays carried if it already was, and otherwise
   * keeps the mark below it. Set only where `markAfterWork` asked for it and the cycle was not a
   * preview. Until the caller calls it, the state is as the cycle found it: a caller that fails
   * first drops no item, though the next cycle pays again for the same triage calls.
   */
  settle?: (untaken: readonly string[]) => Promise<Settled>
  /** What `settle` would have returned, where the cycle saved its own state. */
  settled?: Settled
  /**
   * Everything dropped before a model call, with the reason, so a lane can be tuned. `held`
   * marks the ones only the clock will bring back, which the watermark has to wait for.
   */
  skipped: { candidate: Candidate; reason: string; stage: string; held?: boolean }[]
  /** Model verdicts, both ways — a skip with a reason is as useful as a claim. */
  verdicts: { candidate: Candidate; outcome: 'proceed' | 'skip'; reason: string }[]
  toClaim: CycleCandidate[]
  /**
   * Items a person handed to this Igor while another Igor holds them, or while work is in flight
   * on them, owed one notice each (`notice`). Not claimed: removing the holding Igor's label, or
   * the work closing, is what hands the item over.
   */
  waiting: CycleCandidate[]
  /**
   * Handed-over items somebody stopped while no run of this Igor was active on them. Each loses
   * the label and gets a receipt, so a label on an item always means it is handed over.
   */
  stopped: CycleCandidate[]
  /**
   * When the cycle began reading its items. A claim the cycle makes later scans for stops from
   * here, so a stop said while the cycle worked other items is seen; a stop said earlier was the
   * cycle's to read, and its reading decided whether the item came this far.
   */
  readAt: string
  /**
   * Artifacts of the Igor's own that no longer merge. Kept apart from `toClaim` because they
   * cost no model call to decide on and are not claimed to act on — see `catchUpItem`.
   */
  toCatchUp: CycleCandidate[]
  triageCostUsd: number
  /** Triage calls whose envelope stated no usable cost, making the figure above a floor. */
  triageCostUnreported: number
  /** The seat the cost above was drawn from. Undefined where budget is unenforced or exhausted. */
  triageSeat?: string
  /** Faults of the cycle's own. Only `entry` of each is written to the state branch. */
  failures: CycleFailure[]
  coldStart: boolean
}

/** What happened when a cycle's discovery state was saved, for whoever is watching the run. */
export interface Settled {
  /**
   * Candidates given up because their source carries as many as it may. None is triaged again until
   * its item changes, unless another of the role's queries still offers it.
   */
  shed: ShedCandidate[]
  /** Set only if the `shed` candidates could not be recorded on the state branch, and says why. */
  failure?: CycleFailure
}

/** What to print for a person watching the run: each candidate given up, and a failure to record them. */
export function settledLines(settled: Settled | undefined): string[] {
  if (settled === undefined) return []
  return [
    ...settled.shed.map((s) =>
      `! stopped carrying ${s.item}: triage calls about it failed, and its source carries only the ${MAX_CARRIED} ` +
        "that began failing most recently. Unless another of this role's queries still offers it, it is not " +
        'triaged again until it changes'),
    ...(settled.failure === undefined ? [] : [`! ${failureLine(settled.failure)}`]),
  ]
}

export interface CycleOptions extends RunOptions {
  /** Cap on model calls per cycle, so one loose lane cannot spend a day's budget. */
  limit?: number
  /** Look back this far instead of reading the stored watermark. */
  sinceDays?: number
  triageModel?: string
  now?: number
  /** Injected in tests so a cycle can be exercised without a model call. */
  triage?: typeof triageBatch
  /**
   * The seat a worker would draw from, read lazily: a cycle with nothing to triage never pays
   * for a seat's usage reading. `serve` passes its own per-item gate here unchanged, so triage
   * spends and is recorded against the same seat a worker would have chosen.
   */
  gate?: () => Promise<Gate>
  /**
   * Who the Igor is on the tracker. Absent means every holder reads as somebody else, which
   * is what a preview that does not know who would run should assume.
   */
  identity?: string
  /**
   * Leave the discovery watermark unsaved and hand back `settle` instead, for a caller that works
   * the items it is told to claim and may stop before taking them all.
   */
  markAfterWork?: boolean
  /**
   * The condition that keeps this role from taking any item, asked once before triage. A stopped
   * role spends no model call and claims nothing. The items it would have asked about are left
   * untriaged, so they hold the discovery watermark and are read again next cycle.
   */
  stopped?: () => Promise<Condition | undefined>
  /**
   * Show what a cycle would decide and persist none of it — no watermark, no cycle record.
   * A preview that moved the mark would leave every candidate it triaged marked seen, and no
   * later cycle would rediscover them.
   */
  preview?: boolean
}

/**
 * The reason recorded against each candidate whose triage call no seat could pay for. Exported
 * so the CLI can recognise it and say more than the phrase: why there was no seat, and when
 * capacity comes back.
 */
export const UNTRIAGED_NO_SEAT = 'no seat could pay for the triage call'

/** The same, where the seat the gate named has no credential behind it. */
const NO_CREDENTIAL = "the chosen seat's credential could not be read"

/** And where the cycle's own cap on model calls was reached before the candidate was. */
const OVER_LIMIT = "this cycle's triage limit was reached first"

/** And where the calls set aside for items whose call failed before were used up by others of them. */
const CARRIED_OVER_SHARE = "this cycle's triage calls for items whose call failed before were used first"

/** Where a call was made and failed. The failure entry says how; this says there is no verdict. */
const CALL_FAILED = 'its triage call failed, so there is no verdict'

/** Where the program that makes the calls could not be started. */
const CALL_NOT_MADE = 'the program that makes triage calls could not be started'

/**
 * Where the provider refused the call for a usage limit. Fixed text, because the state branch gets it
 * and what the call said can quote the item.
 */
const CALL_REFUSED = 'the provider refused its triage call for a usage limit'

/** Where the stage stopped at another candidate's refused call before it reached this one. */
const AFTER_REFUSAL = 'the provider refused an earlier triage call for a usage limit, so none was made for this item'

/** Where a condition stopped the role: the key that stopped it is in the cycle's `condition`. */
export const UNTRIAGED_CONDITION = 'a condition on this role stopped it before triage'

/**
 * Discovery, triage, and the decision — everything up to but not including a claim.
 *
 * Separated from acting so a supervised run can show what it would do and stop. A cycle that
 * acts advances the watermark over what it skipped as well as what it claimed, because deciding
 * not to act on an item is still having considered it, and reconsidering it every cycle would
 * cost the model call again for the same answer. A `preview` cycle decided nothing, so it
 * writes nothing.
 */
export async function planCycle(
  deps: CycleDeps,
  role: Role,
  options: CycleOptions = {},
): Promise<CycleReport> {
  const now = options.now ?? Date.now()
  const report: CycleReport = {
    readAt: new Date(now).toISOString(),
    role: role.name,
    returned: 0,
    fresh: 0,
    carried: 0,
    skippedUniversal: 0,
    skippedLane: 0,
    skippedDeferred: 0,
    skippedStopped: 0,
    skippedUnreadable: 0,
    triaged: 0,
    untriaged: [],
    skipped: [],
    verdicts: [],
    toClaim: [],
    waiting: [],
    stopped: [],
    toCatchUp: [],
    triageCostUsd: 0,
    triageCostUnreported: 0,
    failures: [],
    coldStart: false,
  }

  // Who this Igor is in the tracker's holder field. Unknown in a preview that names no identity,
  // where every holder reads as somebody else.
  const holding: Holding | undefined =
    options.identity === undefined
      ? undefined
      : { holder: deps.tracker.holder, distinctFromAssignee: deps.tracker.holderField.distinctFromAssignee }

  const stored = options.sinceDays === undefined ? await loadDiscoveryState(deps.destination) : EMPTY_STATE
  const { results, failures, also: handed } = await discover(
    { [deps.tracker.name]: deps.tracker }, role.sources, stored, now,
    // The items handed to this Igor are read here and not in `findDirected`, so that one copy of each item is chosen from all of the cycle's reads.
    async () => (holding === undefined ? [] : readHandedOver(deps.tracker, role, holding, report)),
  )

  for (const failure of failures) {
    report.failures.push(failureOf(`the query of source ${sourceKey(failure.source)} failed`, failure.error))
  }

  // What the cycle may ask triage about: the items updated after their source's mark, or within the last
  // `sinceDays` where that is set, and the items carried since an earlier cycle's call about them failed. Every source that returned an item holds the same
  // object, so each set holds an item once.
  const fresh = new Set<Candidate>()
  const carried = new Set<Candidate>()
  // The items that some source offers as new and does not carry. The rest are offered only because an
  // earlier call about them failed, and get a limited share of the calls. An item that one source carries
  // and another offers as new counts as new, since the second source's mark still has to wait for it.
  const offeredAsNew = new Set<string>()
  for (const result of results) {
    const offered =
      options.sinceDays === undefined
        ? result.fresh
        : freshCandidates(result.candidates, undefined, now, options.sinceDays)
    for (const c of offered) {
      fresh.add(c)
      if (!result.carrying.includes(c.id)) offeredAsNew.add(c.id)
    }
    for (const c of result.candidates) if (result.carrying.includes(c.id)) carried.add(c)
    report.returned += result.returned
    report.coldStart ||= result.coldStart
  }
  const carriedOnly = (c: Candidate): boolean => !offeredAsNew.has(c.id)
  const offered = new Set([...fresh, ...carried])
  report.fresh = fresh.size
  report.carried = offered.size - fresh.size

  // The search for this Igor's pull requests that stopped merging covers everything the queries
  // returned, not only what the watermark let through. A pull request stops merging when its base
  // moves, which does not change its issue's `updatedAt` — `main` advanced eight commits under #21 and
  // the issue's never moved — so the mark has usually passed the issue. The mark exists to avoid paying
  // for a model call again, and this makes none.
  const catchingUp = new Set<string>()
  for (const candidate of new Set(results.flatMap((result) => result.candidates))) {
    const artifact = staleOwnArtifact(candidate, options.identity)
    if (artifact === undefined || universalSkip(candidate, options.identity, holding) !== undefined) continue
    catchingUp.add(candidate.id)
    report.toCatchUp.push({ candidate, reason: `${artifact.ref} no longer merges into ${artifact.base}` })
  }

  // Carried items are screened like the rest: the lane or the item's state may have changed since the
  // call failed.
  const screened = screen(role.lane, [...offered], options.identity, holding)
  const counts = countStages(screened)
  report.skippedUniversal = counts.universal
  report.skippedLane = counts.predicate
  const survivors: Candidate[] = []
  for (const { candidate, verdict } of screened) {
    if (verdict.outcome === 'skip') report.skipped.push({ candidate, reason: verdict.reason, stage: verdict.stage })
    // An item being caught up is not offered to triage.
    else if (!catchingUp.has(candidate.id)) survivors.push(candidate)
  }

  // Items a person handed to this Igor go ahead of everything the model would decide about,
  // with no lane and no triage: the person exercised their own judgement, which is what those
  // stages stand in for. They are found wherever they are, not only where the role's query looks.
  if (holding !== undefined && options.identity !== undefined) {
    const { directed, waiting, stopped } = await findDirected(deps.tracker, handed, role, options.identity, holding, report)
    const taken = new Set(directed.map((d) => d.candidate.id))
    // An item being caught up is this Igor's own work in flight: it is neither claimed nor owed a notice.
    const notCaughtUp = (c: CycleCandidate): boolean => !catchingUp.has(c.candidate.id)
    report.toClaim.push(...directed.filter(notCaughtUp))
    report.waiting.push(...waiting.filter(notCaughtUp))
    report.stopped.push(...stopped)
    for (let i = survivors.length - 1; i >= 0; i -= 1) {
      if (taken.has(survivors[i]!.id)) survivors.splice(i, 1)
    }
  }

  // Oldest first, because the limit below truncates and everything past it holds the mark back.
  // Cap an arbitrary order and the mark is pulled under candidates this cycle decided, which
  // triages them again next cycle and never advances: measured at a full cap of calls every
  // cycle on a backlog that never drains. In age order the cap falls above everything decided.
  survivors.sort(byAge)

  const limit = options.limit ?? 10
  const quiet = await loadDeferrals(deps.destination)
  const window = stopWindow(now, role.cooldownMinutes)
  // Both gates read an item through one fetch, reaching back as far as either of them asks
  // about for that item. Where they disagree about an item the tracker will not answer for —
  // the stop gate ends the cycle, the deferral gate works the item — the stop gate wins,
  // because it reads first and an item it could not read never reaches the other. What that
  // costs is a cycle of latency on a read that would have failed only the second time.
  const comments = oneFetchPerItem(deps.tracker, (c) => {
    const entry = quiet.items[c.id]
    // A record whose fingerprint no longer matches is void, and a void record is not a window.
    return entry !== undefined && entry.fingerprint === fingerprint(c) ? earliest(entry.at, window) : window
  })
  // Both filters run before the limit is applied, so an item nobody has answered and an item
  // somebody stopped do not consume triage slots — and both are told the limit, so they stop
  // looking once the cycle has enough work. The stop gate goes first because its answer is the
  // one a person is owed: an item that is both stopped and unanswered reports the stop.
  //
  // A stop and a handoff bind a catch-up exactly as they bind ordinary work. Somebody who said
  // stop meant the artifact too, and the deferral record is what keeps a conflict the worker
  // could not resolve from being retried at full worker cost every cycle after.
  //
  // Gated through a report of its own so that **nothing here can hold the watermark**. An
  // ordinary item the tracker would not answer for sits above the mark, so `heldBelow` pulls
  // the mark back by as long as the outage. A catch-up item is below the mark by construction
  // — #21's issue had not moved in months — so the same rule would reset the mark to the age
  // of the oldest rotting artifact and re-read every item newer than it on the next cycle.
  // Holding it buys nothing either way: a stale artifact is found by scanning everything the
  // query returned, which the mark does not bound.
  const asked: Pick<
    CycleReport, 'skipped' | 'skippedStopped' | 'skippedDeferred' | 'skippedUnreadable' | 'unreadable'
  > = {
    skipped: [], skippedStopped: 0, skippedDeferred: 0, skippedUnreadable: 0,
  }
  // A catch-up on an item a person handed over since its stop is a go-ahead, so the stop gate is
  // told when each was handed over. Read only for catch-ups carrying this Igor's label, which
  // are few; one that cannot be read is gated as before.
  const handedOver = new Map<string, string>()
  if (holding !== undefined) {
    for (const { candidate } of report.toCatchUp) {
      if (!candidate.holders.includes(holding.holder)) continue
      const set = await deps.tracker.holderSetBy(candidate).catch(() => undefined)
      if (set !== undefined && !set.self) handedOver.set(candidate.id, set.at)
    }
  }
  const catchUps = await dropDeferred(
    comments,
    await dropStopped(
      comments,
      report.toCatchUp.map((c) => c.candidate),
      role.cooldownMinutes,
      options.identity ?? '',
      asked,
      now,
      Infinity,
      holding,
      handedOver,
    ),
    quiet,
    options.identity ?? '',
    asked,
  )
  for (const { held: _held, ...entry } of asked.skipped) report.skipped.push(entry)
  report.skippedStopped += asked.skippedStopped
  report.skippedDeferred += asked.skippedDeferred
  report.skippedUnreadable += asked.skippedUnreadable
  if (asked.unreadable !== undefined) report.unreadable = asked.unreadable
  const catchingUpStill = new Set(catchUps.map((c) => c.id))
  report.toCatchUp = report.toCatchUp.filter((c) => catchingUpStill.has(c.candidate.id))

  const examine = async (offered: readonly Candidate[], wanted: number): Promise<Candidate[]> => {
    const awake = await dropStopped(
      comments, offered, role.cooldownMinutes, options.identity ?? '', report, now, wanted, holding,
    )
    return dropDeferred(comments, awake, quiet, options.identity ?? '', report, wanted)
  }
  // In a random order, because only some of them get a call (`CARRIED_SHARE`). Taken oldest first,
  // the same items could fail and use those calls every cycle, and the rest would never get one.
  const failedBefore = shuffled(survivors.filter(carriedOnly))
  // Carried ones first, up to their share, so that new ones take every call left over. Where the
  // share is less than one call, a carried one gets the call only if no new one wants it.
  const share = Math.floor(limit * CARRIED_SHARE)
  const again = await examine(failedBefore, share)
  const considered = await examine(survivors.filter((c) => !carriedOnly(c)), limit - again.length)
  if (share === 0 && considered.length === 0) again.push(...await examine(failedBefore, limit))
  considered.push(...again)
  considered.sort(byAge)
  // Survivors the cap never reached. Nothing examined them and nothing decided about them, so
  // they wait exactly as a held pool's candidates do rather than being passed over for good.
  const examined = new Set([
    ...considered.map((c) => c.id),
    ...report.skipped.map((s) => s.candidate.id),
  ])
  for (const candidate of survivors) {
    if (examined.has(candidate.id)) continue
    report.untriaged.push({ candidate, reason: carriedOnly(candidate) ? CARRIED_OVER_SHARE : OVER_LIMIT })
  }
  // The candidates whose triage call was made and failed, by id.
  const failed = new Set<string>()
  // Before triage rather than per item: a role stuck on its own configuration would meet the
  // same cure on every item, so it asks the model about none and claims none. The items are left
  // untriaged, which holds the discovery watermark below them, and the directed ones and the
  // catch-ups are found again next cycle, so dropping them here loses nothing.
  const condition = await options.stopped?.().catch((error: unknown) => {
    report.failures.push(failureOf('could not read whether a condition stops this role', error))
    return undefined
  })
  if (condition !== undefined) {
    report.condition = condition
    for (const candidate of considered) report.untriaged.push({ candidate, reason: UNTRIAGED_CONDITION })
    report.toClaim = []
    report.toCatchUp = []
  } else if (considered.length > 0) {
    // Resolved only now — a cycle with nothing to triage never reads a seat's usage for it.
    // The seat a worker would draw from, spending what it allows and nothing wider. Where it
    // names no seat there is no call: the triage model call is a spend like any other.
    const gate = options.budget ?? (options.gate === undefined ? undefined : await options.gate())
    if (gate?.exhausted() === true) {
      // A gate that names no seat is the answer, not an obstacle to get past. Falling through
      // to `workerEnv` spends whatever login is ambient — one no seat named, no ceiling bounds
      // and nothing in the record can attribute — or, on a host with no such login, fails
      // saying the machine is not logged in when its only problem is that every seat is held.
      report.heldPool = {
        ...(gate.blocked === undefined ? {} : { blocked: gate.blocked }),
        ...(gate.resetAt === undefined ? {} : { resetAt: gate.resetAt }),
        ...(gate.resetApproximate === true ? { resetApproximate: true } : {}),
        ...(gate.passedOver === undefined ? {} : { passedOver: gate.passedOver }),
      }
      for (const candidate of considered) report.untriaged.push({ candidate, reason: UNTRIAGED_NO_SEAT })
    } else {
      let env: NodeJS.ProcessEnv | undefined
      try {
        env = await workerEnv(gate?.token, process.env, gate?.seat)
      } catch (error) {
        const seat = gate?.seat === undefined ? 'the chosen seat' : `seat "${gate.seat}"`
        report.failures.push(failureOf(`could not read the credential of ${seat} before triage`, error))
      }
      if (env === undefined) {
        // A seat was named and its credential did not resolve, so no call is made here either.
        // These candidates are in the position a held pool's are: nothing about them caused it,
        // nothing about them will lift it, and a mark let past them drops them for good.
        for (const candidate of considered) report.untriaged.push({ candidate, reason: NO_CREDENTIAL })
      } else {
        const batch = await (options.triage ?? triageBatch)(
          considered,
          systemPrompt(role.name, role.instructions),
          options.triageModel ?? TRIAGE_MODEL,
          env,
        )
        report.triaged = batch.results.length
        report.triageCostUsd = batch.costUsd
        report.triageCostUnreported = batch.costUnreported
        if (gate?.seat !== undefined) report.triageSeat = gate.seat
        for (const { candidate, verdict } of batch.results) {
          report.verdicts.push({ candidate, outcome: verdict.outcome, reason: verdict.reason })
          if (verdict.outcome === 'proceed') report.toClaim.push({ candidate, reason: verdict.reason })
        }
        for (const { candidate, error } of batch.failures) {
          const made = !(error instanceof CallNotMadeError)
          if (made) failed.add(candidate.id)
          report.untriaged.push({ candidate, reason: made ? CALL_FAILED : CALL_NOT_MADE })
          report.failures.push(
            failureOf(`the triage call about ${candidate.id} ${made ? 'failed' : 'could not be made'}`, error),
          )
        }
        if (batch.refusal !== undefined) {
          // Recorded as a candidate is about which no call was made: untriaged, and not in `failed`. A failed candidate can take one of
          // the limited places in `discovery.json` for candidates the mark has passed. This one holds
          // the mark instead, because the seat refused it and nothing is wrong with the candidate.
          report.untriaged.push(
            { candidate: batch.refusal.candidate, reason: CALL_REFUSED },
            ...batch.refusal.unreached.map((candidate) => ({ candidate, reason: AFTER_REFUSAL })),
          )
          if (options.preview !== true) await recordTriageRefusal(deps.destination, role, batch.refusal, gate?.seat, report)
        }
      }
    }
  }

  if (report.skippedUnreadable > 0) {
    report.failures.push(
      failureOf(
        `could not read comments on ${deps.tracker.name}, so ${report.skippedUnreadable} item(s) wait for the next cycle`,
        report.unreadable?.fault,
      ),
    )
  }

  // A preview makes none of these writes: somebody looking at the backlog decided nothing, and a mark or
  // a record saying otherwise costs those items the real cycle that would have worked them.
  if (options.preview !== true) {
    // The watermark is a timestamp per source: discovery reconsiders only items whose `updatedAt`
    // is after it. Saving it decides which items the next cycle sees again.
    //
    // A look-back (`sinceDays`) saves nothing: it offers items the mark has already passed, and is not
    // meant to change where the next ordinary cycle starts.
    //
    // An item skipped only for now, by a cooldown or an outage, holds the mark below its `updatedAt`. A
    // cooldown ends with the clock and an outage with the tracker's recovery, and neither edits
    // the item, so nothing else would bring it above a mark that passed it. Every other skip was
    // a decision, and the edit or reply that would reverse that decision moves the item's
    // `updatedAt` by itself.
    //
    // An item the model stage never asked about holds the mark too. It is not in `skipped`, so
    // `unasked` below is what holds it, and a mark let past it would drop it until it changes.
    //
    // An item the model said to proceed with is decided, but the cycle has not acted on it until a
    // caller takes it. A caller that may stop before taking every one, because the budget ran out or
    // the role met a condition that stops it, saves the state itself (`markAfterWork`) and names the ones it never took.
    //
    // `settle` applies these rules, and lists the exceptions to them.
    //
    // Settled per source, because each source has its own mark: what triage decided about another
    // source's items says nothing about how far this source's mark may move.
    const save = async (untaken: readonly string[] = []): Promise<Settled> => {
      if (options.sinceDays !== undefined || results.length === 0) return { shed: [] }
      const left = new Set(untaken)
      const ids = (items: readonly { candidate: Candidate }[]): string[] => items.map((i) => i.candidate.id)
      const outcomes = {
        waiting: new Set([
          ...ids(report.skipped.filter((s) => s.held === true)),
          // A directed item is found by its label each cycle, whatever the watermark says, so it
          // never needs the mark held back for it.
          ...ids(report.toClaim.filter((c) => c.directed !== true && left.has(c.candidate.id))),
        ]),
        finished: new Set([
          ...ids(report.toClaim.filter((c) => !left.has(c.candidate.id))),
          ...ids(report.verdicts.filter((v) => v.outcome === 'skip')),
          // The skips that settle an item, so that no source goes on carrying it. A skip with `held` set is
          // temporary and settles nothing. For an item in `catchingUp`, only a skip from the role's lane, whose
          // stage is `predicate`, settles it. The search for catch-ups drops `held` from the skips it records,
          // so there a temporary one, such as for an item somebody told this Igor to stop, looks like the rest.
          ...ids(report.skipped.filter((s) => s.held !== true && (s.stage === 'predicate' || !catchingUp.has(s.candidate.id)))),
        ]),
        decided: new Set(ids(report.verdicts)),
        failed,
        unasked: new Set(ids(report.untriaged).filter((id) => !failed.has(id))),
      }
      // Onto the file as it stands now, not as the cycle read it. It holds every role's sources,
      // and a cycle settled hours after it read the file would otherwise put back the older marks
      // of every source other roles saved meanwhile.
      const { shed } = await updateDiscoveryState(deps.destination, (file) => settle(file, results, outcomes))
      if (shed.length === 0) return { shed }
      // A row of its own: what is shed is known only once the state is saved, which for a caller
      // that works the cycle's items first is after the cycle's row was written.
      return recordShed(deps.destination, role, shed).then(
        () => ({ shed }),
        (error: unknown) => ({ shed, failure: failureOf('could not write which candidates it stopped carrying', error) }),
      )
    }
    if (options.markAfterWork === true) report.settle = save
    else report.settled = await save()
    // Not worth failing a cycle over, but a write that vanishes silently leaves nobody able to
    // say afterwards what this cycle decided — so it is reported like any other cycle failure.
    await recordDecisions(deps.destination, role, report).catch((error: unknown) => {
      report.failures.push(failureOf("could not write this cycle's record", error))
    })
  }
  return report
}

/**
 * The seam the whole cycle reads comments through. A cycle passes one that fetches per item
 * once; a caller with a single question can pass the tracker itself.
 */
export type CommentSource = Pick<Tracker, 'commentsSince'>

function shuffled<T>(items: readonly T[]): T[] {
  return items
    .map((item) => ({ item, at: Math.random() }))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item)
}

/** The older of two moments. An undatable one loses, since it cannot be shown to be older. */
function earliest(a: string, b: string): string {
  const x = Date.parse(a)
  const y = Date.parse(b)
  if (Number.isNaN(x)) return b
  if (Number.isNaN(y)) return a
  return x <= y ? a : b
}

/** Whether what was fetched from `cached` can answer a request reaching back to `since`. */
function covers(cached: string, since: string): boolean {
  if (cached === since) return true
  const from = Date.parse(cached)
  const asked = Date.parse(since)
  return !Number.isNaN(from) && !Number.isNaN(asked) && from <= asked
}

/**
 * Trims a wider payload to the window a consumer asked for.
 *
 * An undatable comment stays in: a stop nobody can date holds its item, so dropping it here
 * would lift a stop by arithmetic.
 */
function notBefore(comments: readonly Comment[], since: string): Comment[] {
  const floor = Date.parse(since)
  if (Number.isNaN(floor)) return [...comments]
  return comments.filter((c) => {
    const at = Date.parse(c.at)
    return Number.isNaN(at) || at >= floor
  })
}

/**
 * One comment fetch per item, shared by every gate that asks about it.
 *
 * `lookback` gives the earliest moment any of them will ask about for *that* item: the stop
 * window, or its deferral when that is older. Per item and not one width for the cycle — a
 * deferral reaches back thirty days where a stop window is an hour, and `commentsSince` is
 * paginated, so the widest window any one item needs is several requests on every other item.
 *
 * Each consumer gets its own window back out of the shared payload, so a comment older than
 * what it asked about cannot answer its question. A request reaching back further than what
 * was fetched is fetched again rather than served short: handing back a truncated list is how
 * a deferral outlives the reply that lifted it.
 *
 * A failed read is kept as the failure, so a second consumer sees the same error rather than
 * retrying against a tracker that is most likely rate-limiting.
 */
export function oneFetchPerItem(tracker: CommentSource, lookback: (c: Candidate) => string): CommentSource {
  const held = new Map<string, { since: string; payload: Promise<Comment[]> }>()
  return {
    commentsSince: async (candidate, since) => {
      const have = held.get(candidate.id)
      if (have !== undefined && covers(have.since, since)) return notBefore(await have.payload, since)
      const from = earliest(lookback(candidate), since)
      const payload = tracker.commentsSince(candidate, from)
      held.set(candidate.id, { since: from, payload })
      return notBefore(await payload, since)
    },
  }
}

/**
 * Drops survivors handed back earlier that nothing has answered since.
 *
 * Comments are read only for items that already have a record and still match their
 * fingerprint, and not at all once the cycle has the `wanted` items it can act on, since
 * everything past that is dropped by the caller regardless. In a cycle the answer is already
 * in hand, because the read the stop gate took reaches back to this item's deferral.
 *
 * A source that will not answer means the item is reconsidered: the record is a cache, and
 * failing toward the work is the right direction for one.
 */
export async function dropDeferred(
  tracker: CommentSource,
  survivors: readonly Candidate[],
  deferrals: DeferralState,
  identity: string,
  report: Pick<CycleReport, 'skipped' | 'skippedDeferred' | 'unreadable'>,
  wanted = Infinity,
): Promise<Candidate[]> {
  const kept: Candidate[] = []
  for (const candidate of survivors) {
    if (kept.length >= wanted) break
    const entry = deferrals.items[candidate.id]
    if (entry === undefined || entry.fingerprint !== fingerprint(candidate)) {
      kept.push(candidate)
      continue
    }
    let spoken
    try {
      spoken = await tracker.commentsSince(candidate, entry.at)
    } catch (error) {
      report.unreadable ??= { fault: error }
      kept.push(candidate)
      continue
    }
    if (stillDeferred(entry, candidate, spoken, identity)) {
      report.skipped.push({ candidate, reason: `handed back, unanswered: ${entry.reason}`, stage: 'deferred' })
      report.skippedDeferred += 1
    } else {
      kept.push(candidate)
    }
  }
  return kept
}

/** How far back a stop is worth looking for: a stop older than the cooldown lifts by itself. */
function stopWindow(now: number, cooldownMinutes: number): string {
  return new Date(now - cooldownMinutes * 60000).toISOString()
}

/** Oldest first. Two undatable candidates tie rather than comparing as `NaN`. */
function byAge(a: Candidate, b: Candidate): number {
  const x = instant(a.updatedAt)
  const y = instant(b.updatedAt)
  return x === y ? 0 : x < y ? -1 : 1
}

/** Unparseable sorts oldest, which holds a stop rather than lifting it. */
function instant(iso: string): number {
  const t = Date.parse(iso)
  return Number.isNaN(t) ? -Infinity : t
}

/**
 * The most recent stop, because the cooldown runs from the last one anybody issued: the last in
 * `spoken`, which is in creation order, so two stops in the same second, or one with no readable
 * time, are ordered as they were said.
 *
 * A stop made by removing this Igor's label leaves no comment of its own, so this Igor's receipt
 * for it counts as the stop, at the receipt's time. Only this Igor's own: anyone can copy the
 * marker into a comment.
 */
function latestStop(spoken: readonly Comment[], identity: string): Comment | undefined {
  let latest: Comment | undefined
  for (const comment of spoken) {
    const receipt = comment.author === identity && comment.body.includes(STOPPED_MARKER)
    if (!receipt && !isStop(comment.body, identity, comment.accounts)) continue
    latest = comment
  }
  return latest
}

/**
 * Drops survivors somebody stopped, until the tracker says they may come back.
 *
 * Without this the stop lasts one cycle. A stop moves the item's `updatedAt`, the lane still
 * admits it and triage gives the same verdict on the same text, so the Igor re-claims what it
 * was just told to put down — and the claim message promises anyone reading it that a stop
 * works immediately.
 *
 * The stop is read off the item every cycle rather than remembered, so nothing an Igor can
 * lose sits between a person writing **stop** and the Igor honouring it. One comment read per
 * item examined, over the cooldown window alone — a stop older than that lets the item back
 * regardless — and the `wanted` break ends the scan once the cycle has as much work as it can
 * triage.
 *
 * `eligibleAfterStop` holds the rule for what may follow a stop; this supplies the stop and
 * what was said after it. A tracker that will not answer cannot tell "no stop" from "cannot
 * say", so the item waits a cycle, and so does everything behind it. That is the opposite of
 * how `dropDeferred` fails, and deliberately: one cycle of latency costs less than claiming
 * something a person put down.
 */
export async function dropStopped(
  tracker: CommentSource,
  survivors: readonly Candidate[],
  cooldownMinutes: number,
  identity: string,
  report: Pick<CycleReport, 'skipped' | 'skippedStopped' | 'skippedUnreadable' | 'unreadable'>,
  now: number,
  wanted = Infinity,
  /** How the tracker's holder field shows this Igor, for who else holds an item. */
  holding?: Holding,
  /**
   * When a person last put this Igor in an item's holder field, by item id. A hand-over newer
   * than the stop is a go-ahead, as a go-ahead comment is.
   */
  handedOver: ReadonlyMap<string, string> = new Map(),
): Promise<Candidate[]> {
  const window = stopWindow(now, cooldownMinutes)
  const kept: Candidate[] = []
  for (let i = 0; i < survivors.length; i += 1) {
    const candidate = survivors[i]!
    if (kept.length >= wanted) break
    let spoken: Comment[]
    try {
      spoken = await tracker.commentsSince(candidate, window)
    } catch (error) {
      report.unreadable ??= { fault: error }
      // The rest of the cycle goes down with this item, unasked. A tracker that will not
      // answer cannot be claimed on either, so a request apiece would buy nothing — and the
      // likeliest reason it stopped answering is a rate limit these requests are feeding.
      for (const rest of survivors.slice(i)) {
        report.skipped.push({
          candidate: rest, reason: 'the tracker stopped answering', stage: 'unreadable', held: true,
        })
        report.skippedUnreadable += 1
      }
      return kept
    }
    const stop = latestStop(spoken, identity)
    const handOver = handedOver.get(candidate.id)
    if (stop === undefined || (handOver !== undefined && instant(handOver) > instant(stop.at))) {
      kept.push(candidate)
      continue
    }
    const verdict = await eligibleAfterStop({
      candidate,
      stoppedAt: stop.at,
      cooldownMinutes,
      identity,
      ...(holding === undefined ? {} : { holding }),
      now,
      since: async () =>
        spoken.filter(
          (c) =>
            // Only what followed the stop, in the order it was said. The window is wider than
            // the stop, so an earlier go-ahead is in hand here and would otherwise lift a stop
            // issued after it, in the same second or before.
            spoken.indexOf(c) > spoken.indexOf(stop) &&
            // Nothing the Igor says to itself is permission to resume, and a stop is the
            // wrong place to rely on its own receipt never matching a go-ahead.
            c.author !== identity &&
            // One comment can match both: "stop @igor — continue once I've looked" is a stop
            // by `^stop` and a go-ahead by what follows the address. A stop outranks, here as
            // in `verdictFrom`, so it can never be the permission to undo itself.
            !isStop(c.body, identity, c.accounts),
        ),
    })
    if (verdict.eligible) {
      kept.push(candidate)
    } else {
      // A stop nobody can date has no cooldown to run out, so only a go-ahead lifts it — and
      // that comment moves the item above the mark by itself. The mark waits on the clock.
      report.skipped.push({
        candidate,
        reason: `stopped: ${verdict.reason}`,
        stage: 'stopped',
        held: Number.isFinite(instant(stop.at)),
      })
      report.skippedStopped += 1
    }
  }
  return kept
}

/**
 * The items whose holder field names this Igor, in every repository the role's sources name.
 *
 * A repository that cannot be searched leaves its items to the next cycle and is reported; it never ends the cycle.
 */
export async function readHandedOver(
  tracker: Tracker,
  role: Role,
  holding: Holding,
  report: Pick<CycleReport, 'failures'>,
): Promise<Candidate[]> {
  const found: Candidate[] = []
  for (const repo of new Set(role.sources.map((s) => s.repo))) {
    try {
      found.push(...await tracker.directed(repo))
    } catch (error) {
      report.failures.push(failureOf(`could not look for items handed to ${holding.holder} in ${repo}`, error))
    }
  }
  return found
}

/**
 * Sorts out `handed`, the items whose holder field names this Igor: which of them a person handed to it, and
 * what each of those needs now. Where `handed` holds an item twice, both must be the same object, or the item
 * is judged twice.
 *
 * `directed` is what this Igor should claim now, without the settle interval. An item counts
 * only where a person, not this Igor, last set the field, and this Igor has not claimed it since:
 * so a person's hand-over is answered once, an Igor's own leftover label is not mistaken for one,
 * and a hand-over after a stop is a go-ahead that skips the cooldown. A stop posted after the
 * hand-over cancels it.
 *
 * `waiting` is what a person handed to this Igor that another Igor holds or that has work in
 * flight, where no notice saying so has been posted since.
 *
 * `stopped` is what a person handed to this Igor and somebody then stopped, where this Igor has not
 * posted a receipt for the stop.
 *
 * A read that fails leaves its item to the next cycle and is reported; it never ends the cycle.
 */
export async function findDirected(
  tracker: Tracker,
  handed: readonly Candidate[],
  role: Role,
  identity: string,
  holding: Holding,
  report: Pick<CycleReport, 'failures'>,
): Promise<{ directed: CycleCandidate[]; waiting: CycleCandidate[]; stopped: CycleCandidate[] }> {
  const directed: CycleCandidate[] = []
  const waiting: CycleCandidate[] = []
  const stopped: CycleCandidate[] = []
  for (const candidate of new Set(handed)) {
    if (candidate.state === 'closed') continue
    try {
      const setting = await tracker.holderSetBy(candidate)
      if (setting === undefined || setting.self) continue
      // `commentsSince` may go by when a comment was last edited, and so return one created before the
      // hand-over. `notBefore` keeps those created since.
      const spoken = notBefore(await tracker.commentsSince(candidate, setting.at), setting.at)
      // A stop since the hand-over cancels it. A label on an item must always mean that it is handed
      // over, so the cycle's caller takes the label off for each item in `stopped`, unless this Igor
      // has answered the stop. Only a receipt at or after the stop answers it, not a notice or a claim.
      const stop = latestStop(spoken, identity)
      const receipted =
        stop !== undefined &&
        spoken.some((c) => c.author === identity && c.body.includes(RECEIPT_MARKER) && instant(c.at) >= instant(stop.at))
      if (stop !== undefined && !receipted) {
        stopped.push({
          candidate,
          reason: `stopped by ${stop.author || 'somebody'} while nothing was running`,
          stop: { status: 'stopped', ...(stop.author === '' ? {} : { by: stop.author }), at: stop.at, reason: stop.body.trim().slice(0, 500) },
        })
        continue
      }
      const others = candidate.holders.filter((h) => h !== holding.holder)
      if (others.length > 0) {
        const marker = waitingMarker(others)
        if (!spoken.some((c) => c.author === identity && c.body.includes(marker))) {
          waiting.push({
            candidate, reason: `held by ${others.join(', ')}`, holders: others, notice: waitingNotice(role, others),
          })
        }
        continue
      }
      // Only a claim answers a hand-over. A waiting notice does not, nor does the claim made to bring
      // this Igor's own pull request up to date, which carries `CATCH_UP_MARKER` instead.
      const answered = spoken.some((c) => c.author === identity && c.body.includes(CLAIM_MARKER))
      // A stop answered with a receipt still cancels the hand-over, even once a go-ahead or the
      // cooldown's end has lifted the stop. Only a new hand-over, the label removed and added again,
      // restores it.
      const cancelled = stop !== undefined
      if (answered || cancelled) continue
      // Work already in flight, even this Igor's own: the hand-over waits for it to close,
      // and says so once. The marker in a posted notice shows that it has been said.
      const work = candidate.inFlight
      if (work !== undefined) {
        if (!spoken.some((c) => c.author === identity && c.body.includes(waitingMarker([work.ref])))) {
          waiting.push({
            candidate, reason: `work already in flight: ${work.ref}`, notice: inFlightNotice(role, work.ref, work.url),
          })
        }
        continue
      }
      if (universalSkip(candidate, identity, holding) !== undefined) continue
      directed.push({
        candidate, reason: `${setting.by} handed it to ${holding.holder}`, directed: true, handedOverAt: setting.at,
      })
    } catch (error) {
      report.failures.push(failureOf(`could not read who handed ${candidate.id} to ${holding.holder}`, error))
    }
  }
  return { directed, waiting, stopped }
}

/**
 * Answers a stop said on a handed-over item while no run of this Igor was active on it: the
 * label comes off, as any stop takes it off, and the stop gets its receipt. A release that does
 * not take is said so after the receipt, as on every stop path.
 */
export async function honourIdleStop(
  tracker: Tracker,
  candidate: Candidate,
  role: Role,
  identity: string,
  verdict: ClaimVerdict,
): Promise<void> {
  const clear = await standDown(tracker, candidate, identity, verdict)
  const own = candidate.inFlight !== undefined && candidate.inFlight.author === identity ? candidate.inFlight.url : undefined
  await tracker.report(candidate, stopReceipt(role, verdict, own)).catch(() => undefined)
  if (!clear) await tracker.report(candidate, stillHeld(role)).catch(() => undefined)
}

/**
 * Writes the two things a refused triage call leaves on the state branch: a file about the call, and,
 * where the gate named a seat for it, a reading of that seat as full. If either write fails,
 * the other is still tried and the cycle goes on.
 *
 * The file never holds the whole envelope, only the fields that `Evidence` keeps.
 */
async function recordTriageRefusal(
  destination: string,
  role: Role,
  refusal: TriageRefusal,
  seat: string | undefined,
  report: Pick<CycleReport, 'failures'>,
): Promise<void> {
  const { candidate, at, window, resetsAt, evidence } = refusal
  const reset = resetsAt === undefined ? {} : { resetsAt }
  await writeState(
    destination,
    refusalPath(at, candidate.id),
    {
      at,
      stage: 'triage',
      item: candidate.id,
      url: candidate.url,
      role: role.name,
      ...(seat === undefined ? {} : { seat }),
      ...reset,
      window,
      matched: refusal.matched,
      ...(refusal.exit === undefined ? {} : { exit: refusal.exit }),
      returned: refusal.returned,
      envelope: evidence.kept,
      leftOut: evidence.leftOut,
      unlistedLimitFields: evidence.unlisted,
    },
    `Triage refusal record for ${candidate.id}`,
  ).catch((error: unknown) => {
    report.failures.push(failureOf(`could not write the record of the refused triage call about ${candidate.id}`, error))
  })
  if (seat === undefined) return
  await recordObservation(destination, { at, seat, window, percentUsed: 100, ...reset, source: 'limit' }).catch(
    (error: unknown) => {
      report.failures.push(failureOf(`could not write the observation that seat "${seat}" is full`, error))
    },
  )
}

export const DECISIONS_PATH = 'decisions.ndjson'

/** Records the candidates the bound on carrying gave up. No later cycle names one unless its item changes. */
async function recordShed(destination: string, role: Role, shed: readonly ShedCandidate[]): Promise<void> {
  await appendRecord(
    destination,
    DECISIONS_PATH,
    { role: role.name, stoppedCarrying: shed },
    `Candidates ${role.name} stopped carrying`,
  )
}

/**
 * Writes what triage decided, skips included.
 *
 * A skip is the more useful record of the two. Whether a lane is doing its job, and whether
 * the model is earning what it costs, are questions about what was *rejected* — and printing
 * that to a terminal nobody kept means the ratio can only ever be estimated afterwards.
 *
 * One line per cycle rather than one per candidate: the interesting quantity is the shape of
 * the funnel, and a line per candidate would bury it in a repository people read with `git`.
 */
export async function recordDecisions(
  destination: string,
  role: Role,
  report: CycleReport,
  write: typeof appendRecord = appendRecord,
): Promise<void> {
  // A cycle whose only decision was a catch-up has no fresh items and no failures, and its
  // one decision would otherwise go unwritten — which is the cycle most worth a record.
  // A stopped cycle is recorded whatever it found: the record is where an operator tells a role
  // stuck on its configuration from one with nothing to do.
  if (
    report.fresh === 0 &&
    report.carried === 0 &&
    report.failures.length === 0 &&
    report.toCatchUp.length === 0 &&
    report.condition === undefined &&
    !report.toClaim.some((c) => c.directed === true)
  ) return
  // Both ages go on every entry, whatever its outcome. A person choosing which of the two an age
  // limit should read needs both for the items that were let through as well as the rejected ones.
  const decided = ({ id, ageDays, idleDays }: Candidate) => ({ item: id, ageDays, idleDays })
  await write(
    destination,
    DECISIONS_PATH,
    {
      role: role.name,
      returned: report.returned,
      fresh: report.fresh,
      ...(report.carried === 0 ? {} : { carried: report.carried }),
      coldStart: report.coldStart,
      skippedUniversal: report.skippedUniversal,
      skippedLane: report.skippedLane,
      skippedDeferred: report.skippedDeferred,
      skippedStopped: report.skippedStopped,
      skippedUnreadable: report.skippedUnreadable,
      triaged: report.triaged,
      ...(report.untriaged.length === 0 ? {} : { untriaged: report.untriaged.length }),
      ...(report.heldPool === undefined ? {} : { heldPool: report.heldPool }),
      ...(report.condition === undefined
        ? {}
        : {
            condition: {
              key: report.condition.key,
              state: report.condition.state,
              count: report.condition.count,
              since: report.condition.first,
              ...(report.condition.probeAt === undefined ? {} : { probeAt: report.condition.probeAt }),
              cure: cureFor(report.condition.key),
            },
          }),
      claimed: report.toClaim.length,
      triageCostUsd: Number(report.triageCostUsd.toFixed(4)),
      ...(report.triageCostUnreported > 0 ? { triageCostUnreported: report.triageCostUnreported } : {}),
      ...(report.triageSeat === undefined ? {} : { seat: report.triageSeat }),
      decisions: [
        ...report.skipped.map((s) => ({ ...decided(s.candidate), stage: s.stage, outcome: 'skip', reason: s.reason })),
        // A catch-up is decided at the universal stage and reaches neither of the other two
        // lists, so without this it is the one decision a cycle makes and never records —
        // and the skip ratio the record exists to make determinable would be short by it.
        ...report.toCatchUp.map((c) => ({
          ...decided(c.candidate), stage: 'catch-up', outcome: 'proceed', reason: c.reason,
        })),
        ...report.verdicts.map((v) => ({ ...decided(v.candidate), stage: 'model', outcome: v.outcome, reason: v.reason })),
        // A directed item reaches no stage that records it, so it is named here.
        ...report.toClaim
          .filter((c) => c.directed === true)
          .map((c) => ({ ...decided(c.candidate), stage: 'directed', outcome: 'proceed', reason: c.reason })),
        // Recorded so the items are named rather than only counted, and as their own outcome:
        // reading one of these back as a skip would say triage decided something about it.
        ...report.untriaged.map((u) => ({ ...decided(u.candidate), stage: 'model', outcome: 'untriaged', reason: u.reason })),
      ],
      ...(report.failures.length > 0 ? { failures: report.failures.map((f) => f.entry) } : {}),
    },
    `Triage decisions for ${role.name}`,
  )
}
