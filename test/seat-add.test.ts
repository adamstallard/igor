import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { Decrypter, generateX25519Identity, identityToRecipient } from 'age-encryption'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parse as parseYaml } from 'yaml'
import { addSeat, newSeatFile, rotatedSeatFile, SeatAddError, type SeatAddOptions } from '../src/seat-add.js'
import { terminalOn, type Terminal } from '../src/terminal.js'
import { tempDir } from './tmp.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const FAKE = join(root, 'test', 'support', 'fake-gh.mjs')

/** Made up for these tests. No account ever had it. */
const TOKEN = 'sk-ant-oat01-MADE-UP-token-for-tests-only'
const LORE = 'acme/igor-lore'

interface FakeRepo {
  default_branch: string
  push: boolean
  branches: Record<string, string>
  fork?: string
  unservedFor?: number
  compare?: { ahead_by: number; behind_by: number }
}
interface State {
  login: string
  repos: Record<string, FakeRepo>
  commits: Record<string, Record<string, string>>
  parents: Record<string, string[]>
  blobs: Record<string, string>
  trees: Record<string, Record<string, string>>
  pulls: { repo: string; title: string; head: string; base: string; body: string }[]
  signedOut?: boolean
  userFault?: number
  noSuchUser?: boolean
  contentsFault?: boolean
  forkRefusal?: string
  forkUnservedFor?: number
  unservedStatus?: number
  mergeRefusal?: string
  mergeBringsNothing?: boolean
  pullRefusal?: string
}

let identity: string
let recipient: string
let file: string
let bin: string

