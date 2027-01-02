import { beforeEach, describe, expect, it, vi } from 'vitest'

/** `igor run` over three items, with its wiring and its cycle faked, to see what it asks of each. */

const fake = vi.hoisted(() => ({ did: [] as string[], opened: [] as string[], catchUps: [] as number[], claims: [1, 2, 3], stopped: false, handoff: '', askedReturn: [] as unknown[], stale: false }))
const returnAfterRefusal = async () => undefined
const item = (n: number) => ({ id: `github:o/r#${n}`, native: `${n}`, repo: 'o/r', title: 't', labels: [], assignees: [], holders: [] })

vi.mock('../src/config.js', async (a) => ({ ...(await a<object>()), loadConfig: () => ({ destination: '.', budget: { seats: [], faults: [] } }) }))
vi.mock('../src/role.js', async (a) => ({
  ...(await a<object>()),
  loadRole: () => ({ role: { name: 'web', sources: [{ tracker: 'github', repo: 'o/r', query: '' }], lane: {} } }),
}))
vi.mock('../src/github.js', async (a) => ({ ...(await a<object>()), repoFromCheckout: async () => 'o/state' }))
vi.mock('../src/app.js', async (a) => ({
  ...(await a<object>()),
  startApp: async () => ({ warnings: [], app: { credentials: { key: 'k' } }, account: { login: 'igor-web[bot]', id: 7 }, tokens: { token: async () => 't', permissions: {} } }),
  canWriteWorkflows: () => true,
}))
vi.mock('../src/wiring.js', async () => ({
  wire: async () => ({
    // Each item in `opened` was in work when the condition now due opened.
    gate: async (id: string, only = false) => {
      fake.did.push('gate')
      const barred = fake.opened.includes(id) && !only
      return { exhausted: () => barred, reason: '', ...(barred ? { notThisItem: true } : fake.stopped ? { condition: {} } : {}) }
    },
    loreFor: () => '',
    record: async () => {},
    returnAfterRefusal,
    appCredential: () => async () => true,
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
    toClaim: fake.claims.map((n) => ({ candidate: item(n) })), waiting: [], stopped: [],
    toCatchUp: fake.catchUps.map((n) => ({ candidate: item(n) })), triageCostUsd: 0, triageCostUnreported: 0, untriaged: [], coldStart: false,
  }),
  universalSkip: () => undefined,
  staleOwnArtifact: () => undefined,
  laneVerdict: () => ({ outcome: 'proceed' }),
  runItem: async (_deps: unknown, { id }: { id: string }, _role: unknown, _identity: unknown, options: { returnAfterRefusal?: unknown }) => {
    fake.did.push(id)
    fake.askedReturn.push(options.returnAfterRefusal)
    return { outcome: fake.handoff === '' ? 'done' : 'handed-off', handoff: fake.handoff, cures: ['k'], reason: '', spoke: true }
  },
  catchUpItem: async (_deps: unknown, { id }: { id: string }, _role: unknown, _identity: unknown, options: { returnAfterRefusal?: unknown }) => {
    fake.did.push(id)
    fake.askedReturn.push(options.returnAfterRefusal)
    return { outcome: 'done', reason: '', spoke: true }
  },
}))
vi.mock('../src/serve.js', async (a) => ({
  ...(await a<object>()),
  untilSignalled: () => new Promise(() => {}),
  serve: async (_deps: unknown, _role: unknown, _identity: unknown, options: { returnAfterRefusal?: unknown }) => {
    fake.askedReturn.push(options.returnAfterRefusal)
    fake.did.push('settle')
    return { cycles: 0, worked: 0, failures: 0, costUsd: 0 }
  },
}))
vi.mock('../src/github-adapter.js', async (a) => {
  const actual = await a<typeof import('../src/github-adapter.js')>()
  class T extends actual.GitHubTracker {
    override async search() {
      return [{ ...item(1), ...(fake.stale ? { inFlight: { author: 'igor-web[bot]', mergeable: 'conflicting' } } : {}) }] as never
    }
  }
  return { ...actual, GitHubTracker: T }
})

