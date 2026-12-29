import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { tempDir } from './tmp.js'

/** What GitHub answers for a repository: its visibility, an answer without one, or an error's message and, unless there was no answer, its status. */
type Answer = 'private' | 'internal' | 'public' | 'no visibility' | { status?: number; says: string }

const world = vi.hoisted(() => ({
  dir: '', publicStore: undefined as boolean | undefined, answers: new Map<string, unknown>(), started: [] as string[], read: [] as string[],
}))

vi.mock('../src/config.js', async (a) => ({
  ...(await a<object>()),
  loadConfig: () => ({ destination: world.dir, publicStore: world.publicStore, budget: { seats: [], pools: [] } }),
}))
vi.mock('../src/app.js', async (a) => ({
  ...(await a<object>()),
  startApp: async () => ({
    warnings: [], account: { login: 'igor-web[bot]', id: 7 }, app: { credentials: { key: 'k' } },
    tokens: { token: async () => 't', permissions: {} },
  }),
}))
vi.mock('../src/github.js', async (a) => ({ ...(await a<object>()), repoFromCheckout: async () => 'acme/lore' }))
vi.mock('../src/gh.js', async (a) => {
  const actual = await a<typeof import('../src/gh.js')>()
  return {
    ...actual,
    gh: async (args: readonly string[]) => {
      const repo = (args[1] ?? '').replace(/^repos\//, '')
      world.read.push(repo)
      const answer = world.answers.get(repo) as Answer | undefined
      if (answer === undefined) throw new Error(`no test answer for ${args.join(' ')}`)
      if (typeof answer === 'object') throw new actual.GhError(answer.says, answer.status)
      return answer === 'no visibility' ? {} : { visibility: answer }
    },
  }
})
vi.mock('../src/wiring.js', async () => ({
  wire: async () => {
    world.started.push('wired')
    return { gate: async () => ({}), loreFor: () => [], record: async () => {}, store: {}, guard: { store: 'acme/lore', role: 'web', read: async () => 'public', conditions: async () => [], append: async () => {} }, appCredential: () => async () => undefined }
  },
}))
vi.mock('../src/serve.js', async (a) => ({
  ...(await a<object>()),
  serve: async () => {
    world.started.push('served')
    return { cycles: 0, worked: 0, failures: 0, costUsd: 0 }
  },
}))
vi.mock('../src/loop.js', async (a) => ({
  ...(await a<object>()),
  planCycle: async () => {
    world.started.push('planned')
    throw new Error('the cycle began')
  },
}))

const role = (...repos: string[]): string =>
  `sources:\n${repos.map((r) => `  - {tracker: github, repo: ${r}, query: "is:issue"}\n`).join('')}`

/** Runs one start of the real command over the given roles' files and GitHub's answers. */
async function start(
  command: 'run' | 'serve',
  roles: Record<string, string>,
  answers: Record<string, Answer>,
): Promise<{ exit: number | undefined; said: string; began: boolean }> {
  world.dir = tempDir('igor-start-')
  mkdirSync(join(world.dir, 'roles'))
  for (const [name, text] of Object.entries(roles)) writeFileSync(join(world.dir, 'roles', `${name}.yaml`), text)
  world.answers = new Map(Object.entries(answers))
  world.started.length = 0
  world.read.length = 0
  vi.resetModules()
  process.argv = ['node', 'igor', command, 'web']
  let said = ''
  let exit: number | undefined
  const spies = [
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true),
    vi.spyOn(process.stderr, 'write').mockImplementation((text) => ((said += String(text)), true)),
    vi.spyOn(process, 'exit').mockImplementation((code) => {
      exit ??= Number(code)
      throw new Error('exited')
    }),
  ]
  await import('../src/cli.js').catch(() => undefined)
  for (const spy of spies) spy.mockRestore()
  return { exit, said, began: world.started.length > 0 }
}

const outage: Answer = { says: 'gh api repos/x failed: gh: HTTP 502', status: 502 }
const notFound: Answer = { says: 'gh api repos/x failed: gh: Not Found (HTTP 404)', status: 404 }

