import { createPrivateKey, createSign } from 'node:crypto'
import { readFileSync } from 'node:fs'

/**
 * An Igor acting on GitHub as its GitHub App: the credentials, the tokens minted from them, and
 * the check that refuses to start an Igor that cannot act as its App.
 *
 * **The credentials come from the environment and nowhere else.** The variable names are the
 * `github-app` skill's, so its `check` runs against the same environment file, but nothing here
 * reads the files that skill stores under `~/.config/github-app/`. A server role whose
 * environment file is incomplete refuses to start rather than acting on credentials from a home
 * folder the unit never names.
 *
 * **A token lives in memory only.** It is handed to the one `gh` or `git` child making a call,
 * through that child's environment, and is never written to disk, to `process.env` or to a git
 * config.
 */

/**
 * What an `AppError` says about the App, for a caller that reports rather than refuses.
 *
 * - `elsewhere`: the environment holds another App's credentials, or none.
 * - `unreadable-key`: the key file is there, and this user has no permission to read it.
 * - `unanswered`: GitHub could not be reached, or answered with a rate limit or a server error.
 * - `credentials`: the environment names this App, and its ID or key is missing or wrong.
 * - `two-accounts`: the role's repositories are on more than one installation.
 * - `refused`: GitHub answered, and the App cannot act as configured there.
 *
 * The first three leave open whether the App works. The others show that it does not.
 */
export type AppFailure = 'elsewhere' | 'unreadable-key' | 'unanswered' | 'credentials' | 'two-accounts' | 'refused'

/** A reason the Igor cannot act as its App. Its message is written to be read by an operator. */
export class AppError extends Error {
  /** The installation's permissions, where the startup check read them before it failed. */
  permissions?: Permissions

  constructor(
    message: string,
    /** GitHub's HTTP status, where the refusal came from GitHub. */
    readonly status?: number,
    readonly failure: AppFailure = 'refused',
  ) {
    super(message)
  }
}

export const IDENTITY_VARIABLE = 'GITHUB_APP_IDENTITY'
export const ID_VARIABLE = 'GITHUB_APP_ID'
export const KEY_VARIABLE = 'GITHUB_APP_PRIVATE_KEY'
export const KEY_FILE_VARIABLE = 'GITHUB_APP_PRIVATE_KEY_FILE'

/** The identity that `GITHUB_APP_*` credentials in an environment belong to, as the skill reads it. */
function owner(env: NodeJS.ProcessEnv): string {
  return env[IDENTITY_VARIABLE]?.trim() || 'default'
}

const set = (env: NodeJS.ProcessEnv, name: string): boolean => (env[name] ?? '').trim() !== ''

const listed = (names: readonly string[]): string =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

/**
 * Why the environment does not hold `identity`'s credentials, or `undefined` where it does.
 * Reads no file and makes no request, so `role explain` can ask it.
 */
export function credentialProblem(identity: string, env: NodeJS.ProcessEnv): string | undefined {
  const present = [ID_VARIABLE, KEY_VARIABLE, KEY_FILE_VARIABLE].filter((name) => set(env, name))
  const belongsTo = owner(env)

  if (belongsTo !== identity) {
    if (present.length > 0) {
      const whose = set(env, IDENTITY_VARIABLE)
        ? `"${belongsTo}", which ${IDENTITY_VARIABLE} names`
        : `"default", since ${IDENTITY_VARIABLE} is unset`
      return (
        `${listed(present)} ${present.length === 1 ? 'is' : 'are'} set for ${whose}, and this Igor ` +
        `acts as "${identity}". Set ${IDENTITY_VARIABLE}=${identity} beside that App's credentials.`
      )
    }
    return (
      `this Igor acts as the GitHub App "${identity}", and its environment holds none of its ` +
      `credentials: ${IDENTITY_VARIABLE}=${identity}, ${ID_VARIABLE}, and ${KEY_FILE_VARIABLE} or ` +
      `${KEY_VARIABLE} are missing`
    )
  }

  if (set(env, KEY_VARIABLE) && set(env, KEY_FILE_VARIABLE)) {
    return `both ${KEY_FILE_VARIABLE} and ${KEY_VARIABLE} are set for "${identity}"; set one of them`
  }
  const missing = [
    ...(set(env, ID_VARIABLE) ? [] : [ID_VARIABLE]),
    ...(set(env, KEY_VARIABLE) || set(env, KEY_FILE_VARIABLE) ? [] : [`${KEY_FILE_VARIABLE} or ${KEY_VARIABLE}`]),
  ]
  if (missing.length === 0) return undefined
  return `the GitHub App "${identity}" is missing ${listed(missing)} in its environment`
}

