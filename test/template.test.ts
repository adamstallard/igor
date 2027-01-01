import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { resolveRole, ORG_ROLE, ROLES_DIR } from '../src/role.js'
import { tempDir } from './tmp.js'

/**
 * The workflow is the one part of Igor that runs where no test can reach it. Asserting its
 * shape here is what catches a template that parses as YAML and then fails on the destination:
 * a token the job never exports, a rejection record the commit step never stages.
 */
const path = fileURLToPath(new URL('../templates/reconcile-on-merge.yml', import.meta.url))
const source = readFileSync(path, 'utf8')
const workflow = parse(source) as {
  name: string
  on: { push?: Record<string, unknown> }
  permissions: Record<string, string>
  concurrency: { group: string; 'cancel-in-progress': boolean }
  jobs: Record<
    string,
    {
      if?: string
      permissions?: Record<string, string>
      environment?: string
      steps: { name?: string; if?: string; env?: Record<string, string>; run?: string; uses?: string; with?: Record<string, unknown> }[]
    }
  >
}

const steps = Object.values(workflow.jobs).flatMap((j) => j.steps)
const runSteps = steps.filter((s) => s.run !== undefined)
const reconcileStep = steps.find((s) => s.run?.includes('cli.ts reconcile'))
const collectStep = steps.find((s) => s.run?.includes('git diff --cached --quiet'))
const commitStep = steps.find((s) => s.run?.includes('git commit'))
const { reconcile, push } = workflow.jobs

