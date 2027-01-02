import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import {
  chooseSeat, EXECUTIONS_PATH, fingerprintToken, renderBudget, roleSharePercent, runsOf, spendOf,
  type ProbeAnswer, type Seat, type SpendRecord,
} from '../src/budget.js'
import { boundsForSeats, CAPACITY_PATH, type Observation } from '../src/capacity.js'
import { CONDITION_DEFAULTS, conditionOf } from '../src/conditions.js'
import type { ArrivedEvent, WorkerOutput } from '../src/execute.js'
import {
  checkAncestors, claudeProbe, makeProbeDirs, nextProbeAt, PROBE_BACKOFF_MS, PROBE_INTERVAL_MS, PROBE_PROMPT, PROBE_TIMEOUT_MS, probeArgs,
  probeDecision, probesDir, probeSeat, removeProbeDirs, SEAT_PROBE, stateDir, sweepProbeDirs,
  type DirectoryFs, type ProbeDeps, type ProbeInput, type ProbeRun, type ProbeSubject,
} from '../src/seat-probe.js'
import { parseSeatFile } from '../src/seat-file.js'
import { TRIAGE_MODEL } from '../src/triage.js'
import { tempDir } from './tmp.js'

const NOW = Date.parse('2026-09-27T10:00:00.000Z')
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const iso = (ms: number): string => new Date(ms).toISOString()
const ago = (ms: number): string => iso(NOW - ms)

const fleet: Seat = { id: 'fleet', reserve: 0.5, roles: ['web'], tokenEnv: 'FLEET_TOKEN' }
const KEY = 'seat:fleet:credential'
const TOKEN = 'the-fleet-token'
const HASH = fingerprintToken(TOKEN)

/** A `stream` row of one window, taken `takenAgo` before now. It resets two hours after now for the
 *  session and 72 for the week, unless `over` gives another reset. */
const read = (window: 'session' | 'week', percentUsed: number, over: Partial<Observation> = {}, takenAgo = 10 * MINUTE): Observation => ({
  at: ago(takenAgo), seat: 'fleet', window, percentUsed, source: 'stream',
  resetsAt: iso(NOW + (window === 'session' ? 2 * HOUR : 72 * HOUR)), ...over,
})
/** An unexpired `stream` reading of both windows, well below any line. */
const bothRead = [read('session', 10), read('week', 10)]

const probed = (msAgo: number, answer: ProbeAnswer = 'event', over: Partial<SpendRecord> = {}): SpendRecord => ({
  at: ago(msAgo), kind: 'seat-probe', seat: 'fleet', costUsd: 0.0007, answer, ...over,
})

const subject = (over: Partial<ProbeSubject> = {}): ProbeSubject => ({
  seat: fleet, hasToken: true, held: false, credentialOpen: false, running: false, ...over,
})
const decide = (over: Partial<ProbeSubject>, observations: Observation[], rows: SpendRecord[] = [], now = NOW) =>
  probeDecision(subject(over), observations, rows, now)
const isProbed = (d: ReturnType<typeof decide>): boolean => d.due !== undefined && d.heldOff === undefined

describe('which seats are due a probe', () => {
  // @scenario seat-budget: A reserved seat with no reading is probed
  it('probes a seat nothing has read', () => {
    expect(decide({}, [])).toEqual({ due: 'unread' })
  })

  // @scenario seat-budget: A seat with an unexpired reading of every window is not probed
  it('leaves alone a seat with an unexpired reading of both windows, below its lines', () => {
    expect(decide({}, bothRead)).toEqual({})
  })

  // @scenario seat-budget: An idle seat is read again once its reading expires
  it('probes a seat whose session reading has passed its reset', () => {
    const expired = read('session', 10, { resetsAt: ago(MINUTE) }, 3 * HOUR)
    expect(decide({}, [expired, read('week', 10)])).toEqual({ due: 'unread' })
  })

  it('does not count a refusal from an envelope as a reading of the window', () => {
    // Only a `stream` row reads the window. A `limit` row says it was refused, which a probe
    // would then confirm or correct.
    const refusal: Observation = { ...read('session', 100), source: 'limit' }
    expect(decide({}, [refusal, read('week', 10)]).due).toBe('unread')
  })

  // @scenario seat-budget: A five-hour window with no readable figure is still a window
  it('probes a seat whose event showed a five-hour window with no figure, and so no session reading', () => {
    // The event wrote a week row that says the seat has a session window. No session row came
    // of it, so the session is unread.
    const weekOnly = read('week', 10, { noSession: false })
    expect(decide({}, [weekOnly])).toEqual({ due: 'unread' })
  })

  it('asks for no session reading of a seat that has no session window', () => {
    const weekOnly = read('week', 10, { noSession: true })
    expect(decide({}, [weekOnly])).toEqual({})
  })

  // @scenario seat-budget: A refused seat is probed hourly
  // @scenario seat-budget: A seat at its line is probed hourly
  // @scenario seat-budget: A seat whose role is at its ceiling is probed hourly
  it('probes a seat a reading holds, once an hour has passed since its last probe', () => {
    expect(decide({ held: true }, bothRead, [probed(HOUR)])).toEqual({ due: 'held' })
    expect(decide({ held: true }, bothRead, [probed(HOUR - MINUTE)])).toEqual({ due: 'held', heldOff: 'hour' })
  })

  // @scenario seat-budget: A seat with an open credential condition is probed hourly
  it('probes a seat whose credential condition is open once an hour, whatever its readings and its last probe showed', () => {
    const open = { credentialOpen: true }
    expect(decide(open, bothRead, [probed(40 * MINUTE)])).toEqual({ due: 'credential', heldOff: 'hour' })
    expect(decide(open, bothRead, [probed(HOUR, 'none')])).toEqual({ due: 'credential' })
  })
})

