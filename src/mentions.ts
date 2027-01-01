import {
  type Comment,
  type Discussion,
  type LabelRemoval,
  type Mention,
  type MentionCandidate,
  mentionCandidate,
  type MentionRef,
  type MentionSurface,
} from './adapter.js'
import { STOPPED_MARKER } from './claiming.js'
import { idIn } from './comments.js'
import { mentionsAccount } from './github-text.js'
import type { Role } from './role.js'
import { isGoAhead, isStop } from './signals.js'

/** How far below its watermark each listing starts, since GitHub lists some changes late. */
export const MARGIN_MS = 150_000
/** How long every read of one kind must have failed before a mention is given up. */
export const GIVE_UP_MS = 24 * 60 * 60_000
/** How far back a source with no watermark looks, and the furthest that it looks in a repository new to its reads. */
export const LOOK_BACK_MS = 30 * 24 * 60 * 60_000

export type Visibility = 'public' | 'internal' | 'private'

/** The kinds of read without which no run may answer a mention at this cycle. Each has a 24-hour clock of its own. */
export type ReadKind = 'mention' | 'access' | 'files' | 'visibility' | 'comments'

/** What can hold a mention back, highest first. The highest that holds one decides its reply. */
export const CAUSES = ['stop', 'rule', 'seat', 'share', 'slots'] as const
export type Cause = (typeof CAUSES)[number]

/** One cause that holds a mention, with what its reply says. */
export type Hold =
  | { cause: 'stop' }
  /** `why` is what stops the role, in plain words, and no cure key. Absent for a rule on the item alone, which gets no reply. */
  | { cause: 'rule'; why?: string }
  /** `back` is when a seat returns. Absent where no hour can be stated, which gets no reply. */
  | { cause: 'seat'; back?: { at: string; approximate: boolean } }
  | { cause: 'share' }
  | { cause: 'slots' }

export type Path =
  | 'untouched' | 'ignored' | 'dropped' | 'kept off' | 'released' | 'skipped' | 'unhanded' | 'held' | 'handed on'

/** What a mention's item shows about the mention. */
export interface OnItem {
  /** This Igor posted a reply to the mention that does more than say why it waits. */
  answered: boolean
  /** The mention is a go-ahead that lifts a stop. */
  liftsStop: boolean
}

/** What is known of a mention at a cycle. A fact left undefined has not been read. */
export interface Facts {
  store: Visibility | 'failed'
  /** Whether the role answers mentions at all. */
  answers: boolean
  waiting: boolean
  /** A run of this process is answering it. */
  running: boolean
  /** The execution log says it is answered or unanswerable. */
  settled: boolean
  read?: 'failed' | { bot: boolean; names: boolean; stop: boolean }
  access?: 'write' | 'none' | 'failed'
  /** Whether it is on an open pull request in the lore store that changes a seat file. */
  seatFile?: boolean | 'failed'
  repo?: { mismatch: boolean } | 'failed'
  item?: 'failed' | OnItem
  /** The kinds of read that failed this cycle and have failed for 24 hours. */
  exhausted: ReadonlySet<ReadKind>
  /** The highest cause that holds it, or `none`. */
  cause?: Cause | 'none'
}

export type Need = 'read' | 'access' | 'seatFile' | 'repo' | 'item' | 'cause'

/**
 * The path a mention takes at a cycle, or the one fact that has to be read before that can be told.
 *
 * **This is the only place that decides what becomes of a mention: whether it waits, is let go or goes
 * to a run.** Its caller reads the facts it asks for and does what the path says. A rule added anywhere else would
 * have to repeat this order, and the order is what keeps a private repository's mention out of a
 * public store and a mention from being answered twice. `Mentions.tla` checks the same order.
 */
