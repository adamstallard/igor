import { describe, expect, it, vi } from 'vitest'
import { foundWrong, type Outcome } from '../src/check.js'
import { checkRepository } from '../src/repository-checks.js'
import {
  ACTIONS,
  ADMIN,
  DEPLOY_KEYS,
  NO_ACCESS,
  ORG_ADMIN,
  people,
  pullRequest,
  RECONCILE,
  REPO,
  repository,
  environments,
  POLICIES,
  policies,
  SECRETS,
  text,
  tree,
  WORKFLOW,
  type Answer,
} from './support/fake-gh.js'
import { loreRepository } from './support/lore-repository.js'

/**
 * This mock answers each `gh` call of the checks without starting a process. A fake `gh` on PATH
 * starts several for every call, and this file makes hundreds of calls, which is enough load to fail
 * the timing tests that run beside it. `doctor.test.ts` covers the real `src/gh.js`, with such a fake.
 */
const github = vi.hoisted(() => ({ answers: {} as Record<string, unknown>, calls: [] as string[], failure: undefined as string | undefined }))
vi.mock('../src/gh.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/gh.js')>()
  const gh = async (args: readonly string[]): Promise<unknown> => {
    github.calls.push(args.join(' '))
    if (github.failure !== undefined) throw new actual.GhError(github.failure)
    const answer = (github.answers[args[1] ?? ''] ?? { status: 404, message: 'Not Found' }) as Answer
    if ('json' in answer) return JSON.parse(JSON.stringify(answer.json))
    throw new actual.GhError(`gh ${args.slice(0, 2).join(' ')} failed: gh: ${answer.message} (HTTP ${answer.status})`, answer.status)
  }
  return { ...actual, gh, ghPaginated: gh }
})

const destination = loreRepository()

const rules = (list: unknown[], bypass_actors?: unknown[]): Record<string, Answer> => ({
  [`${REPO}/rules/branches/main?per_page=100`]: { json: list },
  [`${REPO}/rulesets/1`]: { json: { name: 'main', bypass_actors } },
})
const classic = (protection: Answer): Record<string, Answer> => ({
  [`${REPO}/rules/branches/main?per_page=100`]: { json: [] },
  [`${REPO}/branches/main`]: { json: { protected: true, protection: { enabled: true } } },
  [`${REPO}/branches/main/protection`]: protection,
})

/** With `failure`, every call fails with that text and no status, as where there is no login. */
async function check(over: Record<string, Answer> = {}, failure?: string): Promise<Outcome[]> {
  github.answers = repository(over)
  github.calls = []
  github.failure = failure
  const outcomes = await checkRepository('acme/lore', destination)
  expect(github.calls.length).toBeGreaterThan(0)
  for (const call of github.calls) expect(call).not.toMatch(/--method|-X|--input|-f |-F |--field|--raw-field|graphql/)
  return outcomes
}

const findings = (outcomes: readonly Outcome[]) => outcomes.filter((o) => o.state === 'finding')
function about(outcomes: readonly Outcome[], subject: string): Outcome {
  const found = outcomes.filter((o) => o.subject === subject)
  expect(found, subject).toHaveLength(1)
  return found[0]!
}
const DIRECT = 'direct pushes to the default branch'
const APPROVALS = 'required approvals'
const OWNERS = "code owners' review"
const RECONCILES = 'reconciliation workflow'
const PUSHES = 'reconciliation workflow, pushing'
const KEY = 'reconciliation workflow, deploy key'

describe('a repository set up to work', () => {
  it('passes every check', async () => {
    const outcomes = await check()
    expect(outcomes.filter((o) => o.state !== 'pass')).toEqual([])
    expect(outcomes).toHaveLength(9)
    expect(outcomes.flatMap((o) => (o.state === 'pass' ? (o.notes ?? []) : []))).toEqual([
      'may bypass ruleset "main" (https://github.com/acme/lore/rules/1): deploy keys',
    ])
  })
})

