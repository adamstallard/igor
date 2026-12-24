import { crc32 } from 'node:zlib'

/**
 * Credential redaction: the one rule for taking credentials out of text an Igor (one running
 * instance of this service) keeps or posts. Every write to the state branch passes through it,
 * in `writeState` and `appendRecord`, the branch's file contents and commit messages alike. So
 * does every text the Igor posts to a tracker or a code host: a comment (`report`), an issue's
 * title and body (`createIssue`), a pull request's title and body (`openPullRequest`), and a
 * commit message (`createBranchWithFiles`, `commitOnBranch`, `mergeIntoBranch`). The files a
 * commit carries to any branch but the state branch are the work itself and are posted as
 * written.
 *
 * **Why:** the state branch is as visible as the repository that holds it, and a post is as
 * visible as the repository it is posted to; on a public repository anyone can read either. An error message can hold a token,
 * as when a git command echoes its remote's URL, or when the message is the model provider's response.
 *
 * The rule matches **by value**: every secret of the six kinds below becomes
 * `[redacted]` wherever it appears, as written, JSON-escaped or URL-encoded. The first four kinds
 * below are registered as the Igor obtains them. The last two are read from the Igor's environment
 * each time `redact` runs: proxy credentials are registered then, and credential-named variables
 * are matched without being registered:
 *
 * - every seat's token that the Igor has read, registered by `resolveToken` in `src/budget.ts`;
 * - the GitHub App's private key, registered whole and line by line by `readCredentials`;
 * - the App's signed JWT and each installation token it mints (`src/app.ts`), each until it
 *   expires;
 * - every credential `workerEnv` puts in a worker's environment: its seat's token or, for a
 *   seat that names none, the Igor's own `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY`;
 * - the credentials in a proxy URL (`rememberUrlCredentials`), read from the Igor's environment
 *   each time `redact` runs and again when `workerEnv` forwards the URL, and a proxy's user name
 *   with no password, registered with its host as `<user>@<host>`. A proxy variable's whole
 *   value is registered too, whether or not it parses (`rememberUnparsedProxy`), which covers a
 *   value git and curl cannot parse;
 * - the value of every variable in the Igor's environment whose name contains `TOKEN`, `KEY`,
 *   `SECRET`, `PASSWORD` or `CREDENTIAL` (case-sensitively, anywhere in the name), unless the
 *   name ends in `_FILE` or `_PATH` or is `CREDENTIALS_DIRECTORY`, each of which holds a path.
 *   These are matched without being registered.
 *
 * A value shorter than 8 characters is not matched by value: were a short placeholder such as `igor`
 * matched, every item id that holds it would be rewritten. Code that obtains a new kind of secret must register it,
 * with `rememberSecret` or a function below that calls it, or it is not redacted.
 *
 * A secret is not matched in base64, the form an HTTP `Basic` authorization header carries
 * `<user>:<password>` in. So a worker can leak a registered password or token: by running `curl -v`, or git
 * under `GIT_TRACE_CURL=1` and `GIT_TRACE_REDACT=0`, it can put such a header into text the Igor
 * then writes to the state branch or posts. The Igor's own `git` and `gh` do not print the header
 * as the Igor runs them.
 *
 * Matching by shape is only a backstop, for a real token the Igor never held, and it matches exact
 * shapes alone: a GitHub token whose checksum is right, a fine-grained GitHub token of its full
 * length, and an Anthropic key with its type and version. A secret matched neither by value
 * nor by shape is not redacted. Such a secret reaches text the Igor writes or posts from the repository it works on, from
 * the item it reads, from a file on the Igor's host that a worker prints, or from a variable in
 * the Igor's environment whose name holds none of `TOKEN`, `KEY`, `SECRET`, `PASSWORD` and
 * `CREDENTIAL`.
 */

export const REDACTED = '[redacted]'