export interface AppCredentials {
  identity: string
  appId: string
  /** The private key, PEM. */
  key: string
}

/** `identity`'s App ID and key, read from the environment, or a refusal naming what is wrong. */
export function readCredentials(identity: string, env: NodeJS.ProcessEnv): AppCredentials {
  const problem = credentialProblem(identity, env)
  if (problem !== undefined) {
    const named = set(env, IDENTITY_VARIABLE) && owner(env) === identity
    throw new AppError(problem, undefined, named ? 'credentials' : 'elsewhere')
  }
  const appId = env[ID_VARIABLE]!.trim()
  if (set(env, KEY_VARIABLE)) {
    const raw = env[KEY_VARIABLE]!.trim()
    // An environment file holds one line per variable, so a key there is usually written with
    // `\n` escapes. A key that already has line breaks is taken as it is.
    return { identity, appId, key: raw.includes('\n') ? raw : raw.replaceAll('\\n', '\n') }
  }
  const file = env[KEY_FILE_VARIABLE]!.trim()
  try {
    return { identity, appId, key: readFileSync(file, 'utf8') }
  } catch (error) {
    // A key set as the file's path by mistake would be quoted in the error thrown below.
    // No path is this long, and a key in base64 on one line is longer.
    if (/[\r\n]|-----BEGIN/.test(file) || file.length > 1000) {
      throw new AppError(
        `${KEY_FILE_VARIABLE} holds a private key for "${identity}" rather than the path of a file; put a key itself in ${KEY_VARIABLE}`,
        undefined,
        'credentials',
      )
    }
    const { code, message } = error as NodeJS.ErrnoException
    throw new AppError(
      `the private key for "${identity}" at ${file} cannot be read: ${message}. ${KEY_FILE_VARIABLE} names that file`,
      undefined,
      code === 'EACCES' || code === 'EPERM' ? 'unreadable-key' : 'credentials',
    )
  }
}

const base64url = (data: string | Buffer): string => Buffer.from(data).toString('base64url')

/**
 * A JSON web token for the App, signed RS256. Issued a minute in the past, so a host clock a
 * little ahead of GitHub's is not refused, and valid for nine minutes: GitHub refuses ten or more.
 */
export function appJwt(credentials: AppCredentials, now: number = Date.now()): string {
  let key
  try {
    key = createPrivateKey(credentials.key)
  } catch (error) {
    throw new AppError(
      `the private key for "${credentials.identity}" cannot sign: ${(error as Error).message}`,
      undefined,
      'credentials',
    )
  }
  const seconds = Math.floor(now / 1000)
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = base64url(JSON.stringify({ iat: seconds - 60, exp: seconds + 540, iss: credentials.appId }))
  const signer = createSign('RSA-SHA256')
  signer.update(`${header}.${claims}`)
  try {
    return `${header}.${claims}.${base64url(signer.sign(key))}`
  } catch (error) {
    throw new AppError(
      `the private key for "${credentials.identity}" cannot sign: ${(error as Error).message}`,
      undefined,
      'credentials',
    )
  }
}

/** Permission name to access level, as the installation token response reports them. */
export type Permissions = Record<string, string>

