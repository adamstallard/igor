import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateX25519Identity } from 'age-encryption'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, CodeHost, Tracker } from '../src/adapter.js'
import type { Config } from '../src/config.js'
import type { Role } from '../src/role.js'
import type { TreeProvider } from '../src/worktree.js'
import type { WorkerEvent, WorkerOutput } from '../src/execute.js'
import type { RunOptions } from '../src/loop.js'
import { encryptSeatToken, recipientOf } from '../src/seat-file.js'
import { seatedConfig } from './seat-store.js'
import { runItem } from './seated.js'
import { tempDir } from './tmp.js'

/** These tests check the hour that a refused run's handoff states, through the wiring `igor run` and `igor serve` use. */

/** The state branch, in memory. `did` holds the appends and the item's comments, in order. */
const log = vi.hoisted(() => ({
  rows: {} as Record<string, Record<string, unknown>[]>, did: [] as string[], write: 'works' as 'works' | 'slow' | 'fails' | 'hangs', readable: true,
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
    if (!log.readable) throw new Error('no state branch')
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
  /** What happens while the worker runs, before its refusal. `file` is the seat's file. */
  meanwhile?: (file: string, loreRead: () => Promise<void>) => unknown
  /** Used in place of the wiring's own `returnAfterRefusal`. */
  returnAfterRefusal?: RunOptions['returnAfterRefusal']
}

/** Refuses one run and hands its item back. Returns the handoff's text, the run and its wiring, the warnings given, and the signal that ends each timed wait. */
async function handBack({ week, sessionResetsAt, reserve = 0, role: over = {}, seat = true, envelope = {}, lent = false, meanwhile, returnAfterRefusal }: Case) {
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
    { now: () => Date.now(), sleep: (_ms, until) => {
      if (until !== undefined) waits.push(until)
      return log.write === 'hangs' ? Promise.resolve() : new Promise((resolve) => until?.addEventListener('abort', () => resolve()))
    } },
    {},
    lent,
  )
  if (meanwhile !== undefined && !lent) expect((await wiring.gate()).seat).toBe('fleet')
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
  Object.assign(log, { rows: {}, did: [], write: 'works', readable: true })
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

    it.each(['file', 'decrypt'])('states no hour where another process opens its `:%s` condition during the run', async (kind) => {
      const row = { at: '2026-12-31T22:57:13.000Z', id: 'theirs', kind: 'check', key: `seat:fleet:${kind}`, role: 'app', met: true, report: 'It cannot be used.' }
      const meanwhile = () => (log.rows['executions.ndjson'] ??= []).push(row)
      expect((await handBack({ week: 0.13, meanwhile })).said).toContain('when it returns is not known')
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
