import { relabelSentence, stillHeld } from './claiming.js'
import type { Artifact, Candidate, Tracker } from './adapter.js'
import type { ExecutionResult } from './execute.js'
import type { Role } from './role.js'
import type { SeatVerdict } from './budget.js'
import { describeCondition, type Condition } from './conditions.js'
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
 * Budget, condition or failure. There is deliberately no "busy" — an Igor with capacity does not defer on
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
       * ran out; the rest are seats that could not be used, and saying "the budget is used up"
       * about one of those sends its reader to look at spend when the fix is a credential or a
       * reading — #49.
       *
       * The kind stays `budget` whatever this says, because `stillDeferred` exempts that kind
       * and nothing about the item caused any of these. A variant of its own would park items
       * for a fault they had no part in.
       */
      blocked?: SeatVerdict
      /** Every seat passed over, with its verdict, so the sentence can be true of each
       *  and not only of the seat whose verdict `blocked` gives. Verdict words only, never a seat's error
       *  text: a handoff is posted where anyone can read it. */
      passedOver?: readonly { seat: string; verdict: SeatVerdict }[]
      /** The open conditions on the role's seats. No return time is given for a seat under one. */
      open?: readonly Condition[]
    }
  // No seat could be used because of open conditions, and no reading held one back. Capacity does
  // not return on a clock here, so it names what would cure each and no time. Like a budget
  // handoff, nothing about the item caused it.
  | { kind: 'condition'; open: readonly Condition[] }
  // Every configuration of the Igor's own the run proved wrong, and often more than one: a
  // run can be refused an action and have been denied a command, and both have to be fixed.
  // Nothing suppresses an item handed back carrying any, so a sentence promising no retry
  // does not belong on it.
  | {
      kind: 'failure'
      detail: string
      cures?: readonly string[]
      /**
       * What happens to the item next, where that is not "nothing until somebody answers". Absent
       * means the default sentence, "It will not retry", which is true of every handoff the
       * deferral record then holds. A caller whose item comes back unasked says so here, or the
       * item carries a promise the next cycle breaks. On a directed handoff, `retry` and the
       * default both read as the sentence saying how to hand the item over again.
       */
      next?: 'retry' | 'published'
    }
  // The run was ended by a condition on the Igor's role or seat, given by its key, or because the
  // execution log could not be read to tell whether there is one. The item caused neither.
  | { kind: 'stopped'; by: { condition: string } | 'unread' }
  // Looking carefully and finding nothing is a result, not a breakdown, and reads as one.
  | { kind: 'nothing-to-do'; detail: string }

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
        : result.artifact.kind === 'branch'
          ? `pushed the branch \`${result.artifact.ref}\`, with no pull request`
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
          ? `what was published is on ${result.artifact.ref}; the rest ${result.stopped === true ? 'is still to do' : 'needs a person'}`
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
 * The sentence that says why no seat could be used, where the gate's verdict on a role's seats is
 * neither `spent` nor `holding`. It returns `undefined` for those two, which the caller words with
 * the hour a seat is back, and where there is no verdict. The gate gives one of the two wherever any
 * seat has it.
 *
 * Each verdict names a different thing to look at, such as a credential to replace for `rejected`.
 * None of them means that the seat's usage window ran out, so no sentence says that it did.
 *
 * `back` says when a seat is back. Of these verdicts, the gate knows that hour only for `share`, so
 * only a sentence about a seat with that verdict gives it. For `rejected`
 * the sentence says that one item is let through after a cooldown. That item only tests the
 * credential, and does not mean that the seat is usable then.
 */
