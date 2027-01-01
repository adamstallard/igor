import { afterBotSentence, commandSentence, relabelSentence, replySentence, stillHeld } from './claiming.js'
import type { Artifact, Candidate, People, Tracker } from './adapter.js'
import type { ExecutionResult } from './execute.js'
import type { Role } from './role.js'
import type { SeatVerdict } from './budget.js'
import { notifyingNobody } from './github-text.js'
import { carried } from './worktree.js'

/**
 * What an Igor says before it lets go of something it claimed.
 *
 * A claim tells other people to stand off, so going quiet afterwards is the worst available
 * outcome: the item looks handled and is not. Every self-directed stop — exhaustion, failure,
 * a timeout — owes a handoff before releasing.
 *
 * **Composed from recorded state, with no model call.** Reserving budget for a model-written
 * handoff was considered and rejected: the situation that demands a handoff is frequently the
 * one where no call can be made at all, so a handoff depending on the thing that just failed
 * is not a handoff. Everything here is string assembly over facts already known.
 *
 * A stop directed *at* the Igor is exempt and gets a one-line receipt instead (see
 * `stopReceipt`). Composing a handoff would delay the release, and whoever issued the stop is
 * presumably taking the work.
 */

/**
 * Budget or failure. There is deliberately no "busy" — an Igor with capacity does not defer on
 * the grounds of having a lot on, and leaving the variant out is a cheaper guarantee than a
 * rule saying so.
 */
export type HandoffReason =
  | {
      kind: 'budget'
      seat?: string
      resetAt?: string
      /** `resetAt` is not a return the provider stated, so the sentence says "back around"
       *  and promises neither the hour nor a side of it. */
      resetApproximate?: boolean
      /**
       * Which of the ways to have no seat this is. Only `spent` and `share` are a budget that
       * ran out; the rest are a pool that could not be used, and saying "the budget is used up"
       * about one of those sends its reader to look at spend when the fix is a credential, or a
       * usage reading that failed — #49.
       *
       * The kind stays `budget` whatever this says, because `shouldDefer` exempts that kind
       * and nothing about the item caused any of these. A variant of its own would park items
       * for a fault they had no part in.
       */
      blocked?: SeatVerdict
      /** Every seat the pool passed over, with its verdict, so the sentence can be true of each
       *  rather than of whichever one won the summary. Verdict words only, never a seat's error
       *  text: a handoff is posted where anyone can read it. */
      passedOver?: readonly { seat: string; verdict: SeatVerdict }[]
      cures?: readonly string[]
    }
  // Every configuration of the Igor's own the run proved wrong, and often more than one: a
  // run can be refused an action and have been denied a command, and both have to be fixed.
  // Nothing suppresses an item handed back carrying any, so a sentence promising no retry
  // does not belong on it.
  | {
      kind: 'failure'
      detail: string
      cures?: readonly string[]
      /**
       * Set where the run's pull request is open. The Igor keeps that up to date with its base, so
       * the handoff says so, and not that the Igor tries the item again next cycle.
       */
      published?: true
    }
  // Looking carefully and finding nothing is a result, not a breakdown, and reads as one.
  | { kind: 'nothing-to-do'; detail: string; cures?: readonly string[] }

export interface Handoff {
  reason: HandoffReason
  done: string[]
  remaining: string[]
  suggested: string[]
  artifact?: Artifact
  /**
   * Set where a person handed the item to this Igor. Releasing it removes the label they added,
   * so the handoff says how to hand it over again in place of any promise that it comes back.
   */
  directed?: true
  /**
   * Set where another bot handed the item to this Igor. Releasing it removes the label the bot added, so a
   * handoff that defers nothing says to add it again. A handoff that defers the item says that a
   * person can add it again, since a bot's label starts no work on a deferred item.
   */
  byBot?: true
  /**
   * Set where a person named the item to `igor run --claim` and the run published nothing. The
   * handoff then gives that command. Never set together with `directed`.
   */
  named?: boolean
  /** Whether this handoff defers its item (`shouldDefer`), so that no cycle works it until a writer answers. */
  deferred?: boolean
  /**
   * Set where the Igor stopped for a cause that needs nothing about the Igor fixed: the worker found
   * nothing to do or needs an answer, capacity returns by itself, or the pull request still conflicts.
   * Not set where the worker did resolve the conflict and the Igor refused the result, because it would
   * undo a change on the base branch. Where it is unset, the handoff mentions the operator first. Only
   * the code that knows the cause sets it, so that is what a stop that nobody classified gets.
   */
  nobodyToFixIgor?: true
}