describe('what holds a due probe off', () => {
  it('never probes a seat whose token is not available', () => {
    expect(decide({ hasToken: false }, [])).toEqual({ due: 'unread', heldOff: 'token' })
  })

  // @scenario seat-budget: Probes are rate-limited
  // @scenario seat-budget: Another Igor's probe counts toward the hour
  // @scenario seat-budget: A restart keeps the probe limits
  it('waits an hour from the newest probe any Igor recorded', () => {
    // The row is all there is: nothing says which Igor wrote it, or whether it has restarted.
    expect(decide({}, [], [probed(59 * MINUTE)])).toEqual({ due: 'unread', heldOff: 'hour' })
    expect(decide({}, [], [probed(3 * HOUR), probed(59 * MINUTE)]).heldOff).toBe('hour')
    expect(isProbed(decide({}, [], [probed(HOUR)]))).toBe(true)
  })

  // @scenario seat-budget: The hourly limit only delays a probe
  it('makes a probe the hourly limit held off as soon as the hour is up', () => {
    // The session's reading expired at its reset, 40 minutes after the last probe.
    const expired = read('session', 10, { resetsAt: ago(0) }, 3 * HOUR)
    const rows = [probed(40 * MINUTE)]
    expect(decide({}, [expired, read('week', 10)], rows).heldOff).toBe('hour')
    expect(isProbed(decide({}, [expired, read('week', 10)], rows, NOW + 20 * MINUTE))).toBe(true)
  })

  // @scenario seat-budget: No event, no observation, no loop
  it('waits five hours after a probe that showed nothing', () => {
    expect(decide({}, [], [probed(2 * HOUR, 'none')])).toEqual({ due: 'unread', heldOff: 'backoff' })
    // A row that states no answer says nothing was shown.
    expect(decide({}, [], [{ at: ago(2 * HOUR), kind: 'seat-probe', seat: 'fleet', costUsd: 0 }]).heldOff).toBe('backoff')
    expect(decide({}, [], [probed(2 * HOUR, 'none', { notSpawned: true })]).heldOff).toBe('backoff')
    expect(isProbed(decide({}, [], [probed(PROBE_BACKOFF_MS, 'none')]))).toBe(true)
  })

  // @scenario seat-budget: Another Igor tells a refused probe from one that failed
  // @scenario seat-budget: A probe refused for its credential is followed by another after an hour
  // @scenario seat-budget: A refused probe leaves the window shut
  it('waits only the hour after a probe refused for a usage limit or for its credential', () => {
    expect(isProbed(decide({}, [], [probed(2 * HOUR, 'limit')]))).toBe(true)
    expect(isProbed(decide({}, [], [probed(2 * HOUR, 'auth')]))).toBe(true)
    expect(isProbed(decide({ held: true }, bothRead, [probed(HOUR, 'limit')]))).toBe(true)
  })

  it('does not back off a seat whose credential condition is open', () => {
    expect(isProbed(decide({ credentialOpen: true }, bothRead, [probed(2 * HOUR, 'none')]))).toBe(true)
  })

  // @scenario seat-budget: A probe still running is not doubled
  it('starts no second probe of a seat while one this process started is running', () => {
    expect(decide({ running: true }, [])).toEqual({ due: 'unread', heldOff: 'running' })
  })

  it('counts another seat\'s probes toward nothing', () => {
    expect(isProbed(decide({}, [], [probed(MINUTE, 'none', { seat: 'spare' })]))).toBe(true)
  })

  // @scenario seat-budget: A seat spending extra usage is not probed
  it('does not probe a seat whose unexpired reading reports extra usage, until the window it names resets', () => {
    // The event named the week. The session row of the same event has expired, so the session is unread.
    const session = read('session', 100, { isUsingOverage: true, resetsAt: ago(MINUTE) })
    const week = read('week', 100, { isUsingOverage: true, named: true, status: 'rejected' })
    expect(decide({}, [session, week])).toEqual({ due: 'unread', heldOff: 'overage' })
    // Once the week it named has reset, nothing holds the probe off.
    const reset = { ...week, resetsAt: ago(MINUTE) }
    expect(isProbed(decide({}, [session, reset]))).toBe(true)
    // A session row that carries the flag does not hold the seat once the named week has reset.
    const standing = { ...session, resetsAt: iso(NOW + HOUR) }
    expect(decide({ held: true }, [standing, reset]).heldOff).toBeUndefined()
  })

  it('keeps the hold when a later refusal read from an envelope lands on the named window', () => {
    const week = read('week', 100, { isUsingOverage: true, named: true, status: 'rejected' })
    const refusal: Observation = { at: ago(MINUTE), seat: 'fleet', window: 'week', percentUsed: 100, source: 'limit' }
    expect(decide({ held: true }, [read('session', 100, { isUsingOverage: true }), week, refusal]).heldOff).toBe('overage')
  })

  // @scenario seat-budget: Extra usage that names neither window holds probes off until the later reset
  it('holds a seat until the later reset where the event named neither window', () => {
    const session = read('session', 50, { isUsingOverage: true, resetsAt: ago(MINUTE) })
    const week = read('week', 50, { isUsingOverage: true })
    expect(decide({}, [session, week]).heldOff).toBe('overage')
    expect(isProbed(decide({}, [session, { ...week, resetsAt: ago(MINUTE) }]))).toBe(true)
  })

  it('says when the hourly limit next lets a seat be probed', () => {
    expect(nextProbeAt([], 'fleet', NOW)).toBe(NOW)
    expect(nextProbeAt([probed(40 * MINUTE)], 'fleet', NOW)).toBe(NOW + 20 * MINUTE)
    expect(nextProbeAt([probed(3 * HOUR)], 'fleet', NOW)).toBe(NOW)
    // A row whose time cannot be read is left out of the hour. `probeDecision` errs the other way
    // and counts such a row as just written.
    expect(nextProbeAt([{ ...probed(0), at: 'never' }, probed(40 * MINUTE)], 'fleet', NOW)).toBe(NOW + 20 * MINUTE)
  })
})

describe('the probe\'s intervals are fixed in code', () => {
  it('is an hour between probes and five after one that showed nothing', () => {
    expect(PROBE_INTERVAL_MS).toBe(HOUR)
    expect(PROBE_BACKOFF_MS).toBe(5 * HOUR)
  })

  // @scenario seat-budget: The seat probe's intervals are not configuration
  it('refuses a seat that declares an interval, as it does any unknown key', () => {
    const text = 'roles: []\ntoken_env: IGOR_SEAT_FLEET\nprobe_interval_minutes: 30\n'
    expect(parseSeatFile('fleet.yaml', text, [], 'org')).toMatchObject({ refusal: expect.stringContaining('probe_interval_minutes') })
  })
})

