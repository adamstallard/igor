import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate } from '../src/adapter.js'
import type { ExecutionResult } from '../src/execute.js'
import type { Role } from '../src/role.js'
import type { SeatUsage, SpendRecord } from '../src/budget.js'
import { CONDITION_DEFAULTS, cureFor } from '../src/conditions.js'
import { seatedConfig } from './seat-store.js'
import { tempDir } from './tmp.js'

/** The execution log, in memory: appends land here, stamped as `appendRecord` stamps them. */
const log = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], delayMs: 0, writable: true, offsetMs: 0 }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  appendRecord: async (_repo: string, path: string, record: Record<string, unknown>) => {
    if (!log.writable) throw new Error('no state branch')
    if (log.delayMs > 0) await new Promise((r) => setTimeout(r, log.delayMs))
    if (path === 'executions.ndjson') log.rows.push({ at: new Date().toISOString(), id: `row-${log.rows.length}`, ...record })
  },
  writeState: async () => true,
  clockOffset: async () => log.offsetMs,
  readLog: async (_destination: string, path: string) =>
    path === 'executions.ndjson' ? log.rows.map((r) => JSON.stringify(r)).join('\n') : '',
}))

/** What each seat resolves to this time, without running `claude`. */
const seats = vi.hoisted(() => ({ fingerprint: undefined as string | undefined }))
vi.mock('../src/budget.js', async (actual) => ({
  ...(await actual<typeof import('../src/budget.js')>()),
  readAllSeats: async (list: readonly import('../src/budget.js').Seat[]): Promise<SeatUsage[]> =>
    list.map((seat) => ({
      seat,
      usage: { session: { percentUsed: 1 }, week: { percentUsed: 1 }, perModel: [] },
      ...(seats.fingerprint === undefined ? {} : { fingerprint: seats.fingerprint }),
    })),
}))

const { wire } = await import('../src/wiring.js')
const { fingerprintToken, localBudget } = await import('../src/budget.js')

const A = fingerprintToken('token-a')
const B = fingerprintToken('token-b')

const config = () => seatedConfig([{ id: 'fleet', reserve: 0, roles: ['web'] }])
const role = { name: 'web' } as unknown as Role
const quiet = { say: () => {}, warn: () => {} }
const wiring = () => wire(config(), role, 'o/state', quiet, { root: tempDir('igor-condition-wiring-') })

/** A row as old as `minutes`, stamped from the real clock, since the gate reads the real clock. */
const row = (minutes: number, over: Partial<SpendRecord>): Record<string, unknown> => ({
  at: new Date(Date.now() - minutes * 60_000).toISOString(),
  id: `fixture-${minutes}`,
  ...over,
})
const refusedOn = (fingerprint: string) => [3, 2, 1].map((m) =>
  row(m, { role: 'web', seat: 'fleet', cures: ['seat:fleet:credential'], tokenFingerprint: fingerprint }))
const commandsRefused = (minutes: number[]) =>
  minutes.map((m) => row(m, { role: 'web', seat: 'fleet', cures: ['role:web:commands'] }))

beforeEach(() => {
  log.rows.length = 0
  log.delayMs = 0
  log.writable = true
  log.offsetMs = 0
  seats.fingerprint = A
})

describe("the gate resolves each seat's credential before it declines the seat", () => {
  it('passes over a seat stopped on the credential that still resolves', async () => {
    log.rows.push(...refusedOn(A))
    const gate = await (await wiring()).gate()
    expect(gate.exhausted()).toBe(true)
    expect(gate.condition?.key).toBe('seat:fleet:credential')
  })

  it('chooses a seat stopped on token A once token B resolves, with no probe taken', async () => {
    log.rows.push(...refusedOn(A))
    seats.fingerprint = B
    const gate = await (await wiring()).gate()
    expect(gate.seat).toBe('fleet')
    expect(gate.probes).toBeUndefined()
    expect(log.rows.filter((r) => r['kind'] === 'probe')).toEqual([])
  })
})

describe('a seat refused past its cooldown, whose file cannot be used', () => {
  // Neither waiting for another item nor setting the clock right frees such a seat.
  it.each([['item in work when it opened', 0], ["machine whose clock is an hour off", 3_600_000]])('is held by its file, whatever the %s', async (_, offsetMs) => {
    const warned: string[] = []
    const w = await wire(config(), role, 'o/state', { say: () => {}, warn: (line) => warned.push(line) }, { root: tempDir('igor-condition-wiring-') })
    log.rows.push(...[90, 80, 70].map((m) => row(m, { role: 'web', seat: 'fleet', item: 'github:o/r#1', cures: ['seat:fleet:credential'], tokenFingerprint: A })))
    log.rows.push(row(1, { kind: 'check', key: 'seat:fleet:file', role: 'web', met: true, report: 'seats/fleet.yaml is malformed.' }))
    log.offsetMs = offsetMs
    const gate = await w.gate('github:o/r#1')
    expect(gate.reason).toContain("no item can probe it until Igor can use the seat's file")
    expect(gate.reason).not.toMatch(/in work when it opened|clock/)
    expect(gate.notThisItem).toBeUndefined()
    await w.stopped()
    expect(warned).toEqual([])
  })
})