describe('the merge-triggered workflow', () => {
  it('runs reconcile, and nothing in it promotes', () => {
    expect(reconcileStep).toBeDefined()
    expect(source).not.toContain('cli.ts promote')
  })

  it('is triggered by the merge itself', () => {
    expect(workflow.on.push?.['branches']).toContain('main')
  })

  it('reconciles on every push, with no gate on which files changed', () => {
    // A merge whose only content is a reviewer's deletion changes no entry file. Any gate on
    // changed files skips exactly the merge that has a rejection to record — and the gate has
    // four places to hide: the trigger, the job, a step, and a diff inside a step.
    expect(workflow.on.push?.['paths']).toBeUndefined()
    expect(workflow.on.push?.['paths-ignore']).toBeUndefined()
    // Igor always runs. The job that pushes runs only where Igor changed something.
    expect(reconcile?.if).toBeUndefined()
    expect(reconcile?.steps.slice(0, reconcile.steps.indexOf(collectStep!) + 1).every((s) => s.if === undefined)).toBe(true)
    expect(push?.if).toBe("needs.reconcile.outputs.changed == 'true'")
    expect(runSteps.some((s) => s.run?.includes('git diff --name-only'))).toBe(false)
  })

  // Reconciliation records on the state branch how far it has read. Without `contents: write` that fails with no error.
  it('scopes the automatic token and exports it to the step that shells gh', () => {
    expect(workflow.permissions).toEqual({ contents: 'write', 'pull-requests': 'read' })
    expect(reconcile?.permissions).toBeUndefined()
    expect(push?.permissions).toEqual({ contents: 'write' })
    expect(reconcileStep?.env?.['GH_TOKEN']).toBe('${{ secrets.GITHUB_TOKEN }}')
  })

  it('stages rejected/ alongside entries/, and stages before it tests', () => {
    // `writeRejection` writes a new file, which `git diff` cannot see until it is staged. Ask
    // the index first and the step reports "nothing to reconcile" over real promotions.
    const run = collectStep?.run ?? ''
    expect(run).toContain('rejected')
    expect(run).toContain('entries')
    expect(run.indexOf('git add -A')).toBeGreaterThan(-1)
    expect(run.indexOf('git add -A')).toBeLessThan(run.indexOf('git diff --cached --quiet'))
  })

  // @scenario lore-store: Code that reconciliation runs cannot read the key
  it("gives the key only to a job that runs none of Igor's code", () => {
    expect(JSON.stringify(reconcile)).not.toContain('IGOR_RECONCILE_KEY')
    expect(reconcile?.environment).toBeUndefined()
    const checkouts = reconcile?.steps.filter((s) => s.uses?.startsWith('actions/checkout@')) ?? []
    expect(checkouts.map((s) => s.with?.['persist-credentials'])).toEqual([false, false])
    expect(push?.steps.map((s) => s.uses ?? 'run')).toEqual(['actions/checkout@v4', 'actions/download-artifact@v4', 'run'])
    expect(JSON.stringify(push)).not.toMatch(/npm|tsx|cli\.ts|\.igor/)
  })

  /**
   * Runs the first job's script on one clone, with `wrote` standing in for reconciliation. The
   * second job's script runs on a second clone when the test calls the `push` this returns.
   */
  function handOver(wrote: (dir: string) => void) {
    const root = tempDir('igor-hand-over-')
    const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' })
    const [origin, one, two, temp] = ['origin.git', 'one', 'two', 'temp'].map((name) => join(root, name)) as [string, string, string, string]
    const script = (dir: string, run: string | undefined) =>
      execFileSync('bash', ['-e', '-c', run ?? 'false'], {
        cwd: dir,
        encoding: 'utf8',
        env: { PATH: process.env['PATH'], HOME: root, RUNNER_TEMP: temp, GITHUB_OUTPUT: join(temp, 'output') },
      })
    mkdirSync(temp)
    writeFileSync(join(temp, 'output'), '')
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin])
    execFileSync('git', ['clone', '-q', origin, one], { stdio: 'ignore' })
    git(one, 'config', 'user.name', 'a')
    git(one, 'config', 'user.email', 'a@example.com')
    mkdirSync(join(one, 'entries'))
    writeFileSync(join(one, 'entries', 'a b é.md'), 'status: provisional\n\ntext \n')
    writeFileSync(join(one, 'CODEOWNERS'), '* @ann\n')
    git(one, 'add', '-A')
    git(one, 'commit', '-qm', 'first')
    git(one, 'push', '-q', 'origin', 'HEAD:main')
    execFileSync('git', ['clone', '-q', origin, two])
    wrote(one)
    script(one, collectStep?.run)
    return {
      changed: readFileSync(join(temp, 'output'), 'utf8').trim(),
      temp,
      patch: join(temp, 'reconciled.patch'),
      push: () => script(two, commitStep?.run),
      pushed: () => git(origin, '-c', 'core.quotePath=false', 'show', '--format=', '--name-status', 'main').trim().split('\n'),
      read: (path: string) => git(origin, 'show', `main:${path}`),
    }
  }

  it('hands over exactly what reconciliation wrote, rejection records included', () => {
    const over = handOver((dir) => {
      writeFileSync(join(dir, 'entries', 'a b é.md'), 'status: active\n\ntext \n')
      mkdirSync(join(dir, 'rejected'))
      writeFileSync(join(dir, 'rejected', 'b.md'), 'no newline at the end')
    })
    expect(over.changed).toBe('changed=true')
    over.push()
    expect(over.pushed()).toEqual(['M\tentries/a b é.md', 'A\trejected/b.md'])
    expect(over.read('entries/a b é.md')).toBe('status: active\n\ntext \n')
    expect(over.read('rejected/b.md')).toBe('no newline at the end')
  })

  it('pushes nothing where reconciliation wrote nothing', () => {
    expect(handOver(() => {}).changed).toBe('')
  })

  // @scenario lore-store: Only changes to lore are pushed
  it('pushes only lore, whatever the patch holds', () => {
    const over = handOver((dir) => writeFileSync(join(dir, 'entries', 'a b é.md'), 'status: active\n'))
    const add = (path: string) => `diff --git a/${path} b/${path}\nnew file mode 100644\n--- /dev/null\n+++ b/${path}\n@@ -0,0 +1 @@\n+x\n`
    const moved = 'diff --git a/CODEOWNERS b/entries/owners\nsimilarity index 100%\nrename from CODEOWNERS\nrename to entries/owners\n'
    writeFileSync(over.patch, readFileSync(over.patch, 'utf8') + add('.github/workflows/steal.yml') + moved)
    over.push()
    expect(over.pushed()).toEqual(['M\tentries/a b é.md', 'A\tentries/owners'])
    expect(over.read('CODEOWNERS')).toBe('* @ann\n')
    writeFileSync(over.patch, add('.git/hooks/pre-push'))
    expect(over.push).toThrow()
  })

  // @scenario lore-store: What reconciliation hands over copies a file from outside the lore
  it.each([
    ["the checkout's configuration, which holds a token", () => '.git/config'],
    ['a file outside the checkout, such as the key', (temp: string) => join(temp, 'key')],
    ['a file above the checkout', () => '../temp/key'],
  ])('refuses a patch that copies %s', (_, source) => {
    const over = handOver((dir) => writeFileSync(join(dir, 'entries', 'a b é.md'), 'status: active\n'))
    writeFileSync(join(over.temp, 'key'), 'PRIVATE')
    const from = source(over.temp)
    writeFileSync(over.patch, `diff --git a/${from} b/entries/leak.md\nsimilarity index 100%\ncopy from ${from}\ncopy to entries/leak.md\n`)
    expect(over.push).toThrow()
    expect(over.pushed()).toEqual(['A\tCODEOWNERS', 'A\tentries/a b é.md'])
  })

  it('pushes the removal of the last entry', () => {
    const emptied = handOver((dir) => execFileSync('git', ['-C', dir, 'rm', '-q', '--cached', 'entries/a b é.md']))
    writeFileSync(emptied.patch, 'diff --git a/entries/a b é.md b/entries/a b é.md\ndeleted file mode 100644\n--- a/entries/a b é.md\n+++ /dev/null\n@@ -1,3 +0,0 @@\n-status: provisional\n-\n-text \n')
    emptied.push()
    expect(emptied.pushed()).toEqual(['D\tentries/a b é.md'])
  })

  it('serializes, so two merges close together cannot race on the push', () => {
    expect(workflow.concurrency.group).toBeTruthy()
    expect(workflow.concurrency['cancel-in-progress']).toBe(false)
  })

  it('is named for what it does', () => {
    expect(workflow.name).toBe('Reconcile merged lore')
  })
})

