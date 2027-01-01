import { execFileSync } from 'node:child_process'
import { chmodSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { git, put, run, sent, type Run } from './run-in-clone.js'
import { tempDir } from './tmp.js'

type Side = (dir: string) => void

const CRLF = 'one\r\ntwo\r\nthree\r\n'
const LF = 'one\ntwo\nthree\n'
/** Has git take every file for text, and store it with LF line endings. */
const TEXT = { '.gitattributes': '* text\n' }

/**
 * A repository whose first commit, on `main`, is what `first` writes. With `ours` and
 * `theirs`, the branch `artifact` is a pull request holding what `ours` does to that commit, and
 * `main` holds what `theirs` does. Every file is stored with the bytes it was written with, whatever attributes the
 * commits hold.
 */
function history(first: Side, ours?: Side, theirs?: Side): string {
  const dir = tempDir('igor-untouched-origin-')
  git(dir, 'init', '-q', '-b', 'main', '.')
  put(join(dir, '.git'), { 'info/attributes': '* -text -working-tree-encoding\n' })
  const commit = (side: Side) => {
    side(dir)
    git(dir, 'add', '-A')
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'a commit')
  }
  commit((at) => {
    put(at, { 'kept.md': 'kept\n', 'both.md': 'first\n' })
    first(at)
  })
  if (ours === undefined || theirs === undefined) return dir
  git(dir, 'checkout', '-qb', 'artifact')
  commit(ours)
  git(dir, 'checkout', '-q', 'main')
  commit(theirs)
  return dir
}

const writes = (files: Record<string, string>): Side => (dir) => put(dir, files)
const ours = writes({ 'both.md': 'ours\n' })
const theirs = (files: Record<string, string>): Side => writes({ 'both.md': 'theirs\n', ...files })
/** Resolves the conflict that `ours` and `theirs` leave. */
const RESOLVED = { 'both.md': 'both\n' }

/** Changes a file's times and not its bytes, so that git reads it again. */
const touch = (dir: string, ...paths: string[]): void => {
  for (const path of paths) utimesSync(join(dir, path), 1, 1)
}
const catchUp = (from: string, work: Side, more: Partial<Run> = {}) =>
  run(from, {
    catchUp: true,
    work: (dir) => {
      put(dir, RESOLVED)
      work(dir)
    },
    ...more,
  })

/** Whether `git status` in the clone reports `path`, so a test shows that git took it for changed. */
const reported = (dir: string, path: string): boolean => git(dir, 'status', '--porcelain', '--', path) !== ''

describe('a file neither the worker nor the merge changed', () => {
  // @scenario task-execution: A merge brings in an attribute that normalises line endings
  // @scenario task-execution: The worker edits a file that git would normalise
  it('is no change where a merge brings in an attribute, and one the worker edits is normalised', async () => {
    const from = history(writes({ 'a.txt': CRLF, 'b.txt': CRLF }), ours, theirs(TEXT))
    const left = await catchUp(from, (dir) => {
      touch(dir, 'a.txt', 'b.txt')
      expect(reported(dir, 'a.txt')).toBe(true)
    })
    expect(left.published.map(sent)).toEqual([{ ...RESOLVED, ...TEXT }])

    const edited = await catchUp(from, (dir) => {
      put(dir, { 'a.txt': CRLF.replace('two', '2') })
      touch(dir, 'b.txt')
    })
    expect(edited.published.map(sent)).toEqual([{ ...RESOLVED, ...TEXT, 'a.txt': LF.replace('two', '2') }])
  })

  // @scenario task-execution: A merge turns off a conversion made at checkout
  it('is no change where a merge turns off the conversion it was checked out with', async () => {
    const before = { '.gitattributes': '* text eol=crlf\n' }
    const after = { '.gitattributes': '* -text\n' }
    const from = history(writes({ ...before, 'a.txt': LF }), ours, theirs(after))
    const { published } = await catchUp(from, (dir) => {
      expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe(CRLF)
      touch(dir, 'a.txt')
      expect(reported(dir, 'a.txt')).toBe(true)
    })
    expect(published.map(sent)).toEqual([{ ...RESOLVED, ...after }])
  })

  // @scenario task-execution: The worker writes an attribute that normalises line endings
  it.each([{ staged: false }, { staged: true }])('is no change where the worker writes the attribute (staged: $staged)', async ({ staged }) => {
    const { published } = await run(history(writes({ 'a.txt': CRLF })), {
      work: (dir) => {
        put(dir, TEXT)
        touch(dir, 'a.txt')
        if (staged) git(dir, 'add', '--renormalize', '.')
        expect(git(dir, 'diff', '--cached', '--name-only').includes('a.txt')).toBe(staged)
      },
    })
    expect(published.map(sent)).toEqual([TEXT])
  })

  // @scenario task-execution: A merge that leaves nothing for a worker
  it('is no change where the merge is clean and no worker runs', async () => {
    const from = history(writes({ 'a.txt': CRLF }), writes({ 'ours.md': 'ours\n' }), writes(TEXT))
    const { published } = await run(from, { catchUp: true, work: () => expect.unreachable('a worker ran') })
    expect(published.map(sent)).toEqual([TEXT])
  })

  // @scenario task-execution: The repository already normalises line endings
  // @scenario task-execution: A run in which the worker changed nothing
  it('is no change where the repository already normalises line endings', async () => {
    const from = history(writes({ ...TEXT, 'a.txt': CRLF }))
    const nothing = await run(from, { work: (dir) => expect(reported(dir, 'a.txt')).toBe(true) })
    expect(nothing.changed).toEqual([])
    expect(nothing.published).toEqual([])
    const other = await run(from, { work: writes({ 'kept.md': 'edited\n' }) })
    expect(other.published.map(sent)).toEqual([{ 'kept.md': 'edited\n' }])
  })
})