describe('a store more visible than a repository its roles work', () => {
  beforeEach(() => {
    world.publicStore = undefined
  })

  // @scenario visibility-guard: A private source against a public store refuses the start
  // @scenario visibility-guard: A private source against an internal store refuses the start
  it.each(['public', 'internal'] as const)('refuses igor serve for a private source and a store that is %s', async (store) => {
    const got = await start('serve', { web: role('acme/billing') }, { 'acme/lore': store, 'acme/billing': 'private' })
    expect(got).toMatchObject({ exit: 78, began: false })
    expect(got.said).toContain(`the lore store acme/lore is ${store}`)
    expect(got.said).toContain('acme/billing is private')
  })

  // @scenario visibility-guard: igor run refuses too
  it('refuses igor run, naming every less visible repository', async () => {
    const got = await start('run', { web: role('acme/billing', 'acme/web', 'acme/ops') }, {
      'acme/lore': 'public', 'acme/billing': 'private', 'acme/web': 'public', 'acme/ops': 'internal',
    })
    expect(got).toMatchObject({ exit: 78, began: false })
    expect(got.said).toContain('acme/lore')
    expect(got.said).toContain('acme/billing is private; acme/ops is internal')
    expect(got.said).not.toContain('acme/web')
  })

  // @scenario visibility-guard: Another role's private source refuses the start
  it("refuses for another role's private source", async () => {
    const got = await start('serve', { web: role('acme/web'), billing: role('acme/billing') }, {
      'acme/lore': 'public', 'acme/web': 'public', 'acme/billing': 'private',
    })
    expect(got).toMatchObject({ exit: 78, began: false })
    expect(got.said).toContain('acme/billing is private')
    expect(got.said).toContain('acme/lore')
  })

  it('names a repository two roles spell differently once', async () => {
    const got = await start('serve', { web: role('acme/billing'), billing: role('Acme/Billing') }, {
      'acme/lore': 'public', 'acme/billing': 'private', 'Acme/Billing': 'private',
    })
    expect(got.said.match(/ is private/g)).toHaveLength(1)
  })

  // @scenario visibility-guard: A stale publicStore setting is not believed
  it('believes GitHub over a publicStore setting that says the store is private', async () => {
    world.publicStore = false
    const got = await start('serve', { web: role('acme/billing') }, { 'acme/lore': 'public', 'acme/billing': 'private' })
    expect(got).toMatchObject({ exit: 78, began: false })
  })

  it.each(['run', 'serve'] as const)('starts igor %s where no repository is less visible, reading each once', async (command) => {
    const got = await start(command, { web: role('acme/web', 'acme/ops'), billing: role('Acme/Web') }, {
      'acme/lore': 'internal', 'acme/web': 'public', 'acme/ops': 'internal',
    })
    expect(got.began).toBe(true)
    expect([...world.read].sort()).toEqual(['acme/lore', 'acme/ops', 'acme/web'])
  })

  // @scenario visibility-guard: Another role's file does not load
  it('leaves out a role whose file does not load', async () => {
    const got = await start('serve', { web: role('acme/web'), billing: `${role('acme/billing')}nonsense: true\n` }, {
      'acme/lore': 'public', 'acme/web': 'public',
    })
    expect(got.began).toBe(true)
    expect(world.read).not.toContain('acme/billing')
  })
})

describe('a repository only another role names, whose read gets a 404', () => {
  const roles = { web: role('acme/web'), billing: role('acme/billing') }

  // @scenario visibility-guard: A public store beside another role's unreadable repository
  it('refuses a public store, saying GitHub answered with a 404', async () => {
    const got = await start('serve', roles, { 'acme/lore': 'public', 'acme/web': 'public', 'acme/billing': notFound })
    expect(got).toMatchObject({ exit: 78, began: false })
    expect(got.said).toContain('acme/lore is public')
    expect(got.said).toMatch(/acme\/billing.*GitHub answered its read with a 404/)
  })

  // @scenario visibility-guard: An internal store beside another role's unreadable repository
  it('does not refuse an internal store, which its own role refuses where the repository is private', async () => {
    const web = await start('serve', roles, { 'acme/lore': 'internal', 'acme/web': 'public', 'acme/billing': notFound })
    expect(web.began).toBe(true)
    const billing = await start('serve', { web: roles.billing }, { 'acme/lore': 'internal', 'acme/billing': 'private' })
    expect(billing).toMatchObject({ exit: 78, began: false })
  })

  it.each([
    ['acme/billing', 'billing'], ['Acme/Billing', 'billing'], ['Acme/Billing', 'zed'],
  ])("does not excuse a 404 on the role's own source %s, though the role %s names it too", async (own, other) => {
    const got = await start('serve', { web: role(own), [other]: role('acme/billing') }, {
      'acme/lore': 'internal', 'acme/billing': notFound, 'Acme/Billing': notFound,
    })
    expect(got).toMatchObject({ exit: 78, began: false })
    expect(got.said).toContain(`the visibility of ${own} could not be read`)
  })
})