export function pathOf(f: Facts): { path: Path } | { need: Need } {
  if (f.store === 'failed') return { path: 'untouched' }
  if (!f.answers) return { path: 'ignored' }

  if (!f.waiting) {
    if (f.read === undefined) return { need: 'read' }
    if (f.read !== 'failed' && (f.read.bot || !f.read.names || f.read.stop)) return { path: 'ignored' }
    if (f.access === undefined) return { need: 'access' }
    if (f.access === 'none') return { path: 'ignored' }
    if (f.seatFile === undefined) return { need: 'seatFile' }
    if (f.seatFile === true) return { path: 'ignored' }
  }

  if (f.repo === undefined) return { need: 'repo' }
  if (f.repo === 'failed' && f.store !== 'private') {
    return { path: f.waiting && f.exhausted.has('visibility') ? 'dropped' : 'kept off' }
  }
  if (f.repo !== 'failed' && f.repo.mismatch) return { path: 'dropped' }

  if (f.running || f.settled) return { path: 'skipped' }

  if (f.read === undefined) return { need: 'read' }
  // A read that failed says nothing of who wrote the mention, so there is nobody whose access to read.
  if (f.read !== 'failed' && f.access === undefined) return { need: 'access' }
  if (f.seatFile === undefined) return { need: 'seatFile' }
  if (f.item === undefined) return { need: 'item' }
  const liftsStop = f.item !== 'failed' && f.item.liftsStop
  if (!f.waiting && liftsStop) return { path: 'ignored' }
  if (f.item !== 'failed' && f.item.answered) return { path: 'skipped' }

  const cannotBeAnswered =
    f.access === 'none' || f.seatFile === true || liftsStop || (f.read !== 'failed' && (!f.read.names || f.read.stop))
  if (f.waiting && (cannotBeAnswered || f.exhausted.size > 0)) return { path: 'released' }

  if ([f.read, f.access, f.seatFile, f.repo, f.item].includes('failed')) return { path: 'unhanded' }
  if (f.cause === undefined) return { need: 'cause' }
  return { path: f.cause === 'none' ? 'handed on' : 'held' }
}

const instant = (iso: string): number => {
  const at = Date.parse(iso)
  return Number.isNaN(at) ? -Infinity : at
}

/** A stop aimed at this Igor: a comment, or somebody else's removal of its label. `stopsOn` says which removals count. */
export interface Stop {
  /** What tells it from every other stop on the item. */
  key: string
  at: string
  /** The login of whoever made it. Absent where the tracker no longer names that account. */
  by?: string
  /** Set on this Igor's own receipt for a stop. */
  receipt?: true
}

/**
 * Whether the comment is the mention. By id, since the two are read apart, and a repository renamed
 * between the reads gives the same comment another link.
 */
export const isMention = (comment: Comment, mention: Pick<Comment, 'link'>): boolean =>
  comment.link !== undefined && mention.link !== undefined && idIn(comment.link) === idIn(mention.link)

/**
 * What tells one comment from another, in every read of an item: its link's id, or its time and words where
 * the surface gives no link. By id, a stop whose words are edited later is still the same stop.
 */
const commentKey = (comment: Comment): string => (comment.link === undefined ? `${comment.at} ${comment.body}` : idIn(comment.link))

/**
 * Every stop on the item, oldest first. The comment in which this Igor says that it saw a stop
 * counts as one too, so that the cooldown runs from it. `counts` says which removals of the label are
 * stops. Without it all are, for a caller that must miss none.
 */
export function stopsOn(discussion: Discussion, identity: string, counts: (removal: LabelRemoval) => boolean = () => true): Stop[] {
  const said = discussion.comments
    .flatMap((c): Stop[] => {
      const stop = { key: commentKey(c), at: c.at, ...(c.author === '' ? {} : { by: c.author }) }
      if (c.author === identity && c.body.includes(STOPPED_MARKER)) return [{ ...stop, receipt: true }]
      return isStop(c.body, identity, c.accounts) ? [stop] : []
    })
  const removed = discussion.removals.filter(counts).map(({ id, at, by }) => ({ key: `event ${id}`, at, ...(by === undefined ? {} : { by }) }))
  return [...said, ...removed].sort((a, b) => instant(a.at) - instant(b.at))
}

/**
 * The stop in the discussion that is still in force at `at`, or none. A cycle passes the time it began
 * and reads the item later, so the discussion can hold a stop said after `at`. That one is in force too.
 * A stop is over once the role's cooldown has run out, once a later comment by anybody but this Igor is
 * a go-ahead and not itself a stop, or once a person put the Igor's label on after the stop. A stop
 * counts even where this Igor has not claimed the item, since a mention is answered without a claim.
 */
