import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateX25519Identity } from 'age-encryption'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, CodeHost, Source, Tracker } from '../src/adapter.js'
import type { Config } from '../src/config.js'
import type { ArrivedEvent } from '../src/execute.js'
import type { Role } from '../src/role.js'
import type { ProbeInput } from '../src/seat-probe.js'
import type { TreeProvider } from '../src/worktree.js'
import { TestClock } from './clock.js'
import { tempDir } from './tmp.js'

/**
 * What Igor spends, and with which token: a real wiring over real seat files, whose every model call
 * goes to a stand-in for `claude` that records what it was given.
 */

const TOKEN = 'sk-ant-oat01-NOT-A-REAL-TOKEN'
type Row = Record<string, unknown>
/** The state branch, in memory. `decrypted` counts the decryptions this process made. */
const state = vi.hoisted(() => ({
  files: new Map<string, unknown>(), rows: new Map<string, Row[]>(), now: (): number => 0, decrypted: 0,
}))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  readState: async (_repo: string, path: string) => state.files.get(path),
  writeState: async (_repo: string, path: string, value: unknown) => {
    state.files.set(path, value)
    return true
  },
  appendRecord: async (_repo: string, path: string, record: Row) => {
    const rows = state.rows.get(path) ?? []
    state.rows.set(path, [...rows, { at: new Date(state.now()).toISOString(), id: `row-${rows.length}`, ...record }])
  },
  readLog: async (_repo: string, path: string) => (state.rows.get(path) ?? []).map((r) => JSON.stringify(r)).join('\n'),
  clockOffset: async () => 0,
}))
vi.mock('../src/seat-file.js', async (actual) => {
  const real = await actual<typeof import('../src/seat-file.js')>()
  return {
    ...real,
    decryptSeatToken: (...given: Parameters<typeof real.decryptSeatToken>) => {
      state.decrypted += 1
      return real.decryptSeatToken(...given)
    },
  }
})

const { fingerprintToken, localBudget, resolveToken, usableSeats } = await import('../src/budget.js')
const { resolveConfig } = await import('../src/config.js')
const { encryptSeatToken, recipientOf } = await import('../src/seat-file.js')
const { serve } = await import('../src/serve.js')
const { wire } = await import('../src/wiring.js')

const EXECUTIONS = 'executions.ndjson'
const CAPACITY = 'capacity.ndjson'
const HOUR = 3_600_000
const START = Date.UTC(2030, 0, 2, 12)

let clock: TestClock
let dir: string
let bin: string
let key: string
let recipient: string
/** The public key of a private key this Igor does not hold. */
let stranger: string

beforeEach(async () => {
  clock = new TestClock(START)
  state.now = clock.now
  state.files.clear()
  state.rows.clear()
  state.decrypted = 0
  const identity = await generateX25519Identity()
  recipient = await recipientOf(identity)
  stranger = await recipientOf(await generateX25519Identity())
  key = join(tempDir('igor-key-'), 'seat.key')
  writeFileSync(key, `${identity}\n`)
  dir = tempDir('igor-spend-')
  mkdirSync(join(dir, 'roles'))
  mkdirSync(join(dir, 'seats'))
  for (const role of ['org', 'web']) writeFileSync(join(dir, 'roles', `${role}.yaml`), 'allow: [comment]\n')
  bin = tempDir('igor-fake-claude-')
  // Each call records its environment and its arguments. A file named `fail` makes the worker exit
  // non-zero.
  writeFileSync(
    join(bin, 'claude'),
    `#!/bin/sh
env > '${bin}/env-'$$
printf '%s\\n' "$@" > '${bin}/args-'$$
echo $$ >> '${bin}/calls'
case "$*" in
  *stream-json*)
    if [ -e '${bin}/fail' ]; then echo 'boom' >&2; exit 3; fi
    echo '{"type":"assistant","message":{"model":"claude-opus-5-6","content":[{"type":"text","text":"done"}]}}'
    echo '{"type":"result","is_error":false,"result":"done","total_cost_usd":0.5,"modelUsage":{}}' ;;
  *'/usage'*) printf '%s\\n' '{"result":"Current session: 10% used\\nCurrent week (all models): 10% used"}' ;;
  'auth status') echo '{"authMethod":"oauth_token"}' ;;
  *) printf '%s\\n' '{"result":"{\\"in_lane\\": true, \\"reason\\": \\"yes\\"}","total_cost_usd":0.001,"is_error":false}' ;;
esac
`,
  )
  chmodSync(join(bin, 'claude'), 0o755)
  vi.stubEnv('PATH', `${bin}:${process.env['PATH']}`)
  // The host holds logins of its own, in its environment and in its home.
  const home = tempDir('igor-home-')
  mkdirSync(join(home, '.claude'))
  writeFileSync(join(home, '.claude', '.credentials.json'), '{"claudeAiOauth":{"accessToken":"stored-login"}}')
  vi.stubEnv('HOME', home)
  vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', 'ambient-login')
  vi.stubEnv('ANTHROPIC_API_KEY', 'ambient-key')
  vi.stubEnv('IGOR_SEAT_ADAM', 'adam-token')
  return () => void vi.unstubAllEnvs()
})

