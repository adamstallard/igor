import type { Comment } from './adapter.js'
import { CATCH_UP_MARKER, CLAIM_MARKER } from './claiming.js'

/**
 * An item's comments, as a caller gives them to `commentLines` for a prompt. The caller says which
 * one is the handoff and which are answers: nothing in this module reads a deferral, or knows which
 * prompt it writes for.
 */
export interface Thread {
  /** Oldest first, as `commentsSince` returns them. */
  comments: readonly Comment[]
  /** The link of the comment by which an Igor last handed the item back, where one is known. */
  handoff?: string
  /** The entries of `comments` that answer the handoff. */
  answers: readonly Comment[]
  /** Entries of `comments` that get room before every other, the newest of them first. */
  first?: readonly Comment[]
  /** What is left of `COMMENT_ROOM`, where the prompt has already spent part of it. */
  room?: number
  /**
   * The entries of `comments` after the handoff whose authors can't answer it, or whose access could not
   * be read. Triage's prompt leaves these out. A bot can't answer, but where another Igor asks why its own
   * pull request was closed, that question is kept out of this list, so that triage sees what a later
   * reply may be to. Where `handoff` is absent, no comment marks the start: the list then holds what was
   * said since the item was handed back, or since the pull request whose close answers are counted from
   * was closed.
   */
  cannotAnswer?: readonly Comment[]
}

/**
 * The id that ends a comment's link, from its `#` on, by which two links are compared. Renaming the
 * repository changes the part before the `#` and keeps the id. A link with no `#` comes back whole.
 */
export const idIn = (link: string): string => /#.+$/.exec(link)?.[0] ?? link

/**
 * Whether `link`, which the Igor stored in an earlier run or cycle, is the link of `comment` as just read.
 * It still is where the repository was renamed in between.
 */
export const isLinkOf = (link: string | undefined, comment: Pick<Comment, 'link'>): boolean =>
  link !== undefined && comment.link !== undefined && idIn(link) === idIn(comment.link)

/**
 * The most characters one prompt spends on comments, their authors, links and delimiters included.
 * Only the note of how many were left out comes on top.
 */
export const COMMENT_ROOM = 8000

/** How many characters are shown of a comment that is not an answer. */
const PER_COMMENT = 1000

/** Characters are code points, so no cut falls inside a surrogate pair. */
const lengthOf = (text: string): number => [...text].length

function firstCharacters(text: string, count: number): string {
  // A string never holds more code points than code units.
  return text.length <= count ? text : [...text].slice(0, count).join('')
}

/** An item's body as a prompt holds it. One longer than `limit` characters is cut there, and a last line says so. */
export function cutTo(body: string, limit: number): string {
  const start = firstCharacters(body, limit)
  return start === body ? body : `${start}\n[truncated]`
}

/**
 * Text read from an item, made safe to stand inside `<item>` or `<comment>`: neither delimiter can
 * be opened or closed from inside it.
 *
 * Cut a text before passing it here, never after: a cut in the middle of `&lt;` would leave a
 * fragment that no longer stands for `<`.
 */
export function defused(text: string): string {
  return text.replace(/<(?=\/?(?:item|comment))/gi, '&lt;')
}

/** Text made safe to stand in a quoted attribute: it can end neither the attribute, the tag, nor the tag's one line. */
const attribute = (text: string): string =>
  text.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\r\n\u2028\u2029]+/g, ' ')

/**
 * Whether a comment is one an Igor posts as it claims an item or catches one up. Only the marker as
 * the last line of a bot's comment counts: a person may paste a claim message, and a handoff may
 * quote one.
 */
function announcesClaim(comment: Comment): boolean {
  if (comment.bot !== true) return false
  const last = comment.body.trimEnd().split('\n').at(-1)
  return last === CLAIM_MARKER || last === CATCH_UP_MARKER
}

