import type { Candidate, Tracker } from './adapter.js'
import { prBody, type TranscriptStore } from './execute.js'
import type { OpenChange, SpecFacts } from './spec-steps.js'
import { PHASE_ONE_BLOCK, replyMarker, SPEC_TITLE, type OwnPull, type PullReview, type StaleApproval } from './phases.js'
import { asCode, cut, quoted, withoutMarks } from './quote.js'
import type { Role } from './role.js'

/**
 * Every title, body and reply that the two-phase workflow writes on a pull request.
 *
 * A body has three parts, in this order. The head says what the pull request is and refers to the
 * item. The notes list what its last run could not settle. Each of the two sits between hidden
 * comments, so that a later run or cycle can replace it. The rest is the description, in a worker's
 * words or a person's. It comes last because unclosed markup in it could hide what follows.
 */

const HEAD = '<!-- igor:phase-two -->'
const NOTES = '<!-- igor:notes -->'
const END = '<!-- igor:end -->'

/** GitHub refuses a longer title. */
const TITLE_LIMIT = 256

const KEYWORD = '(?<![A-Za-z0-9])(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)(?![A-Za-z0-9])'
/** Markup that may stand between a keyword and its reference, as in `Fixes **#12**`. */
const GAP = String.raw`(?:[\s:*_~\x60([]|<!--(?:(?!-->)[^]){0,2000}-->|<(?!!--)[^>]{0,2000}>)+`
const URL = String.raw`https?:\/\/(?:www\.)?github\.com\/[\w.-]{1,39}\/[\w.-]{1,100}\/(?:issues|pull)\/\d`
const REFERENCE = String.raw`<?(?:(?:[\w.-]{1,39}\/[\w.-]{1,100})?#\d|GH-\d|${URL})`
const CLOSER = new RegExp(`${KEYWORD}(?=${GAP}${REFERENCE})`, 'gi')

/**
 * Puts "re" in the place of each closing keyword that GitHub honours before a reference. Markup
 * between the two does not save the keyword.
 *
 * **Replace the word alone, and always leave something in its place.** Removing it can join what
 * stood around it into a new reference. Removing the markup after it can cut a code span or a
 * hidden comment in half, which changes how the text that follows is read.
 * **Keep each count in the pattern bounded**, because the text can be long and is not Igor's own.
 */
export const withoutClosers = (text: string): string => text.replace(CLOSER, 're')

const plainTitle = (item: Candidate): string => {
  const title = withoutClosers(item.title).replace(/^(?:\s*SPEC:)+\s*/i, '').trim()
  return title === '' ? `Work on ${item.native}` : title
}

export const specTitle = (item: Candidate): string => `${SPEC_TITLE}${plainTitle(item)}`.slice(0, TITLE_LIMIT)
export const buildTitle = (item: Candidate): string => plainTitle(item).slice(0, TITLE_LIMIT)

/** A change that stays open when the pull request merges, and why. */
export interface LeftOpen {
  change: string
  why: string
}

/** What a body needs of the item it belongs to. */
export interface ItemText {
  linkage: string
  reference: string
  /** The item as a person refers to it, `#31` on GitHub. */
  name: string
}

export function itemText(tracker: Pick<Tracker, 'linkage' | 'reference'>, item: Candidate): ItemText {
  const reference = tracker.reference(item)
  return { linkage: tracker.linkage(item), reference, name: reference.replace(/^\S+\s+/, '') }
}

const block = (mark: string, text: string): string => `${mark}\n${text}\n${END}`

/** The head of a phase-one body. */
export const specHead = (role: Role, item: ItemText): string =>
  block(
    PHASE_ONE_BLOCK,
    `**This is a specification only.** Nothing is built yet. Once a person with write access approves it in a review, ` +
      `${role.name} builds it on this pull request. Merging it before ${role.name} has built it, approved or not, builds ` +
      `nothing by itself. If that happens, add ${role.name}'s label to the issue after the merge, removing it first if it ` +
      `is there, and ${role.name} builds it in a new pull request.\n\n${item.reference}`,
  )

/**
 * The reference to the item. It closes the item where the merge leaves none of the item's changes
 * open. Otherwise it only names the item, after a notice that the item stays open.
 */