/** Makes `claude` one that reports no usage window, as it does for a `claude setup-token` token. */
const noWindows = (): void =>
  writeFileSync(join(bin, 'claude'), '#!/bin/sh\necho \'{"result":"Total cost: $0","authMethod":"oauth_token"}\'\n')
const put = (name: string, text: string): void => writeFileSync(join(dir, 'seats', name), text)
const lent = async (id: string, to = recipient): Promise<string> =>
  `owner: ${id}smith\nroles: [web]\nencrypted_token: ${await encryptSeatToken(id, TOKEN, to)}\n`
const ADAM = 'roles: [web]\ntoken_env: IGOR_SEAT_ADAM\n'
const refusalsOf = (seat: string, token: string): Row[] =>
  [3, 2, 1].map((n) => ({
    id: `r${n}`, at: new Date(START - n * 60_000).toISOString(), role: 'web', seat, costUsd: 0,
    cures: [`seat:${seat}:credential`], tokenFingerprint: fingerprintToken(token),
  }))

/** Every call of `claude`, with the arguments and the environment it was given. */
const calls = () =>
  (existsSync(join(bin, 'calls')) ? readFileSync(join(bin, 'calls'), 'utf8').trim().split('\n') : []).map((pid) => {
    const args = readFileSync(join(bin, `args-${pid}`), 'utf8')
    const env: Record<string, string> = {}
    for (const line of readFileSync(join(bin, `env-${pid}`), 'utf8').split('\n')) {
      const at = line.indexOf('=')
      if (at > 0) env[line.slice(0, at)] = line.slice(at + 1)
    }
    const kind = args.includes('stream-json') ? 'worker' : args.includes('/usage') ? 'usage' : args.startsWith('auth') ? 'auth' : 'triage'
    return { args, env, kind }
  })
/** The calls that spend, each with the token it was given. Asking for the usage spends nothing. */
const spends = () =>
  calls().filter((c) => c.kind === 'worker' || c.kind === 'triage').map((c) => [c.kind, c.env['CLAUDE_CODE_OAUTH_TOKEN']])

const role = {
  name: 'web', sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue' } as Source], lane: {},
  instructions: [], reviewers: [], allow: ['comment', 'draft-pr'], commands: [], settleSeconds: 0,
  cooldownMinutes: 60, pollMinutes: 10,
} as unknown as Role

let said: string[] = []
let probed: ProbeInput[] = []
beforeEach(() => {
  said = []
  probed = []
})

