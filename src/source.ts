/**
 * A provenance item's `source`: the place a citation came from, as `<host>:<identifier>`.
 *
 * The host is a kind of place, such as `github` or `jira`, not a domain.
 */

/** Nothing that starts `//` may follow the colon, so that a url is never taken for a source. */
const SOURCE = /^([a-z0-9-]+):(?!\/\/)\S+$/

/**
 * `<owner>/<name>` in the characters GitHub allows, with `.` and `..` refused as names.
 *
 * Keep it this strict, because the identifier is put into an API path as it stands. There a `/`, a
 * `?` or a `..` would change which endpoint GitHub is asked for.
 */
const GITHUB_REPO = /^[a-z0-9_-]+\/(?!\.{1,2}$)[a-z0-9._-]+$/i

const GITHUB = 'github:'

/** The repository a `github:` source names, or undefined for a source on any other host. */
export function githubRepo(source: string): string | undefined {
  return source.startsWith(GITHUB) ? source.slice(GITHUB.length) : undefined
}

/** What is wrong with a source's form, or undefined where nothing is. */
export function sourceProblem(value: unknown): string | undefined {
  if (typeof value !== 'string' || !SOURCE.test(value)) {
    return 'must be <host>:<identifier>, such as github:acme/web or jira:ACME'
  }
  const repo = githubRepo(value)
  if (repo !== undefined && !GITHUB_REPO.test(repo)) {
    return 'must name one repository on github.com, as github:<owner>/<name>'
  }
  return undefined
}

/**
 * Text from an entry or a config file, with control and invisible characters escaped. Anyone who
 * can propose an entry may have written it, and it goes to a terminal or a pull request, where
 * such a character would act on what surrounds it or hide.
 */
export function visible(value: string): string {
  return value.replace(
    /[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/gu,
    (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`,
  )
}

export const quoted = (value: string): string => `"${visible(value)}"`

/** A regex class of the characters that print as nothing: spaces, control characters and fillers. */
const UNSEEN = String.raw`\s\p{C}\p{Default_Ignorable_Code_Point}`
const UNSEEN_ANYWHERE = new RegExp(`[${UNSEEN}]`, 'gu')
/**
 * What may come before a link: unseen characters, and the quote, bracket or Markdown mark it stands
 * in. Nothing else is skipped: `%67` is an encoded `g`, so `%67ithub.com` without it would be read as
 * `ithub.com` and not as GitHub.
 */
const BEFORE_LINK = new RegExp(`^[${UNSEEN}\\p{Ps}\\p{Pi}<"'*_\`]+`, 'u')
/** Splits a link in two: all that comes before its path, and the path with whatever follows. */
const HEAD_AND_PATH = new RegExp(`^((?:[a-z0-9+\\-${UNSEEN}]*:)?[/\\\\${UNSEEN}]*[^/\\\\?#]*)(.*)$`, 'isu')
/**
 * A link's scheme. Neither this pattern nor the one above lets it hold a dot, so the `github.com:` in
 * `github.com:443/acme/web` is read as a host.
 */
const SCHEME = /^(?:[a-z][a-z0-9+-]*:(?=[/\\])|https?:)/i

/** Whether a host is github.com as a browser reads it, whatever its case or encoding. */
function isGitHub(host: string): boolean {
  try {
    // A browser drops unseen characters from a host, encoded ones too, so they go before the
    // length is measured. No DNS name is longer than 253 characters. The limit is there because
    // `URL` slows down with the square of a host's length.
    const name = decodeURIComponent(host).replace(UNSEEN_ANYWHERE, '')
    return name.length <= 253 && /^(?:www\.)?github\.com\.?$/.test(new URL(`https://${name}`).hostname)
  } catch {
    return false
  }
}

/**
 * Whether a path still holds a `..` once everything in it is decoded.
 *
 * A link can name one repository and open another this way. GitHub answers
 * `acme/web/issues/..%2F..%2F..%2Fapi` with a redirect to
 * `acme/web/issues/created_by/../../../api`, where the browser follows each `..` and opens
 * `acme/api`. A dot may be encoded twice over, or have an encoded newline beside it that the
 * browser drops. So the path is decoded until nothing changes and its unseen characters are removed,
 * rather than searched for known encodings.
 */
function hidesDotDot(path: string): boolean {
  let decoded = path
  for (let round = 0; ; round++) {
    const next = decoded.replace(/%([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    if (next === decoded) break
    // An honest link is encoded once or twice. One still changing by now is taken to hide something.
    if (round === 5) return true
    decoded = next
  }
  return decoded
    .replace(UNSEEN_ANYWHERE, '')
    .split(/[/\\]/)
    .includes('..')
}

/**
 * The `<owner>/<name>` written in a link to github.com, or undefined where the link is on
 * another host or its path has fewer than two parts. A path that hides a `..` is returned whole.
 *
 * GitHub's own pages are read as repositories too: a link to `/orgs/acme/projects/3` gives
 * `orgs/acme`.
 *
 * The link is split into scheme, user name, host, port and path, so that text in one of them is
 * never taken for the repository. Do not replace this with `new URL(link)`. It throws on links such
 * as `ssh://git@github.com:acme/web`, and a link that gives no answer here is not compared with its
 * source, so a private repository in it would go unnoticed.
 */
export function githubRepoInLink(link: string): string | undefined {
  const [, head = '', path = ''] = HEAD_AND_PATH.exec(link.replace(BEFORE_LINK, '')) ?? []
  // Unseen characters are removed from the scheme and host only. A browser keeps them in the path,
  // where removing the space from `. .` would make it a `..`.
  const shown = head.replace(UNSEEN_ANYWHERE, '')
  const scheme = SCHEME.exec(`${shown}${path}`)?.[0] ?? ''
  const authority = shown.slice(scheme.length).replace(/^[/\\]+/, '')
  const at = authority.lastIndexOf('@')
  const [host = '', ...afterColon] = authority.slice(at + 1).split(':')
  if (!isGitHub(host)) return undefined
  // After the host's colon, digits are a port and anything else starts the path. But git's form,
  // `git@github.com:acme/web`, which has a user name and no scheme, takes no port, so in
  // `git@github.com:123/web` the `123` is an owner.
  const after = afterColon.join(':')
  const isPort = /^\d*$/.test(after) && !(scheme === '' && at !== -1)
  const { pathname } = new URL(`https://github.com/${isPort ? '' : after}${path.trimEnd()}`)
  // Only GitHub knows where a path that hides a `..` leads. Such a path holds a `%`, which a
  // `github:` source never does, so returning all of it gets the item refused.
  if (hidesDotDot(pathname)) return pathname.slice(1)
  const parts = pathname.split(/\/|%(?:25)*(?:2f|5c)/i).filter((part) => part !== '')
  return parts.length < 2 ? undefined : parts.slice(0, 2).join('/')
}