function itemReference(role: Role, item: ItemText, left: readonly LeftOpen[]): string {
  if (left.length === 0) return item.linkage
  const which = left.map((l) => `${asCode(l.change)} has work left: ${l.why.replace(/\.$/, '')}`).join('; ')
  return (
    `**Merging this leaves ${item.name} open**, because ${which}. To have ${role.name} go on after the merge, ` +
    `add ${role.name}'s label to the issue, removing it first if it is there.\n\n${item.reference}`
  )
}

/** The head of a body past phase one. */
export const buildHead = (role: Role, item: ItemText, left: readonly LeftOpen[]): string =>
  block(HEAD, itemReference(role, item, left))

/** The head that a cycle writes over phase one's, where a phase two pushed and died before it wrote its own. */
export const unwrittenHead = (role: Role, item: ItemText, left: readonly LeftOpen[]): string =>
  block(
    HEAD,
    `**This pull request holds an implementation.** The run that wrote it ended before it could describe it here, so ` +
      `read the commits. Any text below describes the specification.\n\n${itemReference(role, item, left)}`,
  )

/**
 * What a body says of a run beside its description. Each of `required` makes one note whose lists and
 * quotes take about `room` characters, and whose sentence is always there. Each of `optional` is one
 * note, which the body holds whole or counts as left out. Text by others in a note is already shown
 * as code: see `quote.ts`.
 */
export interface Notes {
  required: readonly ((room: number) => string)[]
  optional: readonly string[]
}

const leastOf = (notes: Notes): number => notes.required.reduce((sum, note) => sum + note(0).length + 2, 0)

/** The head, and the notes cut to about `room` characters. */
function opening(head: string, notes: Notes, room: number): string {
  let left = Math.min(room, NOTES_LIMIT) - leastOf(notes)
  const kept = notes.required.map((note) => {
    const text = note(Math.max(0, Math.min(left, LIST_LIMIT)))
    left -= text.length - note(0).length
    return text
  })
  const fit = notes.optional.filter((note) => note.length + 2 <= left && (left -= note.length + 2) >= 0)
  const missing = notes.optional.length - fit.length
  const all = [...kept, ...fit, ...(missing === 0 ? [] : [`${missing} more note${missing === 1 ? '' : 's'} did not fit here.`])]
  return all.length === 0 ? head : `${head}\n\n${block(NOTES, all.join('\n\n'))}`
}

/** A whole body, for a run that describes what it did. */
export function composeBody(
  head: string,
  notes: Notes,
  transcript: string,
  item: Candidate,
  text: ItemText,
  keepsItemOpen: boolean,
  store?: TranscriptStore,
): string {
  // The head holds the reference, so a line of the worker's that repeats it goes. It goes before the
  // closing keywords do, because the lines on either side of it can join into a keyword and its
  // reference.
  const own = withoutMarks(transcript)
    .split('\n')
    .filter((line) => ![text.linkage, text.reference].includes(line.trim()))
    .join('\n')
  // Pass `prBody` the reference alone, never the whole head and notes: it builds a regular expression
  // from that text, and JavaScript throws on one that is too long.
  const described = prBody(text.reference, keepsItemOpen ? withoutClosers(own) : own, item, store)
  return `${opening(head, notes, NOTES_LIMIT)}${described.slice(text.reference.length)}`
}

/**
 * Replaces the part of a body that opens with one of `marks`, or answers nothing where there is
 * none. An empty `part` takes the blank line after the old one with it.
 */
function replacePart(body: string, marks: readonly string[], part: string): string | undefined {
  const lines = body.replace(/\r\n/g, '\n').split('\n')
  const from = lines.findIndex((line) => marks.includes(line))
  if (from === -1) return undefined
  const end = lines.findIndex((line, i) => i > from && [END, HEAD, NOTES, PHASE_ONE_BLOCK].includes(line))
  // Where a person took the closing mark away, nothing says where the part ended, so its text stays.
  const length = lines[end] === END ? end - from + 1 : 1
  if (part === '') lines.splice(from, length + (lines[from + length] === '' ? 1 : 0))
  else lines.splice(from, length, part)
  return lines.join('\n')
}

