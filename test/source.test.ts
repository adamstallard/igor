import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'
import { describe, expect, it } from 'vitest'
import { validateFrontmatter, type ValidationError } from '../src/entry.js'
import { ENTRIES_DIR, loadAll } from '../src/store.js'
import { tempDir } from './tmp.js'

/** What validation says about one provenance item, in an entry that is otherwise valid. */
function errorsFor(item: Record<string, unknown>): ValidationError[] {
  return validateFrontmatter({
    id: 'x',
    claim: 'A claim.',
    scope: 'global',
    status: 'provisional',
    conditions: { prose: 'When it applies.' },
    provenance: [{ author: 'alice', at: '2026-03-14', ...item }],
    supersedes: [],
  })
}

/** The one message about `source`, where that is the only thing wrong. */
function sourceError(item: Record<string, unknown>): string {
  const errors = errorsFor(item)
  expect(errors.map((e) => e.field)).toEqual(['provenance[0].source'])
  return errors[0]!.message
}

describe('a provenance item with a url names its source', () => {
  // @scenario lore-store: A url with no source rejected
  it('refuses a url with no source, whatever host the url is on', () => {
    sourceError({ url: 'https://github.com/acme/widgets/pull/9' })
    sourceError({ url: 'https://forum.example.com/t/9' })
  })

  // @scenario lore-store: A citation with no link is accepted
  it('accepts a source with no url', () => {
    expect(errorsFor({ source: 'github:acme/api' })).toEqual([])
  })

  it('accepts an item that cites nothing', () => {
    expect(errorsFor({})).toEqual([])
  })
})

describe('a source names a host and an identifier', () => {
  // @scenario lore-store: A source that is not host-qualified rejected
  // @scenario lore-store: A url is not a source
  // @scenario lore-store: A malformed host or identifier is rejected
  it.each([
    'acme/widgets',
    'https://github.com/acme/widgets',
    'Jira:ACME',
    'gitlab.com:acme/web',
    'jira:MY TEAM',
    'jira:MY\tTEAM',
    'jira:ACME\n',
    'jira:',
    ':ACME',
    '',
  ])('refuses %j', (source) => {
    sourceError({ source })
  })

  it.each([null, 7, ['github:acme/web']])('refuses %j, which is not text', (source) => {
    sourceError({ source })
    sourceError({ source, url: 'https://github.com/acme/web/pull/3' })
  })

  // @scenario lore-store: A GitHub source names a repository
  it.each([
    'github:acme',
    'github:acme/',
    'github:acme/web/pull',
    // Each of these, put into an API path, asks about something other than what it seems to name.
    'github:acme/..',
    'github:../acme',
    'github:acme/web?x=1',
    'github:acme/web#x',
    'github:acme/%2e%2e',
  ])('refuses %j, which names no one repository', (source) => {
    sourceError({ source })
  })

  it.each(['github:acme/web', 'github:Acme-Inc/.github', 'github:al_corp/a.b_c-d'])('accepts %j', (source) => {
    expect(errorsFor({ source })).toEqual([])
  })

  // @scenario lore-store: A host Igor does not know is accepted
  it.each(['jira:ACME', 'gitlab-internal:group/sub/web', 'npm:@acme/web', 'wiki:Página-1'])('accepts %j', (source) => {
    expect(errorsFor({ source })).toEqual([])
  })

  it('escapes what a terminal would act on when it repeats a source', () => {
    const said = sourceError({ source: 'Jira:\u001b[2J\u202e' })
    expect(said).toContain('\\u{1b}[2J\\u{202e}')
    expect(said).not.toMatch(/[\u001b\u202e]/)
  })

  it('shows a letter that prints as nothing', () => {
    const messages = errorsFor({ 'source\u3164': 'github:a/b' })
    expect(messages.map((e) => e.message).join()).toContain('"source\\u{3164}"')
  })
})