function stopInForce(
  discussion: Discussion,
  { identity, cooldownMinutes, counts }: { identity: string; cooldownMinutes: number; counts: (removal: LabelRemoval) => boolean },
  at: number,
): Stop | undefined {
  const { comments, handedOver } = discussion
  const stop = stopsOn(discussion, identity, counts).at(-1)
  if (stop === undefined || at - instant(stop.at) >= cooldownMinutes * 60_000) return undefined
  if (handedOver.some((put) => instant(put) > instant(stop.at))) return undefined
  const from = comments.findIndex((c) => commentKey(c) === stop.key)
  const lifted = comments.some(
    (c, i) =>
      (from === -1 ? instant(c.at) > instant(stop.at) : i > from) &&
      c.author !== identity && !isStop(c.body, identity, c.accounts) && isGoAhead(c.body, identity, c.accounts),
  )
  return lifted ? undefined : stop
}

/** Opens each reply to a mention, and says which cause a wait reply is for. The rest of a reply is never read. */
const REPLY_LINE = /^In reply to (\S+)(?: <!-- igor:waits:(\w+) -->)?$/

/**
 * The body of a reply to a mention. Only `waits` keeps a reply from being the mention's answer.
 * `text` may be a worker's, so this breaks up each `<!--` in it. Igor marks its own comments with
 * HTML comments, such as a stop's receipt, and would take a worker's copy of such a mark for its own.
 */
export function replyTo(mention: Pick<MentionRef, 'link'>, text: string, waits?: Cause): string {
  const said = text.replaceAll('<!--', '<\u200B!--')
  return `In reply to ${mention.link}${waits === undefined ? '' : ` <!-- igor:waits:${waits} -->`}\n\n${said}`
}

/**
 * What tells one mention's link from another's on the same item. The rest of a link changes where
 * the repository is renamed.
 */
const linkKey = (link: string): string => /#.+$/.exec(link)?.[0] ?? 'the item'

/** This Igor's replies to the mention: whether one answers it, and the causes the others named. */
function repliesTo(mention: MentionRef, discussion: Discussion, identity: string): { answered: boolean; told: Set<string> } {
  const told = new Set<string>()
  let answered = false
  for (const comment of discussion.comments) {
    if (comment.author !== identity) continue
    const found = REPLY_LINE.exec(comment.body.split(/\r?\n/, 1)[0]!)
    if (found === null || linkKey(found[1]!) !== linkKey(mention.link)) continue
    if (found[2] === undefined) answered = true
    else told.add(found[2])
  }
  return { answered, told }
}

/** What tells one item from another, though its repository is renamed. */
const itemOf = ({ repoId, native }: Pick<MentionRef, 'repoId' | 'native'>): string => `${repoId}#${native}`

/**
 * The mentions this process's runs answer or answered. One process serves a role, so this memory is
 * what keeps a mention to one run at a time, even after the state branch is lost.
 */
export class AnswerRuns {
  private readonly runs = new Map<string, 'going' | 'settled'>()
  /**
   * Every run so far: its item, the removals of the label known to the cycle that handed on its mention,
   * and when it ended. Never drop a run, however old. Without it, a label taken off during the run would
   * no longer count as a stop. A go-ahead that lifted that stop would then look like a request and be
   * answered, and a cycle can first read a go-ahead long after it was posted.
   */
  private readonly spans: { id: string; item: string; before: ReadonlySet<number>; ended?: number }[] = []

  /**
   * Takes the mention for a run. False where one of the process's runs has it, answered it, or marked it
   * unanswerable. `read` is its item as the cycle read it.
   */
  begin(mention: Pick<MentionRef, 'id' | 'repoId' | 'native'>, read: Pick<Discussion, 'removals'>): boolean {
    const { id } = mention
    if (this.runs.has(id)) return false
    this.runs.set(id, 'going')
    this.spans.push({ id, item: itemOf(mention), before: new Set(read.removals.map((r) => r.id)) })
    return true
  }

  /**
   * Call this for every run that `begin` allowed, whatever ended it. `at` is when, by the tracker's clock,
   * since `during` compares it with the tracker's times. A mention left waiting may get another run.
   */
  end(id: string, state: 'answered' | 'unanswerable' | 'waiting', at: string): void {
    const span = this.spans.find((s) => s.id === id && s.ended === undefined)
    if (span !== undefined) span.ended = instant(at)
    if (state === 'waiting') this.runs.delete(id)
    else this.runs.set(id, 'settled')
  }

