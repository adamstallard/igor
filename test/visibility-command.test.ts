import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CONDITION_DEFAULTS } from '../src/conditions.js'
import { sourceKey } from '../src/discovery.js'
import { tempDir } from './tmp.js'

/** One start of the real command: what GitHub answers, the log on the state branch, and what was done. */
const world = vi.hoisted(() => ({
  dir: '', answers: {} as Record<string, unknown>, log: [] as Record<string, unknown>[], read: [] as string[], did: [] as string[],
  ran: () => ({}) as Record<string, unknown>,
}))

vi.mock('../src/config.js', async (a) => ({
  ...(await a<object>()),
  loadConfig: () => ({ destination: world.dir, budget: { seats: [], pools: [] }, conditions: CONDITION_DEFAULTS }),
}))
vi.mock('../src/app.js', async (a) => ({
  ...(await a<object>()),
  startApp: async () => ({
    warnings: [], account: { login: 'igor-web[bot]', id: 7 }, app: { credentials: { key: 'k' } },
    tokens: { token: async () => 't', permissions: {} },
  }),
}))
vi.mock('../src/github.js', async (a) => ({
  ...(await a<object>()),
  repoFromCheckout: async () => 'acme/lore',
  visibilityOf: async (repo: string) => {
    world.read.push(repo)
    const answer = world.answers[repo] ?? 'public'
    if (answer instanceof Error) throw answer
    return answer
  },
}))
vi.mock('../src/sweep.js', async (a) => ({ ...(await a<object>()), sweepAbandonedTrees: async () => {} }))
vi.mock('../src/state.js', async (a) => ({
  ...(await a<object>()),
  readLog: async (_repo: string, path: string) =>
    path === 'executions.ndjson' ? world.log.map((r) => `${JSON.stringify(r)}\n`).join('') : '',
  appendRecord: async (_repo: string, path: string, row: Record<string, unknown>) => {
    if (path === 'executions.ndjson') world.log.push({ at: new Date().toISOString(), ...row })
  },
}))
vi.mock('../src/serve.js', async (a) => ({
  ...(await a<object>()),
  serve: async () => ({ cycles: 0, worked: 0, failures: 0, costUsd: 0 }),
}))
vi.mock('../src/loop.js', async (a) => ({
  ...(await a<object>()),
  planCycle: async () => { throw new Error('the cycle began') },
  runItem: async (_deps: unknown, item: { id: string }) => {
    world.did.push(`claimed ${item.id}`)
    return { outcome: 'lost', reason: 'r', spoke: true, cures: [], costUsd: 0, ...world.ran() }
  },
}))
vi.mock('../src/github-adapter.js', async (a) => {
  const actual = await a<typeof import('../src/github-adapter.js')>()
  class T extends actual.GitHubTracker {
    override async search() {
      return [
        { id: 'github:acme/payroll#12', native: '12', repo: 'acme/payroll', title: 't', state: 'open', labels: [], assignees: [], holders: [], paths: [] },
      ] as never
    }
    override async report() {
      world.did.push('posted')
      return 'u'
    }
  }
  class H extends actual.GitHubCodeHost {
    override async dropLines() {
      world.did.push('edited the body')
      throw new Error('Bad gateway')
    }
  }
  return { ...actual, GitHubTracker: T, GitHubCodeHost: H }
})

const payroll = { tracker: 'github', repo: 'acme/web', query: 'is:issue repo:acme/payroll' }
const yaml = (sources: { repo: string; query: string }[]): string =>
  `sources:\n${sources.map((s) => `  - {tracker: github, repo: ${s.repo}, query: "${s.query}"}\n`).join('')}`
const web = yaml([{ repo: 'acme/web', query: 'is:issue' }])
const webWithPayroll = yaml([{ repo: 'acme/web', query: 'is:issue' }, payroll])

/** A row that opened the condition on `acme/payroll`, from the source given or from none. */
const openedBy = (source?: string): Record<string, unknown> => ({
  at: '2026-12-01T00:00:00Z', kind: 'check', key: 'repo:acme/payroll:visibility', met: true, role: 'web',
  ...(source === undefined ? {} : { source }), store: 'acme/lore', storeVisibility: 'public', visibility: 'private',
})

async function igor(args: string[], roles: Record<string, string>): Promise<{ said: string; exit: number | undefined }> {
  world.dir = tempDir('igor-visibility-')
  mkdirSync(join(world.dir, 'roles'))
  for (const [name, text] of Object.entries(roles)) writeFileSync(join(world.dir, 'roles', `${name}.yaml`), text)
  vi.resetModules()
  process.argv = ['node', 'igor', ...args]
  let status: number | undefined
  const out = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
  const err = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
  const exit = vi.spyOn(process, 'exit').mockImplementation((code) => {
    status = Number(code)
    throw new Error('exited')
  })
  await import('../src/cli.js').catch(() => undefined)
  const said = [...out.mock.calls, ...err.mock.calls].map((c) => String(c[0])).join('')
  for (const spy of [out, err, exit]) spy.mockRestore()
  return { said, exit: status }
}