interface Setup {
  /** Whether each worker has a user of its own, or `'shipped'` for whatever `wire` takes by itself. */
  workerUsers?: boolean | 'shipped'
  role?: Role
  /** The token of `igor run`, whose one seat replaces the seat files. */
  run?: string
  probe?: () => { last?: ArrivedEvent }
  /** The environment of the process as its seat probes see it. */
  env?: NodeJS.ProcessEnv
  /** The configuration it loaded, where it loaded one before the seat files became what they are now. */
  loaded?: Config
}
const load = (): Config => resolveConfig({ destination: '.', seatKey: key }, dir)
/** The wiring of one process, over the seat files as they are now. */
const wired = (setup: Setup = {}) => {
  const loaded = setup.loaded ?? load()
  const config = setup.run === undefined ? loaded : { ...loaded, budget: localBudget({ IGOR_RUN_TOKEN: setup.run }) }
  if (setup.run !== undefined) vi.stubEnv('IGOR_RUN_TOKEN', setup.run)
  const given = [
    config, setup.role ?? role, 'o/state', { say: (l: string) => void said.push(l), warn: (l: string) => void said.push(l) },
    { root: tempDir('igor-spend-sweep-') }, clock,
    {
      run: async (input: ProbeInput) => {
        probed.push(input)
        return setup.probe?.() ?? {}
      },
      dirs: { make: async () => ({ cwd: '/s/c', home: '/s/h' }), remove: async () => {}, check: async () => undefined },
      env: setup.env ?? { HOME: '/h', STATE_DIRECTORY: tempDir('igor-state-'), IGOR_SEAT_ADAM: 'adam-token' },
    },
  ] as const
  return setup.workerUsers === 'shipped' ? wire(...given) : wire(...given, setup.workerUsers ?? true)
}
type Wired = Awaited<ReturnType<typeof wired>>
const probe = async (w: Wired): Promise<void> => {
  await w.probeSeats()
  await w.seatProbes()
}

/** One cycle of `serve` over one issue, with its real triage and a real worker process. */
async function cycle(w: Wired) {
  const at = new Date(clock.now() - 60_000).toISOString()
  const issue = {
    id: 'github:o/r#1', tracker: 'github', repo: 'o/r', native: '1', url: 'u1', title: 'Issue', body: 'Do it', author: 'a',
    state: 'open', labels: [], assignees: [], holders: [], paths: [], createdAt: at, updatedAt: at, ageDays: 0, idleDays: 0,
  } as unknown as Candidate
  const posts: string[] = []
  const events: string[] = []
  const tracker = {
    name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true }, holder: 'igor:web',
    holderSetBy: async () => undefined, directed: async () => [], findLinking: async () => undefined,
    identity: async () => 'igor-bot', search: async () => [issue], claim: async () => true, commentsSince: async () => [],
    verifyClaim: async () => ({ status: 'held' }), report: async (_: Candidate, text: string) => void posts.push(text),
    release: async () => true, linkage: () => 'Closes #1',
  } as unknown as Tracker
  const trees: TreeProvider = {
    name: 'fake',
    provision: async () => ({
      path: tempDir('igor-spend-tree-'), outbox: tempDir('igor-spend-outbox-'), repo: 'o/r',
      changes: async () => [], release: async () => {},
    }),
  }
  const recording: Promise<void>[] = []
  await serve({ tracker, codeHost: { name: 'github' } as unknown as CodeHost, trees, destination: 'o/state' } as never, role, 'igor-bot', {
    maxCycles: 1, sleep: async () => {}, limit: 3, loreFor: () => '', checkpointMs: 0,
    gate: w.gate, stopped: w.stopped, take: w.take, watchFor: w.watchFor, tend: w.tend, store: w.store,
    onEvent: (e) => {
      events.push(JSON.stringify(e))
      if (e.kind === 'worked' && e.run.execution) recording.push(w.record(e.item, e.run.execution, e.seat))
    },
  })
  await Promise.all(recording)
  return { posts, events }
}
/** Everything Igor wrote or said, and the arguments of every process it started. */
const written = (cycled: Awaited<ReturnType<typeof cycle>>): string =>
  JSON.stringify([...state.files, ...state.rows, said, cycled, calls().map((c) => c.args)])

