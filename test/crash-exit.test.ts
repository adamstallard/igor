import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConfigError } from '../src/config.js'

vi.mock('../src/config.js', async (a) => ({
  ...(await a<object>()),
  loadConfig: () => ({ destination: '.', budget: { seats: [], faults: [] } }),
  configFindings: () => [],
}))
vi.mock('../src/role.js', async (a) => ({ ...(await a<object>()), loadRole: () => ({ role: { name: 'dev', sources: [], lane: {} } }) }))
vi.mock('../src/github.js', async (a) => ({ ...(await a<object>()), repoFromCheckout: async () => 'o/lore' }))
vi.mock('../src/app.js', async (a) => ({
  ...(await a<object>()),
  startApp: async () => ({
    warnings: [], account: { login: 'igor-dev[bot]', id: 7 }, tokens: { token: async () => 't', permissions: {} }, app: { credentials: { key: 'k' } },
  }),
}))
vi.mock('../src/wiring.js', () => ({ wire: async () => ({ appCredential: () => async () => true }) }))
const began = vi.hoisted(() => ({ loop: false }))
vi.mock('../src/serve.js', async (a) => ({
  ...(await a<object>()),
  serve: async () => {
    began.loop = true
    throw new ConfigError('igor.config.yaml is not valid YAML')
  },
}))

afterEach(() => vi.unstubAllEnvs())

describe('an uncaught error in the running loop', () => {
  // @scenario stuck-conditions: A crash is restarted
  // @scenario stuck-conditions: A crash does not wait
  it('exits 1 at once, though a start check raises errors of the same kind', async () => {
    vi.stubEnv('IGOR_REFUSAL_WAIT', '1')
    process.argv = ['node', 'igor', 'serve', 'dev']
    const exited = new Promise<unknown>((resolve) => vi.spyOn(process, 'exit').mockImplementation(((code: unknown) => resolve(code)) as never))
    const said: string[] = []
    const err = vi.spyOn(process.stderr, 'write').mockImplementation((text) => said.push(String(text)) > 0)
    try {
      // The stub returns from `exit`, so the command goes on to throw.
      await import('../src/cli.js').catch(() => undefined)
      expect(await exited).toBe(1)
    } finally {
      err.mockRestore()
      vi.mocked(process.exit).mockRestore()
    }
    expect(began.loop).toBe(true)
    expect(said).toEqual(['igor.config.yaml is not valid YAML\n'])
  })
})
