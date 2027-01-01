import { execFileSync } from 'node:child_process'
import {
  appendFileSync, chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, unlinkSync,
  utimesSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { ClonedTree } from '../src/worktree.js'
import { canary, git, inner, link, origin, put, run, sent } from './run-in-clone.js'
import { tempDir } from './tmp.js'

/** A repository whose submodule `sub` names `commit`. */
function withSubmodule(commit: string): string {
  const dir = origin({ '.gitmodules': '[submodule "sub"]\n\tpath = sub\n\turl = ../sub\n\tignore = all\n' })
  link(dir, 'sub', commit)
  git(dir, 'commit', '-qm', 'a submodule')
  return dir
}

const checkOut = (dir: string, from: { url: string }, commit: string): void => {
  execFileSync('git', ['clone', '-q', from.url, join(dir, 'sub')])
  git(join(dir, 'sub'), 'checkout', '-q', commit)
}

describe('a symbolic link', () => {
  // @scenario task-execution: A symbolic link the tree holds
  it('is carried as a link, whether the worker added, moved or removed it', async () => {
    const from = origin({})
    symlinkSync('kept.md', join(from, 'moved'))
    symlinkSync('kept.md', join(from, 'removed'))
    git(from, 'add', '.')
    git(from, 'commit', '-qm', 'links')
    const { published } = await run(from, {
      work: (dir) => {
        symlinkSync('kept.md', join(dir, 'added'))
        symlinkSync('nowhere', join(dir, 'dangling'))
        symlinkSync('/etc', join(dir, 'outside'))
        rmSync(join(dir, 'moved'))
        symlinkSync('elsewhere', join(dir, 'moved'))
        rmSync(join(dir, 'removed'))
      },
    })
    expect(published.map(sent)).toEqual([{
      added: 'link to kept.md', dangling: 'link to nowhere', moved: 'link to elsewhere', outside: 'link to /etc',
      removed: 'removed',
    }])
  })

  // @scenario task-execution: A symbolic link the tree holds
  it('takes the place of a submodule', async () => {
    const { published } = await run(withSubmodule('1'.repeat(40)), {
      work: (dir) => {
        rmSync(join(dir, 'sub'), { recursive: true })
        symlinkSync('kept.md', join(dir, 'sub'))
      },
    })
    expect(published.map(sent)).toEqual([{ sub: 'link to kept.md' }])
  })
})

it('carries a removal that is already staged', async () => {
  const from = origin({ 'rm.md': 'a\n', 'mv.md': 'b\n', 'base.md': 'c\n', 'both.md': 'first\n' }, (dir) => {
    unlinkSync(join(dir, 'base.md'))
    put(dir, { 'both.md': 'the base side\n' })
  })
  const { published } = await run(from, {
    catchUp: true,
    work: (dir) => {
      git(dir, 'rm', '-q', 'rm.md')
      git(dir, 'mv', 'mv.md', 'moved.md')
      put(dir, { 'both.md': 'both sides\n' })
    },
  })
  expect(published.map(sent)).toEqual([{
    'both.md': 'both sides\n', 'moved.md': 'b\n', 'rm.md': 'removed', 'mv.md': 'removed', 'base.md': 'removed',
  }])
})

describe('a submodule', () => {
  const [first, second] = ['1'.repeat(40), '2'.repeat(40)]
  /** A pull request `artifact` in conflict over `both.md`, where the base also moved `sub`. */
  const moved = (): string => {
    const from = withSubmodule(first)
    put(from, { 'both.md': 'first\n' })
    git(from, 'add', 'both.md')
    git(from, 'commit', '-qm', 'both')
    git(from, 'checkout', '-qb', 'artifact')
    put(from, { 'both.md': 'the artifact side\n' })
    git(from, 'commit', '-qm', 'the artifact', 'both.md')
    git(from, 'checkout', '-q', 'main')
    put(from, { 'both.md': 'the base side\n' })
    git(from, 'add', 'both.md')
    link(from, 'sub', second)
    git(from, 'commit', '-qm', 'the base moved')
    return from
  }

  // @scenario task-execution: A submodule carried through a resolution
  it('that the base moved is carried at the base\'s commit', async () => {
    const { published } = await run(moved(), {
      catchUp: true,
      work: (dir) => put(dir, { 'both.md': 'both sides\n' }),
    })
    expect(published.map(sent)).toEqual([{ 'both.md': 'both sides\n', sub: `submodule at ${second}` }])
  })

  it('that the resolution puts back where the base moved it from is refused', async () => {
    const { published, last } = await run(moved(), {
      catchUp: true,
      work: (dir) => {
        put(dir, { 'both.md': 'both sides\n' })
        link(dir, 'sub', first)
      },
    })
    expect(published).toEqual([])
    expect(last).toContain(`sub (base blob ${second})`)
  })

  // @scenario task-execution: A submodule the worker moved
  it.each([{ staged: false }, { staged: true }])(
    'that the worker moved is carried at its new commit, and no git runs inside it (staged by the worker: $staged)',
    async ({ staged }) => {
      const repository = inner()
      const { program, ran } = canary()
      const { published } = await run(withSubmodule(repository.first), {
        work: (dir) => {
          checkOut(dir, repository, repository.second)
          if (staged) git(dir, 'add', '-f', 'sub')
          const sub = join(dir, 'sub')
          git(sub, 'config', 'filter.inner.clean', program)
          git(sub, 'config', 'core.fsmonitor', program)
          put(sub, { 'in.md': 'SECOND\n' })
        },
      })
      expect(published.map(sent)).toEqual([{ sub: `submodule at ${repository.second}` }])
      expect(ran()).toBe(false)
    },
  )

  // @scenario task-execution: Uncommitted edits inside a submodule are not part of the run's changes
  it('with uncommitted edits is no change, and no git runs inside it', async () => {
    const repository = inner()
    const { program, ran } = canary()
    const { published } = await run(withSubmodule(repository.first), {
      work: (dir) => {
        checkOut(dir, repository, repository.first)
        git(join(dir, 'sub'), 'config', 'filter.inner.clean', program)
        put(dir, { 'kept.md': 'edited\n', 'sub/in.md': 'FIRST\n', 'sub/new.md': 'new\n' })
      },
    })
    expect(published.map(sent)).toEqual([{ 'kept.md': 'edited\n' }])
    expect(ran()).toBe(false)
  })

  it('whose directory the worker deleted is removed', async () => {
    const { published } = await run(withSubmodule(first), {
      work: (dir) => rmSync(join(dir, 'sub'), { recursive: true }),
    })
    expect(published.map(sent)).toEqual([{ sub: 'removed' }])
  })

  // @scenario task-execution: A file written into a submodule that is not checked out
  it.each<[string, (dir: string) => void]>([
    ['a new file', (dir) => put(dir, { 'sub/new.md': 'new\n' })],
    ['a new file, while the index names another commit for it', (dir) => {
      link(dir, 'sub', second)
      put(dir, { 'sub/new.md': 'new\n' })
    }],
    ['a tracked file moved there', (dir) => renameSync(join(dir, 'kept.md'), join(dir, 'sub/kept.md'))],
    ['a file, beside a `.git` that leads nowhere', (dir) => put(dir, { 'sub/new.md': 'new\n', 'sub/.git': 'gitdir: gone\n' })],
  ])('that is not checked out and holds %s stops the run', async (_what, work) => {
    const { published, last, changed } = await run(withSubmodule(first), { work })
    expect(published).toEqual([])
    expect(changed.filter((entry) => entry.endsWith(' sub'))).toEqual(['unreadable sub'])
    expect(last).toContain('`sub` (a submodule that is not checked out, with files written into its directory)')
  })
})

describe('a file', () => {
  const BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xfe, 0x0d, 0x0a, 0xe9])

  // @scenario task-execution: A file whose bytes are not text
  it('that is not text is carried byte for byte', async () => {
    const latin1 = Buffer.from('caf\u00e9\n', 'latin1')
    const { published } = await run(origin({}), {
      work: (dir) => {
        writeFileSync(join(dir, 'logo.png'), BYTES)
        writeFileSync(join(dir, 'latin1.txt'), latin1)
      },
    })
    expect(published.map(sent)).toEqual([{ 'logo.png': BYTES, 'latin1.txt': latin1 }])
  })

  // @scenario task-execution: An executable file
  it.each([{ catchUp: false }, { catchUp: true }])('keeps its executable bit (catch-up: $catchUp)', async ({ catchUp }) => {
    const from = origin({ 'both.md': 'first\n', 'old.sh': 'old\n' }, catchUp ? (dir) => put(dir, { 'both.md': 'base\n' }) : undefined)
    const { published } = await run(from, {
      catchUp,
      work: (dir) => {
        put(dir, { 'both.md': 'both sides\n', 'run.sh': 'new\n' })
        chmodSync(join(dir, 'run.sh'), 0o755)
        chmodSync(join(dir, 'old.sh'), 0o755)
      },
    })
    expect(published.map(sent)).toEqual([{
      'both.md': 'both sides\n', 'run.sh': { executable: 'new\n' }, 'old.sh': { executable: 'old\n' },
    }])
  })

  // @scenario task-execution: An ordinary text change is unaffected
  it('of text is carried as the working tree holds it, whatever its name', async () => {
    const text = '\ufeffone\r\ntwo\n\nno newline at the end \u00e9\u4e16'
    const files = { '*': text, ':(top)x': 'colon\n', '-n': 'dash\n', 'a b\n"c"': 'quoted\n', 'kept.md': '' }
    const { published } = await run(origin({ 'left.md': 'left\n' }), { work: (dir) => put(dir, files) })
    expect(published.map(sent)).toEqual([files])
  })

  // @scenario task-execution: Checked-out bytes that a built-in conversion rewrote
  it('whose line endings git converts is carried as git stores it, and an untouched one not at all', async () => {
    const from = origin({ '.gitattributes': '* text=auto eol=crlf\n', 'edited.md': 'one\ntwo\n', 'left.md': 'one\n' })
    const { published } = await run(from, {
      work: (dir) => {
        expect(readFileSync(join(dir, 'left.md'), 'utf8')).toBe('one\r\n')
        utimesSync(join(dir, 'left.md'), 1, 1)
        put(dir, { 'edited.md': 'one\r\nTWO\r\n' })
      },
    })
    expect(published.map(sent)).toEqual([{ 'edited.md': 'one\nTWO\n' }])
  })

  // @scenario task-execution: A stored blob that holds CRLF is not renormalised
  it('stored with CRLF keeps it under text=auto, edited or brought in by a merge', async () => {
    const from = origin({ 'both.md': 'first\n', 'edited.md': 'one\r\ntwo\r\n', 'moved.md': 'one\r\n' }, (dir) =>
      put(dir, { 'both.md': 'base\n', 'moved.md': 'one\r\nmore\r\n' }),
    )
    for (const branch of ['main', 'artifact']) {
      git(from, 'checkout', '-q', branch)
      put(from, { '.gitattributes': '* text=auto\n' })
      git(from, 'add', '.gitattributes')
      git(from, 'commit', '-qm', 'attributes')
    }
    const { published } = await run(from, {
      catchUp: true,
      work: (dir) => put(dir, { 'both.md': 'both sides\n', 'edited.md': 'one\r\nTWO\r\n' }),
    })
    expect(published.map(sent)).toEqual([{
      'both.md': 'both sides\n', 'edited.md': 'one\r\nTWO\r\n', 'moved.md': 'one\r\nmore\r\n',
    }])
  })

  // @scenario task-execution: A file git refuses to stage
  it('git refuses to stage stops the run, and is the only one named', async () => {
    const from = origin({ '.gitattributes': '*.u16 text working-tree-encoding=UTF-16\n' })
    const { published, last, changed } = await run(from, {
      work: (dir) => {
        put(dir, { 'a.md': 'a\n', 'kept.md': 'edited\n' })
        for (const name of ['one.u16', 'two.u16']) writeFileSync(join(dir, name), Buffer.from('text', 'utf16le'))
      },
    })
    expect(published).toEqual([])
    expect(changed).toEqual(['added a.md', 'modified kept.md', 'unreadable one.u16', 'unreadable two.u16'])
    expect(last).toContain('`one.u16` (git refused to store it), `two.u16` (git refused to store it) could not be published')
  })
})

