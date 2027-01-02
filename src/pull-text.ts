import type { Candidate, Tracker } from './adapter.js'
import { prBody, type TranscriptStore } from './execute.js'
import type { OpenChange, PutBack, SpecFacts } from './spec-steps.js'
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
  const more = left.length - NAMED_LIMIT
  const which =
    left.slice(0, NAMED_LIMIT).map((l) => `${asCode(l.change)} has work left: ${l.why}`).join('; ') +
    (more <= 0 ? '' : `; and so ${more === 1 ? 'has' : 'have'} ${more} more`)
  return (
    `**Merging this leaves ${item.name} open**, because ${which}. To have ${role.name} go on after the merge, ` +
    `add ${role.name}'s label to the issue, removing it first if it is there.\n\n${item.reference}`
  )
}

/** The head of a body past phase one. */
export const buildHead = (role: Role, item: ItemText, left: readonly LeftOpen[]): string =>
  block(HEAD, itemReference(role, item, left))

const UNDESCRIBED = '**This pull request holds an implementation.**'

/** Whether a body past phase one still describes the specification. */
export const describesSpecification = (body: string): boolean => body.includes(PHASE_ONE_BLOCK) || body.includes(UNDESCRIBED)

/**
 * The head that a cycle writes over phase one's, where a phase two pushed and died before it wrote its own.
 * A catch-up, which keeps the description, writes this head again, so that it goes on saying what the
 * description is of.
 */
export const unwrittenHead = (role: Role, item: ItemText, left: readonly LeftOpen[]): string =>
  block(
    HEAD,
    `${UNDESCRIBED} The run that wrote it ended before it could describe it here, so ` +
      `read the commits. Any text below describes the specification.\n\n${itemReference(role, item, left)}`,
  )

/** The head, and after it what the run has to say beside its description: see `notesOn`. */
const opening = (head: string, notes: readonly string[]): string =>
  notes.length === 0 ? head : `${head}\n\n${block(NOTES, notes.join('\n\n'))}`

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
  // Pass `prBody` the reference alone, never the whole head and notes: it builds a regular expression
  // from that text, and JavaScript throws on one that is too long.
  const described = prBody(text.reference, keepsItemOpen ? withoutClosers(own) : own, item, store)
  return `${opening(head, notes)}${described.slice(text.reference.length)}`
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
  return withHead(keepsItemOpen ? withoutClosers(bare) : bare, HEADS, opening(head, notes))
}

const HEADS = [HEAD, PHASE_ONE_BLOCK]

/**
 * A body whose head is replaced by `top`, or that starts with `top` if it had no head. If GitHub would
 * refuse the result as too long, `top` goes first, and the description after it is cut at its end.
 */
function withHead(body: string, marks: readonly string[], top: string): string {
  const made = replacePart(body, marks, top) ?? `${top}\n\n${body}`
  if (made.length <= GITHUB_LIMIT) return made
  return `${top}\n\n${cut(replacePart(body, marks, '') ?? body, GITHUB_LIMIT - top.length - 10)}`
}

/** Replaces the head of phase one, in the body of a pull request that is past it. */
export const correctBody = (body: string, head: string): string =>
  replacePart(body, [PHASE_ONE_BLOCK], '') === undefined ? body : withHead(body, [PHASE_ONE_BLOCK], head)

/** The items in one line, as many as fit in `room`, and how many were left out. */
export function listed<T>(items: readonly T[], show: (item: T) => string, room = LIST_LIMIT): string {
  const shown: string[] = []
  let size = 0
  for (const item of items) {
    const text = show(item)
    size += text.length + 2
    if (size > room) break
    shown.push(text)
  }
  const left = items.length - shown.length
  return left === 0 ? shown.join(', ') : shown.length === 0 ? `${left} in all` : `${shown.join(', ')} and ${left} more`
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
  return `${commit} answers ${named}.\n\n${cut(keepsItemOpen ? withoutClosers(words) : words, REPLY_LIMIT)}`
}

const reviewLink = (pull: Pick<OwnPull, 'url'>, review: PullReview, text: string): string =>
  `[${text}](${pull.url}#pullrequestreview-${review.id})`