/** One comment as a prompt shows it, cut to its first `shown` characters. A cut adds a note, which ends in the text `whole`. */
function block(comment: Comment, mark: '' | ' handoff' | ' answer', shown: number, whole = ''): string {
  const all = lengthOf(comment.body)
  const link = comment.link === undefined ? '' : ` link="${attribute(comment.link)}"`
  const review = comment.verdict === undefined ? '' : ` review="${attribute(comment.verdict)}"`
  // Anyone who opens a pull request can put a quote or a tag in a file's name.
  const file = comment.file === undefined ? '' : ` file="${attribute(comment.file)}"`
  const line = comment.line === undefined ? '' : ` line="${comment.line}"`
  return [
    `<comment by="${attribute(comment.author)}" at="${attribute(comment.at)}"${link}${review}${file}${line}${mark}>`,
    defused(firstCharacters(comment.body, shown)),
    ...(shown < all ? [`[cut: the first ${grouped(shown)} of ${grouped(all)} characters${whole}]`] : []),
    '</comment>',
  ].join('\n')
}

const grouped = (n: number): string => n.toLocaleString('en-US')

/**
 * The lines that show an item's comments in a prompt, oldest first. A claim message, which an Igor posts
 * as it takes an item, is not shown unless it is the handoff. Where that leaves no comment, there are no lines.
 *
 * The comments share the room in this order: those in `first`, then the handoff, then the answers, then
 * the rest. Within each group, a newer comment gets room before an older one. An answer is shown whole,
 * and any other comment up to `PER_COMMENT` characters. The first comment that does not fit ends this:
 * an answer is cut to the room left, any other comment is left out, and so is every comment after it in
 * that order. Going on to a shorter one could show an older comment of the same group without the newer
 * one that overruled it.
 *
 * The comments in `without` are never shown. Where any comment was left out, the first line says how
 * many, those in `without` included. Claim messages that are not shown aren't counted.
 */
export function commentLines(
  { comments, handoff, answers, first = [], room: given = COMMENT_ROOM }: Thread, without: readonly Comment[] = [],
): string[] {
  const isHandoff = (c: Comment): boolean => isLinkOf(handoff, c)
  const thread = comments.filter((c) => isHandoff(c) || !announcesClaim(c))
  if (thread.length === 0) return []

  const answering = new Set(answers)
  const ahead = new Set(first)
  const turn = (c: Comment): number => (ahead.has(c) ? 0 : isHandoff(c) ? 1 : answering.has(c) ? 2 : 3)
  // The sort is stable, so each group stays newest first.
  const inTurn = thread.filter((c) => !without.includes(c)).reverse().sort((a, b) => turn(a) - turn(b))

  const heading = 'comments, oldest first'
  let room = given - lengthOf(`${heading}:`)
  const shown = new Map<Comment, string>()
  for (const comment of inTurn) {
    const all = lengthOf(comment.body)
    const isAnswer = !isHandoff(comment) && answering.has(comment)
    const mark = isHandoff(comment) ? ' handoff' : isAnswer ? ' answer' : ''
    // The 1 is the line break before the block.
    const size = (n: number): number => lengthOf(block(comment, mark, n)) + 1
    const wanted = isAnswer ? all : Math.min(all, PER_COMMENT)
    const fits = size(wanted) <= room
    const take = fits ? wanted : isAnswer ? most(wanted - 1, (n) => size(n) <= room) : 0
    if (!fits && take === 0) break
    shown.set(comment, block(comment, mark, take))
    room -= size(take)
    if (!fits) break
  }

  const leftOut = thread.length - shown.size
  return [
    leftOut === 0 ? `${heading}:` : `${heading} (${grouped(leftOut)} left out):`,
    ...thread.flatMap((c) => shown.get(c) ?? []),
  ]
}

/** The largest count up to `limit` that `fits`, or 0. Once `fits` is false for a count, it must be for every larger one. */
function most(limit: number, fits: (n: number) => boolean): number {
  let low = 0
  let high = limit
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (fits(middle)) low = middle
    else high = middle - 1
  }
  return low
}

/**
 * The comment a run answers, shown on its own and cut to its first `COMMENT_ROOM` characters. Where
 * it is cut, a note after its text says so and gives the comment's link, if it has one.
 */
export function answeredComment(comment: Comment): string {
  const whole = comment.link === undefined ? '' : `; the whole comment is at ${attribute(comment.link)}`
  return block(comment, '', Math.min(lengthOf(comment.body), COMMENT_ROOM), whole)
}

/** The characters `lines` take in a prompt, counted as `commentLines` counts its own. */
export const roomTaken = (lines: readonly string[]): number => lengthOf(lines.join('\n'))
