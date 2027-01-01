import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { attempt, type Fix, type Outcome } from './check.js'
import { CODEOWNERS_PATHS, parseCodeowners, ruleFor, type OwnersRule } from './codeowners.js'
import { gh, GhError, ghPaginated } from './gh.js'
import { defaultBranch } from './github.js'
import { WORKFLOW_FILE } from './init.js'
import { ADMINISTERS, attemptRead, isUnanswered, readProtection, WRITERS, type Layer, type Protection, type Pusher, type Read } from './protection.js'
import { STATE_BRANCH, stateBranchListed, stateBranchRead } from './state.js'
import { pushCredential, pushTrigger, type DeployKey } from './workflow.js'

/** The checks of `igor doctor` that read the lore repository on GitHub, all with GET requests. */

const DIRECT = 'direct pushes to the default branch'
const APPROVALS = 'required approvals'
const OWNERS = "code owners' review"
const WORKFLOW = 'reconciliation workflow'
const ENABLED = 'reconciliation workflow, enabled'
const ACTIONS = 'GitHub Actions'
const PUSHES = 'reconciliation workflow, pushing'
const KEY = 'reconciliation workflow, deploy key'
const STATE = 'state branch'

/** What these checks cover, so that a run which can make none of them lists each as unchecked. */
export const REPOSITORY_SUBJECTS: readonly string[] = [DIRECT, APPROVALS, OWNERS, WORKFLOW, ENABLED, ACTIONS, PUSHES, KEY, STATE]

const pass = (subject: string, says: string, notes: readonly string[] = []): Outcome => ({
  state: 'pass',
  subject,
  says,
  notes,
  readsHost: true,
})
const unchecked = (subject: string, says: string): Outcome => ({ state: 'unchecked', subject, says, readsHost: true })
const finding = (subject: string, says: string, fix: Fix): Outcome => ({ state: 'finding', subject, says, fix, readsHost: true })

/** What the checks share, so each is read from GitHub once. */
interface Repository {
  repo: string
  /** The checkout of `repo` on this machine. */
  dir: string
  branch: string
  protection: Protection
  /** Every file on the default branch. */
  files: Read<string[]>
  /** People who may push, in lower case. Apps' bots are left out: an Igor acts as an App, and its approval never counts. */
  writers: Read<Set<string>>
  /** Fetched only where the workflow takes a deploy key, or where a rule may mean that it needs one. */
  environments: () => Promise<Read<Environment[]>>
}

/** `deployment_branch_policy` is `null` where the environment admits every branch and tag. */
interface Environment {
  name: string
  deployment_branch_policy?: { protected_branches: boolean; custom_branch_policies: boolean } | null
}

const settings = (repo: string, page: string): string => `https://github.com/${repo}/settings/${page}`

/** Where to edit a ruleset. Nothing where its name already holds a link, which leads to the right page whoever owns the ruleset. */
const placeOf = (name: string, repo: string): string => (name.includes('https://') ? '' : ` at ${settings(repo, 'rules')}`)

const noneStop = (rules: Read<string[]>): boolean => 'value' in rules && rules.value.length === 0

/** The remedy for one protection that administrators can push past. */
function closing({ name, classic, closesTheBranch, openings }: Layer, repo: string): string {
  if (classic) return `turn on ${openings.join(' and ')} in ${name} at ${settings(repo, 'branches')}`
  const at = placeOf(name, repo)
  // Taking administrators off the list of a ruleset that closes the branch would stop their merges too.
  if (closesTheBranch) return `let ${openings.join(' and ')} bypass ${name} for pull requests only, in its bypass list${at}`
  return `take ${openings.join(' and ')} off the bypass list of ${name}${at}`
}

