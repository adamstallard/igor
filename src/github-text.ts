import { bareName } from './signals.js'

/** From the offset `from`, up to and not including `to`. */
interface Span {
  from: number
  to: number
}

interface Line extends Span {
  text: string
}

function linesOf(text: string): Line[] {
  const lines: Line[] = []
  let from = 0
  for (const { index, 0: ending } of text.matchAll(/\r\n|\r|\n|$/g)) {
    lines.push({ from, to: index, text: text.slice(from, index) })
    from = index + ending.length
  }
  return lines
}

/** Three or more backticks or tildes in a row, which can open or close a fence. */
const FENCE_RUN = /`{3,}|~{3,}/
/** The start of raw HTML: a tag, a comment or a declaration. */
const HTML = /<[A-Za-z/!?]/

const isBlank = (text: string): boolean => /^[ \t]*$/.test(text)

/**
 * The last line of the fence that opens at `lines[at]`, or `undefined` where `lines[at]` may open no
 * fence or the fence's end is in doubt. A line of backticks indented four spaces can be a paragraph's
 * text, and GitHub ends a fence of more than 255 backticks at a shorter run.
 */
function fenceEnd(lines: readonly Line[], at: number): number | undefined {
  const opening = /^( {0,3})(`{3,255})[^`]*$/.exec(lines[at]!.text)
  if (opening === null) return undefined
  const [, indent = '', ticks = ''] = opening
  for (let i = at + 1; i < lines.length; i += 1) {
    const { text } = lines[i]!
    if (isBlank(text)) continue
    // A line further left can end the list item that the fence is in, and the fence with it.
    if (!text.startsWith(indent)) return undefined
    const closing = /^([ \t]*)(`{3,})[ \t]*$/.exec(text)
    if (closing === null || closing[2]!.length < ticks.length) continue
    return closing[1] === indent ? i : undefined
  }
  return undefined
}

