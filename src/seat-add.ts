import { execFile } from 'node:child_process'
import { isDeepStrictEqual, promisify } from 'node:util'
import { isScalar, parse, parseDocument } from 'yaml'
import { gh, ghGraphql, ghPaginated, ghRaw, GhError } from './gh.js'
import { branchSha, createBranchWithFiles, openPullRequest } from './github.js'
import { ORG_ROLE, ROLES_DIR } from './role.js'
import { encryptSeatToken, isReserve, isSeatId, RECIPIENT_PATH, SEATS_DIR } from './seat-file.js'
import { NoAnswer, type Terminal } from './terminal.js'

const run = promisify(execFile)

/** Reads YAML without printing its warnings. A warning quotes the file, which can hold a token pasted by mistake. */
const parseYaml = (text: string): unknown => parse(text, { logLevel: 'error' })

/** A refusal or failure of `igor seat add`, in words for the person lending the seat. */
export class SeatAddError extends Error {}

const GUIDE = 'https://github.com/adamstallard/igor/blob/main/docs/seats.md'

const FORK_POLL_MS = 5_000
const FORK_WAIT_MS = 60_000

const NEEDS_GH =
  'igor seat add opens your pull request through gh, so it needs gh installed and signed in: ' +
  'https://cli.github.com, then `gh auth login`.'

const NEEDS_LORE =
  'igor seat add is not running in a clone of the lore repository, so it needs --lore <owner/repo> ' +
  'to know where to open the pull request.'

const TOKEN_STEPS = `Anthropic's Consumer Terms (effective October 8, 2025), which cover Free, Pro, Max and Ultra plans, say: "You may not share your Account login information, Anthropic API key, or Account credentials with anyone else. You also may not make your Account available to anyone else." Igor is built on its own reading that lending a seat to your team's Igor server is still your own use of that seat. Anthropic has not confirmed that reading, and any enforcement would fall on your Claude account. The terms:
  https://www.anthropic.com/legal/consumer-terms
  https://code.claude.com/docs/en/legal-and-compliance

To lend your seat, create a token for it:
  1. In another terminal, run: claude setup-token
  2. Sign in with the Claude account whose subscription you are lending.
  3. Copy the token it prints. It is shown once.
Paste it here. It will not be shown, and it is encrypted before it leaves this command.
`

export interface SeatAddOptions {
  id: string
  lore?: string
  /** As typed after `--reserve`. */
  reserve?: string
  /** As typed after `--roles`: names separated by commas. */
  roles?: string
}

