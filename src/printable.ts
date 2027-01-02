/** Takes the place of text that begins as every token from `claude setup-token` does. */
const HIDDEN = '[hidden: it begins as a Claude token does. If it is one, revoke it at Anthropic]'

/** Takes the place of text that begins as an age private key does, whether an ordinary or a post-quantum one. */
const HIDDEN_KEY = '[hidden: it begins as an age private key does. If it is one, make a new key pair]'

/** An `age` private key, whole or cut short. The 20 characters it must have after its beginning keep a file named `age-secret-key-1.txt` from counting as a key. */
const PRIVATE_KEY = /AGE-SECRET-KEY-(?:PQ-)?1[0-9A-Z]{20}[^"`]*/gi

/**
 * Hides each `age` private key, up to the next double quote or backtick, or to the end. A seat file
 * or `igor.config.yaml` may hold one that somebody pasted in the wrong place.
 */
export const withoutPrivateKeys = (text: string): string => text.replace(PRIVATE_KEY, HIDDEN_KEY)

/**
 * Makes untrusted text safe to print. The author of a pull request can write anything in a seat
 * file, or as the name of a role file.
 *
 * Characters that could recolour the terminal, or start a line that looks like Igor's own, are
 * shown as escapes: control and format characters, and line and paragraph separators. Everything
 * from `sk-ant-` to the next double quote or backtick, or to the end, is hidden, since it may be a
 * token that somebody pasted in the wrong place. An `age` private key is hidden too.
 */
export const printable = (text: string): string =>
  withoutPrivateKeys(text)
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (c) => `\\u${c.codePointAt(0)!.toString(16).padStart(4, '0')}`)
    .replace(/sk-ant-[^"`]*/g, HIDDEN)