/** The event a probe's stream carries, in the shape the provider sends. */
const event = (over: Record<string, unknown> = {}) => ({
  type: 'rate_limit_event',
  rate_limit_info: {
    status: 'allowed',
    resetsAt: (NOW + 72 * HOUR) / 1000,
    rateLimitType: 'seven_day',
    utilization: 0.4,
    isUsingOverage: false,
    unifiedWindows: {
      five_hour: { utilization: 0.07, resetsAt: (NOW + 2 * HOUR) / 1000 },
      seven_day: { utilization: 0.4, resetsAt: (NOW + 72 * HOUR) / 1000 },
    },
    ...over,
  },
})
const OK: WorkerOutput = { result: 'ok', total_cost_usd: 0.00072, is_error: false }
const LIMIT: WorkerOutput = { is_error: true, api_error_status: 429, result: 'Claude AI usage limit reached' }
const UNAUTHORIZED: WorkerOutput = { is_error: true, api_error_status: 401, result: 'Invalid bearer token' }

/** Probes `fleet` with a call that returns `run`, and collects what was written and said. */
async function probing(run: ProbeRun, over: Partial<ProbeDeps> = {}, log: SpendRecord[] = []) {
  const written: { path: string; row: Record<string, unknown> }[] = []
  const warned: string[] = []
  const inputs: ProbeInput[] = []
  const removed: string[] = []
  const answer = await probeSeat(fleet, {
    destination: 'o/state',
    role: 'web',
    state: '/var/lib/igor',
    settings: CONDITION_DEFAULTS,
    run: async (input) => {
      inputs.push(input)
      return run
    },
    write: async (_repo, path, row) => {
      written.push({ path, row })
    },
    rows: async () => [...log, ...written.filter((w) => w.path === EXECUTIONS_PATH).map((w) => ({ at: iso(NOW), ...w.row }) as SpendRecord)],
    warn: (line) => warned.push(line),
    now: () => NOW,
    env: { PATH: '/usr/bin', HOME: '/home/igor', FLEET_TOKEN: TOKEN, GH_TOKEN: 'ghp_x', ANTHROPIC_API_KEY: 'sk-other' },
    dirs: {
      make: async () => ({ cwd: '/var/lib/igor/probes/web/1-2-cwd', home: '/var/lib/igor/probes/web/1-2-home' }),
      remove: async (d) => {
        removed.push(d.cwd, d.home)
      },
      check: async () => undefined,
    },
    ...over,
  })
  const of = (path: string) => written.filter((w) => w.path === path).map((w) => w.row)
  return { answer, executions: of(EXECUTIONS_PATH), observations: of(CAPACITY_PATH), warned, inputs, removed }
}
const arrived = (e: unknown = event()): ArrivedEvent => ({ event: e as ArrivedEvent['event'], at: iso(NOW) })

describe('a seat probe is one minimal call on the seat\'s token alone', () => {
  // @scenario seat-budget: A probe is minimal
  // @scenario seat-budget: A probe reads the stream
  it('asks the cheapest model a trivial prompt, with no tools, and reads the stream', async () => {
    const { inputs } = await probing({ last: arrived(), envelope: OK })
    expect(inputs[0]?.model).toBe(TRIAGE_MODEL)
    const args = probeArgs(TRIAGE_MODEL)
    expect(args.slice(0, 4)).toEqual(['-p', PROBE_PROMPT, '--model', TRIAGE_MODEL])
    expect(args.join(' ')).toContain('--output-format stream-json --verbose')
    expect(args[args.indexOf('--tools') + 1]).toBe('')
    expect(args[args.indexOf('--setting-sources') + 1]).toBe('user')
    expect(args).toContain('--strict-mcp-config')
  })

  // @scenario seat-budget: A probe loads no project's settings
  // @scenario seat-budget: A probe never runs on a person's machine
  // The call is made by this process with the token it holds, and needs nothing of any home.
  it('runs from its own empty directory with its own empty HOME, holding the seat\'s token and no other credential', async () => {
    const { inputs, removed } = await probing({ last: arrived(), envelope: OK })
    expect(inputs[0]?.cwd).toBe('/var/lib/igor/probes/web/1-2-cwd')
    expect(inputs[0]?.env).toEqual({ PATH: '/usr/bin', HOME: '/var/lib/igor/probes/web/1-2-home', CLAUDE_CODE_OAUTH_TOKEN: TOKEN })
    expect(removed).toEqual(['/var/lib/igor/probes/web/1-2-cwd', '/var/lib/igor/probes/web/1-2-home'])
  })

  it('refuses to probe a lent seat it holds no token for, rather than use the host\'s own login', async () => {
    const run = probeSeat({ id: 'lent', reserve: 0, roles: ['web'], encryptedToken: 'CIPHERTEXT' }, {
      destination: 'o/state', role: 'web', state: '/s', settings: CONDITION_DEFAULTS,
      run: async () => ({}), write: async () => {}, rows: async () => [], warn: () => {}, env: { ANTHROPIC_API_KEY: 'sk' },
      dirs: { make: async () => ({ cwd: '/s/a', home: '/s/b' }), remove: async () => {}, check: async () => undefined },
    })
    await expect(run).rejects.toThrow(/nothing has decrypted it/)
  })
})

