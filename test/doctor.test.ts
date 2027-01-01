import { execFile } from 'node:child_process'
import { chmodSync, symlinkSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { foundWrong, renderOutcomes, type Outcome } from '../src/check.js'
import { diagnose } from '../src/doctor.js'
import { permitsRemoval } from '../src/role.js'
import { tempDir } from './tmp.js'
import { fakeGh, REPO, repository, type Answer } from './support/fake-gh.js'
import { appApi, appEnv, loreRepository, snapshot, WRITES } from './support/lore-repository.js'

afterEach(() => vi.unstubAllEnvs())

const NO_APP: NodeJS.ProcessEnv = {}

const examine = (dir: string, env = NO_APP, fetch = appApi().fetch) =>
  diagnose({ config: join(dir, 'igor.config.yaml'), env, fetch })

const findings = (outcomes: readonly Outcome[]) => outcomes.filter((o) => o.state === 'finding')

function about(outcomes: readonly Outcome[], subject: string): Outcome {
  const found = outcomes.filter((o) => o.subject === subject)
  expect(found, `${subject} in ${outcomes.map((o) => o.subject).join('; ')}`).toHaveLength(1)
  return found[0]!
}

describe('the destination', () => {
  // @scenario setup-check: A destination with no remote on the code host
  it.each([
    [null, /has no origin remote/],
    ['https://gitlab.com/acme/lore.git', /cannot read a GitHub repository from https:\/\/gitlab\.com\/acme\/lore\.git/],
  ])('is a finding where origin is %s', async (origin, says) => {
    const outcomes = await examine(loreRepository({}, origin))
    const destination = about(outcomes, 'destination')
    expect(destination).toMatchObject({ state: 'finding', fix: { by: 'command' } })
    expect(destination.says).toMatch(says)
    expect(about(outcomes, 'role web, GitHub App')).toMatchObject({ state: 'unchecked', says: expect.stringContaining('destination') })
  })

  it('may have a dot in its name', async () => {
    const outcomes = await examine(loreRepository({}, 'https://github.com/acme/acme.github.io.git'))
    expect(about(outcomes, 'destination')).toMatchObject({ state: 'pass', says: expect.stringMatching(/acme\/acme\.github\.io$/) })
  })

  it('never prints a credential that the remote URL holds', async () => {
    const outcomes = await examine(loreRepository({}, 'https://user:s3cret@gitlab.com/acme/lore.git'))
    expect(renderOutcomes(outcomes)).not.toContain('s3cret')
  })
})

describe('the configuration', () => {
  // @scenario setup-check: A configuration that fails to load
  it('is a finding naming the file and the setting, and nothing else is checked', async () => {
    const dir = loreRepository({ 'igor.config.yaml': 'destination: .\nbudget:\n  seats:\n    - {id: fleet, reserve: 2, token_file: /nonexistent/token}\n' })
    const { fetch, calls } = appApi()
    const outcomes = await examine(dir, appEnv('web', { GITHUB_APP_PRIVATE_KEY_FILE: '/nonexistent/key.pem' }), fetch)
    expect(findings(outcomes)).toHaveLength(1)
    expect(outcomes[0]).toMatchObject({ state: 'finding', subject: 'configuration', fix: { by: 'edit' } })
    expect(outcomes[0]!.says).toBe(`${join(dir, 'igor.config.yaml')}: seat "fleet".reserve must be between 0 and 1`)
    expect(outcomes.slice(1).every((o) => o.state === 'unchecked')).toBe(true)
    expect(outcomes.length).toBeGreaterThan(1)
    expect(calls).toEqual([])
    expect(renderOutcomes(outcomes)).not.toContain('/nonexistent')
  })

  it('names the command that writes one where none was named and none is found', async () => {
    const cwd = vi.spyOn(process, 'cwd').mockReturnValue(tempDir('igor-doctor-empty-'))
    const outcomes = await diagnose({ env: NO_APP })
    cwd.mockRestore()
    expect(outcomes[0]).toMatchObject({ state: 'finding', fix: { by: 'command', what: expect.stringContaining('igor init') } })
  })

  it('names the option where the file it names is missing, since `igor init` would not write that one', async () => {
    const outcomes = await diagnose({ config: join(loreRepository(), 'absent.yaml'), env: NO_APP })
    expect(outcomes[0]).toMatchObject({ state: 'finding', fix: { by: 'edit', what: expect.stringContaining('--config') } })
  })

  it('names the option where it names a directory', async () => {
    const outcomes = await diagnose({ config: loreRepository(), env: NO_APP })
    expect(outcomes[0]).toMatchObject({ state: 'finding', fix: { by: 'edit', what: expect.stringContaining('--config') } })
  })

  it("gives git's own command where git refuses a checkout another user owns", async () => {
    const dir = loreRepository()
    vi.stubEnv('GIT_TEST_ASSUME_DIFFERENT_OWNER', '1')
    const outcomes = await examine(dir)
    expect(outcomes[0]).toMatchObject({ state: 'finding', fix: { by: 'command', what: expect.stringContaining('git config --global --add safe.directory') } })
  })

  // @scenario setup-check: A condition another command already reports
  it('leaves a seat token to `igor budget`, without running the command that prints it', async () => {
    const dir = loreRepository()
    const ran = join(dir, 'ran')
    const outcomes = await examine(
      loreRepository({
        'igor.config.yaml': `destination: .\nbudget:\n  seats:\n    - {id: fleet, token_command: "touch ${ran}"}\n`,
      }),
    )
    expect(about(outcomes, 'seat tokens')).toMatchObject({ state: 'unchecked', says: expect.stringMatching(/`igor budget`.*fleet/) })
    expect(Object.keys(snapshot(dir))).not.toContain('ran')
  })
})

describe('each role', () => {
  // @scenario setup-check: A base is not checked as a role
  it('is not a base: org and an extended file are named as bases and need no source or seat', async () => {
    const outcomes = await examine(
      loreRepository({
        'roles/org.yaml': 'allow: [comment]\n',
        'roles/front.yaml': 'allow: [comment]\n',
        'roles/web.yaml': 'extends: front\nseat: fleet\nsources: [{tracker: github, repo: acme/web, query: q}]\n',
      }),
    )
    expect(findings(outcomes)).toEqual([])
    for (const base of ['org', 'front']) expect(about(outcomes, `base ${base}`).says).toMatch(/base/)
    expect(outcomes.filter((o) => /role (org|front)/.test(o.subject))).toEqual([])
  })

  it('leaves a base a base where the role that extends it does not resolve', async () => {
    const outcomes = await examine(
      loreRepository({ 'roles/front.yaml': '{}\n', 'roles/web.yaml': 'extends: front\nsuorces: []\n' }),
    )
    expect(findings(outcomes).map((o) => o.subject)).toEqual(['role web'])
  })

  it.each(['extends: front\nsources: [{tracker: github\n', 'extends: front\ncommands: [*.md]\n'])('leaves a base a base where the role that extends it is not valid YAML: %j', async (web) => {
    const outcomes = await examine(loreRepository({ 'roles/front.yaml': '{}\n', 'roles/web.yaml': web }))
    expect(findings(outcomes).map((o) => o.subject)).toEqual(['role web'])
    expect(about(outcomes, 'role web, sources, seat and commands').state).toBe('unchecked')
  })

  it('reports `extends` in another case than the file once, at the role that holds it', async () => {
    const outcomes = await examine(
      loreRepository({ 'roles/shared.yaml': '{}\n', 'roles/web.yaml': 'extends: Shared\nsources: [{tracker: github, repo: acme/web, query: q}]\n' }),
    )
    expect(findings(outcomes).map((o) => o.subject)).toEqual(['role web'])
    expect(about(outcomes, 'role web').says).toMatch(/no role "Shared" .*\nRoles here: org, shared, web/)
    expect(about(outcomes, 'base shared').state).toBe('pass')
  })

  // @scenario setup-check: A role names no source
  // @scenario setup-check: A remedy that is an edit to a file
  it('names a source, or the finding names the file and the key to add', async () => {
    const outcomes = await examine(loreRepository({ 'roles/web.yaml': '{}\n' }))
    expect(findings(outcomes)).toHaveLength(1)
    expect(about(outcomes, 'role web, sources')).toMatchObject({
      state: 'finding',
      fix: { by: 'edit', what: expect.stringMatching(/`sources:` to roles\/web\.yaml/) },
    })
  })

  // @scenario setup-check: A role that does not resolve
  // @scenario setup-check: A check that depends on a failed one
  it('resolves, or is a finding while the others are still checked', async () => {
    const outcomes = await examine(
      loreRepository({ 'roles/bad.yaml': 'seat: nobody\nsources: [{tracker: github, repo: acme/web, query: q}]\n' }),
    )
    expect(findings(outcomes)).toHaveLength(1)
    expect(about(outcomes, 'role bad').says).toMatch(/"bad" names seat "nobody"/)
    expect(about(outcomes, 'role web, sources').state).toBe('pass')
    expect(about(outcomes, 'role bad, GitHub App')).toMatchObject({ state: 'unchecked', says: expect.stringContaining('"role bad"') })
  })

  // @scenario setup-check: A role that does not resolve
  it('is a finding naming the base where a base does not resolve', async () => {
    const outcomes = await examine(loreRepository({ 'roles/org.yaml': 'suorces: []\n' }))
    expect(about(outcomes, 'base org').state).toBe('finding')
  })

  // @scenario setup-check: A role with no seat
  it('has a seat, even where the configuration declares none at all', async () => {
    const outcomes = await examine(
      loreRepository({
        'igor.config.yaml': 'destination: .\n',
        'roles/org.yaml': 'allow: [comment]\n',
        'roles/docs.yaml': 'seat: fleet\nsources: [{tracker: github, repo: acme/docs, query: q}]\n',
      }),
    )
    expect(findings(outcomes).map((o) => o.subject)).toEqual(['role docs, seat', 'role web, seat'])
    expect(about(outcomes, 'role docs, seat').says).toMatch(/"fleet" holds no declared seat/)
    expect(about(outcomes, 'role web, seat').says).toMatch(/names none/)
    expect(about(outcomes, 'role web, sources').state).toBe('pass')
  })

  it('still has its sources and its removals checked where the loader refuses its seat', async () => {
    const outcomes = await examine(loreRepository({ 'roles/org.yaml': 'allow: [pr]\n', 'roles/web.yaml': '{}\n' }))
    expect(findings(outcomes).map((o) => o.subject)).toEqual(['role web', 'role web, sources', 'role web, removing files'])
  })

  it('has a missing seat reported where the loader refuses it for something else', async () => {
    const source = (tracker: string) => `sources: [{tracker: ${tracker}, repo: acme/web, query: q}]\n`
    const outcomes = await examine(
      loreRepository({
        'igor.config.yaml': 'destination: .\n',
        'roles/org.yaml': 'allow: [comment]\n',
        'roles/web.yaml': source('github'),
        'roles/lin.yaml': source('linear'),
      }),
    )
    expect(findings(outcomes).map((o) => o.subject).sort()).toEqual(['role lin', 'role lin, seat', 'role web', 'role web, seat'])
  })

  // @scenario setup-check: A role with no seat
  it('is reported once where seats are declared, since the loader refuses it', async () => {
    const outcomes = await examine(loreRepository({ 'roles/org.yaml': 'allow: [comment]\n' }))
    expect(findings(outcomes).map((o) => o.subject)).toEqual(['role web'])
    expect(findings(outcomes)[0]!.says).toMatch(/names no seat/)
  })

  // @scenario setup-check: A role's seat is the one `igor serve` would spend
  it('has a seat where its pool holds one, and none where the pool is empty', async () => {
    const withPool = (seats: string) =>
      loreRepository({
        'igor.config.yaml': `destination: .\nbudget:\n  seats: [{id: fleet, dedicated: true}]\n  pools: [{id: all, seats: ${seats}}]\n`,
        'roles/org.yaml': 'allow: [comment]\nseat: pool:all\n',
      })
    expect(about(await examine(withPool('[fleet]')), 'role web, seat')).toMatchObject({ state: 'pass', says: 'spends from fleet' })
    expect(about(await examine(withPool('[]')), 'role web, seat').state).toBe('finding')
  })

  // @scenario setup-check: Removals are not permitted
  it('may run `git rm` after its own narrowing, or the finding says what that costs', async () => {
    const narrowed = 'commands: ["npm test:*"]\nsources: [{tracker: github, repo: acme/web, query: q}]\n'
    for (const allow of ['pr', 'draft-pr']) {
      const outcomes = await examine(
        loreRepository({
          'roles/org.yaml': `allow: [${allow}]\nseat: fleet\ncommands: ["git rm:*", "npm test:*"]\n`,
          'roles/web.yaml': narrowed,
        }),
      )
      expect(findings(outcomes)).toHaveLength(1)
      const { says } = about(outcomes, 'role web, removing files')
      expect(says).toMatch(/cannot delete a file/)
      expect(says).toMatch(/is refused, after the work is paid for/)
    }
  })

  it.each([
    ['every level', 'commands: ["npm test:*"]\n', 'commands: ["npm test:*"]\n', 'roles/org.yaml and roles/web.yaml'],
    ['the base alone', 'commands: ["npm test:*"]\n', '', 'roles/org.yaml'],
    ['the role alone', '', 'commands: ["npm test:*"]\n', 'roles/web.yaml'],
    ['no level', '', '', 'roles/web.yaml'],
  ])('names where to permit `git rm` where %s sets `commands`, so the role still resolves', async (_, org, web, files) => {
    const source = 'sources: [{tracker: github, repo: acme/web, query: q}]\n'
    const outcomes = await examine(
      loreRepository({ 'roles/org.yaml': `allow: [pr]\nseat: fleet\n${org}`, 'roles/web.yaml': source + web }),
    )
    expect(about(outcomes, 'role web, removing files')).toMatchObject({
      state: 'finding',
      fix: { by: 'edit', what: `add "git rm:*" to \`commands\` in ${files}` },
    })
  })

  // @scenario setup-check: Which entries permit a removal
  it('is permitted a removal only by an entry that covers every tracked file', () => {
    for (const entry of ['git rm:*', 'git:*', 'git rm *', 'git *', '*', 'git rm -f:*', 'git rm -fr:*', 'git rm -- *']) expect(permitsRemoval([entry]), entry).toBe(true)
    for (const entry of [
      'rm:*', 'git mv:*', 'git rm --cached:*', 'git rm', 'git rm docs/*', 'git rm *.md', 'git rmx:*', 'gitrm:*', 'git.rm:*',
      'git rm */*', 'git rm *.*', 'git *:*', 'git rm --dry-run:*',
    ]) {
      expect(permitsRemoval([entry]), entry).toBe(false)
    }
    expect(permitsRemoval([])).toBe(false)
  })

  // @scenario setup-check: A role that opens no pull request needs no removal
  it('needs no removal where it opens no pull request', async () => {
    const outcomes = await examine(loreRepository({ 'roles/org.yaml': 'allow: [comment, label]\nseat: fleet\n' }))
    expect(findings(outcomes)).toEqual([])
    expect(outcomes.filter((o) => o.subject.includes('removing'))).toEqual([])
  })

  it('is still checked beside a file that cannot be read', async () => {
    const dir = loreRepository()
    symlinkSync(join(dir, 'absent'), join(dir, 'roles', '.#web.yaml'))
    const outcomes = await examine(dir)
    expect(findings(outcomes).map((o) => o.subject)).toEqual(['role .#web'])
    expect(about(outcomes, 'role web, sources').state).toBe('pass')
  })

  it('is said to be missing where the repository defines none', async () => {
    const outcomes = await examine(loreRepository({ 'roles/web.yaml': undefined }))
    expect(about(outcomes, 'roles').state).toBe('unchecked')
  })
})

describe("each role's App", () => {
  const app = (outcomes: readonly Outcome[], role = 'web') => about(outcomes, `role ${role}, GitHub App`)
  const push = (outcomes: readonly Outcome[], role = 'web') => about(outcomes, `role ${role}, writing the state branch`)

  // @scenario setup-check: Writability is read, not tested
  it('passes the start-up check on each repository, and its permissions answer for the state branch', async () => {
    const { fetch, calls } = appApi()
    const outcomes = await examine(loreRepository(), appEnv('web'), fetch)
    expect(app(outcomes).state).toBe('pass')
    expect(push(outcomes).state).toBe('pass')
    expect(calls).toContain('GET /repos/acme/web/installation')
    expect(calls).toContain('GET /repos/acme/lore/installation')
    // Minting a token is the one request that is not a read.
    expect(calls.filter((c) => !c.startsWith('GET '))).toEqual(['POST /app/installations/7/access_tokens'])
    expect(renderOutcomes(outcomes)).not.toContain('ghs_secret')
  })

  // @scenario setup-check: A role's App lacks an installation
  // @scenario setup-check: An App check that stops before reading permissions
  it('is a finding where it is not installed, with the state branch unchecked', async () => {
    const missing = appApi({ '/repos/acme/lore/installation': [404, {}] })
    const outcomes = await examine(loreRepository(), appEnv('web'), missing.fetch)
    expect(app(outcomes)).toMatchObject({ state: 'finding', fix: { by: 'host', what: expect.stringContaining('roles/web.yaml') }, says: expect.stringMatching(/"web" is not installed.*acme\/lore/) })
    expect(renderOutcomes(outcomes)).not.toContain('Nothing on GitHub was checked')
    expect(push(outcomes).state).toBe('unchecked')
  })

  // @scenario setup-check: A role's App lacks a permission
  it('is a finding naming the role, the account and the permission', async () => {
    const outcomes = await examine(loreRepository(), appEnv('web'), appApi({}, { ...WRITES, issues: 'read' }).fetch)
    expect(app(outcomes)).toMatchObject({ state: 'finding', says: expect.stringMatching(/"web"'s installation on acme lacks Issues write/) })
    expect(app(outcomes).says).not.toMatch(/state branch/)
    expect(push(outcomes).state).toBe('pass')
  })

  // @scenario setup-check: A role's App cannot push to the state branch
  it('says once that a missing Contents write also keeps the role off the state branch', async () => {
    const outcomes = await examine(loreRepository(), appEnv('web'), appApi({}, { ...WRITES, contents: 'read' }).fetch)
    expect(app(outcomes)).toMatchObject({ state: 'finding', says: expect.stringMatching(/Contents write.*cannot write the state branch/) })
    expect(outcomes.filter((o) => o.subject.includes('writing the state branch'))).toEqual([])
  })

  // @scenario setup-check: A role whose App key is not available
  it.each<[string, () => NodeJS.ProcessEnv]>([
    ['the environment names no App', () => ({})],
    ["the environment holds another role's App", () => appEnv('docs')],
    [
      'this user may not read the key file',
      () => {
        const env = appEnv('web')
        chmodSync(env['GITHUB_APP_PRIVATE_KEY_FILE']!, 0)
        return env
      },
    ],
  ])('is unchecked, saying how to check it, where %s', async (_, env) => {
    const { fetch, calls } = appApi()
    const outcomes = await examine(loreRepository(), env(), fetch)
    expect(app(outcomes)).toMatchObject({ state: 'unchecked', says: expect.stringMatching(/host that serves the role.*igor serve.*environment file/) })
    expect(push(outcomes).state).toBe('unchecked')
    expect(findings(outcomes)).toEqual([])
    expect(calls).toEqual([])
  })

  // @scenario setup-check: A credential that cannot push is not a finding
  it('is not judged by the token of a CI job', async () => {
    const outcomes = await examine(loreRepository(), { GITHUB_TOKEN: 'ghs_ci', GH_TOKEN: 'ghs_ci' })
    expect(push(outcomes).state).toBe('unchecked')
    expect(findings(outcomes)).toEqual([])
  })

  // @scenario setup-check: A role's App credentials are set up wrongly
  it.each<[string, Record<string, string>, RegExp]>([
    ['no App ID', { GITHUB_APP_ID: '' }, /GITHUB_APP_ID/],
    ['no key', { GITHUB_APP_PRIVATE_KEY_FILE: '' }, /GITHUB_APP_PRIVATE_KEY_FILE or GITHUB_APP_PRIVATE_KEY/],
    ['a key file that does not exist', { GITHUB_APP_PRIVATE_KEY_FILE: '/nonexistent/k.pem' }, /\/nonexistent\/k\.pem.*GITHUB_APP_PRIVATE_KEY_FILE/],
    ['a key and a key file', { GITHUB_APP_PRIVATE_KEY: 'x' }, /both GITHUB_APP_PRIVATE_KEY_FILE and GITHUB_APP_PRIVATE_KEY/],
    ['a key that cannot sign', { GITHUB_APP_PRIVATE_KEY_FILE: '', GITHUB_APP_PRIVATE_KEY: 'x' }, /cannot sign/],
  ])('is a finding where the environment names the role and holds %s', async (_, over, names) => {
    const outcomes = await examine(loreRepository(), appEnv('web', over))
    expect(app(outcomes)).toMatchObject({ state: 'finding', fix: { by: 'edit' }, says: expect.stringMatching(names) })
    expect(app(outcomes).says).toContain('"web"')
    expect(renderOutcomes(outcomes)).toContain('Nothing on GitHub was checked')
  })

  it.each([
    ['as it is', '-----BEGIN RSA PRIVATE KEY-----\nMIIS3CRET\n'],
    ['in base64, on one line', `S3CRET${'x'.repeat(1600)}`],
  ])('never prints a key that was put where its path belongs, %s', async (_, key) => {
    const outcomes = await examine(loreRepository(), appEnv('web', { GITHUB_APP_PRIVATE_KEY_FILE: key }))
    expect(app(outcomes)).toMatchObject({ state: 'finding', fix: { by: 'edit' }, says: expect.stringContaining('GITHUB_APP_PRIVATE_KEY_FILE') })
    expect(renderOutcomes(outcomes)).not.toContain('S3CRET')
  })

  it.each([
    [401, 'A JSON web token could not be decoded'],
    [404, 'Integration not found'],
    [400, 'Bad request'],
  ])('is a finding about the environment where GitHub knows no such App ID and key (%i)', async (status, message) => {
    const outcomes = await examine(loreRepository(), appEnv('web'), appApi({ '/app': [status, { message }] }).fetch)
    expect(app(outcomes)).toMatchObject({ state: 'finding', fix: { by: 'edit' }, says: expect.stringContaining(message) })
    expect(renderOutcomes(outcomes)).not.toContain('Nothing on GitHub was checked')
  })

  it('is a finding about the role where its repositories are on two accounts', async () => {
    const two = appApi({ '/repos/acme/web/installation': [200, { id: 8, account: { login: 'other' } }] })
    const outcomes = await examine(loreRepository(), appEnv('web'), two.fetch)
    expect(app(outcomes)).toMatchObject({ state: 'finding', fix: { by: 'edit', what: expect.stringContaining('roles/web.yaml') } })
  })

  // @scenario setup-check: The code host does not answer a check
  it.each<[string, Parameters<typeof appApi>[0]]>([
    ['a server error', { '/app': [502, {}] }],
    ['a rate limit', { '/app/installations/7/access_tokens': [429, { message: 'slow down' }] }],
    ['a rate limit sent as 403', { '/repos/acme/web/installation': [403, { message: 'no' }, { 'x-ratelimit-remaining': '0' }] }],
    ['a secondary rate limit', { '/app': [403, { message: 'You have exceeded a secondary rate limit' }] }],
    ['an outage where it asks whether the App is installed', { '/repos/acme/web/installation': [404, {}], '/users/acme/installation': [503, {}] }],
  ])('is unchecked on %s', async (_, over) => {
    const outcomes = await examine(loreRepository(), appEnv('web'), appApi(over).fetch)
    expect(app(outcomes).state).toBe('unchecked')
    expect(findings(outcomes)).toEqual([])
  })

  it('is unchecked where GitHub cannot be reached', async () => {
    const outcomes = await examine(loreRepository(), appEnv('web'), async () => Promise.reject(new Error('ENOTFOUND')))
    expect(app(outcomes)).toMatchObject({ state: 'unchecked', says: expect.stringContaining('ENOTFOUND') })
  })

  it('is a finding where GitHub refuses the App with a 403 that is no rate limit', async () => {
    const suspended = appApi({ '/app/installations/7/access_tokens': [403, { message: 'This installation has been suspended' }] })
    expect(app(await examine(loreRepository(), appEnv('web'), suspended.fetch)).state).toBe('finding')
  })

  // @scenario setup-check: A warning from the start-up check is not a finding
  it('shows a missing Workflows write beside the pass', async () => {
    const { workflows: _, ...without } = WRITES
    const outcomes = await examine(loreRepository(), appEnv('web'), appApi({}, without).fetch)
    expect(app(outcomes)).toMatchObject({ state: 'pass', notes: [expect.stringMatching(/Workflows write/)] })
    expect(foundWrong(outcomes)).toBe(false)
    expect(renderOutcomes(outcomes)).toMatch(/note: .*Workflows write/)
  })

  // @scenario setup-check: A role that claims only on Linear
  it('is checked for a role that claims only on Linear', async () => {
    const { fetch, calls } = appApi()
    const dir = loreRepository({ 'roles/web.yaml': 'sources: [{tracker: linear, repo: acme/web, query: q}]\n' })
    expect(app(await examine(dir, appEnv('web'), fetch)).state).toBe('pass')
    expect(calls).toContain('GET /repos/acme/web/installation')
    expect(calls).toContain('GET /repos/acme/lore/installation')
  })
})

describe('the report', () => {
  const pass: Outcome = { state: 'pass', subject: 'a', says: 'fine', readsHost: true }
  const unchecked: Outcome = { state: 'unchecked', subject: 'b', says: 'no login', readsHost: true }
  const finding: Outcome = { state: 'finding', subject: 'c', says: 'wrong', fix: { by: 'host', what: 'set x' } }

  // @scenario setup-check: A clean setup says what it checked
  it('names what was checked where all of it passed', () => {
    const text = renderOutcomes([pass])
    expect(text).toMatch(/^ok +a: fine$/m)
    expect(text).toMatch(/Nothing was found wrong in what was checked\.$/m)
  })

  // @scenario setup-check: Unchecked is not passing
  it('labels each state differently and counts them apart', () => {
    const text = renderOutcomes([pass, unchecked, finding])
    expect(text).toMatch(/^unchecked +b: no login$/m)
    expect(text).toMatch(/^FINDING +c: wrong$/m)
    expect(text).toContain('1 found wrong, 1 not checked, 1 passed.')
  })

  it('says who performs each remedy', () => {
    expect(renderOutcomes([finding])).toMatch(/fix \(yours to change on GitHub; no Igor command does it\): set x/)
    expect(renderOutcomes([{ ...finding, fix: { by: 'command', what: 'x' } }])).toMatch(/fix \(run this command\): x/)
    expect(renderOutcomes([{ ...finding, fix: { by: 'edit', what: 'x' } }])).toMatch(/fix \(yours to edit\): x/)
  })

  // @scenario setup-check: A file name cannot inject a workflow command
  // @scenario setup-check: The older command form cannot be injected either
  it('holds no workflow command, whatever the repository calls its files', async () => {
    const outcomes = await examine(
      loreRepository({
        'roles/::add-mask::x.yaml': '{}\n',
        'roles/##[warning]x.yaml': 'nonsense: 1\n',
        'roles/a\r::error::b.yaml': '{}\n',
        'roles/#\u200b#[error]c.yaml': '{}\n',
      }),
    )
    const text = renderOutcomes([
      ...outcomes,
      { state: 'pass', subject: '', says: '', notes: ['\u2028::error::x', '#\u0007#[group]x'] },
    ])
    expect(text).toContain('add-mask')
    expect(text.match(/note: /g)).toHaveLength(2)
    expect(text).toContain('warning]x')
    for (const line of text.split(/[\n\r\u0085\u2028\u2029]/)) {
      expect(line.trim().startsWith('::'), line).toBe(false)
      expect(line).not.toContain('##[')
    }
  })
})

describe('a run with a login and an App key', () => {
  const ROLE = ['role web, GitHub App', 'role web, writing the state branch']

  // @scenario setup-check: The credential and the App keys
  it('reads the settings through `gh` and the App with its own key, and writes nothing', async () => {
    const dir = loreRepository()
    const gh = fakeGh(repository())
    vi.stubEnv('PATH', `${gh.bin}${delimiter}${process.env['PATH']}`)
    const before = snapshot(dir)
    const { fetch, calls } = appApi()
    const outcomes = await examine(dir, appEnv('web'), fetch)

    expect(outcomes.filter((o) => o.state !== 'pass').map((o) => o.subject)).toEqual(['seat tokens'])
    expect(snapshot(dir)).toEqual(before)
    expect(gh.calls().length).toBeGreaterThan(8)
    for (const call of gh.calls()) {
      expect(call).toMatch(/^api (repos\/acme\/lore\b|orgs\/)\S*( --jq \S+)?( --paginate --slurp)?$/)
      expect(call).not.toMatch(/installation/)
    }
    expect(calls.filter((c) => !c.startsWith('GET '))).toEqual(['POST /app/installations/7/access_tokens'])
    expect(calls.every((c) => /\/(app|users|installation)\b/.test(c))).toBe(true)
  })

  it('leaves the repository unchecked and the App checked where only the key is there', async () => {
    const outcomes = await examine(loreRepository(), appEnv('web'))
    for (const subject of ROLE) expect(about(outcomes, subject).state).toBe('pass')
    expect(about(outcomes, 'state branch').state).toBe('unchecked')
    expect(renderOutcomes(outcomes)).not.toContain('Nothing on GitHub was checked')
  })
})

describe('the command', () => {
  const run = async (args: string[], env: Record<string, string> = {}) => {
    const cli = join(import.meta.dirname, '..', 'src', 'cli.ts')
    try {
      const { stdout, stderr } = await promisify(execFile)(process.execPath, ['--import', 'tsx', cli, ...args], {
        env: { PATH: process.env['PATH'] ?? '', HOME: '/nonexistent', ...env },
      })
      return { code: 0, stdout, stderr }
    } catch (error) {
      return error as { code: number; stdout: string; stderr: string }
    }
  }

  // @scenario setup-check: Everything checked passes
  // @scenario setup-check: Nothing on the code host could be checked
  // @scenario setup-check: No credential at all
  it('exits zero where it found nothing wrong, says what it skipped, and changes no file', async () => {
    const dir = loreRepository()
    const before = snapshot(dir)
    const { code, stdout } = await run(['-c', join(dir, 'igor.config.yaml'), 'doctor'])
    expect(code, stdout).toBe(0)
    expect(stdout).toMatch(/^ok +role web, sources/m)
    expect(stdout).toMatch(/^unchecked +role web, GitHub App/m)
    expect(stdout).toContain('Nothing on GitHub was checked')
    expect(snapshot(dir)).toEqual(before)
  })

  it('prints no workflow command from a warning about a file either', async () => {
    const dir = loreRepository({ 'roles/web.yaml': 'sources: [{tracker: github, repo: acme/web, query: q}]\n::add-mask::x: !t y\n"##[warning]x": !t y\n' })
    const { stdout, stderr } = await run(['-c', join(dir, 'igor.config.yaml'), 'doctor'])
    expect(stderr).toContain('add-mask')
    for (const line of `${stdout}\n${stderr}`.split('\n')) {
      expect(line.trim().startsWith('::'), line).toBe(false)
      expect(line).not.toContain('##[')
    }
  })

  // @scenario setup-check: Something is wrong
  it('exits non-zero on a finding', async () => {
    const dir = loreRepository({ 'roles/web.yaml': '{}\n' })
    expect((await run(['-c', join(dir, 'igor.config.yaml'), 'doctor'])).code).toBe(1)
  })

  it.each<[string, Record<string, Answer>, number, RegExp]>([
    ['zero where the repository is set up', {}, 0, /^ok +direct pushes to the default branch/m],
    ['zero where one setting cannot be read', { [`${REPO}/actions/permissions`]: { status: 403, message: 'no' } }, 0, /^unchecked +GitHub Actions/m],
    ['non-zero where a setting is wrong', { [`${REPO}/actions/permissions`]: { json: { enabled: false } } }, 1, /^FINDING +GitHub Actions/m],
  ])('exits %s on GitHub', async (_, over, code, line) => {
    const { bin } = fakeGh(repository(over))
    const result = await run(['-c', join(loreRepository(), 'igor.config.yaml'), 'doctor'], { PATH: `${bin}${delimiter}${process.env['PATH']}` })
    expect(result.stdout).toMatch(line)
    expect(result.code).toBe(code)
    expect(result.stdout).not.toContain('Nothing on GitHub was checked')
  })

  // @scenario setup-check: No repair option exists
  it('accepts no option or argument that asks for a repair', async () => {
    const dir = loreRepository({ 'roles/web.yaml': '{}\n' })
    const before = snapshot(dir)
    for (const asked of ['--fix', '--repair', 'fix']) {
      const { code, stdout } = await run(['-c', join(dir, 'igor.config.yaml'), 'doctor', asked])
      expect(code, asked).not.toBe(0)
      expect(stdout, asked).toBe('')
    }
    expect(snapshot(dir)).toEqual(before)
  })
})