describe('a file the merge changed and the worker left alone', () => {
  const moved = 'one\r\ntwo\r\nthree\r\nfour\r\n'

  // @scenario task-execution: A merge changes a file that git would normalise
  // @scenario task-execution: A base change carried through a resolution
  it('is carried as the base stores it', async () => {
    const from = history(writes({ 'a.txt': CRLF }), ours, theirs({ ...TEXT, 'a.txt': moved }))
    const { published } = await catchUp(from, (dir) => touch(dir, 'a.txt'))
    expect(published.map(sent)).toEqual([{ ...RESOLVED, ...TEXT, 'a.txt': moved }])
  })

  // @scenario task-execution: A merge brings in a file that git refuses to stage
  it.each<NonNullable<Run['found']>>([{ status: 'held' }, { status: 'lost', by: 'bob' }])(
    'is carried where git refuses to stage it (claim $status)',
    async (found) => {
      // Git refuses UTF-16 with no byte order mark. The letters outside ASCII show a wrong decoding.
      const utf16 = Buffer.from('caf\u00e9 \u00fe\u00ff\n', 'utf16le')
      const from = history(() => {}, ours, (dir) => {
        theirs({ '.gitattributes': 'wide.txt text working-tree-encoding=UTF-16\n' })(dir)
        writeFileSync(join(dir, 'wide.txt'), utf16)
      })
      const { published } = await catchUp(
        from,
        (dir) => {
          touch(dir, 'wide.txt')
          expect(() => git(dir, 'add', 'wide.txt')).toThrow()
        },
        { found },
      )
      expect(published).toHaveLength(1)
      expect(published[0]!.files.find((f) => f.path === 'wide.txt')?.content).toEqual(utf16)
    },
  )

  // @scenario task-execution: The worker makes a file executable that the merge changed
  it.each([
    { who: 'the base alone', first: CRLF, mine: CRLF, base: moved, merged: moved },
    {
      who: 'both sides, on different lines',
      first: '1\r\n2\r\n3\r\n4\r\n5\r\n',
      mine: 'ours\r\n2\r\n3\r\n4\r\n5\r\n',
      base: '1\r\n2\r\n3\r\n4\r\nbase\r\n',
      merged: 'ours\r\n2\r\n3\r\n4\r\nbase\r\n',
    },
  ])('keeps that content where the worker makes it executable, changed by $who', async ({ first, mine, base, merged }) => {
    const from = history(writes({ 'a.txt': first }), writes({ 'both.md': 'ours\n', 'a.txt': mine }), theirs({ ...TEXT, 'a.txt': base }))
    const { published } = await catchUp(from, (dir) => chmodSync(join(dir, 'a.txt'), 0o755))
    expect(published.map(sent)).toEqual([{ ...RESOLVED, ...TEXT, 'a.txt': { executable: merged } }])
  })

  // @scenario task-execution: A changed path that is still in the working tree
  it('is not removed where it is a link whose target is missing', async () => {
    const from = history(() => {}, ours, (dir) => {
      theirs({})(dir)
      symlinkSync('nowhere', join(dir, 'link'))
    })
    const { published } = await catchUp(from, () => {})
    expect(published.map(sent)).toEqual([{ ...RESOLVED, link: 'link to nowhere' }])
  })

  // @scenario task-execution: A conflict in which only one side has the file
  it('is carried as the base stores it where the pull request deleted it', async () => {
    const from = history(writes({ 'a.txt': CRLF }), (dir) => rmSync(join(dir, 'a.txt')), writes({ ...TEXT, 'a.txt': moved }))
    const { published } = await run(from, {
      catchUp: true,
      work: (dir) => {
        expect(git(dir, 'status', '--porcelain', 'a.txt')).toBe('DU a.txt\n')
        touch(dir, 'a.txt')
      },
    })
    expect(published.map(sent)).toEqual([{ ...TEXT, 'a.txt': moved }])
  })
})