const MINUTE = 60_000

function ago(fromIso: string, now: number): string {
  const ms = now - Date.parse(fromIso)
  if (!Number.isFinite(ms) || ms < 0) return 'recently'
  const minutes = Math.round(ms / MINUTE)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.round(minutes / 60)
  return `${hours} hour${hours === 1 ? '' : 's'} ago`
}

/** Backticked and joined so one key and several read as the same sentence. */
function keys(cures: readonly string[]): string {
  const quoted = cures.map((c) => `\`${c}\``)
  const last = quoted.pop() ?? ''
  return quoted.length === 0 ? last : `${quoted.join(', ')} and ${last}`
}

/** A person reads this, so render a wall-clock time rather than a machine timestamp. */
function clock(iso: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return iso
  return `${new Date(t).toISOString().slice(0, 16).replace('T', ' ')} UTC`
}

function until(iso: string, now: number): string {
  const ms = Date.parse(iso) - now
  if (!Number.isFinite(ms)) return ''
  if (ms <= 0) return ' (now)'
  const minutes = Math.round(ms / MINUTE)
  if (minutes < 60) return ` (in about ${minutes} minute${minutes === 1 ? '' : 's'})`
  const hours = Math.round(minutes / 60)
  return ` (in about ${hours} hour${hours === 1 ? '' : 's'})`
}

/**
 * Derives the two lists from what was recorded, so they are facts rather than a narration the
 * Igor produces about itself.
 */
export function stepsFrom(
  claimedAt: string,
  result: ExecutionResult | undefined,
  now: number = Date.now(),
): { done: string[]; remaining: string[] } {
  const done = [`claimed this ${ago(claimedAt, now)}`]
  const remaining: string[] = []

  if (result === undefined) {
    remaining.push('everything — the work never started')
    return { done, remaining }
  }

  // Counted apart, because a run whose every change was a removal is real work and reads as
  // none under a single "changed" clause. Counted the way the artifact is built, so the two
  // never disagree about whether a path was removed.
  const { written, removed } = carried(result.changed)
  if (written.length > 0) done.push(`changed ${written.length} file${written.length === 1 ? '' : 's'}`)
  if (removed.length > 0) done.push(`removed ${removed.length} file${removed.length === 1 ? '' : 's'}`)
  // An artifact that already existed was brought up to date, not opened — saying otherwise
  // tells the reader a pull request they have been reviewing for a week is new.
  if (result.artifact) {
    done.push(
      result.caughtUp === true
        ? `brought ${result.artifact.ref} up to date`
        : `opened ${result.artifact.ref} as a draft`,
    )
  }

  for (const refusal of result.refusals) {
    remaining.push(`${refusal.action} was not attempted — ${refusal.why}`)
  }

  switch (result.outcome) {
    case 'produced':
      remaining.push('review the draft, finish it, or discard it')
      break
    case 'nothing-to-do':
      remaining.push('all of it — nothing was changed, so this needs a person to look')
      break
    case 'refused':
    case 'failed':
    // A budget stop is nobody's fault and everything is still to do, which is the same two
    // sentences: what reached the tree is gone with it, and the rest was never attempted.
    case 'budget':
      // An artifact means the edits reached it. Telling somebody the work is gone in the same
      // message that links to it is wrong twice, and it is the catch-up paths that get here
      // holding one: they publish and then discover the resolution did not take.
      remaining.push(
        result.artifact !== undefined
          ? `what was published is on ${result.artifact.ref}; the rest needs a person`
          : result.branch !== undefined
            ? `the changes are on the branch \`${result.branch}\`, and opening a pull request from it failed`
            : result.changed.length > 0
              ? 'the changes were made but never published, so they are gone with the working copy'
              : 'all of it — nothing usable was produced',
      )
      break
  }
  return { done, remaining }
}