const run = (...flags: string[]): Promise<string[]> => igor('run', ...flags)
async function igor(command: 'run' | 'serve', ...flags: string[]): Promise<string[]> {
  process.argv = ['node', 'igor', command, 'web', ...flags]
  const out = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
  vi.resetModules()
  await import('../src/cli.js')
  await vi.waitFor(() => expect(fake.did).toContain('settle'))
  out.mockRestore()
  return fake.did
}
beforeEach(() => {
  vi.stubEnv('IGOR_RUN_TOKEN', 'run-token')
  Object.assign(fake, { did: [], opened: [], catchUps: [], claims: [1, 2, 3], stopped: false, handoff: '', askedReturn: [], stale: false })
})

// A run not given `returnAfterRefusal` still works. But if it is refused while the seat's week is past
// its reserve line, its handoff states the session's reset, though the week keeps the seat shut for longer.
it("gives every run the means to ask the gate when a refused run's seat returns", async () => {
  Object.assign(fake, { claims: [1], catchUps: [2] })
  await run()
  fake.did = []
  await run('--claim', 'github:o/r#1')
  Object.assign(fake, { did: [], stale: true })
  await run('--claim', 'github:o/r#1')
  fake.did = []
  await igor('serve')
  expect(fake.askedReturn).toHaveLength(5)
  for (const given of fake.askedReturn) expect(given).toBe(returnAfterRefusal)
})

describe('igor run', () => {
  it('looks after the probes in the log before it asks whether a named item may be worked', async () => {
    expect(await run('--claim', 'github:o/r#1')).toEqual(['tend', 'gate', 'github:o/r#1', 'settle'])
  })

  it.each([['2', 2], ['1.5', 1], ['5x', 0]])('works no more items than --max-items %s allows', async (max, count) => {
    expect((await run('--max-items', max)).filter((d) => d.startsWith('github:'))).toHaveLength(count)
  })

  it.each([['budget', 1], ['failure', 3]])('goes on to the next item after a handoff, unless the budget is spent: %s', async (handoff, count) => {
    fake.handoff = handoff
    expect((await run()).filter((d) => d.startsWith('github:'))).toHaveLength(count)
  })

  it('asks about no further item to catch up, or to claim, once a condition stops the role', async () => {
    Object.assign(fake, { stopped: true, catchUps: [4, 5] })
    expect(await run()).toEqual(['tend', 'gate', 'gate', 'settle'])
  })

  // @scenario stuck-conditions: The only item an Igor could take may be the probe
  it.each([
    ['to claim', { claims: [1] }, []],
    ['to catch up', { claims: [], catchUps: [1] }, []],
    ['to claim, beside another', { claims: [1, 2] }, [2]],
    ['to catch up, beside another to claim', { claims: [2], catchUps: [1] }, [2]],
  ])('takes the item in work when a condition opened only where it is alone: one %s', async (_, plan, others) => {
    Object.assign(fake, plan, { opened: ['github:o/r#1'] })
    expect((await run()).filter((d) => d.startsWith('github:'))).toEqual((others.length === 0 ? [1] : others).map((n) => `github:o/r#${n}`))
  })

  it('does not take that item where --max-items kept it from looking at the others', async () => {
    Object.assign(fake, { claims: [2], catchUps: [1], opened: ['github:o/r#1'] })
    expect((await run('--max-items', '0')).filter((d) => d.startsWith('github:'))).toEqual([])
  })

  // @scenario stuck-conditions: An Igor told to work the item that opened the condition does not probe with it
  it('does not take that item where it is named, since no other was looked for', async () => {
    fake.opened = ['github:o/r#1']
    expect(await run('--claim', 'github:o/r#1')).toEqual(['tend', 'gate', 'settle'])
  })
})