beforeEach(() => {
  world.answers = {}
  world.log = []
  world.read = []
  world.did = []
  world.ran = () => ({})
})

describe('an open visibility condition when a process starts', () => {
  const fromPayroll = openedBy(sourceKey(payroll))

  // A person names an item with `--claim`, and no source returned it, so its condition has no source.
  // @scenario visibility-guard: The source is removed
  // @scenario visibility-guard: An item a person named
  // @scenario visibility-guard: A clear with no read of the repository
  it.each([['its source is in no role', fromPayroll], ['a person named its item, which no source returned', openedBy()]])(
    'clears where %s, without reading its repository',
    async (_why, row) => {
      world.log = [row]
      await igor(['serve', 'web'], { web })
      expect(world.log.slice(1)).toEqual([
        { at: expect.any(String), kind: 'check', key: 'repo:acme/payroll:visibility', met: false, role: 'web' },
      ])
      expect(world.read).not.toContain('acme/payroll')
    },
  )

  // @scenario visibility-guard: A restart with the source in place clears nothing
  it.each([['web', { web: webWithPayroll }], ['another role', { web, billing: yaml([payroll]) }]])(
    'stays open where %s still has its source',
    async (_who, roles) => {
      world.log = [fromPayroll]
      await igor(['serve', 'web'], roles)
      expect(world.log).toHaveLength(1)
    },
  )

  // @scenario visibility-guard: A role's file does not load
  it.each([fromPayroll, openedBy()])("stays open where another role's file does not load", async (row) => {
    world.log = [row]
    await igor(['serve', 'web'], { web, billing: 'extends: [web, api]\n' })
    expect(world.log).toHaveLength(1)
  })

  it('clears at igor run, and stays open at a preview', async () => {
    world.log = [fromPayroll]
    await igor(['run', 'web', '--plan'], { web })
    expect(world.log).toHaveLength(1)
    await igor(['run', 'web'], { web })
    expect(world.log).toHaveLength(2)
  })

  it('stays open where the start check refuses the start', async () => {
    world.log = [fromPayroll]
    world.answers = { 'acme/web': 'private' }
    expect((await igor(['serve', 'web'], { web })).exit).toBe(78)
    expect(world.log).toHaveLength(1)
  })
})

describe('an item a person names with --claim', () => {
  const claim = ['run', 'web', '--claim', 'github:acme/payroll#12']

  // @scenario visibility-guard: A named item in a private repository
  it('is not claimed where its repository is less visible than the store', async () => {
    world.answers = { 'acme/payroll': 'private' }
    const got = await igor(claim, { web })
    expect(got).toEqual({
      exit: 1, said: 'not claiming github:acme/payroll#12: acme/payroll is private and the store acme/lore is public\n',
    })
    expect(world.did).toEqual([])
    expect(world.log).toEqual([])
  })

  // @scenario visibility-guard: A named item whose repository gives no answer
  it('is not claimed where GitHub does not answer the read of its repository', async () => {
    world.answers = { 'acme/payroll': new Error('Bad gateway') }
    const got = await igor(claim, { web })
    expect(got).toEqual({
      exit: 1, said: 'not claiming github:acme/payroll#12: the visibility of acme/payroll could not be read: Bad gateway\n',
    })
    expect(world.did).toEqual([])
  })

  // The edit is the one that takes a withheld transcript's path out of the pull request.
  // @scenario visibility-guard: GitHub does not take the edit for an item a person named
  it('has its pull request named where that points at a transcript not written and cannot be edited', async () => {
    const url = 'https://github.com/acme/payroll/pull/9'
    world.ran = () => {
      world.answers = { 'acme/payroll': 'private' }
      const artifact = { kind: 'pull-request', ref: '#9', url }
      return { outcome: 'produced', execution: { outcome: 'produced', reason: 'r', changed: [], refusals: [], transcript: 't', artifact, namesTranscript: true } }
    }
    const { said } = await igor(claim, { web })
    expect(world.did).toEqual(['claimed github:acme/payroll#12', 'edited the body'])
    expect(said).toContain(`${url} names a transcript that was not written, and it could not be edited: Bad gateway`)
    const opened = world.log.filter((r) => r['kind'] === 'check')
    expect(opened).toEqual([expect.objectContaining({ key: 'repo:acme/payroll:visibility', met: true })])
    expect(opened[0]).not.toHaveProperty('source')
  })

  it('is claimed where its repository is as visible as the store', async () => {
    await igor(claim, { web })
    expect(world.did).toEqual(['claimed github:acme/payroll#12'])
  })
})
