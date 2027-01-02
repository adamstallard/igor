import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PullReading } from '../src/phases.js'
import { tempDir } from './tmp.js'

const listed = vi.hoisted(() => ({ pulls: [] as unknown[] }))
vi.mock('../src/gh.js', async (actual) => ({
  ...(await actual<typeof import('../src/gh.js')>()),
  ghPaginated: async () => listed.pulls,
}))
const { GitHubPulls } = await import('../src/github-pulls.js')

/** The repository that stands in for github.com/o/r. */
let origin: string
/** Where the temporary directories of the code under test go. */
let scratch: string

const git = (...args: string[]): string =>
  execFileSync('git', ['-C', origin, '-c', 'user.name=t', '-c', 'user.email=t@localhost.invalid', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
  }).trim()

function commit(files: Record<string, string>, message = 'work'): string {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(origin, path)), { recursive: true })
    writeFileSync(join(origin, path), content)
  }
  git('add', '-A')
  git('commit', '-q', '-m', message)
  return git('rev-parse', 'HEAD')
}

beforeEach(() => {
  origin = tempDir('igor-origin-')
  scratch = tempDir('igor-scratch-')
  git('init', '-q', '-b', 'main')
  git('config', 'maintenance.auto', 'false')
  commit({ 'a.md': '1\n2\n3\n4\n5\n6\n7\n8\n9\n' })
  vi.stubEnv('TMPDIR', scratch)
  vi.stubEnv('GIT_CONFIG_COUNT', '1')
  vi.stubEnv('GIT_CONFIG_KEY_0', `url.file://${origin}.insteadOf`)
  vi.stubEnv('GIT_CONFIG_VALUE_0', 'https://github.com/o/r.git')
})
afterEach(() => {
  vi.unstubAllEnvs()
  expect(readdirSync(scratch).filter((name) => name.startsWith('igor-tree-')), 'the bare repository is removed').toEqual([])
})

const host = () => new GitHubPulls({ account: { login: 'igor-x[bot]', id: 99 }, role: 'x' }, async () => 'ghs_app')

/** Which of `shas` are clean merges on pull request 40, whose head is the branch `spec`. */
async function clean(...shas: string[]): Promise<string[]> {
  git('update-ref', 'refs/pull/40/head', 'spec')
  const pull = { repo: 'o/r', number: 40, base: 'main' } as PullReading
  const merges = shas.map((sha) => ({ sha, parents: [], message: '', own: false, at: '', onBranch: true }))
  return [...(await host().cleanMerges(pull, merges))]
}

/** The branch `spec` edits one end of the file and `main` the other, or the same line where they conflict. */
function diverge(conflict = false): void {
  git('checkout', '-q', '-b', 'spec')
  commit({ 'a.md': 'spec\n2\n3\n4\n5\n6\n7\n8\n9\n' })
  git('checkout', '-q', 'main')
  commit({ 'a.md': conflict ? 'main\n2\n3\n4\n5\n6\n7\n8\n9\n' : '1\n2\n3\n4\n5\n6\n7\n8\nmain\n' })
  git('checkout', '-q', 'spec')
}

