import type { Candidate, Tracker } from './adapter.js'
import { prBody, type TranscriptStore } from './execute.js'
import { PHASE_ONE_BLOCK, replyMarker, SPEC_TITLE, type OwnPull, type PullReview, type StaleApproval } from './phases.js'
import { asCode } from './quote.js'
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

/** Makes hidden comments that look like the marks of a body's parts visible, in somebody else's text. */
const withoutMarks = (text: string): string => text.replace(/<!--(?=\s*igor:)/gi, '&lt;!--')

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

const opening = (head: string, notes: readonly string[]): string =>
  notes.length === 0 ? head : `${head}\n\n${block(NOTES, withoutMarks(notes.join('\n\n')))}`

/** A whole body, for a run that describes what it did. */
export function composeBody(
  head: string,
  notes: readonly string[],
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
  return prBody(opening(head, notes), keepsItemOpen ? withoutClosers(own) : own, item, store)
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
export function refreshBody(body: string, head: string, notes: readonly string[], keepsItemOpen: boolean): string {
  const bare = replacePart(body, [NOTES], '') ?? body
  const described = keepsItemOpen ? withoutClosers(bare) : bare
  const opened = opening(head, notes)
  return replacePart(described, [HEAD, PHASE_ONE_BLOCK], opened) ?? `${opened}\n\n${described}`
}

/** Replaces the head of phase one, in the body of a pull request that is past it. */
export const correctBody = (body: string, head: string): string => replacePart(body, [PHASE_ONE_BLOCK], head) ?? body

const SHOWN = 20

/** Paths or commits for a sentence. A long list is cut, so that the sentence can still be found. */
export const listed = (items: readonly string[], show: (item: string) => string = asCode): string =>
  items.slice(0, SHOWN).map(show).join(', ') + (items.length > SHOWN ? ` and ${items.length - SHOWN} more` : '')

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
