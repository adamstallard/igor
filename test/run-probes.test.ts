import { beforeEach, describe, expect, it, vi } from 'vitest'

/** `igor run` over three items, with its wiring and its cycle faked, to see what it asks of each. */

const fake = vi.hoisted(() => ({ did: [] as string[] }))
const item = (n: number) => ({ id: `github:o/r#${n}`, native: `${n}`, repo: 'o/r', title: 't', labels: [], assignees: [], holders: [] })

vi.mock('../src/config.js', async (a) => ({ ...(await a<object>()), loadConfig: () => ({ destination: '.' }) }))
vi.mock('../src/role.js', async (a) => ({
  ...(await a<object>()),
  loadRole: () => ({ role: { name: 'web', sources: [{ tracker: 'github', repo: 'o/r', query: '' }], lane: {} } }),
}))
vi.mock('../src/github.js', async (a) => ({ ...(await a<object>()), repoFromCheckout: async () => 'o/state' }))
vi.mock('../src/app.js', async (a) => ({
  ...(await a<object>()),
  startApp: async () => ({ warnings: [], account: { login: 'igor-web[bot]', id: 7 }, tokens: { token: async () => 't', permissions: {} } }),
  canWriteWorkflows: () => true,
}))
vi.mock('../src/wiring.js', async () => ({
  wire: async () => ({
    gate: async () => (fake.did.push('gate'), { exhausted: () => false }),
    loreFor: () => '',
    record: async () => {},
    store: {},
    take: async () => ({ probes: [], release: async () => {} }),
    watchFor: () => ({}),
    tend: async () => void fake.did.push('tend'),
    settleProbes: async () => void fake.did.push('settle'),
  }),
}))
vi.mock('../src/loop.js', async (a) => ({
  ...(await a<object>()),
  planCycle: async () => ({
    returned: 0, fresh: 0, skippedUniversal: 0, skippedLane: 0, skippedStopped: 0, skippedDeferred: 0,
    skippedUnreadable: 0, triaged: 0, failures: [], skipped: [], verdicts: [],
    toClaim: [1, 2, 3].map((n) => ({ candidate: item(n) })), waiting: [], stopped: [],
    toCatchUp: [], triageCostUsd: 0, triageCostUnreported: 0, untriaged: [], coldStart: false,
  }),
  universalSkip: () => undefined,
  staleOwnArtifact: () => undefined,
  laneVerdict: () => ({ outcome: 'proceed' }),
  runItem: async (_deps: unknown, { id }: { id: string }) => (fake.did.push(id), { outcome: 'done', reason: '', spoke: true }),
}))
vi.mock('../src/github-adapter.js', async (a) => {
  const actual = await a<typeof import('../src/github-adapter.js')>()
  class T extends actual.GitHubTracker {
    override async search() { return [item(1)] as never }
  }
  return { ...actual, GitHubTracker: T }
})

async function run(...flags: string[]): Promise<string[]> {
  process.argv = ['node', 'igor', 'run', 'web', ...flags]
  const out = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
  vi.resetModules()
  await import('../src/cli.js')
  await vi.waitFor(() => expect(fake.did).toContain('settle'))
  out.mockRestore()
  return fake.did
}
beforeEach(() => {
  fake.did = []
})

describe('igor run', () => {
  it('looks after the probes in the log before it asks whether a named item may be worked', async () => {
    expect(await run('--claim', 'github:o/r#1')).toEqual(['tend', 'gate', 'github:o/r#1', 'settle'])
  })

  it.each([['2', 2], ['1.5', 1], ['5x', 0]])('works no more items than --max-items %s allows', async (max, count) => {
    expect((await run('--max-items', max)).filter((d) => d.startsWith('github:'))).toHaveLength(count)
  })
})