describe('a GitHub link and its source name one repository', () => {
  const MISMATCHED = { url: 'https://github.com/acme/private-api/pull/3', source: 'github:acme/web' }

  // @scenario lore-store: The error says what to correct
  it('names both repositories and says how to correct either', () => {
    const said = sourceError(MISMATCHED)
    expect(said).toContain('acme/private-api')
    expect(said).toContain('acme/web')
    expect(said).toMatch(/correct the source if it is wrong\. otherwise drop the url, or link to the place the source names/i)
  })

  // @scenario lore-store: A source on another host beside a GitHub link is rejected
  it('refuses a source on another host beside a GitHub link', () => {
    sourceError({ url: 'https://github.com/acme/api/pull/3', source: 'jira:ACME' })
  })

  // @scenario lore-store: Letter case does not matter
  it('compares without regard to letter case', () => {
    expect(errorsFor({ url: 'https://github.com/Acme/API/pull/3', source: 'github:acme/api' })).toEqual([])
    expect(errorsFor({ url: 'https://github.com/acme/api/pull/3', source: 'github:Acme/API' })).toEqual([])
  })

  // @scenario lore-store: An old name beside a new one is rejected
  it('refuses two names that differ as written, even where GitHub leads both to one repository', () => {
    sourceError({ url: 'https://github.com/acme/old-name/pull/3', source: 'github:acme/new-name' })
  })

  // @scenario lore-store: A www.github.com link is compared
  // @scenario lore-store: A link without https:// is compared
  it.each([
    'https://WWW.GitHub.com/acme/private-api/pull/3',
    'http://github.com/acme/private-api/pull/3',
    'github.com/acme/private-api/pull/3',
    'www.github.com/acme/private-api',
    '//github.com/acme/private-api',
  ])('compares %s', (url) => {
    const said = sourceError({ url, source: 'github:acme/web' })
    expect(said).toContain('acme/private-api')
    expect(said).toContain('acme/web')
    expect(errorsFor({ url, source: 'github:acme/private-api' })).toEqual([])
  })

  // @scenario lore-store: A link on another host is not compared
  it.each([
    ['gitlab:acme/api', 'https://gitlab.com/acme/web/-/issues/2'],
    ['github:acme/api', 'https://gist.github.com/alice/1a2b'],
    ['github:acme/api', 'https://github.com.example.com/acme/web'],
    ['github:acme/api', 'https://example.com/github.com/acme/web'],
    ['github:acme/api', 'https://github.com@example.com/acme/web'],
    ['github:acme/api', 'the design review, in person'],
  ])('does not compare %s with %s', (source, url) => {
    expect(errorsFor({ url, source })).toEqual([])
  })

  // @scenario lore-store: A link to an owner's page is not compared
  it.each(['https://github.com/acme', 'https://github.com/acme/', 'https://github.com/acme?tab=/x/y', 'https://github.com'])(
    'does not compare %s, which is in no repository',
    (url) => {
      expect(errorsFor({ url, source: 'github:acme/api' })).toEqual([])
    },
  )

  // @scenario lore-store: A link to an organization's project page is rejected
  it("refuses a link to an organization's project page", () => {
    const said = sourceError({ url: 'https://github.com/orgs/acme/projects/3', source: 'github:acme/api' })
    expect(said).toContain('orgs/acme')
    expect(said).toContain('acme/api')
  })

  // Each of these leads to a repository other than acme/web, and is written to hide that: it holds
  // the text acme/web, or spells the other name so that a simple pattern misses it.
  it.each([
    'https://acme:web@github.com/acme/private-api',
    'https://github.com/acme/web@github.com/acme/private-api/../../../private-api',
    'https://github.com:443/acme/private-api',
    'github.com:443/acme/private-api',
    'https://github.com./acme/private-api',
    'https://github.com/acme/web/../private-api/pull/3',
    'https://github.com/acme/web/%2e%2e/private-api',
    'https://github.com//acme//private-api',
    'https://github.com/acme/private%2Dapi',
    'https://github.com/acme%2Fprivate-api',
    'https://github.com/acme/web%2F..%2Fprivate-api',
    'https:\\\\github.com\\acme\\private-api',
    'https:/github.com/acme/private-api',
    ' https://github.com/acme/private-api',
    '\u0000https://github.com/acme/private-api',
    '\u00a0https://github.com/acme/private-api',
    'https://git\thub.com/acme/private-api',
    'git@github.com:acme/private-api.git',
    'ssh://git@github.com/acme/private-api',
    'ssh://git@github.com:acme/private-api.git',
    'git@github.com:/acme/private-api.git',
    'alice:token@github.com/acme/private-api/pull/3',
    'git@github.com:123/private-api.git',
    '\u200bhttps://github.com/acme/private-api/pull/3',
    '<https://github.com/acme/private-api/pull/3>',
    'https://github.com/acme/web/..%2F..%2Facme/private-api',
    // GitHub answers a link of this shape by redirecting from acme/web to acme/private-api.
    'https://github.com/acme/web/issues/..%2F..%2F..%2Fprivate-api',
    'https://github.com/acme/web/issues/%2e%2e%2F%2e%2e%5C..%2Fprivate-api',
    'https://github.com/acme/web/issues/..%252F..%252F..%252Fprivate-api',
    'https://github.com/acme/web/issues/.%0a.%2F.%09.%2F.%0d.%2Fprivate-api',
    'https://github.com/acme/web/issues/%25%32%65.%2F%25%32%65.%2F%25%32%65.%2Fprivate-api',
    // A browser keeps a space inside a path, so `. .` is no `..` and this opens acme/private-api.
    'https://github.com/acme/private-api/commits/main/. ./. ./. ./. ./acme/web',
    'https://github.com/acme/private-api/commits/main/.\u200b./.\u200b./.\u200b./.\u200b./acme/web',
    '\u3164https://github.com/acme/private-api',
    '%67ithub.com/acme/private-api/pull/3',
    '\u24d6ithub.com/acme/private-api/pull/3',
    'github%2ecom:/x@y/../acme/private-api/pull/3',
    'github\u3002com:/x@y/../acme/private-api/pull/3',
    '“https://github.com/acme/private-api”',
    `https://git${'%C2%AD'.repeat(2_000)}hub.com/acme/private-api`,
    'ht\ufe0ftps:/\u200b/git\u00adhub.com/acme/private-api',
  ])('does not let %j pass beside another repository', (url) => {
    sourceError({ url, source: 'github:acme/web' })
  })
})

