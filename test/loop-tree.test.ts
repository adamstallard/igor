import { execFileSync } from 'node:child_process'
import {
  chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, symlinkSync, utimesSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { LoopTree, type Change } from '../src/loop-tree.js'
import { fateOf } from '../src/path-fate.js'
import { changesBetween, openSeen, SYMLINK, type Reading } from '../src/path-state.js'
import { commit, commitEntry, git, openTree, upstream, workerTree, write } from './support/two-phase.js'
import { tempDir } from './tmp.js'

const AUTHOR = { name: 'igor-frontend[bot]', email: '1+igor-frontend[bot]@users.noreply.github.com' }

const open: LoopTree[] = []
afterEach(async () => {
  for (const tree of open.splice(0)) await tree.release()
})

/** What a run past phase one publishes of the changes between two readings, and the paths it leaves out. */
function between(before: Reading, after: Reading): { changes: Change[]; unreadable: string[] } {
  const out = { changes: [] as Change[], unreadable: [] as string[] }
  for (const { name: path, before: was, after: now } of changesBetween(before, after)) {
    const fate = fateOf(was?.kind ?? 'absent', now?.kind ?? 'absent', path, 'two')
    if (fate === 'deleted') out.changes.push({ path })
    else if (fate === 'left-out') out.unreadable.push(path)
    else if (now?.kind === 'link') out.changes.push({ path, mode: SYMLINK, blob: now.blob! })
    else if (now?.kind === 'file') out.changes.push({ path, mode: now.executable ? '100755' : '100644', blob: now.blob! })
  }
  return out
}

/** A worker's directory and the loop's own tree, both at `main`. */
async function both(files: Record<string, string>) {
  const origin = upstream(files)
  const start = git(origin, 'rev-parse', 'HEAD')
  const dir = workerTree(origin)
  const tree = await openTree(origin, start)
  open.push(tree)
  const over = await tree.treeOf(start)
  const before = await tree.snapshot(dir, over)
  return {
    origin, start, dir, tree, over, before,
    after: () => tree.snapshot(dir, over, before),
    changed: async () => between(before, await tree.snapshot(dir, over, before)),
  }
}

describe('what a worker changed, read without its git configuration', () => {
  it('finds nothing in an untouched directory, whatever the repository holds', async () => {
    const { changed } = await both({
      '.gitattributes': '*.txt text eol=crlf\n*.id ident\n', 'a.txt': 'one\ntwo\n', 'b.id': '$Id$\n',
      '.gitignore': 'kept.log\n', 'kept.log': 'tracked though ignored\n',
    })
    expect(await changed()).toEqual({ changes: [], unreadable: [] })
  })

  it('takes content, mode, links and removals as they stand on disk', async () => {
    const { dir, tree, over, changed } = await both({ 'src/a': 'a\n', 'src/b': 'b\n', 'run.sh': 'echo\n', '.gitignore': '*.log\n', 'old.log': '1\n' })
    const binary = Buffer.from([0, 255, 254, 10, 0])
    writeFileSync(join(dir, 'logo.bin'), binary)
    write(dir, { 'src/b': null, 'old.log': '2\n', 'new.log': 'ignored\n' })
    chmodSync(join(dir, 'run.sh'), 0o755)
    symlinkSync('/etc/passwd', join(dir, 'link'))
    const { changes, unreadable } = await changed()
    expect(unreadable).toEqual([])
    expect(changes.map((c) => [c.path, c.mode])).toEqual([
      ['link', SYMLINK], ['logo.bin', '100644'], ['old.log', '100644'], ['run.sh', '100755'], ['src/b', undefined],
    ])
    const laid = await tree.lay(over, changes)
    expect(await tree.text(laid, 'link')).toBe('/etc/passwd')
    expect((await tree.git(['cat-file', 'blob', (await tree.files(laid)).get('logo.bin')!.blob])).equals(binary)).toBe(true)
    expect((await tree.files(laid)).has('src/b')).toBe(false)
  })

  it('gives a rename as a removal and an addition, also one of case alone', async () => {
    const { dir, changed } = await both({ 'docs/a.md': 'text\n', 'Read.md': 'r\n' })
    renameSync(join(dir, 'docs/a.md'), join(dir, 'docs/b.md'))
    renameSync(join(dir, 'Read.md'), join(dir, 'READ.md'))
    expect((await changed()).changes.map((c) => [c.path, c.mode !== undefined])).toEqual([
      ['READ.md', true], ['Read.md', false], ['docs/a.md', false], ['docs/b.md', true],
    ])
  })

  it('lets a directory become a file', async () => {
    const { dir, tree, over, changed } = await both({ 'a/b': '1\n', 'a/c': '2\n' })
    write(dir, { a: null })
    write(dir, { a: 'file\n' })
    expect([...(await tree.files(await tree.lay(over, (await changed()).changes))).keys()]).toEqual(['a'])
  })

  it('names what it cannot read, and does not take it for removed', async () => {
    const { dir, changed } = await both({ 'src/locked': 'x\n', 'src/dir/f': 'x\n', 'lib/own': 'x\n', '.gitignore': 'cache/\n' })
    chmodSync(join(dir, 'src/locked'), 0o000)
    chmodSync(join(dir, 'src/dir'), 0o000)
    git(dir, 'init', '-q', 'lib')
    git(dir, 'init', '-q', 'cache/nested')
    const { changes, unreadable } = await changed()
    chmodSync(join(dir, 'src/dir'), 0o755)
    expect(changes).toEqual([])
    expect(unreadable).toEqual(['lib', 'src/dir', 'src/locked'])
  })

  it('keeps a tracked file of an ignored directory that it cannot open', async () => {
    const { dir, changed } = await both({ '.gitignore': 'dist/\n', 'dist/keep': 'x\n' })
    chmodSync(join(dir, 'dist'), 0o000)
    const { changes, unreadable } = await changed()
    chmodSync(join(dir, 'dist'), 0o755)
    expect([changes, unreadable]).toEqual([[], ['dist']])
  })

  it('keeps the line endings of the lines that were not edited', async () => {
    const origin = upstream({ 'c.txt': 'one\r\ntwo\r\n', 'run.txt': 'one\r\n' })
    const start = commit(origin, { '.gitattributes': '* text=auto\n' })
    const dir = workerTree(origin)
    const tree = await openTree(origin, start)
    open.push(tree)
    const over = await tree.treeOf(start)
    expect(await tree.text(over, 'c.txt')).toBe('one\r\ntwo\r\n')
    const before = await tree.snapshot(dir, over)
    writeFileSync(join(dir, 'c.txt'), 'one\r\nTWO\r\n')
    chmodSync(join(dir, 'run.txt'), 0o755)
    const { changes } = between(before, await tree.snapshot(dir, over, before))
    const laid = await tree.lay(over, changes)
    expect([await tree.text(laid, 'c.txt'), await tree.text(laid, 'run.txt')]).toEqual(['one\r\nTWO\r\n', 'one\r\n'])
  })

  /** A repository with an empty submodule at `sub`, whose commit is the repository's own first one. */
  async function withSubmodule() {
    const origin = upstream({ a: 'a\n' })
    const at = git(origin, 'rev-parse', 'HEAD')
    const start = commitEntry(origin, at, '160000', at, Buffer.from('sub'))
    git(origin, 'branch', 'with-sub', start)
    const dir = workerTree(origin, 'with-sub')
    const tree = await openTree(origin, start)
    open.push(tree)
    const over = await tree.treeOf(start)
    const fetch = (): void => {
      // What `git submodule update --init` leaves: a file that says where the submodule's own `.git` is.
      mkdirSync(join(dir, '.git/modules'), { recursive: true })
      git(dir, 'clone', '-q', '--separate-git-dir', join(dir, '.git/modules/sub'), origin, 'sub')
      git(join(dir, 'sub'), 'checkout', '-q', '--detach', at)
      writeFileSync(join(dir, 'sub/.git'), 'gitdir: ../.git/modules/sub\n')
    }
    return { dir, tree, over, fetch }
  }

  it('sees a submodule removed', async () => {
    const { dir, tree, over } = await withSubmodule()
    const before = await tree.snapshot(dir, over)
    write(dir, { sub: null })
    const { changes, unreadable } = between(before, await tree.snapshot(dir, over, before))
    expect([changes, unreadable]).toEqual([[{ path: 'sub' }], []])
    expect([...(await tree.files(await tree.lay(over, changes))).keys()]).toEqual(['a'])
  })

  // Only the submodule's own git could say what changed in it, and the worker may have written its configuration.
  it('names a submodule once, whatever the worker did in it', async () => {
    const { dir, tree, over, fetch } = await withSubmodule()
    const empty = await tree.snapshot(dir, over)
    write(dir, { 'sub/stray': 'x\n' })
    expect(between(empty, await tree.snapshot(dir, over, empty))).toEqual({ changes: [], unreadable: ['sub'] })
    write(dir, { 'sub/stray': null })
    expect(between(empty, await tree.snapshot(dir, over, empty))).toEqual({ changes: [], unreadable: [] })
    fetch()
    const fetched = await tree.snapshot(dir, over, empty)
    expect(between(empty, fetched)).toEqual({ changes: [], unreadable: ['sub'] })
    write(dir, { 'sub/a': 'edited\n', 'sub/in/f': 'x\n' })
    const edited = await tree.snapshot(dir, over, fetched)
    expect(between(fetched, edited)).toEqual({ changes: [], unreadable: ['sub'] })
    write(dir, { 'sub/in/f': 'y\n' })
    expect(between(edited, await tree.snapshot(dir, over, edited))).toEqual({ changes: [], unreadable: ['sub'] })
  })

  it('names a file that git refuses to convert, and takes the rest', async () => {
    const { dir, changed } = await both({ '.gitattributes': '*.rc working-tree-encoding=UTF-16\n', a: 'a\n' })
    write(dir, { 'a.rc': 'plain\n', a: 'b\n' })
    const { changes, unreadable } = await changed()
    expect([changes.map((c) => c.path), unreadable]).toEqual([['a'], ['a.rc']])
  })

  it('runs no program that the worker configured in any repository it left', async () => {
    const { dir, changed } = await both({ a: 'a\n' })
    const ran = join(tempDir('igor-two-phase-'), 'ran')
    const evil = join(dir, 'evil.sh')
    writeFileSync(evil, `#!/bin/sh\ntouch ${ran}\ncat\n`)
    chmodSync(evil, 0o755)
    git(dir, 'init', '-q', 'nested')
    for (const at of [dir, join(dir, 'nested')]) {
      git(at, 'config', 'core.fsmonitor', evil)
      git(at, 'config', 'filter.evil.clean', evil)
      git(at, 'config', 'filter.evil.smudge', evil)
      writeFileSync(join(at, '.gitattributes'), '* filter=evil diff=evil merge=evil\n')
      for (const hook of ['pre-commit', 'post-checkout', 'post-index-change', 'reference-transaction', 'pre-push']) {
        mkdirSync(join(at, '.git/hooks'), { recursive: true })
        writeFileSync(join(at, '.git/hooks', hook), `#!/bin/sh\ntouch ${ran}\n`, { mode: 0o755 })
      }
    }
    write(dir, { a: 'changed\n' })
    // `a` and `evil.sh` have a filter now, which is not run.
    expect(await changed()).toEqual({ changes: [], unreadable: ['.gitattributes', 'a', 'evil.sh', 'nested'] })
    expect(existsSync(ran)).toBe(false)
  })
})

describe('what a worker left, where a test is the only thing that would notice', () => {
  it('takes the removal of a file that is tracked though ignored', async () => {
    const { dir, changed } = await both({ '.gitignore': '*.log\n', 'old.log': '1\n' })
    write(dir, { 'old.log': null })
    expect(await changed()).toEqual({ changes: [{ path: 'old.log' }], unreadable: [] })
  })

  // Opening a pipe waits for somebody to write to it, which nobody does.
  it('names a pipe without opening it', async () => {
    const { dir, changed } = await both({ a: 'a\n' })
    execFileSync('mkfifo', [join(dir, 'pipe')])
    expect((await changed()).unreadable).toEqual(['pipe'])
  })

  // A file of rules is the one kind of file that is read even where nobody changed it.
  it('waits for no pipe that stands in for a file of rules', async () => {
    const { dir, changed } = await both({ '.gitignore': '*.log\n', a: 'a\n' })
    write(dir, { '.gitignore': null, 'new.log': 'x\n' })
    execFileSync('mkfifo', [join(dir, '.gitignore')])
    const { changes, unreadable } = await changed()
    expect([changes.map((c) => c.path), unreadable]).toEqual([['new.log'], ['.gitignore']])
  })

  it('publishes an ignored file under openspec/, and passes over any other', async () => {
    const { dir, changed } = await both({ '.gitignore': '*.cfg\nbuild/\n', 'src/a': 'a\n' })
    write(dir, {
      'openspec/changes/x/model/B.tla': 'm\n', 'openspec/changes/x/model/B.cfg': 'c\n', 'openspec/changes/x/.gitignore': 'tasks.md\n',
      'openspec/changes/x/tasks.md': 't\n', 'src/local.cfg': 'x\n', 'src/build/out': 'x\n', build: 'a file, and no directory\n',
    })
    const { changes, unreadable } = await changed()
    expect(unreadable).toEqual([])
    expect(changes.map((c) => c.path)).toEqual([
      'build', 'openspec/changes/x/.gitignore', 'openspec/changes/x/model/B.cfg', 'openspec/changes/x/model/B.tla', 'openspec/changes/x/tasks.md',
    ])
  })

  // Git reads a name that starts with a colon as a pattern, unless told otherwise.
  it('takes a name for a name, whatever it starts with', async () => {
    const { dir, changed } = await both({ '.gitignore': 'build\n:memory:\n' })
    write(dir, { ':!x': 'x\n', ':(draft) a': 'x\n', ':build': 'x\n', ':memory:': 'x\n', build: 'x\n', './-z': 'x\n', ':dir/f': 'x\n' })
    expect((await changed()).changes.map((c) => c.path)).toEqual(['-z', ':!x', ':(draft) a', ':build', ':dir/f'])
  })

  it('says nothing of what was there before the worker, unless it changed', async () => {
    const origin = upstream({ a: 'a\n', '.gitignore': 'cache/\n' })
    symlinkSync('a', join(origin, 'moved'))
    symlinkSync('a', join(origin, 'same'))
    const start = commit(origin, {})
    const dir = workerTree(origin)
    execFileSync('mkfifo', [join(dir, 'pipe')])
    execFileSync('mkfifo', [join(dir, 'other')])
    git(dir, 'init', '-q', 'nested')
    write(dir, { 'cache/x': 'x\n' })
    const tree = await openTree(origin, start)
    open.push(tree)
    const over = await tree.treeOf(start)
    const before = await tree.snapshot(dir, over)
    expect(changesBetween(before, await tree.snapshot(dir, over, before))).toEqual([])

    write(dir, { moved: null, same: null, other: null })
    symlinkSync('.gitignore', join(dir, 'moved'))
    symlinkSync('a', join(dir, 'same'))
    execFileSync('mkfifo', [join(dir, 'other')])
    const { changes, unreadable } = between(before, await tree.snapshot(dir, over, before))
    expect([changes.map((c) => c.path), unreadable]).toEqual([['moved'], ['other']])
  })

  // The loop copies a file to a directory of its own, whose path can be longer than the worker's.
  it('names a file whose path is too long to copy, and goes on', async () => {
    const { dir, changed } = await both({ a: 'a\n' })
    const limit = process.platform === 'darwin' ? 1024 : 4096
    let deep = realpathSync(dir)
    while (deep.length < limit - 260) deep += `/${'d'.repeat(200)}`
    deep += `/${'d'.repeat(limit - deep.length - 30)}`
    mkdirSync(`${deep}/${'d'.repeat(limit - deep.length - 3)}`, { recursive: true })
    writeFileSync(`${deep}/${'e'.repeat(limit - deep.length - 3)}`, 'x\n')
    write(dir, { a: 'b\n' })
    const { changes, unreadable } = await changed()
    expect([changes.map((c) => c.path), unreadable.map((name) => name.slice(-9))]).toEqual([['a'], ['eeeeeeeee']])
  })

  it('names an ignored directory and lists nothing in it', async () => {
    const { dir, after } = await both({ '.gitignore': 'node_modules/\n', 'pkg/a': 'a\n' })
    write(dir, { 'node_modules/m/i.js': 'x\n', 'pkg/node_modules/n/i.js': 'x\n' })
    const { paths } = await after()
    expect([...paths].filter(([, state]) => state.kind === 'ignored').map(([name]) => name)).toEqual(['node_modules/', 'pkg/node_modules/'])
    expect([...paths.keys()].filter((name) => name.includes('i.js'))).toEqual([])
  })

  it('sees a tracked file whose place an ignored directory took', async () => {
    const { dir, changed } = await both({ '.gitignore': 'out/\n', out: 'x\n' })
    write(dir, { out: null })
    write(dir, { 'out/made': 'x\n' })
    expect(await changed()).toEqual({ changes: [{ path: 'out' }], unreadable: [] })
  })

  it('sees an edit whose size and time the worker set back', async () => {
    const { dir, changed } = await both({ a: 'one\n' })
    const { atime, mtime } = statSync(join(dir, 'a'))
    writeFileSync(join(dir, 'a'), 'two\n')
    utimesSync(join(dir, 'a'), atime, mtime)
    expect((await changed()).changes.map((c) => c.path)).toEqual(['a'])
  })

  it("sees an edit that the worker told its own git to hide", async () => {
    const { dir, changed } = await both({ a: 'a\n', b: 'b\n' })
    git(dir, 'update-index', '--skip-worktree', 'a')
    git(dir, 'update-index', '--assume-unchanged', 'b')
    write(dir, { a: '1\n', b: '2\n' })
    expect((await changed()).changes.map((c) => c.path)).toEqual(['a', 'b'])
  })

  // A filter may be there to encrypt, and what has been pushed cannot be taken back.
  it('never publishes the raw content of a file that has a filter', async () => {
    const { dir, changed, tree, before, after } = await both({ '.gitattributes': '*.key filter=crypt\n', 'a.key': 'stored\n', 'b.key': 'stored\n', 'c.key': 'same\n' })
    write(dir, { '.gitattributes': '*.pem filter=crypt\n', 'a.key': 'secret\n', 'new.key': 'secret\n', 'new.pem': 'secret\n', 'c.key': 'same\n' })
    chmodSync(join(dir, 'b.key'), 0o755)
    const { changes, unreadable } = await changed()
    expect(unreadable).toEqual(['a.key', 'new.key', 'new.pem'])
    expect(changes.map((c) => [c.path, c.mode])).toEqual([['.gitattributes', '100644'], ['b.key', '100755']])
    expect(await tree.text(await tree.lay(await tree.treeOf('HEAD'), changes), 'b.key')).toBe('stored\n')
    expect(changesBetween(before, await after()).find((c) => c.name === 'a.key')?.after).toMatchObject({ kind: 'unreadable', why: expect.stringContaining('filter') })
  })

  it('opens no file through a directory that became a link', async () => {
    const dir = realpathSync(tempDir('igor-two-phase-'))
    const outside = realpathSync(tempDir('igor-two-phase-'))
    write(dir, { 'sub/f': 'x\n' })
    write(outside, { f: 'secret\n' })
    const file = await openSeen(dir, 'sub/f', lstatSync(join(dir, 'sub/f'), { bigint: true }))
    expect(file).toBeDefined()
    await file?.close()
    write(dir, { sub: null })
    symlinkSync(outside, join(dir, 'sub'))
    const through = lstatSync(join(dir, 'sub/f'), { bigint: true })
    expect(await openSeen(dir, 'sub/f', through).catch(() => undefined)).toBeUndefined()
  })

  it('leaves nothing behind in the directory or beside the clone', async () => {
    const { dir, tree, changed } = await both({ a: 'a\n' })
    write(dir, { a: 'b\n' })
    await changed()
    expect(readdirSync(dir).sort()).toEqual(['.git', 'a'])
    expect(readdirSync(join(tree.path, '..')).sort()).toEqual(['home', 'repo'])
  })
})

describe("the loop's own tree", () => {
  it('shows the script a file that an attribute hides from `git archive`', async () => {
    const { tree } = await both({ 'openspec/.gitattributes': '* export-ignore\n', 'openspec/changes/x/proposal.md': 'x\n' })
    const tar = await tree.git(['archive', '--format=tar', await tree.treeOf('HEAD'), '--', 'openspec'])
    expect(tar.toString('latin1')).toContain('openspec/changes/x/proposal.md')
  })

  it('shows the script and a read the stored text of a file that an attribute gives another encoding', async () => {
    const origin = upstream({ 'openspec/a.md': 'plain text\n' })
    const attributes = git(origin, 'rev-parse', `${commit(origin, { a: '*.md working-tree-encoding=UTF-16\n' })}:a`)
    const tree = await openTree(origin, commitEntry(origin, 'HEAD', '100644', attributes, Buffer.from('openspec/.gitattributes')))
    open.push(tree)
    const tar = await tree.git(['archive', '--format=tar', await tree.treeOf('HEAD'), '--', 'openspec'])
    expect(tar.toString('latin1')).toContain('plain text')
    const copy = await tree.copy(await tree.treeOf('HEAD'))
    expect(readFileSync(join(copy, 'openspec/a.md'), 'utf8')).toBe('plain text\n')
  })

  it('merges the base as git does, and names what conflicts', async () => {
    const origin = upstream({ both: '1\n', base: '1\n', ours: '1\n' })
    git(origin, 'checkout', '-q', '-b', 'work')
    const start = commit(origin, { both: 'ours\n', ours: '2\n' })
    git(origin, 'checkout', '-q', 'main')
    const base = commit(origin, { both: 'theirs\n', base: '2\n' })
    const tree = await openTree(origin, start)
    open.push(tree)
    const merge = await tree.merge(base)
    expect(merge.conflicts).toEqual([{ path: 'both' }])
    expect([await tree.text(merge.tree, 'base'), await tree.text(merge.tree, 'ours')]).toEqual(['2\n', '2\n'])

    const dir = workerTree(origin, 'work')
    expect(() => git(dir, 'merge', '--no-commit', '--no-ff', base)).toThrow()
    // The run is given no earlier reading here, so each file counts as changed.
    const nothing: Reading = { held: new Map(), paths: new Map(), began: 0n }
    const { changes } = between(nothing, await tree.snapshot(dir, merge.tree, nothing))
    expect(changes).toEqual([])
  })

  it('gives a read a copy in which an edit or a link reaches nothing', async () => {
    const { tree, start } = await both({ a: 'a\n' })
    const dir = tempDir('igor-two-phase-')
    symlinkSync('/etc/passwd', join(dir, 'link'))
    const over = await tree.treeOf(start)
    const nothing: Reading = { held: new Map(), paths: new Map(), began: 0n }
    const copy = await tree.copy(await tree.lay(over, between(nothing, await tree.snapshot(dir, over, nothing)).changes))
    expect(readFileSync(join(copy, 'link'), 'utf8')).toBe('/etc/passwd')
    expect(git(copy, 'log', '--format=%H', 'origin/main')).toBe(start)
    writeFileSync(join(copy, 'a'), 'edited\n')
    expect(existsSync(join(tree.path, 'link'))).toBe(false)
    expect(await tree.text(await tree.treeOf(start), 'a')).toBe('a\n')
  })
})

describe('the one push', () => {
  async function finished() {
    const made = await both({ a: 'a\n' })
    const { tree, over, start } = made
    write(made.dir, { a: 'b\n' })
    const laid = await tree.lay(over, (await made.changed()).changes)
    return { ...made, done: await tree.commit(laid, [start], 'work\n', AUTHOR) }
  }

  it('makes a branch that does not exist, as the author it was given', async () => {
    const { origin, tree, done } = await finished()
    expect(await tree.push('igor/x/1-a', done, undefined)).toBe('pushed')
    expect(git(origin, 'log', '-1', '--format=%H %an %ae %cn', 'igor/x/1-a')).toBe(`${done} ${AUTHOR.name} ${AUTHOR.email} ${AUTHOR.name}`)
  })

  // A plain push would move this branch, because the new commit builds on the one it is at.
  it('leaves a branch that somebody made in the meantime', async () => {
    const { origin, tree, done, start } = await finished()
    git(origin, 'branch', 'igor/x/1-a', start)
    expect(await tree.push('igor/x/1-a', done, undefined)).toBe('moved')
    expect(git(origin, 'rev-parse', 'igor/x/1-a')).toBe(start)
  })

  // @scenario two-phase-workflow: A person's commit during a run is not overwritten
  it("leaves a person's commit that landed during the run", async () => {
    const { origin, tree, done, start } = await finished()
    git(origin, 'checkout', '-q', '-b', 'work')
    const theirs = commit(origin, { b: 'b\n' })
    expect(await tree.push('work', done, start)).toBe('moved')
    expect(git(origin, 'rev-parse', 'work')).toBe(theirs)
  })

  it('leaves a branch that somebody set back during the run', async () => {
    const origin = upstream({ a: 'a\n' })
    const older = git(origin, 'rev-parse', 'HEAD')
    git(origin, 'checkout', '-q', '-b', 'work')
    const start = commit(origin, { a: 'b\n' })
    const tree = await openTree(origin, start)
    open.push(tree)
    const done = await tree.commit(await tree.treeOf(start), [start], 'more\n', AUTHOR)
    git(origin, 'update-ref', 'refs/heads/work', older)
    expect(await tree.push('work', done, start)).toBe('moved')
    expect(git(origin, 'rev-parse', 'work')).toBe(older)
  })

  it('throws where the push failed and the branch had not moved', async () => {
    const { origin, tree, done } = await finished()
    writeFileSync(join(origin, '.git/hooks/pre-receive'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
    await expect(tree.push('igor/x/1-a', done, undefined)).rejects.toThrow('pre-receive')
  })

  it('moves a branch from the commit the run started at', async () => {
    const { origin, tree, done, start } = await finished()
    git(origin, 'branch', 'work', start)
    expect(await tree.push('work', done, start)).toBe('pushed')
    expect(git(origin, 'rev-parse', 'work')).toBe(done)
  })
})