describe('direct pushes', () => {
  // @scenario setup-check: Direct pushes to the default branch are possible
  // @scenario setup-check: A finding is not corrected
  it('are a finding where nothing requires a pull request, and the setting is left alone', async () => {
    const outcomes = await check({
      ...rules([{ type: 'deletion', ruleset_id: 1 }]),
      [`${REPO}/branches/main`]: { json: { protected: true, protection: { enabled: false } } },
    })
    expect(about(outcomes, DIRECT)).toMatchObject({
      state: 'finding',
      says: expect.stringContaining('An entry committed directly stays provisional and never fires'),
      fix: { by: 'host' },
    })
    expect(about(outcomes, PUSHES).state).toBe('pass')
  })

  // @scenario setup-check: GitHub offers the repository no protection
  it('are a finding where GitHub offers a private repository no protection, with its reason', async () => {
    const outcomes = await check({
      [`${REPO}/rules/branches/main?per_page=100`]: { status: 403, message: 'Upgrade to GitHub Pro' },
      [`${REPO}/branches/main`]: { json: { protected: false, protection: { enabled: false } } },
    })
    expect(about(outcomes, DIRECT).says).not.toMatch(/credential/)
    expect(about(outcomes, DIRECT)).toMatchObject({
      state: 'finding',
      says: expect.stringContaining('Upgrade to GitHub Pro'),
      fix: {
        what: expect.stringMatching(/^move its account to a plan .*, or make the repository public, which shows everything in it to everyone, all its lore included\. Then require/),
      },
    })
  })

  it('are a finding that blames no plan where GitHub only failed to answer for the rules', async () => {
    const outcomes = await check({
      [`${REPO}/rules/branches/main?per_page=100`]: { status: 502, message: 'Bad Gateway' },
      [`${REPO}/branches/main`]: { json: { protected: false, protection: { enabled: false } } },
    })
    const direct = about(outcomes, DIRECT)
    expect(direct).toMatchObject({ state: 'finding', fix: { what: expect.stringMatching(/^require a pull request/) } })
    expect(direct.says).not.toMatch(/Bad Gateway|offer/)
  })

  // @scenario setup-check: Administrators can push past the pull-request rule
  it.each<[string, Record<string, Answer>]>([
    ['the administrator role is on the bypass list', rules([pullRequest()], [ACTIONS, ADMIN])],
    ['organization administrators are on it', rules([pullRequest()], [ACTIONS, ORG_ADMIN])],
    ['`enforce_admins` is off', classic({ json: { enforce_admins: { enabled: false }, required_pull_request_reviews: {} } })],
  ])('are a finding where %s', async (_, over) => {
    const direct = about(await check(over), DIRECT)
    expect(direct).toMatchObject({ state: 'finding', says: expect.stringContaining('an administrator can push straight to main') })
  })

  it('have a remedy that leaves every repository role off the new ruleset', async () => {
    expect(about(await check(rules([])), DIRECT)).toMatchObject({
      fix: { what: expect.stringContaining('holds deploy keys and no administrator or other repository role') },
    })
  })

  // @scenario setup-check: Administrators can push past the pull-request rule
  it('are a finding where the maintain role may bypass the rule, since that lets administrators past too', async () => {
    const over = rules([pullRequest()], [{ ...ADMIN, actor_id: 2 }])
    expect(about(await check(over), DIRECT)).toMatchObject({
      state: 'finding',
      says: expect.stringMatching(/^an administrator can push straight to main, .*Also may bypass ruleset "main": the maintain role$/),
      fix: { what: expect.stringMatching(/^take the maintain role off the bypass list of ruleset "main"/) },
    })
  })

  // @scenario setup-check: Everyone with write access can push past the rule
  it('are a finding where the write role may bypass the rule on a push, and not where another rule stops it', async () => {
    const writers = { ...ADMIN, actor_id: 4 }
    const direct = about(await check(rules([pullRequest()], [ACTIONS, writers])), DIRECT)
    expect(direct).toMatchObject({
      state: 'finding',
      says: expect.stringMatching(/^everyone with write access can push straight to main, past ruleset "main"\. Also may bypass ruleset "main": GitHub Actions$/),
      fix: {
        by: 'host',
        what: 'take the write role off the bypass list of ruleset "main" at https://github.com/acme/lore/settings/rules',
      },
    })
    for (const actors of [[{ ...writers, bypass_mode: 'pull_request' }]]) {
      expect(about(await check(rules([pullRequest()], actors)), DIRECT).state).toBe('pass')
    }
    const second = (...bypass_actors: unknown[]) => ({
      ...rules([pullRequest(), pullRequest({}, 2)], [writers]),
      [`${REPO}/rulesets/2`]: { json: { name: 'two', bypass_actors } },
    })
    expect(about(await check(second()), DIRECT)).toMatchObject({ state: 'pass', notes: [expect.stringMatching(/: the write role$/)] })
    // An administrator has write access too, so the write role's bypass of the first ruleset covers them.
    expect(about(await check(second(ADMIN)), DIRECT)).toMatchObject({
      state: 'finding',
      says: expect.stringMatching(/^an administrator can push straight to main/),
      fix: {
        what:
          'take the write role off the bypass list of ruleset "main" at https://github.com/acme/lore/settings/rules, or ' +
          'take the administrator role off the bypass list of ruleset "two" at https://github.com/acme/lore/settings/rules',
      },
    })
  })

  it('are not said to be open to everyone with write access where another protection limits who pushes', async () => {
    const writers = { ...ADMIN, actor_id: 4 }
    for (const over of [
      { ...rules([pullRequest(), { type: 'update', ruleset_id: 2 }], [writers]), [`${REPO}/rulesets/2`]: { json: { name: 'two', bypass_actors: [ADMIN] } } },
      { ...classic({ json: { enforce_admins: { enabled: false }, restrictions: { users: [{ login: 'ann' }] } } }), ...rules([pullRequest()], [writers]) },
    ]) {
      expect(about(await check(over), DIRECT)).toMatchObject({ state: 'finding', says: expect.stringMatching(/^an administrator can push/) })
    }
  })

  it('are prevented, or unchecked, where another protection refuses every push that may not bypass it', async () => {
    const writers = { ...ADMIN, actor_id: 4 }
    const second = (bypass_actors?: unknown[]) => ({
      ...rules([pullRequest(), { type: 'update', ruleset_id: 2 }], [writers]),
      [`${REPO}/rulesets/2`]: { json: { name: 'two', bypass_actors } },
    })
    expect(about(await check(second([ACTIONS, { ...writers, bypass_mode: 'pull_request' }])), DIRECT).state).toBe('pass')
    expect(about(await check(second()), DIRECT).state).toBe('unchecked')
    const locked = { ...classic({ json: { enforce_admins: { enabled: true }, lock_branch: { enabled: true } } }), ...rules([pullRequest()], [writers]) }
    expect(about(await check(locked), DIRECT).state).toBe('pass')
    // A rule that requires signatures does not close the branch: a signed commit gets past it.
    const signed = {
      ...rules([pullRequest(), { type: 'required_signatures', ruleset_id: 2 }], [writers]),
      [`${REPO}/rulesets/2`]: { json: { name: 'two', bypass_actors: [] } },
    }
    expect(about(await check(signed), DIRECT).state).toBe('finding')
  })

  it('are prevented by a merge queue, which takes only pull requests', async () => {
    const queued = (own: unknown[]) => ({
      ...rules([pullRequest(), { type: 'merge_queue', ruleset_id: 2 }], [ADMIN]),
      [`${REPO}/rulesets/2`]: { json: { name: 'two', bypass_actors: own } },
    })
    expect(about(await check(queued([ACTIONS])), DIRECT).state).toBe('pass')
    expect(about(await check(queued([ADMIN])), DIRECT).state).toBe('finding')
    expect(about(await check(rules([{ type: 'merge_queue', ruleset_id: 1 }], [ACTIONS])), DIRECT).state).toBe('pass')
  })

  it('have a remedy that leaves somebody able to merge', async () => {
    const settings = 'https://github.com/acme/lore/settings/rules'
    const apart = {
      ...rules([pullRequest(), { type: 'update', ruleset_id: 2 }], [ACTIONS, ADMIN]),
      [`${REPO}/rulesets/2`]: { json: { name: 'two', bypass_actors: [ACTIONS, ADMIN] } },
    }
    expect(about(await check(apart), DIRECT)).toMatchObject({
      fix: { what: `take the administrator role off the bypass list of ruleset "main" at ${settings}` },
    })
    expect(about(await check(rules([pullRequest(), { type: 'update', ruleset_id: 1 }], [ACTIONS, ADMIN])), DIRECT)).toMatchObject({
      fix: { what: `let the administrator role bypass ruleset "main" for pull requests only, in its bypass list at ${settings}` },
    })
  })

  it('name the setting of classic protection that lets administrators past', async () => {
    const over = {
      ...classic({ json: { enforce_admins: { enabled: false }, required_pull_request_reviews: {} } }),
      ...rules([pullRequest()], [ORG_ADMIN, { ...ADMIN, actor_id: 4 }]),
    }
    expect(about(await check(over), DIRECT)).toMatchObject({
      state: 'finding',
      fix: {
        what: expect.stringMatching(
          /^take organization administrators and the write role off the bypass list of ruleset "main" at \S+rules, or turn on "Do not allow bypassing the above settings" in classic branch protection at \S+branches$/,
        ),
      },
    })
  })

  // @scenario setup-check: A bypass that covers only pull requests
  it('are prevented where administrators may bypass the rule only through a pull request', async () => {
    const over = rules([pullRequest()], [{ ...ADMIN, bypass_mode: 'pull_request' }])
    expect(about(await check(over), DIRECT)).toMatchObject({ state: 'pass', notes: [] })
  })

  it.each<[string, Record<string, Answer>]>([
    ['`enforce_admins` is on', classic({ json: { enforce_admins: { enabled: true }, required_pull_request_reviews: {} } })],
    [
      'a second ruleset that administrators may not bypass requires one too',
      {
        ...rules([pullRequest(), pullRequest({}, 2)], [ADMIN]),
        [`${REPO}/rulesets/2`]: { json: { name: 'two', bypass_actors: [] } },
      },
    ],
  ])('are prevented where %s', async (_, over) => {
    expect(about(await check(over), DIRECT)).toMatchObject({ state: 'pass', notes: [] })
  })

  // @scenario setup-check: A custom repository role can push past the pull-request rule
  it('are unchecked where a custom role may bypass the rule, unless the answer is known without it', async () => {
    const custom = { ...ADMIN, actor_id: 9 }
    expect(about(await check(rules([pullRequest()], [custom])), DIRECT)).toMatchObject({
      state: 'unchecked',
      says: expect.stringMatching(/ruleset "main" lets custom role 9 bypass it, and whether that covers administrators is not known/),
    })
    expect(about(await check(rules([pullRequest()], [custom, ADMIN])), DIRECT).state).toBe('finding')
    const second = { [`${REPO}/rulesets/2`]: { json: { name: 'two', bypass_actors: [] } } }
    expect(about(await check({ ...rules([pullRequest(), pullRequest({}, 2)], [custom]), ...second }), DIRECT).state).toBe('pass')
  })

  // @scenario setup-check: A branch closed to direct pushes needs no pull-request rule
  // @scenario setup-check: Direct pushes to the default branch are possible
  it('are prevented by a rule that refuses every push by a person, with no pull-request rule', async () => {
    const closed = (bypass?: unknown[]) => rules([{ type: 'update', ruleset_id: 1 }], bypass)
    for (const over of [
      closed([]),
      closed([DEPLOY_KEYS, { ...ADMIN, bypass_mode: 'pull_request' }]),
      classic({ json: { enforce_admins: { enabled: true }, lock_branch: { enabled: true } } }),
    ]) {
      expect(about(await check(over), DIRECT)).toMatchObject({ state: 'pass', says: 'main refuses every direct push by a person' })
    }
    for (const over of [
      closed([ADMIN]),
      closed([{ actor_id: 71, actor_type: 'Team', bypass_mode: 'always' }]),
      classic({ json: { enforce_admins: { enabled: false }, lock_branch: { enabled: true } } }),
    ]) {
      expect(about(await check(over), DIRECT)).toMatchObject({ state: 'finding', says: expect.stringMatching(/^main accepts a push without a pull request/) })
    }
    expect(about(await check(closed()), DIRECT).state).toBe('unchecked')
  })

  // @scenario setup-check: Another account can push past the pull-request rule
  it('name each other account that may bypass the rule, with no finding', async () => {
    const outcomes = await check(
      rules(
        [pullRequest()],
        [
          ACTIONS,
          { actor_id: 71, actor_type: 'Team', bypass_mode: 'always' },
          { actor_id: 72, actor_type: 'User', bypass_mode: 'always' },
          { actor_id: null, actor_type: 'DeployKey', bypass_mode: 'always' },
          { actor_id: 73, actor_type: 'Integration', bypass_mode: 'always' },
        ],
      ),
    )
    expect(about(outcomes, DIRECT)).toMatchObject({
      state: 'pass',
      notes: [expect.stringMatching(/GitHub Actions, team 71, person 72, deploy keys, App 73/)],
    })
    const allowances = { users: [{ login: 'ann' }], teams: [{ slug: 'leads' }], apps: [{ slug: 'github-actions' }] }
    const named = await check({
      ...classic({ json: { enforce_admins: { enabled: true }, required_pull_request_reviews: { bypass_pull_request_allowances: allowances } } }),
      [SECRETS]: { json: { secrets: [] } },
    })
    expect(about(named, DIRECT)).toMatchObject({ state: 'pass', notes: [expect.stringMatching(/person ann, team leads, App github-actions/)] })
    expect(about(named, PUSHES).state).toBe('pass')
  })

  // @scenario setup-check: A credential that may not read a setting
  it.each<[string, Record<string, Answer>]>([
    ['the ruleset comes without its bypass list', rules([pullRequest()])],
    ['the ruleset may not be read', { [`${REPO}/rulesets/1`]: NO_ACCESS }],
    ['classic protection may not be read', classic(NO_ACCESS)],
    ['classic protection answers as if it were not there', classic({ status: 404, message: 'Not Found' })],
  ])('are unchecked where %s, naming the permission, and the other checks still run', async (_, over) => {
    const outcomes = await check(over)
    for (const subject of [DIRECT, PUSHES]) {
      expect(about(outcomes, subject)).toMatchObject({ state: 'unchecked', says: expect.stringContaining('administrative access') })
    }
    expect(about(outcomes, RECONCILES).state).toBe('pass')
    expect(about(outcomes, 'state branch').state).toBe('pass')
    expect(foundWrong(outcomes)).toBe(false)
  })
})

