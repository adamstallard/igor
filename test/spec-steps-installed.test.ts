import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { LoopTree } from '../src/loop-tree.js'
import { finishRun, type SpecRun } from '../src/spec-steps.js'
import { commit, git, openTree, upstream, workerTree, write } from './support/two-phase.js'
import { tempDir } from './tmp.js'

/**
 * Runs the real spec-check script and the real `openspec`, and is skipped where either is not
 * installed, as in CI. spec-steps.test.ts checks the same steps with fakes.
 */
const SCRIPT = join(homedir(), '.claude/skills/spec-check/scripts/spec_check.py')
const installed = existsSync(SCRIPT) && spawnSync('openspec', ['--version']).status === 0

const X = 'openspec/changes/add-x'
const DELTA = `## Purpose

Exports the invoices of one month, so that nobody has to copy them by hand.

## ADDED Requirements

### Requirement: The export holds every invoice

The export SHALL hold every invoice of the month.

#### Scenario: A month with two invoices

- **WHEN** a month has two invoices
- **THEN** the export holds both
`
const CHANGE = {
  [`${X}/proposal.md`]: '## Why\n\nPeople copy invoices by hand, which takes hours and loses some of them each month.\n\n## What Changes\n\n- Add an export of invoices.\n\n## Capabilities\n\n### New Capabilities\n\n- `invoice-export`: exports invoices\n\n### Modified Capabilities\n\nNone.\n\n## Impact\n\nNone.\n',
  [`${X}/tasks.md`]: '## 1. Build\n\n- [ ] 1.1 Write the export\n',
  [`${X}/specs/invoice-export/spec.md`]: DELTA,
}
const REPORT = Array.from({ length: 18 }, (_, n) => `[${n + 1}] nothing found`).join('\n')
const FINDING = `Finding 1 [3] ${X}/specs/invoice-export/spec.md:5
  Change: «every invoice»
  Conflicts with: none
  Why: It does not say which month.
  Who decides: author

${REPORT.replace('[3] nothing found\n', '')}`

const open: LoopTree[] = []
afterEach(async () => {
  for (const tree of open.splice(0)) await tree.release()
})

describe.skipIf(!installed)("the real script's own check of the pushed commits", () => {
  const AUTHOR = { name: 'igor[bot]', email: 'igor@example.invalid' }

  async function run(origin: string, plan: Partial<SpecRun>, work: (dir: string) => void, message = '', later?: string, reports = [REPORT]) {
    const start = git(origin, 'rev-parse', 'work')
    const dir = workerTree(origin, 'work')
    const tree = await openTree(origin, start)
    open.push(tree)
    const merge = later === undefined ? undefined : { ...(await tree.merge(later)), baseChanges: [] }
    if (later !== undefined) git(dir, 'merge', '--no-commit', '--no-ff', later)
    const before = await tree.snapshot(dir, merge?.tree ?? (await tree.treeOf(start)))
    work(dir)
    const left = [...reports]
    const steps: string[] = []
    const outcome = await finishRun(
      tree,
      { kind: 'first', phase: 'one', changes: [], answers: [], subject: 'SPEC: Export', author: AUTHOR, script: SCRIPT, others: [], ...plan },
      { directory: dir, outbox: tempDir('igor-two-phase-'), before, message, ...(merge === undefined ? {} : { merge }) },
      async (input) => {
        steps.push(input.step)
        return { result: input.step === 'read' ? (left.shift() ?? REPORT) : message }
      },
    )
    if (outcome.kind !== 'ready') throw new Error(JSON.stringify(outcome, null, 2))
    expect(await tree.push('work', outcome.head, start)).toBe('pushed')
    return { ...outcome, steps }
  }

  /** What CI runs on a pull request that is ready for review. */
  function ci(origin: string): void {
    const dir = workerTree(origin, 'work')
    const event = join(tempDir('igor-two-phase-'), 'event.json')
    const pull = { number: 1, draft: false, html_url: 'https://example.invalid/1', head: { sha: git(dir, 'rev-parse', 'HEAD'), ref: 'work' }, base: { ref: 'main' } }
    writeFileSync(event, JSON.stringify({ action: 'synchronize', pull_request: pull }))
    const env = { PATH: process.env.PATH, HOME: process.env.HOME, GITHUB_EVENT_PATH: event, GITHUB_EVENT_NAME: 'pull_request' }
    try {
      execFileSync('python3', ['-I', SCRIPT, 'ci'], { cwd: dir, env, encoding: 'utf8', stdio: 'pipe' })
    } catch (error) {
      const { stdout, stderr } = error as { stdout: string; stderr: string }
      throw new Error(`ci failed:\n${stdout}\n${stderr}`)
    }
  }

  it('passes after a first run, a clean catch-up, and a build that archives', async () => {
    const origin = upstream({ 'openspec/config.yaml': 'schema: spec-driven\n', 'README.md': 'x\n' })
    git(origin, 'branch', 'work')

    const first = await run(origin, {}, (dir) => write(dir, CHANGE), '', undefined, [FINDING])
    expect(first.steps).toEqual(['read', 'fix', 'read'])
    ci(origin)

    const later = commit(origin, { 'src/other.ts': 'o\n', 'openspec/specs/other/spec.md': '# other Specification\n\n## Purpose\n\nSomething else that the repository does, unrelated to invoices.\n\n## Requirements\n\n### Requirement: Other\n\nIt SHALL do something else.\n\n#### Scenario: Other\n\n- **WHEN** it runs\n- **THEN** it does\n' })
    await run(origin, { kind: 'catch-up', changes: ['add-x'], subject: 'Merge main into work' }, () => undefined, '', later)
    ci(origin)

    const built = await run(
      origin, { kind: 'phase-two', phase: 'two', changes: ['add-x'], subject: 'Export' },
      (dir) => write(dir, { [`${X}/tasks.md`]: '## 1. Build\n\n- [x] 1.1 Write the export\n', 'src/export.ts': 'x\n' }),
      'Requirements met: yes',
    )
    expect(built.facts).toMatchObject({ archived: ['add-x'], open: [] })
    ci(origin)
    expect(git(origin, 'ls-tree', '-r', '--name-only', 'work', '--', 'openspec/specs/invoice-export')).toBe('openspec/specs/invoice-export/spec.md')
  })

  // Without this, the test above would pass for a check that never looks.
  it('fails for a change that nobody read', () => {
    const origin = upstream({ 'openspec/config.yaml': 'schema: spec-driven\n' })
    git(origin, 'checkout', '-q', '-b', 'work')
    commit(origin, CHANGE)
    expect(() => ci(origin)).toThrow('ci failed')
  })
})