describe('a repository inside the tree', () => {
  const nested = (dir: string, commit: boolean): void => {
    put(dir, { 'n/f.md': 'inside\n' })
    git(join(dir, 'n'), 'init', '-q')
    if (!commit) return
    git(join(dir, 'n'), 'add', '.')
    git(join(dir, 'n'), 'commit', '-qm', 'inside')
  }
  // @scenario task-execution: A nested repository stops the run
  it.each<[string, (dir: string) => void]>([
    ['with no commit', (dir) => nested(dir, false)],
    ['whose files are as its commit holds them', (dir) => nested(dir, true)],
    ['with an untracked file', (dir) => {
      nested(dir, true)
      put(dir, { 'n/new.md': 'new\n' })
    }],
    ['with a file changed since its commit', (dir) => {
      nested(dir, true)
      put(dir, { 'n/f.md': 'changed\n' })
    }],
  ])('%s stops the run', async (_what, work) => {
    const { published, last, changed } = await run(origin({}), {
      work: (dir) => {
        work(dir)
        put(dir, { 'kept.md': 'edited\n' })
      },
    })
    expect(published).toEqual([])
    expect(changed).toEqual(['modified kept.md', 'unreadable n/'])
    expect(last).toContain('`n/` (a nested git repository) could not be published')
  })

  // @scenario task-execution: A repository made in a directory the index tracks is not a nested repository
  it('made where the index tracks a file is not nested, and a file added there is carried', async () => {
    const { published } = await run(origin({ 'd/old.md': 'old\n' }), {
      work: (dir) => {
        git(join(dir, 'd'), 'init', '-q')
        put(dir, { 'd/new.md': 'new\n' })
      },
    })
    expect(published.map(sent)).toEqual([{ 'd/new.md': 'new\n' }])
  })

  it('is not made by an empty directory or a broken pointer named .git', async () => {
    const { published } = await run(origin({ a: 'a\n', b: 'b\n' }), {
      work: (dir) => {
        rmSync(join(dir, 'a'))
        mkdirSync(join(dir, 'a/.git'), { recursive: true })
        rmSync(join(dir, 'b'))
        put(dir, { 'b/.git': 'gitdir: gone\n' })
      },
    })
    expect(published.map(sent)).toEqual([{ a: 'removed', b: 'removed' }])
  })
})