describe('required approvals', () => {
  const requiring = (n: number, codeOwners = false) =>
    rules([pullRequest({ required_approving_review_count: n, require_code_owner_review: codeOwners })], [DEPLOY_KEYS])
  const ACCESS = (team: string) => `orgs/acme/teams/${team}/repos/acme/lore`
  const WRITERS = `${REPO}/collaborators?permission=push&per_page=100`

  // @scenario setup-check: Approvals are required
  it('are a finding where too few people could give them, an App not among them', async () => {
    for (const over of [
      { ...requiring(1), [WRITERS]: people('ann') },
      requiring(2),
      classic({ json: { enforce_admins: { enabled: true }, required_pull_request_reviews: { required_approving_review_count: 2 } } }),
    ]) {
      expect(about(await check(over), APPROVALS)).toMatchObject({
        state: 'finding',
        says: expect.stringContaining('No account may approve its own pull request'),
      })
    }
  })

  it('pass where none is required, whoever has write access', async () => {
    expect(about(await check({ [WRITERS]: people() }), APPROVALS).state).toBe('pass')
  })

  // @scenario setup-check: Approvals are required where somebody else can give one
  it('pass where enough people could, saying what that blocks', async () => {
    expect(about(await check(requiring(1)), APPROVALS)).toMatchObject({ state: 'pass', says: expect.stringContaining('blocks self-merge') })
  })

  // @scenario setup-check: Approvals that cannot be graded
  it('are unchecked where the people who could give them cannot be read', async () => {
    const outcomes = await check({ ...requiring(1, true), [WRITERS]: { status: 403, message: 'Must have push access' } })
    for (const subject of [APPROVALS, OWNERS]) {
      expect(about(outcomes, subject)).toMatchObject({ state: 'unchecked', says: expect.stringContaining('Must have push access') })
    }
  })

  const owned = (codeowners: string, ...paths: string[]): Record<string, Answer> => ({
    ...requiring(0, true),
    [`${REPO}/git/trees/main?recursive=1`]: tree(WORKFLOW, '.github/CODEOWNERS', ...paths),
    [`${REPO}/contents/.github/CODEOWNERS?ref=main`]: text(codeowners),
  })

  // @scenario setup-check: A path with only one code owner who can approve
  it('from code owners are a finding for a path only one of them could approve', async () => {
    const outcomes = await check(owned('* @ann @bob\n/entries/ @ann @gone\n', 'entries/a.md', 'README.md'))
    expect(about(outcomes, OWNERS)).toMatchObject({
      state: 'finding',
      says: expect.stringMatching(/line 2, which governs entries\/a\.md: ann is the only owner.*can merge only past that rule, by a bypass/),
      fix: { by: 'edit' },
    })
  })

  // @scenario setup-check: A path with no code owner who can approve
  it('from code owners are a finding for a path none of them could approve, and not for one nobody owns', async () => {
    const outcomes = await check(owned('/entries/ @gone\n/roles/\n', 'entries/a.md', 'roles/b.yaml', 'README.md'))
    const { says } = about(outcomes, OWNERS)
    expect(findings(outcomes)).toHaveLength(1)
    expect(says).toMatch(/entries\/a\.md: no person or team it names has write access/)
    expect(says).not.toMatch(/roles|README/)
  })

  it('from a team count its members with write access, and are unchecked where they cannot be read', async () => {
    const over = { ...owned('* @acme/leads\n'), [ACCESS('leads')]: { json: { permissions: { push: true } } } }
    const team = 'orgs/acme/teams/leads/members?per_page=100'
    expect(about(await check({ ...over, [team]: { json: [{ login: 'Ann' }, { login: 'bob' }] } }), OWNERS).state).toBe('pass')
    expect(about(await check({ ...over, [team]: { json: [{ login: 'Ann' }, { login: 'eve' }] } }), OWNERS).state).toBe('finding')
    expect(about(await check(over), OWNERS)).toMatchObject({ state: 'unchecked', says: expect.stringContaining('@acme/leads') })
    expect(about(await check(owned('* ann@example.com @bob\n')), OWNERS).state).toBe('unchecked')
  })

  it('from a team count nobody where the team itself has no write access, as GitHub then asks none of them', async () => {
    const over = {
      ...owned('* @acme/readers\n'),
      'orgs/acme/teams/readers/members?per_page=100': { json: [{ login: 'ann' }, { login: 'bob' }] },
    }
    // The fake answers 404 for the team's access, which is unset here, as GitHub does for a team that has none.
    expect(about(await check(over), OWNERS).state).toBe('finding')
    const reads = { json: { permissions: { push: false } } }
    expect(about(await check({ ...over, [ACCESS('readers')]: reads }), OWNERS).state).toBe('finding')
    expect(about(await check({ ...over, [ACCESS('readers')]: NO_ACCESS }), OWNERS).state).toBe('unchecked')
  })

  it('from code owners pass where no CODEOWNERS file exists, and are unchecked where the files are not all listed', async () => {
    expect(about(await check(requiring(0, true)), OWNERS).state).toBe('pass')
    const truncated = { json: { truncated: true, tree: [] } }
    expect(about(await check({ ...requiring(0, true), [`${REPO}/git/trees/main?recursive=1`]: truncated }), OWNERS).state).toBe('unchecked')
  })
})

