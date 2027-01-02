import { chmodSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateX25519Identity } from 'age-encryption'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, CodeHost, Tracker } from '../src/adapter.js'
import type { Config } from '../src/config.js'
import type { Role } from '../src/role.js'
import type { TreeProvider } from '../src/worktree.js'
import { describeCondition, PROBE_SETTLE_MS } from '../src/conditions.js'
import type { WorkerEvent, WorkerOutput } from '../src/execute.js'
import type { RunOptions } from '../src/loop.js'
import { fingerprintToken } from '../src/budget.js'
import { encryptSeatToken, recipientOf } from '../src/seat-file.js'
import { seatedConfig } from './seat-store.js'
import { runItem } from './seated.js'
import { tempDir } from './tmp.js'

/** These tests check the hour that a refused run's handoff states, through the wiring `igor run` and `igor serve` use. */

/** The state branch, in memory. `did` holds the appends and the item's comments, in order. */
const log = vi.hoisted(() => ({
  rows: {} as Record<string, Record<string, unknown>[]>, did: [] as string[], write: 'works' as 'works' | 'slow' | 'fails' | 'hangs', readable: true, unreadable: '', hanging: '',
}))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  appendRecord: async (_repo: string, path: string, record: Record<string, unknown>) => {
    if (log.write === 'hangs') return new Promise(() => {})
    if (log.write === 'fails') throw new Error('no state branch')
    if (log.write === 'slow') await new Promise((resolve) => setImmediate(resolve))
    log.did.push(path)
    ;(log.rows[path] ??= []).push({ at: new Date().toISOString(), id: `row-${log.did.length}`, ...record })
  },
  writeState: async () => {
    if (log.write === 'hangs') return new Promise(() => {})
    if (log.write === 'fails') throw new Error('no state branch')
    return true
  },
  clockOffset: async () => 0,
  readLog: async (_repo: string, path: string) => {
    if (!log.readable || log.unreadable === path) throw new Error('no state branch')
    if (log.hanging === path) return new Promise(() => {})
    return (log.rows[path] ?? []).map((r) => JSON.stringify(r)).join('\n')
  },
}))
const { wire } = await import('../src/wiring.js')

const CAPACITY = 'capacity.ndjson'
const captures = join(import.meta.dirname, '..', 'openspec', 'changes', 'read-seat-windows-from-the-stream', 'captures')
const refused = readFileSync(join(captures, '2026-12-31-refused-worker-run.jsonl'), 'utf8')
  .trim().split('\n').map((line) => JSON.parse(line) as WorkerEvent)
/** When the captured event is taken to have arrived. Its session resets at 2027-01-01 03:00 and its week at 2027-01-05 01:00. */
const ARRIVED = '2026-12-31T22:57:13.190Z'

const item = {
  id: 'github:o/r#7', tracker: 'github', repo: 'o/r', native: '7', title: 'A bug', body: '', author: 'reporter',
  state: 'open', url: 'https://github.com/o/r/issues/7', assignees: [], holders: [], labels: [], paths: [],
  createdAt: ARRIVED, updatedAt: ARRIVED, ageDays: 0, idleDays: 0,
} as Candidate

interface Case {
  /** The fraction of the seat's week that the refusal's event shows used. Undefined gives the run no event. */
  week?: number
  reserve?: number
  role?: Partial<Role>
  /** When the event says the session resets, in epoch seconds, in place of the captured reset. */
  sessionResetsAt?: number
  /** False for a run on no seat. */
  seat?: boolean
  envelope?: Partial<WorkerOutput>
  /** True to lend the seat: its file holds an encrypted token, which this process decrypts. */
  lent?: boolean
  /**
   * True to skip asking the wiring's gate for the seat before the run. By default a test with
   * `meanwhile` asks, because the wiring answers for a seat whose file is gone only if its gate chose it.
   */
  ungated?: boolean
  /** True to take the item as the probe of the condition due on the seat. */
  probe?: boolean
  /** What happens while the worker runs, before its refusal. `file` is the seat's file. */
  meanwhile?: (file: string, loreRead: () => Promise<void>) => unknown
  /** Used in place of the wiring's own `returnAfterRefusal`. */
  returnAfterRefusal?: RunOptions['returnAfterRefusal']
}