  /**
   * Whether the label was taken off the mention's item during one of the runs there: after the cycle that
   * led to the run read the item, and before the run ended.
   */
  during(removal: LabelRemoval, mention: Pick<MentionRef, 'repoId' | 'native'>): boolean {
    return this.spans.some((s) =>
      s.item === itemOf(mention) && !s.before.has(removal.id) && (s.ended === undefined || instant(removal.at) <= s.ended))
  }

  going(id: string): boolean {
    return this.runs.get(id) === 'going'
  }

  settled(id: string): boolean {
    return this.runs.get(id) === 'settled'
  }
}

/** A waiting mention as the state branch keeps it: how to read it again, and when each kind of read began to fail. */
export interface Waiting extends MentionRef {
  failing?: Partial<Record<ReadKind, string>>
  /** Found by a rebuild that could not read its item, so whether a stop follows it is still to be read. */
  rebuilt?: true
}

export interface MentionState {
  /** Absent where the next cycle must rebuild the waiting set. */
  watermark?: string
  waiting: Waiting[]
}

/** What the source needs from outside it. */
export interface MentionDeps {
  role: Role
  /** The Igor's account, as the tracker spells a comment's author. */
  identity: string
  /** The lore store's repository. */
  store: string
  /** The tracker, with nothing kept from an earlier cycle. */
  surface(): MentionSurface
  /** Throws where the visibility could not be read. */
  visibility(repo: string): Promise<Visibility>
  /** Whether a store of one visibility must not record a repository of the other. */
  mismatch(store: Visibility, worked: Visibility): boolean
  /** Everything but a stop that holds this mention back now, in any order. */
  holds(mention: Mention, item: Discussion): Promise<Hold[]>
  runs: AnswerRuns
  /** The ids of the mentions that the execution log says are answered or unanswerable. Throws where it could not be read. */
  settled(): Promise<ReadonlySet<string>>
  /** Undefined where the state branch or the file is gone. Throws where it could not be read. */
  readState(): Promise<MentionState | undefined>
  /**
   * Writes `next`, which a cycle made from `read`, the state that `readState` gave it, to the role's
   * mentions file. Where another process has written that file since, writes `keepingOthers`'s merge.
   */
  writeState(read: MentionState | undefined, next: MentionState): Promise<void>
  /** Marks a mention unanswerable in the execution log, in a record that no reader counts as a run. */
  recordReleased(mention: MentionRef): Promise<void>
}

/** A mention to answer, with its item as this cycle read it. */
export interface HandedOn {
  candidate: MentionCandidate
  discussion: Discussion
}

/**
 * What a cycle did, for the host's output. Never write it to the state branch: it may name a
 * repository that is more private than the store.
 */
export interface MentionReport {
  handedOn: string[]
  held: { link: string; cause: Cause; replied: boolean }[]
  unhanded: { link: string; failed: ReadKind[] }[]
  released: { link: string; why: string }[]
  dropped: string[]
  /** New mentions the watermark moved past, their repository's visibility unread for 24 hours. */
  passed: string[]
  /** Waiting mentions that stopped waiting because the role answers none any more. */
  stoppedWaiting: string[]
  failures: string[]
}

/**
 * The state that a cycle should write, given `read`, the state it began from, `next`, the state it
 * made of that, and `held`, what the file holds now.
 *
 * That is `next` where the file still holds what the cycle read, or is gone. Otherwise another process of
 * the role has written it since the read. Then each waiting mention which that process added is kept, and
 * the watermark is the earlier of `next`'s and `held`'s. Where either has no watermark, none is written,
 * so that the next cycle rebuilds the waiting set. This keeps a mention that only one of the two processes
 * has seen. A later cycle may list an answered mention again, but the execution log shows that it was
 * answered, so the mention gets no second answer.
 */
export function keepingOthers(read: MentionState | undefined, next: MentionState, held: MentionState | undefined): MentionState {
  if (held === undefined || JSON.stringify(held) === JSON.stringify(read)) return next
  const known = new Set([...(read?.waiting ?? []), ...next.waiting].map((w) => w.id))
  const marks = [next.watermark, held.watermark]
  const watermark = marks.includes(undefined) ? undefined : marks.reduce((a, b) => (instant(b!) < instant(a!) ? b : a))
  return { ...(watermark === undefined ? {} : { watermark }), waiting: [...next.waiting, ...held.waiting.filter((w) => !known.has(w.id))] }
}

const why = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** Whether the role answers mentions. */
export const answersMentions = (role: Role): boolean => role.allow.includes('comment') && role.conversationShare !== 0