describe('which merges of the base are clean', () => {
  // @scenario two-phase-workflow: A clean merge of the base keeps an approval
  it("is one whose tree is git's own merge of its parents", async () => {
    diverge()
    git('merge', '-q', '--no-edit', 'main')
    const merge = git('rev-parse', 'HEAD')
    expect(await clean(merge)).toEqual([merge])
  })

  // @scenario two-phase-workflow: A resolved conflict ends an approval
  it('is not one whose conflict somebody resolved', async () => {
    diverge(true)
    expect(() => git('merge', '-q', '--no-edit', 'main')).toThrow()
    expect(await clean(commit({ 'a.md': 'both\n2\n3\n4\n5\n6\n7\n8\n9\n' }))).toEqual([])
  })

  it('is not one that carries an edit of its own, though nothing conflicted', async () => {
    diverge()
    git('merge', '-q', '--no-commit', 'main')
    expect(await clean(commit({ 'openspec/changes/x/tasks.md': 'slipped in\n' }))).toEqual([])
  })

  it('is not one that brings in something other than the base', async () => {
    diverge()
    git('checkout', '-q', '-b', 'other')
    commit({ 'b.md': 'not on main\n' })
    git('checkout', '-q', 'spec')
    git('merge', '-q', '--no-ff', '--no-edit', 'other')
    expect(await clean(git('rev-parse', 'HEAD'))).toEqual([])
  })

  it('is not one with the base as its first parent, a commit of one parent, or a merge of three', async () => {
    diverge()
    const plain = git('rev-parse', 'HEAD')
    const main = git('rev-parse', 'main')
    git('merge', '-q', '--no-edit', 'main')
    const tree = git('rev-parse', 'HEAD^{tree}')
    const swapped = git('commit-tree', tree, '-p', main, '-p', plain, '-m', 'swapped')
    const three = git('commit-tree', tree, '-p', plain, '-p', main, '-p', `${main}~1`, '-m', 'three')
    git('update-ref', 'refs/heads/spec', git('commit-tree', tree, '-p', swapped, '-p', three, '-m', 'holds both'))
    expect(await clean(plain, swapped, three)).toEqual([])
  })

  it('is not one that joins histories with nothing in common, which git refuses to merge by itself', async () => {
    git('checkout', '-q', '--orphan', 'spec')
    commit({ 'b.md': 'from nothing\n' })
    git('merge', '-q', '--no-edit', '--allow-unrelated-histories', '-X', 'ours', 'main')
    expect(await clean(git('rev-parse', 'HEAD'))).toEqual([])
  })

  it('throws for a commit that the branch does not have, and where the base is gone', async () => {
    diverge()
    await expect(clean('1'.repeat(40))).rejects.toThrow()
    git('branch', '-D', 'main')
    await expect(clean(git('rev-parse', 'HEAD'))).rejects.toThrow()
  })

  it('runs no program that the branch, the host or a template names, and heeds no attribute of the branch', async () => {
    const marker = join(tempDir('igor-marker-'), 'ran')
    const program = join(tempDir('igor-program-'), 'program')
    writeFileSync(program, `#!/bin/sh\ntouch '${marker}'\nexit 0\n`)
    chmodSync(program, 0o755)
    const home = tempDir('igor-home-')
    const hooks = join(home, 'template', 'hooks')
    mkdirSync(hooks, { recursive: true })
    for (const hook of ['reference-transaction', 'post-merge']) {
      writeFileSync(join(hooks, hook), `#!/bin/sh\ntouch '${marker}'\n`)
      chmodSync(join(hooks, hook), 0o755)
    }
    writeFileSync(join(home, 'gitconfig'), `[merge "evil"]\n\tdriver = ${program}\n[core]\n\thooksPath = ${hooks}\n`)
    vi.stubEnv('GIT_CONFIG_GLOBAL', join(home, 'gitconfig'))
    vi.stubEnv('GIT_TEMPLATE_DIR', join(home, 'template'))

    commit({ '.gitattributes': 'a.md merge=evil\nb.md merge=union\n', 'b.md': '1\n' })
    git('checkout', '-q', '-b', 'spec')
    commit({ 'a.md': 'spec\n2\n3\n4\n5\n6\n7\n8\n9\n', 'b.md': 'spec\n' })
    git('checkout', '-q', 'main')
    commit({ 'a.md': '1\n2\n3\n4\n5\n6\n7\n8\nmain\n', 'b.md': 'main\n' })
    git('checkout', '-q', 'spec')
    // In this ordinary checkout `merge=union` applies, so git keeps both sides of b.md and reports no
    // conflict. The code under test must not apply it, and so must find the conflict.
    git('merge', '-q', '--no-edit', 'main')
    expect(await clean(git('rev-parse', 'HEAD'))).toEqual([])
    expect(existsSync(marker)).toBe(false)
  })
})

describe('the other open pull requests', () => {
  const pull = (number: number, over: Record<string, unknown> = {}) => ({
    number, title: `T${number}`, body: null, head: { repo: { id: 5 } }, base: { ref: 'main', repo: { id: 5 } }, ...over,
  })

  // @scenario two-phase-workflow: A conflict with another specification is found
  // @scenario two-phase-workflow: A stranger's pull request is left out
  it("gives the diff under openspec/ of the repository's own, and counts a fork's", async () => {
    git('checkout', '-q', '-b', 'theirs')
    commit({ 'openspec/changes/y/spec.md': 'The Igor SHALL wait.\n', 'src/a.ts': 'code\n' })
    git('update-ref', 'refs/pull/7/head', 'HEAD')
    git('checkout', '-q', 'main')
    // Landed on the base since, so not the pull request's doing.
    commit({ 'openspec/specs/z/spec.md': 'on main\n' })
    listed.pulls = [pull(40), pull(7), pull(8, { head: { repo: { id: 6 } } }), pull(9, { head: { repo: null } })]

    const { pulls, leftOut } = await host().othersOpen('o/r', 40)
    expect(leftOut).toBe(2)
    expect(pulls.map((p) => [p.number, p.title, p.body])).toEqual([[7, 'T7', '']])
    expect(pulls[0]?.diff).toContain('+The Igor SHALL wait.')
    expect(pulls[0]?.diff).not.toMatch(/src\/a\.ts|on main/)
  })

  it('throws where one cannot be fetched, rather than leaving it out unsaid', async () => {
    listed.pulls = [pull(7)]
    await expect(host().othersOpen('o/r')).rejects.toThrow()
  })
})