export interface MintedToken {
  token: string
  /** Epoch milliseconds. */
  expiresAt: number
  permissions: Permissions
}

export interface BotAccount {
  /** As REST spells it: `<slug>[bot]`. */
  login: string
  id: number
}

export interface Installation {
  id: number
  account: string
}

export type Fetch = (url: string, init: RequestInit) => Promise<Response>

const API = 'https://api.github.com'

interface Answer {
  status: number
  body: Record<string, unknown>
  /** False only for a refusal. A caller reads it once it has found the answer is not the one it needs. */
  unanswered: boolean
}

/** GitHub sends 403 both for a rate limit and for a refusal, and only the headers or the words differ. */
function rateLimited(response: Response, body: Record<string, unknown>): boolean {
  if (response.status === 429) return true
  return (
    response.status === 403 &&
    (response.headers.get('x-ratelimit-remaining') === '0' ||
      response.headers.has('retry-after') ||
      /rate limit/i.test(String(body['message'] ?? '')))
  )
}

/** The App's side of GitHub's REST API: everything a JWT or an installation token is needed for. */
export class GitHubApp {
  private readonly fetch: Fetch
  private readonly now: () => number

  constructor(
    readonly credentials: AppCredentials,
    options: { fetch?: Fetch; now?: () => number } = {},
  ) {
    this.fetch = options.fetch ?? ((url, init) => fetch(url, init))
    this.now = options.now ?? Date.now
  }

  private async call(
    method: string,
    path: string,
    auth: string,
  ): Promise<Answer> {
    let response: Response
    let text: string
    try {
      response = await this.fetch(`${API}${path}`, {
        method,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${auth}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'igor',
        },
      })
      text = await response.text()
    } catch (error) {
      throw new AppError(
        `GitHub could not be reached for ${method} ${path}: ${(error as Error).message}`,
        undefined,
        'unanswered',
      )
    }
    let body: Record<string, unknown> = {}
    try {
      const parsed: unknown = text === '' ? {} : JSON.parse(text)
      if (typeof parsed === 'object' && parsed !== null) body = parsed as Record<string, unknown>
    } catch {
      // A body that is not JSON carries no field anything below reads; the status still does.
    }
    const unanswered = response.status < 400 || response.status >= 500 || rateLimited(response, body)
    return { status: response.status, body, unanswered }
  }

  /** A failed call, in `what`'s words and then GitHub's. */
  private failed(what: string, { status, body, unanswered }: Answer, refusal: AppFailure = 'refused'): AppError {
    const said = typeof body['message'] === 'string' ? body['message'] : 'no message'
    return new AppError(`${what}: ${status} ${said}`, status, unanswered ? 'unanswered' : refusal)
  }

  private jwt(): string {
    return appJwt(this.credentials, this.now())
  }

  /** The App's slug, which names its bot account. Only a JWT is accepted here, never a token. */
  async slug(): Promise<string> {
    const answer = await this.call('GET', '/app', this.jwt())
    const { status, body } = answer
    if (status !== 200 || typeof body['slug'] !== 'string') {
      throw this.failed(
        `GitHub refused the credentials of the App "${this.credentials.identity}" ` +
          `(App ID ${this.credentials.appId})`,
        answer,
        'credentials',
      )
    }
    return body['slug']
  }

  /**
   * The installation that covers `repo`. Where there is none, a second question tells an App
   * that is not installed on the repository's account from one installed there without access
   * to this repository: the operator fixes the two in different places.
   */
  async installationFor(repo: string): Promise<Installation> {
    const answer = await this.call('GET', `/repos/${repo}/installation`, this.jwt())
    const { status, body } = answer
    const account = body['account'] as { login?: unknown } | undefined
    if (status === 200 && typeof body['id'] === 'number' && typeof account?.login === 'string') {
      return { id: body['id'], account: account.login }
    }
    if (status !== 404) {
      throw this.failed(
        `GitHub would not say which installation of "${this.credentials.identity}" covers ${repo}`,
        answer,
      )
    }
    const owner = repo.split('/')[0] ?? repo
    const onAccount = await this.call('GET', `/users/${owner}/installation`, this.jwt())
    if (onAccount.status === 200) {
      throw new AppError(
        `the App "${this.credentials.identity}" is installed on ${owner} but cannot reach ${repo}; ` +
          `add ${repo} to the installation's repositories`,
      )
    }
    // Only a 404 says the App is not installed. An outage must not be reported as that.
    if (onAccount.status !== 404) {
      throw this.failed(`GitHub would not say whether "${this.credentials.identity}" is installed on ${owner}`, onAccount)
    }
    throw new AppError(`the App "${this.credentials.identity}" is not installed on ${owner}, which holds ${repo}`)
  }

  async mint(installation: number): Promise<MintedToken> {
    const answer = await this.call('POST', `/app/installations/${installation}/access_tokens`, this.jwt())
    const { status, body } = answer
    const expiresAt = typeof body['expires_at'] === 'string' ? Date.parse(body['expires_at']) : NaN
    if (status !== 201 || typeof body['token'] !== 'string' || Number.isNaN(expiresAt)) {
      throw this.failed(`GitHub would not mint a token for the App "${this.credentials.identity}"`, answer)
    }
    const permissions = (typeof body['permissions'] === 'object' && body['permissions'] !== null
      ? body['permissions']
      : {}) as Permissions
    return { token: body['token'], expiresAt, permissions }
  }

  /** The App's bot account, which every event and comment it makes names. */
  async account(slug: string, token: string): Promise<BotAccount> {
    const login = `${slug}[bot]`
    const answer = await this.call('GET', `/users/${encodeURIComponent(login)}`, token)
    const { status, body } = answer
    if (status !== 200 || typeof body['id'] !== 'number') {
      throw this.failed(`GitHub did not resolve the App's bot account ${login}`, answer)
    }
    return { login, id: body['id'] }
  }
}