/** Puts the fake `gh` on PATH, answering for a lore repository `bob` may push to. */
beforeEach(async () => {
  identity = await generateX25519Identity()
  recipient = await identityToRecipient(identity)
  bin = tempDir('igor-seat-gh-')
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\nexec '${process.execPath}' '${FAKE}' "$@"\n`)
  chmodSync(join(bin, 'gh'), 0o755)
  file = join(tempDir('igor-seat-state-'), 'state.json')
  vi.stubEnv('PATH', `${bin}:/usr/bin:/bin`)
  vi.stubEnv('FAKE_GH', file)
  github({})
})
afterEach(() => vi.unstubAllEnvs())

function github(over: Partial<State>, files: Record<string, string> = {}, lore: Partial<FakeRepo> = {}): void {
  const state: State = {
    login: 'bob',
    repos: { [LORE]: { default_branch: 'trunk', push: true, branches: { trunk: 'tip0' }, ...lore } },
    commits: {
      tip0: {
        'seats/recipient.txt': `${recipient}\n`,
        'roles/org.yaml': '',
        'roles/generalist.yaml': '',
        'roles/frontend.yaml': '',
        ...files,
      },
    },
    parents: {}, blobs: {}, trees: {}, pulls: [],
    ...over,
  }
  writeFileSync(file, JSON.stringify(state))
  writeFileSync(`${file}.calls`, '')
}

const state = () => JSON.parse(readFileSync(file, 'utf8')) as State
const calls = () =>
  readFileSync(`${file}.calls`, 'utf8').split('\n').filter((l) => l !== '')
    .map((l) => JSON.parse(l) as { args: string[]; input: string; env: Record<string, string> })

/** Answers prompts in turn, and keeps everything said. */
function person(answers: string[] = [], token: string = TOKEN) {
  const said: string[] = []
  const left = [...answers]
  let tokenAsked = 0
  const terminal: Terminal = {
    say: (text) => void said.push(text),
    ask: async (prompt) => {
      said.push(prompt)
      const next = left.shift()
      if (next === undefined) throw new Error(`nobody answers: ${prompt}`)
      return next
    },
    askHidden: async (prompt) => {
      said.push(prompt)
      tokenAsked++
      return token
    },
  }
  return { terminal, left, output: () => said.join(''), tokenAsked: () => tokenAsked }
}

let outside: string
beforeEach(() => {
  outside = tempDir('igor-seat-outside-')
})

type Person = ReturnType<typeof person>
const add = (who: Person, opts: Partial<SeatAddOptions> = {}, cwd = outside, clock?: { now: () => number; sleep: (ms: number) => Promise<void> }) =>
  addSeat({ id: 'bob', lore: LORE, ...opts }, { terminal: who.terminal, cwd, ...clock })

const NEW = { reserve: '0.5', roles: 'generalist' }

/** The one pull request opened, and the files of the commit it proposes. */
function opened() {
  const s = state()
  expect(s.pulls).toHaveLength(1)
  const pr = s.pulls[0]!
  const [owner, branch] = pr.head.includes(':') ? (pr.head.split(':') as [string, string]) : ['', pr.head]
  const repo = owner === '' ? pr.repo : Object.keys(s.repos).find((r) => r.startsWith(`${owner}/`))!
  const commit = s.repos[repo]!.branches[branch]!
  return { pr, repo, branch, files: s.commits[commit]!, parents: s.parents[commit]! }
}

async function decrypted(ciphertext: string): Promise<string> {
  const d = new Decrypter()
  d.addIdentity(identity)
  return d.decrypt(Buffer.from(ciphertext, 'base64'), 'text')
}

/** Expects a refusal matching `message`, made before the token is asked for and changing nothing. */
async function refusedEarly(who: Person, doing: Promise<unknown>, message: RegExp | string): Promise<void> {
  const before = existsSync(file) ? state() : undefined
  const error = await doing.then(() => undefined, (e: unknown) => e as Error)
  expect(error).toBeInstanceOf(SeatAddError)
  if (typeof message === 'string') expect(error!.message).toBe(message)
  else expect(error!.message).toMatch(message)
  expect(who.tokenAsked()).toBe(0)
  expect(state()).toEqual(before)
}

/** A clone whose remotes are those given, with a commit of its own. */
function clone(remotes: Record<string, string>): string {
  const dir = tempDir('igor-seat-clone-')
  const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' })
  git('init', '-q')
  git('-c', 'user.name=robert', '-c', 'user.email=robert@example.com', 'commit', '-q', '--allow-empty', '-m', 'first')
  for (const [name, url] of Object.entries(remotes)) git('remote', 'add', name, url)
  return dir
}

const origin = (repo: string) => `git@github.com:${repo}.git`

describe('lending a new seat', () => {
  // @scenario seat-budget: A first seat is lent
  it('opens a pull request adding the seat file, its token encrypted to the server', async () => {
    const who = person()
    expect(await add(who, { ...NEW, lore: undefined as never }, clone({ origin: origin(LORE) }))).toBe(`https://github.com/${LORE}/pull/7`)
    const { pr, repo, branch, files, parents } = opened()
    expect([repo, branch, pr.repo, pr.base]).toEqual([LORE, 'seat/bob', LORE, 'trunk'])
    expect(parents).toEqual(['tip0'])
    const text = files['seats/bob.yaml']!
    const seat = parseYaml(text) as Record<string, unknown>
    expect(seat).toEqual({ owner: 'bob', reserve: 0.5, roles: ['generalist'], encrypted_token: expect.any(String) })
    expect(text.split('\n').at(-2)).toBe(`encrypted_token: ${seat['encrypted_token'] as string}`)
    expect(seat['encrypted_token']).toMatch(/^YWdlLWVuY3J5cHRpb24ub3JnL3Yx[A-Za-z0-9+/=]+$/)
    expect(await decrypted(seat['encrypted_token'] as string)).toBe(`bob:${TOKEN}`)
    expect(pr.body).toBe(
      "Lends seat bob to this team's Igors: 0.5 reserve, serving generalist. The token is encrypted to seats/recipient.txt, so only the Igor server can read it. To withdraw the seat, its lender revokes the token at Anthropic: once Anthropic refuses it, Igor can run nothing new on the seat. The seat takes effect once this is merged and the operator updates the server's lore checkout and restarts Igor.",
    )
  })

  // @scenario seat-budget: The key comes from the default branch
  it("encrypts to the default branch's key, not the working tree's", async () => {
    const dir = clone({ origin: origin(LORE) })
    execFileSync('mkdir', ['-p', join(dir, 'seats')])
    writeFileSync(join(dir, 'seats', 'recipient.txt'), await identityToRecipient(await generateX25519Identity()))
    await add(person(), NEW, dir)
    const seat = parseYaml(opened().files['seats/bob.yaml']!) as { encrypted_token: string }
    expect(await decrypted(seat.encrypted_token)).toBe(`bob:${TOKEN}`)
  })

  it('quotes a login or role YAML would read as something else', () => {
    const text = newSeatFile('n', '1234', { reserve: 0, roles: ['null', 'a b', 'web'] }, 'x')
    expect(parseYaml(text)).toEqual({ owner: '1234', reserve: 0, roles: ['null', 'a b', 'web'], encrypted_token: 'x' })
  })

  it('refuses an owner that is no GitHub login', async () => {
    github({ noSuchUser: true })
    const who = person()
    await refusedEarly(who, add(who, NEW), 'bob is not a GitHub login, so no change to seats/bob.yaml could mention you.')
  })

  it('does not take a failed read for a seat that does not exist', async () => {
    github({ contentsFault: true })
    const who = person()
    await expect(add(who, NEW)).rejects.toThrow(/HTTP 502/)
    expect(who.tokenAsked()).toBe(0)
  })
})