describe('a start whose reads GitHub does not answer', () => {
  // @scenario visibility-guard: igor run exits 1 on an unanswered visibility read
  // @scenario visibility-guard: igor serve exits 1 on an unanswered visibility read
  it.each(['run', 'serve'] as const)('exits 1 from igor %s', async (command) => {
    const got = await start(command, { web: role('acme/web') }, { 'acme/lore': 'private', 'acme/web': outage })
    expect(got).toMatchObject({ exit: 1, began: false })
    expect(got.said).toContain('the visibility of acme/web could not be read')
  })

  it.each<[string, Answer, number]>([
    ['no answer at all', { says: 'gh could not be run' }, 1],
    ['a rate limit', { says: 'API rate limit exceeded (HTTP 403)', status: 403 }, 1],
    ['a refused credential', { says: 'Bad credentials (HTTP 401)', status: 401 }, 1],
    ['a refusal', { says: 'Forbidden (HTTP 403)', status: 403 }, 78],
    ['an answer without the field', 'no visibility', 78],
  ])('exits for %s as a later start could help or not', async (_name, answer, exit) => {
    const got = await start('serve', { web: role('acme/web') }, { 'acme/lore': 'private', 'acme/web': answer })
    expect(got).toMatchObject({ exit, began: false })
  })

  it('exits 78 where one of two unread repositories was answered, since that one stays unread', async () => {
    const got = await start('serve', { web: role('acme/web', 'acme/ops') }, {
      'acme/lore': 'private', 'acme/web': outage, 'acme/ops': notFound,
    })
    expect(got).toMatchObject({ exit: 78, began: false })
  })

  // @scenario visibility-guard: A mismatch beside an unanswered read exits 78
  it('exits 78 for a mismatch beside an unanswered read', async () => {
    const got = await start('serve', { web: role('acme/web', 'acme/billing') }, {
      'acme/lore': 'public', 'acme/web': outage, 'acme/billing': 'private',
    })
    expect(got).toMatchObject({ exit: 78, began: false })
    expect(got.said).toContain('acme/billing is private')
    expect(got.said).toContain('acme/lore')
  })
})

describe('a store whose visibility is not known counts as public', () => {
  // @scenario visibility-guard: An unanswered store read and a private source exit 1
  it('exits 1 where GitHub did not answer and a source is private', async () => {
    const got = await start('serve', { web: role('acme/billing') }, { 'acme/lore': outage, 'acme/billing': 'private' })
    expect(got).toMatchObject({ exit: 1, began: false })
    expect(got.said).toContain('its visibility could not be read')
    expect(got.said).toContain('acme/billing is private')
  })

  // @scenario visibility-guard: An answer without the store's visibility and a private source exit 78
  it('exits 78 where the answer held no visibility and a source is private', async () => {
    const got = await start('serve', { web: role('acme/billing') }, { 'acme/lore': 'no visibility', 'acme/billing': 'private' })
    expect(got).toMatchObject({ exit: 78, began: false })
  })

  // @scenario visibility-guard: Public sources start beside a store of unknown visibility
  it('starts where every source is public', async () => {
    const got = await start('serve', { web: role('acme/web'), billing: role('acme/docs') }, {
      'acme/lore': outage, 'acme/web': 'public', 'acme/docs': 'public',
    })
    expect(got.began).toBe(true)
  })
})
