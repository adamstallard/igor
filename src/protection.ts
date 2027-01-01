import { gh, GhError, ghPaginated } from './gh.js'
import { ACTIONS_APP } from './workflow.js'

/** What guards a branch on GitHub, read from its rulesets and from classic branch protection. */

/** Something read from GitHub, or why it could not be, with GitHub's own words where it refused. */
export type Read<T> = { value: T } | { unread: string; refusal?: string }

/** The result of `read`. Where GitHub refuses it, the reason returned names `needs`, the access it takes. */
export async function attemptRead<T>(read: () => Promise<T>, needs: string): Promise<Read<T>> {
  try {
    return { value: await read() }
  } catch (error) {
    if (!(error instanceof GhError)) throw error
    if (isUnanswered(error)) return { unread: `GitHub did not answer: ${error.message}` }
    return { unread: `this needs ${needs}, which the \`gh\` credential may lack: ${error.message}`, refusal: error.message }
  }
}

/** A failure that says nothing about the setting or the credential's access to it. */
export const isUnanswered = (error: GhError): boolean =>
  error.status === undefined || error.status >= 500 || error.status === 429 || /rate limit/i.test(error.message)

/** Whose push to the default branch a check asks about. */
export type Pusher = 'administrators' | 'the write role' | 'a person' | 'GitHub Actions' | 'a deploy key' | 'an unknown credential'

/** One ruleset, or classic protection, as far as it governs the branch. */
export interface Layer {
  /** Its name, with a link where GitHub gives one, so that a person can find it. */
  name: string
  /** True for classic branch protection. It has no bypass list for administrators: a setting decides whether it binds them. */
  classic: boolean
  requiresPullRequest: boolean
  /** Whether it refuses every update to the branch, pushed or merged, by somebody who may not bypass it. */
  closesTheBranch: boolean
  /** How many approving reviews it asks for. */
  approvals: number
  codeOwners: boolean
  /** What lets an administrator push past it: entries of its bypass list, or classic protection's `enforce_admins`, where it is off. */
  openings: string[]
  /** Who may push past its pull-request rule, leaving out administrators. The write role is listed if it may. */
  othersBypass: string[]
  /** The rules that refuse `who`'s push straight to the branch, or why that is not known. Empty where none does. */
  stops: (who: Pusher) => Read<string[]>
}

export interface Protection {
  layers: Layer[]
  /** Why part of the protection could not be read, so that `layers` may not be all of it. */
  unread?: string
  /** What GitHub said where it offers this repository no branch protection. */
  unavailable?: string
}

interface Actor {
  actor_id: number | null
  actor_type: string
  bypass_mode?: string
}

interface Rule {
  type: string
  ruleset_id: number
  parameters?: { required_approving_review_count?: number; require_code_owner_review?: boolean }
}

interface Ruleset {
  name: string
  bypass_actors?: Actor[]
  _links?: { html?: { href?: string } }
}

/**
 * Rules that refuse a new commit pushed straight to the branch. The reconciliation workflow pushes
 * such a commit, with no signature and no status check yet run on it.
 */
const STOPS_A_PUSH = [
  'pull_request',
  'update',
  'required_status_checks',
  'required_deployments',
  'merge_queue',
  'required_signatures',
  'workflows',
  'code_scanning',
]
/** Rules that let an ordinary push through. Whether a type in neither list stops a push is reported as unknown. */
const LETS_A_PUSH_BY = ['deletion', 'non_fast_forward', 'creation', 'required_linear_history', 'copilot_code_review']

/** GitHub's numbers for its own roles that can push. */
const MAINTAIN_ROLE = 2
const ADMIN_ROLE = 5
const WRITE_ROLE = 4
export const WRITERS = 'the write role'
const ROLES: Record<number, string> = { [MAINTAIN_ROLE]: 'the maintain role', [WRITE_ROLE]: WRITERS, [ADMIN_ROLE]: 'the administrator role' }

const isAdmin = (a: Actor): boolean =>
  a.actor_type === 'OrganizationAdmin' ||
  a.actor_type === 'EnterpriseOwner' ||
  (a.actor_type === 'RepositoryRole' && a.actor_id === ADMIN_ROLE)

const isActions = (a: Actor): boolean => a.actor_type === 'Integration' && a.actor_id === ACTIONS_APP.id