describe('the reserve and roles', () => {
  // @scenario seat-budget: A bad flag is refused before the token
  it('refuses a bad flag, naming the value and what is accepted', async () => {
    const who = person()
    await refusedEarly(who, add(who, { reserve: '50' }),
      '--reserve is 50. It must be a number from 0 to 1: how much of each usage window Igors try to leave for you.')
    for (const role of ['docx', 'org']) {
      await refusedEarly(who, add(who, { roles: `generalist,${role}` }),
        `--roles names "${role}", which is not a role a seat can serve in ${LORE}. Roles: frontend, generalist`)
    }
    for (const reserve of ['', ' ', '-0.1', 'half', 'NaN', '1.01']) {
      await refusedEarly(who, add(who, { ...NEW, reserve }), /^--reserve is /)
    }
  })

  // @scenario seat-budget: A left-out reserve and roles are asked for
  // @scenario seat-budget: An unknown role typed at the prompt is asked for again
  it('asks for what is left out, again until each answer is one it takes', async () => {
    const who = person(['50', '', '0.25', 'docx', 'frontend, generalist'])
    await add(who)
    expect(who.left).toEqual([])
    const said = who.output()
    expect(said).toContain('from 0 to 1. It shrinks steadily as the window\'s time runs out')
    expect(said).toContain('Runs already under way can go past the reserve.')
    expect(said).toContain(`Your seat serves only the roles you name here. Roles defined in ${LORE}: frontend, generalist\n`)
    expect(said).toContain('"docx" is not a role')
    expect(said.lastIndexOf('Roles (comma-separated')).toBeLessThan(said.indexOf('claude setup-token'))
    expect(parseYaml(opened().files['seats/bob.yaml']!)).toMatchObject({ reserve: 0.25, roles: ['frontend', 'generalist'] })
  })

  // @scenario seat-budget: An empty roles answer is a seat that serves nothing yet
  it('takes an empty roles answer as no roles', async () => {
    await add(person(['']), { reserve: '1' })
    expect(parseYaml(opened().files['seats/bob.yaml']!)).toMatchObject({ reserve: 1, roles: [] })
    expect(opened().pr.body).toContain('1 reserve, serving no roles yet.')
  })
})