describe('every model call is made with the chosen seat\'s token', () => {
  // @scenario seat-budget: A call that runs names the seat that paid
  // @scenario seat-budget: Igor never chooses a stored login
  // @scenario task-execution: Only the chosen seat's token is present
  // @scenario task-execution: A lent seat's worker gets the token decrypted at the last read
  it('gives triage and the worker the lent seat\'s token, decrypted once when the files were read', async () => {
    put('bob.yaml', await lent('bob'))
    const w = await wired()
    expect(state.decrypted).toBe(1)
    chmodSync(key, 0)
    await cycle(w)
    expect(spends()).toEqual([['triage', TOKEN], ['worker', TOKEN]])
    for (const { env } of calls().filter((c) => c.kind === 'worker' || c.kind === 'triage')) {
      expect(env['CLAUDE_CODE_OAUTH_TOKEN']).toBe(TOKEN)
      expect(env).not.toHaveProperty('ANTHROPIC_API_KEY')
      expect(env).not.toHaveProperty('IGOR_SEAT_ADAM')
    }
    expect(state.decrypted).toBe(1)
    expect(state.rows.get(EXECUTIONS)?.filter((r) => r['item'] !== undefined).map((r) => r['seat'])).toEqual(['bob'])
  })

  // @scenario seat-budget: A deployment that declares no seats spends nothing
  // @scenario seat-budget: A spend nothing can attribute is refused rather than recorded as a stored login
  // @scenario work-triage: No seat means no credential, not a stored login
  it('makes no call where no seat serves the role, though the host holds logins', async () => {
    const { events } = await cycle(await wired())
    expect(calls()).toEqual([])
    expect(events.join('\n')).toContain('no seat could pay for the triage call')
  })
})

describe('a decrypted token stays in memory and in the worker\'s environment', () => {
  // @scenario seat-budget: A run leaves the token in nothing Igor wrote
  it('is in nothing Igor wrote or passed as an argument', async () => {
    put('bob.yaml', await lent('bob'))
    const done = await cycle(await wired())
    expect(spends()).toContainEqual(['worker', TOKEN])
    expect(state.rows.get(EXECUTIONS)?.length).toBeGreaterThan(0)
    expect(state.files.size).toBeGreaterThan(0)
    expect(written(done)).not.toContain(TOKEN)
  })

  // @scenario seat-budget: A failure that names a seat does not print its token
  it('is in no message of a worker that failed, a call that could not start, or a probe that threw', async () => {
    put('bob.yaml', await lent('bob'))
    writeFileSync(join(bin, 'fail'), '')
    const failed = written(await cycle(await wired()))
    expect(failed).toContain('boom')
    expect(failed).not.toContain(TOKEN)

    // The failure deferred the item. An emptied state branch lets the next cycle work it again.
    state.rows.clear()
    state.files.clear()
    const w = await wired({ probe: () => { throw new Error('spawn failed') } })
    await probe(w)
    expect(probed).toHaveLength(1)
    expect(said.join('\n')).toContain('could not probe seat "bob": spawn failed')
    // The one directory on the path holds no `claude`, so none can start.
    rmSync(join(bin, 'claude'))
    vi.stubEnv('PATH', bin)
    const unstarted = written(await cycle(w))
    expect(unstarted).toContain('ENOENT')
    expect(unstarted).not.toContain(TOKEN)
  })

  // @scenario seat-budget: A failure that names a seat does not print its token
  it('is in no message of a worker that could not be started', async () => {
    put('bob.yaml', await lent('bob'))
    // The fake `claude` deletes itself once it has answered triage, so Igor cannot start the worker.
    writeFileSync(join(bin, 'claude'), readFileSync(join(bin, 'claude'), 'utf8') + `case "$*" in *'/usage'*|'auth status') ;; *) rm '${bin}/claude' ;; esac\n`)
    vi.stubEnv('PATH', `${bin}:/usr/bin:/bin`)
    const unstarted = written(await cycle(await wired()))
    expect(spends()).toEqual([['triage', TOKEN]])
    expect(unstarted).toContain('ENOENT')
    expect(unstarted).toContain('bob')
    expect(unstarted).not.toContain(TOKEN)
  })

  // @scenario seat-budget: A failure that names a seat does not print its token
  it('is not in what Node prints when Igor itself crashes holding the seat', async () => {
    put('bob.yaml', await lent('bob'))
    const src = join(import.meta.dirname, '..', 'src')
    const script = join(tempDir('igor-crash-'), 'crash.ts')
    // Node prints an uncaught error's own properties, so a token that could be seen on a seat would be
    // printed here.
    writeFileSync(script, `
      import { resolveConfig } from '${src}/config.ts'
      import { resolveToken } from '${src}/budget.ts'
      import { CONDITION_DEFAULTS } from '${src}/conditions.ts'
      import { seatReader } from '${src}/lore-read.ts'
      const config = resolveConfig({ destination: '.', seatKey: '${key}' }, '${dir}')
      const log = { rows: async () => [], append: async () => {}, settings: CONDITION_DEFAULTS, role: 'web', now: Date.now }
      const reader = seatReader(config, true, log, () => {})
      reader.read().then(() => {
        const { seats } = reader.budget()
        if (!resolveToken(seats[0]!).startsWith('sk-ant-')) process.exit(0)
        setImmediate(() => { throw Object.assign(new Error('forced'), { seats }) })
      })
    `)
    const { status, stdout, stderr } = spawnSync(join(src, '..', 'node_modules', '.bin', 'tsx'), [script], { encoding: 'utf8' })
    expect(status).toBe(1)
    expect(stderr).toMatch(/forced[\s\S]*id: 'bob'/)
    expect(`${stdout}${stderr}`).not.toContain(TOKEN)
  })
})

