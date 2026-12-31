import type { Candidate, Comment, Discussion, Mention, MentionSurface } from './adapter.js'
import { answerPrompt, answerSystemPrompt, type RelatedIssue } from './answer-prompt.js'
import { credentialCure, credentialFingerprint, type MentionMark, type TokenSource } from './budget.js'
import { cutTo } from './comments.js'
import { faultKind } from './conditions.js'
import {
  DEFAULT_LIMITS, denialsFrom, EXECUTION_MODEL, ExecutionError, type ExecutionResult, type Limits, spendByModel,
  usageLimit, usageOf, workerEnv, type WorkerOutput, type WorkerRunner, type WorkerUsage,
} from './execute.js'
import { type AnswerRuns, botsOn, type HandedOn, isMention, replyTo, stopsOn, type Visibility } from './mentions.js'
import type { Role } from './role.js'
import { type TreeProvider, withTree } from './worktree.js'

/**
 * The most of a worker's answer that is posted. GitHub refuses a comment past 65,536 characters, and
 * the marks that keep a reply from notifying anybody can double an answer's length.
 */
const REPLY_ROOM = 30_000

/**
 * Why a run's worker was ended from outside: the process is stopping its workers, or the file of the
 * run's seat was removed. Abort the run's signal with one of these as its reason.
 */
export type Ended = 'process' | 'seat'

export interface AnswerOptions {
  role: Role
  /** The Igor's account, as the tracker spells a comment's author. */
  identity: string
  /** The accounts of the other Igors known to the process. The reply is worded so that none would obey it as a stop. */
  igors: readonly string[]
  provider: TreeProvider
  worker: WorkerRunner
  seat?: string
  seatToken?: TokenSource
  /** The lore this run may have, already filtered for the item's repository. */
  lore: string
  /** The tracker, with nothing kept from an earlier read. */
  surface(): MentionSurface
  /** Throws where the visibility could not be read. */
  visibility(repo: string): Promise<Visibility>
  /** Set where another run of this process is working the item: when that run began. See `workSince`. */
  workSince?: string
  model?: string
  limits?: Partial<Limits>
  signal?: AbortSignal
  /** Writes the run's row to the execution log. */
  record(result: ExecutionResult): Promise<void>
  notice(error: unknown): void
}

/** A run of the process, with what `workSince` needs to know of it. */
export interface LiveRun {
  /** The id of its item. */
  item: string
  began: string
  answers: boolean
}

/** Whether the item is a pull request that this Igor opened. */
const isOwn = (item: Candidate, identity: string): boolean => item.pullRequest !== undefined && item.author === identity

/**
 * When the process's first run now working the item began, or none. A run that answers a mention does
 * not work the item. On a pull request this Igor opened, a run on an issue that the pull request
 * closes counts too.
 */
export function workSince(item: Candidate, identity: string, runs: readonly LiveRun[]): string | undefined {
  const issues = isOwn(item, identity) ? item.pullRequest!.closes.map((i) => `${item.tracker}:${i.repo}#${i.native}`) : []
  const ids = new Set([item.id, ...issues].map((id) => id.toLowerCase()))
  return runs.filter((r) => !r.answers && ids.has(r.item.toLowerCase())).map((r) => r.began).sort()[0]
}

/** What the worker's part of a run came to, before anything is posted. */
interface Worked {
  /** Set where there is an answer to post. */
  answer?: string
  /** Set where the seat had nothing left to spend. */
  spent?: true
  /** What the worker's part adds to the run's row in the execution log. */
  row: Omit<ExecutionResult, 'outcome' | 'reason'>
  /** Why there is no answer, for the row only: it can name a key, a command or a path. */
  why?: string
}

/**
 * Answers one mention: runs a worker on its item, and posts its answer or, where the worker gave none,
 * a reply saying so. It posts nothing where the run was ended from outside, the seat was spent, someone
 * stopped this Igor on the item meanwhile, or the item could not be read again. It takes no claim and
 * publishes nothing else.
 *
 * Returns what the mention became, or `taken` where a run of the process has it or answered it.
 * Never throws, and `runs` always learns how the run ended.
 */
export async function answerMention(
  runs: AnswerRuns,
  handed: HandedOn,
  options: AnswerOptions,
): Promise<MentionMark['state'] | 'taken'> {
  const mention = handed.candidate.requester
  if (!runs.begin(mention, handed.discussion)) return 'taken'
  let state: MentionMark['state'] = 'waiting'
  try {
    const worked = await work(handed, options)
    const ended = await finish(handed, options, worked)
    state = ended.state
    // Where the process stopped its workers, write no row: another process may serve the role by now, and
    // only the one that serves it writes its state. The reply was not posted either.
    if (ended.by !== 'process') {
      const { id, link, author } = mention
      await options.record({ ...worked.row, ...ended.row, mention: { id, link, state, requester: author } })
    }
  } catch (error) {
    options.notice(error)
  } finally {
    const at = await Promise.resolve().then(() => options.surface().time()).catch(() => new Date().toISOString())
    runs.end(mention.id, state, at)
  }
  return state
}

