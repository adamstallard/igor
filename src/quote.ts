/**
 * Showing somebody else's text in a post on GitHub: a path, a model's finding, a task, a command's
 * output. Inside code GitHub links no number, notifies nobody and closes no issue. Such text could still
 * end the code early, or be read back as one of the hidden marks by which Igor finds its own parts of a
 * post. `asCode` and `asCodeBlock` prevent both, so their result needs no further cleaning.
 */

/** Makes each hidden comment that looks like one of Igor's own marks visible, so that it is none. */
export const withoutMarks = (text: string): string => text.replace(/<!--(?=\s*igor:)/gi, '&lt;!--')

/** A fence that is longer than any run of backticks in the text, so that no run in it ends the code. */
function fence(text: string, least: number): string {
  let longest = least - 1
  for (const [run] of text.matchAll(/`+/g)) longest = Math.max(longest, run.length)
  return '`'.repeat(longest + 1)
}

/** Shows each character that a reader would not see, or that would end the line, by its code point. */
const visible = (text: string): string =>
  text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`)

/** Text on one line, as inline code. */
export function asCode(text: string): string {
  // GitHub's parser takes no run of more than 80 backticks for the start of inline code.
  const shown = withoutMarks(visible(text)).replace(/`{40,}/g, (run) => `[${run.length} backticks]`)
  const ticks = fence(shown, 1)
  // GitHub takes one space off each end of inline code that has one at both, so these are not shown.
  return `${ticks} ${shown} ${ticks}`
}

/** Text of several lines, as a code block. Put it on a line of its own. */
export function asCodeBlock(text: string): string {
  const shown = withoutMarks(text.replace(/\r\n?/g, '\n').split('\n').map(visible).join('\n').trimEnd())
  const ticks = fence(shown, 3)
  return `${ticks}text\n${shown}\n${ticks}`
}

/** The start of the text. A number never ends it half way, since the rest could be the number of another issue. */
export const cut = (text: string, room: number): string =>
  text.length > room ? `${text.slice(0, room).replace(/(?<!\d)\d+$/, '')}\n[cut]` : text

/**
 * A code block of the text, cut so that the block takes about `room` characters. It can be longer than the
 * text, because invisible characters are shown by their code points.
 */
export function quoted(text: string, room: number): string {
  let size = room
  let shown = asCodeBlock(cut(text, size))
  // The 50 are for the fences and for `[cut]`.
  while (shown.length > room + 50 && size > 0) {
    size = Math.min(size - 1, Math.floor((size * room) / shown.length))
    shown = asCodeBlock(cut(text, size))
  }
  return shown
}