// Whether `serve` gives each worker a user is no setting, so the first test asks `wire` for what it
// takes by itself.
describe('a serve whose workers have no user of their own', () => {
  it('decrypts no lent seat, uses and probes none, and opens no condition for one', async () => {
    put('bob.yaml', await lent('bob'))
    put('eve.yaml', await lent('eve', stranger))
    const w = await wired({ workerUsers: 'shipped' })
    expect((await w.gate()).exhausted()).toBe(true)
    await probe(w)
    await w.loreRead()
    await cycle(w)
    expect(state.decrypted).toBe(0)
    expect(probed).toEqual([])
    expect(calls()).toEqual([])
    expect(state.rows.get(EXECUTIONS) ?? []).toEqual([])
    expect(usableSeats(resolveConfig({ destination: '.' }, dir).budget).unused?.map((s) => s.id)).toEqual(['bob', 'eve'])
  })

  it('goes on using a seat that names a variable', async () => {
    put('bob.yaml', await lent('bob'))
    put('adam.yaml', ADAM)
    const w = await wired({ workerUsers: 'shipped' })
    expect(await w.gate()).toMatchObject({ seat: 'adam', token: { tokenEnv: 'IGOR_SEAT_ADAM' } })
    expect(state.decrypted).toBe(0)
  })
})