/**
 * Finds the mentions of one role's Igor and chooses what happens to each, once per cycle. Keep one
 * for as long as the process serves the role: it remembers which repositories it has read and how
 * long some visibility reads have failed.
 */
export class MentionsSource {
  /** When the visibility reads of a mention's repository began to fail, where the state branch must not say so. */
  private readonly unseen = new Map<string, string>()
  /** The repositories read because the App opened something there. One that is not here yet is read further back. */
  private readonly joined = new Set<string>()

  constructor(private readonly deps: MentionDeps) {}

  async cycle(): Promise<{ handedOn: HandedOn[]; report: MentionReport }> {
    const { deps } = this
    const report: MentionReport = {
      handedOn: [], held: [], unhanded: [], released: [], dropped: [], passed: [], stoppedWaiting: [], failures: [],
    }
    const handedOn: HandedOn[] = []
    let store: Visibility
    try {
      store = await deps.visibility(deps.store)
    } catch (error) {
      report.failures.push(`no mention was read: the visibility of ${deps.store} could not be: ${why(error)}`)
      return { handedOn, report }
    }

    const surface = deps.surface()
    let began: string
    let settled: ReadonlySet<string>
    let state: MentionState | undefined
    try {
      ;[began, settled, state] = await Promise.all([surface.time(), deps.settled(), deps.readState()])
    } catch (error) {
      report.failures.push(`no mention was read: ${why(error)}`)
      return { handedOn, report }
    }
    const now = instant(began)
    const before = new Map((state?.waiting ?? []).map((w) => [w.id, w]))
    const listed = answersMentions(deps.role)
      ? await this.list(surface, state?.watermark, now, report)
      : { mentions: [], whole: true, joining: [] }

    const waiting: Waiting[] = []
    /** When the new mentions that hold the watermark back last changed. */
    const holding: string[] = []
    const found = new Map(listed.mentions.map((m) => [m.id, m]))
    for (const ref of [...before.values(), ...[...found.values()].filter((m) => !before.has(m.id))]) {
      const kept = before.get(ref.id)
      const judged = await this.judge(surface, ref, found.get(ref.id), kept, {
        store, now, settled: settled.has(ref.id) || deps.runs.settled(ref.id), rebuilding: state?.watermark === undefined,
      })
      const { path, mention, discussion, failing } = judged
      const { link } = mention ?? ref
      const wait = (): void => void waiting.push(entry(mention ?? ref, failing, judged.rebuilt))
      switch (path) {
        case 'untouched':
          break
        case 'ignored':
          if (kept !== undefined) report.stoppedWaiting.push(link)
          break
        case 'dropped':
          report.dropped.push(link)
          break
        case 'kept off':
          if (kept !== undefined) {
            if (!judged.settled) wait()
          } else if (judged.exhausted.has('visibility')) report.passed.push(link)
          else holding.push(found.get(ref.id)!.changedAt)
          break
        case 'released':
          try {
            await deps.recordReleased(mention ?? ref)
            report.released.push({ link, why: judged.why })
          } catch (error) {
            // Kept, so that the next cycle records it: gone from the set with no record, it is lost.
            wait()
            report.failures.push(`${link}: could not be marked unanswerable: ${why(error)}`)
          }
          break
        case 'skipped':
          if (!judged.settled) wait()
          break
        case 'unhanded':
          wait()
          report.unhanded.push({ link, failed: judged.failed })
          break
        case 'held': {
          wait()
          const replied = await this.tellWhy(surface, mention!, discussion!, judged.hold!, report)
          report.held.push({ link, cause: judged.hold!.cause, replied })
          break
        }
        case 'handed on':
          wait()
          handedOn.push({ candidate: mentionCandidate(discussion!.item, mention!, now), discussion: discussion! })
          report.handedOn.push(link)
          break
      }
    }

    // A clock ends once no cycle finds its mention. Were it kept, the mention, found again later, would
    // be given up too soon.
    if (listed.whole) for (const id of this.unseen.keys()) if (!before.has(id) && !found.has(id)) this.unseen.delete(id)
    const watermark = nextWatermark(state?.watermark, began, listed.whole, holding)
    try {
      await deps.writeState(state, { ...(watermark === undefined ? {} : { watermark }), waiting })
      // Not before the write: where it fails, the next cycle must read these repositories that far back again.
      for (const repo of listed.joining) this.joined.add(repo)
    } catch (error) {
      report.failures.push(`the waiting mentions could not be kept, so the next cycle lists them again: ${why(error)}`)
    }
    return { handedOn, report }
  }

