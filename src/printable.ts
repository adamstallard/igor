/** Takes the place of text that begins as every token from `claude setup-token` does. */
const HIDDEN = '[hidden: it begins as a Claude token does. If it is one, revoke it at Anthropic]'

/**
 * Makes untrusted text safe to print. The author of a pull request can write anything in a seat
 * file, or as the name of a role file.
 *
 * Characters that could recolour the terminal, or start a line that looks like Igor's own, are
 * shown as escapes: control and format characters, and line and paragraph separators. Everything
 * from `sk-ant-` to the next quote or backtick is hidden, since it may be a token that somebody pasted in
 * the wrong place.
 */
export const printable = (text: string): string =>
  text
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (c) => `\\u${c.codePointAt(0)!.toString(16).padStart(4, '0')}`)
    .replace(/sk-ant-[^"`]*/g, HIDDEN)
