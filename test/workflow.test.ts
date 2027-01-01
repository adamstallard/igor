import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { pushCredential, pushTrigger } from '../src/workflow.js'

const on = (trigger: string) => `name: x\non: ${trigger}\njobs: {}\n`
const TEMPLATE = readFileSync(join(import.meta.dirname, '..', 'templates', 'reconcile-on-merge.yml'), 'utf8')

describe('whether a push to a branch starts a workflow', () => {
  it.each([
    ['push', 'main'],
    ['[pull_request, push]', 'main'],
    ['{push: }', 'main'],
    ['{push: {branches: main}}', 'main'],
    ['{push: {branches: ["release/**"]}}', 'release/a/b'],
    ['{push: {branches: ["*"]}}', 'main'],
    ['{push: {branches: ["mai?n"]}}', 'man'],
    ['{push: {branches: ["v[0-9]+.x"]}}', 'v12.x'],
    ['{push: {branches: ["**", "!old/**"]}}', 'main'],
    ['{push: {branches: ["!main", "main"]}}', 'main'],
    ['{push: {branches-ignore: [dev]}}', 'main'],
    ['{push: {tags: [v1], branches: [main]}}', 'main'],
  ])('it does with `on: %s` and %s', (trigger, branch) => {
    expect(pushTrigger(on(trigger), branch)).toEqual({})
  })

  it.each([
    ['pull_request', 'main', /does not run on a push/],
    ['{schedule: [{cron: "0 0 * * *"}]}', 'main', /does not run on a push/],
    ['{push: {branches: [main]}}', 'trunk', /only on a push to main/],
    ['{push: {branches: ["release/*"]}}', 'release/a/b', /release/],
    ['{push: {branches: ["*"]}}', 'a/b', /only/],
    ['{push: {branches: ["**/main"]}}', 'xmain', /only/],
    ['{push: {branches: ["*-stable"]}}', 'v1stable', /only/],
    ['{push: {branches: ["**", "!main"]}}', 'main', /only/],
    ['{push: {branches: ["v1.x"]}}', 'v1ax', /only/],
    ['{push: {branches-ignore: ["ma*"]}}', 'main', /ignores/],
    ['{push: {tags: [v1]}}', 'main', /tag/],
    ['{push: {branches: [main], branches-ignore: [main]}}', 'main', /both/],
    ['[', 'main', /not valid YAML/],
  ])('it does not with `on: %s` and %s', (trigger, branch, why) => {
    expect(pushTrigger(on(trigger), branch).neverRuns).toMatch(why)
  })

  it('says where only some pushes do', () => {
    expect(pushTrigger(on('{push: {paths: ["entries/**"]}}'), 'main')).toEqual({ onlySomeFiles: true })
  })

  it('reads the template `igor init` copies as running on main alone', () => {
    expect(pushTrigger(TEMPLATE, 'main')).toEqual({})
    expect(pushTrigger(TEMPLATE, 'trunk').neverRuns).toBeDefined()
  })
})

describe('what a workflow pushes with', () => {
  const checkout = (given: string) => `jobs: {a: {steps: [{uses: actions/checkout@v4, with: ${given}}]}}`
  const pushes = (workflow: string) => pushCredential(workflow, 'acme/lore')
  const keyed = (environment: string, key: string) => `jobs: {a: {${environment} steps: [{uses: actions/checkout@v4, with: {ssh-key: "${key}"}}]}}`

  it("is Actions' own token unless the checkout of its own repository names another", () => {
    expect(pushes('jobs: {}')).toBe('GitHub Actions')
    expect(pushes(checkout('{token: "${{ secrets.GITHUB_TOKEN }}"}'))).toBe('GitHub Actions')
    expect(pushes(checkout('{repository: a/b, token: "${{ secrets.PAT }}"}'))).toBe('GitHub Actions')
    for (const given of [
      '{token: "${{ secrets.PAT }}"}',
      '{token: "${{ secrets.PAT || secrets.GITHUB_TOKEN }}"}',
      '{repository: "${{ github.repository }}", token: "${{ secrets.PAT }}"}',
      '{repository: acme/lore, token: "${{ secrets.PAT }}"}',
    ]) {
      expect(pushes(checkout(given))).toBe('an unknown credential')
    }
  })

  // @scenario lore-store: A key is set
  it("is a deploy key where the checkout takes one from a secret of the job's environment", () => {
    expect(pushes(TEMPLATE)).toEqual({ environment: 'igor-reconcile', secret: 'IGOR_RECONCILE_KEY' })
    expect(pushes(keyed('environment: {name: e},', '${{ secrets.KEY }}'))).toEqual({ environment: 'e', secret: 'KEY' })
    for (const workflow of [
      keyed('', '${{ secrets.KEY }}'),
      keyed('environment: e,', '${{ vars.KEY }}'),
      keyed('environment: "${{ vars.E }}",', '${{ secrets.KEY }}'),
    ]) {
      expect(pushes(workflow)).toBe('an unknown credential')
    }
  })

  // @scenario lore-store: No key is set
  it("is Actions' own token in the workflow that init writes, where its secret is empty", () => {
    const { permissions, jobs } = parse(TEMPLATE) as { permissions: { contents: string }; jobs: { reconcile: { steps: { with?: object }[] } } }
    expect(permissions.contents).toBe('write')
    // With an empty `ssh-key`, checkout uses its `token`, which is the automatic token unless the step sets another.
    expect(Object.keys(jobs.reconcile.steps[0]!.with ?? {})).toEqual(['ssh-key'])
  })
})