  /** The mentions that changed since the watermark, and whether every listing was read. */
  private async list(
    surface: MentionSurface,
    watermark: string | undefined,
    now: number,
    report: MentionReport,
  ): Promise<{ mentions: Mention[]; whole: boolean; joining: string[] }> {
    const sources = [...new Set(this.deps.role.sources.filter((s) => s.tracker === 'github').map((s) => s.repo))]
    const lookBack = now - LOOK_BACK_MS
    const since = watermark === undefined ? lookBack : instant(watermark) - MARGIN_MS
    const iso = (at: number): string => new Date(at).toISOString()
    let whole = true
    const reads = sources.map((repo) => ({ repo, since, joins: false }))
    try {
      const opened = await surface.repositoriesOpenedIn(sources, watermark === undefined ? undefined : iso(since))
      for (const { repo, oldest } of opened) {
        const joins = !this.joined.has(repo.toLowerCase())
        reads.push({ repo, since: joins ? Math.min(since, Math.max(instant(oldest), lookBack)) : since, joins })
      }
      const still = new Set(opened.map(({ repo }) => repo.toLowerCase()))
      for (const repo of this.joined) if (!still.has(repo)) this.joined.delete(repo)
    } catch (error) {
      whole = false
      report.failures.push(`could not look for the repositories this Igor opened something in: ${why(error)}`)
    }
    const mentions: Mention[] = []
    const joining: string[] = []
    for (const read of reads) {
      try {
        mentions.push(...(await surface.mentionsSince(read.repo, iso(read.since), watermark === undefined ? 'openItems' : undefined)))
        if (read.joins) joining.push(read.repo.toLowerCase())
      } catch (error) {
        whole = false
        report.failures.push(`${read.repo}: could not list what changed: ${why(error)}`)
      }
    }
    return { mentions, whole, joining }
  }

  /** Reads what `pathOf` asks for until it names the mention's path. */
  private async judge(
    surface: MentionSurface,
    ref: MentionRef,
    listed: Mention | undefined,
    kept: Waiting | undefined,
    cycle: { store: Visibility; now: number; settled: boolean; rebuilding: boolean },
  ): Promise<Judged> {
    const { deps } = this
    const failing: Partial<Record<ReadKind, string>> = { ...kept?.failing }
    const exhausted = new Set<ReadKind>()
    const failed = new Set<ReadKind>()
    const secret = cycle.store !== 'private'
    let mention: Mention | undefined
    let discussion: Discussion | undefined
    let hold: Hold | undefined
    let rebuilt = kept?.rebuilt === true || (kept === undefined && cycle.rebuilding)
    let facts: Facts = {
      store: cycle.store, answers: answersMentions(deps.role), waiting: kept !== undefined,
      running: deps.runs.going(ref.id), settled: cycle.settled, exhausted,
    }
    if (secret) delete failing.visibility

    /** Runs a read of one kind, keeping that kind's clock. */
    const reading = async <T>(kind: ReadKind, read: () => Promise<T>): Promise<T | 'failed'> => {
      const outside = kind === 'visibility' && secret
      try {
        const answer = await read()
        delete failing[kind]
        if (kind === 'visibility') this.unseen.delete(ref.id)
        return answer
      } catch {
        const first = (outside ? this.unseen.get(ref.id) : failing[kind]) ?? new Date(cycle.now).toISOString()
        if (outside) this.unseen.set(ref.id, first)
        else failing[kind] = first
        failed.add(kind)
        if (cycle.now - instant(first) >= GIVE_UP_MS) exhausted.add(kind)
        return 'failed'
      }
    }

    const known: Record<Need, () => Promise<Partial<Facts>>> = {
      read: async () => {
        // One not waiting yet was read by the listing that found it.
        const read = await reading('mention', async () => (kept === undefined ? listed! : surface.readMention(ref)))
        if (read === 'failed') return { read }
        mention = read
        return {
          read: {
            bot: read.bot,
            names: mentionsAccount(read.text, deps.identity),
            stop: isStop(read.text, deps.identity, read.accounts),
          },
        }
      },
      access: async () => {
        const may = await reading('access', () => surface.mayWrite(mention!.repo, mention!.author))
        return { access: may === 'failed' ? 'failed' : may ? 'write' : 'none' }
      },
      seatFile: async () => {
        return { seatFile: await reading('files', () => surface.changesSeatFile(mention ?? ref, deps.store)) }
      },
      repo: async () => {
        const worked = await reading('visibility', () => deps.visibility((mention ?? ref).repo))
        return { repo: worked === 'failed' ? worked : { mismatch: deps.mismatch(cycle.store, worked) } }
      },
      item: async () => {
        const read = await reading('comments', () => surface.discussion(mention ?? ref))
        if (read === 'failed') return { item: read }
        discussion = read
        const stopped = rebuilt && stopsOn(read, deps.identity).some((s) => !s.receipt && s.key !== idIn(ref.link) && instant(s.at) >= instant(ref.postedAt))
        rebuilt = false
        return {
          item: {
            // Where the state branch was lost, a stop after the mention may have ended a run of it. A removal
            // of the label counts even where the item shows no claim, since a run that answers takes none.
            answered: stopped || repliesTo(ref, read, deps.identity).answered,
            liftsStop: mention !== undefined && this.liftsStop(mention, read),
          },
        }
      },
      cause: async () => {
        const stop = stopInForce(discussion!, this.stopRules(ref), cycle.now)
        const holds: Hold[] = stop === undefined ? await deps.holds(mention!, discussion!) : [{ cause: 'stop' }]
        const first = CAUSES.find((cause) => holds.some((h) => h.cause === cause))
        const ofCause = holds.filter((h) => h.cause === first)
        // One that a reply can explain comes before one it cannot.
        hold = ofCause.find((h) => waitText(deps.role, h) !== undefined) ?? ofCause[0]
        return { cause: hold?.cause ?? 'none' }
      },
    }
    for (;;) {
      const next = pathOf(facts)
      if ('need' in next) {
        facts = { ...facts, ...(await known[next.need]()) }
        continue
      }
      return {
        path: next.path, mention, discussion, hold, failing, exhausted, failed: [...failed],
        ...(rebuilt ? { rebuilt } : {}),
        settled: facts.settled || (facts.item !== undefined && facts.item !== 'failed' && facts.item.answered),
        why: releasedFor(facts),
      }
    }
  }