const CREDENTIAL_NAME = /TOKEN|KEY|SECRET|PASSWORD|CREDENTIAL/
// A credential-named variable whose name ends in `_FILE` or `_PATH`, such as
// `GITHUB_APP_PRIVATE_KEY_FILE`, is not matched. It holds a path, which is no secret: matching it
// would protect nothing, and would remove the path from every record and post that holds it.
const PATH_NAME = /_(?:FILE|PATH)$/
// systemd sets `CREDENTIALS_DIRECTORY` to the directory `LoadCredential=` puts a unit's
// credentials in. Its name holds `CREDENTIAL`, but its value is a path, so it is not matched
// either, for the reason above.
const PATH_VARIABLES: ReadonlySet<string> = new Set(['CREDENTIALS_DIRECTORY'])
const MIN_VALUE_LENGTH = 8
/**
 * The variables that set a proxy for the Igor's own `git`, `gh` and `curl`. A proxy's URL can
 * carry the proxy's user name and password, and git quotes the whole URL in an error, so
 * `knownValues` registers the URL each one holds, with its user name and password. `NO_PROXY` is
 * not in the list: it holds the hosts reached without a proxy.
 */
const PROXY_VARIABLES = [
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'ALL_PROXY',
  'http_proxy',
  'https_proxy',
  'all_proxy',
] as const

/**
 * Every registered value, in each form it is matched in, mapped to the time in milliseconds
 * when it stops being a secret, or `Infinity`. Held only in memory: never written, logged or
 * handed outside this module.
 *
 * A seat's token never expires here, even once its seat is removed from the configuration,
 * since a removed seat's token may still be live. A minted token or JWT expires when GitHub
 * stops accepting it, and is dropped then, so a long-running Igor does not keep one per hour.
 */
const registry = new Map<string, number>()

/** A value as written, JSON-escaped, and URL-encoded: the forms an error can quote it in. */
function forms(value: string): string[] {
  const out = [value, JSON.stringify(value).slice(1, -1)]
  try {
    out.push(encodeURIComponent(value))
  } catch {
    // A lone surrogate cannot be URL-encoded, and then cannot be quoted URL-encoded either.
  }
  return out
}

/**
 * Registers a secret: from then on it becomes `[redacted]` wherever it appears, in any of its
 * `forms`. With `until`, a time in milliseconds, it is dropped once that time has passed. A
 * value registered again keeps the later of its two times, so registering it with no `until`
 * keeps it for good. A value shorter than 8 characters is not registered.
 */
export function rememberSecret(value: string, until: number = Infinity): void {
  if (value.length < MIN_VALUE_LENGTH) return
  for (const form of forms(value)) registry.set(form, Math.max(registry.get(form) ?? until, until))
}

/**
 * Registers a PEM private key as given, trimmed of surrounding whitespace, and each of its base64
 * lines, so a quote of any part of it is redacted. Its `-----BEGIN`/`-----END` lines and armour
 * headers are not secret and are not registered.
 */
export function rememberKey(pem: string): void {
  rememberSecret(pem)
  rememberSecret(pem.trim())
  for (const line of pem.split(/\r?\n/)) {
    const body = line.trim()
    if (/^[A-Za-z0-9+/=]+$/.test(body)) rememberSecret(body)
  }
}

/**
 * Registers the credentials in a URL such as a proxy's, `http://user:pass@proxy:3128`: the whole
 * URL, its user info (`user:pass`), and its password, the password percent-decoded as well. The
 * scheme is optional, since `gh` and `git` read `user:pass@proxy:3128` as an `http://` proxy. The
 * user info runs to the last `@` before the host, since a password can hold a raw `@`. A URL
 * naming no user info registers nothing.
 *
 * A Kerberos or NTLM proxy takes a user name with no password, or with an empty one (`user:`, as
 * curl writes it for Negotiate). Such a user name is registered only with its host, as
 * `<user>@<host>`: the user name as written, percent-decoded and percent-encoded, each followed
 * by `@` and the host without its port. The whole URL is registered too, and so is
 * `<user info>@<host>`, which differs from `<user>@<host>` where an empty password leaves a `:`
 * after the name (`user:@proxy`). Such a URL naming no host registers nothing; a URL with a
 * password is registered as above whether or not it names a host.
 *
 * **Don't register such a user name bare**, by its shape or any other test. It is usually a
 * person's login, often equal to a GitHub owner, and would then be redacted from item ids,
 * state-branch keys and posted links. A test of its shape errs both ways:
 * `openspec/specs/task-execution/decisions.md` records a length and plain-name test taking
 * real logins for tokens and single-case tokens for names. No item id holds `<user>@<host>`, and
 * a tool that quotes a proxy's credential is expected to quote its host with it.
 */
