import { expect, it, vi } from 'vitest'

const worked = vi.hoisted(() => [] as string[])

const issue = (number: number) => ({
  number, repository: { nameWithOwner: 'acme/web' }, url: 'u', title: 't', body: '', state: 'OPEN',
  createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', author: { login: 'a' },
  labels: { nodes: [] }, assignees: { nodes: [] }, timelineItems: { nodes: [] },
})

vi.mock('../src/config.js', async (a) => ({ ...(await a<object>()), loadConfig: () => ({ destination: '.' }) }))
vi.mock('../src/role.js', async (a) => ({
  ...(await a<object>()),
  loadRole: () => ({ role: { name: 'web', sources: [{ tracker: 'github', repo: 'acme/web', query: '' }], lane: {} } }),
}))
vi.mock('../src/github.js', async (a) => ({ ...(await a<object>()), repoFromCheckout: async () => 'acme/lore', visibilityOf: async () => 'public' }))
vi.mock('../src/app.js', async (a) => ({
  ...(await a<object>()),
  startApp: async () => ({ warnings: [], account: { login: 'igor-web[bot]', id: 7 }, tokens: { token: async () => 't', permissions: {} } }),
}))
vi.mock('../src/wiring.js', async () => ({ wire: async () => ({ gate: async () => ({}), loreFor: () => [], record: async () => {}, store: {}, guard: { store: 'acme/lore', role: 'web', read: async () => 'public', conditions: async () => [], append: async () => {} } }) }))
vi.mock('../src/loop.js', async (a) => ({
  ...(await a<object>()),
  runItem: async (_deps: unknown, item: { id: string }) => {
    worked.push(item.id)
    return { outcome: 'lost', reason: 'r', spoke: true }
  },
}))
vi.mock('../src/gh.js', async (a) => ({
  ...(await a<object>()),
  ghGraphql: async () => ({
    search: {
      pageInfo: { hasNextPage: false, endCursor: '' },
      // GitHub matches the number as text, so it can return another issue ahead of the one asked for.
      nodes: [15, 5].map(issue),
    },
  }),
}))

/** Runs `igor run web --claim <id>`, and answers what it worked and what it said. */
async function claim(id: string): Promise<{ worked: string[]; said: string }> {
  worked.length = 0
  vi.resetModules()
  process.argv = ['node', 'igor', 'run', 'web', '--claim', id]
  const out = vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
  const err = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
  const exit = vi.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('exited')
  })
  await import('../src/cli.js').catch(() => undefined)
  const said = err.mock.calls.map((c) => String(c[0])).join('')
  for (const spy of [out, err, exit]) spy.mockRestore()
  return { worked: [...worked], said }
}

it.each([
  ['its id', 'github:acme/web#5'],
  ["another case than GitHub's", 'github:Acme/Web#5'],
])('works the item a person names by %s', async (_name, id) => {
  expect((await claim(id)).worked).toEqual(['github:acme/web#5'])
})

it.each(['#5', 'github:#5', 'github:web#5', 'github:other/web#5'])(
  'works nothing for %s, whatever the search returns',
  async (id) => {
    const got = await claim(id)
    expect(got.worked).toEqual([])
    expect(got.said).toContain(`no open item ${id}`)
  },
)