/** The body of a caught-up pull request: the one it had, with a new head and new notes. */
export function refreshBody(body: string, head: string, notes: Notes, keepsItemOpen: boolean): string {
  const bare = replacePart(body, [NOTES], '') ?? body
  const described = keepsItemOpen ? withoutClosers(bare) : bare
  const over = (top: string): number => placed(described, HEADS, top).length - BODY_LIMIT
  // Where the body would be too long, the lists and quotes in the notes are cut first. The description is
  // cut only if the body is still too long without them, because GitHub would refuse the whole edit.
  let room = -over(head)
  let top = opening(head, notes, room)
  // `opening` can go a little over its room, so this takes that excess off the room and tries again.
  for (let excess = over(top); excess > 0 && room > 0; excess = over(top)) {
    room -= excess
    top = opening(head, notes, room)
  }
  return withHead(described, HEADS, top)
}

const HEADS = [HEAD, PHASE_ONE_BLOCK]

const placed = (body: string, marks: readonly string[], top: string): string => replacePart(body, marks, top) ?? `${top}\n\n${body}`

/**
 * A body whose head is replaced by `top`, or that starts with `top` if it had no head. If GitHub would
 * refuse the result as too long, `top` goes first, and the text after it is cut at its end.
 */
function withHead(body: string, marks: readonly string[], top: string): string {
  const made = placed(body, marks, top)
  if (made.length <= GITHUB_LIMIT) return made
  return `${top}\n\n${cut(replacePart(body, marks, '') ?? body, Math.max(0, BODY_LIMIT - top.length))}`
}

/** Replaces the head of phase one, in the body of a pull request that is past it. */
export const correctBody = (body: string, head: string): string =>
  replacePart(body, [PHASE_ONE_BLOCK], '') === undefined ? body : withHead(body, [PHASE_ONE_BLOCK], head)

/** The items in one line, as many as fit in `room`, and how many were left out. */
export function listed(items: readonly string[], show: (item: string) => string = asCode, room = LIST_LIMIT): string {
  const shown = fitting(items.map(show), 2, room)
  const left = items.length - shown.length
  return left === 0 ? shown.join(', ') : shown.length === 0 ? `${left} in all` : `${shown.join(', ')} and ${left} more`
}

/** The first of the items that together, each with a gap after it, fit in `room`. */
function fitting(items: readonly string[], gap: number, room: number): string[] {
  let size = 0
  const end = items.findIndex((item) => (size += item.length + gap) > room)
  return end === -1 ? [...items] : items.slice(0, end)
}

/** The reply to the change requests that a revision answered. `said` is its worker's account. */
export function answerReply(
  pull: Pick<OwnPull, 'url'>,
  requests: readonly PullReview[],
  commit: string,
  said: string,
  keepsItemOpen: boolean,
): string {
  const named = requests.map((r) => `@${r.author} ${reviewLink(pull, r, 'this change request')}`).join(', ')
  const words = withoutMarks(said)
  return `${commit} answers ${named}.\n\n${cut(keepsItemOpen ? withoutClosers(words) : words, LIST_LIMIT)}`
}

const reviewLink = (pull: Pick<OwnPull, 'url'>, review: PullReview, text: string): string =>
  `[${text}](${pull.url}#pullrequestreview-${review.id})`

/** The reply to an approval that cannot start the build. */
export function staleReply(pull: Pick<OwnPull, 'url'>, stale: StaleApproval): string {
  const reasons = [
    ...(stale.commits.length > 0 ? [`these commits landed after it: ${listed(stale.commits, (sha) => sha)}`] : []),
    ...(stale.rewritten ? ['the branch was rewritten after it'] : []),
    ...(stale.paths.length > 0 ? [`the pull request also changes: ${listed(stale.paths)}`] : []),
  ]
  const step = stale.paths.length > 0 ? 'remove those paths and approve again' : 'approve the pull request as it now stands'
  return (
    `@${stale.review.author} ${reviewLink(pull, stale.review, 'This approval')} doesn't start the build, because ` +
    `${reasons.join(', and ')}. I build only what an approval covers. To start the build, ${step}. ` +
    `Or push the implementation here yourself.\n\n${replyMarker(stale.review.id, 'stale')}`
  )
}

