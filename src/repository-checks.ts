import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { attempt, type Fix, type Outcome } from './check.js'
import { CODEOWNERS_PATHS, parseCodeowners, ruleFor, type OwnersRule } from './codeowners.js'
import { gh, GhError, ghPaginated } from './gh.js'
import { defaultBranch } from './github.js'
import { WORKFLOW_FILE } from './init.js'
import { ADMINISTERS, attemptRead, isUnanswered, readProtection, WRITERS, type Layer, type Protection, type Read } from './protection.js'
import { STATE_BRANCH, stateBranchListed, stateBranchRead } from './state.js'
import { pushesWithAnotherCredential, pushTrigger } from './workflow.js'

/** The checks of `igor doctor` that read the lore repository on GitHub, all with GET requests. */

const DIRECT = 'direct pushes to the default branch'
const APPROVALS = 'required approvals'
const OWNERS = "code owners' review"
const WORKFLOW = 'reconciliation workflow'
const ENABLED = 'reconciliation workflow, enabled'
const ACTIONS = 'GitHub Actions'
const PUSHES = 'reconciliation workflow, pushing'
const STATE = 'state branch'

/** What these checks cover, so that a run which can make none of them lists each as unchecked. */
export const REPOSITORY_SUBJECTS: readonly string[] = [DIRECT, APPROVALS, OWNERS, WORKFLOW, ENABLED, ACTIONS, PUSHES, STATE]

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
}

const settings = (repo: string, page: string): string => `https://github.com/${repo}/settings/${page}`

/** The remedy for one protection that administrators can push past. `openings` is what lets them. */
function closing(openings: readonly string[], { name, classic, closesTheBranch }: Layer, repo: string): string {
  if (classic) return `turn on ${openings.join(' and ')} in ${name} at ${settings(repo, 'branches')}`
  // A name that holds a link leads to the ruleset, which may belong to the organization and not to `repo`.
  const at = name.includes('https://') ? '' : ` at ${settings(repo, 'rules')}`
  // Taking administrators off the list of a ruleset that closes the branch would stop their merges too.
  if (closesTheBranch) return `let ${openings.join(' and ')} bypass ${name} for pull requests only, in its bypass list${at}`
  return `take ${openings.join(' and ')} off the bypass list of ${name}${at}`
}