/** Reviewers first, then whoever raised it. Never the Igor, and never nobody. */
export function suggest(role: Role, candidate: Candidate, identity: string): string[] {
  const people = [...role.reviewers, candidate.author].filter(
    (p) => p !== '' && p !== identity && p !== role.name,
  )
  return [...new Set(people)]
}

/**
 * What to say where no seat could be used and none of them ran out.
 *
 * `undefined` for a pool that really is spent, so the caller says the budget is used up. Every
 * other verdict names a different thing to go and look at, such as configuration for
 * `credential`, a reading nobody has taken for `no-figure`, or a replaced credential for
 * `rejected`. Saying "the budget is used up" about any of them is false, which was #49.
 *
 * No hour is offered. None of these is capacity returning, so an hour here would be read as one,
 * including for `rejected`, whose seats do get one item on a clock: a probe, not a return.
 */
function unspendable(
  blocked: SeatVerdict | undefined,
  passedOver: readonly { seat: string; verdict: SeatVerdict }[] = [],
): string | undefined {
  if (blocked === undefined || blocked === 'spent') return undefined
  const named = passedOver.length === 0 ? '' : ` (${passedOver.map((p) => p.seat).join(', ')})`

  // A pool where the seats failed differently gets one clause each. The focused sentences below
  // quantify over the whole pool — "no seat's usage could be read" — and saying that of a pool
  // holding one seat that was read perfectly well is the same false report, one verdict over.
  if (!passedOver.every((p) => p.verdict === blocked)) {
    return `no seat in the pool could be used — ${passedOver.map(clauseFor).join('; ')}`
  }

  switch (blocked) {
    case 'credential':
      return `no seat's usage could be read${named}, so nothing was spent and nothing says the budget is`
    case 'rejected':
      return (
        `the provider refused the credential on every seat this role draws on${named}, so they are ` +
        'held out of rotation rather than spending items on a credential that buys nothing. A ' +
        'different credential releases a seat at once, and otherwise one item is let through ' +
        'after a cooldown to find out whether it still holds'
      )
    case 'no-figure':
      return (
        `no seat has a capacity figure to spend against${named} — a reserve is a fraction of one, ` +
        'so until the seat is observed or a capacity is declared there is no quantity to reserve'
      )
    case 'absent':
      return `the seats this role draws on are not declared${named}`
    case 'share':
      return `this role is at its own share of every seat it could draw on${named}, which no hour clears`
    default:
      return undefined
  }
}

/** One passed-over seat, in the fewest words that still say where to look. */
function clauseFor({ seat, verdict }: { seat: string; verdict: SeatVerdict }): string {
  switch (verdict) {
    case 'credential':
      return `${seat}'s usage could not be read`
    case 'rejected':
      return `${seat}'s credential was refused by the provider`
    case 'no-figure':
      return `nothing bounds ${seat}`
    case 'spent':
      return `${seat} has run out`
    case 'share':
      return `${seat} is at this role's share`
    case 'absent':
      return `${seat} is not declared`
    default:
      return seat
  }
}

/**
 * Why nothing can be spent, and when that stops being true.
 *
 * One sentence for both places the Igor says it — the handoff on an item it claimed, and the
 * cycle report where it claimed nothing — so the two cannot come to describe the same gate
 * differently. The seat is named only where one ran out; a pool that named no seat has none to
 * name.
 */