function checkDirectPushes({ repo, branch, protection }: Repository): Outcome {
  const { layers, unread, unavailable } = protection
  const requiring = layers.filter((layer) => layer.requiresPullRequest)
  if (requiring.length === 0) {
    const closed = layers.filter((layer) => layer.closesTheBranch).map((layer) => layer.stops('a person'))
    if (closed.some((each) => 'value' in each && each.value.length > 0)) return pass(DIRECT, `${branch} refuses every direct push by a person`)
    const reasons = [...(unread === undefined ? [] : [unread]), ...closed.flatMap((each) => ('unread' in each ? [each.unread] : []))]
    if (reasons.length > 0) return unchecked(DIRECT, reasons.join('; '))
    return finding(
      DIRECT,
      `${branch} accepts a push without a pull request. An entry committed directly stays provisional and never fires` +
        (unavailable === undefined ? '' : `. GitHub may offer this repository no branch protection: ${unavailable}`),
      {
        by: 'host',
        what:
          (unavailable === undefined
            ? ''
            : 'move its account to a plan that offers branch protection on private repositories, or make the repository public, which ' +
              'shows everything in it to everyone, all its lore included. Then ') +
          `require a pull request before merging to ${branch}, in a ruleset whose bypass list holds deploy keys ` +
          `and no administrator or other repository role: ${settings(repo, 'rules')}`,
      },
    )
  }

  // A push has to get past every protection listed here, so a single one that administrators may not
  // bypass stops their pushes.
  const holding = layers.filter((layer) => layer.requiresPullRequest || layer.closesTheBranch)
  const writers = layers.every((layer) => noneStop(layer.stops(WRITERS)))
  const notes = requiring
    .map(({ name, othersBypass }) => ({ name, others: othersBypass.filter((who) => !(writers && who === WRITERS)) }))
    .filter(({ others }) => others.length > 0)
    .map(({ name, others }) => `may bypass ${name}: ${others.join(', ')}`)
  const admins = holding.map((layer) => layer.stops('administrators'))
  if (admins.some((each) => 'value' in each && each.value.length > 0)) {
    return pass(DIRECT, `${branch} requires a pull request, from administrators too`, notes)
  }
  const reasons = admins.flatMap((each) => ('unread' in each ? [each.unread] : []))
  if (unread !== undefined) reasons.push(unread)
  if (reasons.length > 0) {
    return unchecked(DIRECT, `${branch} requires a pull request, but whether administrators may bypass that is not known: ${reasons.join('; ')}`)
  }
  return finding(
    DIRECT,
    `${writers ? 'everyone with write access' : 'an administrator'} can push straight to ${branch}, past ${holding.map((l) => l.name).join(' and ')}` +
      notes.map((note) => `. Also ${note}`).join(''),
    {
      by: 'host',
      // Any one of the remedies joined here is enough, since a push has to get past every protection. A protection
      // that only closes the branch is left out, since closing it to administrators would stop their merges.
      what: requiring.map((layer) => closing(layer, repo)).join(', or '),
    },
  )
}

const SELF_MERGE = 'Requiring approvals blocks self-merge'

function checkApprovals({ repo, branch, protection, writers }: Repository): Outcome {
  const required = Math.max(0, ...protection.layers.map((layer) => layer.approvals))
  const people = 'value' in writers ? writers.value.size : undefined
  if (required > 0 && people !== undefined && people < required + 1) {
    return finding(
      APPROVALS,
      `approvals required on ${branch}: ${required}. People with write access: ${people}. No account may approve its own pull ` +
        `request, so at least ${required + 1} are needed`,
      {
        by: 'host',
        what:
          `give another person write access at ${settings(repo, 'access')}, or require fewer approvals at ` +
          `${settings(repo, 'rules')} or ${settings(repo, 'branches')}`,
      },
    )
  }
  if (protection.unread !== undefined) return unchecked(APPROVALS, protection.unread)
  if (required === 0) return pass(APPROVALS, `${branch} requires none`)
  if ('unread' in writers) {
    return unchecked(APPROVALS, `${branch} requires ${required}, but who could give them was not read: ${writers.unread}`)
  }
  return pass(APPROVALS, `approvals required on ${branch}: ${required}. People with write access: ${people}. ${SELF_MERGE}`)
}

/** A file's text on the default branch. */
async function textAt({ repo, branch }: Repository, path: string): Promise<string> {
  const file = await gh<{ content?: string; encoding?: string }>([
    'api',
    `repos/${repo}/contents/${path}?ref=${encodeURIComponent(branch)}`,
  ])
  if (file?.encoding !== 'base64' || file.content === undefined) throw new GhError(`GitHub sent no content for ${path}`)
  return Buffer.from(file.content, 'base64').toString('utf8')
}