describe('the probe\'s call is read from its stream', () => {
  /** A stand-in for the CLI: a script that prints what it was given and then the lines of a stream. */
  const standIn = (lines: string[], tail = ''): string => {
    const dir = tempDir('igor-probe-cli-')
    const path = join(dir, 'cli.sh')
    const body = lines.map((l) => `printf '%s\\n' '${l}'`).join('\n')
    writeFileSync(path, `#!/bin/sh\nprintf '%s\\n' "$(pwd -P)" > "$OUT/cwd"\nenv > "$OUT/env"\nprintf '%s\\n' "$@" > "$OUT/args"\n${body}\n${tail}\n`, { mode: 0o755 })
    return path
  }
  const stream = [
    JSON.stringify({ type: 'system', subtype: 'init' }),
    'not json',
    JSON.stringify(event()),
    'null',
    JSON.stringify({ type: 'result', is_error: false, total_cost_usd: 0.00072, result: 'ok' }),
  ]

  // @scenario seat-budget: A probe reads the stream
  it('keeps the last rate-limit event and the result, and passes the call only what it was given', async () => {
    const out = tempDir('igor-probe-out-')
    const cwd = realpathSync(tempDir('igor-probe-cwd-'))
    const run = await claudeProbe(standIn(stream))({ cwd, env: { PATH: '/usr/bin:/bin', HOME: '/nowhere', OUT: out }, model: 'the-model' })
    expect(run.last?.event).toEqual(event())
    expect(Number.isNaN(Date.parse(run.last?.at ?? ''))).toBe(false)
    expect(run.envelope).toMatchObject({ is_error: false, total_cost_usd: 0.00072 })
    expect(readFileSync(join(out, 'cwd'), 'utf8').trim()).toBe(cwd)
    expect(readFileSync(join(out, 'args'), 'utf8').split('\n').slice(0, 4)).toEqual(['-p', PROBE_PROMPT, '--model', 'the-model'])
    // Nothing of this process's environment reaches the call.
    const names = readFileSync(join(out, 'env'), 'utf8').split('\n').map((l) => l.split('=')[0]).filter((n) => n !== '' && n !== 'PWD' && n !== 'SHLVL' && n !== '_' && n !== 'OLDPWD')
    expect(names.sort()).toEqual(['HOME', 'OUT', 'PATH'])
  })

  it('reads a last line that ends with no newline', async () => {
    const dir = tempDir('igor-probe-cli-')
    const path = join(dir, 'cli.sh')
    writeFileSync(path, `#!/bin/sh\nprintf '%s' '${JSON.stringify({ type: 'result', is_error: true, api_error_status: 401 })}'\n`, { mode: 0o755 })
    const run = await claudeProbe(path)({ cwd: dir, env: { PATH: '/usr/bin:/bin' }, model: 'm' })
    expect(run.envelope).toMatchObject({ api_error_status: 401 })
  })

  it('returns what it had from a call that cannot be started, and from one killed at its time limit', async () => {
    const cwd = tempDir('igor-probe-cwd-')
    expect(await claudeProbe(join(cwd, 'missing'))({ cwd, env: {}, model: 'm' })).toEqual({})
    const out = tempDir('igor-probe-out-')
    const hung = await claudeProbe(standIn([JSON.stringify(event())], 'sleep 30'), 300)({ cwd, env: { PATH: '/usr/bin:/bin', OUT: out }, model: 'm' })
    expect(hung.last?.event).toEqual(event())
    expect(hung.envelope).toBeUndefined()
  })
})