export interface SeatAddDeps {
  terminal: Terminal
  /** Where the command runs. Inside a clone, the clone's remotes name the lore repository. */
  cwd: string
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

interface Repository {
  full_name: string
  default_branch: string
  permissions?: { push?: boolean }
}

/** The lore repository at one commit. Every file is read at that commit, so none is newer than another. */
interface Lore {
  repo: string
  branch: string
  tip: string
  mayPush: boolean
}

/** What `gh` said, without the command that failed, for quoting inside a longer message. */
function reasonOf(error: unknown): string {
  return (error as Error).message
    .replace(/^gh .*? failed: /s, '')
    .replace(/^gh: /, '')
    .replace(/\s+/g, ' ')
    .replace(/\.$/, '')
    .trim()
}

/** The holder's login, from `gh`. Where `gh` is missing or signed out, the error says how to get it working. */
async function signedInLogin(): Promise<string> {
  try {
    return (await gh<{ login: string }>(['api', 'user'])).login
  } catch (error) {
    if (!(error instanceof GhError)) throw error
    const signedOut =
      error.status === 401 || /^gh could not be run|gh auth login/.test(error.message)
    throw signedOut ? new SeatAddError(NEEDS_GH) : error
  }
}

/** The URL of the remote named `remote`, or undefined where git gives none, as outside a clone. */
async function remoteUrl(cwd: string, remote: string): Promise<string | undefined> {
  try {
    return (await run('git', ['-C', cwd, 'remote', 'get-url', remote])).stdout.trim()
  } catch {
    return undefined
  }
}

/**
 * A remote on github.com itself, as `[user@]github.com:owner/name` or a URL. The host must match
 * whole. Were `notgithub.com/acme/lore` taken for GitHub, the token would be encrypted to the key
 * in github.com's `acme/lore`, which can be a stranger's.
 */
const GITHUB_REMOTE =
  /^(?:(?:https?|ssh|git):\/\/(?:[^@/]*@)?(?:ssh\.|www\.)?github\.com(?::\d+)?\/|(?:[^@/:]+@)?github\.com:\/?)([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i

async function namedRepository(
  opts: SeatAddOptions,
  cwd: string,
): Promise<{ repo: string; remote?: string }> {
  if (opts.lore !== undefined) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(opts.lore)) {
      throw new SeatAddError(`--lore is ${opts.lore}. It takes a GitHub repository, as <owner/repo>.`)
    }
    return { repo: opts.lore }
  }
  for (const remote of ['upstream', 'origin']) {
    const url = await remoteUrl(cwd, remote)
    if (url === undefined) continue
    const match = GITHUB_REMOTE.exec(url)
    if (match === null) {
      // Where this is `upstream`, trying `origin` next could encrypt the token to a fork's key.
      // The message leaves the URL out, since it can hold a credential.
      throw new SeatAddError(
        `The clone's ${remote} remote names no repository on github.com, so igor seat add needs --lore <owner/repo> ` +
          'to know where to open the pull request.',
      )
    }
    return { repo: `${match[1]}/${match[2]}`, remote }
  }
  throw new SeatAddError(NEEDS_LORE)
}

async function readLore(repo: string): Promise<Lore> {
  let found: Repository
  try {
    found = await gh<Repository>(['api', `repos/${repo}`])
  } catch (error) {
    if (!(error instanceof GhError) || error.status !== 404) throw error
    throw new SeatAddError(`GitHub shows your login no repository ${repo}. Check its name, or ask its owner for access.`)
  }
  return {
    repo: found.full_name,
    branch: found.default_branch,
    tip: await branchSha(found.full_name, found.default_branch),
    mayPush: found.permissions?.push === true,
  }
}

/** The answer to `ask`, or undefined where GitHub answers 404. Any other failure is thrown. */
async function orMissing<T>(ask: Promise<T>): Promise<T | undefined> {
  try {
    return await ask
  } catch (error) {
    if (error instanceof GhError && error.status === 404) return undefined
    throw error
  }
}

function fileIn(lore: Lore, path: string): Promise<string | undefined> {
  return orMissing(
    ghRaw(['api', `repos/${lore.repo}/contents/${path}?ref=${lore.tip}`, '-H', 'Accept: application/vnd.github.raw+json']),
  )
}

/** The roles a seat can serve: every role file but the org base. */
async function servableRoles(lore: Lore): Promise<string[]> {
  const files = await orMissing(
    gh<{ name: string }[]>(['api', `repos/${lore.repo}/contents/${ROLES_DIR}?ref=${lore.tip}`]),
  )
  return (files ?? [])
    .filter((f) => f.name.endsWith('.yaml'))
    .map((f) => f.name.slice(0, -'.yaml'.length))
    .filter((name) => name !== ORG_ROLE)
    .sort()
}

/** A reserve from 0 to 1, or undefined where `given` is anything else. */
function reserveFrom(given: string): number | undefined {
  const value = given.trim() === '' ? NaN : Number(given)
  return isReserve(value) ? value : undefined
}

function rolesIn(given: string): string[] {
  return [...new Set(given.split(',').map((r) => r.trim()).filter((r) => r !== ''))]
}

const listed = (names: readonly string[]) => (names.length === 0 ? '(none)' : names.join(', '))

/** The reserve and roles of a new seat, from the flags or, where one is left out, a prompt. */
async function termsOf(
  opts: SeatAddOptions,
  lore: Lore,
  terminal: Terminal,
): Promise<{ reserve: number; roles: string[] }> {
  const servable = await servableRoles(lore)
  const unknownIn = (roles: readonly string[]) => roles.find((r) => !servable.includes(r))

  // Both flags are checked before either prompt, so a bad flag costs the holder no typing.
  let reserve = opts.reserve === undefined ? undefined : reserveFrom(opts.reserve)
  if (opts.reserve !== undefined && reserve === undefined) {
    throw new SeatAddError(
      `--reserve is ${opts.reserve}. It must be a number from 0 to 1: how much of each usage window Igors try to leave for you.`,
    )
  }
  let roles = opts.roles === undefined ? undefined : rolesIn(opts.roles)
  const unknown = unknownIn(roles ?? [])
  if (unknown !== undefined) {
    throw new SeatAddError(
      `--roles names "${unknown}", which is not a role a seat can serve in ${lore.repo}. Roles: ${listed(servable)}`,
    )
  }

  if (reserve === undefined) {
    terminal.say(
      '\nReserve: how much of each usage window, five-hour or weekly, Igors try to leave for you, from 0 to 1. ' +
        "It shrinks steadily as the window's time runs out: 0.5 keeps half the window for you at its start, a " +
        'quarter of the window halfway through, and nothing by its end. 0 keeps nothing. Runs already under way ' +
        `can go past the reserve. ${GUIDE} has the details.\n`,
    )
    for (;;) {
      const answer = await terminal.ask('Reserve: ')
      reserve = reserveFrom(answer)
      if (reserve !== undefined) break
      terminal.say(`"${answer}" is not a number from 0 to 1.\n`)
    }
  }
  if (roles === undefined) {
    terminal.say(
      '\nRoles: the kinds of Igor work your seat pays for. Your seat serves only the roles you name here. ' +
        `Roles defined in ${lore.repo}: ${listed(servable)}\n`,
    )
    for (;;) {
      roles = rolesIn(await terminal.ask('Roles (comma-separated, or empty to serve none yet): '))
      const refused = unknownIn(roles)
      if (refused === undefined) break
      terminal.say(`"${refused}" is not a role a seat can serve in ${lore.repo}. Roles: ${listed(servable)}\n`)
    }
  }
  return { reserve, roles }
}

/** `text` as a YAML value on one line, in quotes unless it is plainly safe without them. */
function yamlText(text: string): string {
  return /^[\w.-]+$/.test(text) && parseYaml(text) === text ? text : JSON.stringify(text)
}

/** The text of a new seat's file. */
export function newSeatFile(
  id: string,
  owner: string,
  terms: { reserve: number; roles: readonly string[] },
  ciphertext: string,
): string {
  return `# ${id}'s seat: a Claude subscription lent to this team's Igors, on the terms below.
# To withdraw, or if you object to how it is used, revoke the token at Anthropic.
# Once Anthropic refuses it, Igor can run nothing new on the seat. The guide for lenders:
# ${GUIDE}
owner: ${yamlText(owner)}
# How much of each usage window Igors try to leave for you, from 0 to 1. It shrinks steadily
# as the window's time runs out, and runs already under way can go past it.
reserve: ${terms.reserve}
# The roles that may draw on this seat.
roles: [${terms.roles.map(yamlText).join(', ')}]
# Your token, encrypted to the Igor server's key in ${RECIPIENT_PATH}. Only the server can
# decrypt it. Rotate it with \`igor seat add ${id}\`.
encrypted_token: ${ciphertext}
`
}

/**
 * `file` with the value of `encrypted_token` replaced and every other character kept, comments
 * and layout included, which writing the parsed file out again would not do.
 */
export function rotatedSeatFile(path: string, file: string, ciphertext: string): string {
  const before = parseYaml(file) as Record<string, unknown>
  const value = parseDocument(file).get('encrypted_token', true)
  const range = isScalar(value) ? value.range : undefined
  if (range) {
    const space = /\s$/.test(file.slice(0, range[0])) ? '' : ' '
    // The range of a value written as a `|` or `>` block includes its last line break.
    const end = file.slice(range[0], range[1]).endsWith('\n') ? '\n' : ''
    const after = file.slice(0, range[0]) + space + ciphertext + end + file.slice(range[1])
    let read: unknown
    try {
      read = parseYaml(after)
    } catch {
      read = undefined
    }
    if (isDeepStrictEqual(read, { ...before, encrypted_token: ciphertext })) return after
  }
  throw new SeatAddError(
    `igor seat add cannot replace encrypted_token in ${path} without changing something else in it. ` +
      'Write its value on one line in a pull request, then run igor seat add again.',
  )
}

/** Refuses a rotation given `--reserve` or `--roles`, or of a seat file whose token cannot be replaced. */
function checkRotation(opts: SeatAddOptions, path: string, file: string): void {
  const { id } = opts
  let seat: unknown
  try {
    seat = parseYaml(file)
  } catch {
    throw new SeatAddError(
      `${path} is not valid YAML, so igor seat add cannot tell what it holds. Fix or delete the file in a pull request, then run igor seat add ${id} again.`,
    )
  }
  const names = (key: string) => typeof seat === 'object' && seat !== null && Object.hasOwn(seat, key)
  if (names('token_env')) {
    throw new SeatAddError(
      `${path} names token_env: its token is set on the Igor server by the operator, so \`igor seat add\` does not rotate it.`,
    )
  }
  if (!names('encrypted_token')) {
    throw new SeatAddError(
      `${path} names neither encrypted_token nor token_env, so igor seat add has no token to replace. Fix or delete the file in a pull request, then run igor seat add ${id} again.`,
    )
  }
  if (opts.reserve !== undefined || opts.roles !== undefined) {
    throw new SeatAddError(
      `Rotating seat "${id}" changes only its token, so igor seat add does not take --reserve or --roles for it. To change its reserve, its roles or anything else, open a pull request that edits ${path}. To rotate the token, run igor seat add ${id} without them.`,
    )
  }
  // A trial replacement, so that a file it fails on is refused before the holder is asked for a token.
  rotatedSeatFile(path, file, 'YWdl')
}

/** The holder's own fork of the lore repository, whatever name GitHub gave it. */
async function forkOf(lore: Lore, login: string): Promise<string | undefined> {
  const [owner, name] = lore.repo.split('/')
  const found = await ghGraphql<{
    repository: { forks: { nodes: { nameWithOwner: string; owner: { login: string } }[] } } | null
  }>(
    'query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { ' +
      'forks(first: 100, affiliations: [OWNER]) { nodes { nameWithOwner owner { login } } } } }',
    { owner, name },
  )
  return found.repository?.forks.nodes.find((f) => f.owner.login.toLowerCase() === login.toLowerCase())?.nameWithOwner
}

/** The fork's default branch once GitHub serves it, or undefined while the fork is being created. */
async function servedBranch(fork: string): Promise<string | undefined> {
  try {
    const { default_branch: branch } = await gh<Repository>(['api', `repos/${fork}`])
    await branchSha(fork, branch)
    return branch
  } catch (error) {
    // 409 is GitHub's answer for a repository that holds no commits yet.
    if (error instanceof GhError && (error.status === 404 || error.status === 409)) return undefined
    throw error
  }
}

/** The holder's fork, ready for a branch that starts at the lore repository's tip. */
async function readyFork(id: string, lore: Lore, login: string, deps: SeatAddDeps): Promise<string> {
  const now = deps.now ?? Date.now
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)))

  let fork = await forkOf(lore, login)
  if (fork === undefined) {
    deps.terminal.say(`You cannot push to ${lore.repo}, so igor seat add is creating your fork of it.\n`)
    try {
      await ghRaw(['repo', 'fork', lore.repo, '--clone=false'])
    } catch (error) {
      if (!(error instanceof GhError)) throw error
      throw new SeatAddError(
        `igor seat add could not create your fork of ${lore.repo}: ${reasonOf(error)}. Ask the operator to allow forks or to give you write access, then run igor seat add ${id} again. You have not given a token.`,
      )
    }
  }

  const deadline = now() + FORK_WAIT_MS
  let branch: string | undefined
  for (;;) {
    fork ??= await forkOf(lore, login)
    branch = fork === undefined ? undefined : await servedBranch(fork)
    if (branch !== undefined || now() + FORK_POLL_MS > deadline) break
    await sleep(FORK_POLL_MS)
  }
  if (fork === undefined || branch === undefined) {
    throw new SeatAddError(
      `GitHub is still creating your fork ${fork ?? `${login}/${lore.repo.split('/')[1]}`}. Run igor seat add ${id} again in a few minutes. You have not given a token.`,
    )
  }
  await updateFork(id, lore, fork, branch)
  return fork
}