export function noCapacity(
  reason: {
    seat?: string
    blocked?: SeatVerdict
    passedOver?: readonly { seat: string; verdict: SeatVerdict }[]
    resetAt?: string
    resetApproximate?: boolean
  },
  now: number = Date.now(),
): string {
  return (
    unspendable(reason.blocked, reason.passedOver) ??
    `the budget${reason.seat ? ` on seat \`${reason.seat}\`` : ''} is used up` +
      (reason.resetAt
        ? `, back ${reason.resetApproximate === true ? 'around' : 'at'} ` +
          `${clock(reason.resetAt)}${until(reason.resetAt, now)}`
        : ', and when it returns is not known')
  )
}

/**
 * The line that notifies people of a handoff, or an empty string where there is nobody to notify.
 *
 * The role's operator comes first, then the item's assignees, then its author. The operator is left out
 * where `nobodyToFixIgor` is set and the run recorded no cure key, the name of something a person can put
 * right. A person who is more than one of these is named once, as the first of them that is not left out.
 * Letter case is ignored, as GitHub ignores it.
 */
export function mentionLine(role: Role, candidate: Candidate, handoff: Handoff, people: People): string {
  const nobodyToFix = handoff.nobodyToFixIgor === true && (handoff.reason.cures ?? []).length === 0
  const inOrder = [
    { handle: nobodyToFix ? '' : (role.operator ?? ''), label: 'runs this Igor' },
    ...candidate.assignees.map((handle) => ({ handle, label: 'assigned' })),
    { handle: candidate.author, label: 'opened this' },
  ]
  const seen = new Set<string>()
  const named = inOrder.flatMap(({ handle, label }) => {
    const key = handle.toLowerCase()
    if (seen.has(key) || !people.isHandle(handle)) return []
    seen.add(key)
    return [`${people.mention(handle)} (${label})`]
  })
  return named.length === 0 ? '' : `For ${named.join(', ')}.`
}

/**
 * The whole text of a handoff. The mention line opens it, above any words the handoff quotes, so that
 * nothing in them can hide it. No `@` below that line notifies anybody.
 */
export function composeHandoff(
  role: Role,
  candidate: Candidate,
  handoff: Handoff,
  people: People,
  now: number = Date.now(),
): string {
  const line = mentionLine(role, candidate, handoff, people)
  const below = notifyingNobody(belowMentionLine(role, candidate, handoff, now))
  return line === '' ? below : `${line}\n\n${below}`
}

function belowMentionLine(role: Role, candidate: Candidate, handoff: Handoff, now: number): string {
  const reason = handoff.reason
  const directed = handoff.directed === true
  // A directed item's hand-over is the label a person added, and the release that follows this
  // handoff removes it, so nothing brings the item back but the person: every tail says so.
  const relabel = relabelSentence(role).replace(/\.$/, '')
  const command = commandSentence(role, candidate.id).replace(/\.$/, '')
  // What a person does on or with the item to have it tried again. Undefined where no person has to.
  const restart = directed
    ? relabel
    : handoff.named === true
      ? command
      : handoff.deferred === true
        ? (handoff.byBot === true ? afterBotSentence(role) : replySentence(role)).replace(/\.$/, '')
        : handoff.byBot === true
          ? relabel
          : undefined
  const tail =
    reason.kind !== 'failure'
      ? undefined
      : reason.cures !== undefined && reason.cures.length > 0
        ? `Nothing about this item caused that — ${keys(reason.cures)} ` +
          `${reason.cures.length === 1 ? 'is' : 'are'} what would change it` +
          (restart === undefined ? ' — so it comes back to this rather than waiting for a reply' : `. ${restart}`)
        : reason.published === true
          ? directed || handoff.byBot === true
            ? // Handing the item over again while the pull request is open changes nothing: a
              // hand-over waits for work in flight to close.
              `What it published stands. Once that pull request closes, ${directed ? '' : 'a person can '}` +
              `add the \`igor:${role.name}\` label again to have it try again`
            : 'What it published stands, and is caught up there if it stops merging'
          : (restart ?? 'It will try again next cycle')
  const ending = restart === undefined ? '' : `. ${restart}`
  const why =
    reason.kind === 'budget'
      ? noCapacity(reason, now) + ending
      : reason.kind === 'nothing-to-do'
        ? restart === undefined
          ? reason.detail
          : `${reason.detail.replace(/\.$/, '')}${ending}`
        : // Another layer's sentence, and several of them end in a full stop of their own —
          // the seat's "export it." among them, which the reader then meets as "export it.."
          `it hit something it could not get past: ${reason.detail.replace(/\.$/, '')}. ${tail}`

  const who =
    handoff.suggested.length > 0 ? `${handoff.suggested.join(' or ')} could pick this up.` : ''

  // Most handoffs happen before anything was produced, where a sectioned report is seven
  // headings around two facts. Expand only when there is something to expand about.
  const substantive = handoff.done.length > 1 || handoff.artifact !== undefined
  if (!substantive) {
    const nothing = handoff.remaining[0] ?? 'nothing was done'
    return [`**${role.name}** released this — ${why}.`, '', `Still to do: ${nothing}.`, who]
      .filter((l) => l !== '')
      .join('\n')
  }

  const lines = [
    `**${role.name}** released this — ${why}.`,
    '',
    `**Done:** ${handoff.done.join(', ')}.`,
    `**Left:** ${handoff.remaining.join('; ')}.`,
  ]
  if (handoff.artifact) {
    lines.push(`**Partial work:** ${handoff.artifact.url} — continue from it rather than starting over.`)
  }
  if (who !== '') lines.push('', who)
  return lines.join('\n')
}