describe('a seat probe records what its answer shows', () => {
  // @scenario seat-budget: A probe's cost is recorded
  it('records an event as stream rows of the seat, and the probe as spend on the seat', async () => {
    const { answer, executions, observations } = await probing({ last: arrived(), envelope: OK })
    expect(answer).toBe('event')
    expect(executions).toEqual([{ kind: SEAT_PROBE, seat: 'fleet', costUsd: 0.0007, answer: 'event' }])
    expect(observations.map((o) => [o['window'], o['percentUsed'], o['source'], o['at']])).toEqual([
      ['session', 7, 'stream', iso(NOW)],
      ['week', 40, 'stream', iso(NOW)],
    ])
    expect(observations.every((o) => o['probe'] === true)).toBe(true)
  })

  // @scenario seat-budget: A probe refused for a usage limit shuts the window
  it('records a usage-limit refusal with no event from the envelope, as a refusal of the seat', async () => {
    const { answer, executions, observations } = await probing({ envelope: LIMIT })
    expect(answer).toBe('limit')
    expect(executions).toEqual([{ kind: SEAT_PROBE, seat: 'fleet', costUsd: 0, answer: 'limit' }])
    expect(observations).toEqual([{ at: iso(NOW), seat: 'fleet', window: 'session', percentUsed: 100, source: 'limit', probe: true }])
    // The seat is then shut, and the next probe waits the hour and not five.
    const refusal = observations[0] as unknown as Observation
    const choice = chooseSeat({ seats: [fleet], faults: [] }, [{ seat: fleet, unmeasured: true, error: 'no window' }], [],
      { name: 'web' }, boundsForSeats([refusal, read('week', 10)], [], [fleet], iso(NOW)), [], iso(NOW))
    expect(choice.considered[0]).toMatchObject({ verdict: 'spent' })
  })

  it('keeps the reset a refusal\'s envelope names', async () => {
    const resets = Math.floor((NOW + 3 * HOUR) / 1000)
    const { observations } = await probing({ envelope: { ...LIMIT, result: `Claude AI usage limit reached|${resets}` } })
    expect(observations).toMatchObject([{ window: 'session', percentUsed: 100, source: 'limit', resetsAt: iso(resets * 1000) }])
  })

  // @scenario seat-budget: A probe refused for a usage limit shuts the window
  it('records the refusal from the envelope where the event\'s own rows do not record it', async () => {
    // The event names a window that is neither the session nor the week, and reads both low.
    const other = event({ status: 'rejected', rateLimitType: 'seven_day_opus' })
    const both = await probing({ last: arrived(other), envelope: LIMIT }, {}, [
      { at: ago(50 * MINUTE), item: 'o/r#1', role: 'web', seat: 'fleet', cures: [KEY], tokenFingerprint: HASH },
    ])
    expect(both.answer).toBe('limit')
    expect(both.observations.map((o) => [o['window'], o['percentUsed'], o['source']])).toEqual([
      ['session', 100, 'limit'],
      ['session', 7, 'stream'],
      ['week', 40, 'stream'],
    ])
    // The event shows the credential was accepted, so a `check` row sets the count of refusals back to zero.
    expect(both.executions.map((r) => [r['kind'], r['met']])).toEqual([[SEAT_PROBE, undefined], ['check', false]])
    // Where the refusal's row cannot be written, nothing else of the probe's reading is.
    const lost: string[] = []
    const failing = probing({ last: arrived(other), envelope: LIMIT }, {
      write: async (_repo, path, row) => {
        if (row['source'] === 'limit') throw new Error('no state branch')
        lost.push(path)
      },
    })
    await expect(failing).rejects.toThrow('no state branch')
    expect(lost).toEqual([EXECUTIONS_PATH])
    // The event reads no window at all.
    const bare = { type: 'rate_limit_event', rate_limit_info: { status: 'rejected', rateLimitType: 'five_hour' } }
    const none = await probing({ last: arrived(bare), envelope: LIMIT })
    expect(none.answer).toBe('limit')
    expect(none.observations.map((o) => [o['window'], o['percentUsed'], o['source']])).toEqual([['session', 100, 'limit']])
  })

  it('counts an event that reads neither window as no event', async () => {
    const bare = { type: 'rate_limit_event', rate_limit_info: { status: 'allowed', rateLimitType: 'seven_day_opus', utilization: 0.2 } }
    const { answer, executions, observations } = await probing({ last: arrived(bare), envelope: OK }, {}, [
      { at: ago(50 * MINUTE), item: 'o/r#1', role: 'web', seat: 'fleet', cures: [KEY], tokenFingerprint: HASH },
    ])
    expect(answer).toBe('none')
    expect(observations).toEqual([])
    expect(executions.map((r) => r['kind'])).toEqual([SEAT_PROBE])
  })

  it('records a 401 as a refused credential and no reading, even where an event arrived', async () => {
    const { answer, executions, observations } = await probing({ last: arrived(), envelope: UNAUTHORIZED })
    expect(answer).toBe('auth')
    expect(observations).toEqual([])
    expect(executions.at(-1)).toEqual({ kind: 'check', key: KEY, met: true, discriminator: HASH })
  })

  it('reads a 401 as a refused credential only on a call that ended in error', async () => {
    const { answer, executions } = await probing({ envelope: { ...OK, api_error_status: 401 } })
    expect(answer).toBe('none')
    expect(executions.map((r) => r['kind'])).toEqual([SEAT_PROBE])
  })

  it('records a rejected event of a probe that errored as the refusal, once', async () => {
    const rejected = event({ status: 'rejected', utilization: 1 })
    const { answer, observations } = await probing({ last: arrived(rejected), envelope: LIMIT })
    expect(answer).toBe('event')
    expect(observations.map((o) => [o['window'], o['percentUsed'], o['source']])).toEqual([
      ['week', 100, 'stream'],
      ['session', 7, 'stream'],
    ])
  })

  // @scenario seat-budget: A probe the provider refuses for its credential counts toward the condition
  it('records an authentication failure as a check that found the credential refused, and no observation', async () => {
    const { answer, executions, observations } = await probing({ envelope: UNAUTHORIZED })
    expect(answer).toBe('auth')
    expect(observations).toEqual([])
    expect(executions).toEqual([
      { kind: SEAT_PROBE, seat: 'fleet', costUsd: 0, answer: 'auth' },
      { kind: 'check', key: KEY, met: true, discriminator: HASH },
    ])
  })

  it('records nothing but the spend row for a probe that showed nothing, whether or not it reported a result', async () => {
    for (const run of [{}, { envelope: { is_error: true, result: 'the model is overloaded' } }, { envelope: OK }]) {
      const { answer, executions, observations } = await probing(run)
      expect(answer).toBe('none')
      expect(observations).toEqual([])
      expect(executions.map((r) => r['answer'])).toEqual(['none'])
    }
  })

  // @scenario seat-budget: A probe that hangs is ended and recorded as one with no event
  it('ends a probe that prints nothing at its time limit, and records it as one that showed nothing', async () => {
    expect(PROBE_TIMEOUT_MS).toBe(2 * 60_000)
    const dir = tempDir('igor-probe-hang-')
    const path = join(dir, 'cli.sh')
    writeFileSync(path, '#!/bin/sh\nsleep 30\n', { mode: 0o755 })
    const started = Date.now()
    const run = await claudeProbe(path, 300)({ cwd: dir, env: { PATH: '/usr/bin:/bin' }, model: 'm' })
    expect(Date.now() - started).toBeLessThan(10_000)
    expect(run).toEqual({})
    const { answer, executions, observations } = await probing(run)
    expect(answer).toBe('none')
    expect(observations).toEqual([])
    expect(executions.map((r) => [r['answer'], r['costUsd']])).toEqual([['none', 0]])
  })

  // @scenario stuck-conditions: A seat probe of a stopped seat holds nothing
  // It writes no row of kind `probe`, so it takes no probe item of the stopped seat.
  it('appends no probe row, whatever its answer', async () => {
    for (const run of [{ last: arrived(), envelope: OK }, { envelope: UNAUTHORIZED }, {}]) {
      const { executions } = await probing(run)
      expect(executions.some((r) => r['kind'] === 'probe')).toBe(false)
    }
  })
})

describe('a seat probe not spawned is recorded as one that errored', () => {
  // @scenario seat-budget: A probe the directory check refuses is recorded, and waits
  // @scenario seat-budget: A settings file above the probe stops it
  it('spawns nothing where a directory above the probe fails its check, names it, and records the attempt', async () => {
    const failed = '/home/igor holds .claude'
    const { answer, executions, observations, warned, inputs, removed } = await probing(
      { last: arrived(), envelope: OK },
      { dirs: { make: async () => ({ cwd: '/c', home: '/h' }), remove: async (d) => void removed_.push(d.cwd), check: async () => failed } },
    )
    expect(answer).toBe('none')
    expect(inputs).toEqual([])
    expect(observations).toEqual([])
    expect(executions).toEqual([{ kind: SEAT_PROBE, seat: 'fleet', costUsd: 0, answer: 'none', notSpawned: true }])
    expect(warned).toEqual([`seat "fleet" was not probed: ${failed}`])
    expect(removed).toEqual([])
    expect(removed_).toEqual(['/c'])
    // The row holds the next attempt off as any probe that showed nothing does.
    const row = { at: iso(NOW), ...executions[0] } as SpendRecord
    expect(probeDecision(subject(), [], [row], NOW + 2 * HOUR).heldOff).toBe('backoff')
  })
  const removed_: string[] = []

  // @scenario seat-budget: Directories that cannot be made stop the probe
  // @scenario seat-budget: A directory that could not be created is named
  it('spawns nothing where its directories cannot be made, and names the path and the error', async () => {
    const full = Object.assign(new Error("ENOSPC: no space left on device, mkdtemp '/var/lib/igor/probes/web/1-2-XXXXXX'"), {
      path: '/var/lib/igor/probes/web/1-2-XXXXXX',
    })
    const { answer, executions, warned, inputs } = await probing({}, {
      dirs: { make: async () => { throw full }, remove: async () => {}, check: async () => undefined },
    })
    expect(answer).toBe('none')
    expect(inputs).toEqual([])
    expect(executions).toEqual([{ kind: SEAT_PROBE, seat: 'fleet', costUsd: 0, answer: 'none', notSpawned: true }])
    expect(warned[0]).toContain('/var/lib/igor/probes/web/1-2-XXXXXX')
    expect(warned[0]).toContain('no space left on device')
  })
})