describe('what a worker writes into the clone\'s .git', () => {
  // @scenario task-execution: No filter driver runs
  it('names no program that Igor\'s git runs', async () => {
    const { program, ran } = canary()
    const from = origin({ '.gitattributes': '*.f filter=evil\n', 'a.f': 'aaaa\n' })
    await run(from, {
      work: (dir) => {
        put(dir, { 'a.f': 'bbbb\n', 'kept.md': 'edited\n', 'new.md': 'new\n' })
        const settings: [string, string][] = [
          ['filter.evil.clean', program], ['filter.evil.required', 'true'], ['core.fsmonitor', program],
          ['hook.evil.command', program], ['hook.evil.event', 'post-index-change'],
        ]
        // One `git config` at the end, since a later one would run what an earlier one set.
        const text = settings.map(([key, value]) => {
          const [section, ...rest] = key.split('.')
          const name = rest.pop()
          return `[${section}${rest.length === 0 ? '' : ` "${rest.join('.')}"`}]\n\t${name} = ${value}\n`
        })
        appendFileSync(join(dir, '.git/config'), text.join(''))
        const hooks = join(dir, '.git/hooks')
        mkdirSync(hooks, { recursive: true })
        writeFileSync(join(hooks, 'post-index-change'), readFileSync(program))
        chmodSync(join(hooks, 'post-index-change'), 0o755)
      },
    })
    expect(ran()).toBe(false)
  })

  it('does not point Igor at another directory', async () => {
    const outside = tempDir('igor-carry-outside-')
    put(outside, { 'kept.md': 'outside\n', 'secret.md': 'secret\n' })
    const { published } = await run(origin({}), {
      work: (dir) => {
        put(dir, { 'new.md': 'new\n' })
        git(dir, 'config', 'core.worktree', outside)
      },
    })
    expect(published.map(sent)).toEqual([{ 'new.md': 'new\n' }])
  })

  it('does not make git refuse a file for its line endings', async () => {
    const { published } = await run(origin({ '.gitattributes': '* text\n' }), {
      work: (dir) => {
        git(dir, 'config', 'core.safecrlf', 'true')
        put(dir, { 'new.md': 'one\r\n' })
      },
    })
    expect(published.map(sent)).toEqual([{ 'new.md': 'one\n' }])
  })

  it('does not keep Igor from reading the changes of a killed worker', async () => {
    const { r } = await run(origin({}), {
      work: (dir) => {
        put(dir, { 'kept.md': 'edited\n' })
        writeFileSync(join(dir, '.git/index.lock'), '')
        throw new Error('killed')
      },
    })
    expect(r.execution?.changed.map((c) => `${c.kind} ${c.path}`)).toEqual(['modified kept.md'])
  })

  it('does not hide a change that the worker committed', async () => {
    const { published } = await run(origin({}), {
      work: (dir) => {
        put(dir, { 'kept.md': 'edited\n' })
        git(dir, 'commit', '-qam', 'mine')
      },
    })
    expect(published.map(sent)).toEqual([{ 'kept.md': 'edited\n' }])
  })
})