/** The reply to an approval that cannot start the build. */
export function staleReply(pull: Pick<OwnPull, 'url'>, stale: StaleApproval): string {
  const reasons = [
    ...(stale.commits.length > 0 ? [`these commits landed after it: ${listed(stale.commits, (sha) => sha)}`] : []),
    ...(stale.rewritten ? ['the branch was rewritten after it'] : []),
    ...(stale.paths.length > 0 ? [`the pull request also changes: ${listed(stale.paths, asCode)}`] : []),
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
/**
 * The most that one list, one quote and one reply take. Keep the first two small: no note is cut to make
 * room for another, so all of them and the head together have to stay far below GitHub's limit.
 */
const LIST_LIMIT = 1_500
const QUOTE_LIMIT = 1_500
/**
 * The same for the files that phase one drops. A worker that built at phase one can have changed many, and
 * the longest of the other notes come only after phase one, so this list can take more.
 */
const DROPPED_LIMIT = 10_000
const REPLY_LIMIT = 15_000
/** How many changes the head of a body names. */
const NAMED_LIMIT = 10

/** Gives the address of a file of the pull request, by its path. */
export type FileLink = (path: string) => string

const counted = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`
const were = (n: number): string => (n === 1 ? 'was' : 'were')

/** Why each of the item's changes stays open, for the head of a body. */
export const leftOpen = (open: readonly OpenChange[], link: FileLink): LeftOpen[] =>
  open.map(({ name, why, tasks: { left, total, gone } }) => {
    const text = `${left} of ${counted(total, 'task')} ${left === 1 ? 'is' : 'are'} unfinished`
    const count = left === 0 ? '' : gone === true ? `${text}, in a list that the worker removed` : `[${text}](${link(`openspec/changes/${name}/tasks.md`)})`
    const said = {
      'worker-said-no': 'its worker said that a requirement is not met',
      'worker-did-not-say': 'its worker did not say whether every requirement is met',
      'tasks-left': count === '' ? 'another change that this work covers has an unfinished task' : '',
      'open-questions': 'its `design.md` lists an open question',
      'archive-failed': 'archiving it failed',
      'not-asked': count === '' ? 'this run asked no worker whether its requirements are met' : '',
    }[why]
    return { change: name, why: [said, count].filter((text) => text !== '').join(', and ') }
  })

/**
 * What a run has to say beside its description, each note whole. `leftOut` is how many open pull requests
 * were not compared with this one, because they come from forks. `noCode` is whether the pull request,
 * past phase one, changes only files under `openspec/`.
 */
export function notesOn(facts: SpecFacts, leftOut: number, noCode: boolean, link: FileLink): string[] {
  const naming = (items: readonly string[], said: (list: string) => string): string[] => (items.length === 0 ? [] : [said(listed(items, asCode))])
  const quoting = (said: string, words: string): string[] => (words === '' ? [] : [`${said}:\n\n${quoted(words, QUOTE_LIMIT)}`])
  const refused = facts.open.filter((c) => c.why === 'archive-failed')
  const late = [...new Set(facts.unfixed)].map((of) => ({ of, count: facts.unfixed.filter((name) => name === of).length }))
  return [
    ...(noCode
      ? [
          'This pull request changes no code.' +
            (facts.ticked.length === 0 ? '' : ` It ticks ${listed(facts.ticked, (t) => `[${counted(t.tasks, 'task')}](${link(t.path)}) of ${asCode(t.change)}`)}.`) +
            (facts.archived.length === 0 ? '' : ` It archives ${listed(facts.archived, asCode)}.`),
        ]
      : []),
    ...(facts.questions.length === 0
      ? []
      : [`${listed(facts.questions, (q) => `${asCode(q.change)} has [${counted(q.count, 'open question')}](${link(`openspec/changes/${q.change}/design.md`)})`)}.`]),
    ...(facts.dropped.length === 0
      ? []
      : [`Only the specification is published, so these changes of the worker's were dropped: ${listed(facts.dropped, asCode, DROPPED_LIMIT)}.`]),
    ...naming(facts.unreadable, (list) => `These paths could not be read, so they stand as they were: ${list}.`),
    ...putBackNote(facts.putBack),
    ...naming(facts.reverts, (list) => `This undoes changes of the base branch on purpose: ${list}.`),
    ...naming(
      facts.unreadSpecs,
      (list) => `No consistency read covers the edit of ${list}, because spec-check reads only open changes and decision records.`,
    ),
    ...(late.length === 0 ? [] : [`The last consistency reads had findings that no worker was given: ${listed(late, (l) => `${l.count} on ${asCode(l.of)}`)}.`]),
    ...naming(facts.recordsRead, (list) => `The links in these decision records were not checked: ${list}.`),
    ...(leftOut === 0 ? [] : [`${counted(leftOut, 'open pull request')} from forks ${were(leftOut)} not compared with this one.`]),
    // The worker answers once for all the changes, so its words are the same for each.
    ...quoting('Of the requirements, the worker said', facts.open.find((c) => c.why === 'worker-said-no')?.detail ?? ''),
    // The 7 are the length of `[cut]` and of the line breaks before and after it.
    ...quoting('`openspec` or spec-check refused the archive', refused.map((c) => cut(`${c.name}: ${c.detail}`, Math.floor(QUOTE_LIMIT / refused.length) - 7)).join('\n')),
  ]
}

/** What a body or a handoff says of the changes that a worker took away. It is empty where there is none. */
export function putBackNote(changes: readonly PutBack[]): string[] {
  if (changes.length === 0) return []
  const specs = [...new Set(changes.flatMap((change) => change.specs))]
  return [
    `The worker archived or deleted ${listed(changes, (c) => asCode(c.name))}, which ${were(changes.length)} put back.` +
      (specs.length === 0 ? '' : ` These specs are again what they were before the worker started: ${listed(specs, asCode)}.`),
  ]
}