describe('igor run spends its own token', () => {
  const id = (token: string) => `_run-${fingerprintToken(token)}`

  // @scenario seat-budget: A run spends its own token
  // @scenario seat-budget: `igor run` decrypts no lent seat
  // @scenario seat-budget: The implicit seat's id names nobody
  // @scenario task-execution: `igor run`'s worker gets `IGOR_RUN_TOKEN`
  it('makes every call with it, as a seat named by its hash, and uses no seat file', async () => {
    put('bob.yaml', await lent('bob'))
    put('adam.yaml', ADAM)
    await cycle(await wired({ run: 'alice-token' }))
    expect(spends()).toEqual([['triage', 'alice-token'], ['worker', 'alice-token']])
    const rows = state.rows.get(EXECUTIONS) ?? []
    expect(rows.filter((r) => r['item'] !== undefined).map((r) => r['seat'])).toEqual([id('alice-token')])
    expect(rows.filter((r) => r['kind'] === 'check')).toEqual([])
    expect(id('alice-token')).toMatch(/^_run-[0-9a-f]{64}$/)
    expect(JSON.stringify(rows)).not.toContain('alice')
    expect(state.decrypted).toBe(0)
  })

  // @scenario seat-budget: One developer's reading does not hold back another's run
  // @scenario seat-budget: A spent window still holds back the run's seat
  it('is held by a spent window of its own token, and by none of another\'s', async () => {
    noWindows()
    state.rows.set(CAPACITY, [{
      at: new Date(START - HOUR).toISOString(), seat: id('alice-token'), window: 'week', percentUsed: 100, source: 'stream',
      noSession: true, resetsAt: new Date(START + 72 * HOUR).toISOString(),
    }])
    const alice = await (await wired({ run: 'alice-token' })).gate()
    expect(alice.exhausted()).toBe(true)
    expect(alice.blocked).toBe('spent')
    const bob = await (await wired({ run: 'bob-token' })).gate()
    expect(bob).toMatchObject({ seat: id('bob-token') })
    expect(resolveToken(bob.token!, process.env)).toBe('bob-token')
  })

  // @scenario seat-budget: One developer's refused token does not stop another's run
  it('is stopped by refusals of its own token, and by none of another\'s', async () => {
    state.rows.set(EXECUTIONS, refusalsOf(id('alice-token'), 'alice-token'))
    expect((await (await wired({ run: 'alice-token' })).gate()).condition?.key).toBe(`seat:${id('alice-token')}:credential`)
    expect((await (await wired({ run: 'bob-token' })).gate()).exhausted()).toBe(false)
  })

  // @scenario seat-budget: A role's reserve does not hold back the run's seat
  it('is not held by the role\'s reserve, though nothing has read the seat', async () => {
    noWindows()
    const gate = await (await wired({ run: 'alice-token', role: { ...role, reserve: 0.3 } })).gate()
    expect(gate).toMatchObject({ seat: id('alice-token') })
  })

  // @scenario seat-budget: `igor run` probes no seat
  it('probes no seat, its own or a file\'s, though nothing has read one', async () => {
    put('adam.yaml', ADAM)
    await probe(await wired({
      run: 'alice-token',
      env: { HOME: '/h', STATE_DIRECTORY: tempDir('igor-state-'), IGOR_SEAT_ADAM: 'adam-token', IGOR_RUN_TOKEN: 'alice-token' },
    }))
    expect(probed).toEqual([])
  })
})

describe('a seat this process holds no token for', () => {
  /** A process whose key did not decrypt `bob`, after another process's read cleared the condition. */
  const without = async () => {
    put('bob.yaml', await lent('bob', stranger))
    const w = await wired()
    expect(state.rows.get(EXECUTIONS)?.map((r) => [r['key'], r['met']])).toEqual([['seat:bob:decrypt', true]])
    state.rows.get(EXECUTIONS)!.push({
      at: new Date(START).toISOString(), id: 'other', kind: 'check', key: 'seat:bob:decrypt', role: 'web', met: false,
    })
    state.decrypted = 0
    return w
  }

  // @scenario seat-budget: A process with no token for an eligible seat reads its file first
  it('has its file read again before it is used, and is used where that decrypts it', async () => {
    const w = await without()
    put('bob.yaml', await lent('bob'))
    const gate = await w.gate()
    expect(gate.seat).toBe('bob')
    expect(resolveToken(gate.token!, {})).toBe(TOKEN)
    expect(state.decrypted).toBe(1)
    expect(state.rows.get(EXECUTIONS)).toHaveLength(2)
  })

  // @scenario seat-budget: The file is read again at most once a cycle
  it('is read again once a cycle, and passed over for this process alone where that fails', async () => {
    const w = await without()
    for (let item = 0; item < 3; item++) expect((await w.gate(`github:o/r#${item}`)).exhausted()).toBe(true)
    expect(state.decrypted).toBe(1)
    await w.tend()
    expect((await w.gate()).exhausted()).toBe(true)
    expect(state.decrypted).toBe(2)
    expect(state.rows.get(EXECUTIONS)).toHaveLength(2)
  })

  it('is not read again where another seat would be chosen', async () => {
    const w = await without()
    put('adam.yaml', ADAM)
    put('bob.yaml', `reserve: 0.9\n${await lent('bob', stranger)}`)
    await w.loreRead()
    state.decrypted = 0
    expect((await w.gate()).seat).toBe('adam')
    expect(state.decrypted).toBe(0)
  })
})