/**
 * The installation token for the life of the process: minted on first use, and minted again
 * once half its life has passed, so a call never starts with less than that left. A paginated
 * search or a slow clone that starts on a token cannot outlive it.
 */
export class InstallationTokens {
  private current?: MintedToken & { renewAt: number }
  private minting: Promise<MintedToken & { renewAt: number }> | undefined

  constructor(
    private readonly app: GitHubApp,
    readonly installation: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** The installation's permissions, as the latest token reported them. */
  get permissions(): Permissions {
    return this.current?.permissions ?? {}
  }

  /**
   * A token minted now, whatever the current one has left. It shares a mint already under way,
   * as `token` does.
   */
  async renew(): Promise<string> {
    // Marked due rather than dropped, so `permissions` still answers while the mint is out.
    if (this.current !== undefined) this.current = { ...this.current, renewAt: -Infinity }
    return this.token()
  }

  async token(): Promise<string> {
    if (this.current !== undefined && this.now() < this.current.renewAt) return this.current.token
    // One mint at a time: several calls arriving together share it rather than each minting.
    this.minting ??= this.app
      .mint(this.installation)
      .then((minted) => {
        const at = this.now()
        return { ...minted, renewAt: at + (minted.expiresAt - at) / 2 }
      })
      .finally(() => {
        this.minting = undefined
      })
    this.current = await this.minting
    return this.current.token
  }
}

/** What the startup check refuses without: permission name to the label an operator sees. */
const REQUIRED: Record<string, string> = {
  contents: 'Contents',
  issues: 'Issues',
  pull_requests: 'Pull requests',
}

/**
 * Where an installation lacks Workflows write, the reason a publish touching
 * `.github/workflows/` is refused. Named once, so the startup report and the refusal agree.
 */
export const WORKFLOWS_MISSING =
  'the App\'s installation lacks Workflows write, so a publish that changes a file under ' +
  '.github/workflows/ fails; grant Workflows read and write if this role changes workflows'

export function canWriteWorkflows(permissions: Permissions): boolean {
  return permissions['workflows'] === 'write'
}

export interface AppSession {
  identity: string
  app: GitHubApp
  slug: string
  account: BotAccount
  installation: Installation
  tokens: InstallationTokens
  /** Reported at startup and not refused: a missing Workflows write. */
  warnings: string[]
}

/** Every repository a role's App must act on: those the role works, and its lore repository. */
export function appRepositories(role: { sources: readonly { repo: string }[] }, destination: string): string[] {
  return [...role.sources.map((s) => s.repo), destination]
}

/**
 * Refuses to start an Igor that cannot act as its App on every repository it touches, naming the
 * first failure, in the order an operator would fix them: credentials, key, App, installation,
 * permissions, bot account.
 *
 * Access is read from the token's `permissions`, never from a collaborator record, which reports
 * an App's bot as unable to push wherever its installation writes.
 */
export async function startApp(
  identity: string,
  repos: readonly string[],
  env: NodeJS.ProcessEnv,
  options: { fetch?: Fetch; now?: () => number } = {},
): Promise<AppSession> {
  const credentials = readCredentials(identity, env)
  // Signed once before any request, so a bad key is named as a bad key and not as GitHub
  // refusing a token it never received.
  appJwt(credentials, (options.now ?? Date.now)())
  const app = new GitHubApp(credentials, options)
  const slug = await app.slug()

  const wanted = [...new Set(repos)]
  const found = new Map<number, { installation: Installation; repos: string[] }>()
  for (const repo of wanted) {
    const installation = await app.installationFor(repo)
    const entry = found.get(installation.id) ?? { installation, repos: [] }
    entry.repos.push(repo)
    found.set(installation.id, entry)
  }
  if (found.size > 1) {
    const accounts = [...found.values()].map((f) => `${f.installation.account} (${f.repos.join(', ')})`)
    throw new AppError(
      `the App "${identity}" reaches these repositories through more than one installation, and an ` +
        `Igor uses one: ${accounts.join('; ')}. Keep a role's repositories and its lore repository ` +
        `on one account`,
      undefined,
      'two-accounts',
    )
  }
  const only = [...found.values()][0]
  if (only === undefined) throw new AppError(`the role names no repository for the App "${identity}" to act on`)

  const tokens = new InstallationTokens(app, only.installation.id, options.now)
  const token = await tokens.token()
  const withPermissions = (error: unknown): unknown => {
    if (error instanceof AppError) error.permissions = tokens.permissions
    return error
  }
  const missing = Object.entries(REQUIRED)
    .filter(([name]) => tokens.permissions[name] !== 'write')
    .map(([, label]) => `${label} write`)
  if (missing.length > 0) {
    throw withPermissions(
      new AppError(
        `the App "${identity}"'s installation on ${only.installation.account} lacks ${listed(missing)}; ` +
          `grant ${missing.length === 1 ? 'it' : 'them'} in the App's settings and accept the new ` +
          `permissions on the installation`,
      ),
    )
  }
  const account = await app.account(slug, token).catch((error: unknown) => {
    throw withPermissions(error)
  })
  return {
    identity,
    app,
    slug,
    account,
    installation: only.installation,
    tokens,
    warnings: canWriteWorkflows(tokens.permissions) ? [] : [WORKFLOWS_MISSING],
  }
}

/**
 * Whether GitHub mints a token now, for an Igor that is already running: `true`, or why not, in
 * words that name the App. It mints every time it is asked, never answering from a held token,
 * so a credential GitHub has stopped accepting is seen at once. A mint costs one request and no
 * seat, so asking before each item is how a refused credential is found, and found to work
 * again, without spending an item to find out.
 */
export async function canMint(tokens: Pick<InstallationTokens, 'renew'>): Promise<true | string> {
  try {
    await tokens.renew()
    return true
  } catch (error) {
    return (error as Error).message
  }
}