export interface HandoffOutcome {
  posted: boolean
  released: boolean
  text: string
  /** The handoff comment's link, where it was posted and the tracker gave one. */
  link?: string
  /** Why posting failed, when it did. The handoff exists for broken situations. */
  error?: string
}

/**
 * Posts the handoff, then releases the claim.
 *
 * In that order deliberately: releasing first would briefly show an unclaimed item with no
 * explanation, which is the state the handoff exists to prevent. A failure to post is recorded
 * and the claim is still released — holding a claim an Igor has abandoned is worse than an
 * unexplained release.
 */
export async function handOff(
  tracker: Tracker,
  candidate: Candidate,
  role: Role,
  identity: string,
  handoff: Handoff,
  now: number = Date.now(),
): Promise<HandoffOutcome> {
  const text = composeHandoff(role, candidate, handoff, tracker.people, now)
  let posted = false
  let link: string | undefined
  let error: string | undefined

  try {
    link = await tracker.report(candidate, text)
    posted = true
  } catch (e) {
    error = e instanceof Error ? e.message : String(e)
  }

  let released = false
  try {
    // What the surface recorded, not merely that nothing was raised. The handoff above has
    // already said this was released, so a release that did not take leaves a false sentence
    // on the item unless the next line corrects it.
    released = await tracker.release(candidate, identity)
  } catch {
    // Recorded by the caller through the returned flags; nothing here can fix it.
  }
  // Unconditional on what the handoff post did, like the other two sites. `posted` answers
  // whether *this process saw* the write succeed, and a surface that accepted the handoff and
  // threw on the way home leaves the false sentence on the item with that flag false. Where
  // nothing landed the correction still stands on its own: the item is held, and saying so is
  // true whether or not anybody read a handoff first.
  if (!released) {
    await tracker.report(candidate, stillHeld(role)).catch(() => undefined)
  }

  return { posted, released, text, ...(link === undefined ? {} : { link }), ...(error === undefined ? {} : { error }) }
}

/**
 * The whole self-directed path in one call: derive the steps, name who could continue, post,
 * release. Takes no worker and makes no model call, which is the property that matters.
 */
export async function handOffFrom(
  tracker: Tracker,
  candidate: Candidate,
  role: Role,
  identity: string,
  /** The claim being given up: when it was taken, and whether a person or another bot handed the item over. */
  claim: { claimedAt: string; directed?: true; byBot?: true },
  reason: HandoffReason,
  /** `Handoff`'s fields of these names. */
  next: { deferred: boolean; named: boolean; nobodyToFixIgor?: true },
  result?: ExecutionResult,
  now: number = Date.now(),
): Promise<HandoffOutcome> {
  const { done, remaining } = stepsFrom(claim.claimedAt, result, now)
  return handOff(
    tracker,
    candidate,
    role,
    identity,
    {
      reason,
      ...next,
      done,
      remaining,
      suggested: suggest(role, candidate, identity),
      ...(result?.artifact ? { artifact: result.artifact } : {}),
      ...(claim.directed === true ? { directed: true as const } : {}),
      ...(claim.byBot === true ? { byBot: true as const } : {}),
    },
    now,
  )
}