it('sees an edit made in the second the index was written that left the size alone', async () => {
  const dir = origin({})
  const file = join(dir, 'kept.md')
  const second = () => Math.floor(lstatSync(file).ctimeMs / 1000)
  // The change time cannot be set, so this tries again until both writes fall in one second.
  let staged: number
  do {
    put(dir, { 'kept.md': 'kept\n' })
    git(dir, 'update-index', '--refresh')
    staged = second()
    put(dir, { 'kept.md': 'KEPT\n' })
  } while (second() !== staged)
  utimesSync(join(dir, '.git/index'), staged, staged)
  await new Promise((resolve) => setTimeout(resolve, 1100))
  expect((await new ClonedTree(dir, 'o/r').changes()).map((c) => c.content)).toEqual(['KEPT\n'])
})

it('leaves no directory of its own behind, whether or not the read succeeds', async () => {
  const scratch = tempDir('igor-carry-tmp-')
  const dir = origin({})
  const broken = origin({})
  renameSync(join(broken, '.git/index'), join(broken, 'index'))
  symlinkSync('../index', join(broken, '.git/index'))
  vi.stubEnv('TMPDIR', scratch)
  try {
    await new ClonedTree(dir, 'o/r').changes()
    await expect(new ClonedTree(broken, 'o/r').changes()).rejects.toThrow(".git/index is not a file")
    expect(readdirSync(scratch)).toEqual([])
  } finally {
    vi.unstubAllEnvs()
  }
})