describe('a seat whose file Igor cannot use is not probed', () => {
  const tokens = () => probed.map((p) => p.env['CLAUDE_CODE_OAUTH_TOKEN'])

  // @scenario seat-budget: An undecryptable seat is not probed
  // @scenario seat-budget: A malformed seat file's seat is not probed
  it('probes a seat nothing has read, and neither an undecryptable nor a malformed one', async () => {
    put('adam.yaml', ADAM)
    put('bob.yaml', await lent('bob', stranger))
    put('eve.yaml', 'roles: [web]\nreserv: 1\n')
    await probe(await wired())
    expect(tokens()).toEqual(['adam-token'])
  })

  // @scenario seat-budget: A refused seat that no longer decrypts is not probed hourly
  it('makes no hourly probe of a refused seat whose file no longer decrypts', async () => {
    state.rows.set(EXECUTIONS, refusalsOf('bob', TOKEN))
    put('bob.yaml', await lent('bob', stranger))
    const w = await wired()
    await probe(w)
    await clock.pass(2 * HOUR)
    await probe(w)
    expect(probed).toEqual([])
    // Decrypted again, the same refused seat is probed.
    put('bob.yaml', await lent('bob'))
    await w.loreRead()
    await probe(w)
    expect(tokens()).toEqual([TOKEN])
  })

  // @scenario seat-budget: A probe's environment holds no credential but the seat's token and the host's proxy
  it('gives a probe the proxy\'s user info, and no other credential but the token', async () => {
    put('adam.yaml', ADAM)
    const HTTPS_PROXY = 'http://alice:s3cretpass@proxy.internal:3128'
    await probe(await wired({ env: {
      PATH: '/usr/bin', HOME: '/h', STATE_DIRECTORY: tempDir('igor-state-'), HTTPS_PROXY, GH_TOKEN: 'gh', ANTHROPIC_API_KEY: 'sk',
      IGOR_SEAT_ADAM: 'adam-token', IGOR_SEAT_EVE: 'eve-token',
    } }))
    expect(probed[0]?.env).toEqual({ PATH: '/usr/bin', HOME: '/s/h', HTTPS_PROXY, CLAUDE_CODE_OAUTH_TOKEN: 'adam-token' })
  })
})

describe('a process that starts while the seat files change', () => {
  const BROKEN = `${ADAM}reserv: 1\n`

  // Between loading its configuration and reading the log, a process makes several network calls.
  it.each([
    ['does not reopen a condition that a fix has cleared', BROKEN, ADAM, 'adam'],
    ['does not clear a condition that a later fault has opened', ADAM, BROKEN, undefined],
  ])('%s', async (_what, older, newer, seat) => {
    put('adam.yaml', older)
    const loaded = load()
    if (older === BROKEN) await wired()
    put('adam.yaml', newer)
    const other = await wired()
    await wired({ loaded })
    const rows = (state.rows.get(EXECUTIONS) ?? []).map((r) => r['met'])
    expect(rows).toEqual(older === BROKEN ? [true, false] : [true])
    expect((await other.gate()).seat).toBe(seat)
  })
})