describe('the reconciliation workflow', () => {
  const keyless = { [SECRETS]: { json: { secrets: [] } } }
  const own = 'on: push\njobs: {a: {steps: [{uses: actions/checkout@v4, with: {token: "${{ secrets.PAT }}"}}]}}'

  // @scenario setup-check: The reconciliation workflow is absent
  // @scenario setup-check: A remedy a command performs
  it('is a finding where the default branch carries none, naming the command that writes it', async () => {
    const outcomes = await check({ [`${REPO}/git/trees/main?recursive=1`]: tree('README.md') })
    expect(about(outcomes, RECONCILES)).toMatchObject({
      state: 'finding',
      says: expect.stringMatching(/reconcile-on-merge\.yml, so promotion depends on someone running `igor reconcile` by hand/),
      fix: { by: 'command', what: expect.stringContaining('igor init --force workflow') },
    })
    for (const subject of [PUSHES, 'reconciliation workflow, enabled']) expect(about(outcomes, subject).state).toBe('unchecked')
    expect(findings(outcomes)).toHaveLength(1)
  })

  // @scenario setup-check: The reconciliation workflow never runs
  it.each<[string, string, Record<string, Answer>]>([
    ['it names another branch', RECONCILES, { [`${REPO}/contents/${WORKFLOW}?ref=main`]: text(RECONCILE.replace('main', 'trunk')) }],
    ['it is disabled', 'reconciliation workflow, enabled', { [`${REPO}/actions/workflows/reconcile-on-merge.yml`]: { json: { state: 'disabled_manually' } } }],
    ['Actions are off', 'GitHub Actions', { [`${REPO}/actions/permissions`]: { json: { enabled: false } } }],
  ])('is a finding where %s', async (_, subject, over) => {
    const outcomes = await check(over)
    expect(findings(outcomes).map((o) => o.subject)).toEqual([subject])
    expect(about(outcomes, subject).says).toContain('No merge is reconciled until that is changed')
  })

  // @scenario setup-check: The workflow's actor cannot bypass the protection
  // @scenario setup-check: A remedy only a person can perform
  // @scenario setup-check: A repository role's bypass does not let the workflow push
  // @scenario setup-check: A bypass that covers only pull requests
  it.each<[string, Record<string, Answer>]>([
    ['nobody may bypass the rule', rules([pullRequest()], [])],
    ['only administrators may', rules([pullRequest()], [ADMIN])],
    ['only the maintain role may', rules([pullRequest()], [{ ...ADMIN, actor_id: 2 }])],
    ['only the write role may', rules([pullRequest()], [{ ...ADMIN, actor_id: 4 }])],
    ['Actions may only through a pull request', rules([pullRequest()], [{ ...ACTIONS, bypass_mode: 'pull_request' }])],
    ['the rule asks for status checks', rules([{ type: 'required_status_checks', ruleset_id: 1 }], [])],
    ['classic protection limits who pushes', classic({ json: { enforce_admins: { enabled: true }, restrictions: { apps: [] } } })],
  ])('is a finding where its push is blocked and %s', async (_, over) => {
    expect(about(await check({ ...over, ...keyless }), PUSHES)).toMatchObject({
      state: 'finding',
      says: expect.stringContaining('blocked by the rule it exists to work around'),
      fix: { by: 'host', what: expect.stringContaining('bypass list') },
    })
  })

  // @scenario setup-check: The workflow pushes with a deploy key
  it('passes where its environment holds a deploy key and the bypass list lets deploy keys past', async () => {
    expect(about(await check(), PUSHES)).toMatchObject({ state: 'pass', says: expect.stringContaining('deploy key') })
  })

  // @scenario setup-check: The workflow's actor cannot bypass the protection
  // @scenario setup-check: The workflow's push needs a deploy key
  it.each<[string, Record<string, Answer>, RegExp]>([
    ['the key is not set', keyless, /^give the workflow a deploy key in a secret of its environment, as step 4 [^;]*$/],
    ['there is no environment', { [`${REPO}/environments?per_page=100`]: { json: { environments: [] } } }, /^give the workflow a deploy key in a secret of its environment, as step 4 [^;]*$/],
    ['deploy keys are not on the bypass list', rules([pullRequest()], []), /^put deploy keys on the bypass list of ruleset "main" at \S+$/],
    ['neither is done', { ...rules([pullRequest()], []), ...keyless }, /^give the workflow a deploy key.*; then put deploy keys on the bypass list/],
    [
      'the workflow takes no key',
      { [`${REPO}/contents/${WORKFLOW}?ref=main`]: text('on: push\njobs: {}\n'), ...keyless },
      /^run `igor init --force workflow`, .*; then give the workflow a deploy key[^;]*$/,
    ],
    [
      'only the workflow file is from before it took a key',
      { [`${REPO}/contents/${WORKFLOW}?ref=main`]: text('on: push\njobs: {}\n') },
      /^run `igor init --force workflow`, [^;]*$/,
    ],
    [
      'the secrets cannot be read, and no credential would get past',
      { ...rules([pullRequest()], []), [SECRETS]: NO_ACCESS },
      /^give the workflow a deploy key.*, if it has none; then put deploy keys on the bypass list/,
    ],
    [
      'a second ruleset hides its bypass list',
      {
        ...rules([pullRequest(), pullRequest({}, 2)], []),
        [`${REPO}/rulesets/2`]: { json: { name: 'org' } },
      },
      /^put deploy keys on the bypass list of ruleset "main" at \S+; then put deploy keys on the bypass list of ruleset "org" at \S+, unless they get past it already$/,
    ],
    [
      'classic protection blocks it',
      { ...classic({ json: { enforce_admins: { enabled: true }, required_pull_request_reviews: {} } }) },
      /^replace classic branch protection with a ruleset whose bypass list holds deploy keys/,
    ],
  ])('is told each step that is left where %s', async (_, over, what) => {
    expect(about(await check(over), PUSHES)).toMatchObject({ state: 'finding', fix: { by: 'host', what: expect.stringMatching(what) } })
  })

  it('is told to name its own default branch in a workflow that replaces an older one', async () => {
    const outcomes = await check({
      [REPO]: { json: { default_branch: 'trunk' } },
      [`${REPO}/rules/branches/trunk?per_page=100`]: { json: [pullRequest()] },
      [`${REPO}/branches/trunk`]: { json: { protected: true, protection: { enabled: false } } },
      [`${REPO}/git/trees/trunk?recursive=1`]: tree(WORKFLOW),
      [`${REPO}/contents/${WORKFLOW}?ref=trunk`]: text('on: {push: {branches: [trunk]}}\njobs: {}\n'),
    })
    expect(about(outcomes, PUSHES)).toMatchObject({ state: 'finding', fix: { what: expect.stringContaining('name trunk in place of main') } })
  })

  it('names only what refuses it either way where whether the key is set cannot be read', async () => {
    const outcomes = await check({
      ...rules([pullRequest(), pullRequest({}, 2)], []),
      [`${REPO}/rulesets/2`]: { json: { name: 'org', bypass_actors: [DEPLOY_KEYS] } },
      [SECRETS]: NO_ACCESS,
    })
    expect(about(outcomes, PUSHES)).toMatchObject({
      state: 'finding',
      says: expect.stringMatching(/^neither a deploy key nor GitHub Actions, one of which it pushes with, may bypass ruleset "main" \(pull_request\)\. /),
    })
  })

  it('is unchecked where whether the key is set, or whether a key gets past, cannot be read', async () => {
    const past = { enforce_admins: { enabled: false }, required_pull_request_reviews: {} }
    for (const over of [{ [SECRETS]: NO_ACCESS }, { [`${REPO}/environments?per_page=100`]: NO_ACCESS }, classic({ json: past })]) {
      expect(about(await check(over), PUSHES).state).toBe('unchecked')
    }
  })

  it('needs no key where no rule blocks its push', async () => {
    const outcomes = await check({ ...rules([{ type: 'deletion', ruleset_id: 1 }], []), ...keyless })
    expect(about(outcomes, PUSHES).state).toBe('pass')
  })

  it('is unchecked where it pushes as somebody else, or a rule is one this cannot judge', async () => {
    for (const over of [
      { ...rules([pullRequest()], [ADMIN]), [`${REPO}/contents/${WORKFLOW}?ref=main`]: text(own) },
      { ...classic({ json: { enforce_admins: { enabled: false }, lock_branch: { enabled: true } } }), [`${REPO}/contents/${WORKFLOW}?ref=main`]: text(own) },
      { ...rules([pullRequest()], [ACTIONS]), [`${REPO}/contents/${WORKFLOW}?ref=main`]: text(own) },
      rules([{ type: 'commit_message_pattern', ruleset_id: 1 }], []),
    ]) {
      expect(about(await check(over), PUSHES).state).toBe('unchecked')
    }
  })

  it.each<[string, Record<string, Answer>]>([
    ['a ruleset', rules([pullRequest()], [])],
    ['classic protection', classic({ json: { enforce_admins: { enabled: true }, required_pull_request_reviews: {} } })],
  ])('is a finding where nobody may bypass %s, whatever it pushes as', async (_, over) => {
    const outcome = about(await check({ ...over, [`${REPO}/contents/${WORKFLOW}?ref=main`]: text(own) }), PUSHES)
    expect(outcome).toMatchObject({ state: 'finding', fix: { what: expect.stringMatching(/^run `igor init --force workflow`/) } })
  })

  it.each([
    ['ignores the branch', '{push: {branches-ignore: [main]}}', /no `branches-ignore`/],
    ['gives both kinds of filter', '{push: {branches: [main], branches-ignore: [main]}}', /no `branches-ignore`/],
    ['is not valid YAML', '{push: {branches: [main]}', /correct the YAML/],
  ])('is given a remedy that fits where it %s', async (_, on, what) => {
    const outcomes = await check({ [`${REPO}/contents/${WORKFLOW}?ref=main`]: text(`on: ${on}`) })
    expect(about(outcomes, RECONCILES)).toMatchObject({ state: 'finding', fix: { what: expect.stringMatching(what) } })
  })

  it('passes with a note where only some pushes start it', async () => {
    const outcomes = await check({ [`${REPO}/contents/${WORKFLOW}?ref=main`]: text('on: {push: {paths: ["entries/**"]}}') })
    expect(about(outcomes, RECONCILES)).toMatchObject({ state: 'pass', notes: [expect.stringContaining('some merges are not reconciled')] })
  })

  it('passes where no rule stops a push, whoever it pushes as', async () => {
    const unnamed = { enforce_admins: { enabled: true }, required_status_checks: { strict: false, contexts: [], checks: [] } }
    for (const over of [rules([{ type: 'deletion', ruleset_id: 1 }], []), classic({ json: unnamed })]) {
      expect(about(await check({ ...over, [`${REPO}/contents/${WORKFLOW}?ref=main`]: text(own) }), PUSHES).state).toBe('pass')
    }
  })

  it('is told to name the default branch where that is not the one the template names', async () => {
    const outcomes = await check({
      [REPO]: { json: { default_branch: 'trunk' } },
      [`${REPO}/git/trees/trunk?recursive=1`]: tree('README.md'),
    })
    expect(about(outcomes, RECONCILES)).toMatchObject({ state: 'finding', fix: { what: expect.stringMatching(/name trunk/) } })
  })
})

