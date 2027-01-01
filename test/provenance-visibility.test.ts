import { execFileSync } from 'node:child_process'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Config } from '../src/config.js'
import type { Entry, ProvenanceItem } from '../src/entry.js'
import { serialize } from '../src/store.js'
import { tempDir } from './tmp.js'

// This file runs `propose` over the real `github.ts`, with only the `gh` process faked. What opened
// a pull request and what was asked of GitHub are both read from the requests `gh` was given.

class FakeGhError extends Error {}

/** What GitHub reports for each repository it will show. For any other, it says Not Found. */
let visibility: Record<string, string | null> = {}
/** Repositories asked about, in order, the destination left out. */
let asked: string[] = []
/** Thrown in place of GitHub's answer about a cited repository, when set. */
let fault: Error | undefined
/** The body of each pull request opened. */
let opened: string[] = []

vi.mock('../src/gh.js', () => ({
  GhError: FakeGhError,
  gh: async (args: readonly string[], input?: string) => {
    const endpoint = args[1] ?? ''
    const sent = JSON.parse(input ?? '{}') as { body?: string; assignees?: string[] }
    if (args.includes('--method')) {
      if (endpoint.endsWith('/pulls')) {
        opened.push(sent.body ?? '')
        return { number: 11, html_url: 'https://github.com/org/lore/pull/11' }
      }
      if (endpoint.endsWith('/assignees')) return { assignees: (sent.assignees ?? []).map((login) => ({ login })) }
      return { sha: 'new' }
    }
    if (endpoint === 'repos/org/lore') return { private: false, visibility: 'public', default_branch: 'main' }
    if (endpoint === 'repos/org/lore/git/ref/heads/main') return { sha: 'base' }
    if (endpoint.startsWith('repos/org/lore/git/trees/')) return { truncated: false, tree: [] }
    const repo = endpoint.replace(/^repos\//, '')
    asked.push(repo)
    if (fault !== undefined) throw fault
    if (!(repo in visibility)) throw new FakeGhError(`gh api ${endpoint} failed: gh: Not Found (HTTP 404)`)
    return { visibility: visibility[repo] }
  },
  ghPaginated: async () => [],
}))

const { checkProvenanceVisibility, propose, ProposeError, pullRequestBody } = await import('../src/propose.js')

function entry(id: string, ...provenance: Partial<ProvenanceItem>[]): Entry {
  return {
    id,
    claim: `Claim for ${id}.`,
    scope: 'global',
    status: 'provisional',
    conditions: { prose: 'When it applies.' },
    provenance: provenance.map((item) => ({ author: 'alice', at: '2026-03-14', ...item })),
    supersedes: [],
    body: '',
  }
}

const cites = (id: string, ...sources: string[]) => entry(id, ...sources.map((source) => ({ source })))

function config(overrides: Partial<Config> = {}): Config {
  const destination = tempDir('igor-visibility-')
  execFileSync('git', ['-C', destination, 'init', '-q'])
  execFileSync('git', ['-C', destination, 'remote', 'add', 'origin', 'https://github.com/org/lore.git'])
  return {
    destination,
    reviewers: [],
    experts: [],
    budget: { seats: [], pools: [] },
    conditions: { threshold: 3, cooldownMs: 900_000, maxCooldownMs: 21_600_000 },
    publicStore: true,
    ...overrides,
  }
}

/** The refusal `propose` answers with, having opened nothing. */
async function refusal(entries: Entry[], overrides: Partial<Config> = {}): Promise<string> {
  const error: unknown = await propose(config(overrides), entries, serialize).then(
    () => undefined,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(ProposeError)
  expect(opened).toEqual([])
  return (error as Error).message
}

beforeEach(() => {
  visibility = { 'acme/web': 'public', 'acme/api': 'private', 'acme/shared': 'internal' }
  asked = []
  fault = undefined
  opened = []
})

describe('a public destination refuses privately-sourced entries', () => {
  // @scenario lore-review: Private provenance into a public store
  it('refuses a private repository by name', async () => {
    expect(await refusal([cites('a', 'github:acme/api')])).toContain('github:acme/api')
  })

  // @scenario lore-review: An internal repository is not public
  it('refuses an internal repository by name', async () => {
    expect(await refusal([cites('a', 'github:acme/shared')])).toMatch(/github:acme\/shared.*internal/)
  })

  it('refuses a repository whose visibility the answer left out', async () => {
    visibility['acme/odd'] = null
    expect(await refusal([cites('a', 'github:acme/odd')])).toMatch(/github:acme\/odd.*did not report/)
  })

  // @scenario lore-review: Only public sources are proposed
  it('proposes a candidate whose every source GitHub reports as public', async () => {
    visibility['acme/docs'] = 'public'
    await propose(config(), [cites('a', 'github:acme/web', 'github:acme/docs')], serialize)
    expect(opened).toHaveLength(1)
  })

  it('looks the destination up when the config does not say, and refuses the same', async () => {
    const { publicStore: _, ...undeclared } = config()
    await expect(propose(undeclared, [cites('a', 'github:acme/api')], serialize)).rejects.toThrow('github:acme/api')
    expect(opened).toEqual([])
  })

  // @scenario lore-review: Private destination is unrestricted
  it('asks about nothing when the destination is private', async () => {
    await propose(config({ publicStore: false }), [cites('a', 'github:acme/api', 'jira:ACME', 'github:gone/gone')], serialize)
    expect(opened).toHaveLength(1)
    expect(asked).toEqual([])
  })
})

describe('one refused candidate stops the whole proposal', () => {
  // @scenario lore-review: One refusal names every offending source
  it('names every source not known to be public, in one refusal', async () => {
    const said = await refusal([cites('a', 'github:acme/api'), cites('b', 'gitlab:acme/web')])
    expect(said).toContain('github:acme/api')
    expect(said).toContain('gitlab:acme/web')
  })

  // @scenario lore-review: One offending candidate stops the others
  it('opens nothing for a candidate that would have passed alone, and does not name its source', async () => {
    const said = await refusal([cites('a', 'github:acme/web'), cites('b', 'github:acme/api')])
    expect(said).toContain('github:acme/api')
    expect(said).not.toContain('github:acme/web')
  })
})

describe('the visibility check reads each item\'s source', () => {
  // @scenario lore-review: A source is checked whatever the link says
  it('refuses a private source beside a public page, and with no link', async () => {
    const linked = entry('a', { source: 'github:acme/api', url: 'https://blog.example.com/post' })
    expect(await refusal([linked])).toContain('github:acme/api')
    expect(await refusal([cites('b', 'github:acme/api')])).toContain('github:acme/api')
  })

  // @scenario lore-review: A hand-authored candidate into a public store
  // Written from the author's own knowledge, so it has neither a url nor a source.
  it('proposes an entry that cites nothing', async () => {
    await propose(config(), [entry('a', {})], serialize)
    expect(opened).toHaveLength(1)
    expect(asked).toEqual([])
  })

  it('asks GitHub once about one repository, however its letters are cased', async () => {
    await propose(config(), [cites('a', 'github:acme/web', 'github:Acme/Web'), cites('b', 'github:acme/web')], serialize)
    expect(asked).toEqual(['acme/web'])
  })
})

describe('a refusal says why a visibility is unknown', () => {
  // @scenario lore-review: A source Igor cannot ask about
  it.each(['gitlab:acme/web', 'jira:ACME'])('says Igor cannot check the host of %s', async (source) => {
    const said = await refusal([cites('a', source)])
    expect(said).toContain(source)
    expect(said).toContain('cannot check that host')
    expect(said).not.toContain('could not be read')
  })

  // @scenario lore-review: A source that could not be read
  it('says an unreadable repository could not be read, and never that it is private', async () => {
    const said = await refusal([cites('a', 'github:acme/gone')])
    expect(said).toContain('github:acme/gone')
    expect(said).toContain('could not be read')
    expect(said).not.toMatch(/private|cannot check/)
  })

  it('does not call a fault of its own an unreadable repository', async () => {
    fault = new TypeError('a bug in Igor')
    await expect(propose(config(), [cites('a', 'github:acme/web')], serialize)).rejects.toBe(fault)
  })

  it('goes on to the other sources after one that could not be read', async () => {
    const said = await refusal([cites('a', 'github:acme/gone', 'github:acme/api', 'jira:ACME')])
    expect(said.split('\n').slice(1)).toHaveLength(3)
  })

  it('escapes what a terminal would act on when it repeats a source', async () => {
    expect(await refusal([cites('a', 'jira:\u001b[2J')])).toContain('jira:\\u{1b}[2J')
  })
})

describe('configuration may declare a source public', () => {
  const publicSources = ['jira:ACME']

  // @scenario lore-review: A source declared in configuration
  it('proposes a declared source without asking about it', async () => {
    await propose(config({ publicSources }), [cites('a', 'jira:ACME')], serialize)
    expect(opened).toHaveLength(1)
    expect(asked).toEqual([])
  })

  // @scenario lore-review: Declaring one source declares no other
  it.each(['jira:PAYROLL', 'jira:acme', 'jira:ACME2', 'gitlab:ACME'])('still refuses %s', async (source) => {
    expect(await refusal([cites('a', source)], { publicSources })).toContain(source)
  })

  it('never takes a declaration for a GitHub repository, even past the loader', async () => {
    await expect(
      checkProvenanceVisibility([cites('a', 'github:acme/api')], true, ['github:acme/api']),
    ).rejects.toThrow('github:acme/api')
  })
})

describe('a proposal shows a citation that has no link by its source', () => {
  const line = (item: Partial<ProvenanceItem>) =>
    pullRequestBody([entry('a', item)], 'alice').split('\n').find((l) => l.endsWith('— 2026-03-14'))

  // @scenario lore-review: A citation with no link in the pull request body
  it('lists the source, and does not say its author wrote the item', () => {
    expect(line({ source: 'github:acme/api' })).toBe('- `github:acme/api` — 2026-03-14')
  })

  // @scenario lore-review: A source that looks like a mention notifies no one
  it('puts a source holding a mention in a code span', () => {
    expect(line({ source: 'npm:@acme/web' })).toBe('- `npm:@acme/web` — 2026-03-14')
  })

  // @scenario lore-review: A backtick in a source does not end the code span
  it.each([
    ['npm:a`@acme', '- `` npm:a`@acme `` — 2026-03-14'],
    ['npm:`@acme`', '- `` npm:`@acme` `` — 2026-03-14'],
    ['npm:a``@acme`', '- ``` npm:a``@acme` ``` — 2026-03-14'],
    ['npm:a``@acme', '- ` npm:a``@acme ` — 2026-03-14'],
  ])('fences %s so that no backtick in it closes the span', (source, shown) => {
    expect(line({ source })).toBe(shown)
  })

  // GitHub reads a run of more than 80 backticks as text and opens no span at all.
  it('keeps a run of backticks within what GitHub will match', () => {
    const long = `npm:${'`'.repeat(80)}@acme`
    expect(line({ source: long })).toBe(`- \` ${long} \` — 2026-03-14`)
    const everyLength = Array.from({ length: 80 }, (_, n) => '`'.repeat(n + 1)).join('.')
    expect(line({ source: `npm:${everyLength}@acme` })).toMatch(/^- `` npm:`(\.`){79}@acme `` /)
  })

  it('shows a character that would reorder or hide the text', () => {
    expect(line({ source: 'npm:\u202e@acme\u200b' })).toBe('- `npm:\\u{202e}@acme\\u{200b}` — 2026-03-14')
  })

  it('still shows the link where there is one, and the author where nothing is cited', () => {
    expect(line({ source: 'github:acme/api', url: 'https://github.com/acme/api/pull/3' })).toBe(
      '- https://github.com/acme/api/pull/3 — 2026-03-14',
    )
    expect(line({})).toBe('- written by alice — 2026-03-14')
  })
})