describe('an ordinary link beside its own source', () => {
  it.each([
    'https://github.com/acme/web/blob/fix%2Flogin/src/a%20b.ts#L3-L9',
    'https://github.com/acme/web/issues?q=is%3Aopen+a/../b',
    'https://github.com/acme/web/compare/main...fix',
    'https://github.com/acme/web\u00a0',
  ])('accepts %s', (url) => {
    expect(errorsFor({ url, source: 'github:acme/web' })).toEqual([])
  })

  it('reads a very long link without slowing down', () => {
    const started = Date.now()
    for (const filler of [' ', '/', ':', 'a:', '@', '../', '%2f']) {
      errorsFor({ url: `a${filler.repeat(200_000)}b`, source: 'jira:ACME' })
    }
    errorsFor({ url: `https://a${'\u0301\u0316'.repeat(100_000)}/a/b`, source: 'jira:ACME' })
    // Under a tenth of a second where the time grows with the length, several where it grows with
    // the square.
    expect(Date.now() - started).toBeLessThan(2_000)
  })
})

const ROOT = fileURLToPath(new URL('..', import.meta.url))

/** The command itself. The suite's stand-in for `gh` refuses every call, so needing GitHub fails. */
function igor(cwd: string, ...args: string[]): { status: number | null; out: string; err: string } {
  const run = spawnSync(join(ROOT, 'node_modules/.bin/tsx'), [join(ROOT, 'src/cli.ts'), ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, IGOR_CONFIG: join(cwd, 'igor.config.yaml') },
  })
  return { status: run.status, out: run.stdout, err: run.stderr }
}

function store(): string {
  const dir = tempDir('igor-source-')
  execFileSync('git', ['-C', dir, 'init', '-q'])
  execFileSync('git', ['-C', dir, 'remote', 'add', 'origin', 'https://github.com/acme/lore.git'])
  writeFileSync(join(dir, 'igor.config.yaml'), 'destination: .\n')
  return dir
}

const CREATE = ['create', '--claim', 'Use the shared query hook.', '--prose', 'When fetching.']