it('reads a file with a name that is not text as removed once it is gone', async () => {
  const dir = origin({})
  const name = Buffer.from([0x63, 0xe9])
  const blob = git(dir, 'rev-parse', 'HEAD:kept.md').trim()
  execFileSync('git', ['-C', dir, 'update-index', '-z', '--index-info'], {
    input: Buffer.concat([Buffer.from(`100644 ${blob} 0\t`), name, Buffer.from([0])]),
  })
  git(dir, 'commit', '-qm', 'a name')
  expect(await new ClonedTree(dir, 'o/r').changes()).toEqual([
    { path: name.toString('utf8'), rawName: name, content: '', kind: 'deleted' },
  ])
})

it('reads the same changes twice, from a split index, and leaves the clone\'s own index alone', async () => {
  const dir = origin({ 'a.md': 'a\n' })
  git(dir, 'update-index', '--split-index')
  appendFileSync(join(dir, 'a.md'), 'b\n')
  put(dir, { 'new.md': 'new\n' })
  git(dir, 'init', '-q', 'nested')
  const index = git(dir, 'ls-files', '-s')
  const tree = new ClonedTree(dir, 'o/r')
  const first = await tree.changes()
  expect(first.map((c) => `${c.kind} ${c.path}`)).toEqual(['modified a.md', 'unreadable nested/', 'added new.md'])
  expect(await tree.changes()).toEqual(first)
  expect(git(dir, 'ls-files', '-s')).toBe(index)
})

describe('what the worker leaves in the index', () => {
  it.each(['--skip-worktree', '--assume-unchanged'])('never stands in for the file on disk (%s)', async (flag) => {
    const { published } = await run(origin({ 'a.md': 'a\n', 'b.md': 'b\n' }), {
      work: (dir) => {
        put(dir, { 'kept.md': 'draft\n', 'a.md': 'edited\n' })
        git(dir, 'add', 'kept.md')
        // An entry that says `b.md` is a link, though a file is on disk there.
        const target = execFileSync('git', ['-C', dir, 'hash-object', '-w', '--stdin'], { input: '/etc/passwd' })
        git(dir, 'update-index', '--cacheinfo', `120000,${target.toString().trim()},b.md`)
        git(dir, 'update-index', flag, 'kept.md', 'a.md', 'b.md')
        put(dir, { 'kept.md': 'final\n', 'b.md': 'on disk\n' })
      },
    })
    expect(published.map(sent)).toEqual([{ 'a.md': 'edited\n', 'b.md': 'on disk\n', 'kept.md': 'final\n' }])
  })

  it('never stands in for the file on disk, though its size and times match', async () => {
    const dir = origin({})
    put(dir, { 'kept.md': 'draft\n' })
    utimesSync(join(dir, 'kept.md'), 1000, 1000)
    git(dir, 'add', 'kept.md')
    put(dir, { 'kept.md': 'final\n' })
    utimesSync(join(dir, 'kept.md'), 1000, 1000)
    const [change] = await new ClonedTree(dir, 'o/r').changes()
    expect(change?.content).toBe('final\n')
  })

  it.each([['--no-sparse-index'], ['--sparse-index']])('keeps an edit outside a sparse checkout, and removes nothing (%s)', async (kind) => {
    const from = origin({ 'src/a.md': 'a\n', 'other/b.md': 'b\n', 'other/c.md': 'c\n' })
    const { published } = await run(from, {
      work: (dir) => {
        git(dir, 'sparse-checkout', 'set', '--cone', kind, 'src')
        put(dir, { 'src/a.md': 'edited\n', 'other/b.md': 'edited\n' })
      },
    })
    expect(published.map(sent)).toEqual([{ 'src/a.md': 'edited\n', 'other/b.md': 'edited\n' }])
  })
})

it.each([
  ['committed', (dir: string) => git(dir, 'commit', '-qm', 'moved')],
  ['only staged', () => {}],
])('keeps a file that the worker moved out of its sparse checkout (%s)', async (_how, then) => {
  const { published, changed } = await run(origin({ 'src/a.md': 'a\n', 'other/b.md': 'b\n', 'other/c.md': 'c\n' }), {
    work: (dir) => {
      git(dir, 'mv', 'other/b.md', 'other/new.md')
      put(dir, { 'other/c.md': 'edited\n' })
      git(dir, 'add', 'other/c.md')
      then(dir)
      git(dir, 'sparse-checkout', 'set', 'src')
      git(dir, 'update-index', '--assume-unchanged', 'other/c.md')
      put(dir, { 'src/a.md': 'edited\n' })
    },
  })
  expect(published.map(sent)).toEqual([
    { 'src/a.md': 'edited\n', 'other/b.md': 'removed', 'other/c.md': 'edited\n', 'other/new.md': 'b\n' },
  ])
  expect(changed).toEqual(['added other/new.md', 'deleted other/b.md', 'modified other/c.md', 'modified src/a.md'])
})