export function rememberUrlCredentials(url: string): void {
  const authority = /^(?:[a-z][a-z0-9+.-]*:\/\/)?([^/?#]*)/i.exec(url)?.[1] ?? ''
  const at = authority.lastIndexOf('@')
  if (at <= 0) return
  const userinfo = authority.slice(0, at)
  const colon = userinfo.indexOf(':')
  const password = colon === -1 ? '' : userinfo.slice(colon + 1)
  if (password === '') {
    const host = hostOf(authority.slice(at + 1))
    if (host === '') return
    const user = colon === -1 ? userinfo : userinfo.slice(0, colon)
    rememberSecret(url)
    rememberSecret(`${userinfo}@${host}`)
    for (const name of new Set([user, decoded(user), encoded(decoded(user))])) rememberSecret(`${name}@${host}`)
    return
  }
  rememberSecret(url)
  rememberSecret(userinfo)
  rememberSecret(password)
  rememberSecret(decoded(password))
}

/** A control character other than tab and newline: git prints `?` in its place in an error. */
const CONTROL = /[\x00-\x08\x0b-\x1f\x7f]/g

/**
 * Registers a proxy variable's whole value, for the case where git or curl cannot parse it: a
 * raw `/` in the password, literal quotes around the value, a carriage return an env file left
 * on its end. They refuse such a value and quote all of it, and `rememberUrlCredentials` finds
 * no user info in it. The value is also registered as git prints it, with `?` for each control
 * character.
 *
 * No piece is cut from the value: what does not parse has no part that is known to be a
 * password. A value with no `@` registers nothing. Nor does a bare name that ends at its `@`,
 * with no `:` or `/` before it (`login@`): it would be redacted from the start of every address
 * that begins with it.
 */
function rememberUnparsedProxy(value: string): void {
  const at = value.indexOf('@')
  if (at === -1) return
  if (at === value.length - 1 && !/[:/]/.test(value)) return
  rememberSecret(value)
  rememberSecret(value.replace(CONTROL, '?'))
}

/** The host of `host:port`, without its port; an IPv6 address keeps its brackets. */
function hostOf(hostPort: string): string {
  if (hostPort.startsWith('[')) {
    const close = hostPort.indexOf(']')
    return close === -1 ? hostPort : hostPort.slice(0, close + 1)
  }
  const colon = hostPort.indexOf(':')
  return colon === -1 ? hostPort : hostPort.slice(0, colon)
}

/** Percent-encoded, or as given where a lone surrogate cannot be encoded. */
function encoded(text: string): string {
  try {
    return encodeURIComponent(text)
  } catch {
    return text
  }
}

/** Percent-decoded, or as written where a malformed escape cannot be decoded. */
function decoded(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/**
 * The exact values to redact, longest first, so a value holding another is replaced whole.
 * Read on every call: a variable set after start-up is a credential from then on.
 */
function knownValues(env: NodeJS.ProcessEnv, now: number = Date.now()): string[] {
  // Registered here, on every call, and not only when a worker's environment is built: the
  // Igor's own git runs before its first worker, and its error can quote the proxy's URL.
  for (const name of PROXY_VARIABLES) {
    const url = env[name]
    if (url === undefined) continue
    rememberUrlCredentials(url)
    rememberUnparsedProxy(url)
  }
  const values = new Set<string>()
  for (const [form, until] of registry) {
    if (until <= now) registry.delete(form)
    else values.add(form)
  }
  for (const [name, value] of Object.entries(env)) {
    if (
      value !== undefined &&
      value.length >= MIN_VALUE_LENGTH &&
      CREDENTIAL_NAME.test(name) &&
      !PATH_NAME.test(name) &&
      !PATH_VARIABLES.has(name)
    ) {
      for (const form of forms(value)) values.add(form)
    }
  }
  // A value that is part of the marker, such as a placeholder variable holding `redacted`, would
  // match inside every `[redacted]` already written. Redacting an already redacted value again, as
  // `conditionsFrom` does with the keys it reads from stored rows, would then change it a second
  // time, and the record would be missed.
  for (const value of values) if (REDACTED.includes(value)) values.delete(value)
  return [...values].sort((a, b) => b.length - a.length)
}

// A token counts where no letter or digit comes straight before it, so `highs_` holds no GitHub
// prefix. It also counts straight after an escape. An error can quote text that is already
// JSON-escaped (`\n`, `\r`, `\t`) or percent-encoded (`%3A`); an escape ends in a letter or digit,
// so without this the rule above would refuse the token after it.
const START = String.raw`(?:(?<![A-Za-z0-9])|(?<=\\[nrt])|(?<=%[0-9A-Fa-f]{2}))`

// A GitHub token of the checksummed format: its prefix, 30 random characters, and the base62
// CRC32 of those 30 in its last 6. Described in
// https://github.blog/engineering/platform-security/behind-githubs-new-authentication-token-formats/
// and measured against a real `gho_` token: the checksum covers the 30 characters, not the
// prefix. A stateless installation token (`ghs_<app id>_<JWT>`) has no checksum; the Igor
// registers each one it mints by value.
const GITHUB = new RegExp(`${START}gh[pousr]_([A-Za-z0-9]{30})([A-Za-z0-9]{6})(?![A-Za-z0-9])`, 'g')
// A fine-grained GitHub token. GitHub documents only its prefix
// (https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/about-authentication-to-github);
// the 82-character body is the length gitleaks' `github-fine-grained-pat` rule matches.
const FINE_GRAINED = new RegExp(`${START}github_pat_[A-Za-z0-9_]{82}(?![A-Za-z0-9_])`, 'g')
// An Anthropic key: `sk-ant-`, its type and version such as `api03-` or `oat01-`, and at least
// 40 URL-safe characters.
const ANTHROPIC = new RegExp(`${START}sk-ant-[a-z]{1,16}[0-9]{2}-[A-Za-z0-9_-]{40,}`, 'g')

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

/** A number in base 62, zero-padded to 6 digits, as a GitHub token's checksum is written. */
function base62(n: number): string {
  let out = ''
  for (let rest = n; rest > 0; rest = Math.floor(rest / 62)) out = BASE62[rest % 62] + out
  return out.padStart(6, '0')
}

function redactWith(text: string, values: readonly string[]): string {
  let out = text
  for (const value of values) out = out.split(value).join(REDACTED)
  return out
    .replace(GITHUB, (whole, random: string, checksum: string) =>
      base62(crc32(random)) === checksum ? REDACTED : whole,
    )
    .replace(FINE_GRAINED, REDACTED)
    .replace(ANTHROPIC, REDACTED)
}

/** One string, redacted. */
export function redact(text: string, env: NodeJS.ProcessEnv = process.env): string {
  return redactWith(text, knownValues(env))
}

/**
 * The first `limit` characters of `text` after redaction. Use this, never a bare `slice`, on text
 * that may be written to the state branch or posted: part of a secret matches neither by value nor
 * by shape, so when a cut splits a secret, the part before the cut would stay readable. Code that
 * shortens a text another way, such as at a sentence's end, calls `redact` on the whole text first.
 */
export function redactedStart(text: string, limit: number): string {
  return redact(text).slice(0, limit)
}

/**
 * The form `value` takes on the state branch and in a text the Igor posted: the value after
 * credential redaction. Code that compares a value it reads back from either with one it holds
 * as written compares against this form, since the copy it reads was redacted when it was written.
 */
export function storedForm(value: string, env: NodeJS.ProcessEnv = process.env): string {
  return redact(value, env)
}

/**
 * `JSON.stringify` with every string redacted, object keys included. Redacted as the document
 * is serialized, not in its serialized text, so a value is matched as it was written rather than
 * as JSON escapes it.
 */
export function stringifyRedacted(value: unknown, space?: number, env: NodeJS.ProcessEnv = process.env): string {
  const values = knownValues(env)
  return JSON.stringify(
    value,
    (_key, v: unknown) => {
      if (typeof v === 'string') return redactWith(v, values)
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
        return Object.fromEntries(Object.entries(v).map(([k, x]) => [redactWith(k, values), x]))
      }
      return v
    },
    space,
  )
}
