import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { sweepAbandonedTrees } from '../src/sweep.js'
import { ClonedTree } from '../src/worktree.js'
import { close, tempDir } from './tmp.js'

/** Root reads a file and enters a directory whatever their modes say, so none can be closed to it. */
const asRoot = process.getuid?.() === 0
const closable = (name: string, test: () => Promise<void>): void => {
  if (!asRoot) return void it(name, test)
  // The default reporter prints no name for a skipped test, so this names it.
  console.warn(`not run, because root can read a file without read permission: ${name}`)
  it.skip(name, test)
}

const git = (dir: string, ...args: string[]): string =>
  execFileSync('git', ['-C', dir, '-c', 'user.name=test', '-c', 'user.email=t@example.invalid', ...args], {
    encoding: 'utf8',
  })

const put = (dir: string, files: Record<string, string>): void => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true })
    writeFileSync(join(dir, path), content)
  }
}

/** A repository on `main` holding `files` and a `kept.md`. */
function origin(files: Record<string, string>): string {
  const dir = tempDir('igor-unreadable-origin-')
  git(dir, 'init', '-q', '-b', 'main', '.')
  put(dir, { 'kept.md': 'kept\n', ...files })
  git(dir, 'add', '-Af')
  git(dir, 'commit', '-qm', 'first')
  return dir
}

describe('deleting a working tree that holds a closed directory', () => {
  closable('leaves nothing on disk, with one closed directory inside another', async () => {
    const dir = origin({ '.gitignore': 'cache/\n' })
    put(dir, { 'new/f': 'x\n', 'cache/deep/er/f': 'x\n' })
    close(join(dir, 'new'))
    close(join(dir, 'cache/deep/er'))
    close(join(dir, 'cache/deep'), 0o444)
    close(join(dir, 'cache'), 0o111)
    await new ClonedTree(dir, 'o/r').release()
    expect(existsSync(dir)).toBe(false)
  })

  closable('leaves nothing on disk where the startup sweep deletes the tree of a dead process', async () => {
    const root = tempDir('igor-unreadable-sweep-')
    const abandoned = join(root, 'igor-tree-abc123')
    put(abandoned, { 'new/f': 'x\n' })
    close(join(abandoned, 'new'))
    const swept = await sweepAbandonedTrees({ say: () => {}, warn: () => {} }, {
      root, now: Date.now() + 1000, olderThanMs: 0,
    })
    expect(swept).toMatchObject({ removed: 1, failed: 0 })
    expect(existsSync(abandoned)).toBe(false)
  })

  closable('opens nothing outside the tree, through a link in it or in its place', async () => {
    const outside = tempDir('igor-unreadable-outside-')
    const shut = join(outside, 'shut')
    mkdirSync(shut)
    close(shut)
    const mode = () => statSync(shut).mode & 0o777

    const dir = origin({})
    symlinkSync(shut, join(dir, 'straight'))
    symlinkSync(outside, join(dir, 'above'))
    mkdirSync(join(dir, 'shut'))
    symlinkSync(shut, join(dir, 'shut/inside'))
    close(join(dir, 'shut'))
    await new ClonedTree(dir, 'o/r').release()
    expect(existsSync(dir)).toBe(false)
    expect(mode()).toBe(0)

    const replaced = tempDir('igor-unreadable-replaced-')
    rmSync(replaced, { recursive: true })
    symlinkSync(outside, replaced)
    await new ClonedTree(replaced, 'o/r').release()
    expect(existsSync(replaced)).toBe(false)
    expect(mode()).toBe(0)
  })
})
