import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Config } from '../src/config.js'
import type { Role } from '../src/role.js'
import { CONDITION_DEFAULTS } from '../src/conditions.js'
import type { ProbeInput, ProbeRun } from '../src/seat-probe.js'
import { tempDir } from './tmp.js'

/** The state branch, in memory: both logs, with appends stamped as `appendRecord` stamps them. */
const log = vi.hoisted(() => ({ rows: {} as Record<string, Record<string, unknown>[]>, writable: true, now: 0 }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  appendRecord: async (_repo: string, path: string, record: Record<string, unknown>) => {
    if (!log.writable) throw new Error('no state branch')
    ;(log.rows[path] ??= []).push({ at: new Date(log.now).toISOString(), id: `row-${log.rows[path]?.length ?? 0}`, ...record })
  },
  writeState: async () => true,
  clockOffset: async () => 0,
  readLog: async (_destination: string, path: string) => (log.rows[path] ?? []).map((r) => JSON.stringify(r)).join('\n'),
}))

/** No live reading, so each seat is judged from the log, and nothing runs `claude`. */
vi.mock('../src/budget.js', async (actual) => {
  const real = await actual<typeof import('../src/budget.js')>()
  return {
    ...real,
    readAllSeats: async (list: readonly import('../src/budget.js').Seat[]) =>
      list.map((seat) => ({
        seat,
        unmeasured: true,
        error: 'no live reading',
        fingerprint: real.credentialFingerprint({ CLAUDE_CODE_OAUTH_TOKEN: 'the-fleet-token' }),
      })),
  }
})

const { wire } = await import('../src/wiring.js')

/** The seat the gate starts work on, or nothing where it starts none. */
const open = async (wiring: Awaited<ReturnType<typeof wire>>): Promise<string | undefined> => {
  const gate = await wiring.gate()
  return gate.exhausted() ? undefined : gate.seat
}

const START = Date.parse('2026-09-27T10:00:00.000Z')
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const EXECUTIONS = 'executions.ndjson'
const CAPACITY = 'capacity.ndjson'

const config = (seats: unknown[] = [{ id: 'fleet', reserve: 0.5, tokenEnv: 'FLEET_TOKEN' }]) =>
  ({
    destination: '/nowhere',
    experts: [],
    budget: { seats, pools: [{ id: 'eng', seats: ['fleet'] }] },
    conditions: CONDITION_DEFAULTS,
  }) as unknown as Config
const role = { name: 'web', seat: 'pool:eng' } as unknown as Role

/** The event a probe's stream carries, with the given fraction of the session and of the week used. */
const event = (session: number, week: number, at: number) => ({
  event: {
    type: 'rate_limit_event',
    rate_limit_info: {
      status: 'allowed',
      rateLimitType: 'seven_day',
      utilization: week,
      resetsAt: (at + 100 * HOUR) / 1000,
      isUsingOverage: false,
      unifiedWindows: {
        five_hour: { utilization: session, resetsAt: (at + 4 * HOUR) / 1000 },
        seven_day: { utilization: week, resetsAt: (at + 100 * HOUR) / 1000 },
      },
    },
  },
  at: new Date(at).toISOString(),
})
const OK = { result: 'ok', total_cost_usd: 0.0007, is_error: false }

/** A serve process whose probes return what `answer` gives, on a clock the test moves. */
async function serving(answer: (input: ProbeInput) => Promise<ProbeRun> | ProbeRun, seats?: unknown[], state = tempDir('igor-state-')) {
  const calls: ProbeInput[] = []
  const warned: string[] = []
  const wiring = await wire(
    config(seats),
    role,
    'o/state',
    { say: () => {}, warn: (line) => warned.push(line) },
    { root: tempDir('igor-seat-probe-wiring-') },
    { now: () => log.now, sleep: async () => {} },
    {
      run: async (input) => {
        calls.push(input)
        return answer(input)
      },
      dirs: { make: async () => ({ cwd: '/state/probes/web/c', home: '/state/probes/web/h' }), remove: async () => {}, check: async () => undefined },
      env: { PATH: '/usr/bin', HOME: '/home/igor', STATE_DIRECTORY: state, FLEET_TOKEN: 'the-fleet-token' },
    },
  )
  /** One serve cycle's probe step, waited to its end. */
  const cycle = async (): Promise<void> => {
    await wiring.probeSeats()
    await wiring.seatProbes()
  }
  return { wiring, cycle, calls, warned }
}
const probeRows = () => (log.rows[EXECUTIONS] ?? []).filter((r) => r['kind'] === 'seat-probe')