/** Those of `owners`, and of the teams among them, who have write access, and why any of the names could not be resolved. */
async function peopleNamed(
  owners: readonly string[],
  writers: ReadonlySet<string>,
  members: (team: string) => Promise<Read<string[]>>,
): Promise<{ people: Set<string>; unresolved: string[] }> {
  const people = new Set<string>()
  const unresolved: string[] = []
  for (const owner of owners) {
    const name = owner.replace(/^@/, '').toLowerCase()
    if (!owner.startsWith('@')) unresolved.push(`which account has the address ${owner} cannot be read`)
    else if (name.includes('/')) {
      const team = await members(name)
      if ('unread' in team) unresolved.push(`the members of ${owner} were not read: ${team.unread}`)
      else for (const login of team.value) if (writers.has(login.toLowerCase())) people.add(login.toLowerCase())
    } else if (writers.has(name)) people.add(name)
  }
  return { people, unresolved }
}

const some = (paths: readonly string[]): string =>
  paths.slice(0, 5).join(', ') + (paths.length > 5 ? ` and ${paths.length - 5} more` : '')

/** Without this header GitHub answers only that the team has some access, and not which. */
const WITH_PERMISSIONS = 'Accept: application/vnd.github.v3.repository+json'

async function checkCodeOwners(repository: Repository): Promise<Outcome[]> {
  const { repo, branch, protection, files, writers } = repository
  if (!protection.layers.some((layer) => layer.codeOwners)) {
    return [protection.unread === undefined ? pass(OWNERS, `${branch} does not require it`) : unchecked(OWNERS, protection.unread)]
  }
  if ('unread' in files) return [unchecked(OWNERS, files.unread)]
  if ('unread' in writers) return [unchecked(OWNERS, `who has write access was not read: ${writers.unread}`)]
  const path = CODEOWNERS_PATHS.find((each) => files.value.includes(each))
  if (path === undefined) return [pass(OWNERS, `${branch} requires it and has no CODEOWNERS file, so no path needs one`)]
  const text = await attemptRead(() => textAt(repository, path), READS_FILES)
  if ('unread' in text) return [unchecked(OWNERS, text.unread)]

  const rules = parseCodeowners(text.value)
  const governed = new Map<OwnersRule, string[]>()
  for (const file of files.value) {
    const rule = ruleFor(rules, file)
    // A rule that names nobody leaves its paths with no owner, so no review is asked for.
    if (rule !== undefined && rule.owners.length > 0) governed.set(rule, [...(governed.get(rule) ?? []), file])
  }

  // GitHub asks a team for a review only where the team itself has write access, whatever its members have.
  const teams = new Map<string, Promise<Read<string[]>>>()
  const readMembers = async (team: string): Promise<Read<string[]>> => {
    const [org, slug] = team.split('/')
    const path = `orgs/${org}/teams/${slug}`
    const logins = await attemptRead(
      async () => (await ghPaginated<{ login: string }>(['api', `${path}/members?per_page=100`])).map((m) => m.login),
      "read access to the organization's members",
    )
    if ('unread' in logins) return logins
    // This endpoint counts access inherited from a parent team, which the repository's list of teams may
    // leave out. The team was just read, so a 404 here means that it has no access to the repository.
    const writes = await attemptRead(async () => {
      try {
        const answer = await gh<{ permissions?: { push?: boolean } }>(['api', `${path}/repos/${repo}`, '-H', WITH_PERMISSIONS])
        return answer.permissions?.push === true
      } catch (error) {
        if (error instanceof GhError && error.status === 404) return false
        throw error
      }
    }, "read access to the organization's teams")
    if ('unread' in writes) return writes
    return writes.value ? logins : { value: [] }
  }
  const members = (team: string): Promise<Read<string[]>> => {
    const read = teams.get(team) ?? readMembers(team)
    teams.set(team, read)
    return read
  }

  const outcomes: Outcome[] = []
  for (const [rule, paths] of governed) {
    const { people, unresolved } = await peopleNamed(rule.owners, writers.value, members)
    if (people.size >= 2) continue
    const where = `${path} line ${rule.line}, which governs ${some(paths)}`
    if (unresolved.length > 0) {
      outcomes.push(unchecked(OWNERS, `${where}: ${unresolved.join('; ')}`))
      continue
    }
    const [only] = people
    outcomes.push(
      finding(
        OWNERS,
        only === undefined
          ? `${where}: no person or team it names has write access, so nobody can give the review ${branch} requires`
          : `${where}: ${only} is the only owner with write access, so ${only}'s own pull requests touching it can merge only past that rule, by a bypass`,
        { by: 'edit', what: `name at least two people with write access on line ${rule.line} of ${path}, and merge that` },
      ),
    )
  }
  return outcomes.length > 0 ? outcomes : [pass(OWNERS, `each path that ${path} governs has two owners with write access. ${SELF_MERGE}`)]
}