/** Refuses one run and hands its item back. Returns the handoff's text, the run and its wiring, the warnings given, and the signal that ends each timed wait. */
async function handBack({ week, sessionResetsAt, reserve = 0, role: over = {}, seat = true, envelope = {}, lent = false, meanwhile, ungated = false, probe = false, returnAfterRefusal }: Case) {
  const config = seatedConfig(seat ? [{ id: 'other', reserve: 0, roles: ['app'] }, { id: 'fleet', reserve, roles: ['web'] }] : [])
  const file = join(config.destination, 'seats', 'fleet.yaml')
  if (lent) {
    const identity = await generateX25519Identity()
    config.seatKey = join(tempDir('igor-key-'), 'seat.key')
    writeFileSync(config.seatKey, `${identity}\n`)
    const token = JSON.stringify(await encryptSeatToken('fleet', 'sk-ant-oat01-NOT-A-REAL-TOKEN', await recipientOf(identity)))
    writeFileSync(file, `reserve: ${reserve}\nroles: [web]\nencrypted_token: ${token}\n`)
  }
  const role = {
    name: 'web', reviewers: ['alice'], allow: ['comment'], commands: [], instructions: [], settleSeconds: 0, cooldownMinutes: 60, ...over,
  } as unknown as Role
  const warned: string[] = []
  const waits: AbortSignal[] = []
  const wiring = await wire(
    config, role, 'o/state', { say: () => {}, warn: (line) => warned.push(line) }, { root: tempDir('igor-refused-') },
    // A deadline passes only in a test whose writes hang. In the others the work that the deadline covers always ends first.
    { now: () => Date.now(), sleep: (ms, until) => {
      if (ms === PROBE_SETTLE_MS) return Promise.resolve()
      if (until !== undefined) waits.push(until)
      return log.write === 'hangs' ? Promise.resolve() : new Promise((resolve) => until?.addEventListener('abort', () => resolve()))
    } },
    {},
    lent,
  )
  if (meanwhile !== undefined && !lent && !ungated) expect((await wiring.gate()).seat).toBe('fleet')
  if (probe) {
    const gate = await wiring.gate(item.id)
    expect(gate.probes).toEqual(['seat:fleet:credential'])
    expect(await wiring.take(gate.probes!, item.id)).toBeDefined()
  }
  const posts: string[] = []
  const tracker = {
    name: 'fake', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true }, holder: 'igor:web',
    holderSetBy: async () => undefined, claim: async () => true, commentsSince: async () => [],
    verifyClaim: async () => ({ status: 'held' }), release: async () => true, linkage: () => '',
    report: async (_item: Candidate, message: string) => {
      log.did.push('comment')
      posts.push(message)
    },
  } as unknown as Tracker
  const trees = {
    name: 'fake',
    provision: async () => ({
      path: tempDir('igor-refused-tree-'), outbox: tempDir('igor-refused-outbox-'), repo: 'o/r', changes: async () => [], release: async () => {},
    }),
  } as unknown as TreeProvider
  const run = await runItem({ tracker, codeHost: { name: 'fake' } as CodeHost, trees }, item, role, 'igor-bot', {
    claim: { wait: async () => {} },
    budget: { exhausted: () => false, ...(seat ? { seat: 'fleet' } : {}) },
    returnAfterRefusal: returnAfterRefusal ?? wiring.returnAfterRefusal,
    worker: async ({ onRateLimit }) => {
      await meanwhile?.(file, wiring.loreRead)
      for (const line of refused) {
        if (line.type !== 'rate_limit_event' || week === undefined) continue
        const event = structuredClone(line) as WorkerEvent & {
          rate_limit_info: { unifiedWindows: { five_hour: { resetsAt: number }; seven_day: { utilization: number } } }
        }
        const windows = event.rate_limit_info.unifiedWindows
        windows.seven_day.utilization = week
        windows.five_hour.resetsAt = sessionResetsAt ?? windows.five_hour.resetsAt
        onRateLimit?.(event, ARRIVED)
      }
      return { ...(refused.find((line) => line.type === 'result') as WorkerOutput), ...envelope }
    },
  })
  expect(run.handoff).toBe('budget')
  return { said: posts.at(-1)!, run, wiring, warned, waits }
}

beforeEach(() => {
  Object.assign(log, { rows: {}, did: [], write: 'works', readable: true, unreadable: '', hanging: '' })
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T22:57:14.000Z') })
  return () => vi.useRealTimers()
})

