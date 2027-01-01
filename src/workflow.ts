import { parse } from 'yaml'

/** What a workflow file does on a push to a branch, read from its text as GitHub Actions reads it. */

/** The App that Actions' own token pushes as. Its ID is the same in every repository on github.com. */
export const ACTIONS_APP = { id: 15368, slug: 'github-actions' } as const

/**
 * One of Actions' branch filters as a regular expression. Actions' glob is not a shell's: `?`
 * makes the character before it optional, `+` allows it once or more, and `*` stops at a slash where `**` does not.
 */
function filterPattern(filter: string): RegExp {
  let source = ''
  for (let i = 0; i < filter.length; i++) {
    const c = filter[i]!
    if (c === '*') {
      source += filter[i + 1] === '*' ? '.*' : '[^/]*'
      if (filter[i + 1] === '*') i++
    } else if (c === '\\' && i + 1 < filter.length) source += `\\${filter[++i]}`
    else if ((c === '?' || c === '+') && source !== '') source += c
    else if (c === '[' && filter.indexOf(']', i) > i) {
      const end = filter.indexOf(']', i)
      source += `[${filter.slice(i + 1, end).replace(/[\\^[]/g, '\\$&')}]`
      i = end
    } else source += c.replace(/[\\^$.()|[\]{}?+]/g, '\\$&')
  }
  return new RegExp(`^(?:${source})$`)
}

/** Whether an ordered list of filters selects `branch`. The last filter that matches it decides. */
function selects(filters: readonly string[], branch: string): boolean {
  let selected = false
  for (const filter of filters) {
    const negated = filter.startsWith('!')
    if (filterPattern(negated ? filter.slice(1) : filter).test(branch)) selected = !negated
  }
  return selected
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const listOf = (v: unknown): string[] | undefined => (v === undefined || v === null ? undefined : [v].flat().map(String))

export interface PushTrigger {
  /** Why a push to the branch does not start the workflow, or `undefined` where it does. */
  neverRuns?: string
  /** True where that reason is that the file is not valid YAML. */
  invalid?: boolean
  /** True where only a push that changes certain files starts it. */
  onlySomeFiles?: boolean
}

export function pushTrigger(text: string, branch: string): PushTrigger {
  let on: unknown
  try {
    const workflow: unknown = parse(text)
    on = isRecord(workflow) ? workflow['on'] : undefined
  } catch (error) {
    return { neverRuns: `it is not valid YAML: ${(error as Error).message}`, invalid: true }
  }
  const push = isRecord(on) ? on['push'] : [on].flat().includes('push') ? null : undefined
  if (push === undefined) return { neverRuns: 'it does not run on a push' }
  if (!isRecord(push)) return {}

  const branches = listOf(push['branches'])
  const ignored = listOf(push['branches-ignore'])
  if (branches !== undefined && ignored !== undefined) {
    return { neverRuns: 'it gives `push` both `branches` and `branches-ignore`, which GitHub refuses' }
  }
  if (branches !== undefined) {
    if (!selects(branches, branch)) return { neverRuns: `it runs only on a push to ${branches.join(', ')}` }
  } else if (ignored !== undefined) {
    if (selects(ignored, branch)) return { neverRuns: `it ignores a push to ${ignored.join(', ')}` }
  } else if (push['tags'] !== undefined || push['tags-ignore'] !== undefined) {
    return { neverRuns: 'it runs only on a push of a tag' }
  }
  return push['paths'] !== undefined || push['paths-ignore'] !== undefined ? { onlySomeFiles: true } : {}
}

const ACTIONS_TOKEN = /^\s*\$\{\{\s*(?:github\.token|secrets\.GITHUB_TOKEN)\s*\}\}\s*$/i
const ITSELF = /^\s*\$\{\{\s*github\.repository\s*\}\}\s*$/

const SECRET = /^\s*\$\{\{\s*secrets\.(\w+)\s*\}\}\s*$/

/** A deploy key that a job takes from a secret of its environment. Where the secret is not set, the job pushes as GitHub Actions. */
export interface DeployKey {
  environment: string
  secret: string
}

/**
 * The credential that the workflow of `repo` pushes to `repo` with. A later `git push` uses the credential that the
 * checkout step was given, so that step is what this reads.
 */
export function pushCredential(text: string, repo: string): 'GitHub Actions' | DeployKey | 'an unknown credential' {
  const workflow: unknown = parse(text)
  const jobs = isRecord(workflow) && isRecord(workflow['jobs']) ? Object.values(workflow['jobs']) : []
  const found = jobs.filter(isRecord).flatMap((job) => {
    const named = isRecord(job['environment']) ? job['environment']['name'] : job['environment']
    return (Array.isArray(job['steps']) ? job['steps'] : []).map((step: unknown) => stepCredential(step, named, repo))
  })
  return found.find((each) => each === 'an unknown credential') ?? found.find((each) => each !== undefined) ?? 'GitHub Actions'
}

function stepCredential(step: unknown, environment: unknown, repo: string): DeployKey | 'an unknown credential' | undefined {
  if (!isRecord(step) || !String(step['uses'] ?? '').startsWith('actions/checkout@') || !isRecord(step['with'])) return undefined
  const { repository, token, 'ssh-key': key } = step['with']
  if (repository !== undefined && !ITSELF.test(String(repository)) && String(repository).toLowerCase() !== repo.toLowerCase()) return undefined
  if (token !== undefined && !ACTIONS_TOKEN.test(String(token))) return 'an unknown credential'
  if (key === undefined) return undefined
  const secret = SECRET.exec(String(key))?.[1]
  // An expression in the environment's name is not evaluated here.
  if (secret === undefined || typeof environment !== 'string' || environment.includes('${{')) return 'an unknown credential'
  return { environment, secret }
}