/** A workflow's file on the default branch. A missing one is `undefined`, and not a failed read. */
async function workflowText(repository: Repository, file: string): Promise<Read<string | undefined>> {
  const path = `.github/workflows/${file}`
  // A 404 for the file could mean either that it is missing or that the credential may not read files.
  // The list of the branch's files tells which.
  if ('unread' in repository.files) return repository.files
  if (!repository.files.value.includes(path)) return { value: undefined }
  return attemptRead(() => textAt(repository, path), READS_FILES)
}

const NO_RECONCILIATION = 'No merge is reconciled until that is changed'

function checkWorkflow({ dir, branch }: Repository, file: string, text: Read<string | undefined>): Outcome {
  const path = `.github/workflows/${file}`
  if ('unread' in text) return unchecked(WORKFLOW, text.unread)
  if (text.value === undefined) {
    const written = existsSync(join(dir, path))
    // The workflow that `igor init` writes runs only on a push to `main`.
    return finding(
      WORKFLOW,
      `${branch} carries no ${path}, so promotion depends on someone running \`igor reconcile\` by hand`,
      {
        by: 'command',
        what:
          (written
            ? `\`git add ${path}\` in the destination, where \`igor init\` has written it. `
            : '`igor init --force workflow` in the destination, which writes it. ') +
          `Then ${renaming(branch)}commit it and merge it to ${branch}`,
      },
    )
  }
  const { neverRuns, invalid, onlySomeFiles } = pushTrigger(text.value, branch)
  if (neverRuns !== undefined) {
    return finding(WORKFLOW, `${path} never runs on a push to ${branch}: ${neverRuns}. ${NO_RECONCILIATION}`, {
      by: 'edit',
      what:
        invalid === true
          ? `correct the YAML of ${path}, and merge that`
          : `make the \`push\` trigger in ${path} name ${branch} under \`branches\`, with no \`branches-ignore\`, and merge that`,
    })
  }
  return pass(
    WORKFLOW,
    `${path} is on ${branch} and runs on a push to it`,
    onlySomeFiles === true ? ['it runs only where a push changes the paths it names, so some merges are not reconciled'] : [],
  )
}

async function checkWorkflowEnabled({ repo }: Repository, file: string, text: Read<string | undefined>): Promise<Outcome> {
  if ('unread' in text) return unchecked(ENABLED, text.unread)
  if (text.value === undefined) return unchecked(ENABLED, `there is no workflow to be enabled; see "${WORKFLOW}"`)
  const read = await attemptRead(() => gh<{ state: string }>(['api', `repos/${repo}/actions/workflows/${file}`]), 'read access to Actions')
  if ('unread' in read) return unchecked(ENABLED, read.unread)
  if (read.value.state === 'active') return pass(ENABLED, 'GitHub reports it as active')
  return finding(ENABLED, `GitHub reports it as ${read.value.state}. ${NO_RECONCILIATION}`, {
    by: 'host',
    what: `enable it at https://github.com/${repo}/actions/workflows/${file}`,
  })
}

async function checkActions({ repo }: Repository): Promise<Outcome> {
  const read = await attemptRead(() => gh<{ enabled: boolean }>(['api', `repos/${repo}/actions/permissions`]), ADMINISTERS)
  if ('unread' in read) return unchecked(ACTIONS, read.unread)
  if (read.value.enabled) return pass(ACTIONS, 'they are on for the repository')
  return finding(ACTIONS, `they are off for the repository. ${NO_RECONCILIATION}`, {
    by: 'host',
    what: `allow Actions at ${settings(repo, 'actions')}`,
  })
}