/** Brings the lore repository's tip into the fork's default branch, where the fork lacks it. */
async function updateFork(id: string, lore: Lore, fork: string, branch: string): Promise<void> {
  const refuse = (reason: string) =>
    new SeatAddError(
      `igor seat add could not update your fork ${fork} to match ${lore.repo}: ${reason}. Update the fork on GitHub, then run igor seat add ${id} again. You have not given a token.`,
    )
  const lacking = () =>
    gh<{ ahead_by: number; behind_by: number }>(['api', `repos/${fork}/compare/${lore.tip}...${encodeURIComponent(branch)}`])
  try {
    const { ahead_by: ahead, behind_by: behind } = await lacking()
    if (behind === 0) return
    // The update would add a merge commit to a branch the holder uses for other work.
    if (ahead > 0) throw refuse(`it has commits that ${lore.repo} does not have`)
    await gh(['api', `repos/${fork}/merge-upstream`, '--method', 'POST', '--input', '-'], JSON.stringify({ branch }))
    // Success may not mean the fork has the tip. GitHub seems to update a fork's branch from the
    // branch of the same name, which need not be the lore repository's default branch. Not measured.
    if ((await lacking()).behind_by > 0) throw refuse(`it still lacks the newest commit of ${lore.branch}`)
  } catch (error) {
    if (!(error instanceof GhError)) throw error
    throw refuse(reasonOf(error))
  }
}

