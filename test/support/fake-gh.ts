import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tempDir } from '../tmp.js'

/** A `gh` for PATH that answers `gh api <endpoint>` from `answers`, and logs every call it gets. */

export type Answer = { status: number; message: string } | { json: unknown }

const fileFor = (endpoint: string): string => endpoint.replace(/[^A-Za-z0-9.-]/g, '_')

/** An endpoint with no answer gets a 404, as GitHub often gives for what a login may not see. */
export function fakeGh(answers: Record<string, Answer>): { bin: string; calls: () => string[] } {
  const bin = tempDir('igor-fake-gh-')
  const log = join(bin, 'calls.log')
  for (const [endpoint, answer] of Object.entries(answers)) {
    if ('json' in answer) writeFileSync(join(bin, fileFor(endpoint)), JSON.stringify(answer.json))
    else writeFileSync(join(bin, `${fileFor(endpoint)}.failure`), `gh: ${answer.message} (HTTP ${answer.status})\n`)
  }
  writeFileSync(
    join(bin, 'gh'),
    `#!/bin/sh
echo "$*" >> '${log}'
file='${bin}'/$(printf %s "$2" | tr -c 'A-Za-z0-9.-' _)
if [ -f "$file.failure" ]; then cat "$file.failure" >&2; exit 1; fi
if [ ! -f "$file" ]; then echo 'gh: Not Found (HTTP 404)' >&2; exit 1; fi
case "$*" in
  *--slurp*) printf '['; cat "$file"; printf ']' ;;
  *) cat "$file" ;;
esac
`,
  )
  chmodSync(join(bin, 'gh'), 0o755)
  return { bin, calls: () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []) }
}

/** The rest of this file builds GitHub's answers about a repository `acme/lore` that passes every check. */

export const WORKFLOW = '.github/workflows/reconcile-on-merge.yml'
export const REPO = 'repos/acme/lore'
export const ACTIONS = { actor_id: 15368, actor_type: 'Integration', bypass_mode: 'always' }
export const DEPLOY_KEYS = { actor_id: null, actor_type: 'DeployKey', bypass_mode: 'always' }
export const ADMIN = { actor_id: 5, actor_type: 'RepositoryRole', bypass_mode: 'always' }
export const ORG_ADMIN = { actor_id: 1, actor_type: 'OrganizationAdmin', bypass_mode: 'always' }

export const NO_ACCESS: Answer = { status: 403, message: 'Resource not accessible by integration' }
export const text = (body: string): Answer => ({ json: { encoding: 'base64', content: Buffer.from(body).toString('base64') } })
export const people = (...logins: string[]): Answer => ({
  json: [
    ...logins.map((login) => ({ login, type: 'User', permissions: { push: true } })),
    { login: 'igor[bot]', type: 'Bot', permissions: { push: true } },
  ],
})
export const tree = (...paths: string[]): Answer => ({ json: { truncated: false, tree: paths.map((path) => ({ path, type: 'blob' })) } })
export const pullRequest = (parameters: Record<string, unknown> = {}, ruleset_id = 1) => ({ type: 'pull_request', ruleset_id, parameters })

/** The parts of `igor init`'s workflow that decide what the workflow pushes with. */
export const RECONCILE = `on: {push: {branches: [main]}}
jobs: {push: {environment: igor-reconcile, steps: [{uses: actions/checkout@v4, with: {ssh-key: "\${{ secrets.IGOR_RECONCILE_KEY }}"}}]}}
`
/**
 * GitHub's list of environments. `policy` is how `igor-reconcile`, which holds the key, restricts
 * branches: not at all, to protected ones, or to the list in `POLICIES`.
 */
export const environments = (policy: unknown): Answer => ({ json: { environments: [{ name: 'igor-reconcile', deployment_branch_policy: policy }] } })
export const policies = (...branch_policies: { name: string; type: string }[]): Answer => ({ json: { branch_policies } })
export const POLICIES = `${REPO}/environments/igor-reconcile/deployment-branch-policies?per_page=100`
export const SECRETS = `${REPO}/environments/igor-reconcile/secrets?per_page=100`

/** GitHub's answer to each endpoint the checks read, with those in `over` replacing or joining them. */
export function repository(over: Record<string, Answer> = {}): Record<string, Answer> {
  return {
    [REPO]: { json: { default_branch: 'main' } },
    [`${REPO}/rules/branches/main?per_page=100`]: { json: [pullRequest()] },
    [`${REPO}/rulesets/1`]: {
      json: { name: 'main', bypass_actors: [DEPLOY_KEYS], _links: { html: { href: 'https://github.com/acme/lore/rules/1' } } },
    },
    [`${REPO}/branches/main`]: { json: { protected: true, protection: { enabled: false } } },
    [`${REPO}/git/trees/main?recursive=1`]: tree(WORKFLOW, 'entries/a.md'),
    [`${REPO}/contents/${WORKFLOW}?ref=main`]: text(RECONCILE),
    [`${REPO}/environments?per_page=100`]: environments({ protected_branches: false, custom_branch_policies: true }),
    [POLICIES]: policies({ name: 'main', type: 'branch' }),
    [SECRETS]: { json: { secrets: [{ name: 'IGOR_RECONCILE_KEY' }] } },
    [`${REPO}/collaborators?permission=push&per_page=100`]: people('ann', 'Bob'),
    [`${REPO}/actions/workflows/reconcile-on-merge.yml`]: { json: { state: 'active' } },
    [`${REPO}/actions/permissions`]: { json: { enabled: true } },
    [`${REPO}/git/matching-refs/heads/igor-state`]: { json: [{ ref: 'refs/heads/igor-state' }] },
    [`${REPO}/contents/?ref=igor-state`]: { json: [] },
    ...over,
  }
}
