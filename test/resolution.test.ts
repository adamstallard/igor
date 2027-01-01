import { execFileSync } from 'node:child_process'
import { chmodSync, renameSync, rmSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { CloneProvider } from '../src/worktree.js'
import { forked, git, put, run, sent } from './run-in-clone.js'
import { tempDir } from './tmp.js'

type Side = (dir: string) => void

/** Twenty lines, with each of `changed` in place of the line at its number. */
const lines = (...changed: [number, string][]): string => {
  const all = Array.from({ length: 20 }, (_, i) => `line ${i + 1}\n`)
  for (const [at, text] of changed) all[at - 1] = `${text}\n`
  return all.join('')
}
const writes = (files: Record<string, string>): Side => (dir) => put(dir, files)
const all = (...sides: Side[]): Side => (dir) => sides.forEach((side) => side(dir))
const removes = (path: string): Side => (dir) => rmSync(join(dir, path))
const runs = (...args: string[]): Side => (dir) => void git(dir, ...args)

/** `both.md` conflicts. Both sides change `clean.md`, and the merge combines the two. */
const FIRST = { 'both.md': 'first\n', 'clean.md': lines() }
const OURS = { 'both.md': 'ours\n', 'clean.md': lines([1, 'ours']) }
const THEIRS = { 'both.md': 'theirs\n', 'clean.md': lines([20, 'theirs']) }
const MERGED = { 'clean.md': lines([1, 'ours'], [20, 'theirs']) }
const RESOLVED = { 'both.md': 'ours and theirs\n' }

const resolve = (work: Side, { first = writes(FIRST), ours = writes(OURS), theirs = writes(THEIRS) } = {}, declares?: Side) =>
  run(forked(first, ours, theirs), {
    catchUp: true,
    work: (dir, outbox) => {
      work(dir)
      declares?.(outbox)
    },
  })
const blob = (content: string): string =>
  execFileSync('git', ['hash-object', '--stdin'], { input: content, encoding: 'utf8' }).trim()
const declaring = (path: string, discards: string): Side =>
  writes({ 'reverts.json': JSON.stringify({ reverts: [{ path, discards }] }) })

describe('a merge the worker abandoned', () => {
  const abort = runs('merge', '--abort')
  // @scenario task-execution: The worker abandons the merge
  it.each<[string, Side]>([
    ['git merge --abort', abort],
    ['git merge --abort, then an unrelated edit', all(abort, writes({ 'new.md': 'new\n' }))],
    ['git merge --abort, then its own version of the conflict', all(abort, writes(RESOLVED))],
    ['git merge --abort, then a commit', all(abort, writes(RESOLVED), runs('commit', '-qam', 'mine'))],
    ['git merge --abort, then an index command', all(abort, runs('rm', '-q', '--cached', 'clean.md'))],
    ['git merge --abort on a commit with no branch', all(abort, runs('checkout', '-q', '--detach'), writes(RESOLVED))],
    ['git reset --hard, then an edit', all(runs('reset', '-q', '--hard'), writes(RESOLVED))],
    ['a resolution, then git reset', all(writes(RESOLVED), runs('reset', '-q'))],
    ['git reset --hard onto the base', runs('reset', '-q', '--hard', 'MERGE_HEAD')],
    [
      'git reset --hard onto the base, then a commit',
      all(runs('reset', '-q', '--hard', 'MERGE_HEAD'), writes(RESOLVED), runs('commit', '-qam', 'mine')),
    ],
    ['git merge --abort, then a whole rebase', all(abort, runs('rebase', '-q', '-X', 'theirs', 'FETCH_HEAD'))],
    // Git drops a merge in progress when a new branch is checked out, and the commit has one parent.
    ['git checkout -b, then a commit', all(writes(RESOLVED), runs('add', '-A'), runs('checkout', '-qb', 'mine'), runs('commit', '-qm', 'mine'))],
  ])('is not published, and the handoff says so: %s', async (_how, work) => {
    const { published, last } = await resolve(work)
    expect(published).toEqual([])
    expect(last).toContain('the worker ran a git command that cancelled the merge of main into #5 or dropped the commits of #5, so nothing was published')
  })

  it.each(['MERGE_HEAD', 'logs/HEAD', 'HEAD'])('is not waited for where the worker left a pipe as .git/%s', async (name) => {
    const { published, last } = await resolve((dir) => {
      abort(dir)
      rmSync(join(dir, '.git', name), { force: true })
      execFileSync('mkfifo', [join(dir, '.git', name)])
    })
    expect(published).toEqual([])
    expect(last).toContain('cancelled the merge of main into #5')
  })
})

describe('a merge the worker finished', () => {
  const commit = all(writes(RESOLVED), runs('add', '-A'), runs('commit', '-qm', 'resolved'))
  // @scenario task-execution: The worker commits the merge
  it.each<[string, Side, Record<string, string>]>([
    ['left for the Igor to commit', writes(RESOLVED), {}],
    ['committed', commit, {}],
    ['committed, then edited', all(commit, writes({ 'new.md': 'new\n' })), { 'new.md': 'new\n' }],
    ['committed, and its branch then left', all(commit, runs('checkout', '-q', '--detach')), {}],
    ['committed, and its refs then packed', all(commit, runs('pack-refs', '--all')), {}],
    ['committed, and then on a branch named beyond ASCII', all(commit, runs('checkout', '-qb', 'übung')), {}],
    ['committed, and then on a branch of its own', all(commit, runs('checkout', '-qb', 'mine/too')), {}],
  ])('is published where it is %s', async (_how, work, more) => {
    const { published } = await resolve(work)
    expect(published.map(sent)).toEqual([{ ...RESOLVED, ...MERGED, ...more }])
  })
})

// @scenario task-execution: The worker commits the merge
it.each<[string, string, string]>([
  ['log no refs', 'core.logAllRefUpdates', 'false'],
  ['keep refs in a table', 'init.defaultRefFormat', 'reftable'],
])('publishes a merge the worker committed where the settings of the machine %s', async (_what, key, value) => {
  const from = forked(writes(FIRST), writes(OURS), writes(THEIRS))
  const global = join(tempDir('igor-resolution-config-'), 'gitconfig')
  const settings = {
    'user.name': 't',
    'user.email': 't@example.test',
    [`url.file://${from}/.insteadOf`]: 'https://github.com/o/r.git',
    [key]: value,
  }
  for (const [name, to] of Object.entries(settings)) execFileSync('git', ['config', '--file', global, name, to])
  vi.stubEnv('GIT_CONFIG_GLOBAL', global)
  try {
    const { published } = await run(from, {
      catchUp: true,
      trees: new CloneProvider(),
      work: (dir) => {
        put(dir, RESOLVED)
        git(dir, 'commit', '-qam', 'resolved')
      },
    })
    expect(published.map(sent)).toEqual([{ ...RESOLVED, ...MERGED }])
  } finally {
    vi.unstubAllEnvs()
  }
})

describe('a resolution that keeps what the pull request\'s branch has', () => {
  const edited = { first: writes({ 'a.md': lines() }), theirs: writes({ 'a.md': lines([1, 'theirs']) }) }
  const keeps = { ...edited, ours: writes({ 'a.md': lines([1, 'ours']) }) }
  const deleted = { ...keeps, theirs: removes('a.md') }
  // @scenario task-execution: A resolution that keeps the branch's files as they are
  it.each<[string, Side, Parameters<typeof resolve>[1], Side?]>([
    ['a file it deleted and the base edited', removes('a.md'), { ...edited, ours: removes('a.md') }],
    ['the same, with git rm', runs('rm', '-q', 'a.md'), { ...edited, ours: removes('a.md') }],
    ['a file both edited, staged', all(writes({ 'a.md': lines([1, 'ours']) }), runs('add', 'a.md')), keeps],
    ['a file both edited, with git checkout', runs('checkout', 'HEAD', '--', 'a.md'), keeps],
    ['a file the base deleted, declared', () => {}, deleted, declaring('a.md', 'deleted')],
    ['the same, staged', runs('add', 'a.md'), deleted, declaring('a.md', 'deleted')],
    ['the same, taken out of the index', runs('rm', '-q', '--cached', 'a.md'), deleted, declaring('a.md', 'deleted')],
    [
      'its name for a file both renamed, declared',
      removes('theirs.md'),
      { first: edited.first, ours: runs('mv', 'a.md', 'ours.md'), theirs: runs('mv', 'a.md', 'theirs.md') },
      declaring('theirs.md', blob(lines())),
    ],
  ])('is published with no file changed: %s', async (_what, work, sides, declares) => {
    const { published, r } = await resolve(work, sides, declares)
    expect(published).toMatchObject([{ files: [], deletions: [] }])
    expect(r.execution?.outcome).toBe('produced')
  })

  it('is not published where it undoes a deletion and does not say so', async () => {
    const { published, last } = await resolve(() => {}, deleted)
    expect(published).toEqual([])
    expect(last).toContain('would undo what main did to a.md, which the base deleted')
  })
})

describe('a file both sides changed and the merge combined', () => {
  const ours = { 'clean.md': OURS['clean.md'] }
  // @scenario task-execution: A file both sides changed goes back to the branch's version
  it.each<[string, Side]>([
    ['writes the branch\'s version', writes(ours)],
    ['runs git checkout on it', runs('checkout', 'HEAD', '--', 'clean.md')],
    ['runs git checkout on everything', runs('checkout', '-f', 'HEAD', '--', '.')],
  ])('is undone where the worker %s', async (_how, work) => {
    const { published, last } = await resolve(all(work, writes(RESOLVED)))
    expect(published).toEqual([])
    expect(last).toContain(`would undo what main did to clean.md (base blob ${blob(THEIRS['clean.md'])})`)
  })

  it('is undone on purpose where the worker declares it', async () => {
    const { published, r } = await resolve(all(writes(ours), writes(RESOLVED)), {}, declaring('clean.md', blob(THEIRS['clean.md'])))
    expect(published.map(sent)).toEqual([{ ...RESOLVED, ...ours }])
    expect(r.execution?.reverts).toEqual([`clean.md (base blob ${blob(THEIRS['clean.md'])})`])
  })

  // @scenario task-execution: A file both sides changed goes back to the branch's version
  it('is undone under the name the branch gave it', async () => {
    const sides = { ours: all(runs('mv', 'clean.md', 'moved.md'), writes({ 'both.md': 'ours\n' })) }
    const merged = blob(THEIRS['clean.md'])
    const back = all(writes({ 'moved.md': lines() }), writes(RESOLVED))
    const refused = await resolve(back, sides)
    expect(refused.published).toEqual([])
    expect(refused.last).toContain(`would undo what main did to moved.md (base blob ${merged})`)
    expect((await resolve(back, sides, declaring('moved.md', merged))).published.map(sent)).toEqual([
      { ...RESOLVED, 'moved.md': lines() },
    ])
    const kept = await resolve(writes(RESOLVED), sides)
    expect(kept.published.map(sent)).toEqual([{ ...RESOLVED, 'moved.md': THEIRS['clean.md'] }])
  })

  it('is undone where both sides gave it the same new name', async () => {
    const moves = runs('mv', 'clean.md', 'moved.md')
    const edits = (files: typeof OURS): Side => writes({ 'both.md': files['both.md'], 'moved.md': files['clean.md'] })
    const sides = { ours: all(moves, edits(OURS)), theirs: all(moves, edits(THEIRS)) }
    const { published, last } = await resolve(all(runs('checkout', 'HEAD', '--', 'moved.md'), writes(RESOLVED)), sides)
    expect(published).toEqual([])
    expect(last).toContain('would undo what main did to moved.md')
  })

  it.each<[string, Side, Record<string, unknown>]>([
    ['leaves it', () => {}, MERGED],
    ['edits it', writes({ 'clean.md': 'rewritten\n' }), { 'clean.md': 'rewritten\n' }],
    ['deletes it', removes('clean.md'), { 'clean.md': 'removed' }],
    ['renames it', (dir) => renameSync(join(dir, 'clean.md'), join(dir, 'new.md')), { 'clean.md': 'removed', 'new.md': MERGED['clean.md'] }],
  ])('is not undone where the worker %s', async (_how, work, expected) => {
    const { published } = await resolve(all(work, writes(RESOLVED)))
    expect(published.map(sent)).toEqual([{ ...RESOLVED, ...expected }])
  })

  // @scenario task-execution: A file the merge left as the branch has it
  it.each<[string, Side, Side]>([
    ['both made the same change', writes(THEIRS), writes(THEIRS)],
    ['the branch holds the base\'s change and more', writes({ 'clean.md': MERGED['clean.md'] }), writes(THEIRS)],
    ['the base changed its mode alone', writes(OURS), (dir) => chmodSync(join(dir, 'clean.md'), 0o755)],
  ])('is not undone by the branch\'s version where %s', async (_what, mine, base) => {
    const sides = { ours: all(mine, writes({ 'both.md': 'ours\n' })), theirs: all(base, writes({ 'both.md': 'theirs\n' })) }
    const { published } = await resolve(all(writes(RESOLVED), (dir) => utimesSync(join(dir, 'clean.md'), 1, 1)), sides)
    expect(published).toHaveLength(1)
    expect(Object.keys(sent(published[0]))).toContain('both.md')
  })
})
