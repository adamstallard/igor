import { execFileSync } from 'node:child_process'
import { rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { tempDir } from './tmp.js'
import type { BaseChange, ChangedFile, Stored } from '../src/worktree.js'

const calls: { endpoint: string; body: unknown }[] = []
vi.mock('../src/gh.js', async (actual) => ({
  ...(await actual<typeof import('../src/gh.js')>()),
  gh: async (args: readonly string[], input?: string) => {
    const endpoint = args[1] ?? ''
    calls.push({ endpoint, body: input === undefined ? undefined : JSON.parse(input) })
    if (endpoint.endsWith('/git/blobs')) return { sha: `blob${calls.length}` }
    if (endpoint.endsWith('/pulls')) return { number: 9, html_url: 'https://example.test/9' }
    return { sha: 'made' }
  },
}))
const { GitHubCodeHost } = await import('../src/github-adapter.js')
const { undone } = await import('../src/execute.js')
const { blobSha, carried, ClonedTree, contentOf } = await import('../src/worktree.js')
beforeEach(() => {
  calls.length = 0
})

const TARGET = Buffer.from([0x2e, 0x2e, 0x2f, 0xe9])
const BYTES = Buffer.from([0x89, 0x50, 0x00, 0xff, 0xfe])
const COMMIT = 'c'.repeat(40)

describe('what an artifact can hold at a path', () => {
  it('does not compile where code takes every path to be a file of text', () => {
    const text = (stored: Stored): string =>
      // @ts-expect-error a link and a submodule have no content, and a binary file's is not a string
      stored.content
    expect(text({ content: 'a' })).toBe('a')
    const sent = (file: ChangedFile): string | Buffer | undefined =>
      file.kind === 'deleted' || file.kind === 'unreadable'
        ? undefined
        : // @ts-expect-error a submodule has neither field, so this can be undefined
          ((file.content ?? file.link) satisfies string | Buffer)
    expect(sent({ path: 's', kind: 'added', submodule: COMMIT })).toBeUndefined()
  })

  it('holds a file as text only where that gives back the same bytes', () => {
    expect(contentOf(Buffer.from('caf\u00e9\n'))).toBe('caf\u00e9\n')
    expect(contentOf(Buffer.from('\ufeffa'))).toBe('\ufeffa')
    expect(contentOf(Buffer.from('a\0b'))).toEqual(Buffer.from('a\0b'))
    expect(contentOf(TARGET)).toBe(TARGET)
  })

  it('is written, whichever kind it is, and never beside a removal of the same path', () => {
    const changed: ChangedFile[] = [
      { path: 'l', kind: 'added', link: TARGET },
      { path: 'l', kind: 'deleted', content: '' },
      { path: 's', kind: 'modified', submodule: COMMIT },
      { path: 'u', kind: 'unreadable', content: '' },
    ]
    expect(carried(changed)).toEqual({ written: [changed[0], changed[2]], removed: [] })
  })
})

describe('publishing each kind to GitHub', () => {
  const files = [
    { path: 'link', link: TARGET },
    { path: 'sub', submodule: COMMIT },
    { path: 'logo.png', content: BYTES },
    { path: 'run.sh', content: BYTES, executable: true },
    { path: 'a.md', content: 'text\n' },
  ]
  const tree = [
    { path: 'link', mode: '120000', type: 'blob', sha: 'blob1' },
    { path: 'sub', mode: '160000', type: 'commit', sha: COMMIT },
    { path: 'logo.png', mode: '100644', type: 'blob', sha: 'blob2' },
    { path: 'run.sh', mode: '100755', type: 'blob', sha: 'blob3' },
    { path: 'a.md', mode: '100644', type: 'blob', sha: 'blob4' },
    { path: 'gone', mode: '100644', type: 'blob', sha: null },
  ]
  const blobs = [
    { content: TARGET.toString('base64'), encoding: 'base64' },
    { content: BYTES.toString('base64'), encoding: 'base64' },
    { content: BYTES.toString('base64'), encoding: 'base64' },
    { content: 'text\n', encoding: 'utf-8' },
  ]
  const sent = (suffix: string) => calls.filter((c) => c.endpoint.endsWith(suffix)).map((c) => c.body)

  it('sends a new artifact each path with its own mode, and no blob for a submodule', async () => {
    await new GitHubCodeHost().produce({
      repo: 'o/r', branch: 'igor/7', base: 'main', baseSha: 'base', title: 't', body: '', draft: true,
      files, deletions: ['gone'],
    })
    expect(sent('/git/blobs')).toEqual(blobs)
    expect(sent('/git/trees')).toEqual([{ base_tree: 'base', tree }])
  })

  it('sends a resolution the same', async () => {
    await new GitHubCodeHost().resolve({
      repo: 'o/r', branch: 'igor/7', parents: ['head', 'base'], message: 'm', files, deletions: ['gone'],
    })
    expect(sent('/git/blobs')).toEqual(blobs)
    expect(sent('/git/trees')).toEqual([{ base_tree: 'head', tree }])
  })
})

describe('whether a resolution undoes what the base did to a link or a submodule', () => {
  const [before, after, head] = ['1'.repeat(40), '2'.repeat(40), '1'.repeat(40)]
  const sub: BaseChange = { path: 'sub', before, after, head }
  const link: BaseChange = {
    path: 'link', before: blobSha('old'), after: blobSha('new'), head: blobSha('old'),
    links: ['before', 'after', 'head'],
  }
  const paths = (changes: BaseChange[], files: ({ path: string } & Stored)[]) =>
    undone(changes, files, [], []).map((u) => [u.path, u.discards, u.declared])

  it('lets the base\'s own commit or target through', () => {
    expect(paths([sub], [{ path: 'sub', submodule: after }])).toEqual([])
    expect(paths([link], [{ path: 'link', link: Buffer.from('new') }])).toEqual([])
  })

  it('finds a submodule or a link put back as it was before the base changed it', () => {
    expect(paths([sub], [{ path: 'sub', submodule: before }])).toEqual([['sub', after, false]])
    expect(paths([link], [{ path: 'link', link: Buffer.from('old') }])).toEqual([['link', blobSha('new'), false]])
    expect(paths([sub], [])).toEqual([['sub', after, false]])
  })

  it('finds a submodule the base added and the resolution drops, or the base removed and it keeps', () => {
    expect(paths([{ path: 'sub', after }], [])).toEqual([['sub', after, false]])
    expect(paths([{ path: 'sub', before, head }], [{ path: 'sub', submodule: head }])).toEqual([['sub', 'deleted', false]])
  })
  // A file holding the text `old` has the same blob as a link to `old`.
  it('tells a link from a file that holds the link\'s target', () => {
    const blob = blobSha('old')
    const unlinked: BaseChange = { path: 'l', before: blob, after: blob, head: blob, links: ['before', 'head'] }
    expect(paths([unlinked], [{ path: 'l', link: Buffer.from('old') }])).toEqual([['l', blob, false]])
    expect(paths([unlinked], [])).toEqual([['l', blob, false]])
    expect(paths([unlinked], [{ path: 'l', content: 'old' }])).toEqual([])
    const linked: BaseChange = { path: 'l', before: blob, after: blob, head: blob, links: ['after'] }
    expect(paths([linked], [{ path: 'l', content: 'old' }])).toEqual([['l', blob, false]])
    expect(paths([linked], [{ path: 'l', link: Buffer.from('old') }])).toEqual([])
    const rewritten: BaseChange = { path: 'l', before: blob, after: blobSha('new'), head: blob, links: ['head'] }
    expect(paths([rewritten], [{ path: 'l', link: Buffer.from('old') }])).toEqual([])
    expect(paths([rewritten], [])).toEqual([])
  })

  it('records which sides of a merge hold a link', async () => {
    const origin = tempDir('igor-stored-')
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: origin, encoding: 'utf8' })
    git('init', '-q', '-b', 'main')
    symlinkSync('old', join(origin, 'unlinked'))
    writeFileSync(join(origin, 'linked'), 'old')
    writeFileSync(join(origin, 'both'), 'old')
    git('add', '.')
    git('commit', '-qm', 'before')
    git('checkout', '-qb', 'work')
    rmSync(join(origin, 'both'))
    symlinkSync('old', join(origin, 'both'))
    git('add', '.')
    git('commit', '-qm', 'head')
    git('checkout', '-q', 'main')
    rmSync(join(origin, 'unlinked'))
    writeFileSync(join(origin, 'unlinked'), 'old')
    rmSync(join(origin, 'linked'))
    symlinkSync('old', join(origin, 'linked'))
    writeFileSync(join(origin, 'both'), 'new')
    git('add', '.')
    git('commit', '-qm', 'after')
    const clone = tempDir('igor-stored-')
    execFileSync('git', ['clone', '-q', '-b', 'work', origin, clone])
    execFileSync('git', ['config', 'user.email', 't@t'], { cwd: clone })
    execFileSync('git', ['config', 'user.name', 't'], { cwd: clone })
    const { baseChanges } = await new ClonedTree(clone, 'o/r').merge('main')
    expect(baseChanges.map((c) => [c.path, c.links])).toEqual([
      ['both', ['head']],
      ['linked', ['after']],
      ['unlinked', ['before', 'head']],
    ])
  })
})
