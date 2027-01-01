import { chmodSync, readFileSync, rmSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { forked, git, origin, put, run, sent } from './run-in-clone.js'
import { tempDir } from './tmp.js'

afterEach(() => {
  vi.unstubAllEnvs()
})

const COVERED = { '.gitattributes': '*.f filter=secret\n' }

describe('a changed file that names a filter, which no configuration defines', () => {
  // @scenario task-execution: A worker writes a file that a filter covers
  // @scenario task-execution: A worker takes the filter off a file
  it.each<[string, (dir: string) => void]>([
    ['is new', (dir) => put(dir, { 'new.f': 'plain\n' })],
    ['was edited', (dir) => put(dir, { 'a.f': 'plain\n' })],
    ['was edited, with the line that names the filter removed', (dir) => {
      put(dir, { 'a.f': 'plain\n' })
      unlinkSync(join(dir, '.gitattributes'))
    }],
    ['was edited, with a line added that turns the filter off', (dir) =>
      put(dir, { 'a.f': 'plain\n', '.gitattributes': `${COVERED['.gitattributes']}*.f -filter\n` })],
    ['was edited, with the filter turned off in .git/info/attributes', (dir) =>
      put(dir, { 'a.f': 'plain\n', '.git/info/attributes': '*.f -filter\n' })],
    ['was edited, with the attributes committed away', (dir) => {
      put(dir, { 'a.f': 'plain\n', '.gitattributes': '' })
      git(dir, 'commit', '-qam', 'mine')
      git(dir, 'config', 'attr.tree', 'HEAD')
    }],
  ])('stops the run where it %s', async (_what, work) => {
    const { published, last, r, changed } = await run(origin({ ...COVERED, 'a.f': 'stored\n' }), { work })
    expect(published).toEqual([])
    expect(r.outcome).toBe('handed-off')
    expect(last).toMatch(/`(?:a|new)\.f` \(its git attributes name the filter `secret`, which Igor does not run\) could not be published/)
    expect(changed.filter((entry) => entry.endsWith('.f'))).toEqual([expect.stringMatching(/^unreadable /)])
  })

  // @scenario task-execution: A worker writes a file that a filter covers
  it('is named with a filter whose name cannot render as markup', async () => {
    const { last } = await run(origin({ '.gitattributes': '*.f filter=`**b**`\n' }), {
      work: (dir) => put(dir, { 'new.f': 'plain\n' }),
    })
    expect(last).toContain('name the filter `` `**b**` ``, which')
  })

  // @scenario task-execution: A filter that only the merged base names
  it('stops a run over a file that only the merged base names one for', async () => {
    const from = origin({ 'both.md': 'first\n', 'a.f': 'stored\n' }, (dir) => put(dir, { ...COVERED, 'both.md': 'base\n' }))
    const { published, last } = await run(from, {
      catchUp: true,
      work: (dir) => {
        put(dir, { 'both.md': 'both sides\n', 'a.f': 'plain\n', '.gitattributes': '# none\n' })
      },
    })
    expect(published).toEqual([])
    expect(last).toContain('the filter `secret`')
  })
})

// @scenario task-execution: A filtered file in conflict that the worker left alone
it('stops a run over a filtered file in conflict, whose markers the worker left', async () => {
  const from = origin({ ...COVERED, 'both.f': 'first\n' }, (dir) => put(dir, { 'both.f': 'base\n', 'both.md': 'base\n' }))
  git(from, 'checkout', '-q', 'artifact')
  put(from, { 'both.f': 'ours\n' })
  git(from, 'commit', '-qam', 'the artifact edits it')
  const { published, last } = await run(from, { catchUp: true, work: (dir) => put(dir, { 'both.md': 'both sides\n' }) })
  expect(published).toEqual([])
  expect(last).toContain('`both.f`')
})

it('stops a run over a filtered file that the worker changed and a sparse checkout then hid', async () => {
  const { published, changed } = await run(origin({ ...COVERED, 'x/a.f': 'stored\n', 'src/b.md': 'b\n' }), {
    work: (dir) => {
      put(dir, { 'x/a.f': 'plain\n', 'src/b.md': 'edited\n' })
      git(dir, 'add', 'x/a.f')
      git(dir, 'sparse-checkout', 'set', 'src')
    },
  })
  expect(published).toEqual([])
  expect(changed).toContain('unreadable x/a.f')
})

describe('a filtered file the worker kept as it was', () => {
  // @scenario task-execution: A conflict left as the artifact's branch had it
  it('is a change to publish where the base deleted it', async () => {
    const at = (text: string) => (dir: string) => put(dir, { ...COVERED, 'a.f': text })
    const from = forked(at('first\n'), at('ours\n'), (dir) => rmSync(join(dir, 'a.f')))
    const { changed, last } = await run(from, { catchUp: true, work: () => {} })
    expect(changed).toEqual(['modified a.f'])
    expect(last).toContain('would undo what main did to a.f')
  })

  it('is not removed where the worker took it out of the index', async () => {
    const { published } = await run(origin({ ...COVERED, 'a.f': 'text\n' }), {
      work: (dir) => {
        git(dir, 'rm', '-q', '--cached', 'a.f')
        put(dir, { 'kept.md': 'edited\n' })
      },
    })
    expect(published.map((request) => request.deletions)).toEqual([[]])
  })

  it('is carried as the base stores it where a sparse checkout then hides it', async () => {
    const from = origin({ ...COVERED, 'both.md': 'first\n', 'd/a.f': 'a\n' }, (dir) => put(dir, { 'both.md': 'base\n', 'd/a.f': 'moved\n' }))
    const { published } = await run(from, {
      catchUp: true,
      work: (dir) => {
        put(dir, { 'both.md': 'both sides\n' })
        git(dir, 'add', 'both.md')
        git(dir, 'sparse-checkout', 'set', '--no-cone', '/*', '!/d/')
      },
    })
    expect(published.map(sent)).toEqual([{ 'both.md': 'both sides\n', 'd/a.f': 'moved\n' }])
  })

  it('is carried as the base stores it where the worker reset the index', async () => {
    const from = origin({ ...COVERED, 'both.md': 'first\n', 'a.f': 'a\n' }, (dir) => put(dir, { 'both.md': 'base\n', 'a.f': 'moved\n' }))
    const { published } = await run(from, {
      catchUp: true,
      work: (dir) => {
        git(dir, 'reset', '-q')
        put(dir, { 'both.md': 'both sides\n' })
      },
    })
    expect(published.map(sent)).toEqual([{ 'both.md': 'both sides\n', 'a.f': 'moved\n' }])
  })

  it('is published with the mode the worker chose where the sides differ in the mode alone', async () => {
    const add = (mode: number) => (dir: string) => {
      put(dir, { 's.f': 'text\n' })
      chmodSync(join(dir, 's.f'), mode)
    }
    const from = forked((dir) => put(dir, COVERED), add(0o755), add(0o644))
    const { published } = await run(from, { catchUp: true, work: (dir) => chmodSync(join(dir, 's.f'), 0o644) })
    expect(published.map(sent)).toEqual([{ 's.f': 'text\n' }])
  })

  it('does not stop a run where the worker names its filter and sets its mode', async () => {
    const { published } = await run(origin({ 'a.f': 'text\n' }), {
      work: (dir) => {
        put(dir, COVERED)
        chmodSync(join(dir, 'a.f'), 0o755)
      },
    })
    expect(published.map(sent)).toEqual([{ ...COVERED, 'a.f': { executable: 'text\n' } }])
  })
})

it.each(['-filter', '!filter', 'filter', 'filter='])('takes `%s` to name no filter', async (attribute) => {
  const { published } = await run(origin({ '.gitattributes': `*.f ${attribute}\n` }), {
    work: (dir) => put(dir, { 'new.f': 'plain\n' }),
  })
  expect(published.map(sent)).toEqual([{ 'new.f': 'plain\n' }])
})

describe('a filtered file the worker left alone', () => {
  /** A filter in the machine's configuration that stores a file in upper case and checks it out in lower case. */
  const defined = (): void => {
    const config = join(tempDir('igor-filter-config-'), 'config')
    const swap = (from: string, to: string) => `tr ${from} ${to}`
    writeFileSync(config, `[user]\n\tname = t\n\temail = t@example.invalid\n[filter "secret"]\n\tclean = ${swap('a-z', 'A-Z')}\n\tsmudge = ${swap('A-Z', 'a-z')}\n\trequired = true\n`)
    vi.stubEnv('GIT_CONFIG_GLOBAL', config)
  }
  const touch = (dir: string, path: string) => utimesSync(join(dir, path), 1, 1)

  // @scenario task-execution: A filtered file the worker left alone
  // @scenario task-execution: An untouched file that names a filter
  it('is no change, though git reports it as one', async () => {
    defined()
    const { published, changed } = await run(origin({ ...COVERED, 'a.f': 'text\n' }), {
      work: (dir) => {
        expect(git(dir, 'show', 'HEAD:a.f')).toBe('TEXT\n')
        expect(readFileSync(join(dir, 'a.f'), 'utf8')).toBe('text\n')
        touch(dir, 'a.f')
        put(dir, { 'kept.md': 'edited\n' })
      },
    })
    expect(changed).toEqual(['modified kept.md'])
    expect(published.map(sent)).toEqual([{ 'kept.md': 'edited\n' }])
  })

  // @scenario task-execution: A filtered file the worker left alone
  it('that a merge brought in is carried as the base stores it, in conflict or not', async () => {
    defined()
    const from = origin({ ...COVERED, 'both.md': 'first\n', 'a.f': 'text\n', 'gone.f': 'first\n' }, (dir) =>
      put(dir, { 'both.md': 'base\n', 'a.f': 'moved\n', 'gone.f': 'changed by the base\n' }),
    )
    git(from, 'checkout', '-q', 'artifact')
    git(from, 'rm', '-q', 'gone.f')
    git(from, 'commit', '-qm', 'the artifact removes it')
    const { published } = await run(from, {
      catchUp: true,
      work: (dir) => {
        for (const path of ['a.f', 'gone.f']) touch(dir, path)
        put(dir, { 'both.md': 'both sides\n' })
      },
    })
    expect(published.map(sent)).toEqual([{ 'both.md': 'both sides\n', 'a.f': 'MOVED\n', 'gone.f': 'CHANGED BY THE BASE\n' }])
  })

  it('is carried as stored where the worker changed only its mode', async () => {
    defined()
    const { published } = await run(origin({ ...COVERED, 'a.f': 'text\n' }), {
      work: (dir) => chmodSync(join(dir, 'a.f'), 0o755),
    })
    expect(published.map(sent)).toEqual([{ 'a.f': { executable: 'TEXT\n' } }])
  })

  it('that only the worker names a filter for does not stop a catch-up', async () => {
    const from = origin({ 'both.md': 'first\n', 'a.f': 'text\n' }, (dir) => put(dir, { 'both.md': 'base\n', 'a.f': 'moved\n' }))
    const { published } = await run(from, {
      catchUp: true,
      work: (dir) => put(dir, { ...COVERED, 'both.md': 'both sides\n' }),
    })
    expect(published.map(sent)).toEqual([{ ...COVERED, 'both.md': 'both sides\n', 'a.f': 'moved\n' }])
  })

  // @scenario task-execution: A filtered file the worker left alone
  it('leaves a run that did nothing else with nothing to publish', async () => {
    defined()
    const { published, changed } = await run(origin({ ...COVERED, 'a.f': 'text\n' }), { work: (dir) => touch(dir, 'a.f') })
    expect(changed).toEqual([])
    expect(published).toEqual([])
  })
})

it('carries the removal of a filtered file', async () => {
  const { published } = await run(origin({ ...COVERED, 'a.f': 'stored\n' }), { work: (dir) => rmSync(join(dir, 'a.f')) })
  expect(published.map(sent)).toEqual([{ 'a.f': 'removed' }])
})