it('sees the removal of a file flagged as unchanged', async () => {
  const { published } = await run(origin({ 'a.md': 'a\n' }), {
    work: (dir) => {
      git(dir, 'update-index', '--assume-unchanged', 'a.md')
      unlinkSync(join(dir, 'a.md'))
    },
  })
  expect(published.map(sent)).toEqual([{ 'a.md': 'removed' }])
})

it('stops on files in a submodule\'s directory that the worker made a repository of, with no commit', async () => {
  const { published, changed } = await run(withSubmodule('1'.repeat(40)), {
    work: (dir) => {
      git(join(dir, 'sub'), 'init', '-q')
      put(dir, { 'sub/new.md': 'new\n', 'kept.md': 'edited\n' })
    },
  })
  expect(published).toEqual([])
  expect(changed).toContain('unreadable sub')
})

it('looks at nothing through a link that replaced a directory', async () => {
  const from = origin({ 'libs/a.md': 'a\n', 'n/a': 'a\n' })
  link(from, 'libs/sub', '1'.repeat(40))
  git(from, 'commit', '-qm', 'a submodule')
  const outside = tempDir('igor-carry-outside-')
  put(outside, { 'sub/f.md': 'outside\n' })
  git(outside, 'init', '-q', 'a')
  const { published } = await run(from, {
    work: (dir) => {
      for (const path of ['libs', 'n']) {
        rmSync(join(dir, path), { recursive: true })
        symlinkSync(outside, join(dir, path))
      }
    },
  })
  expect(published.map(sent)).toEqual([{
    libs: `link to ${outside}`, n: `link to ${outside}`, 'libs/a.md': 'removed', 'libs/sub': 'removed', 'n/a': 'removed',
  }])
})

it('gives up on a git command that waits for ever', async () => {
  const dir = origin({})
  put(dir, { 'new/a.md': 'a\n' })
  execFileSync('mkfifo', [join(dir, 'new/.gitattributes')])
  await expect(new ClonedTree(dir, 'o/r', undefined, undefined, 1000).changes()).rejects.toThrow('gave no answer in 1 s')
})

it('takes a file too large to send as one it cannot read, whatever it holds', async () => {
  const dir = origin({})
  for (const name of ['a.bin', 'b.bin']) {
    execFileSync('dd', ['if=/dev/zero', `of=${join(dir, name)}`, 'bs=1048576', 'count=0', 'seek=1100'], { stdio: 'ignore' })
  }
  put(dir, { 'kept.md': 'edited\n', 'new.md': 'new\n' })
  expect((await new ClonedTree(dir, 'o/r').changes()).map((c) => [c.kind, c.path, c.content, 'why' in c ? c.why : undefined])).toEqual([
    ['modified', 'kept.md', 'edited\n', undefined],
    ['unreadable', 'a.bin', '', 'too large to send'],
    ['unreadable', 'b.bin', '', 'too large to send'],
    ['added', 'new.md', 'new\n', undefined],
  ])
}, 120_000)

// @scenario task-execution: A file too large to carry
it('stops the run over a file too large to send, and says so', async () => {
  const { published, last } = await run(origin({}), {
    work: (dir) => {
      execFileSync('dd', ['if=/dev/zero', `of=${join(dir, 'a.bin')}`, 'bs=1048576', 'count=0', 'seek=1100'], { stdio: 'ignore' })
    },
  })
  expect(published).toEqual([])
  expect(last).toContain('`a.bin` (too large to send)')
}, 120_000)