describe('finding the lore repository', () => {
  // @scenario seat-budget: Outside a clone, --lore is required
  it('refuses outside a clone without --lore', async () => {
    const who = person()
    await refusedEarly(who, add(who, { ...NEW, lore: undefined as never }),
      'igor seat add is not running in a clone of the lore repository, so it needs --lore <owner/repo> to know where to open the pull request.')
  })

  // @scenario seat-budget: Inside a clone, the lore repository is inferred
  it('takes origin where there is no upstream, and says so before the token', async () => {
    const who = person()
    await add(who, { ...NEW, lore: undefined as never }, clone({ origin: `https://github.com/${LORE}` }))
    expect(who.output()).toMatch(/^Lending to acme\/igor-lore \(from the clone's origin remote\)\.\n/)
    expect(opened().pr.repo).toBe(LORE)
  })

  // @scenario seat-budget: Inside a clone, `--lore` decides the lore repository
  it('lets --lore decide inside a clone', async () => {
    const who = person()
    await add(who, NEW, clone({ origin: origin('bob/other-lore') }))
    expect(who.output()).toMatch(/^Lending to acme\/igor-lore\.\n/)
    expect(opened().pr.repo).toBe(LORE)
  })

  // @scenario seat-budget: Inside a fork's clone, `upstream` is the lore repository
  it("takes upstream in a fork's clone, and says so before the token", async () => {
    const who = person()
    await add(who, { ...NEW, lore: undefined as never }, clone({ origin: origin('bob/igor-lore'), upstream: origin(LORE) }))
    expect(who.output()).toMatch(/^Lending to acme\/igor-lore \(from the clone's upstream remote\)\.\n/)
    expect(opened().pr.repo).toBe(LORE)
  })

  it('does not fall back to origin where upstream names no GitHub repository', async () => {
    const who = person()
    const dir = clone({ origin: origin('bob/igor-lore'), upstream: 'https://example.com/acme/igor-lore' })
    await refusedEarly(who, add(who, { ...NEW, lore: undefined as never }, dir), /needs --lore/)
  })

  it('takes only github.com itself for GitHub, however the remote spells it', async () => {
    for (const url of ['https://notgithub.com/acme/igor-lore', 'git@git.mygithub.com:acme/igor-lore.git', 'https://ghe.corp/github.com/acme/igor-lore', 'git@github.com-work:acme/igor-lore.git', 'https://github.com@evil.example/acme/igor-lore']) {
      const who = person()
      await refusedEarly(who, add(who, { ...NEW, lore: undefined as never }, clone({ origin: url })), /^The clone's origin remote names no repository on github\.com, so igor seat add needs --lore/)
    }
    for (const url of ['https://GitHub.com/acme/igor-lore.git', 'ssh://git@github.com/acme/igor-lore', 'ssh://git@ssh.github.com:443/acme/igor-lore.git', 'https://bob:secret@github.com/acme/igor-lore/', 'github.com:acme/igor-lore', 'https://www.github.com/acme/igor-lore']) {
      github({})
      await add(person(), { ...NEW, lore: undefined as never }, clone({ origin: url }))
      expect(opened().pr.repo).toBe(LORE)
    }
  })
})

describe('committing', () => {
  const noPush = { push: false }
  const clock = () => {
    let at = 0
    const slept: number[] = []
    return { slept, now: () => at, sleep: async (ms: number) => void (slept.push(ms), (at += ms)) }
  }

  // @scenario seat-budget: A holder without write access lends from a fork
  it('creates the fork, waits for it, and opens the pull request from it', async () => {
    github({ forkUnservedFor: 2 }, {}, noPush)
    const time = clock()
    const who = person()
    await add(who, NEW, outside, time)
    expect(time.slept).toEqual([5000, 5000])
    const { pr, repo, files } = opened()
    expect([pr.repo, pr.head, repo]).toEqual([LORE, 'bob:seat/bob', 'bob/igor-lore'])
    expect(files['seats/bob.yaml']).toContain('owner: bob')
    expect(Object.keys(state().repos[LORE]!.branches)).toEqual(['trunk'])
  })

  it('waits for a fork that holds no commits yet, and stops at any other failure', async () => {
    github({ forkUnservedFor: 2, unservedStatus: 409 }, {}, noPush)
    await add(person(), NEW, outside, clock())
    expect(opened().pr.head).toBe('bob:seat/bob')
    github({ forkUnservedFor: 2, unservedStatus: 502 }, {}, noPush)
    const who = person()
    await expect(add(who, NEW, outside, clock())).rejects.toThrow('HTTP 502')
    expect(who.tokenAsked()).toBe(0)
  })

  // @scenario seat-budget: Forking is forbidden
  it("gives GitHub's reason where the fork is refused", async () => {
    github({ forkRefusal: 'HTTP 403: Forking is disabled' }, {}, noPush)
    const who = person()
    await refusedEarly(who, add(who, NEW),
      `igor seat add could not create your fork of ${LORE}: failed to fork: HTTP 403: Forking is disabled. Ask the operator to allow forks or to give you write access, then run igor seat add bob again. You have not given a token.`)
  })

  // @scenario seat-budget: GitHub is still creating the fork after 60 seconds
  it('stops after 60 seconds, and the next run uses that fork', async () => {
    github({ forkUnservedFor: 14 }, {}, noPush)
    const time = clock()
    const who = person()
    await expect(add(who, NEW, outside, time)).rejects.toThrow(
      'GitHub is still creating your fork bob/igor-lore. Run igor seat add bob again in a few minutes. You have not given a token.')
    expect(time.now()).toBe(60_000)
    expect(who.tokenAsked()).toBe(0)
    await add(who, NEW, outside, time)
    expect(calls().filter((c) => c.args[0] === 'repo')).toHaveLength(1)
    expect(opened().pr.head).toBe('bob:seat/bob')
  })

  const forked = (over: Partial<State>, compare: { ahead_by: number; behind_by: number }) => {
    github(over, {}, noPush)
    const s = state()
    s.repos['bob/lore-2'] = { default_branch: 'main', push: true, fork: LORE, branches: { main: 'old' }, compare }
    writeFileSync(file, JSON.stringify(s))
  }

  // @scenario seat-budget: The fork cannot be updated
  it('ends before the token where the fork cannot be updated', async () => {
    forked({ mergeRefusal: 'There are merge conflicts' }, { ahead_by: 0, behind_by: 3 })
    const who = person()
    await refusedEarly(who, add(who, NEW),
      `igor seat add could not update your fork bob/lore-2 to match ${LORE}: There are merge conflicts (HTTP 422). Update the fork on GitHub, then run igor seat add bob again. You have not given a token.`)
  })

  it('ends before the token where GitHub updates the fork and it still lacks the tip', async () => {
    forked({ mergeBringsNothing: true }, { ahead_by: 0, behind_by: 3 })
    const who = person()
    await refusedEarly(who, add(who, NEW), new RegExp(`could not update your fork bob/lore-2 to match ${LORE}: it still lacks`))
  })

  it("leaves a fork's default branch alone where it has commits of its own", async () => {
    forked({}, { ahead_by: 1, behind_by: 3 })
    const who = person()
    await refusedEarly(who, add(who, NEW), new RegExp(`: it has commits that ${LORE} does not have\\. Update the fork`))
    expect(calls().some((c) => c.args.some((a) => a.includes('merge-upstream')))).toBe(false)
  })

  it('updates a fork that is only behind, and leaves one that is current', async () => {
    forked({}, { ahead_by: 0, behind_by: 3 })
    await add(person(), NEW)
    expect(calls().filter((c) => c.args.some((a) => a.includes('merge-upstream'))).map((c) => c.input)).toEqual(['{"branch":"main"}'])
    forked({}, { ahead_by: 2, behind_by: 0 })
    await add(person(), NEW)
    expect(opened().repo).toBe('bob/lore-2')
    expect(calls().some((c) => c.args.some((a) => a.includes('merge-upstream')))).toBe(false)
  })

  // The commit names no author, so GitHub gives it to the login `gh` is signed in as.
  // @scenario seat-budget: A clone's own git account is not used
  it('commits as the gh login, and leaves the clone it runs in as it was', async () => {
    const dir = clone({ origin: origin(LORE) })
    const refs = () => execFileSync('git', ['-C', dir, 'for-each-ref'], { encoding: 'utf8' }) + execFileSync('git', ['-C', dir, 'status', '--porcelain'], { encoding: 'utf8' })
    const before = refs()
    await add(person(), { ...NEW, lore: undefined as never }, dir)
    expect(refs()).toBe(before)
    expect(state().repos[LORE]!.branches['seat/bob']).toBeDefined()
    const commit = calls().find((c) => c.args[1] === `repos/${LORE}/git/commits`)!
    expect(Object.keys(JSON.parse(commit.input) as object).sort()).toEqual(['message', 'parents', 'tree'])
    expect(readFileSync(`${file}.calls`, 'utf8')).not.toContain('robert')
  })

  it('says where the commit is when the pull request is refused', async () => {
    github({ pullRefusal: 'Validation Failed' })
    await expect(add(person(), NEW)).rejects.toThrow(
      `committed seats/bob.yaml on the branch seat/bob of ${LORE}, but could not open its pull request: Validation Failed (HTTP 422). Open one`)
  })

  // @scenario seat-budget: `igor seat add` makes a GitHub call without handling the credential
  // @scenario surface-adapter: Lending a seat acts as the holder
  it("runs every gh call on the holder's own login, with no token of an App's", async () => {
    for (const name of ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN']) vi.stubEnv(name, undefined)
    vi.stubEnv('GITHUB_APP_IDENTITY', 'generalist')
    vi.stubEnv('GITHUB_APP_ID', '1')
    await add(person(), NEW)
    expect(calls().length).toBeGreaterThan(5)
    for (const call of calls()) {
      expect(call.env['GH_TOKEN']).toBeUndefined()
      expect(call.args.slice(0, 2)).not.toEqual(['auth', 'token'])
    }
  })
})

describe('refusing before the token', () => {
  // @scenario seat-budget: A holder without `gh` is refused
  it('needs gh installed and signed in', async () => {
    const needs = 'igor seat add opens your pull request through gh, so it needs gh installed and signed in: https://cli.github.com, then `gh auth login`.'
    github({ signedOut: true })
    const who = person()
    await refusedEarly(who, add(who, NEW), needs)
    github({ userFault: 401 })
    await refusedEarly(who, add(who, NEW), needs)
    vi.stubEnv('PATH', tempDir('igor-no-gh-'))
    await refusedEarly(who, add(who, NEW), needs)
  })

  it('does not take another GitHub failure for being signed out', async () => {
    github({ userFault: 502 })
    const who = person()
    await expect(add(who, NEW)).rejects.toThrow('HTTP 502')
    expect(who.tokenAsked()).toBe(0)
  })

  it('names a repository GitHub does not show', async () => {
    const who = person()
    await refusedEarly(who, add(who, { ...NEW, lore: 'acme/misspelt' }),
      'GitHub shows your login no repository acme/misspelt. Check its name, or ask its owner for access.')
  })

  // @scenario seat-budget: An invalid id is refused before the token
  it('refuses an id no seat can have', async () => {
    for (const id of ['Bob_1', '-bob', '', '../x', 'bob\n']) {
      const who = person()
      await refusedEarly(who, add(who, { ...NEW, id }), /lowercase letters, digits and hyphens/)
    }
    expect(calls()).toEqual([])
  })

  // @scenario seat-budget: No public key, no token read
  it('needs a public key on the default branch', async () => {
    const s = state()
    delete s.commits['tip0']!['seats/recipient.txt']
    writeFileSync(file, JSON.stringify(s))
    const who = person()
    await refusedEarly(who, add(who, NEW), /no seats\/recipient\.txt on its default branch.*operator of the Igor server commits the server's public key there/)
    github({}, { 'seats/recipient.txt': 'not a key' })
    await refusedEarly(who, add(who, NEW), /does not hold an age public key/)
  })

  // @scenario seat-budget: A seat file that is not valid YAML or names neither token key is refused
  it('refuses a seat file it cannot rotate, naming which fault it has', async () => {
    const who = person()
    github({}, { 'seats/bob.yaml': 'owner: [bob\n' })
    await refusedEarly(who, add(who),
      'seats/bob.yaml is not valid YAML, so igor seat add cannot tell what it holds. Fix or delete the file in a pull request, then run igor seat add bob again.')
    for (const text of ['owner: bob\nroles: []\n', '', '- a\n']) {
      github({}, { 'seats/bob.yaml': text })
      await refusedEarly(who, add(who),
        'seats/bob.yaml names neither encrypted_token nor token_env, so igor seat add has no token to replace. Fix or delete the file in a pull request, then run igor seat add bob again.')
    }
  })

  // @scenario seat-budget: An operator's seat is not rotated this way
  it("refuses an operator's own seat", async () => {
    github({}, { 'seats/adam.yaml': 'owner: adam\nroles: []\ntoken_env: IGOR_SEAT_ADAM\n' })
    const who = person()
    await refusedEarly(who, add(who, { id: 'adam' }),
      'seats/adam.yaml names token_env: its token is set on the Igor server by the operator, so `igor seat add` does not rotate it.')
  })
})

const LENT = `# Bob's seat, on terms he wrote.
owner:   bob   # him
encrypted_token: "YWdlOLD"  # rotated in May
roles: [ generalist ]
reserve: .5
`

describe('rotating a seat', () => {
  // @scenario seat-budget: A rotation asks for no reserve or roles
  // @scenario seat-budget: A branch left from an earlier pull request does not stop a rotation
  it('changes only the token, on a branch that did not exist', async () => {
    github({}, { 'seats/bob.yaml': LENT }, { branches: { trunk: 'tip0', 'seat/bob': 'old', 'seat/bob-2': 'old2', 'seat/bobby': 'x' } })
    await add(person())
    const { pr, branch, files } = opened()
    expect(branch).toBe('seat/bob-3')
    expect(state().repos[LORE]!.branches['seat/bob']).toBe('old')
    const cipher = (parseYaml(files['seats/bob.yaml']!) as { encrypted_token: string }).encrypted_token
    expect(files['seats/bob.yaml']).toBe(LENT.replace('"YWdlOLD"', cipher))
    expect(await decrypted(cipher)).toBe(`bob:${TOKEN}`)
    expect(pr.body).toBe("Rotates seat bob's token. Nothing else about the seat changes. The new token takes effect once this is merged and the operator updates the server's lore checkout and restarts Igor.")
  })

  // @scenario seat-budget: A rotation given a reserve or roles is refused
  it('refuses a reserve or roles', async () => {
    github({}, { 'seats/bob.yaml': LENT })
    const who = person()
    for (const flag of [{ reserve: '0.5' }, { roles: 'generalist' }]) {
      await refusedEarly(who, add(who, flag),
        'Rotating seat "bob" changes only its token, so igor seat add does not take --reserve or --roles for it. To change its reserve, its roles or anything else, open a pull request that edits seats/bob.yaml. To rotate the token, run igor seat add bob without them.')
    }
  })

  it('replaces the value however the file writes it', () => {
    const forms: [string, string][] = [
      ['a: 1\nencrypted_token: OLD', 'a: 1\nencrypted_token: NEW'],
      ['encrypted_token:\na: 1\n', 'encrypted_token: NEW\na: 1\n'],
      ['encrypted_token: |\n  OLD\n  MORE\na: 1\n', 'encrypted_token: NEW\na: 1\n'],
      ['{encrypted_token: OLD, a: 1}\n', '{encrypted_token: NEW, a: 1}\n'],
      ['a: 1\r\nencrypted_token: OLD\r\nb: 2\r\n', 'a: 1\r\nencrypted_token: NEW\r\nb: 2\r\n'],
    ]
    for (const [from, to] of forms) expect(rotatedSeatFile('seats/x.yaml', from, 'NEW')).toBe(to)
  })

  it('refuses, before the token, a value it cannot replace alone', async () => {
    github({}, { 'seats/bob.yaml': 'encrypted_token: &t OLD\nowner: *t\n' })
    const who = person()
    await refusedEarly(who, add(who), /cannot replace encrypted_token in seats\/bob\.yaml/)
  })
})

describe('the token', () => {
  // @scenario seat-budget: The holder is told how to create the token
  // @scenario seat-budget: The lender sees Anthropic's terms before pasting a token
  it('is asked for only after the terms and the steps for creating it', async () => {
    const lending = person()
    await add(lending, NEW)
    github({}, { 'seats/bob.yaml': LENT })
    const rotating = person()
    await add(rotating)
    for (const said of [lending.output(), rotating.output()]) {
      expect(said).toContain('"You may not share your Account login information, Anthropic API key, or Account credentials with anyone else. You also may not make your Account available to anyone else."')
      expect(said).toContain('Anthropic has not confirmed that reading, and any enforcement would fall on your Claude account.')
      expect(said).toContain('1. In another terminal, run: claude setup-token')
      expect(said).toContain('2. Sign in with the Claude account whose subscription you are lending.')
      expect(said).toContain('https://www.anthropic.com/legal/consumer-terms')
      expect(said).toMatch(/Paste it here\..*\nToken: $/)
    }
  })

  // @scenario seat-budget: An empty token is refused
  it('is refused where it is empty', async () => {
    for (const nothing of ['', '  ']) {
      await expect(add(person([], nothing), NEW)).rejects.toThrow(/token was empty, so igor seat add opened no pull request/)
    }
    expect(state().pulls).toEqual([])
    expect(Object.keys(state().repos[LORE]!.branches)).toEqual(['trunk'])
  })

  it('is in no error, whichever call fails after it is read', async () => {
    github({ pullRefusal: 'no' })
    const error = await add(person(), NEW).then(() => undefined, (e: unknown) => e as Error)
    expect(`${error!.message}\n${error!.stack}\n${JSON.stringify(error)}`).not.toContain('MADE-UP')
  })

  function tty() {
    const input = Object.assign(new PassThrough(), { isTTY: true, raw: [] as boolean[], setRawMode(on: boolean) { this.raw.push(on) } })
    const output = new PassThrough()
    let shown = ''
    output.on('data', (c: Buffer) => (shown += c.toString()))
    return { input, terminal: terminalOn(input, output), shown: () => shown }
  }

  /** What `askHidden` returns for `chunks`, written a few milliseconds apart, so that each arrives by itself. */
  async function hidden(chunks: string[]) {
    const t = tty()
    const answer = t.terminal.askHidden('Token: ')
    expect(t.input.raw).toEqual([true])
    for (const chunk of chunks) {
      t.input.write(chunk)
      await new Promise((done) => setTimeout(done, 5))
      // The terminal must echo nothing until the whole answer is in.
      expect(t.input.raw).toEqual([true])
    }
    const token = await answer
    expect(t.input.raw).toEqual([true, false])
    expect(t.shown().replace(/\u001b\[\?2004[hl]/g, '')).toBe('Token: \n')
    return token
  }

  it('is taken whole from a paste a terminal wrapped, wherever the paste is split', async () => {
    for (const paste of ['sk-ant\r\n-oat\r', '\u001b[200~sk-ant\r\n-oat\u001b[201~\r']) {
      for (let at = 1; at < paste.length; at++) {
        expect(await hidden([paste.slice(0, at), paste.slice(at)]), `split at ${at}`).toBe('sk-ant-oat')
      }
    }
  }, 30_000)

  it('is not changed by the keys that edit a line', async () => {
    expect(await hidden(['wrong\u0015sk-ant\r'])).toBe('sk-ant')
    expect(await hidden(['sk-ant\u001b[D\u001bOC\u001b[3~\r'])).toBe('sk-ant')
    expect(await hidden(['sk-anX\u007ft\r'])).toBe('sk-ant')
    expect(await hidden(['sk-ant\u001b\r'])).toBe('sk-ant')
    // Option-Delete, as either byte a terminal sends for it, and a Linux console's F1.
    expect(await hidden(['wrong\u001b\u007fsk-ant\r'])).toBe('sk-ant')
    expect(await hidden(['wrong\u001b\bsk-ant\r'])).toBe('sk-ant')
    expect(await hidden(['sk-ant\u001b[[A\r'])).toBe('sk-ant')
  })

  it('keeps its first character where Esc was pressed before it', async () => {
    const t = tty()
    const answer = t.terminal.askHidden('Token: ')
    t.input.write('\u001b')
    await new Promise((done) => setTimeout(done, 400))
    t.input.write('sk-ant\r')
    expect(await answer).toBe('sk-ant')
  })

  it('can be declined with Ctrl-C, which puts the terminal back', async () => {
    const t = tty()
    const answer = t.terminal.askHidden('Token: ')
    t.input.write('sk-ant\u0003')
    await expect(answer).rejects.toThrow('it was cancelled')
    expect(t.input.raw).toEqual([true, false])
  })

  it('can come from a pipe, after the other answers', async () => {
    const input = new PassThrough()
    const terminal = terminalOn(input, new PassThrough())
    input.end('0.5\ngeneralist\r\nsk-ant\n')
    expect([await terminal.ask(''), await terminal.ask(''), await terminal.askHidden('')]).toEqual(['0.5', 'generalist', 'sk-ant'])
    await expect(terminal.ask('')).rejects.toThrow('its input ended')
  })

  it('is not printed where a seat file already holds one in the clear', () => {
    const warned = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined)
    rotatedSeatFile('seats/x.yaml', 'encrypted_token: !foo sk-ant-PLAIN\n', 'NEW')
    expect(warned).not.toHaveBeenCalled()
    warned.mockRestore()
  })
})

describe('the command itself', () => {
  const igor = (args: string[]) => ['--import', join(root, 'node_modules/tsx/dist/loader.mjs'), join(root, 'src/cli.ts'), ...args]

  it('ends once the pull request is open, though its input stays open', async () => {
    const child = spawn(process.execPath, igor(['seat', 'add', 'bob', '--lore', LORE, '--reserve', '0', '--roles', '']), { cwd: outside, stdio: ['pipe', 'pipe', 'inherit'] })
    child.stdin.write(`${TOKEN}\n`)
    const code = await new Promise((done) => {
      const late = setTimeout(() => child.kill(), 10_000)
      child.on('close', (c) => (clearTimeout(late), done(c)))
    })
    expect(code).toBe(0)
    expect(state().pulls).toHaveLength(1)
  }, 20_000)

  /** Runs `igor` under a real pseudo-terminal, typing `keys` when the token is asked for. */
  function underTerminal(args: string[], cwd: string, keys: string): Promise<{ out: string; code: number | null }> {
    const script = `
import os, pty, sys
pid, fd = pty.fork()
if pid == 0:
    os.execv(sys.argv[2], sys.argv[2:])
out, sent = b"", False
while True:
    try: chunk = os.read(fd, 4096)
    except OSError: break
    if not chunk: break
    out += chunk
    if not sent and b"Token: " in out:
        sent = True
        os.write(fd, sys.argv[1].encode())
sys.stdout.buffer.write(out)
sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1]))
`
    return new Promise((resolve, reject) => {
      const child = spawn('python3', ['-c', script, keys, process.execPath, ...igor(args)], { cwd, stdio: ['ignore', 'pipe', 'inherit'] })
      let out = ''
      child.stdout.on('data', (c: Buffer) => (out += c.toString()))
      child.on('error', reject)
      child.on('close', (code) => resolve({ out, code }))
    })
  }

  // @scenario seat-budget: A seat is lent from outside a clone
  // @scenario seat-budget: The token is not echoed or kept
  it('lends from a directory that is no clone, showing and keeping the token nowhere', async () => {
    const home = tempDir('igor-seat-home-')
    vi.stubEnv('HOME', home)
    vi.stubEnv('TMPDIR', home)
    const { out, code } = await underTerminal(['seat', 'add', 'bob', '--lore', LORE, '--reserve', '0.5', '--roles', 'generalist'], outside, `${TOKEN}\r`)
    expect(out).toContain(`Opened https://github.com/${LORE}/pull/7`)
    expect(code).toBe(0)
    expect(out.indexOf(`Lending to ${LORE}.`)).toBeGreaterThanOrEqual(0)
    expect(out.indexOf(`Lending to ${LORE}.`)).toBeLessThan(out.indexOf('Token: '))
    expect(await decrypted((parseYaml(opened().files['seats/bob.yaml']!) as { encrypted_token: string }).encrypted_token)).toBe(`bob:${TOKEN}`)
    // The token is in no `gh` call's arguments, input or environment, nothing the command printed,
    // nothing sent to GitHub and no file.
    expect(calls().length).toBeGreaterThan(5)
    expect(readFileSync(`${file}.calls`, 'utf8')).not.toContain('MADE-UP')
    expect(readFileSync(file, 'utf8')).not.toContain('MADE-UP')
    expect(out).not.toContain('MADE-UP')
    expect(readdirSync(outside)).toEqual([])
    const kept = readdirSync(home, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    for (const f of kept) expect(readFileSync(join(f.parentPath, f.name), 'latin1')).not.toContain('MADE-UP')
  }, 30_000)
})
