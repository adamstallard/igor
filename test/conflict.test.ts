import { execFileSync } from 'node:child_process'
import { chmodSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { forked, git, inner, link, put, run, sent } from './run-in-clone.js'

const binary = (side: string): Buffer => Buffer.from(`\0${side}\n`)

/** Replaces what is at `path` with a symbolic link. */
const relink = (dir: string, path: string, target: string): void => {
  rmSync(join(dir, path), { recursive: true, force: true })
  symlinkSync(target, join(dir, path))
}

const kinds = {
  'a submodule': { path: 'sub', side: (dir: string, n: number) => link(dir, 'sub', `${n + 1}`.repeat(40)) },
  'a symbolic link': {
    path: 'l',
    side: (dir: string, n: number) => {
      relink(dir, 'l', `target${n}`)
      // The markers are in a file the link leads to, not in the link.
      put(dir, { target1: '<<<<<<< HEAD\n' })
    },
  },
  'a binary file': { path: 'b.bin', side: (dir: string, n: number) => writeFileSync(join(dir, 'b.bin'), binary(`${n}`)) },
  'a text file with the attribute -merge': {
    path: 't.lock',
    side: (dir: string, n: number) => put(dir, { '.gitattributes': '*.lock -merge\n', 't.lock': `${n}\n` }),
  },
}
type Kind = keyof typeof kinds
const conflicted = (kind: Kind): string => {
  const { side } = kinds[kind]
  return forked((dir) => side(dir, 0), (dir) => side(dir, 1), (dir) => side(dir, 2))
}

describe('a conflict without markers', () => {
  // @scenario task-execution: A conflict without markers that the worker left alone
  it.each((Object.keys(kinds) as Kind[]).flatMap((kind) => [{ kind, staged: false }, { kind, staged: true }]))(
    'over $kind stops the run where the worker left it alone (staged by the worker: $staged)',
    async ({ kind, staged }) => {
      const { path } = kinds[kind]
      const { published, last, r, changed } = await run(conflicted(kind), {
        catchUp: true,
        work: (dir) => {
          put(dir, { 'kept.md': 'edited\n' })
          if (staged && path !== 'sub') git(dir, 'add', path)
        },
      })
      expect(published).toEqual([])
      expect(r.outcome).toBe('handed-off')
      expect(last).toContain(`\`${path}\` (its conflict was not resolved) could not be published`)
      expect(changed).toContain(`unreadable ${path}`)
      expect(changed.filter((entry) => entry.startsWith('deleted'))).toEqual([])
    },
  )

  // @scenario task-execution: A conflict without markers that the worker resolved
  it.each<[Kind, (dir: string) => void, unknown]>([
    ['a symbolic link', (dir) => relink(dir, 'l', 'chosen'), 'link to chosen'],
    ['a binary file', (dir) => writeFileSync(join(dir, 'b.bin'), binary('chosen')), binary('chosen')],
    ['a binary file', (dir) => relink(dir, 'b.bin', 'chosen'), 'link to chosen'],
  ])('over %s carries what the worker left there', async (kind, work, left) => {
    const { published } = await run(conflicted(kind), { catchUp: true, work })
    expect(published.map(sent)).toEqual([{ [kinds[kind].path]: left }])
  })

  // @scenario task-execution: A submodule in conflict that the worker checked out
  it('over a submodule carries the commit the worker checked out', async () => {
    const repository = inner()
    const { published } = await run(conflicted('a submodule'), {
      catchUp: true,
      work: (dir) => {
        execFileSync('git', ['clone', '-q', repository.url, join(dir, 'sub')])
        git(join(dir, 'sub'), 'checkout', '-q', repository.second)
      },
    })
    expect(published.map(sent)).toEqual([{ sub: `submodule at ${repository.second}` }])
  })

  // @scenario task-execution: A submodule in conflict whose directory the worker deleted
  it('over a submodule carries its removal where the worker deleted its directory', async () => {
    const { published } = await run(conflicted('a submodule'), {
      catchUp: true,
      work: (dir) => rmSync(join(dir, 'sub'), { recursive: true }),
    })
    expect(published.map(sent)).toEqual([{ sub: 'removed' }])
  })

  it('is told apart from one whose markers the worker left', async () => {
    const side = (text: string) => (dir: string) => put(dir, { 'a.md': text })
    const { published, last } = await run(forked(side('first\n'), side('ours\n'), side('theirs\n')), {
      catchUp: true,
      work: () => {},
    })
    expect(published).toEqual([])
    expect(last).toContain('a.md')
    expect(last).not.toContain('its conflict was not resolved')
  })

  // @scenario task-execution: Only one side has a version of the file
  it('over a file the pull request deleted carries the copy the worker left', async () => {
    const from = forked(
      (dir) => put(dir, { 'gone.md': 'first\n' }),
      (dir) => rmSync(join(dir, 'gone.md')),
      (dir) => put(dir, { 'gone.md': 'the base side\n' }),
    )
    const { published } = await run(from, { catchUp: true, work: () => {} })
    expect(published.map(sent)).toEqual([{ 'gone.md': 'the base side\n' }])
  })

  // Each new name is a file that only one side has.
  // @scenario task-execution: Only one side has a version of the file
  it('over a file each side renamed carries the name the worker kept', async () => {
    const text = 'a line\nanother\na third\na fourth\n'
    const rename = (to: string) => (dir: string) => {
      rmSync(join(dir, 'a.md'))
      put(dir, { [to]: text })
    }
    const from = forked((dir) => put(dir, { 'a.md': text }), rename('ours.md'), rename('theirs.md'))
    const { published } = await run(from, { catchUp: true, work: (dir) => rmSync(join(dir, 'ours.md')) })
    expect(published.map(sent)).toEqual([{ 'theirs.md': text, 'ours.md': 'removed' }])
  })
})

/** Puts a file where the submodule `sub` was. */
const unsub = (dir: string): void => {
  git(dir, 'rm', '-q', '--cached', 'sub')
  rmSync(join(dir, 'sub'), { recursive: true, force: true })
  put(dir, { sub: 'a file\n' })
  git(dir, 'add', 'sub')
}

describe('a conflict', () => {
  it.each([[0o755, { executable: 'x\n' }], [0o644, 'x\n']])('over the mode alone is resolved by setting it (%o)', async (mode, left) => {
    // Both sides add the file. The pull request's has the mode that the worker does not choose.
    const add = (own: number) => (dir: string) => {
      put(dir, { 's.sh': 'x\n' })
      chmodSync(join(dir, 's.sh'), own)
    }
    const other = mode === 0o755 ? 0o644 : 0o755
    const { published } = await run(forked(() => {}, add(other), add(mode)), {
      catchUp: true,
      work: (dir) => chmodSync(join(dir, 's.sh'), mode),
    })
    expect(published.map(sent)).toEqual([{ 's.sh': left }])
  })

  it('is resolved in a file that keeps a heading underlined with eight characters', async () => {
    const side = (text: string) => (dir: string) => put(dir, { 'R.rst': `Overview\n========\n\n${text}\n` })
    const { published } = await run(forked(side('first'), side('ours'), side('theirs')), { catchUp: true, work: side('both') })
    expect(published.map(sent)).toEqual([{ 'R.rst': 'Overview\n========\n\nboth\n' }])
  })

  // @scenario task-execution: A conflict that the worker staged and then hid
  it('left alone stops the run where the worker stages it and a sparse checkout then hides it', async () => {
    const side = (text: string) => (dir: string) => {
      put(dir, { 'src/a.md': 'a\n', 'x/one.md': '1\n' })
      writeFileSync(join(dir, 'x/b.bin'), binary(text))
    }
    const { published, last } = await run(forked(side('first'), side('ours'), side('theirs')), {
      catchUp: true,
      work: (dir) => {
        git(dir, 'add', 'x/b.bin')
        git(dir, 'sparse-checkout', 'set', 'src')
        put(dir, { 'src/a.md': 'edited\n' })
      },
    })
    expect(published).toEqual([])
    expect(last).toContain('`x/b.bin` (its conflict was not resolved)')
  })

  // One side removed the submodule, and the other put a file there, which is the file in question.
  // @scenario task-execution: Only one side has a version of the file
  it.each([
    ['the base', (dir: string) => git(dir, 'rm', '-q', '--cached', 'sub'), (dir: string) => unsub(dir), ['modified sub']],
    ['the pull request', (dir: string) => unsub(dir), (dir: string) => git(dir, 'rm', '-q', '--cached', 'sub'), []],
  ])('over a submodule that %s made a file carries that file where the branch lacks it', async (_who, ours, theirs, carried) => {
    const from = forked((dir) => link(dir, 'sub', '1'.repeat(40)), ours, theirs)
    const { changed } = await run(from, {
      catchUp: true,
      work: (dir) => expect(readFileSync(join(dir, 'sub'), 'utf8')).toBe('a file\n'),
    })
    expect(changed).toEqual(carried)
  })

  it('over a file each side renamed and edited stops the run where only the closing marker is left', async () => {
    const lines = (first: string) => `${first}\nanother\na third\na fourth\na fifth\n`
    const moved = (to: string, first: string) => (dir: string) => {
      rmSync(join(dir, 'a.md'))
      put(dir, { [to]: lines(first) })
    }
    const from = forked((dir) => put(dir, { 'a.md': lines('first') }), moved('ours.md', 'ours'), moved('theirs.md', 'theirs'))
    const { published, last } = await run(from, {
      catchUp: true,
      work: (dir) => {
        rmSync(join(dir, 'ours.md'))
        const left = readFileSync(join(dir, 'theirs.md'), 'utf8')
        put(dir, { 'theirs.md': left.replace(/^<{8} [^]*^={8}\n/m, '') })
        expect(readFileSync(join(dir, 'theirs.md'), 'utf8')).toMatch(/^>{8} /m)
      },
    })
    expect(published).toEqual([])
    expect(last).toContain('left conflict markers in theirs.md')
  })

  it('over a file each side renamed and edited does not publish its markers', async () => {
    const lines = (first: string) => `${first}\nanother\na third\na fourth\na fifth\n`
    const moved = (to: string, first: string) => (dir: string) => {
      rmSync(join(dir, 'a.md'))
      put(dir, { [to]: lines(first) })
    }
    const from = forked((dir) => put(dir, { 'a.md': lines('first') }), moved('ours.md', 'ours'), moved('theirs.md', 'theirs'))
    const { published, last } = await run(from, {
      catchUp: true,
      work: (dir) => {
        expect(readFileSync(join(dir, 'theirs.md'), 'utf8')).toContain('<<<<<<<<')
        rmSync(join(dir, 'ours.md'))
        // With the separator gone, only the labelled markers are left to stop the run.
        const left = readFileSync(join(dir, 'theirs.md'), 'utf8')
        put(dir, { 'theirs.md': left.replace('========\n', '') })
      },
    })
    expect(published).toEqual([])
    expect(last).toContain('left conflict markers in theirs.md')
  })

  // @scenario task-execution: A submodule in conflict that one side removed
  it.each([
    ['the base', (dir: string) => link(dir, 'sub', '2'.repeat(40)), (dir: string) => git(dir, 'rm', '-q', '--cached', 'sub')],
    ['the pull request', (dir: string) => git(dir, 'rm', '-q', '--cached', 'sub'), (dir: string) => link(dir, 'sub', '2'.repeat(40))],
  ])('over a submodule that %s removed is named as not resolved', async (_who, ours, theirs) => {
    const from = forked((dir) => link(dir, 'sub', '1'.repeat(40)), ours, theirs)
    const { published, last } = await run(from, { catchUp: true, work: () => {} })
    expect(published).toEqual([])
    expect(last).toContain('`sub` (its conflict was not resolved)')
  })
})

describe('a name git made up for a conflict', () => {
  const replaced = {
    link: { by: (dir: string) => relink(dir, 'a', 'kept.md'), carried: { a: 'link to kept.md' } },
    directory: {
      by: (dir: string) => {
        rmSync(join(dir, 'a'))
        put(dir, { 'a/in.md': 'inside\n' })
      },
      carried: { 'a/in.md': 'inside\n', a: 'removed' },
    },
  }
  const edit = (dir: string) => put(dir, { a: 'first\nedited\n' })
  const first = (dir: string) => put(dir, { a: 'first\n' })
  const madeUp = (dir: string): string => readdirSync(dir).find((name) => name.startsWith('a~'))!

  // @scenario task-execution: A conflict git splits over two names
  it.each(
    (['link', 'directory'] as const).flatMap((kind) =>
      ['ours', 'theirs'].flatMap((side) => [{ kind, side, edited: false }, { kind, side, edited: true }]),
    ),
  )('stops the run while it is on disk ($kind, file edited by $side, and by the worker: $edited)', async ({ kind, side, edited }) => {
    const from = side === 'ours' ? forked(first, edit, replaced[kind].by) : forked(first, replaced[kind].by, edit)
    let name = ''
    const { published, last } = await run(from, {
      catchUp: true,
      work: (dir) => {
        name = madeUp(dir)
        if (edited) put(dir, { [name]: 'the worker\n' })
      },
    })
    expect(published).toEqual([])
    expect(last).toContain(
      `\`${name}\` (a name git made up for one side of the conflict in \`a\`, which was not resolved) could not be published`,
    )
  })

  // @scenario task-execution: A conflict git splits over two names
  it('stops the run where the usual such name was taken', async () => {
    const both = (dir: string) => put(dir, { a: 'first\n', 'a~HEAD': 'taken\n' })
    const { published, last } = await run(forked(both, edit, replaced.link.by), { catchUp: true, work: () => {} })
    expect(published).toEqual([])
    expect(last).toContain('`a~HEAD_0` (a name git made up for one side of the conflict in `a`')
  })

  // @scenario task-execution: A conflict git splits over two names
  it.each(['link', 'directory'] as const)('resolves the conflict once deleted, and the %s is carried', async (kind) => {
    const { published } = await run(forked(first, edit, replaced[kind].by), {
      catchUp: true,
      work: (dir) => rmSync(join(dir, madeUp(dir))),
    })
    expect(published.map(sent)).toEqual([replaced[kind].carried])
  })

  it.each([
    ['alone', {}, {}],
    ['beside one without the ending', {}, { 'x/new': 'plain\n' }],
    ['beside one the base moved', { 'x/new': 'plain\n' }, {}],
  ])(
    'is not taken from a file that git moved into a renamed directory (%s)',
    async (_what, first, beside) => {
      const from = forked(
        (dir) => put(dir, { 'x/one.md': 'one\n', 'x/two.md': 'two\n', ...first }),
        (dir) => put(dir, { 'x/new~HEAD': 'new\n', ...beside }),
        (dir) => {
          rmSync(join(dir, 'x'), { recursive: true })
          put(dir, { 'y/one.md': 'one\n', 'y/two.md': 'two\n', ...('x/new' in first ? { 'y/new': 'plain\n' } : {}) })
        },
      )
      const { published } = await run(from, {
        catchUp: true,
        work: (dir) => expect(git(dir, 'status', '--porcelain')).toContain('AU y/new~HEAD'),
      })
      expect(published.map(sent)).toEqual([expect.objectContaining({ 'y/new~HEAD': 'new\n' })])
    },
  )

  // @scenario task-execution: A conflict git splits over two names
  it('stops the run where neither side holds the original name', async () => {
    // Each side renames one directory to y/ and adds a file to the other. Git moves both files to y/.
    const from = forked(
      (dir) => put(dir, { 'p/one.md': 'one\n', 'p/two.md': 'two\n', 'q/three.md': 'three\n', 'q/four.md': 'four\n' }),
      (dir) => {
        rmSync(join(dir, 'p'), { recursive: true })
        put(dir, { 'y/one.md': 'one\n', 'y/two.md': 'two\n', 'q/util': 'file\n' })
      },
      (dir) => {
        rmSync(join(dir, 'q'), { recursive: true })
        put(dir, { 'y/three.md': 'three\n', 'y/four.md': 'four\n' })
        relink(dir, 'p/util', 'one.md')
      },
    )
    const { published, last } = await run(from, {
      catchUp: true,
      work: (dir) => expect(git(dir, 'status', '--porcelain')).toContain('y/util~HEAD'),
    })
    expect(published).toEqual([])
    expect(last).toContain('`y/util~HEAD` (a name git made up for one side of the conflict in `y/util`')
  })

  // @scenario task-execution: A conflict git splits over two names
  it('stops the run where git renamed both versions', async () => {
    const from = forked(
      (dir) => link(dir, 'sub', '1'.repeat(40)),
      (dir) => {
        git(dir, 'rm', '-q', '--cached', 'sub')
        relink(dir, 'a', 'kept.md')
        git(dir, 'update-index', '--add', '--cacheinfo', `120000,${git(dir, 'hash-object', '-w', 'a').trim()},sub`)
        rmSync(join(dir, 'a'))
      },
      (dir) => link(dir, 'sub', '2'.repeat(40)),
    )
    const { published, last } = await run(from, {
      catchUp: true,
      work: (dir) => {
        for (const name of readdirSync(dir)) if (/^sub~(?!HEAD)/.test(name)) rmSync(join(dir, name), { recursive: true })
      },
    })
    expect(published).toEqual([])
    expect(last).toContain('`sub~HEAD` (a name git made up for one side of the conflict in `sub`')
  })

  it('is not taken from a file that a commit holds under such a name', async () => {
    const at = (text: string) => (dir: string) => put(dir, { a: 'plain\n', 'a~HEAD': text })
    const { published } = await run(forked(at('first\n'), at('ours\n'), at('theirs\n')), {
      catchUp: true,
      work: (dir) => {
        expect(readFileSync(join(dir, 'a~HEAD'), 'utf8')).toContain('<<<<<<<')
        put(dir, { 'a~HEAD': 'both\n' })
      },
    })
    expect(published.map(sent)).toEqual([{ 'a~HEAD': 'both\n' }])
  })
})