describe('a seat probe\'s cost is the seat\'s spend and no role\'s', () => {
  const runs: SpendRecord[] = [
    { at: ago(HOUR), seat: 'fleet', role: 'web', costUsd: 5 },
    { at: ago(HOUR), seat: 'fleet', role: 'docs', costUsd: 5 },
  ]
  const probe = probed(MINUTE, 'event', { costUsd: 3 })

  // @scenario seat-budget: A probe leaves every role's share as it was
  it('changes no role\'s share of the seat', () => {
    expect(roleSharePercent(runsOf([...runs, probe]), 'fleet', 'web', 50)).toBe(25)
    expect(runsOf([...runs, probe])).toEqual(runs)
  })

  it('is counted in what Igors spent on the seat, which reporting and capacity read', () => {
    expect(spendOf([...runs, probe, { at: ago(0), kind: 'check', key: KEY, met: true }])).toEqual([...runs, probe])
    const week = read('week', 50, {}, 0)
    const bound = boundsForSeats([week], spendOf([...runs, probe]), [fleet], iso(NOW)).get('fleet')?.week
    expect(bound?.capacity?.spentUsd).toBe(13)
  })
})

describe('igor budget tells a probed seat from one nothing has read', () => {
  const unread = [{ seat: fleet, unmeasured: true as const, error: 'no subscription window' }]
  const report = (observations: Observation[], rows: SpendRecord[]) =>
    renderBudget(unread, boundsForSeats(observations, spendOf(rows), [fleet], iso(NOW)), observations, [], iso(NOW), rows)

  it('marks a figure a seat probe read as such, and one a worker run read as a rate-limit event', () => {
    const fromProbe = report([read('session', 10, { probe: true }), read('week', 10)], [probed(10 * MINUTE)])
    expect(fromProbe).toMatch(/fleet\s+session.*10% used at .* \(seat probe\)/)
    expect(fromProbe).toMatch(/fleet\s+week.*10% used at .* \(rate-limit event\)/)
  })

  it('says that a seat was probed and returned no reading', () => {
    const text = report([], [probed(3 * HOUR), probed(10 * MINUTE, 'none')])
    expect(text).toContain(`a seat probe of "fleet" at ${ago(10 * MINUTE)} returned no reading`)
  })

  it('says that a probe was not started and that the log names the cause', () => {
    const text = report([], [probed(10 * MINUTE, 'none', { notSpawned: true, costUsd: 0 })])
    expect(text).toContain(`a seat probe of "fleet" at ${ago(10 * MINUTE)} was not started; Igor's log at that time names the cause`)
  })

  it('says nothing of a probe once a later one read the seat, or of a seat never probed', () => {
    expect(report([], [probed(3 * HOUR, 'none'), probed(10 * MINUTE)])).not.toContain('a seat probe of')
    expect(report([], [])).not.toContain('a seat probe of')
    expect(report([], [probed(10 * MINUTE, 'none', { seat: 'spare' })])).not.toContain('a seat probe of')
  })
})