  private stopRules(mention: Pick<MentionRef, 'repoId' | 'native'>): Parameters<typeof stopInForce>[1] {
    const { identity, role, runs } = this.deps
    return {
      identity, cooldownMinutes: role.cooldownMinutes,
      // A removal is no stop where the item shows no claim and no run of the process was answering there.
      counts: (removal) => removal.unclaimed !== true || runs.during(removal, mention),
    }
  }

  /** Whether the mention, a go-ahead, was said while a stop held. */
  private liftsStop(mention: Mention, discussion: Discussion): boolean {
    const { identity } = this.deps
    if (!isGoAhead(mention.text, identity, mention.accounts)) return false
    const { comments, removals, handedOver, item } = discussion
    const posted = instant(mention.postedAt)
    const at = comments.findIndex((c) => isMention(c, mention))
    const before: Discussion = {
      item,
      comments: at === -1 ? comments.filter((c) => instant(c.at) <= posted) : comments.slice(0, at),
      removals: removals.filter((r) => instant(r.at) <= posted),
      handedOver: handedOver.filter((put) => instant(put) <= posted),
    }
    return stopInForce(before, this.stopRules(mention), posted) !== undefined
  }

  /** Posts the reply of the cause that holds the mention, where it has one that was not posted yet. */
  private async tellWhy(
    surface: MentionSurface,
    mention: Mention,
    discussion: Discussion,
    hold: Hold,
    report: MentionReport,
  ): Promise<boolean> {
    const text = waitText(this.deps.role, hold)
    if (text === undefined || repliesTo(mention, discussion, this.deps.identity).told.has(hold.cause)) return false
    try {
      await surface.reply(mention, replyTo(mention, text, hold.cause), botsOn(discussion))
      return true
    } catch (error) {
      report.failures.push(`${mention.link}: could not say why it waits: ${why(error)}`)
      return false
    }
  }
}

interface Judged {
  path: Path
  /** Undefined where the mention was not read, or could not be. */
  mention: Mention | undefined
  discussion: Discussion | undefined
  hold: Hold | undefined
  failing: Partial<Record<ReadKind, string>>
  exhausted: ReadonlySet<ReadKind>
  failed: ReadKind[]
  rebuilt?: true
  settled: boolean
  why: string
}