describe('the environment that holds the deploy key', () => {
  const ENVIRONMENTS = `${REPO}/environments?per_page=100`

  // @scenario setup-check: The key's environment admits only the default branch
  it('passes where it admits the default branch and nothing else', async () => {
    expect(about(await check(), KEY)).toMatchObject({ state: 'pass', says: 'environment igor-reconcile admits only main' })
  })

  // @scenario setup-check: The key's environment admits more than the default branch
  // @scenario setup-check: The key's environment does not admit the default branch
  // @scenario setup-check: The key's environment does not exist
  it.each<[string, Record<string, Answer>, RegExp, RegExp]>([
    ['it has no restriction', { [ENVIRONMENTS]: environments(null) }, /admits every branch and tag, so anyone who can push a branch could use a key kept in it/, /^choose/],
    [
      'it admits protected branches',
      { [ENVIRONMENTS]: environments({ protected_branches: true, custom_branch_policies: false }) },
      /admits every protected branch, and not only main/,
      /^choose/,
    ],
    [
      'it also admits a pattern and a tag',
      { [POLICIES]: policies({ name: 'main', type: 'branch' }, { name: 'release/*', type: 'branch' }, { name: 'main', type: 'tag' }) },
      /also admits branch release\/\*, tag main, so anyone who can push one of those could use a key kept in it/,
      /^remove branch release\/\*, tag main from/,
    ],
    [
      'a pattern admits the default branch among others',
      { [POLICIES]: policies({ name: 'ma*', type: 'branch' }) },
      /also admits branch ma\*, so anyone/,
      /^add branch main to .* and remove branch ma\* from/,
    ],
    [
      'it admits only another branch',
      { [POLICIES]: policies({ name: 'trunk', type: 'branch' }) },
      /does not admit main, so the workflow cannot push and no merge is reconciled.* also admits branch trunk/,
      /^add branch main to .* and remove branch trunk from/,
    ],
    ['it admits only a tag of that name', { [POLICIES]: policies({ name: 'main', type: 'tag' }) }, /does not admit main/, /^add branch main/],
    ['it admits nothing', { [POLICIES]: policies() }, /does not admit main, so the workflow cannot push and no merge is reconciled$/, /^add branch main to [^,]*$/],
    [
      'it does not exist',
      { [ENVIRONMENTS]: { json: { environments: [{ name: 'other', deployment_branch_policy: null }] } } },
      /does not exist, and GitHub creates it, admitting every branch and tag, when a run first names it/,
      /^create it, as step 4 /,
    ],
  ])('is a finding where %s', async (_, over, says, what) => {
    expect(about(await check(over), KEY)).toMatchObject({
      state: 'finding',
      says: expect.stringMatching(says),
      fix: { by: 'host', what: expect.stringMatching(what) },
    })
  })

  // @scenario setup-check: The key's environment cannot be read
  it.each<[string, Record<string, Answer>]>([
    ['the environments may not be read', { [ENVIRONMENTS]: NO_ACCESS }],
    ['GitHub does not answer', { [ENVIRONMENTS]: { status: 502, message: 'Bad Gateway' } }],
    ['the branches it admits may not be read', { [POLICIES]: NO_ACCESS }],
    ['GitHub lists only some environments', { [ENVIRONMENTS]: { json: { total_count: 101, environments: [{ name: 'other' }] } } }],
    ['GitHub leaves the setting out', { [ENVIRONMENTS]: environments(undefined) }],
    ['the workflow pushes with something this cannot read', { [`${REPO}/contents/${WORKFLOW}?ref=main`]: text(RECONCILE.replace('environment: igor-reconcile, ', '')) }],
    ['there is no workflow', { [`${REPO}/git/trees/main?recursive=1`]: tree('README.md') }],
  ])('is unchecked where %s', async (_, over) => {
    expect(about(await check(over), KEY).state).toBe('unchecked')
  })

  // @scenario setup-check: No key is set and none is needed
  it('is not asked about where no key is set and no rule makes the workflow need one', async () => {
    const open = { ...rules([{ type: 'deletion', ruleset_id: 1 }], []), [ENVIRONMENTS]: environments(null) }
    for (const over of [{ ...open, [SECRETS]: { json: { secrets: [] } } }, { ...open, [ENVIRONMENTS]: { json: { environments: [] } } }]) {
      expect(about(await check(over), KEY)).toMatchObject({ state: 'pass', says: 'no key is set, and no rule on main makes the workflow need one' })
    }
    expect(about(await check(open), KEY).state).toBe('finding')
    expect(about(await check({ ...rules([pullRequest()]), [ENVIRONMENTS]: environments(null), [SECRETS]: { json: { secrets: [] } } }), KEY).state).toBe('finding')
  })

  it('is not asked about where the workflow takes no deploy key', async () => {
    const outcomes = await check({ [`${REPO}/contents/${WORKFLOW}?ref=main`]: text('on: push\njobs: {}\n') })
    expect(about(outcomes, KEY)).toMatchObject({ state: 'pass', says: 'the workflow takes no deploy key' })
  })
})