describe("a refused run's handoff", () => {
  // A window's reserve line is the most of it that Igor may use: 100% - (reserve x the part of the week
  // that remains). With a reserve of 0.2 it passes 95% when a quarter of the week, 42 hours, remains.
  const CROSSING = 'back around 2027-01-03 07:00 UTC'

  // In the title of the first scenario tagged below, a crossing is the moment the line passes the window's reading, and an
  // hour is hedged where the handoff says "back around" and not "back at".
  // @scenario seat-budget: A crossing in either window hedges the hour
  // @scenario graceful-handoff: Reset time included
  it("states when the week's line passes its reading, where that is later than the session's reset", async () => {
    expect((await handBack({ week: 0.95, reserve: 0.2 })).said).toContain(`the budget on seat \`fleet\` is used up, ${CROSSING}`)
  })

  it("reads the role's reserve too, and takes no account of its share", async () => {
    expect((await handBack({ week: 0.95, role: { reserve: 0.2, budgetShare: 0.01 } })).said).toContain(CROSSING)
  })

  it.each<[string, Case]>([
    ['whose week is below its line', { week: 0.13, reserve: 0.2 }],
    ['with no reserve', { week: 0.95 }],
    ['on no seat', { week: 0.95, seat: false }],
  ])("states the session's reset for a run %s", async (_, given) => {
    expect((await handBack(given)).said).toContain('back at 2027-01-01 03:00 UTC')
  })

  it("reads the week from the log where the run has no event of its own", async () => {
    log.rows[CAPACITY] = [
      { at: '2026-12-31T20:00:00.000Z', seat: 'fleet', window: 'week', percentUsed: 95, resetsAt: '2027-01-05T01:00:00.000Z', source: 'stream' },
    ]
    expect((await handBack({ reserve: 0.2 })).said).toContain(CROSSING)
  })

  // The week may be past its line, and then the seat stays shut after the session resets. With no reading
  // of the week, nobody can say.
  it('says the return is not known where nothing has read the week of a seat with a reserve', async () => {
    expect((await handBack({ reserve: 0.2 })).said).toContain('when it returns is not known')
  })

  it('says the return is not known where the reset is further away than any window lasts', async () => {
    const sessionResetsAt = Date.parse(ARRIVED) / 1000 + 400 * 24 * 3600
    expect((await handBack({ week: 0.13, sessionResetsAt })).said).toContain('when it returns is not known')
  })

  it("states a used-up week's reset from the log where the conditions cannot be read", async () => {
    log.rows[CAPACITY] = [
      { at: '2026-12-31T20:00:00.000Z', seat: 'fleet', window: 'week', percentUsed: 100, resetsAt: '2027-01-05T01:00:00.000Z', source: 'stream' },
    ]
    log.unreadable = 'executions.ndjson'
    const envelope = { rate_limit_info: { status: 'rejected', resetsAt: '2027-01-01T01:00:00.000Z' } }
    const { said, warned } = await handBack({ envelope })
    expect(said).toMatch(/back \w+ 2027-01-05 01:00 UTC/)
    expect(warned).toContain('could not read the conditions on seat "fleet": no state branch')
  })

  describe('on a seat whose credential or token other runs are refused', () => {
    const refusals = (times: string[], key = 'credential') => times.map((at) => ({
      at: `2026-12-31T${at}:00.000Z`, id: `${key}-${at}`, role: 'app', seat: 'fleet', item: 'github:o/r#1', costUsd: 0,
      cures: [`seat:fleet:${key}`], ...(key === 'credential' ? { tokenFingerprint: fingerprintToken('fleet-token') } : { workerless: true }),
    }))
    const during = (...rows: Record<string, unknown>[]) => () => {
      log.rows['executions.ndjson'] = rows
    }
    beforeEach(() => {
      vi.stubEnv('IGOR_SEAT_FLEET', 'fleet-token')
      // A `claude` that reports no usage window, as it does for a `claude setup-token` token.
      const bin = tempDir('igor-refused-claude-')
      writeFileSync(join(bin, 'claude'), '#!/bin/sh\necho \'{"result":"Total cost: $0","authMethod":"oauth_token"}\'\n')
      chmodSync(join(bin, 'claude'), 0o755)
      vi.stubEnv('PATH', `${bin}:${process.env['PATH']}`)
      return () => vi.unstubAllEnvs()
    })

    it('names every condition that stops the seat, and states no hour', async () => {
      const meanwhile = during(...refusals(['22:50', '22:52', '22:54']), ...refusals(['22:51', '22:53', '22:55'], 'token'))
      const { said } = await handBack({ week: 0.13, meanwhile, ungated: true })
      expect(said).toContain('when it returns is not known')
      expect(said).toContain('`seat:fleet:credential`')
      expect(said).toContain('`seat:fleet:token`')
    })

    // The refusal that `handBack` replays puts the seat's session window at 100%.
    // @scenario seat-budget: A seat due a probe and at its limit gives a budget handoff with its hour
    it('names a condition that is due beside the hour, as the gate does', async () => {
      log.rows['executions.ndjson'] = refusals(['22:00', '22:05', '22:10'])
      const { said, wiring } = await handBack({ week: 0.13 })
      expect(said).toContain('back at 2027-01-01 03:00 UTC')
      expect(said).toContain('`seat:fleet:credential`')
      const gate = await wiring.gate()
      expect(gate.resetAt).toBeDefined()
      expect(gate.open?.map((c) => c.key)).toEqual(['seat:fleet:credential'])
      expect(gate.heldByConditions).toBeUndefined()
    })

    it('names a condition that stopped the seat again after this run\'s own probe of it was given up', async () => {
      log.rows['executions.ndjson'] = refusals(['22:00', '22:05', '22:10'])
      const mine = () => log.rows['executions.ndjson']!.find((row) => row['kind'] === 'probe')!
      const meanwhile = () => {
        const { id, key, occurrence } = mine()
        const [theirs] = refusals(['22:56'])
        log.rows['executions.ndjson']!.push(
          { at: '2026-12-31T22:55:00.000Z', id: 'void', kind: 'probe', void: true, probes: [id], probe: id, key, role: 'app' },
          { at: '2026-12-31T22:55:30.000Z', id: 'second', kind: 'probe', key, occurrence, item: 'github:o/r#9', role: 'app' },
          { ...theirs, item: 'github:o/r#9', probes: ['second'] },
        )
      }
      const { said } = await handBack({ week: 0.13, probe: true, meanwhile, ungated: true, envelope: answered })
      expect(said).toContain('`seat:fleet:credential`')
      expect(said).toContain('when it returns is not known')
    })

    it('names the same next test as the gate', async () => {
      const probed = { at: '2026-12-31T22:00:00.000Z', id: 'probed', kind: 'seat-probe', seat: 'fleet', role: 'app', answer: 'none' }
      const { said } = await handBack({ week: 0.13, meanwhile: during(probed, ...refusals(['22:50', '22:52', '22:54'])), ungated: true })
      expect(said).toContain('a seat probe is due at 2026-12-31T23:00:00.000Z')
    })

    it('tells a run that a condition stops of the same next test as the gate', async () => {
      const { wiring } = await handBack({})
      log.rows = { 'executions.ndjson': [
        { at: '2026-12-31T22:00:00.000Z', id: 'probe', kind: 'seat-probe', seat: 'fleet', costUsd: 0, answer: 'event' },
        ...refusals(['22:50', '22:52', '22:54']),
      ] }
      const stop = await wiring.watchFor('github:o/r#8', 'fleet').stop()
      expect(describeCondition(stop!)).toContain('a seat probe is due at 2026-12-31T23:00:00.000Z')
      // The stop holds and names its cooldown's end in three cases: the seat spends extra usage, for which no
      // seat probe is made, and the capacity log cannot be read, and its read hangs.
      const named = async () => describeCondition((await wiring.watchFor('github:o/r#8', 'fleet').stop())!)
      const cooldown = '`seat:fleet:credential` met 3 times in a row, the most recent at 2026-12-31T22:54:00.000Z; one item is let through at 2026-12-31T23:09:00.000Z'
      log.rows[CAPACITY] = [{
        at: '2026-12-31T22:40:00.000Z', seat: 'fleet', window: 'session', percentUsed: 50, resetsAt: '2027-01-01T03:00:00.000Z',
        source: 'stream', isUsingOverage: true, named: true,
      }]
      expect(await named()).toContain(cooldown)
      delete log.rows[CAPACITY]
      log.unreadable = CAPACITY
      expect(await named()).toContain(cooldown)
      // `write: 'hangs'` also makes the test's clock pass every deadline at once, so the read of the capacity
      // log times out without a wait.
      Object.assign(log, { unreadable: '', hanging: CAPACITY, write: 'hangs' })
      expect(await named()).toContain(cooldown)
    })

    it('stops a run on a condition that no seat probe tests without reading the capacity log', async () => {
      const { wiring, warned } = await handBack({})
      const met = ['22:50', '22:52', '22:54'].map((time) => ({ ...refusals([time], 'token')[0], cures: ['role:web:commands'], role: 'web' }))
      Object.assign(log, { rows: { 'executions.ndjson': met }, unreadable: CAPACITY })
      expect((await wiring.watchFor('github:o/r#8', 'fleet').stop())?.key).toBe('role:web:commands')
      // The cooldown of the condition on the credential is over. An item tests it next and not a seat probe,
      // so its stop needs nothing from the capacity log either.
      log.rows = { 'executions.ndjson': refusals(['22:00', '22:05', '22:10']) }
      expect((await wiring.watchFor('github:o/r#8', 'fleet').stop())?.key).toBe('seat:fleet:credential')
      expect(warned).toEqual([])
    })

    it('stops no run on a condition that is still counting, or on another seat', async () => {
      const { wiring } = await handBack({})
      log.rows = { 'executions.ndjson': refusals(['22:50', '22:52']) }
      expect(await wiring.watchFor('github:o/r#8', 'fleet').stop()).toBeUndefined()
      log.rows = { 'executions.ndjson': refusals(['22:50', '22:52', '22:54']) }
      expect(await wiring.watchFor('github:o/r#8', 'other').stop()).toBeUndefined()
    })

    // The provider answered this run before refusing it for its budget, so the credential is good.
    const answered = { num_turns: 3, total_cost_usd: 0.4, usage: { input_tokens: 10, output_tokens: 500 }, modelUsage: { x: { inputTokens: 10, outputTokens: 500 } } } as never
    it('states the hour for a run that was the probe, and does not name the condition', async () => {
      log.rows['executions.ndjson'] = refusals(['22:00', '22:05', '22:10'])
      const { said } = await handBack({ week: 0.13, probe: true, envelope: answered })
      expect(said).toContain('back at 2027-01-01 03:00 UTC')
      expect(said).not.toContain('seat:fleet:credential')
    })

    // The model never answered this run, so it says nothing of the credential.
    it.each(['works', 'fails'] as const)('names the condition after a probe the model never answered, where every later write %s', async (write) => {
      log.rows['executions.ndjson'] = refusals(['22:00', '22:05', '22:10'])
      const { said } = await handBack({ week: 0.13, probe: true, ungated: true, meanwhile: () => { log.write = write } })
      expect(said).toContain('back at 2027-01-01 03:00 UTC')
      expect(said).toContain('`seat:fleet:credential`')
    })
  })

  it("does not fall back to the session's reset where the log's reset of a used-up week is that far away", async () => {
    log.rows[CAPACITY] = [
      { at: '2026-12-31T20:00:00.000Z', seat: 'fleet', window: 'week', percentUsed: 100, resetsAt: '2028-02-04T00:00:00.000Z', source: 'stream' },
    ]
    const envelope = { rate_limit_info: { status: 'rejected', resetsAt: '2027-01-01T01:00:00.000Z' } }
    const { said, run } = await handBack({ envelope })
    expect(run.execution?.resetsAt).toBe('2027-01-01T01:00:00.000Z')
    expect(said).toContain('when it returns is not known')
  })

  it("states the refusal's own reset where a newer reading has opened the seat", async () => {
    log.rows[CAPACITY] = [
      { at: '2026-12-31T22:57:13.900Z', seat: 'fleet', window: 'session', percentUsed: 40, resetsAt: '2027-01-01T03:00:00.000Z', source: 'stream' },
    ]
    expect((await handBack({ week: 0.13 })).said).toContain('back at 2027-01-01 03:00 UTC')
  })

  it("states the refusal's own reset where the gate cannot be asked", async () => {
    const returnAfterRefusal = async () => Promise.reject(new Error('no gate'))
    expect((await handBack({ week: 0.95, reserve: 0.2, returnAfterRefusal })).said).toContain('back at 2027-01-01 03:00 UTC')
  })

  it('states the same hour for a lent seat', async () => {
    expect((await handBack({ week: 0.95, reserve: 0.2, lent: true })).said).toContain(CROSSING)
  })

  describe('on a seat that no longer comes back on a clock', () => {
    const ROOM = { at: '2026-12-31T20:00:00.000Z', seat: 'fleet', percentUsed: 10, source: 'stream' }
    beforeEach(() => {
      log.rows[CAPACITY] = [
        { ...ROOM, window: 'session', resetsAt: '2027-01-01T03:00:00.000Z' }, { ...ROOM, window: 'week', resetsAt: '2027-01-05T01:00:00.000Z' },
      ]
    })

    it.each<[string, (file: string) => void]>([
      ['becomes malformed', (file) => writeFileSync(file, 'reserve: lots\nroles: [web]\n')],
      ['is removed', (file) => rmSync(file)],
      ['stops listing the role', (file) => writeFileSync(file, readFileSync(file, 'utf8').replace('[web]', '[app]'))],
    ])('states no hour where its file %s during the run, and records the run once, before the handoff', async (_, change) => {
      const meanwhile = async (file: string, loreRead: () => Promise<void>) => {
        change(file)
        await loreRead()
      }
      const { said, run, wiring } = await handBack({ week: 0.13, meanwhile })
      expect(said).toContain('when it returns is not known')
      expect(log.did.slice(-4)).toEqual(['executions.ndjson', CAPACITY, CAPACITY, 'comment'])
      await wiring.record(item, run.execution!, 'fleet')
      expect(log.did.at(-1)).toBe('comment')
    })

    it('states no hour for a lent seat whose token another key now encrypts', async () => {
      const meanwhile = async (file: string, loreRead: () => Promise<void>) => {
        const token = await encryptSeatToken('fleet', 'sk-ant-oat01-NOT-A-REAL-TOKEN', await recipientOf(await generateX25519Identity()))
        writeFileSync(file, `reserve: 0\nroles: [web]\nencrypted_token: ${JSON.stringify(token)}\n`)
        // Nothing can be recorded, so only this process knows that the token does not decrypt.
        log.write = 'fails'
        await loreRead()
      }
      expect((await handBack({ week: 0.13, lent: true, meanwhile })).said).toContain('when it returns is not known')
    })

    it.each(['file', 'decrypt'])('names its `:%s` condition, which another process opens during the run, and states no hour', async (kind) => {
      const row = { at: '2026-12-31T22:57:13.000Z', id: 'theirs', kind: 'check', key: `seat:fleet:${kind}`, role: 'app', met: true, report: 'It cannot be used.' }
      const meanwhile = () => (log.rows['executions.ndjson'] ??= []).push(row)
      const { said } = await handBack({ week: 0.13, meanwhile })
      expect(said).toContain('when it returns is not known')
      expect(said).toContain(row.key)
      // The condition is named though the capacity log cannot be read.
      log.unreadable = CAPACITY
      expect((await handBack({ week: 0.13, meanwhile, ungated: true })).said).toContain(row.key)
    })
  })

  it('states the latest the session can last where the refusal named no reset', async () => {
    expect((await handBack({})).said).toContain('back around 2027-01-01 03:57 UTC')
  })

  it.each(['fails', 'hangs'] as const)('states the same hour where every write to the state branch %s', async (write) => {
    log.write = write
    expect((await handBack({ week: 0.95, reserve: 0.2 })).said).toContain(CROSSING)
  })

  it('states the same hour where the log cannot be read either', async () => {
    Object.assign(log, { write: 'fails', readable: false })
    const { said, warned } = await handBack({ week: 0.95, reserve: 0.2 })
    expect(said).toContain(CROSSING)
    expect(warned).toContain('could not read when seat "fleet" returns: no state branch')
  })

  it('goes out after the run is recorded, and the run is recorded once', async () => {
    log.write = 'slow'
    const { run, wiring } = await handBack({ week: 0.95, reserve: 0.2 })
    const recorded = ['executions.ndjson', CAPACITY, CAPACITY]
    expect(log.did.slice(-4)).toEqual([...recorded, 'comment'])
    await wiring.record(item, run.execution!, 'fleet')
    expect(log.did.filter((what) => what !== 'comment')).toEqual(recorded)
  })

  // A timer left running keeps `igor run` from exiting for up to 30 seconds.
  it('leaves no timer running', async () => {
    const { waits } = await handBack({ week: 0.95 })
    expect(waits.length).toBeGreaterThanOrEqual(2)
    expect(waits.every((wait) => wait.aborted)).toBe(true)
  })

  it('is given nothing for a seat that is not declared, and the run is left for its caller to record', async () => {
    const { run, wiring } = await handBack({ week: 0.95, returnAfterRefusal: async () => undefined })
    expect(await wiring.returnAfterRefusal(item, run.execution!, 'undeclared')).toBeUndefined()
    expect(log.rows['executions.ndjson']).toBeUndefined()
  })
})