/** Every bot that commented on the item. Any may be an Igor, so no reply there may read as a stop or a go-ahead to one. */
export const botsOn = (discussion: Discussion): string[] =>
  [...new Set(discussion.comments.filter((c) => c.bot === true).map((c) => c.author))]

function entry(ref: MentionRef, failing: Waiting['failing'], rebuilt: true | undefined): Waiting {
  const { id, kind, repo, repoId, native, link, postedAt } = ref
  return {
    id, kind, repo, repoId, native, link, postedAt,
    ...(failing === undefined || Object.keys(failing).length === 0 ? {} : { failing }),
    ...(rebuilt === undefined ? {} : { rebuilt }),
  }
}

/**
 * The watermark after a cycle: `began`, the time the cycle started, or the old one where a listing could not
 * be read. Where `holding` has times, it is kept below the earliest of them, or left unset where there was
 * no old one, so that the next cycle lists those mentions again.
 */
function nextWatermark(old: string | undefined, began: string, whole: boolean, holding: readonly string[]): string | undefined {
  const reached = whole ? began : old
  // With no watermark yet, the next cycle rebuilds again, which finds a held-back mention again.
  if (holding.length === 0 || old === undefined || reached === undefined) return holding.length === 0 ? reached : undefined
  // This can be below the old watermark: a repository new to the reads is read further back, and may
  // hold a held-back mention from before it.
  const below = Math.min(...holding.map(instant)) - 1000
  return new Date(Math.min(instant(reached), below)).toISOString()
}

function releasedFor(f: Facts): string {
  const [kind] = f.exhausted
  if (kind !== undefined) {
    const what: Record<ReadKind, string> = {
      mention: 'it', access: 'its author’s write access', files: 'its pull request’s files',
      visibility: 'its repository’s visibility', comments: 'its item’s comments',
    }
    return `${what[kind]} could not be read for 24 hours`
  }
  if (f.access === 'none') return 'its author has no write access'
  if (f.seatFile === true) return 'it is on an open seat-file pull request'
  if (f.read !== undefined && f.read !== 'failed' && !f.read.names) return 'it no longer names this Igor'
  return 'it is a stop or a go-ahead'
}

/** The fixed text of a wait reply, or none where the cause gets no reply. It names no cure key, seat or variable. */
export function waitText(role: Role, hold: Hold): string | undefined {
  switch (hold.cause) {
    case 'rule':
      return hold.why === undefined
        ? undefined
        : `The ${role.name} role is paused (${hold.why}), so this waits. I will answer once the pause ends.`
    case 'seat': {
      if (hold.back === undefined) return undefined
      const hour = `${hold.back.at.slice(0, 10)} at ${hold.back.at.slice(11, 16)} UTC`
      return `The ${role.name} role has no seat to answer with until ${hold.back.approximate ? 'about ' : ''}${hour}, so this waits until then.`
    }
    case 'share':
      return `The ${role.name} role has spent what it may spend on answers for now, so this waits until there is room again.`
    case 'stop':
    case 'slots':
      return undefined
  }
}

/** The report as lines for the host's output. A quiet cycle has none. */
export function mentionLines(report: MentionReport): string[] {
  const access = report.unhanded.filter((u) => u.failed.includes('access')).length
  return [
    ...report.failures.map((f) => `mentions: ${f}`),
    ...report.handedOn.map((link) => `mention to answer: ${link}`),
    ...report.held.map((h) => `mention held (${h.cause})${h.replied ? ', and told so' : ''}: ${h.link}`),
    ...(access === 0 ? [] : [`mentions waiting because their author’s write access could not be read: ${access}`]),
    ...report.unhanded.map((u) => `mention waits, unread (${u.failed.join(', ')}): ${u.link}`),
    ...report.released.map((r) => `mention marked unanswerable, since ${r.why}: ${r.link}`),
    ...report.dropped.map((link) => `mention dropped, since the lore store may not record its repository: ${link}`),
    ...report.passed.map((link) => `mention passed by, since its repository’s visibility could not be read for 24 hours: ${link}`),
    ...report.stoppedWaiting.map((link) => `mention no longer waits, since this role answers none: ${link}`),
  ]
}