interface Finished {
  state: MentionMark['state']
  by?: Ended
  row: Pick<ExecutionResult, 'outcome' | 'reason' | 'stopped' | 'stop'>
}

/** Posts the reply the run owes, if any, and says what became of the mention. */
async function finish({ candidate, discussion }: HandedOn, options: AnswerOptions, worked: Worked): Promise<Finished> {
  const { identity, signal } = options
  const mention = candidate.requester
  const failed = worked.answer === undefined
  const ended = (): Finished | undefined => {
    if (signal?.aborted !== true) return undefined
    const by: Ended = signal.reason === 'seat' ? 'seat' : 'process'
    return { state: 'waiting', by, row: { outcome: 'refused', reason: by === 'seat' ? 'its seat’s file was removed' : 'the process stopped its workers' } }
  }
  const before = ended()
  if (before !== undefined) return before
  if (worked.spent) return { state: 'waiting', row: { outcome: 'budget', reason: worked.why! } }

  const surface = options.surface()
  let now: Discussion
  try {
    now = await surface.discussion(mention)
  } catch (error) {
    return ended() ?? { state: 'waiting', row: { outcome: 'failed', reason: `the item could not be read for a stop before the reply: ${messageOf(error)}` } }
  }
  // The read above takes time, so check again whether the run was ended from outside. A process that ended
  // its workers writes no row, so it comes before a stop, which writes one. A removed seat file comes after
  // the stop, which settles the mention for good.
  const since = ended()
  if (since?.by === 'process') return since
  // This Igor's own receipt, its comment that it saw a stop, is no new stop: it can be posted after the
  // cycle read the item, for a stop that the cycle saw. Every entry in `removals` made since the cycle's
  // read is a stop, since this run was at work.
  const known = new Set(stopsOn(discussion, identity).map((s) => s.key))
  const stop = stopsOn(now, identity).find((s) => !s.receipt && !known.has(s.key))
  if (stop !== undefined) {
    const { by, at } = stop
    return {
      state: 'answered',
      row: {
        outcome: 'refused', stopped: true, stop: { ...(by === undefined ? {} : { by }), at },
        reason: 'someone stopped this Igor on the item before the reply',
      },
    }
  }
  if (since !== undefined) return since

  const cause = faultKind(worked.row.cures?.find((key) => !key.startsWith('role:')))
  const text = failed
    ? `I could not answer this (cause: ${cause}). Once that is fixed, mention me again for an answer.`
    : cutTo(worked.answer!, REPLY_ROOM)
  try {
    await surface.reply(mention, replyTo(mention, text), [...new Set([...options.igors, ...botsOn(now)])])
  } catch (error) {
    return { state: 'unanswerable', row: { outcome: 'failed', reason: `the reply could not be posted: ${messageOf(error)}` } }
  }
  return failed
    ? { state: 'answered', row: { outcome: 'failed', reason: worked.why! } }
    : { state: 'answered', row: { outcome: 'produced', reason: 'answered a mention' } }
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** Runs the worker in a checkout that is thrown away. */
async function work({ candidate, discussion }: HandedOn, options: AnswerOptions): Promise<Worked> {
  const { role, seat } = options
  const mention = candidate.requester
  const cures = new Set<string>()
  let session: string | undefined
  let credential: string | undefined
  let started = false
  const observed: WorkerUsage = { assistantTurns: 0, cacheReadTokensPeak: 0 }

  /** `finished` is true where the worker exited zero. */
  const row = (output: WorkerOutput | undefined, commands: readonly string[], finished: boolean): Worked['row'] => {
    // Where the run was given no commands, a refused one says nothing of the role's settings.
    const denials = denialsFrom(output?.permission_denials, role.name).map(({ cure, ...denial }) => ({
      ...denial, ...(cure === undefined || commands.length === 0 ? {} : { cure }),
    }))
    for (const { cure } of denials) if (cure !== undefined) cures.add(cure)
    const key = seat === undefined ? undefined : credentialCure(seat)
    const failed = finished ? output?.is_error === true : output?.is_error !== false
    const refused = key !== undefined && failed && Number(output?.api_error_status) === 401
    if (refused) cures.add(key)
    const reported = output?.total_cost_usd
    const cost = typeof reported === 'number' && Number.isFinite(reported) ? reported : undefined
    const models = spendByModel(output?.modelUsage)
    return {
      changed: [], refusals: [], transcript: typeof output?.result === 'string' ? output.result : '',
      costUsd: cost,
      ...(cost === undefined && started ? { usage: { ...observed } } : {}),
      ...(models.length === 0 ? {} : { models }),
      ...(output?.stop_reason === undefined ? {} : { stopReason: output.stop_reason }),
      ...(denials.length === 0 ? {} : { denials }),
      ...(cures.size === 0 ? {} : { cures: [...cures] }),
      ...(refused && credential !== undefined ? { tokenFingerprint: credential } : {}),
      ...(session === undefined ? {} : { session }),
      ...(started ? {} : { workerless: true as const }),
      ...(!failed || output?.api_error_status == null ? {} : { apiErrorStatus: output.api_error_status }),
      ...(!failed || output?.terminal_reason === undefined ? {} : { terminalReason: output.terminal_reason }),
    }
  }
  const spentOut = (output: WorkerOutput, commands: readonly string[], finished: boolean): Worked | undefined => {
    const limit = usageLimit(output)
    if (limit === undefined) return undefined
    return {
      spent: true, why: 'the seat ran out of capacity',
      row: { ...row(output, commands, finished), limitEnvelope: output, ...(limit.resetsAt === undefined ? {} : { resetsAt: limit.resetsAt }) },
    }
  }

  let commands: readonly string[] = role.commands
  try {
    const related = await relatedIssue(candidate, options)
    const ref = candidate.pullRequest === undefined ? undefined : `refs/pull/${candidate.native}/head`
    return await withTree(options.provider, candidate.repo, async (tree) => {
      if (ref !== undefined && commands.length > 0) {
        const head = await tree.head?.()
        const trusted = head !== undefined && (await options.surface().trusts(mention, head).catch(() => false))
        if (!trusted) commands = []
      }
      const env = await workerEnv(options.seatToken, process.env, seat)
      credential = credentialFingerprint(env)
      started = true
      const output = await options.worker({
        cwd: tree.path,
        system: answerSystemPrompt(role, commands, options.lore),
        prompt: answerPrompt(role, {
          item: candidate, heldBy: mention.kind === 'body' ? 'body' : 'comment', mention: commentOf(mention, discussion),
          comments: discussion.comments, thread: threadOf(mention, discussion), own: isOwn(candidate, options.identity),
          ...(related === undefined ? {} : { relatedIssue: related }),
          ...(options.workSince === undefined ? {} : { workSince: options.workSince }),
        }),
        model: options.model ?? EXECUTION_MODEL,
        limits: { ...DEFAULT_LIMITS, ...options.limits },
        env,
        allowedTools: commands.map((c) => `Bash(${c})`),
        onEvent: (event) => {
          if (typeof event.session_id === 'string' && event.session_id !== '') session = event.session_id
          if (event.type !== 'assistant') return
          observed.assistantTurns += 1
          const read = usageOf(event)?.['cache_read_input_tokens']
          if (typeof read === 'number') observed.cacheReadTokensPeak = Math.max(observed.cacheReadTokensPeak, read)
        },
        ...(options.signal === undefined ? {} : { signal: options.signal }),
      })
      const spent = spentOut(output, commands, true)
      if (spent !== undefined) return spent
      const answer = typeof output.result === 'string' ? output.result.trim() : ''
      if (output.is_error === true) return { row: row(output, commands, true), why: 'the worker reported an error' }
      if (answer === '') return { row: row(output, commands, true), why: 'the worker gave no answer' }
      return { answer, row: row(output, commands, true) }
    }, ref)
  } catch (error) {
    const output = error instanceof ExecutionError ? error.output : undefined
    if (error instanceof ExecutionError && error.cure !== undefined) cures.add(error.cure)
    return (output === undefined ? undefined : spentOut(output, commands, false)) ?? { row: row(output, commands, false), why: messageOf(error) }
  }
}

/**
 * The mention as a comment. Its words and time are the mention's own. A review's verdict, and the
 * file and line of a comment on a diff, come from the item's comments.
 */
function commentOf(mention: Mention, discussion: Discussion): Comment {
  const listed = discussion.comments.find((c) => isMention(c, mention))
  const { author, postedAt: at, text: body, link, accounts } = mention
  return { ...listed, author, at, body, link, accounts }
}

/** The links of the comments in the thread on a diff that the mention is in. */
function threadOf(mention: Mention, { comments }: Discussion): string[] {
  const thread = comments.find((c) => isMention(c, mention))?.thread
  return thread === undefined ? [] : comments.flatMap((c) => (c.thread === thread && c.link !== undefined ? [c.link] : []))
}

/**
 * The issue that this Igor's own pull request is for, as the worker's prompt gives it. One in another
 * repository is given in full only where a read shows that repository public, since the reply could
 * show the issue to people who may not read it. One that cannot be read is given as a link.
 */
async function relatedIssue(item: Candidate, options: AnswerOptions): Promise<RelatedIssue | undefined> {
  const issue = isOwn(item, options.identity) ? item.pullRequest!.closes[0] : undefined
  if (issue === undefined) return undefined
  const { repo, native, url } = issue
  const readable =
    repo.toLowerCase() === item.repo.toLowerCase() || (await options.visibility(repo).catch(() => undefined)) === 'public'
  if (!readable) return { url }
  const read = await options.surface().discussion({ repo, native }).catch(() => undefined)
  return read === undefined ? { url } : { url, shown: { issue: read.item, comments: read.comments } }
}