/** `seat/<id>`, or that name with the first number from 2 that no branch of `repo` has. */
async function freeBranch(repo: string, id: string): Promise<string> {
  const name = `seat/${id}`
  const taken = new Set(
    (await ghPaginated<{ ref: string }>(['api', `repos/${repo}/git/matching-refs/heads/${name}`])).map((r) => r.ref),
  )
  let branch = name
  for (let n = 2; taken.has(`refs/heads/${branch}`); n++) branch = `${name}-${n}`
  return branch
}

/** The public key in `seats/recipient.txt`, once a trial encryption shows that it is one. */
async function recipientIn(lore: Lore): Promise<string> {
  const recipient = await fileIn(lore, RECIPIENT_PATH)
  if (recipient === undefined) {
    throw new SeatAddError(
      `${lore.repo} has no ${RECIPIENT_PATH} on its default branch, so there is no key to encrypt your token to. ` +
        "The operator of the Igor server commits the server's public key there. Ask them to, then run igor seat add again.",
    )
  }
  try {
    await encryptSeatToken('trial', '', recipient)
  } catch {
    throw new SeatAddError(
      `${RECIPIENT_PATH} on the default branch of ${lore.repo} does not hold an age public key, so your token cannot be ` +
        "encrypted to it. The operator of the Igor server commits the server's public key there.",
    )
  }
  return recipient
}