describe('a seat refused past its cooldown, on a machine whose clock is off', () => {
  // @scenario stuck-conditions: A clock that is off keeps out a seat whose cooldown has passed
  it('is kept out, and the reason names the clock', async () => {
    log.rows.push(...[90, 80, 70].map((m) => row(m, { role: 'web', seat: 'fleet', item: 'github:o/r#1', cures: ['seat:fleet:credential'], tokenFingerprint: A })))
    expect((await (await wiring()).gate()).seat).toBe('fleet')
    log.offsetMs = 3_600_000
    const gate = await (await wiring()).gate()
    expect(gate.seat).toBeUndefined()
    expect(gate.condition?.key).toBe('seat:fleet:credential')
    expect(gate.reason).toContain("this machine's clock is too far off to take its probe")
  })
})

describe("a refused run token under `igor run`", () => {
  it('is tested when its cooldown ends, since its seat is never probed', async () => {
    const budget = localBudget({ IGOR_RUN_TOKEN: 'token-a' })
    const id = budget.seats[0]!.id
    log.rows.push(...[3, 2, 1].map((m) => row(m, { role: 'web', seat: id, cures: [`seat:${id}:credential`], tokenFingerprint: A })))
    const gate = await (await wire({ ...config(), budget }, role, 'o/state', quiet, { root: tempDir('igor-condition-wiring-') })).gate()
    expect(gate.reason).toContain('ne item is let through at')
    expect(gate.reason).not.toContain('seat probe')
  })
})

describe("a role's own condition", () => {
  // @scenario stuck-conditions: A recurring condition stops the scope
  // @scenario stuck-conditions: The stop names its cure
  it('stops the role before triage and at the gate, naming the key', async () => {
    log.rows.push(...commandsRefused([3, 2, 1]))
    const w = await wiring()
    expect((await w.stopped())?.key).toBe('role:web:commands')
    const gate = await w.gate()
    expect(gate.exhausted()).toBe(true)
    expect(gate.condition?.key).toBe('role:web:commands')
    expect(gate.reason).toContain('`role:web:commands`')
    expect(gate.reason).toContain(cureFor('role:web:commands'))
  })

  it('reads the outcome of a run still being recorded before deciding the next item', async () => {
    log.rows.push(...commandsRefused([3, 2]))
    log.delayMs = 50
    const w = await wiring()
    const item = { id: 'github:o/r#1', repo: 'o/r', url: 'u' } as unknown as Candidate
    const ran = {
      outcome: 'failed', changed: [], refusals: [], transcript: '', costUsd: 0.1,
      cures: ['role:web:commands'], reason: 'denied',
    } as ExecutionResult
    const recording = w.record(item, ran, 'fleet')
    const gate = await w.gate()
    await recording
    expect(gate.condition?.key).toBe('role:web:commands')
  })
})

describe("serve's App credential check is a condition in the log", () => {
  const PEM = '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n'
  const checks = () => log.rows.filter((r) => r['kind'] === 'check')

  it('opens on the first refusal, once, against a full hash of the key', async () => {
    const check = (await wiring()).appCredential(PEM, async () => 'GitHub refused the App "web"')
    expect(await check()).toBe('GitHub refused the App "web"')
    expect(await check()).toBe('GitHub refused the App "web"')
    expect(checks()).toHaveLength(1)
    expect(checks()[0]).toMatchObject({ key: 'app:web:credential', met: true, discriminator: fingerprintToken(PEM) })
    expect(JSON.stringify(checks())).not.toContain('abc')
  })

  it('clears on a mint that succeeds, spending no item, and writes nothing while healthy', async () => {
    let refused = true
    const check = (await wiring()).appCredential(PEM, async () => (refused ? 'refused' : true))
    await check()
    refused = false
    expect(await check()).toBe(true)
    expect(await check()).toBe(true)
    expect(checks().map((r) => r['met'])).toEqual([true, false])
  })

  it('writes nothing for an accepted App while another condition is open', async () => {
    log.rows.push(...commandsRefused([3, 2, 1]))
    await (await wiring()).appCredential(PEM, async () => true)()
    expect(checks()).toEqual([])
  })

  it('clears a refusal of the key that this one replaced, so that nobody reads it as open', async () => {
    await (await wiring()).appCredential('old key', async () => 'refused')()
    const check = (await wiring()).appCredential(PEM, async () => true)
    await check()
    await check()
    expect(checks().map((r) => r['met'])).toEqual([true, false])
  })

  it('still stops where the refusal cannot be written', async () => {
    log.writable = false
    const check = (await wiring()).appCredential(PEM, async () => 'refused')
    expect(await check()).toBe('refused')
  })
})
