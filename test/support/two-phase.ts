import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { LoopTree } from '../../src/loop-tree.js'
import { tempDir } from '../tmp.js'

/** Git as a person runs it in a test's own repository. */
export function git(dir: string, ...args: string[]): string {
  return execFileSync('git', ['-C', dir, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'a person', GIT_AUTHOR_EMAIL: 'p@example.invalid',
      GIT_COMMITTER_NAME: 'a person', GIT_COMMITTER_EMAIL: 'p@example.invalid',
    },
  }).trim()
}

/** Writes each file, and removes each that is `null`. */
export function write(dir: string, files: Record<string, string | null>): void {
  for (const [path, content] of Object.entries(files)) {
    const at = join(dir, path)
    if (content === null) {
      rmSync(at, { recursive: true })
      continue
    }
    mkdirSync(dirname(at), { recursive: true })
    writeFileSync(at, content)
  }
}

export function commit(dir: string, files: Record<string, string | null>, message = 'work'): string {
  write(dir, files)
  git(dir, 'add', '-A', '-f')
  git(dir, 'commit', '-q', '--allow-empty', '-m', message)
  return git(dir, 'rev-parse', 'HEAD')
}

/** A repository whose `main` holds `files`, standing in for the one on GitHub. */
export function upstream(files: Record<string, string>): string {
  const dir = tempDir('igor-two-phase-')
  git(dir, 'init', '-q', '-b', 'main', '.')
  git(dir, 'config', 'maintenance.auto', 'false')
  git(dir, 'config', 'receive.denyCurrentBranch', 'ignore')
  commit(dir, files, 'base')
  return dir
}

/** The directory a worker is given: a clone of `branch`. */
export function workerTree(from: string, branch = 'main'): string {
  const dir = join(tempDir('igor-two-phase-'), 'tree')
  execFileSync('git', ['clone', '-q', '--branch', branch, from, dir])
  return dir
}

export const openTree = (from: string, start: string): Promise<LoopTree> =>
  LoopTree.open({ repo: 'o/r', base: 'main', start, token: async () => 't', answers: async () => true, url: from })

/** Commits one entry by its raw name, which the file system of a Mac may refuse, onto `parent`. */
export function commitEntry(dir: string, parent: string, mode: string, blob: string, name: Buffer): string {
  git(dir, 'read-tree', parent)
  const input = Buffer.concat([Buffer.from(`${mode} ${blob}\t`), name, Buffer.from([0])])
  execFileSync('git', ['-C', dir, 'update-index', '-z', '--index-info'], { input })
  const made = git(dir, 'commit-tree', git(dir, 'write-tree'), '-p', parent, '-m', 'entry')
  git(dir, 'read-tree', 'HEAD')
  return made
}