/** Whether an entry of a bypass list lets `who` push, or `undefined` where that is not known. */
function lets(a: Actor, who: Pusher): boolean | undefined {
  const role = a.actor_type === 'RepositoryRole'
  switch (who) {
    case 'administrators':
      // A bypass for the maintain or write role covers the roles above it. Whether a bypass for a custom role covers administrators is not known.
      return isAdmin(a) || (role && (a.actor_id ?? 0) in ROLES) || (role ? undefined : false)
    case 'the write role':
      return role && a.actor_id === WRITE_ROLE
    case 'a person':
      return a.actor_type !== 'Integration' && a.actor_type !== 'DeployKey'
    case 'GitHub Actions':
      // The workflow's token holds no repository role, so an entry for one does not let its push through.
      return isActions(a)
    case 'a deploy key':
      return a.actor_type === 'DeployKey'
    case 'an unknown credential':
      return undefined
  }
}

/** A name for an actor. GitHub gives most of them as a number, so a person looks that up on the ruleset's page. */
function nameOf(a: Actor): string {
  if (isActions(a)) return 'GitHub Actions'
  if (a.actor_type === 'OrganizationAdmin') return 'organization administrators'
  if (a.actor_type === 'EnterpriseOwner') return 'enterprise owners'
  if (a.actor_type === 'DeployKey') return 'deploy keys'
  if (a.actor_type === 'RepositoryRole') return ROLES[a.actor_id ?? 0] ?? `custom role ${a.actor_id}`
  const kind = { Integration: 'App', Team: 'team', User: 'person' }[a.actor_type] ?? a.actor_type
  return `${kind} ${a.actor_id}`
}

function rulesetLayer(rules: readonly Rule[], id: number, ruleset: Read<Ruleset>): Layer {
  const definition = 'value' in ruleset ? ruleset.value : undefined
  const link = definition?._links?.html?.href
  const name = `ruleset "${definition?.name ?? id}"${link === undefined ? '' : ` (${link})`}`
  const reviews = rules.filter((r) => r.type === 'pull_request').map((r) => r.parameters)
  const types = rules.map((r) => r.type)
  const stops = types.filter((type) => STOPS_A_PUSH.includes(type))
  const unknown = types.filter((type) => !STOPS_A_PUSH.includes(type) && !LETS_A_PUSH_BY.includes(type))
  const common = {
    name,
    classic: false,
    // A merge queue takes only pull requests.
    requiresPullRequest: reviews.length > 0 || types.includes('merge_queue'),
    closesTheBranch: types.includes('update'),
    approvals: Math.max(0, ...reviews.map((p) => p?.required_approving_review_count ?? 0)),
    codeOwners: reviews.some((p) => p?.require_code_owner_review === true),
  }

  const listed = definition?.bypass_actors
  if (listed === undefined) {
    // GitHub leaves the list out for a reader who may not see it, so a missing list is not an empty one.
    const unread =
      'unread' in ruleset ? ruleset.unread : `GitHub left the bypass list out of ${name}; reading it needs ${ADMINISTERS}`
    return { ...common, openings: [], othersBypass: [], stops: () => (stops.length + unknown.length === 0 ? { value: [] } : { unread }) }
  }

  // An actor whose bypass mode is `pull_request` may merge a pull request past the rules, and not push past them.
  const actors = listed.filter((a) => a.bypass_mode !== 'pull_request')
  return {
    ...common,
    openings: actors.filter((a) => lets(a, 'administrators') === true).map(nameOf),
    othersBypass: actors.filter((a) => !isAdmin(a)).map(nameOf),
    stops: (who) => {
      if (stops.length + unknown.length === 0 || actors.some((a) => lets(a, who) === true)) return { value: [] }
      const unsure = actors.find((a) => lets(a, who) === undefined)
      if (unsure !== undefined) return { unread: `${name} lets ${nameOf(unsure)} bypass it, and whether that covers ${who} is not known` }
      if (stops.length === 0) return { unread: `${name} has a rule this command cannot judge: ${unknown.join(', ')}` }
      return { value: stops }
    },
  }
}

interface Named {
  users?: { login: string }[]
  teams?: { slug: string }[]
  apps?: { slug: string }[]
}

interface Classic {
  enforce_admins?: { enabled: boolean }
  required_pull_request_reviews?: {
    required_approving_review_count?: number
    require_code_owner_reviews?: boolean
    bypass_pull_request_allowances?: Named
  }
  restrictions?: Named
  required_status_checks?: { contexts?: unknown[]; checks?: unknown[] }
  required_signatures?: { enabled: boolean }
  lock_branch?: { enabled: boolean }
}