/** The step that `igor init`'s workflow, which names `main`, needs where the default branch is another. */
const renaming = (branch: string): string => (branch === 'main' ? '' : `name ${branch} in place of main under its \`on: push: branches:\`, `)

const READS_ENVIRONMENTS = `${ADMINISTERS}, or a token that may read environments and their secrets`
/** GitHub ignores case in the names of environments and secrets. */
const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** Whether the key's secret is set. GitHub lists the names of secrets and never their values. */
async function keyIsSet({ repo, environments }: Repository, { environment, secret }: DeployKey): Promise<Read<boolean>> {
  const all = await environments()
  if ('unread' in all) return all
  if (!all.value.some(({ name }) => same(name, environment))) return { value: false }
  return attemptRead(async () => {
    const { secrets } = await gh<{ secrets: { name: string }[] }>([
      'api',
      `repos/${repo}/environments/${encodeURIComponent(environment)}/secrets?per_page=100`,
    ])
    return secrets.some(({ name }) => same(name, secret))
  }, READS_ENVIRONMENTS)
}

/** Where the workflow that `igor init` writes takes its key from. */
const IGORS_KEY: DeployKey = { environment: 'igor-reconcile', secret: 'IGOR_RECONCILE_KEY' }

const KEY_STEPS = 'step 4 of https://github.com/adamstallard/igor#setting-up-a-lore-repository'

async function checkWorkflowPush(repository: Repository, text: Read<string | undefined>): Promise<Outcome> {
  const { repo, branch, protection } = repository
  if ('unread' in text) return unchecked(PUSHES, text.unread)
  if (text.value === undefined) return unchecked(PUSHES, `there is no workflow to push; see "${WORKFLOW}"`)
  const { layers, unread } = protection
  // Where no rule can stop a push, it does not matter what the workflow pushes with.
  if (unread === undefined && layers.every((layer) => noneStop(layer.stops('an unknown credential')))) {
    return pass(PUSHES, `no rule on ${branch} blocks its push`)
  }

  const credential = pushCredential(text.value, repo)
  const key = typeof credential === 'string' ? undefined : credential
  const set = await keyIsSet(repository, key ?? IGORS_KEY)
  const isSet = 'value' in set && set.value
  // What the workflow may push with. There are two where it could not be read whether its key is set.
  const pushers: Pusher[] =
    typeof credential === 'string' ? [credential] : 'unread' in set ? ['a deploy key', 'GitHub Actions'] : [isSet ? 'a deploy key' : 'GitHub Actions']
  const blocked = layers.flatMap((layer) => {
    const answers = pushers.map(layer.stops)
    const [first] = answers
    const refusesAll = answers.every((each) => 'value' in each && each.value.length > 0)
    return refusesAll && first !== undefined && 'value' in first ? [`${layer.name} (${first.value.join(', ')})`] : []
  })
  if (blocked.length === 0) {
    if (key !== undefined && 'unread' in set) return unchecked(PUSHES, `whether the workflow has a deploy key to push with was not read: ${set.unread}`)
    const answers = layers.flatMap((layer) => pushers.map(layer.stops))
    const reasons = [...(unread === undefined ? [] : [unread]), ...answers.flatMap((stops) => ('unread' in stops ? [stops.unread] : []))]
    return reasons.length === 0 ? pass(PUSHES, `${pushers[0]}, which it pushes with, may push to ${branch}`) : unchecked(PUSHES, reasons.join('; '))
  }

  const steps = [
    ...(key === undefined
      ? [`run \`igor init --force workflow\`, whose workflow can push with a deploy key, ${renaming(branch)}commit it and merge it to ${branch}`]
      : []),
    ...(isSet ? [] : [`give the workflow a deploy key in a secret of its environment, as ${KEY_STEPS} says${'unread' in set ? ', if it has none' : ''}`]),
    ...layers.flatMap(({ classic, name, stops }) => {
      const past = stops('a deploy key')
      if (noneStop(past)) return []
      const what = classic
        ? `replace ${name} with a ruleset whose bypass list holds deploy keys: ${settings(repo, 'rules')}`
        : `put deploy keys on the bypass list of ${name}${placeOf(name, repo)}`
      return [`${what}${'unread' in past ? ', unless they get past it already' : ''}`]
    }),
  ]
  const who = pushers.length === 1 ? `${pushers[0]}, which it pushes with, may not` : `neither ${pushers.join(' nor ')}, one of which it pushes with, may`
  return finding(
    PUSHES,
    `${who} bypass ${blocked.join(' or ')}. The workflow's own push to ${branch} is blocked by the rule it exists to work around`,
    { by: 'host', what: steps.join('; then ') },
  )
}

