import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { actAs } from '../src/gh.js'
import { GitHubCodeHost, GitHubTracker } from '../src/github-adapter.js'
import { visibilityOf } from '../src/github.js'
import { mismatch, type Visibility } from '../src/visibility.js'
import { tempDir } from './tmp.js'

/** Puts a `gh` on PATH that runs `script`, so the request itself is under test. */
function ghRunning(script: string): void {
  const bin = tempDir('igor-visibility-gh-')
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\n${script}\n`)
  chmodSync(join(bin, 'gh'), 0o755)
  vi.stubEnv('PATH', `${bin}:/usr/bin:/bin`)
}

afterEach(() => {
  actAs(undefined)
  vi.unstubAllEnvs()
})

describe('which repositories a store may serve', () => {
  it.each<[store: Visibility, worked: Visibility, less: boolean]>([
    ['private', 'private', false],
    ['private', 'internal', false],
    ['private', 'public', false],
    ['internal', 'private', true],
    ['internal', 'internal', false],
    ['internal', 'public', false],
    ['public', 'private', true],
    ['public', 'internal', true],
    ['public', 'public', false],
  ])('a store that is %s and a repository that is %s: mismatch %s', (store, worked, less) => {
    expect(mismatch(store, worked)).toBe(less)
  })
})

describe('reading a visibility', () => {
  it.each(['private', 'internal', 'public'])('returns %s as GitHub says it', async (visibility) => {
    ghRunning(`echo '{"visibility":"${visibility}"}'`)
    expect(await visibilityOf('acme/web')).toBe(visibility)
  })

  // @scenario visibility-guard: Visibility is read as the App
  it("asks for the repository with the App's token and no other credential", async () => {
    ghRunning(
      '[ "$2" = repos/acme/web ] && [ "$GH_TOKEN" = ghs_app ] && [ -z "$GITHUB_TOKEN" ] && echo \'{"visibility":"internal"}\'',
    )
    vi.stubEnv('GH_TOKEN', 'ghp_person')
    vi.stubEnv('GITHUB_TOKEN', 'ghp_actions')
    actAs(async () => 'ghs_app')
    expect(await visibilityOf('acme/web')).toBe('internal')
  })

  it.each(['{"visibility":null}', '{"visibility":"secret"}', '{"visibility":"toString"}', 'null', ''])(
    'fails where the answer is %j, which names none of the three',
    async (answer) => {
      ghRunning(`printf '%s' '${answer}'`)
      await expect(visibilityOf('acme/web')).rejects.toThrow("GitHub's answer for acme/web holds no visibility")
    },
  )

  it('fails with the status GitHub gave', async () => {
    ghRunning('echo "gh: Not Found (HTTP 404)" >&2; exit 1')
    await expect(visibilityOf('acme/web')).rejects.toMatchObject({ status: 404 })
  })
})

describe("an item's repository", () => {
  it("is the item's own where a query returns items of a second repository", async () => {
    const node = (number: number, repo: string) => ({
      number, repository: { nameWithOwner: repo }, url: 'u', title: 't', body: '', state: 'OPEN',
      createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', author: { login: 'a' },
      labels: { nodes: [] }, assignees: { nodes: [] }, timelineItems: { nodes: [] },
    })
    const answer = JSON.stringify({
      data: { search: { pageInfo: { hasNextPage: false, endCursor: '' }, nodes: [node(1, 'acme/web'), node(2, 'acme/payroll')] } },
    })
    // GitHub sends only the fields the query names.
    ghRunning(`grep -q 'repository { nameWithOwner }' && echo '${answer}'`)
    const found = await new GitHubTracker().search({ tracker: 'github', repo: 'acme/web', query: 'is:issue repo:acme/payroll' })
    expect(found.map((c) => [c.id, c.repo])).toEqual([
      ['github:acme/web#1', 'acme/web'],
      ['github:acme/payroll#2', 'acme/payroll'],
    ])
  })
})

describe('taking a transcript path out of a pull request', () => {
  const pr = { kind: 'pull-request' as const, ref: '#9', url: 'https://github.com/acme/web/pull/9' }
  const PATH = 'transcripts/github/acme/web/12.md'
  /** Answers a read with `body` and keeps what an edit sends. */
  const holding = (body: string | null): string => {
    const dir = tempDir('igor-drop-lines-')
    writeFileSync(join(dir, 'pr.json'), JSON.stringify({ body }))
    ghRunning(
      `[ "$2" = repos/acme/web/pulls/9 ] || exit 1\n` +
        `if [ "$3" = --method ] && [ "$4" = PATCH ]; then cat > ${dir}/sent; echo '{}'; else cat ${dir}/pr.json; fi`,
    )
    return join(dir, 'sent')
  }

  it('removes the line that names it, and keeps what somebody has written since', async () => {
    const sent = holding(`Closes #12\r\n\r\nAn edit.\r\n\r\n_Full transcript: [\`${PATH}\`](https://x/${PATH})._`)
    await new GitHubCodeHost().dropLines('acme/web', pr, PATH)
    expect(JSON.parse(readFileSync(sent, 'utf8'))).toEqual({ body: 'Closes #12\r\n\r\nAn edit.' })
  })

  it.each(['Closes #12', null])('edits nothing where the body names it no more: %j', async (body) => {
    const sent = holding(body)
    await new GitHubCodeHost().dropLines('acme/web', pr, PATH)
    expect(existsSync(sent)).toBe(false)
  })
})