/**
 * The org role Igor ships is the action space every worker in a new store starts with, and it
 * reaches an operator by being copied rather than by being called — so nothing else here would
 * notice it becoming a file that no longer parses, or a list that quietly grew.
 */
const orgTemplate = fileURLToPath(new URL('../templates/org.yaml', import.meta.url))

function storeWithOrgBase(): string {
  const dir = tempDir('igor-org-template-')
  mkdirSync(join(dir, ROLES_DIR), { recursive: true })
  copyFileSync(orgTemplate, join(dir, ROLES_DIR, `${ORG_ROLE}.yaml`))
  return dir
}

describe('the shipped org role', () => {
  it('loads as a role of its own', () => {
    const { role } = resolveRole(storeWithOrgBase(), ORG_ROLE)

    expect(role.instructions.join('\n')).not.toBe('')
    expect(role.lane.labels?.excludes?.length).toBeGreaterThan(0)
  })

  it('merges as the base a role inherits without saying so', () => {
    const dir = storeWithOrgBase()
    writeFileSync(join(dir, ROLES_DIR, 'derived.yaml'), 'allow: [comment]\n')

    const { role, from } = resolveRole(dir, 'derived')

    expect(role.extends).toEqual([ORG_ROLE])
    expect(from['commands']).toBe(ORG_ROLE)
    expect(role.commands).toEqual(resolveRole(dir, ORG_ROLE).role.commands)
  })

  it('is a ceiling: a role may drop one of its commands and may not add one', () => {
    const dir = storeWithOrgBase()
    writeFileSync(join(dir, ROLES_DIR, 'narrower.yaml'), 'commands: ["git log:*"]\n')
    writeFileSync(join(dir, ROLES_DIR, 'wider.yaml'), 'commands: ["npm test:*"]\n')

    expect(resolveRole(dir, 'narrower').role.commands).toEqual(['git log:*'])
    expect(() => resolveRole(dir, 'wider')).toThrow(/widens commands/)
  })

  it('carries what a worker cannot otherwise reach', () => {
    expect(resolveRole(storeWithOrgBase(), ORG_ROLE).role.commands).toEqual([
      'git rm:*',
      'git mv:*',
      'git log:*',
      'git show:*',
      'git blame:*',
    ])
  })

  it('excludes, by name, everything the requirement excludes by name', () => {
    // Each of these was left out for its own reason, and the list is the one thing in the
    // template an operator inherits without reading. Widening it has to be deliberate.
    const { commands } = resolveRole(storeWithOrgBase(), ORG_ROLE).role
    for (const excluded of ['rm:*', 'git commit:*', 'git push:*', 'node:*', 'npx:*', 'curl', 'sh', 'bash', 'cat', 'grep', 'find']) {
      expect(commands, `${excluded} is in the shipped commands`).not.toContain(excluded)
    }
  })

  it('opens the commands block with the model rather than with a prohibition', () => {
    // The wording is the deliverable: the last clause is what stops an operator reaching for
    // `git commit`, and it is the reason the requirement does not give.
    expect(readFileSync(orgTemplate, 'utf8')).toContain(
      [
        '# Igor reads this working directory and publishes what it finds, so nothing below needs',
        '# to stage or commit. A file the worker writes is read as untracked; `git rm` and',
        '# `git mv` stage themselves; and a committed change is one `git status` no longer',
        '# reports, so committing hides the worker\'s own work rather than finishing it.',
        'commands:',
      ].join('\n'),
    )
  })
})