/** The reply to a review that the lane or an assignee holds back. */
export const heldReply = (pull: Pick<OwnPull, 'url'>, review: PullReview, cause: string, item: ItemText): string =>
  `@${review.author} ${reviewLink(pull, review, 'This review')} starts nothing yet, because ${cause}. To have me act on ` +
  `it, hand ${item.name} to me: add my label.\n\n${replyMarker(review.id, 'held')}`

/** How many characters of a body GitHub takes. It refuses a longer one. */
const GITHUB_LIMIT = 65_536
/** A body longer than this has its notes cut until it fits. */
const BODY_LIMIT = 65_000
/** How many characters of a body its notes may take, and how many of those one list or one quote may take. */
const NOTES_LIMIT = 40_000
const LIST_LIMIT = 15_000
const QUOTE_LIMIT = 4_000

const WHY_OPEN: Record<OpenChange['why'], string> = {
  'worker-said-no': 'its worker said that a requirement is not met',
  'worker-did-not-say': 'its worker did not say whether every requirement is met',
  'tasks-left': 'a task of the changes that this work covers is not ticked',
  'archive-failed': 'archiving it failed',
  'taken-away': 'its worker archived or removed it, and nobody checked that it was finished',
  new: 'this work added it',
}

/** Why each of the item's changes stays open, for the head of a body. */
export const leftOpen = (open: readonly OpenChange[]): LeftOpen[] =>
  open.map(({ name, why }) => ({ change: name, why: WHY_OPEN[why] }))

/**
 * What a run has to say beside its description. `leftOut` is how many open pull requests were not compared
 * with this one, because they come from forks. `noCode` is whether the pull request, past phase one,
 * changes only files under `openspec/`.
 */
export function notesOn(facts: SpecFacts, leftOut: number, noCode: boolean): Notes {
  const naming = (items: readonly string[], said: (list: string) => string): Notes['required'] =>
    items.length === 0 ? [] : [(room) => said(listed(items, asCode, room))]
  const ticked = facts.ticked.map((t) => `${asCode(t.task.slice(0, 300))} in ${asCode(t.change)}`)
  return {
    required: [
      ...(noCode
        ? [
            (room: number): string =>
              'This pull request changes no code.' +
              (ticked.length === 0 ? '' : ` It ticks ${listed(ticked, (t) => t, room / 2)}.`) +
              (facts.archived.length === 0 ? '' : ` It archives ${listed(facts.archived, asCode, room / 2)}.`),
          ]
        : []),
      ...naming(facts.dropped, (list) => `Only the specification is published, so these changes of the worker's were dropped: ${list}.`),
      ...naming(facts.unreadable, (list) => `These paths could not be read, so they stand as they were: ${list}.`),
      ...naming(facts.reverts, (list) => `This undoes changes of the base branch on purpose: ${list}.`),
      ...naming(
        facts.unreadSpecs,
        (list) => `No consistency read covers the edit of ${list}, because spec-check reads only open changes and decision records.`,
      ),
      ...naming(facts.recordsRead, (list) => `The links in these decision records were not checked: ${list}.`),
      ...(leftOut === 0
        ? []
        : [() => `${leftOut} open pull request${leftOut === 1 ? '' : 's'} from forks ${leftOut === 1 ? 'was' : 'were'} not compared with this one.`]),
      ...facts.open.flatMap(({ name, why, detail, unticked }) => [
        ...(detail === ''
          ? []
          : [(room: number): string => `Of ${asCode(name)}, ${why === 'archive-failed' ? '`openspec` said' : 'the worker said'}:\n\n${quoted(detail, Math.min(room, QUOTE_LIMIT))}`]),
        ...(unticked.length === 0 ? [] : [(room: number): string => `Not ticked in ${asCode(name)}:\n\n${tasks(unticked, room)}`]),
      ]),
    ],
    optional: facts.findings.map(({ of, text }) => `The consistency read still finds in ${asCode(of)}:\n\n${quoted(text, QUOTE_LIMIT)}`),
  }
}

/** As many tasks as fit, one on a line, and how many were left out. */
function tasks(unticked: readonly string[], room: number): string {
  const fit = fitting(unticked.map((t) => `- ${asCode(t.slice(0, 300))}`), 1, room)
  const left = unticked.length - fit.length
  return [...fit, ...(left === 0 ? [] : [fit.length === 0 ? `- ${left} in all` : `- and ${left} more`])].join('\n')
}
