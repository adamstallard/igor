/**
 * Showing somebody else's text in a post on GitHub: a path, a model's finding, a task, a command's
 * output. Inside code GitHub links no number, notifies nobody and closes no issue, so the only
 * thing such text could still do is end the code early. Both functions prevent that.
 */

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
  const shown = visible(text)
  const ticks = fence(shown, 1)
  // GitHub takes one space off each end of inline code that has one at both, so these are not shown.
  return `${ticks} ${shown} ${ticks}`
}

/** Text of several lines, as a code block. Put it on a line of its own. */
export function asCodeBlock(text: string): string {
  const shown = text.replace(/\r\n?/g, '\n').split('\n').map(visible).join('\n').trimEnd()
  const ticks = fence(shown, 3)
  return `${ticks}text\n${shown}\n${ticks}`
}