/** A URL in characters that cannot end it early, at the text's start or after a space or a `(`. */
const PLAIN_URL =
  /(?<![^\s(])https?:\/\/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*(?:\.[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)+(?::\d+)?\/[A-Za-z0-9\-._~/@:%?#=&+,]*/g

/**
 * The code spans and URLs of lines with no blank line among them. It gives none at all where the
 * place of any one is in doubt. `html` says that raw HTML may begin in these lines.
 */
function inlineSpans(lines: readonly Line[]): { code: Span[]; urls: Span[]; html: boolean } {
  const none = { code: [], urls: [], html: lines.some(({ text }) => HTML.test(text)) }
  const code: Span[] = []
  /** The lines with each code span made one backtick. */
  const outside: string[] = []
  for (const { from, text } of lines) {
    // In a table, a `|` ends the cell even where backticks stand on both sides of it.
    if (/``|\\`|\|/.test(text)) return none
    const ticks = [...text.matchAll(/`/g)].map((m) => m.index)
    if (ticks.length % 2 === 1) return none
    for (let i = 0; i < ticks.length; i += 2) code.push({ from: from + ticks[i]!, to: from + ticks[i + 1]! + 1 })
    outside.push(text.replace(/`[^`]*`/g, '`'))
  }
  // A tag, a link or an address that starts first can hold a backtick, which then opens no code span.
  // GitHub also links no address after a `[` that nothing closes.
  if (outside.some((text) => /[<[]/.test(text))) return none
  const heldInAddress = (word: string): boolean => word.includes('`') && /:\/\/|www\.|mailto:|xmpp:/i.test(word)
  if (outside.some((text) => text.split(/[ \t]/).some(heldInAddress))) return none
  const urls = lines.flatMap(({ from, text }) =>
    [...text.matchAll(PLAIN_URL)].map(({ index, 0: url }) => ({ from: from + index, to: from + index + url.length })))
  return { code, urls, html: false }
}

/**
 * The code and the URLs that every reading of the text agrees on. **Keep these rules plain, and use
 * no Markdown parser:** GitHub's reads odd text differently from any other, and an `@` taken for code
 * that GitHub shows as text notifies somebody. Where a rule proves wrong, narrow it or drop it. What
 * is missed here only makes code copy with a zero-width space in it.
 */
function certain(text: string): { code: Span[]; urls: Span[] } {
  const code: Span[] = []
  const urls: Span[] = []
  const lines = linesOf(text)
  let paragraph: Line[] = []
  /**
   * Takes in the paragraph's code and URLs, and says whether raw HTML may have begun in it. Where that
   * ends is in doubt, and so is all that follows.
   */
  const endParagraph = (): boolean => {
    const found = inlineSpans(paragraph)
    for (const span of found.code) code.push(span)
    for (const span of found.urls) urls.push(span)
    paragraph = []
    return found.html
  }
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!
    if (isBlank(line.text)) {
      if (endParagraph()) break
      continue
    }
    if (FENCE_RUN.test(line.text)) {
      // In raw HTML no line is a fence.
      const end = endParagraph() ? undefined : fenceEnd(lines, i)
      // Any fence may be open from here on.
      if (end === undefined) break
      code.push({ from: line.from, to: lines[end]!.to })
      i = end
      continue
    }
    paragraph.push(line)
  }
  endParagraph()
  return { code, urls }
}

/** Says whether an offset is in one of `spans`, which are in order. Ask of offsets in rising order. */
function inSpans(spans: readonly Span[]): (at: number) => boolean {
  let i = 0
  return (at) => {
    while (i < spans.length && spans[i]!.to <= at) i += 1
    return i < spans.length && spans[i]!.from <= at
  }
}

/** Without its leading byte order marks, which GitHub drops. */
const withoutMarks = (text: string): string => text.replace(/^\uFEFF+/, '')

/**
 * Every HTML entity that GitHub shows as `@`. In raw HTML the numbered ones need no semicolon.
 * Elsewhere one without it is plain text, and it becoming an `@` that notifies nobody does no harm.
 */
const AT_ENTITY = /&(?:#0*64(?!\d);?|#x0*40(?![\da-f]);?|commat;)/gi

const ZERO_WIDTH_SPACE = '\u200B'

/**
 * Text for a comment or an issue, changed so that no `@` in it notifies anybody: U+200B follows
 * each `@`, and an entity that stands for `@` is turned into one first.
 *
 * Two kinds of `@` are left as they are, so that they can be copied: one that is certain to be in code
 * or in a web address, and one in a word such as `git@github.com`, where GitHub reads no mention.
 */
export function notifyingNobody(text: string): string {
  const given = withoutMarks(text)
  const isCode = inSpans(certain(given).code)
  const decoded = given.replace(AT_ENTITY, (entity, at: number) => (isCode(at) ? entity : '@'))

  const { code, urls } = certain(decoded)
  const inCode = inSpans(code)
  const inUrl = inSpans(urls)
  /** Whether the word so far holds an `@`, or an `&`, which can begin an entity that ends right before the `@`. */
  let marked = false
  return decoded.replace(/[\s&@]/g, (sign, at: number) => {
    if (sign !== '@') {
      marked = sign === '&' || (marked && !/\s/.test(sign))
      return sign
    }
    // Only a word's first `@` can be left for being in an address: GitHub may link the address and then
    // read a mention right after it. Don't
    // count `_` as a letter: `_@alice_` is a mention in italics.
    const inAddress = !marked && /[A-Za-z0-9]/.test(decoded[at - 1] ?? '')
    marked = true
    const keep = inCode(at) || inUrl(at) || inAddress || decoded[at + 1] === ZERO_WIDTH_SPACE
    return keep ? sign : `${sign}${ZERO_WIDTH_SPACE}`
  })
}

/** A line that opens a fence, after any spaces and list markers. */
const OPENS_FENCE = /^[ \t]*(?:(?:[-+*][ \t]|\d{1,9}[.)][ \t])[ \t]*)*(?:`{3,}[^`]*$|~{3,})/
/** A line that begins a list item or a heading. */
const STARTS_BLOCK = /^\s*(?:[-+*]|\d{1,9}[.)]|#{1,6})\s/

/** What GitHub leaves out of a URL at its end: punctuation, and the marks that close italics, bold or strikethrough. */
const endOf = (url: string): string => {
  let end = url.length
  while (end > 0 && '_*~.,:;!?'.includes(url[end - 1]!)) end -= 1
  return url.slice(end)
}

/**
 * A paragraph with a `)` in place of each code span and each URL, and a space in place of each link's
 * destination. The `)` lets underscores right after code or a URL close italics, which they can't do
 * right after a space.
 */
function wordsOf(paragraph: string): string {
  const runs = [...paragraph.matchAll(/`+/g)].map(({ index, 0: run }) => ({ at: index, length: run.length }))
  /** From where a run of backticks starts to where the next run of the same length does. */
  const next = new Map<number, number>()
  const nearest = new Map<number, number>()
  for (const { at, length } of [...runs].reverse()) {
    const following = nearest.get(length)
    if (following !== undefined) next.set(at, following)
    nearest.set(length, at)
  }
  let words = ''
  let read = 0
  for (const { at, length } of runs) {
    const end = next.get(at)
    if (at < read || end === undefined) continue
    words += `${paragraph.slice(read, at)})`
    read = end + length
  }
  words += paragraph.slice(read)
  return words
    .replace(/(?::\/\/|(?<![\p{L}\p{N}])www\.)[^\s<>"')\]|`]*/giu, (url) => `)${endOf(url)}`)
    .replace(/\]\([^\s)]*/g, '] ')
}