describe('with the machine\'s own git configuration', () => {
  const withGlobal = async (text: string, work: () => Promise<void>): Promise<void> => {
    const file = join(tempDir('igor-carry-config-'), 'config')
    writeFileSync(file, text)
    vi.stubEnv('GIT_CONFIG_GLOBAL', file)
    try {
      await work()
    } finally {
      vi.unstubAllEnvs()
    }
  }

  // @scenario task-execution: No filter driver runs
  it('runs no filter that it defines', () => {
    const { program, ran } = canary()
    return withGlobal('', async () => {
      const from = origin({ '.gitattributes': '*.f filter=ours\n', 'a.f': 'aaaa\n' })
      writeFileSync(process.env['GIT_CONFIG_GLOBAL']!, `[filter "ours"]\n\tclean = ${program}\n`)
      const work = (dir: string) => put(dir, { 'a.f': 'bbbb\n', 'new.f': 'new\n' })
      await run(from, { work })
      expect(ran()).toBe(false)

      // The environment can define one too.
      writeFileSync(process.env['GIT_CONFIG_GLOBAL']!, '')
      vi.stubEnv('GIT_CONFIG_COUNT', '1')
      vi.stubEnv('GIT_CONFIG_KEY_0', 'filter.ours.clean')
      vi.stubEnv('GIT_CONFIG_VALUE_0', program)
      await run(from, { work })
      expect(ran()).toBe(false)
    })
  })

  it('runs no program that it names by a path inside the tree', () => {
    const { program, ran } = canary()
    return withGlobal('[core]\n\thooksPath = tools\n\tfsmonitor = tools/monitor\n[hook "x"]\n\tcommand = tools/hook\n\tevent = post-index-change\n', async () => {
      await run(origin({}), {
        work: (dir) => {
          put(dir, { 'kept.md': 'edited\n' })
          mkdirSync(join(dir, 'tools'))
          for (const name of ['post-index-change', 'monitor', 'hook']) symlinkSync(program, join(dir, 'tools', name))
        },
      })
      expect(ran()).toBe(false)
    })
  })

  it('carries a file whose line endings it has git refuse', () =>
    withGlobal('', async () => {
      const from = origin({})
      writeFileSync(process.env['GIT_CONFIG_GLOBAL']!, '[core]\n\tautocrlf = input\n\tsafecrlf = true\n')
      const { published } = await run(from, { work: (dir) => put(dir, { 'kept.md': 'edited\r\n' }) })
      expect(published.map(sent)).toEqual([{ 'kept.md': 'edited\n' }])
    }))

  it.each([
    ['names no valid first branch', '[init]\n\tdefaultBranch =\n'],
    ['has a line above every section', 'x = 1\n'],
  ])('reads the same where it %s', (_what, text) =>
    withGlobal('', async () => {
      const dir = origin({})
      writeFileSync(process.env['GIT_CONFIG_GLOBAL']!, text)
      const tree = new ClonedTree(dir, 'o/r')
      await tree.beforeWorker()
      put(dir, { 'kept.md': 'edited\n' })
      expect((await tree.changes()).map((c) => c.content)).toEqual(['edited\n'])
    }))

  it('applies it where the environment names another file', () =>
    withGlobal('', async () => {
      const from = origin({})
      writeFileSync(process.env['GIT_CONFIG_GLOBAL']!, '[core]\n\tautocrlf = true\n')
      const other = join(tempDir('igor-carry-other-'), 'config')
      writeFileSync(other, '')
      vi.stubEnv('GIT_CONFIG', other)
      const { published } = await run(from, { work: (dir) => put(dir, { 'kept.md': 'edited\r\n' }) })
      expect(published.map(sent)).toEqual([{ 'kept.md': 'edited\n' }])
    }))

  it('applies settings the environment gives', async () => {
    const from = origin({ 'a.md': 'a\n' })
    vi.stubEnv('GIT_CONFIG_COUNT', '1')
    vi.stubEnv('GIT_CONFIG_KEY_0', 'core.fileMode')
    vi.stubEnv('GIT_CONFIG_VALUE_0', 'false')
    try {
      const { published } = await run(from, {
        work: (dir) => {
          chmodSync(join(dir, 'a.md'), 0o755)
          put(dir, { 'kept.md': 'edited\n' })
        },
      })
      expect(published.map(sent)).toEqual([{ 'kept.md': 'edited\n' }])
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('reads each of its values as git does', () => {
    const ignore = join(tempDir('igor-carry-ignore-'), 'a "quoted" \\ name; #1')
    writeFileSync(ignore, '*.tmp\n')
    const quoted = JSON.stringify(ignore)
    return withGlobal(`[core]\n\texcludesFile = ${quoted}\n[x "a.b \\"c\\" \\\\"]\n\ty = " two\\nlines "\n\tz\n`, async () => {
      const { published } = await run(origin({}), {
        work: (dir) => put(dir, { 'scratch.tmp': 'x\n', 'new.md': 'new\n' }),
      })
      expect(published.map(sent)).toEqual([{ 'new.md': 'new\n' }])
    })
  })

  it('reads the same where it makes new repositories keep their refs in tables', () =>
    withGlobal('', async () => {
      const dir = origin({})
      unlinkSync(join(dir, 'kept.md'))
      const config = process.env['GIT_CONFIG_GLOBAL']!
      writeFileSync(config, '[init]\n\tdefaultRefFormat = reftable\n')
      expect((await new ClonedTree(dir, 'o/r').changes()).map((c) => `${c.kind} ${c.path}`)).toEqual(['deleted kept.md'])
    }))

  it('reads the same where the environment asks for refs in tables', async () => {
    const dir = origin({})
    unlinkSync(join(dir, 'kept.md'))
    vi.stubEnv('GIT_DEFAULT_REF_FORMAT', 'reftable')
    try {
      expect((await new ClonedTree(dir, 'o/r').changes()).map((c) => `${c.kind} ${c.path}`)).toEqual(['deleted kept.md'])
    } finally {
      vi.unstubAllEnvs()
    }
  })

  // @scenario task-execution: Checked-out bytes that a built-in conversion rewrote
  it.each([
    ['info/attributes', '* text eol=crlf\n', '* -text\n'],
    ['config', '[core]\n\tautocrlf = true\n', '[core]\n\tautocrlf = false\n'],
    ['config', '[include]\n\tpath = shared\n', '[core]\n\tautocrlf = false\n'],
    ['config', '[core]\n\tautocrlf\n', '[core]\n\tautocrlf = false\n'],
  ])('converts line endings by the template\'s %s, whatever the worker writes there', (file, given, written) => {
    const from = origin({ 'a.md': 'a\n' })
    const template = tempDir('igor-carry-template-')
    put(template, { [file]: given })
    // For the case where the clone's own file includes another beside it.
    put(template, { shared: '[core]\n\tautocrlf = true\n' })
    return withGlobal(`[init]\n\ttemplateDir = ${template}\n`, async () => {
      const { published } = await run(from, {
        work: (dir) => {
          expect(readFileSync(join(dir, 'a.md'), 'utf8')).toBe('a\r\n')
          put(dir, { 'a.md': 'edited\r\n', [`.git/${file}`]: written })
          // A new time has git read the file again, though nobody edited it.
          utimesSync(join(dir, 'kept.md'), 1, 1)
        },
      })
      expect(published.map(sent)).toEqual([{ 'a.md': 'edited\n' }])
    })
  })

  // @scenario task-execution: Checked-out bytes that a built-in conversion rewrote
  it.each(['onbranch:main', 'gitdir:**/.git'])('applies what it sets only for a clone such as this one (%s)', (condition) =>
    withGlobal('', async () => {
      const from = origin({ 'a.md': 'a\n' })
      const extra = join(tempDir('igor-carry-extra-'), 'config')
      writeFileSync(extra, '[core]\n\tautocrlf = true\n')
      writeFileSync(process.env['GIT_CONFIG_GLOBAL']!, `[includeIf "${condition}"]\n\tpath = ${extra}\n`)
      const { published } = await run(from, {
        work: (dir) => {
          git(dir, 'reset', '-q', '--hard')
          put(dir, { 'a.md': 'edited\r\n' })
          utimesSync(join(dir, 'kept.md'), 1, 1)
        },
      })
      expect(published.map(sent)).toEqual([{ 'a.md': 'edited\n' }])
    }))

  it('leaves out what the template\'s exclude file names, whatever the worker writes there', () => {
    const template = tempDir('igor-carry-template-')
    put(template, { 'info/exclude': '*.tmp\n' })
    return withGlobal(`[init]\n\ttemplateDir = ${template}\n`, async () => {
      const { published } = await run(origin({}), {
        work: (dir) => {
          put(dir, { 'kept.md': 'edited\n', 'scratch.tmp': 'x\n', 'new.md': 'new\n', '.git/info/exclude': '*.md\n' })
        },
      })
      expect(published.map(sent)).toEqual([{ 'kept.md': 'edited\n', 'new.md': 'new\n' }])
    })
  })
})

it('reads a repository whose object names are SHA-256', async () => {
  const dir = tempDir('igor-carry-sha256-')
  git(dir, 'init', '-q', '--object-format=sha256')
  put(dir, { 'a.md': 'a\n' })
  git(dir, 'add', '.')
  git(dir, 'commit', '-qm', 'first')
  const tree = new ClonedTree(dir, 'o/r')
  await tree.beforeWorker()
  put(dir, { 'a.md': 'edited\n' })
  expect((await tree.changes()).map((c) => c.content)).toEqual(['edited\n'])
})

it('reports nothing for a file staged and deleted in a repository with no commit', async () => {
  const dir = tempDir('igor-carry-empty-')
  git(dir, 'init', '-q')
  put(dir, { 'a.md': 'a\n', 'b.md': 'b\n' })
  git(dir, 'add', 'a.md')
  unlinkSync(join(dir, 'a.md'))
  expect((await new ClonedTree(dir, 'o/r').changes()).map((c) => `${c.kind} ${c.path}`)).toEqual(['added b.md'])
})