beforeEach(() => {
  log.rows = {}
  log.writable = true
  log.now = START
})

describe('igor serve probes the seats that are due', () => {
  // What is established is whether the seat may be spent: the probe's readings settle it, and nobody supplies a figure.
  // @scenario seat-budget: A reserved seat with no reading is probed
  // @scenario seat-budget: Capacity established without a person
  // @scenario seat-budget: A seat passed over as unread is left to the seat probe
  it('probes once a reserved seat nothing has read, and work can then start on it', async () => {
    const { wiring, cycle, calls } = await serving(() => ({ last: event(0.07, 0.4, log.now), envelope: OK }))
    expect((await wiring.gate()).exhausted()).toBe(true)
    await cycle()
    await cycle()
    expect(calls).toHaveLength(1)
    expect(calls[0]?.env['CLAUDE_CODE_OAUTH_TOKEN']).toBe('the-fleet-token')
    expect(probeRows()).toMatchObject([{ seat: 'fleet', answer: 'event', costUsd: 0.0007 }])
    expect((log.rows[CAPACITY] ?? []).map((r) => [r['window'], r['percentUsed'], r['source']])).toEqual([
      ['session', 7, 'stream'],
      ['week', 40, 'stream'],
    ])
    expect(await open(wiring)).toBe('fleet')
  })

  // @scenario seat-budget: A seat at its line is probed hourly
  it('probes a seat at its line once an hour, and a lower reading from the probe lets work start', async () => {
    let session = 0.99
    const { wiring, cycle, calls } = await serving(() => ({ last: event(session, 0.1, log.now), envelope: OK }))
    await cycle()
    expect((await wiring.gate()).exhausted()).toBe(true)
    log.now += 30 * MINUTE
    await cycle()
    expect(calls).toHaveLength(1)
    log.now += 30 * MINUTE
    session = 0.02
    await cycle()
    expect(calls).toHaveLength(2)
    expect(await open(wiring)).toBe('fleet')
    // Read and below its lines, the seat is left alone until a reading expires.
    log.now += 2 * HOUR
    await cycle()
    expect(calls).toHaveLength(2)
  })

  it('probes a seat the gate finds unread though older stream rows of its windows still stand', async () => {
    const at = (ms: number) => new Date(START + ms).toISOString()
    log.rows[CAPACITY] = [
      { at: at(-2 * HOUR), seat: 'fleet', window: 'session', percentUsed: 5, source: 'stream', resetsAt: at(3 * HOUR) },
      { at: at(-2 * HOUR), seat: 'fleet', window: 'week', percentUsed: 5, source: 'stream', resetsAt: at(90 * HOUR) },
      // A later refusal whose own reset has passed: the gate counts the session as unread.
      { at: at(-HOUR), seat: 'fleet', window: 'session', percentUsed: 100, source: 'limit', resetsAt: at(-MINUTE) },
    ]
    const { wiring, cycle, calls } = await serving(() => ({ last: event(0.05, 0.05, log.now), envelope: OK }))
    expect((await wiring.gate()).exhausted()).toBe(true)
    await cycle()
    expect(calls).toHaveLength(1)
    expect(await open(wiring)).toBe('fleet')
  })

  // @scenario seat-budget: No event, no observation, no loop
  it('does not retry in a loop a probe that showed nothing', async () => {
    const { cycle, calls } = await serving(() => ({}))
    for (let i = 0; i < 5; i += 1) {
      await cycle()
      log.now += 59 * MINUTE
    }
    expect(calls).toHaveLength(1)
    expect(log.rows[CAPACITY]).toBeUndefined()
    log.now = START + 5 * HOUR
    await cycle()
    expect(calls).toHaveLength(2)
  })

  // @scenario seat-budget: Another Igor's probe counts toward the hour
  it('holds its own probe off for the hour after another Igor\'s', async () => {
    log.rows[EXECUTIONS] = [{ at: new Date(START - 20 * MINUTE).toISOString(), id: 'theirs', kind: 'seat-probe', seat: 'fleet', costUsd: 0, answer: 'limit' }]
    const { cycle, calls } = await serving(() => ({ last: event(0.07, 0.4, log.now), envelope: OK }))
    await cycle()
    expect(calls).toHaveLength(0)
    log.now += 40 * MINUTE
    await cycle()
    expect(calls).toHaveLength(1)
  })

  // @scenario seat-budget: A probe still running is not doubled
  it('starts no second probe while the first is running, and does not wait for it', async () => {
    let finish: (run: ProbeRun) => void = () => {}
    const { wiring, calls } = await serving(() => new Promise<ProbeRun>((resolve) => (finish = resolve)))
    await wiring.probeSeats()
    await wiring.probeSeats()
    await vi.waitFor(() => expect(calls).toHaveLength(1))
    expect(probeRows()).toEqual([])
    finish({ last: event(0.07, 0.4, log.now), envelope: OK })
    await wiring.seatProbes()
    expect(probeRows()).toHaveLength(1)
  })

  it('starts no loop of probes where the state branch cannot be written', async () => {
    log.writable = false
    const { cycle, calls, warned } = await serving(() => ({ last: event(0.07, 0.4, log.now), envelope: OK }))
    await cycle()
    await cycle()
    expect(calls).toHaveLength(1)
    expect(warned.some((line) => line.includes('could not probe seat "fleet"'))).toBe(true)
  })

  // @scenario seat-budget: A probe's directories do not outlive it
  it('removes at its first cycle the probe directories a process no longer running left', async () => {
    const { mkdirSync, existsSync } = await import('node:fs')
    const { join } = await import('node:path')
    const state = tempDir('igor-state-')
    // No process has this id: it is above the largest a system gives.
    const stale = join(state, 'probes', 'web', '4194999-5-abc')
    mkdirSync(stale, { recursive: true })
    const { cycle } = await serving(() => ({}), undefined, state)
    await cycle()
    expect(existsSync(stale)).toBe(false)
  })

  it('never probes a seat that names no token, or whose token is not set', async () => {
    const none = await serving(() => ({}), [{ id: 'fleet', reserve: 0.5 }])
    await none.cycle()
    expect(none.calls).toEqual([])
    const unset = await serving(() => ({}), [{ id: 'fleet', reserve: 0.5, tokenEnv: 'MISSING_TOKEN' }])
    await unset.cycle()
    expect(unset.calls).toEqual([])
    expect(probeRows()).toEqual([])
  })

  // @scenario seat-budget: A seat with an open credential condition is probed hourly
  // @scenario stuck-conditions: A seat probe that gets an event clears the condition
  it('probes a seat whose credential condition is open, and an event clears the condition', async () => {
    const { credentialFingerprint } = await import('../src/budget.js')
    const hash = credentialFingerprint({ CLAUDE_CODE_OAUTH_TOKEN: 'the-fleet-token' })
    log.rows[EXECUTIONS] = [9, 8, 7].map((m) => ({
      at: new Date(START - m * MINUTE).toISOString(), id: `r${m}`, item: 'o/r#1', role: 'web', seat: 'fleet',
      costUsd: 0, cures: ['seat:fleet:credential'], tokenFingerprint: hash,
    }))
    // Both windows are read, so nothing but the open condition makes the probe due.
    log.rows[CAPACITY] = (['session', 'week'] as const).map((window) => ({
      at: new Date(START - MINUTE).toISOString(), seat: 'fleet', window, percentUsed: 5, source: 'stream',
      resetsAt: new Date(START + 4 * HOUR).toISOString(),
    }))
    const { wiring, cycle, calls } = await serving(() => ({ last: event(0.05, 0.05, log.now), envelope: OK }))
    expect((await wiring.gate()).exhausted()).toBe(true)
    await cycle()
    expect(calls).toHaveLength(1)
    expect(log.rows[EXECUTIONS]?.at(-1)).toMatchObject({ kind: 'check', key: 'seat:fleet:credential', met: false, discriminator: hash })
    expect(await open(wiring)).toBe('fleet')
  })
})