function unspendable(
  blocked: SeatVerdict | undefined,
  passedOver: readonly { seat: string; verdict: SeatVerdict }[] = [],
  back?: string,
): string | undefined {
  if (blocked === undefined || blocked === 'spent' || blocked === 'holding') return undefined
  const named = passedOver.length === 0 ? '' : ` (${passedOver.map((p) => p.seat).join(', ')})`

  // Seats that failed differently get one clause each. The focused sentences below are about every
  // seat — "no seat's usage could be read" — so they are false where one seat was read perfectly
  // well.
  if (!passedOver.every((p) => p.verdict === blocked)) {
    return `none of the role's seats could be used — ${passedOver.map(clauseFor).join('; ')}. ${back === undefined ? 'When one returns is not known' : `One is ${back}`}`
  }

  switch (blocked) {
    case 'credential':
      return `no seat's usage could be read${named}, so nothing was spent, nothing says the budget is, and when one returns is not known`
    case 'rejected':
      return (
        `the provider refused the credential on every seat this role draws on${named}, so they are ` +
        'held out of rotation rather than spending items on a credential that buys nothing. A ' +
        'different credential releases a seat at once, and otherwise one item is let through ' +
        'after a cooldown to find out whether it still holds'
      )
    case 'unread':
      return (
        `nothing has read the seats this role draws on${named} since their windows last reset, and ` +
        'a reserve stands against them, so no work starts on one until a run or a seat probe reads ' +
        'it, and when that will be is not known'
      )
    case 'absent':
      return `no seat serves this role${named}`
    case 'decrypt':
      return `this Igor holds no token for the seats this role draws on${named}, because it could not decrypt them, and when one returns is not known`
    case 'file':
      return `the files of the seats this role draws on are malformed${named}, and when one returns is not known`
    case 'share':
      return `this role is at its own share of every seat it could draw on${named}, ${back ?? 'and when it may start work again is not known'}`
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
    case 'unread':
      return `nothing has read ${seat}`
    case 'holding':
      return `${seat} is holding back its reserve`
    case 'spent':
      return `${seat} has run out`
    case 'share':
      return `${seat} is at this role's share`
    case 'absent':
      return `${seat} is not declared`
    case 'decrypt':
      return `${seat}'s token could not be decrypted`
    case 'file':
      return `${seat}'s file is malformed`
    default:
      return seat
  }
}

/**
 * Why nothing can be spent, and when a seat is back where a clock says when.
 *
 * One sentence for both places the Igor says it — the handoff on an item it claimed, and the
 * cycle report where it claimed nothing — so the two cannot come to describe the same gate
 * differently. Where every seat was passed over for one reason, the sentence is about them
 * all, and names `reason.seat` where the gate gave one. Where the reasons differ, each seat is named
 * with its own reason.
 */
export function noCapacity(
  reason: {
    seat?: string
    blocked?: SeatVerdict
    passedOver?: readonly { seat: string; verdict: SeatVerdict }[]
    resetAt?: string
    resetApproximate?: boolean
    open?: readonly Condition[]
    heldByConditions?: true
  },
  now: number = Date.now(),
): string {
  const open = reason.open ?? []
  if (reason.heldByConditions === true) return underConditions(open)
  const said = capacitySentence(reason, now)
  return open.length === 0 ? said : `${said}. On this role's seats, ${open.map(describeCondition).join('; and ')}`
}

/** That conditions keep every seat out, with each one's cure. It gives no time, because none of them ends on a clock. */
const underConditions = (open: readonly Condition[]): string =>
  `no seat can be used while ${open.length === 1 ? 'a condition is' : 'conditions are'} open: ${open.map(describeCondition).join('; and ')}`