describe('a file in conflict that the worker kept', () => {
  const how: [string, Side][] = [
    ['git add', (dir) => void git(dir, 'add', '-A')],
    [
      'git commit',
      (dir) => {
        git(dir, 'add', '-A')
        git(dir, 'commit', '-qm', 'resolved')
      },
    ],
    ['git rm --cached', (dir) => void git(dir, 'rm', '-q', '--cached', 'a.txt')],
  ]
  const deletedByBase = (attributes: Record<string, string>, text: string) =>
    history(writes({ ...attributes, 'a.txt': text }), writes({ 'a.txt': `mine${text}` }), (dir) => rmSync(join(dir, 'a.txt')))

  // @scenario task-execution: A file in conflict left as the artifact's branch had it
  it('is published as its branch has it where the worker declares that it undoes the deletion', async () => {
    const from = history(
      writes({ 'a.txt': CRLF }),
      (dir) => {
        put(dir, { 'a.txt': `mine${CRLF}` })
        chmodSync(join(dir, 'a.txt'), 0o755)
      },
      (dir) => {
        rmSync(join(dir, 'a.txt'))
        put(dir, TEXT)
      },
    )
    const { published } = await run(from, {
      catchUp: true,
      work: (dir, outbox) => {
        touch(dir, 'a.txt')
        put(outbox, { 'reverts.json': JSON.stringify({ reverts: [{ path: 'a.txt', discards: 'deleted' }] }) })
      },
    })
    expect(published.map(sent)).toEqual([{ ...TEXT, 'a.txt': { executable: `mine${CRLF}` } }])
  })

  it.each(how)('is a change where git would normalise it, after %s', async (_how, work) => {
    const { changed, last } = await run(deletedByBase(TEXT, CRLF), { catchUp: true, work })
    expect(changed).toEqual(['modified a.txt'])
    expect(last).toContain('would undo what main did to a.txt')
  })

  it('is a change where the worker only took it out of the index', async () => {
    const { changed } = await run(deletedByBase({}, LF), { catchUp: true, work: how[2]![1] })
    expect(changed).toEqual(['modified a.txt'])
  })

  const lines = (...changed: [number, string][]) => {
    const all = Array.from({ length: 20 }, (_, i) => `line ${i + 1}\n`)
    for (const [at, text] of changed) all[at - 1] = `${text}\n`
    return all.join('')
  }
  // @scenario task-execution: A file in conflict left as the artifact's branch had it
  it("shows that the worker kept the pull request's name for a file each side renamed", async () => {
    const renames = (to: string): Side => (dir) => void git(dir, 'mv', 'x.txt', to)
    const from = history(writes({ 'x.txt': lines() }), renames('y.txt'), renames('z.txt'))
    const { published, changed } = await run(from, {
      catchUp: true,
      work: (dir, outbox) => {
        const discards = git(dir, 'hash-object', 'z.txt').trim()
        rmSync(join(dir, 'z.txt'))
        put(outbox, { 'reverts.json': JSON.stringify({ reverts: [{ path: 'z.txt', discards }] }) })
      },
    })
    expect(changed).toEqual(['modified y.txt'])
    expect(published.map(sent)).toEqual([{ 'y.txt': lines() }])
  })

  it.each([
    { conflict: 'another file in conflict', line: 1 },
    { conflict: 'another file merged cleanly', line: 18 },
  ])('does not count as kept where the worker aborted the merge, with $conflict', async ({ line }) => {
    const from = history(
      writes({ 'x.txt': lines(), 'c.txt': lines() }),
      (dir) => {
        git(dir, 'mv', 'x.txt', 'y.txt')
        put(dir, { 'c.txt': lines([1, 'ours']) })
      },
      (dir) => {
        rmSync(join(dir, 'x.txt'))
        put(dir, { 'c.txt': lines([line, 'theirs']) })
      },
    )
    const { published, changed, last } = await run(from, {
      catchUp: true,
      work: (dir) => {
        expect(git(dir, 'status', '--porcelain', 'y.txt')).toBe('UD y.txt\n')
        git(dir, 'merge', '--abort')
      },
    })
    expect(published).toEqual([])
    expect(changed).toEqual([])
    expect(last).toContain('abandoned')
  })

  it.each([{ attributes: TEXT }, { attributes: {} }])('is no change after git merge --abort, though git reports it ($attributes)', async ({ attributes }) => {
    const { changed, last } = await run(deletedByBase(attributes, CRLF), {
      catchUp: true,
      work: (dir) => {
        git(dir, 'merge', '--abort')
        touch(dir, 'a.txt')
      },
    })
    expect(changed).toEqual([])
    expect(last).toContain('abandoned')
  })

  it('is not taken for resolved by a file whose line endings the base changed, after git merge --abort', async () => {
    const attributes = { '.gitattributes': '* text=auto eol=crlf\n' }
    const from = history(writes({ ...attributes, 'a.txt': CRLF, 'c.txt': lines() }), writes({ 'c.txt': lines([1, 'ours']) }), (dir) =>
      put(dir, { 'a.txt': LF, 'c.txt': lines([1, 'theirs'], [16, 'a fix']) }),
    )
    const { published, last } = await run(from, { catchUp: true, work: (dir) => void git(dir, 'merge', '--abort') })
    expect(published).toEqual([])
    expect(last).toContain('abandoned')
  })
})