/** Where the last underscores that can close italics or bold start: right after any character but a space, with no letter or digit after them. */
const lastClosing = (words: string): number => [...words.matchAll(/(?<=[^\s_])_+(?![\p{L}\p{N}_])/gu)].at(-1)?.index ?? -1

/**
 * Whether `words` holds the mention that `name` matches, such as `@name`, as a word of its own. Underscores
 * right before it make it part of a word, as in `ops_@name`, unless they open italics or bold, as in `_@name_`.
 */
function standsIn(words: string, name: RegExp): boolean {
  let closing: number | undefined
  for (const { index, 0: found } of words.matchAll(name)) {
    let start = index
    while (words[start - 1] === '_') start -= 1
    // Two alternatives, since in Node `[\p{L}\p{N}]$` fails to match a letter above U+FFFF.
    if (/(?:\p{L}|\p{N})$/u.test(words.slice(Math.max(0, start - 2), start))) continue
    if (start === index) return true
    // A backslash makes the underscore plain text.
    if (words[start - 1] === '\\') continue
    closing ??= lastClosing(words)
    if (closing >= index + found.length) return true
  }
  return false
}

/**
 * Whether a comment, a review or an item's body mentions `account`: `@` and the account's name
 * without its `[bot]` suffix, in any letter case, as a word of its own. An `@` in a URL, in code or
 * on a line that opens with `>` is no mention.
 *
 * It reads code as most people write it, not every shape that GitHub's Markdown allows. Where it is
 * wrong, the Igor answers a comment that did not ask it, or a person has to ask again.
 */
export function mentionsAccount(text: string, account: string): boolean {
  const name = bareName(account).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (name === '') return false
  const mention = new RegExp(`@${name}(?![\\p{L}\\p{N}-])`, 'giu')

  let paragraph: string[] = []
  /** The backticks or tildes that opened the fence the line is in. */
  let fence = ''
  const inParagraph = (): boolean => {
    const words = paragraph.join('\n')
    paragraph = []
    return standsIn(words, mention) && standsIn(wordsOf(words), mention)
  }
  for (const { text: line } of linesOf(withoutMarks(text))) {
    const quoted = /^\s*>/.test(line)
    if (fence !== '') {
      const run = line.trim()
      if (run.startsWith(fence) && [...run].every((c) => c === fence[0])) fence = ''
    } else if (quoted || line.trim() === '' || OPENS_FENCE.test(line)) {
      if (inParagraph()) return true
      if (!quoted) fence = /`{3,}|~{3,}/.exec(line)?.[0] ?? ''
    } else {
      // A backtick in one list item closes no code span in the next.
      if (STARTS_BLOCK.test(line) && inParagraph()) return true
      paragraph.push(line)
    }
  }
  return inParagraph()
}
