import { execFileSync } from 'node:child_process'
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CloneProvider } from '../src/worktree.js'
import { git, put, run, sent } from './run-in-clone.js'
import { tempDir } from './tmp.js'

afterEach(() => {
  vi.unstubAllEnvs()
})

const [composed, decomposed] = ['caf\u00e9', 'cafe\u0301']

/** A repository whose first commit holds these files, each name in the form given. */
function holding(files: Record<string, string>): string {
  const dir = tempDir('igor-names-origin-')
  git(dir, 'init', '-q', '-b', 'main', '.')
  git(dir, 'config', 'core.precomposeunicode', 'false')
  put(dir, { 'kept.md': 'kept\n', ...files })
  git(dir, 'add', '-A')
  git(dir, 'commit', '-qm', 'first')
  return dir
}

/** A run over a clone that `CloneProvider` makes of `from`, as a run of the Igor does. */
function provisioned(from: string, work: (dir: string) => void) {
  vi.stubEnv('GIT_CONFIG_COUNT', '1')
  vi.stubEnv('GIT_CONFIG_KEY_0', `url.file://${from}/.insteadOf`)
  vi.stubEnv('GIT_CONFIG_VALUE_0', 'https://github.com/o/r.git')
  return run(from, { trees: new CloneProvider(), work })
}

const macOS = process.platform === 'darwin'
const suite = 'a name in decomposed Unicode form, over APFS'
if (!macOS) console.warn(`not run, because only git on macOS converts names: ${suite}`)

describe.skipIf(!macOS)(suite, () => {
  // @scenario task-execution: A file the worker did not touch
  it.each([{ staged: false }, { staged: true }])('is no change where nobody touched the file (git add -A: $staged)', async ({ staged }) => {
    const { changed, published } = await provisioned(holding({ [decomposed]: 'text\n' }), (dir) => {
      if (staged) git(dir, 'add', '-A')
    })
    expect(changed).toEqual([])
    expect(published).toEqual([])
  })

  it('is carried once where the worker edits the file', async () => {
    const { published } = await provisioned(holding({ [decomposed]: 'text\n' }), (dir) => put(dir, { [decomposed]: 'new\n' }))
    expect(published.map(sent)).toEqual([{ [decomposed]: 'new\n' }])
  })

  it('stays the name of a directory that the worker adds a file to', async () => {
    const { published } = await provisioned(holding({ [`${decomposed}/a`]: 'a\n' }), (dir) => put(dir, { [`${composed}/b`]: 'b\n' }))
    expect(published.map(sent)).toEqual([{ [`${decomposed}/b`]: 'b\n' }])
  })

  // @scenario task-execution: A file made again under the other form of its name
  it('is kept beside the composed name where the worker makes the file again under that one', async () => {
    const { published } = await provisioned(holding({ [decomposed]: 'text\n' }), (dir) => {
      rmSync(join(dir, decomposed))
      writeFileSync(join(dir, composed), 'text\n')
    })
    expect(published.map(sent)).toEqual([{ [composed]: 'text\n' }])
  })

  // @scenario task-execution: An ignore rule in the other form of a name
  it('is not covered by an ignore rule for the composed name', async () => {
    const { published } = await provisioned(holding({ '.gitignore': `${composed}/\n` }), (dir) => put(dir, { [`${decomposed}/a`]: 'a\n' }))
    expect(published.map(sent)).toEqual([{ [`${decomposed}/a`]: 'a\n' }])
  })

  // @scenario task-execution: A volume that changes the form of a name
  it('is added for an untouched file with a composed name on an HFS+ volume', async () => {
    const at = tempDir('igor-names-volume-')
    const [image, volume] = [join(at, 'hfs.dmg'), join(at, 'volume')]
    execFileSync('hdiutil', ['create', '-quiet', '-size', '20m', '-fs', 'HFS+', '-volname', 'igor-names', image])
    execFileSync('hdiutil', ['attach', '-quiet', '-nobrowse', '-mountpoint', volume, image])
    try {
      const from = holding({ [composed]: 'text\n' })
      // The clone is made in the directory for temporary files.
      vi.stubEnv('TMPDIR', volume)
      const { published } = await provisioned(from, () => {})
      expect(published.map(sent)).toEqual([{ [decomposed]: 'text\n' }])
    } finally {
      execFileSync('hdiutil', ['detach', '-quiet', '-force', volume])
    }
  })
})