/** Whether the key is kept from every workflow but those that run on the default branch. */
async function checkKeyEnvironment(repository: Repository, text: Read<string | undefined>): Promise<Outcome> {
  const { repo, branch, protection, environments } = repository
  if ('unread' in text) return unchecked(KEY, text.unread)
  if (text.value === undefined) return unchecked(KEY, `there is no workflow to take one; see "${WORKFLOW}"`)
  const key = pushCredential(text.value, repo)
  if (key === 'GitHub Actions') return pass(KEY, 'the workflow takes no deploy key')
  if (key === 'an unknown credential') {
    return unchecked(KEY, 'the workflow pushes with a credential this command cannot read, so whether that is a deploy key, and where it is kept, is not known')
  }
  const all = await environments()
  if ('unread' in all) return unchecked(KEY, all.unread)
  const set = await keyIsSet(repository, key)
  const needed = protection.unread !== undefined || protection.layers.some((layer) => !noneStop(layer.stops('GitHub Actions')))
  if (!needed && 'value' in set && !set.value) return pass(KEY, `no key is set, and no rule on ${branch} makes the workflow need one`)
  const where = `environment ${key.environment}`
  const wrong = (says: string, what: string) => finding(KEY, `${where} ${says}`, { by: 'host', what })
  const found = all.value.find(({ name }) => same(name, key.environment))
  if (found === undefined) {
    return wrong('does not exist, and GitHub creates it, admitting every branch and tag, when a run first names it', `create it, as ${KEY_STEPS} says`)
  }

  const setting = `"Deployment branches and tags" of ${where} at ${settings(repo, 'environments')}`
  const policy = found.deployment_branch_policy
  if (policy === undefined) return unchecked(KEY, `GitHub left out which branches ${where} admits`)
  const choose = `choose "Selected branches and tags" under ${setting}, and add branch ${branch} alone`
  if (policy === null) return wrong('admits every branch and tag, so anyone who can push a branch could use a key kept in it', choose)
  if (!policy.custom_branch_policies) return wrong(`admits every protected branch, and not only ${branch}`, choose)

  const listed = await attemptRead(
    () =>
      gh<{ branch_policies: { name: string; type?: string }[] }>([
        'api',
        `repos/${repo}/environments/${encodeURIComponent(found.name)}/deployment-branch-policies?per_page=100`,
      ]),
    READS_ENVIRONMENTS,
  )
  if ('unread' in listed) return unchecked(KEY, listed.unread)
  const entries = listed.value.branch_policies.map(({ name, type = 'branch' }) => `${type} ${name}`)
  const own = `branch ${branch}`
  const others = entries.filter((each) => each !== own).join(', ')
  if (entries.includes(own)) {
    if (others === '') return pass(KEY, `${where} admits only ${branch}`)
    return wrong(`also admits ${others}, so anyone who can push one of those could use a key kept in it`, `remove ${others} from ${setting}`)
  }
  // A pattern may admit the default branch too. GitHub's matching is not repeated here, so nothing is said about whether it does.
  const maybe = listed.value.branch_policies.some(({ name, type }) => type !== 'tag' && /[*?[]/.test(name))
  const stops = maybe ? [] : [`does not admit ${branch}, so the workflow cannot push and no merge is reconciled`]
  const admits = others === '' ? [] : [`also admits ${others}, so anyone who can push one of those could use a key kept in it`]
  return wrong([...stops, ...admits].join('. It '), `add ${own} to ${setting}${others === '' ? '' : `, and remove ${others} from it`}`)
}

async function checkStateBranch({ repo }: Repository): Promise<Outcome> {
  const listed = await attemptRead(() => stateBranchListed(repo), READS_FILES)
  if ('unread' in listed) return unchecked(STATE, listed.unread)
  if (!listed.value) return pass(STATE, `${STATE_BRANCH} does not exist yet, and is created when first needed`)
  try {
    await stateBranchRead(repo)
    return pass(STATE, `${STATE_BRANCH} can be read`)
  } catch (error) {
    if (!(error instanceof GhError)) throw error
    if (isUnanswered(error) || error.status === 401 || error.status === 403) return unchecked(STATE, error.message)
    return finding(STATE, `${STATE_BRANCH} exists and its files cannot be read: ${error.message}`, {
      by: 'host',
      what: `look at https://github.com/${repo}/tree/${STATE_BRANCH}, and point the branch at a commit whose files GitHub shows`,
    })
  }
}

const READS_FILES = "read access to the repository's contents"

async function listFiles(repo: string, branch: string): Promise<Read<string[]>> {
  const tree = await attemptRead(
    () =>
      gh<{ truncated: boolean; tree: { path: string; type: string }[] }>([
        'api',
        `repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
      ]),
    READS_FILES,
  )
  if ('unread' in tree) return tree
  if (tree.value.truncated) return { unread: `${branch} holds more files than GitHub lists in one answer` }
  return { value: tree.value.tree.filter((each) => each.type !== 'tree').map((each) => each.path) }
}

const listWriters = (repo: string): Promise<Read<Set<string>>> =>
  attemptRead(async () => {
    const all = await ghPaginated<{ login: string; type: string; permissions?: { push?: boolean } }>([
      'api',
      `repos/${repo}/collaborators?permission=push&per_page=100`,
    ])
    return new Set(all.filter((a) => a.type === 'User' && a.permissions?.push === true).map((a) => a.login.toLowerCase()))
  }, 'write access to the repository')

/** Every check of `repo` on GitHub, where `dir` is its checkout here. */
export async function checkRepository(repo: string, dir: string): Promise<Outcome[]> {
  // First and alone: GitHub answers 404 for a repository it will not show, and a later 404 means
  // something only once this read has worked.
  const named = await attemptRead(() => defaultBranch(repo), `read access to ${repo}`)
  if ('unread' in named) return REPOSITORY_SUBJECTS.map((subject) => unchecked(subject, named.unread))
  const branch = named.value
  const [protection, files, writers] = await Promise.all([readProtection(repo, branch), listFiles(repo, branch), listWriters(repo)])
  let listed: Promise<Read<Environment[]>> | undefined
  const environments = () =>
    (listed ??= attemptRead(
      () => gh<{ total_count?: number; environments: Environment[] }>(['api', `repos/${repo}/environments?per_page=100`]),
      READS_ENVIRONMENTS,
    ).then((read) => {
      if ('unread' in read) return read
      const { total_count: total = 0, environments: all } = read.value
      return total > all.length ? { unread: `${repo} has more environments than GitHub lists in one answer` } : { value: all }
    }))
  const repository: Repository = { repo, dir, branch, protection, files, writers, environments }
  const text = await workflowText(repository, WORKFLOW_FILE)
  const checks: [string, () => Outcome | Outcome[] | Promise<Outcome | Outcome[]>][] = [
    [DIRECT, () => checkDirectPushes(repository)],
    [APPROVALS, () => checkApprovals(repository)],
    [OWNERS, () => checkCodeOwners(repository)],
    [WORKFLOW, () => checkWorkflow(repository, WORKFLOW_FILE, text)],
    [ENABLED, () => checkWorkflowEnabled(repository, WORKFLOW_FILE, text)],
    [ACTIONS, () => checkActions(repository)],
    [PUSHES, () => checkWorkflowPush(repository, text)],
    [KEY, () => checkKeyEnvironment(repository, text)],
    [STATE, () => checkStateBranch(repository)],
  ]
  return (await Promise.all(checks.map(([subject, check]) => attempt(subject, true, check)))).flat()
}