function classicLayer(classic: Classic): Layer {
  const reviews = classic.required_pull_request_reviews
  const allowed = reviews?.bypass_pull_request_allowances
  const holdsActions = (named: Named | undefined) => named?.apps?.some((a) => a.slug === ACTIONS_APP.slug) === true
  // Requiring status checks and naming none leaves a push nothing to fail.
  const checks = [...(classic.required_status_checks?.contexts ?? []), ...(classic.required_status_checks?.checks ?? [])]
  const othersBypass = [
    ...(allowed?.users ?? []).map((u) => `person ${u.login}`),
    ...(allowed?.teams ?? []).map((t) => `team ${t.slug}`),
    ...(allowed?.apps ?? []).map((a) => `App ${a.slug}`),
  ]
  const stops: string[] = []
  if (reviews !== undefined) stops.push('pull_request')
  if (classic.restrictions !== undefined) stops.push('restrictions')
  if (checks.length > 0) stops.push('required_status_checks')
  if (classic.required_signatures?.enabled === true) stops.push('required_signatures')
  if (classic.lock_branch?.enabled === true) stops.push('lock_branch')
  const bindsAdmins = classic.enforce_admins?.enabled === true
  // `restrictions` names who may push, so it stops only the others.
  const stopsEveryone = bindsAdmins && stops.some((rule) => (rule === 'pull_request' ? othersBypass.length === 0 : rule !== 'restrictions'))
  return {
    name: 'classic branch protection',
    classic: true,
    requiresPullRequest: reviews !== undefined,
    closesTheBranch: classic.lock_branch?.enabled === true,
    approvals: reviews?.required_approving_review_count ?? 0,
    codeOwners: reviews?.require_code_owner_reviews === true,
    openings: bindsAdmins ? [] : ['"Do not allow bypassing the above settings"'],
    othersBypass,
    stops: (who) => {
      if (who === 'administrators' || who === 'a person') return { value: bindsAdmins ? stops : [] }
      if (who === 'GitHub Actions') {
        const named = { pull_request: allowed, restrictions: classic.restrictions }
        return { value: stops.filter((rule) => !(rule in named && holdsActions(named[rule as keyof typeof named]))) }
      }
      if (who === 'the write role' || stops.length === 0 || stopsEveryone) return { value: stops }
      return { unread: `whether classic branch protection lets ${who} past is not known` }
    },
  }
}

export async function readProtection(repo: string, branch: string): Promise<Protection> {
  const at = `repos/${repo}/branches/${encodeURIComponent(branch)}`
  const [rules, summary] = await Promise.all([
    attemptRead(
      () => ghPaginated<Rule>(['api', `repos/${repo}/rules/branches/${encodeURIComponent(branch)}?per_page=100`]),
      'read access to the repository',
    ),
    attemptRead(
      () => gh<{ protected?: boolean; protection?: { enabled?: boolean } }>(['api', at]),
      'read access to the repository',
    ),
  ])

  // `protected` covers rulesets too, so where it is false there is no protection of either kind. On
  // an account whose plan gives a private repository no protection, the rules endpoint refuses even
  // an administrator, and the branch is still readable.
  if ('unread' in rules && 'value' in summary && summary.value.protected === false) {
    return rules.refusal === undefined ? { layers: [] } : { layers: [], unavailable: rules.refusal }
  }

  const layers: Layer[] = []
  const unread: string[] = []
  if ('unread' in rules) unread.push(rules.unread)
  else {
    const ids = [...new Set(rules.value.map((rule) => rule.ruleset_id))]
    layers.push(
      ...(await Promise.all(
        ids.map(async (id) =>
          rulesetLayer(rules.value.filter((rule) => rule.ruleset_id === id), id, await attemptRead(() => gh<Ruleset>(['api', `repos/${repo}/rulesets/${id}`]), ADMINISTERS)),
        ),
      )),
    )
  }

  // The endpoint for classic protection answers 404 both where there is none and where it is hidden.
  // So the branch's own `protection.enabled`, which any reader sees, decides whether to ask it.
  if ('unread' in summary) unread.push(summary.unread)
  else if (summary.value.protection?.enabled !== false) {
    const classic = await attemptRead(() => gh<Classic>(['api', `${at}/protection`]), ADMINISTERS)
    if ('unread' in classic) unread.push(classic.unread)
    else layers.push(classicLayer(classic.value))
  }
  return { layers, ...(unread.length === 0 ? {} : { unread: unread.join('; ') }) }
}

/** The access GitHub asks for before it shows classic protection or a ruleset's bypass list. */
export const ADMINISTERS = 'administrative access to the repository'
