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
  /**
   * The entries of `comments` after the handoff whose authors can't answer it, or whose access could not
   * be read, save for an Igor's question about its closed pull request. Where `handoff` is absent,
   * the entries since the deferral began are held to the same rule.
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
const ROOM = 8000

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

/** One comment as a prompt shows it, cut to its first `shown` characters. */
function block(comment: Comment, mark: '' | ' handoff' | ' answer', shown: number): string {
  const all = lengthOf(comment.body)
  const link = comment.link === undefined ? '' : ` link="${attribute(comment.link)}"`
  return [
    `<comment by="${attribute(comment.author)}" at="${attribute(comment.at)}"${link}${mark}>`,
    defused(firstCharacters(comment.body, shown)),
    ...(shown < all ? [`[cut: the first ${grouped(shown)} of ${grouped(all)} characters]`] : []),
    '</comment>',
  ].join('\n')
}

const grouped = (n: number): string => n.toLocaleString('en-US')

/**
 * The lines that show an item's comments in a prompt. None where the item has no comment but claim messages.
 *
 * The handoff gets room first, then the answers, then the rest, the newest first in each group.
 * Nothing is added after the first comment that does not fit whole, even where an older, shorter one
 * would. An answer that does not fit whole is cut to the room left; any other is left out.
 *
 * The comments in `without` are never shown. They count as left out, apart from claim messages.
 */
export function commentLines({ comments, handoff, answers }: Thread, without: readonly Comment[] = []): string[] {
  const isHandoff = (c: Comment): boolean => isLinkOf(handoff, c)
  const thread = comments.filter((c) => isHandoff(c) || !announcesClaim(c))
  if (thread.length === 0) return []

  const answering = new Set(answers)
  const newestFirst = thread.filter((c) => !without.includes(c)).reverse()
  const inTurn = [
    ...newestFirst.filter(isHandoff),
    ...newestFirst.filter((c) => !isHandoff(c) && answering.has(c)),
    ...newestFirst.filter((c) => !isHandoff(c) && !answering.has(c)),
  ]

  const heading = 'comments, oldest first'
  let room = ROOM - lengthOf(`${heading}:`)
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
