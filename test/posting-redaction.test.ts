import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate } from '../src/adapter.js'
import { rememberSecret } from '../src/redact.js'
import { githubToken } from './tokens.js'

/**
 * Every body `gh` is handed, so a test can check what would have been posted. `gh` is the one
 * process every post goes through, and faking only it runs the real adapter code that calls `gh`.
 */
const posted = vi.hoisted(() => [] as string[])
vi.mock('../src/gh.js', async (actual) => {
  const real = await actual<typeof import('../src/gh.js')>()
  const call = async (args: readonly string[], input?: string) => {
    if (input !== undefined) posted.push(input)
    const endpoint = args[1] ?? ''
    if (endpoint.endsWith('/pulls')) return { number: 9, html_url: 'https://github.com/o/r/pull/9' }
    if (endpoint.endsWith('/issues')) return { html_url: 'https://github.com/o/r/issues/12' }
    if (endpoint.endsWith('/comments')) return { id: 1, html_url: 'https://github.com/o/r/issues/7#issuecomment-1' }
    return { sha: 'sha1' }
  }
  return { ...real, gh: call, ghPaginated: call }
})

const { GitHubTracker, GitHubCodeHost } = await import('../src/github-adapter.js')
const { commitOnBranch, createBranchWithFiles, mergeIntoBranch, openPullRequest } = await import('../src/github.js')

// Assembled at run time, so no token-shaped literal sits in the source for a scanner to flag.
const GITHUB = githubToken('ghp_')
// A secret the Igor registered, such as an installation token it minted. The text below puts it
// in a remote's URL.
const URL_SECRET = 'hunter2secret-minted'
rememberSecret(URL_SECRET)
const leak = `push failed: ${GITHUB} via https://x-access-token:${URL_SECRET}@github.com/o/r.git`

const item = { id: 'github:o/r#7', repo: 'o/r', native: '7', holders: [] } as unknown as Candidate
const tracker = () => new GitHubTracker({ role: 'reviewer', account: { login: 'acme-reviewer[bot]', id: 99 } })

function expectClean(): void {
  const all = posted.join('\n')
  expect(all).not.toContain(GITHUB)
  expect(all).not.toContain(URL_SECRET)
  // `leak` as it should be sent: each secret replaced where it stood.
  expect(all).toContain('push failed: [redacted] via https://x-access-token:[redacted]@github.com/o/r.git')
}

describe('text Igor posts is redacted before it is sent', () => {
  beforeEach(() => {
    posted.length = 0
  })

  // @scenario task-execution: A token in a posted comment is not sent
  it("a comment on an item (the tracker's report)", async () => {
    await tracker().report(item, `Handing this back: ${leak}`)
    expectClean()
  })

  // @scenario task-execution: Signed text is redacted like any other
  // The text above the signature is redacted. The signature itself is kept.
  it('a comment that ends in a signed prose footer, which is kept', async () => {
    await tracker().report(item, `Handing this back: ${leak}\n\nprose ✓ 3f2a91\n`)
    expectClean()
    expect(posted.join('\n')).toContain('prose ✓ 3f2a91')
  })

  // @scenario task-execution: Signed text is redacted like any other
  // The message above the trailer is redacted. The trailer itself is kept.
  it('a commit message that carries a Prose: trailer, which is kept', async () => {
    const trailer = 'Prose: ✓ 4d593e935186:9138830a72a2'
    await commitOnBranch('o/r', 'igor/7', ['p1'], [{ path: 'a.md', content: 'x' }], [], `${leak}\n\n${trailer}`)
    expectClean()
    expect(posted.join('\n')).toContain(trailer)
  })

  // @scenario task-execution: A token in an issue's title or body is not sent
  it("an issue's title and body (the tracker's createIssue)", async () => {
    await tracker().createIssue('o/r', `Failed: ${GITHUB}`, leak)
    expectClean()
    expect(posted.join('\n')).toContain('Failed: [redacted]')
  })

  // @scenario task-execution: A token in a pull request is not sent
  it("a pull request's title, body and commit message (the code host's produce)", async () => {
    await new GitHubCodeHost().produce({
      repo: 'o/r',
      branch: 'igor/7',
      base: 'main',
      baseSha: 'base',
      title: `Fix ${GITHUB}`,
      body: `Transcript: ${leak}`,
      files: [{ path: 'a.txt', content: 'kept as written' }],
      deletions: [],
      draft: false,
    })
    expectClean()
    const all = posted.join('\n')
    expect(all).toContain('"title":"Fix [redacted]"')
    expect(all).toContain('"message":"Fix [redacted]')
    expect(all).toContain('kept as written')
  })

  // @scenario task-execution: A committed file's contents are sent as written
  it("not a pull request's file contents, which are sent as written", async () => {
    await new GitHubCodeHost().produce({
      repo: 'o/r',
      branch: 'igor/7',
      base: 'main',
      baseSha: 'base',
      title: `Fix ${GITHUB}`,
      body: 'Body',
      files: [{ path: 'a.txt', content: `fixture ${GITHUB}` }],
      deletions: [],
      draft: false,
    })
    const all = posted.join('\n')
    expect(all).toContain(`fixture ${GITHUB}`)
    expect(all).toContain('Fix [redacted]')
  })

  it("a resolution's commit message (the code host's resolve)", async () => {
    await new GitHubCodeHost().resolve({
      repo: 'o/r',
      branch: 'igor/7',
      parents: ['p1', 'p2'],
      files: [{ path: 'a.txt', content: 'x' }],
      deletions: [],
      message: `Merge main: ${leak}`,
    })
    expectClean()
  })

  // `igor propose` opens its pull request with openPullRequest, and makes its commit with
  // createBranchWithFiles, the next test: together the two check the scenario tagged on each.
  // spec-trace's CI check reads the tag, and fails if it names no scenario.
  // @scenario task-execution: A pull request `igor propose` opens for a person is redacted
  it("openPullRequest's title and body, called directly as lore proposals do", async () => {
    await openPullRequest('o/r', 'lore/x', 'main', `Lore ${GITHUB}`, leak)
    expectClean()
    expect(posted.join('\n')).toContain('Lore [redacted]')
  })

  // `igor propose`'s commit; commitOnBranch, below, is the code host's path, not propose's.
  // @scenario task-execution: A pull request `igor propose` opens for a person is redacted
  it("createBranchWithFiles's commit message", async () => {
    await createBranchWithFiles('o/r', 'lore/x', 'base', [{ path: 'a.md', content: 'x' }], [], leak)
    expectClean()
  })

  it("commitOnBranch's commit message", async () => {
    await commitOnBranch('o/r', 'igor/7', ['p1'], [{ path: 'a.md', content: 'x' }], [], leak)
    expectClean()
  })

  // @scenario task-execution: A token in a merge commit's message is not sent
  // @scenario task-execution: A branch name is sent as written
  // `base` names the branch merged into, and is sent as written. The commit message is redacted.
  it("mergeIntoBranch's commit message, which names both branches", async () => {
    await mergeIntoBranch('o/r', `igor/${GITHUB}`, 'main')
    const sent = JSON.parse(posted[0] ?? '{}') as { base: string; commit_message: string }
    expect(sent.commit_message).not.toContain(GITHUB)
    expect(sent.commit_message).toContain('[redacted]')
    expect(sent.base).toBe(`igor/${GITHUB}`)
  })
})