describe('a seat probe and the seat\'s credential condition', () => {
  const refusedRun = (minutesAgo: number): SpendRecord =>
    ({ id: `r${minutesAgo}`, at: ago(minutesAgo * MINUTE), item: 'o/r#1', role: 'web', seat: 'fleet', cures: [KEY], tokenFingerprint: HASH })
  const refusedProbe = (minutesAgo: number): SpendRecord[] => [
    probed(minutesAgo * MINUTE, 'auth', { costUsd: 0 }),
    { id: `c${minutesAgo}`, at: ago(minutesAgo * MINUTE), kind: 'check', key: KEY, met: true, discriminator: HASH },
  ]
  const accepted = (minutesAgo: number): SpendRecord =>
    ({ id: `a${minutesAgo}`, at: ago(minutesAgo * MINUTE), kind: 'check', key: KEY, met: false, discriminator: HASH })
  const condition = (rows: SpendRecord[]) => conditionOf(rows, KEY, CONDITION_DEFAULTS, NOW, HASH)

  // @scenario stuck-conditions: A seat probe's refusal counts as a refused run
  // @scenario stuck-conditions: Refusals of runs and seat probes are reported as one count
  it('counts a probe\'s refusal as one occurrence, and enough of them open the condition', () => {
    expect(condition(refusedProbe(30))).toMatchObject({ state: 'counting', count: 1 })
    const opened = condition([refusedRun(50), refusedRun(40), ...refusedProbe(30)])
    expect(opened).toMatchObject({ count: 3 })
    expect(opened?.state).not.toBe('counting')
  })

  // @scenario seat-budget: A probe's spend row counts toward no condition
  it('counts the probe\'s spend row toward nothing', () => {
    const rows = [refusedRun(50), refusedRun(40)]
    for (const answer of ['event', 'limit', 'auth', 'none'] as const) {
      expect(condition([...rows, probed(30 * MINUTE, answer)])).toEqual(condition(rows))
    }
    const open = [...rows, refusedRun(30)]
    expect(condition([...open, probed(20 * MINUTE, 'event')])).toEqual(condition(open))
  })

  // @scenario stuck-conditions: A refusal while the condition stops the seat counts as nothing
  // @scenario stuck-conditions: A refusal that does not count leaves the report as it was
  it('counts a probe\'s refusal as nothing while the condition stops the seat', () => {
    const open = [refusedRun(50), refusedRun(40), refusedRun(30)]
    expect(condition([...open, ...refusedProbe(5)])).toEqual(condition(open))
  })

  // @scenario stuck-conditions: A seat probe that gets an event clears the condition
  // @scenario seat-budget: A probe that gets an event is recorded as a clearing check
  it('writes a check that clears the open condition when a probe gets an event, with its reading', async () => {
    const open = [refusedRun(50), refusedRun(40), refusedRun(30)]
    const { executions, observations } = await probing({ last: arrived(), envelope: OK }, {}, open)
    expect(executions.at(-1)).toEqual({ kind: 'check', key: KEY, met: false, discriminator: HASH })
    expect(observations).toHaveLength(2)
    expect(condition([...open, accepted(0)])).toBeUndefined()
  })

  // @scenario seat-budget: A probe that gets an event before the condition opens is recorded as a check
  // @scenario stuck-conditions: Refusals with a successful probe between them do not add up
  it('sets the count back to zero when a probe gets an event before the condition opens', async () => {
    const two = [refusedRun(50), refusedRun(40)]
    const { executions } = await probing({ last: arrived(), envelope: OK }, {}, two)
    expect(executions.at(-1)).toEqual({ kind: 'check', key: KEY, met: false, discriminator: HASH })
    expect(condition([...two, accepted(35), refusedRun(30)])).toMatchObject({ state: 'counting', count: 1 })
  })

  // @scenario stuck-conditions: A probe that gets no event keeps the count
  it('leaves the count as it was after a probe that got neither an event nor a refusal of the credential', async () => {
    const two = [refusedRun(50), refusedRun(40)]
    const { executions } = await probing({}, {}, two)
    expect(executions).toHaveLength(1)
    const third = condition([...two, probed(35 * MINUTE, 'none'), refusedRun(30)])
    expect(third).toMatchObject({ count: 3 })
    expect(third?.state).not.toBe('counting')
  })

  // @scenario seat-budget: A probe of a seat with no refusal writes no check
  it('writes no check for a probe that gets an event where no refusal counts', async () => {
    const { executions } = await probing({ last: arrived(), envelope: OK })
    expect(executions.map((r) => r['kind'])).toEqual([SEAT_PROBE])
    // A refusal of another credential does not count toward this one's condition.
    const other = [{ ...refusedRun(50), tokenFingerprint: 'another' }]
    const again = await probing({ last: arrived(), envelope: OK }, {}, other)
    expect(again.executions.map((r) => r['kind'])).toEqual([SEAT_PROBE])
  })
})

describe('where a seat probe runs', () => {
  const shipped = (...path: string[]): string => readFileSync(join(import.meta.dirname, '..', ...path), 'utf8')

  // @scenario seat-budget: The shipped unit and image provide the state directory
  it('ships a systemd unit and an image that provide the state directory', () => {
    expect(shipped('deploy', 'igor.service').split('\n')).toContain('StateDirectory=igor')
    // systemd creates /var/lib/igor for a unit with `StateDirectory=igor`, and passes that path
    // in the variable `STATE_DIRECTORY`.
    expect(stateDir({ STATE_DIRECTORY: '/var/lib/igor', HOME: '/home/igor' })).toBe('/var/lib/igor')

    // In a container, the image creates the directory and compose sets the variable.
    const { services } = parse(shipped('deploy', 'docker-compose.yml')) as {
      services: Record<string, { build: { target: string }; environment: Record<string, string> }>
    }
    const igors = Object.values(services)
    expect(igors.length).toBeGreaterThan(0)
    for (const { build, environment } of igors) {
      const stage = shipped('Dockerfile').split(/^FROM /m).find((text) => text.split('\n')[0]?.endsWith(` AS ${build.target}`))
      const user = stage?.match(/^USER (.+)$/gm)?.at(-1)?.slice('USER '.length)
      expect(user).toBe('node')
      const state = stateDir(environment)
      expect(state).toBe('/var/lib/igor')
      expect(stage?.split('\n')).toContain(`RUN install -d -o ${user} -g ${user} -m 0711 ${state}`)
    }
  })

  // @scenario seat-budget: The state directory is found from the environment
  it('finds the state directory from the environment', () => {
    expect(stateDir({ STATE_DIRECTORY: '/var/lib/igor', XDG_STATE_HOME: '/x', HOME: '/home/igor' })).toBe('/var/lib/igor')
    expect(stateDir({ XDG_STATE_HOME: '/x', HOME: '/home/igor' })).toBe('/x/igor')
    expect(stateDir({ HOME: '/home/igor' })).toBe('/home/igor/.local/state/igor')
    expect(stateDir({ STATE_DIRECTORY: '', XDG_STATE_HOME: '', HOME: '/home/igor' })).toBe('/home/igor/.local/state/igor')
    // With no HOME in the environment, the user's home as the system gives it.
    expect(stateDir({})).toBe(join(homedir(), '.local', 'state', 'igor'))
    expect(stateDir({ HOME: '' })).toBe(join(homedir(), '.local', 'state', 'igor'))
  })

  // @scenario seat-budget: A probe runs under the Igor's state directory
  it('makes two new directories of mode 0700 in the role\'s probe directory, named for the process', async () => {
    const state = join(tempDir('igor-state-'), 'state')
    const dirs = await makeProbeDirs(state, 'web', { pid: 41, startedMs: 1700 })
    const parent = probesDir(state, 'web')
    expect(parent).toBe(join(state, 'probes', 'web'))
    for (const dir of [dirs.cwd, dirs.home]) {
      expect(dir.startsWith(join(parent, '41-1700-'))).toBe(true)
      expect(statSync(dir).mode & 0o777).toBe(0o700)
      expect(readdirSync(dir)).toEqual([])
    }
    expect(dirs.cwd).not.toBe(dirs.home)
    expect(statSync(parent).mode & 0o777).toBe(0o700)
    expect(statSync(join(state, 'probes')).mode & 0o777).toBe(0o700)
    // Under the shipped unit the state directory is /var/lib/igor, never the system's temporary one.
    expect(probesDir(stateDir({ STATE_DIRECTORY: '/var/lib/igor' }), 'web').startsWith(tmpdir())).toBe(false)
  })

  // @scenario seat-budget: A probe's directories do not outlive it
  it('removes both directories once the probe exits, and at a start those a crash left', async () => {
    const state = tempDir('igor-state-')
    const dirs = await makeProbeDirs(state, 'web', { pid: 41, startedMs: 1700 })
    await removeProbeDirs(dirs)
    expect(readdirSync(probesDir(state, 'web'))).toEqual([])

    // Left by a process that is gone, and by an earlier process that had this one's id.
    const dead = await makeProbeDirs(state, 'web', { pid: 99, startedMs: 5 })
    const earlier = await makeProbeDirs(state, 'web', { pid: 41, startedMs: 900 })
    writeFileSync(join(dead.cwd, 'left'), 'x')
    const removed = await sweepProbeDirs(state, 'web', { pid: 41, startedMs: 1700 }, () => false)
    expect(removed).toHaveLength(4)
    expect([dead.cwd, dead.home, earlier.cwd, earlier.home].some((d) => existsSync(d))).toBe(false)
  })

  // @scenario seat-budget: A start leaves another process's probe alone
  it('leaves at a start the directories of a live process, of its own role or another, and anything it did not name', async () => {
    const state = tempDir('igor-state-')
    const mine = await makeProbeDirs(state, 'web', { pid: 41, startedMs: 1700 })
    const live = await makeProbeDirs(state, 'web', { pid: 77, startedMs: 3 })
    const other = await makeProbeDirs(state, 'docs', { pid: 99, startedMs: 5 })
    mkdirSync(join(probesDir(state, 'web'), 'notes'))
    const removed = await sweepProbeDirs(state, 'web', { pid: 41, startedMs: 1700 }, (pid) => pid === 77)
    expect(removed).toEqual([])
    for (const dir of [mine.cwd, mine.home, live.cwd, live.home, other.cwd, other.home]) expect(existsSync(dir)).toBe(true)
    expect(existsSync(join(probesDir(state, 'web'), 'notes'))).toBe(true)
    // A role with no probe directory yet has nothing to remove.
    expect(await sweepProbeDirs(state, 'never', { pid: 41, startedMs: 1700 }, () => false)).toEqual([])
  })
})