function checkDirectPushes({ repo, branch, protection }: Repository): Outcome {
  const { layers, unread, unavailable } = protection
  const requiring = layers.filter((layer) => layer.requiresPullRequest)
  if (requiring.length === 0) {
    if (unread !== undefined) return unchecked(DIRECT, unread)
    return finding(
      DIRECT,
      `${branch} accepts a push without a pull request. An entry committed directly stays provisional and never fires` +
        (unavailable === undefined ? '' : `. GitHub may offer this repository no branch protection: ${unavailable}`),
      {
        by: 'host',
        what:
          (unavailable === undefined
            ? ''
            : 'make the repository public, or move its account to a plan that offers branch protection on private ones. Then ') +
          `require a pull request before merging to ${branch}, in a ruleset whose bypass list holds GitHub Actions ` +
          `and no administrator or other repository role: ${settings(repo, 'rules')}`,
      },
    )
  }

  // A push has to get past every protection listed here, so a single one that administrators may not
  // bypass stops their pushes.
  const holding = layers.filter((layer) => layer.requiresPullRequest || layer.closesTheBranch)
  const writers = layers.every((layer) => layer.writersBypass || !(layer.requiresPullRequest || layer.stopsAPush))
  const notes = requiring
    .map(({ name, othersBypass }) => ({ name, others: othersBypass.filter((who) => !(writers && who === WRITERS)) }))
    .filter(({ others }) => others.length > 0)
    .map(({ name, others }) => `may bypass ${name}: ${others.join(', ')}`)
  if (holding.some(({ adminsBypass: a }) => 'value' in a && a.value.length === 0)) {
    return pass(DIRECT, `${branch} requires a pull request, from administrators too`, notes)
  }
  const reasons = holding.flatMap(({ adminsBypass: a }) => ('unread' in a ? [a.unread] : []))
  if (unread !== undefined) reasons.push(unread)
  if (reasons.length > 0) {
    return unchecked(DIRECT, `${branch} requires a pull request, but whether administrators may bypass that was not read: ${reasons.join('; ')}`)
  }
  return finding(
    DIRECT,
    `${writers ? 'everyone with write access' : 'an administrator'} can push straight to ${branch}, past ${holding.map((l) => l.name).join(' and ')}` +
      notes.map((note) => `. Also ${note}`).join(''),
    {
      by: 'host',
      // Any one of the remedies joined here is enough, since a push has to get past every protection. A protection
      // that only closes the branch is left out, since closing it to administrators would stop their merges.
      what: requiring.map((layer) => ('value' in layer.adminsBypass ? closing(layer.adminsBypass.value, layer, repo) : '')).join(', or '),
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
          : `${where}: ${only} is the only owner with write access, so ${only}'s own pull requests touching it can never merge`,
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
    const rename = branch === 'main' ? '' : `name ${branch} in place of main under its \`on: push: branches:\`, `
    return finding(
      WORKFLOW,
      `${branch} carries no ${path}, so promotion depends on someone running \`igor reconcile\` by hand`,
      {
        by: 'command',
        what:
          (written
            ? `\`git add ${path}\` in the destination, where \`igor init\` has written it. `
            : '`igor init --force workflow` in the destination, which writes it. ') +
          `Then ${rename}commit it and merge it to ${branch}`,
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

function checkWorkflowPush({ repo, branch, protection }: Repository, text: Read<string | undefined>): Outcome {
  if ('unread' in text) return unchecked(PUSHES, text.unread)
  if (text.value === undefined) return unchecked(PUSHES, `there is no workflow to push; see "${WORKFLOW}"`)
  const blocked: string[] = []
  const reasons = protection.unread === undefined ? [] : [protection.unread]
  for (const { name, stopsWorkflow } of protection.layers) {
    if ('unread' in stopsWorkflow) reasons.push(stopsWorkflow.unread)
    else if (stopsWorkflow.value.length > 0) blocked.push(`${name} (${stopsWorkflow.value.join(', ')})`)
  }
  // Who the workflow pushes as matters only where a rule stops some people's pushes and not others'.
  const guarded = protection.unread !== undefined || protection.layers.some((layer) => layer.stopsAPush)
  const own = pushesWithAnotherCredential(text.value, repo)
  const closed = protection.layers.filter((layer) => layer.stopsEveryone).map((layer) => layer.name)
  if (guarded && own && closed.length === 0) {
    return unchecked(PUSHES, 'the workflow pushes with a credential of its own, and who holds it cannot be read')
  }
  if (blocked.length === 0) {
    return reasons.length === 0 ? pass(PUSHES, `no rule on ${branch} blocks its push`) : unchecked(PUSHES, reasons.join('; '))
  }
  return finding(
    PUSHES,
    `${own ? `no account may push past ${closed.join(' or ')}` : `GitHub Actions, which it pushes as, may not bypass ${blocked.join(' or ')}`}. The workflow's own push to ${branch} is ` +
      'blocked by the rule it exists to work around',
    {
      by: 'host',
      what:
        `add GitHub Actions to the ruleset's bypass list at ${settings(repo, 'rules')}. Where the rule is in classic branch ` +
        'protection, replace it with a ruleset that has that bypass' +
        (own ? '. Then remove the `token` or `ssh-key` from the checkout step of the workflow, so that it pushes as GitHub Actions' : ''),
    },
  )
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
  const repository: Repository = { repo, dir, branch, protection, files, writers }
  const text = await workflowText(repository, WORKFLOW_FILE)
  const checks: [string, () => Outcome | Outcome[] | Promise<Outcome | Outcome[]>][] = [
    [DIRECT, () => checkDirectPushes(repository)],
    [APPROVALS, () => checkApprovals(repository)],
    [OWNERS, () => checkCodeOwners(repository)],
    [WORKFLOW, () => checkWorkflow(repository, WORKFLOW_FILE, text)],
    [ENABLED, () => checkWorkflowEnabled(repository, WORKFLOW_FILE, text)],
    [ACTIONS, () => checkActions(repository)],
    [PUSHES, () => checkWorkflowPush(repository, text)],
    [STATE, () => checkStateBranch(repository)],
  ]
  return (await Promise.all(checks.map(([subject, check]) => attempt(subject, true, check)))).flat()
}