function written(dir: string): Record<string, unknown>[] {
  const [file] = readdirSync(join(dir, ENTRIES_DIR))
  const front = readFileSync(join(dir, ENTRIES_DIR, file!), 'utf8').split('---\n')[1]!
  return (parseYaml(front) as { provenance: Record<string, unknown>[] }).provenance
}

describe('igor create', () => {
  // @scenario lore-store: Hand-written entry accepted
  it('writes an entry that cites nothing', () => {
    const dir = store()
    const run = igor(dir, ...CREATE, '--author', 'alice', '--at', '2026-03-14')
    expect(run.status, run.err).toBe(0)
    expect(written(dir)).toEqual([{ author: 'alice', at: '2026-03-14' }])
  }, 20_000)

  // @scenario lore-store: A source beside a link on another host is kept as given
  it('keeps the source as given beside a link on another host', () => {
    const dir = store()
    const run = igor(
      dir, ...CREATE, '--author', 'alice', '--url', 'https://forum.example.com/t/9', '--source', 'github:acme/api',
    )
    expect(run.status, run.err).toBe(0)
    expect(written(dir)[0]!['source']).toBe('github:acme/api')
  }, 20_000)

  // @scenario lore-store: A missing source is not filled in from the url
  // @scenario lore-store: A mistyped source is rejected
  // @scenario lore-store: A partial pairing is refused
  it('writes no entry where a source is missing, contradicts its link, or has no author of its own', () => {
    const dir = store()
    const missing = igor(dir, ...CREATE, '--author', 'alice', '--url', 'https://github.com/acme/widgets/pull/9')
    expect(missing.status).not.toBe(0)
    expect(missing.err).toContain('source')

    const mistyped = igor(
      dir, ...CREATE, '--author', 'alice',
      '--url', 'https://github.com/acme/private-api/pull/3', '--source', 'github:acme/web',
    )
    expect(mistyped.status).not.toBe(0)
    expect(mistyped.err).toContain('acme/private-api')
    expect(mistyped.err).toContain('acme/web')

    const partial = igor(
      dir, ...CREATE, '--author', 'alice', 'bob',
      '--url', 'https://github.com/acme/web/pull/1', 'https://github.com/acme/web/pull/2',
      '--source', 'github:acme/web',
    )
    expect(partial.status).not.toBe(0)
    expect(partial.err).toMatch(/1 --source value\(s\) for 2 --author value\(s\)/)

    expect(existsSync(join(dir, ENTRIES_DIR))).toBe(false)
  }, 40_000)
})

describe('a repository renamed after the item was written', () => {
  // @scenario lore-store: A repository renamed after the item was written
  it('stays valid to igor validate and to what loads lore, without asking GitHub', () => {
    const dir = store()
    mkdirSync(join(dir, ENTRIES_DIR))
    writeFileSync(
      join(dir, ENTRIES_DIR, 'x.md'),
      `---\nid: x\nclaim: A claim.\nscope: global\nstatus: provisional\nconditions:\n  prose: When it applies.\n` +
        `provenance:\n  - url: https://github.com/acme/old-name/pull/3\n    source: github:acme/old-name\n` +
        `    author: alice\n    at: 2026-03-14\nsupersedes: []\n---\n`,
    )
    const log = join(dir, 'gh.log')
    process.env['GH_SHIM_LOG'] = log
    try {
      expect(loadAll(dir).map((l) => l.errors)).toEqual([[]])
      const run = igor(dir, 'validate')
      expect(run.status, run.out + run.err).toBe(0)
    } finally {
      delete process.env['GH_SHIM_LOG']
    }
    expect(existsSync(log)).toBe(false)

    // The same entry, read as a candidate by another store. Every `gh` call is refused here, and
    // the command makes its first one only after validation, so reaching it shows the entry passed.
    const empty = store()
    writeFileSync(join(empty, 'igor.config.yaml'), 'destination: .\npublicStore: false\n')
    const proposed = igor(empty, 'propose', '--from', dir)
    expect(proposed.err).toContain('gh-shim: refused')
    expect(proposed.err).not.toContain('invalid')
  }, 30_000)
})