describe('every directory above a seat probe is checked', () => {
  const IGOR = 1001
  /** A file system of directories, each with an owner and a mode, and the entries some hold. */
  const fsOf = (dirs: Record<string, { uid?: number; mode?: number; holds?: string[] }>): DirectoryFs => ({
    realpath: async (path) => path,
    lstat: async (path) => {
      const dir = dirs[path]
      if (dir !== undefined) return { uid: dir.uid ?? 0, mode: dir.mode ?? 0o40755 }
      const parent = path.slice(0, path.lastIndexOf('/')) || '/'
      const name = path.slice(path.lastIndexOf('/') + 1)
      if (dirs[parent]?.holds?.includes(name) === true) return { uid: 0, mode: 0o100644 }
      throw Object.assign(new Error(`ENOENT: ${path}`), { code: 'ENOENT' })
    },
  })
  const CWD = '/var/lib/igor/probes/web/1-2-abc'
  const sound = {
    '/': {}, '/var': {}, '/var/lib': {},
    '/var/lib/igor': { uid: IGOR, mode: 0o40711 },
    '/var/lib/igor/probes': { uid: IGOR, mode: 0o40700 },
    '/var/lib/igor/probes/web': { uid: IGOR, mode: 0o40700 },
    [CWD]: { uid: IGOR, mode: 0o40700 },
  }
  const check = (over: Record<string, { uid?: number; mode?: number; holds?: string[] }> = {}, cwd = CWD) =>
    checkAncestors(cwd, IGOR, fsOf({ ...sound, ...over }))

  it('passes directories owned by root or the Igor\'s user that nobody else can write', async () => {
    expect(await check()).toBeUndefined()
  })

  // @scenario seat-budget: A directory others could write stops the probe
  it('refuses a directory its group can write, one everybody can write though sticky, and one another user owns', async () => {
    expect(await check({ '/var/lib/igor': { uid: IGOR, mode: 0o40770 } })).toBe('/var/lib/igor can be written by its group or by every user')
    expect(await check({ '/var': { mode: 0o41777 } })).toBe('/var can be written by its group or by every user')
    expect(await check({ '/var/lib': { uid: 1002 } })).toBe(
      '/var/lib is owned by user 1002, which is neither root nor the user Igor runs as',
    )
  })

  it.each(['.claude', 'CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md', '.mcp.json'])('refuses a directory that holds %s', async (name) => {
    expect(await check({ '/var/lib': { holds: [name] } })).toBe(`/var/lib holds ${name}`)
    expect(await check({ '/': { holds: [name] } })).toBe(`/ holds ${name}`)
    expect(await check({ [CWD]: { uid: IGOR, mode: 0o40700, holds: [name] } })).toBe(`${CWD} holds ${name}`)
  })

  // @scenario seat-budget: A home that holds Claude Code's files is named
  it('names the home that holds .claude above a state directory found with no STATE_DIRECTORY set', async () => {
    const state = stateDir({ HOME: '/home/igor' })
    const cwd = `${state}/probes/web/1-2-abc`
    const dirs: Record<string, { uid?: number; mode?: number; holds?: string[] }> = { '/': {}, '/home': {} }
    for (let d = cwd; d !== '/home'; d = d.slice(0, d.lastIndexOf('/'))) dirs[d] = { uid: IGOR, mode: 0o40700 }
    dirs['/home/igor'] = { uid: IGOR, mode: 0o40750, holds: ['.claude'] }
    expect(await checkAncestors(cwd, IGOR, fsOf(dirs))).toBe('/home/igor holds .claude')
  })

  it('checks the directory the working directory really is, not a link to it', async () => {
    const fs = fsOf({ ...sound, '/tmp': { mode: 0o41777 } })
    const linked: DirectoryFs = { ...fs, realpath: async () => CWD }
    expect(await checkAncestors('/tmp/link', IGOR, linked)).toBeUndefined()
  })
})