describe('the state branch', () => {
  const REFS = `${REPO}/git/matching-refs/heads/igor-state`
  const FILES = `${REPO}/contents/?ref=igor-state`

  // @scenario setup-check: An unreachable state branch
  it('is a finding where GitHub lists it and will not read it', async () => {
    const outcomes = await check({ [FILES]: { status: 404, message: 'Not Found' } })
    expect(about(outcomes, 'state branch').state).toBe('finding')
  })

  // @scenario setup-check: A state branch the credential cannot see
  it.each<[string, Record<string, Answer>]>([
    ['the repository is not found', { [REPO]: { status: 404, message: 'Not Found' } }],
    ['the branches may not be listed', { [REFS]: NO_ACCESS }],
    ['its files may not be read', { [FILES]: NO_ACCESS }],
    ['GitHub answers with a server error', { [FILES]: { status: 500, message: 'Internal Server Error' } }],
    ['GitHub answers with a rate limit', { [REFS]: { status: 403, message: 'API rate limit exceeded' } }],
  ])('is unchecked where %s', async (_, over) => {
    const state = about(await check(over), 'state branch')
    expect(state.state).toBe('unchecked')
    expect(state.says).not.toMatch(/does not exist yet/)
  })

  // @scenario setup-check: A state branch not yet created
  it('passes where it does not exist yet, another of a longer name aside', async () => {
    for (const json of [[], [{ ref: 'refs/heads/igor-state-old' }]]) {
      expect(about(await check({ [REFS]: { json } }), 'state branch')).toMatchObject({
        state: 'pass',
        says: expect.stringContaining('created when first needed'),
      })
    }
  })
})

describe('what cannot be read', () => {
  // @scenario setup-check: The code host does not answer a check
  it('leaves that check unchecked with the reason, and the others made', async () => {
    const outcomes = await check({ [`${REPO}/actions/permissions`]: { status: 503, message: 'Service Unavailable' } })
    expect(about(outcomes, 'GitHub Actions')).toMatchObject({ state: 'unchecked', says: expect.stringMatching(/did not answer.*Service Unavailable/) })
    expect(outcomes.filter((o) => o.state === 'pass')).toHaveLength(8)
  })

  it('leaves every check unchecked where there is no login, with that reason', async () => {
    const outcomes = await check({}, 'To get started with GitHub CLI, please run:  gh auth login')
    expect(outcomes).toHaveLength(9)
    for (const o of outcomes) expect(o).toMatchObject({ state: 'unchecked', says: expect.stringContaining('gh auth login') })
  })
})