function capacitySentence(
  reason: {
    seat?: string
    blocked?: SeatVerdict
    passedOver?: readonly { seat: string; verdict: SeatVerdict }[]
    resetAt?: string
    resetApproximate?: boolean
  },
  now: number,
): string {
  const back = reason.resetAt
    ? `back ${reason.resetApproximate === true ? 'around' : 'at'} ${clock(reason.resetAt)}${until(reason.resetAt, now)}`
    : undefined
  const stuck = unspendable(reason.blocked, reason.passedOver, back)
  if (stuck !== undefined) return stuck
  // Seats passed over for different reasons get one clause each, as `unspendable` gives one. "The
  // budget is used up" is false of a seat that is only holding back, or that nothing has read.
  const passedOver = reason.passedOver ?? []
  if (!passedOver.every((p) => p.verdict === reason.blocked)) {
    return (
      `none of the role's seats can take work — ${passedOver.map(clauseFor).join('; ')}` +
      // The hour is the earliest return any seat has on a clock. A seat named above may have no
      // known return, so the sentence says only that one seat is back then, and does not say
      // which seat is back first.
      (back === undefined ? '. When one returns is not known' : `. One is ${back}`)
    )
  }
  return (
    `the budget${reason.seat ? ` on seat \`${reason.seat}\`` : ''} is ` +
    (reason.blocked === 'holding' ? 'holding back its reserve' : 'used up') +
    (back === undefined ? ', and when it returns is not known' : `, ${back}`)
  )
}

/** Why the run ended, for a reader who may never have heard of a condition. */
const stopCause = (by: { condition: string } | 'unread'): string =>
  by === 'unread'
    ? 'it could not read its own record of runs, so it could not tell whether it may still publish. ' +
      'Nothing about this item caused that'
    : `it was stopped partway through, because its runs keep failing on \`${by.condition}\`. ` +
      'Nothing about this item caused that'

export function composeHandoff(role: Role, candidate: Candidate, handoff: Handoff, now: number = Date.now()): string {
  const reason = handoff.reason
  const directed = handoff.directed === true
  // A directed item's hand-over is the label a person added, and the release that follows this
  // handoff removes it, so nothing brings the item back but the person: every tail says so.
  const relabel = relabelSentence(role).replace(/\.$/, '')
  const stands = directed
    ? // Handing the item over again while the pull request is open changes nothing: a
      // hand-over waits for work in flight to close.
      `What it published stands. Once that pull request closes, add the \`igor:${role.name}\` ` +
      `label again to have it try again`
    : 'What it published stands, and is caught up there if it stops merging'
  const tail =
    reason.kind !== 'failure'
      ? undefined
      : reason.cures !== undefined && reason.cures.length > 0
        ? `Nothing about this item caused that — ${keys(reason.cures)} ` +
          `${reason.cures.length === 1 ? 'is' : 'are'} what would change it` +
          (directed ? `. ${relabel}` : ' — so it comes back to this rather than waiting for a reply')
        : reason.next === 'published'
          ? stands
          : directed
            ? relabel
            : reason.next === 'retry'
              ? 'It will try again next cycle'
              : 'It will not retry'
  const why =
    reason.kind === 'budget'
      ? noCapacity(reason, now) + (directed ? `. ${relabel}` : '')
      : reason.kind === 'condition'
        ? `${underConditions(reason.open)}. Nothing about this item caused that${directed ? `. ${relabel}` : ''}`
      : reason.kind === 'stopped'
        ? `${stopCause(reason.by)}. ${
            handoff.artifact?.kind === 'pull-request'
              ? stands
              : directed
                ? relabel
                : 'It comes back to this without a reply'
          }`
      : reason.kind === 'nothing-to-do'
        ? directed
          ? `${reason.detail.replace(/\.$/, '')}. ${relabel}`
          : reason.detail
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
  const text = composeHandoff(role, candidate, handoff, now)
  let posted = false
  let error: string | undefined

  try {
    await tracker.report(candidate, text)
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

  return { posted, released, text, ...(error === undefined ? {} : { error }) }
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
  /** The claim being given up: when it was taken, and whether a person directed it. */
  claim: { claimedAt: string; directed?: true },
  reason: HandoffReason,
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
      done,
      remaining,
      suggested: suggest(role, candidate, identity),
      ...(result?.artifact ? { artifact: result.artifact } : {}),
      ...(claim.directed === true ? { directed: true as const } : {}),
    },
    now,
  )
}