async function readToken(id: string, terminal: Terminal): Promise<string> {
  // No token holds a space, and one copied from a wrapped terminal line can gain some.
  const token = (await terminal.askHidden(`\n${TOKEN_STEPS}Token: `)).replace(/\s/g, '')
  if (token === '') {
    throw new SeatAddError(`That token was empty, so igor seat add opened no pull request. Run igor seat add ${id} again to paste one.`)
  }
  return token
}

/**
 * Lends the seat `opts.id`, or replaces its token, by a pull request to the lore repository, and
 * returns the pull request's URL.
 *
 * Every check that does not need the token comes before it is asked for, so that a refusal seldom
 * wastes a token the holder has just created. The token never leaves this process: `gh` is given
 * only the ciphertext, on its standard input.
 */
export async function addSeat(opts: SeatAddOptions, deps: SeatAddDeps): Promise<string> {
  try {
    return await lend(opts, deps)
  } catch (error) {
    if (!(error instanceof NoAnswer)) throw error
    throw new SeatAddError(`igor seat add stopped: ${error.message}. It opened no pull request.`)
  }
}

async function lend(opts: SeatAddOptions, deps: SeatAddDeps): Promise<string> {
  const { id } = opts
  const { terminal } = deps
  if (!isSeatId(id)) {
    throw new SeatAddError(`"${id}" is not a seat id: a seat's id is lowercase letters, digits and hyphens, starting with a letter or digit.`)
  }
  const { repo, remote } = await namedRepository(opts, deps.cwd)
  const login = await signedInLogin()
  const lore = await readLore(repo)
  terminal.say(`Lending to ${lore.repo}${remote === undefined ? '' : ` (from the clone's ${remote} remote)`}.\n`)

  const recipient = await recipientIn(lore)
  const path = `${SEATS_DIR}/${id}.yaml`
  const existing = await fileIn(lore, path)
  let write: (ciphertext: string) => string
  let title: string
  let body: string
  if (existing === undefined) {
    if ((await orMissing(gh(['api', `users/${login}`]))) === undefined) {
      throw new SeatAddError(`${login} is not a GitHub login, so no change to ${path} could mention you.`)
    }
    const terms = await termsOf(opts, lore, terminal)
    write = (ciphertext) => newSeatFile(id, login, terms, ciphertext)
    title = `Lend seat ${id}`
    body =
      `Lends seat ${id} to this team's Igors: ${terms.reserve} reserve, serving ${terms.roles.join(', ') || 'no roles yet'}. ` +
      `The token is encrypted to ${RECIPIENT_PATH}, so only the Igor server can read it. To withdraw the seat, its lender ` +
      'revokes the token at Anthropic: once Anthropic refuses it, Igor can run nothing new on the seat. The seat takes ' +
      "effect once this is merged and the operator updates the server's lore checkout and restarts Igor."
  } else {
    checkRotation(opts, path, existing)
    write = (ciphertext) => rotatedSeatFile(path, existing, ciphertext)
    title = `Rotate seat ${id}'s token`
    body =
      `Rotates seat ${id}'s token. Nothing else about the seat changes. The new token takes effect once this is merged ` +
      "and the operator updates the server's lore checkout and restarts Igor."
  }
  const target = lore.mayPush ? lore.repo : await readyFork(id, lore, login, deps)

  const content = write(await encryptSeatToken(id, await readToken(id, terminal), recipient))

  const branch = await freeBranch(target, id)
  await createBranchWithFiles(target, branch, lore.tip, [{ path, content }], [], title)
  const head = target === lore.repo ? branch : `${target.split('/')[0]}:${branch}`
  try {
    return (await openPullRequest(lore.repo, head, lore.branch, title, body)).url
  } catch (error) {
    if (!(error instanceof GhError)) throw error
    throw new SeatAddError(
      `igor seat add committed ${path} on the branch ${branch} of ${target}, but could not open its pull request: ` +
        `${reasonOf(error)}. Open one from that branch on GitHub.`,
    )
  }
}