describe('a file whose bytes the worker left alone', () => {
  // @scenario task-execution: The worker changes only a file's executable bit
  it('keeps its blob where the worker makes it executable', async () => {
    const { published } = await run(history(writes({ ...TEXT, 'a.txt': CRLF })), {
      work: (dir) => chmodSync(join(dir, 'a.txt'), 0o755),
    })
    expect(published.map(sent)).toEqual([{ 'a.txt': { executable: CRLF } }])
  })

  it('is carried as the worker left it where an edit keeps its size and times', async () => {
    const { published } = await run(history(writes({ 'a.txt': 'one\n' })), {
      work: (dir) => {
        const { atime, mtime } = statSync(join(dir, 'a.txt'))
        put(dir, { 'a.txt': 'two\n' })
        utimesSync(join(dir, 'a.txt'), atime, mtime)
      },
    })
    expect(published.map(sent)).toEqual([{ 'a.txt': 'two\n' }])
  })

  it('is removed where a directory takes its place', async () => {
    const { published } = await run(history(writes({ ...TEXT, 'a.txt': CRLF })), {
      work: (dir) => {
        rmSync(join(dir, 'a.txt'))
        put(dir, { 'a.txt/inner': CRLF })
      },
    })
    expect(published.map(sent)).toEqual([{ 'a.txt': 'removed', 'a.txt/inner': LF }])
  })

  it.each([{ catchUp: false }, { catchUp: true }])('is compared with the commit where a file is named HEAD (catch-up: $catchUp)', async ({ catchUp }) => {
    const from = history(writes({ HEAD: 'text\n', 'a.txt': 'a\n' }), writes({ 'ours.md': 'ours\n' }), writes({ 'base.md': 'base\n' }))
    git(from, 'checkout', '-q', 'main')
    const { published } = await run(from, {
      catchUp,
      work: (dir) => chmodSync(join(dir, 'a.txt'), 0o755),
    })
    expect(published.map(sent)).toEqual([catchUp ? { 'base.md': 'base\n' } : { 'a.txt': { executable: 'a\n' } }])
  })

  // @scenario task-execution: An untouched file too large to carry
  it('stops the run where it is too large to send and the worker makes it executable', async () => {
    const from = history((dir) => {
      execFileSync('dd', ['if=/dev/zero', `of=${join(dir, 'a.bin')}`, 'bs=1048576', 'count=0', 'seek=300'], { stdio: 'ignore' })
    })
    const { published, last } = await run(from, { work: (dir) => chmodSync(join(dir, 'a.bin'), 0o755) })
    expect(published).toEqual([])
    expect(last).toContain('`a.bin` (too large to send)')
  }, 120_000)

  // @scenario task-execution: The worker replaces a file with a link to the same content
  it('is carried as a link where the worker replaces it with one to the same bytes', async () => {
    const { published } = await run(history(writes({ 'a.txt': CRLF, 'copy.txt': CRLF })), {
      work: (dir) => {
        rmSync(join(dir, 'a.txt'))
        symlinkSync('copy.txt', join(dir, 'a.txt'))
      },
    })
    expect(published.map(sent)).toEqual([{ 'a.txt': 'link to copy.txt' }])
  })

  // @scenario task-execution: The worker stops tracking a file that stays on disk
  it.each([{}, { '.gitattributes': '*.txt filter=secret\n' }])(
    'is removed where the worker stops tracking it and has git ignore it (%o)',
    async (attributes) => {
      const { published } = await run(history(writes({ ...attributes, 'a.txt': CRLF })), {
        work: (dir) => {
          git(dir, 'rm', '-q', '--cached', 'a.txt')
          put(dir, { '.gitignore': 'a.txt\n' })
        },
      })
      expect(published.map(sent)).toEqual([{ '.gitignore': 'a.txt\n', 'a.txt': 'removed' }])
    },
  )

  // @scenario task-execution: The worker stops tracking a file that git does not ignore
  it('is neither removed nor changed where the worker only takes it out of the index', async () => {
    const from = history(writes({ 'a.txt': CRLF }))
    const untrack = (dir: string) => void git(dir, 'rm', '-q', '--cached', 'a.txt')
    const left = await run(from, { work: untrack })
    expect(left.changed).toEqual([])
    expect(left.published).toEqual([])
    const edited = await run(from, {
      work: (dir) => {
        untrack(dir)
        put(dir, { 'a.txt': 'new\n' })
      },
    })
    expect(edited.changed).toEqual(['modified a.txt'])
    expect(edited.published.map(sent)).toEqual([{ 'a.txt': 'new\n' }])
  })

  // @scenario task-execution: A link left where a directory was moved from
  it('is removed at its old path where a link there leads to the directory it was moved to', async () => {
    const { published } = await run(history(writes({ 'docs/a.md': 'a\n' })), {
      work: (dir) => {
        renameSync(join(dir, 'docs'), join(dir, 'documentation'))
        symlinkSync('documentation', join(dir, 'docs'))
      },
    })
    expect(published.map(sent)).toEqual([
      { docs: 'link to documentation', 'documentation/a.md': 'a\n', 'docs/a.md': 'removed' },
    ])
  })

  // @scenario task-execution: A conflict over the mode alone
  it('stops the run where the sides of a merge added it with different modes', async () => {
    const add = (mode: number): Side => (dir) => {
      put(dir, { 'run.sh': 'echo\n' })
      chmodSync(join(dir, 'run.sh'), mode)
    }
    const { published, last } = await run(history(() => {}, add(0o755), add(0o644)), { catchUp: true, work: () => {} })
    expect(published).toEqual([])
    expect(last).toContain('`run.sh`')
  })

  const onlyOnLinux = 'does not stop the run where its name is not text'
  const linux = process.platform === 'linux'
  if (!linux) console.warn(`not run, because this system refuses a name that is not valid UTF-8: ${onlyOnLinux}`)
  it.skipIf(!linux)(onlyOnLinux, async () => {
    const at = (dir: string) => Buffer.concat([Buffer.from(`${dir}/a`), Buffer.from([0xff])])
    const from = history((dir) => {
      put(dir, TEXT)
      writeFileSync(at(dir), CRLF)
    })
    const { published } = await run(from, {
      work: (dir) => {
        put(dir, { 'kept.md': 'edited\n' })
        utimesSync(at(dir), 1, 1)
      },
    })
    expect(published.map(sent)).toEqual([{ 'kept.md': 'edited\n' }])
  })

  /** Whether the file system takes two names that differ in case for one file. */
  const looseCase = (() => {
    const dir = tempDir('igor-untouched-case-')
    put(dir, { a: '' })
    return statSync(join(dir, 'A'), { throwIfNoEntry: false }) !== undefined
  })()
  const changedCase = 'is removed at its old name where the worker changes only the case of the name'
  if (!looseCase) console.warn(`not run, because this file system tells names apart by case: ${changedCase}`)
  // @scenario task-execution: A file name changed only in case
  it.skipIf(!looseCase)(changedCase, async () => {
    const { published } = await run(history(writes({ 'File.txt': 'text\n' })), {
      work: (dir) => void git(dir, 'mv', 'File.txt', 'file.txt'),
    })
    expect(published.map(sent)).toEqual([{ 'file.txt': 'text\n', 'File.txt': 'removed' }])
  })
})
