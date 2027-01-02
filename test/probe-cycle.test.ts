import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Artifact, Candidate, CodeHost, Source, Tracker } from '../src/adapter.js'
import type { Seat, SeatUsage } from '../src/budget.js'
import type { Config } from '../src/config.js'
import type { ExecutionResult } from '../src/execute.js'
import type { Role } from '../src/role.js'
import type { TreeProvider } from '../src/worktree.js'
import { CONDITION_DEFAULTS } from '../src/conditions.js'
import { TestClock } from './clock.js'
import { tempDir } from './tmp.js'

/** `serve` wired as `igor serve` wires it, taking probes on a clock this file controls. */

const MINUTE = 60_000
type Row = Record<string, unknown>
const state = vi.hoisted(() => ({
  rows: [] as Row[], now: (): number => 0, ahead: 0, percentUsed: 1, files: new Map<string, unknown>(),
  /** What an append waits for before it lands. */
  slowly: async (): Promise<void> => {},
}))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  readState: async (_repo: string, path: string) => state.files.get(path),
  writeState: async (_repo: string, path: string, value: unknown) => {
    state.files.set(path, value)
    return true
  },
  appendRecord: async (_repo: string, path: string, record: Row) => {
    if (path !== 'executions.ndjson') return
    await state.slowly()
    state.rows.push({ at: new Date(state.now()).toISOString(), id: `row-${state.rows.length}`, ...record })
  },
  readLog: async (_repo: string, path: string) =>
    path === 'executions.ndjson' ? state.rows.map((r) => JSON.stringify(r)).join('\n') : '',
  clockOffset: async () => state.ahead,
}))
vi.mock('../src/budget.js', async (actual) => ({
  ...(await actual<typeof import('../src/budget.js')>()),
  readAllSeats: async (list: readonly Seat[]): Promise<SeatUsage[]> =>
    list.map((seat) => ({
      seat, usage: { session: { percentUsed: state.percentUsed }, week: { percentUsed: 1 }, perModel: [] }, fingerprint: 'A',
    })),
  seatCredential: async () => 'A',
}))
const { serve } = await import('../src/serve.js')
const { wire } = await import('../src/wiring.js')

let clock: TestClock
const ROLE = 'role:web:commands'
const SEAT = 'seat:fleet:credential'

const role = {
  name: 'web', seat: 'pool:eng', sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue' } as Source], lane: {},
  instructions: [], reviewers: [], allow: ['comment', 'draft-pr'], commands: [], settleSeconds: 0, cooldownMinutes: 60,
  pollMinutes: 10,
} as unknown as Role
const config = {
  destination: '/nowhere', experts: [],
  budget: { seats: [{ id: 'fleet', reserve: 0 }], pools: [{ id: 'eng', seats: ['fleet'] }] },
  conditions: CONDITION_DEFAULTS,
} as unknown as Config
const ago = (minutes: number) => new Date(state.now() - minutes * MINUTE).toISOString()
const issue = (n: number): Candidate =>
  ({
    id: `github:o/r#${n}`, tracker: 'github', repo: 'o/r', native: String(n), url: `u${n}`, title: `Issue ${n}`,
    body: '', author: 'reporter', state: 'open', labels: [], assignees: [], holders: [], paths: [],
    createdAt: ago(1), updatedAt: ago(1), ageDays: 0, idleDays: 0,
  }) as unknown as Candidate

/** Three runs that met the condition, the last on item 20. The condition's cooldown passed five minutes ago. */
function due(key: string): void {
  for (const m of [30, 25, 20]) {
    state.rows.push({
      id: `${key}-${m}`, at: ago(m), item: `github:o/r#${m}`, role: key === ROLE ? 'web' : 'docs',
      seat: 'fleet', cures: [key], ...(key === SEAT ? { tokenFingerprint: 'A' } : {}),
    })
  }
}
const kinds = (kind: string | undefined): Row[] => state.rows.filter((r) => r['kind'] === kind && r['void'] !== true)
const voided = (): unknown[] => state.rows.filter((r) => r['void'] === true).map((r) => r['probe'])

interface Options {
  /** Called at each gate that lets the Igor go on with one item, before it does. */
  atGate?: () => Promise<void>
  /** Items the model declines at triage. */
  declined?: number[]
  /** Items a person said stop on, a minute ago. */
  stopped?: number[]
  cycles?: number
  trees?: Partial<TreeProvider>
}
/** Runs one Igor on these issues, and returns the numbers of those it worked and its warnings. */
async function igor(numbers: number[], options: Options = {}) {
  const worked: number[] = []
  const said: string[] = []
  const tracker = {
    name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true },
    holder: 'igor:web', holderSetBy: async () => undefined, directed: async () => [], findLinking: async () => undefined,
    identity: async () => 'igor-bot', search: async () => numbers.map(issue), claim: async () => true,
    commentsSince: async (c: Candidate) =>
      options.stopped?.includes(Number(c.native)) === true ? [{ author: 'alice', body: 'stop', at: ago(1) }] : [],
    verifyClaim: async () => ({ status: 'held' }), report: async () => {},
    release: async () => true, linkage: () => 'Closes #1',
  } as unknown as Tracker
  const trees: TreeProvider = {
    name: 'fake',
    provision: async () => ({
      path: tempDir('igor-cycle-'), outbox: tempDir('igor-cycle-outbox-'), repo: 'o/r', changes: async () => [],
      release: async () => {},
    }),
    ...options.trees,
  }
  const codeHost = { name: 'github', produce: async (): Promise<Artifact> => ({ kind: 'pull-request', ref: '#9', url: 'u' }) } as unknown as CodeHost
  const out = { say: () => {}, warn: (line: string) => void said.push(line) }
  const w = await wire(config, role, 'o/state', out, { root: tempDir('igor-cycle-sweep-') }, clock)
  let working = 0
  await serve({ tracker, codeHost, trees, destination: 'o/state' } as never, role, 'igor-bot', {
    maxCycles: options.cycles ?? 1, limit: 3, loreFor: () => '', triageModel: 'unused', sleep: clock.sleep,
    triage: async (cs: readonly Candidate[]) => ({
      results: cs.map((candidate) => ({
        candidate, verdict: { outcome: options.declined?.includes(Number(candidate.native)) === true ? 'skip' as const : 'proceed' as const, stage: 'model' as const, reason: 'by the lane' },
      })),
      costUsd: 0, costUnreported: 0, failures: [],
    }),
    gate: async (item, only) => {
      const gate = await w.gate(item, only)
      if (item !== undefined && !gate.exhausted()) await options.atGate?.()
      return gate
    },
    stopped: w.stopped, take: w.take, tend: w.tend, store: w.store,
    worker: async () => {
      worked.push(working)
      return { result: 'nothing to do', total_cost_usd: 0.01 }
    },
    onEvent: (e) => {
      if (e.kind === 'working') working = Number(e.item.native)
      if (e.kind === 'worked' && e.run.execution) void w.record(e.item, e.run.execution, e.seat)
    },
  })
  return { worked, said }
}

beforeEach(() => {
  clock = new TestClock(Date.UTC(2030, 0, 2, 12))
  state.now = clock.now
  state.rows.length = 0
  state.files.clear()
  state.ahead = 0
  state.percentUsed = 1
  state.slowly = async () => {}
})

const wired = () =>
  wire(config, role, 'o/state', { say: () => {}, warn: () => {} }, { root: tempDir('igor-cycle-sweep-') }, clock)

it('gives two Igors that both read the probe as due one item between them', async () => {
  due(ROLE)
  // Neither goes on from its gate until both have read the probe as due.
  let arrived = 0
  let open = () => {}
  const both = new Promise<void>((resolve) => {
    open = resolve
  })
  const atGate = async () => {
    if (++arrived === 2) open()
    await both
  }
  const igors = await clock.until(Promise.all([igor([1], { atGate }), igor([2], { atGate })]))
  expect(arrived).toBe(2)
  expect(igors.flatMap((i) => i.worked)).toHaveLength(1)
  expect(kinds('probe')).toHaveLength(2)
  expect(voided()).toEqual([kinds('probe')[1]!['id']])
})

describe('a probe, from the condition to its judgement', () => {
  // @scenario stuck-conditions: A probe that finds the fault gone leaves its rows in order
  // @scenario stuck-conditions: The count survives the process
  // The count is of the runs that met the condition, which the second process reads from the log.
  it('leaves its rows in the log in order, and a new process then takes work freely', async () => {
    due(ROLE)
    await clock.until(igor([1], { cycles: 3 }))
    const story = state.rows.slice(2).map((r) => r['kind'] ?? 'run')
    expect(story.filter((kind) => kind !== 'keepalive').slice(0, 4)).toEqual(['run', 'probe', 'run', 'judgement'])
    const [probe] = kinds('probe')
    expect(probe).toMatchObject({ occurrence: `${ROLE}-20`, item: 'github:o/r#1' })
    expect(kinds(undefined)[3]!['probes']).toEqual([probe!['id']])
    expect(kinds('judgement')).toMatchObject([{ verdict: 'clear', probes: [probe!['id']] }])
    // Nothing shows the probe row alive after its run row, though the process lives on.
    expect(story.lastIndexOf('keepalive')).toBeLessThan(story.lastIndexOf('run'))
    state.files.clear()
    expect((await clock.until(igor([1, 2]))).worked).toEqual([1, 2])
    expect(kinds('probe')).toHaveLength(1)
  })

  // @scenario stuck-conditions: A probe item's run row names each of its probe rows
  it('names every probe row of its item on the run row', async () => {
    due(SEAT)
    due(ROLE)
    await clock.until(igor([1]))
    expect(kinds('probe').map((r) => r['key'])).toEqual([ROLE, SEAT])
    expect(kinds(undefined).at(-1)!['probes']).toEqual(kinds('probe').map((r) => r['id']))
    expect(voided()).toEqual([])
  })

  // @scenario stuck-conditions: A held scope stops claims and bids, nothing else
  it("takes no item and bids for nothing while another Igor's probe runs, but still looks after the log", async () => {
    due(ROLE)
    due(SEAT)
    state.rows.push(
      { id: 'theirs', at: ago(1), kind: 'probe', key: ROLE, occurrence: `${ROLE}-20`, item: 'github:o/r#9', role: 'web' },
      { id: 'dead', at: ago(30), kind: 'probe', key: SEAT, occurrence: `${SEAT}-20`, item: 'github:o/r#8', role: 'docs' },
    )
    expect((await clock.until(igor([1, 2]))).worked).toEqual([])
    expect(kinds('probe')).toHaveLength(2)
    expect(voided()).toEqual(['dead'])
  })
})

it('names no probe row on a later run of an item that was once the probe', async () => {
  due(ROLE)
  await clock.until(igor([1]))
  state.files.clear()
  await clock.until(igor([1], { cycles: 2 }))
  expect(kinds(undefined).slice(3).map((r) => r['probes'])).toEqual([[kinds('probe')[0]!['id']], undefined])
})

describe('which item is the probe', () => {
  // @scenario stuck-conditions: The probe is not the item that tripped it
  // Here the item whose run opened the condition is gone, and the next one becomes the probe.
  it('is whichever item is next, though the one in work when it opened is gone', async () => {
    due(ROLE)
    expect((await clock.until(igor([7]))).worked).toEqual([7])
  })

  it.each([ROLE, SEAT])('passes over the item in work when it opened, for %s, and takes the next', async (key) => {
    due(key)
    expect((await clock.until(igor([20, 7]))).worked).toEqual([7])
    expect(kinds('probe').map((r) => r['item'])).toEqual(['github:o/r#7'])
  })

  // @scenario stuck-conditions: The only item an Igor could take may be the probe
  it.each([ROLE, SEAT])('is the item in work when it opened, for %s, where the Igor could take no other', async (key) => {
    due(key)
    expect((await clock.until(igor([20]))).worked).toEqual([20])
    expect(kinds('probe').map((r) => r['item'])).toEqual(['github:o/r#20'])
  })

  // @scenario stuck-conditions: The only item an Igor could take may be the probe
  it.each([
    ['triage declined', { declined: [7] }],
    ['a person stopped', { stopped: [7] }],
  ])('is that item where the only other one is one %s', async (_, options) => {
    due(ROLE)
    expect((await clock.until(igor([20, 7], options))).worked).toEqual([20])
  })

  it('is not that item where a person stopped it', async () => {
    due(ROLE)
    expect((await clock.until(igor([20], { stopped: [20] }))).worked).toEqual([])
    expect(kinds('probe')).toEqual([])
  })

  // @scenario stuck-conditions: The probe skips the item in work when the condition opened
  it('is not that item in a cycle where another was taken and came to no run', async () => {
    due(ROLE)
    const provision = async () => {
      throw new Error('no space left on device')
    }
    await clock.until(igor([20, 7], { trees: { provision } }))
    expect(kinds('probe').map((r) => r['item'])).toEqual(['github:o/r#7'])
    expect(voided()).toEqual([kinds('probe')[0]!['id']])
  })

  // @scenario stuck-conditions: Two items that each opened a condition do not bar each other
  it('is one of two items that were each in work when another condition opened', async () => {
    due(ROLE)
    due(SEAT)
    for (const r of state.rows) if (r['id'] === `${SEAT}-20`) r['item'] = 'github:o/r#21'
    expect((await clock.until(igor([20, 21]))).worked).toEqual([20])
    expect(kinds('probe').map((r) => r['key'])).toEqual([ROLE, SEAT])
  })

  // @scenario stuck-conditions: The only item an Igor could take may be the probe
  // One Igor can take only the item in work when the condition opened, and the other can take item 7 too.
  it('is one item between two Igors, though only one of them could take another', async () => {
    due(ROLE)
    let arrived = 0
    let open = () => {}
    const both = new Promise<void>((resolve) => {
      open = resolve
    })
    const atGate = async () => {
      if (++arrived === 2) open()
      await both
    }
    const igors = await clock.until(Promise.all([igor([20], { atGate }), igor([20, 7], { atGate })]))
    expect(kinds('probe').map((r) => r['item']).sort()).toEqual(['github:o/r#20', 'github:o/r#7'])
    expect(igors.flatMap((i) => i.worked)).toHaveLength(1)
    expect(voided()).toEqual([kinds('probe')[1]!['id']])
  })
})

describe('a probe item that comes to no run', () => {
  // @scenario stuck-conditions: A probe item whose worker cannot start voids its row
  it('ends its probe row where no tree could be made for its worker', async () => {
    due(ROLE)
    const provision = async () => {
      throw new Error('no space left on device')
    }
    const { worked } = await clock.until(igor([1], { trees: { provision } }))
    expect(worked).toEqual([])
    expect(voided()).toEqual([kinds('probe')[0]!['id']])
  })
})

describe('the gate and the record of one process', () => {
  const run = { outcome: 'nothing-to-do', changed: [], refusals: [], transcript: '', costUsd: 0, reason: '' } as unknown as ExecutionResult

  it('admits an item while a condition is only being counted', async () => {
    due(ROLE)
    state.rows.length = 1
    expect((await wired().then((w) => w.gate())).exhausted()).toBe(false)
  })

  it('offers no probe where the budget is spent, so that no bid is made for an item nobody can work', async () => {
    due(ROLE)
    state.percentUsed = 100
    const gate = await (await wired()).gate()
    expect(gate.exhausted()).toBe(true)
    expect(gate.condition).toBeUndefined()
    expect(gate.probes ?? []).toEqual([])
  })

  it('names no ended probe row on a run that was no probe', async () => {
    due(ROLE)
    const w = await wired()
    const taken = await clock.until(w.take([ROLE], 'github:o/r#1'))
    await taken!.release()
    await clock.until(w.record(issue(1), run, 'fleet'))
    expect(kinds(undefined).at(-1)!['probes']).toBeUndefined()
  })

  it('writes one row at a time, and waits 30 seconds at most for one that hangs', async () => {
    let writing = 0
    let most = 0
    state.slowly = async () => {
      most = Math.max(most, ++writing)
      await clock.sleep(1000)
      writing--
    }
    const w = await wired()
    await clock.until(Promise.all([1, 2, 3].map((n) => w.record(issue(n), run, 'fleet'))))
    expect(most).toBe(1)
    expect(state.rows).toHaveLength(3)

    let hangs = true
    state.slowly = async () => {
      if (hangs) {
        hangs = false
        await new Promise(() => {})
      }
    }
    const began = clock.now()
    void w.record(issue(4), run, 'fleet')
    await clock.until(w.record(issue(5), run, 'fleet'))
    expect(clock.now() - began).toBe(30_000)
  })
})

describe("on a clock too far off GitHub's", () => {
  it('stops the role itself, so that a cycle spends no triage on items it cannot take', async () => {
    due(ROLE)
    state.ahead = 3 * MINUTE
    const w = await wired()
    expect(await w.stopped()).toMatchObject({ key: ROLE })
    expect((await w.gate()).exhausted()).toBe(true)
  })

  // @scenario stuck-conditions: An Igor whose clock is 3 minutes off bids for no probe
  it('takes no probe item, says why, and still takes an item that probes nothing', async () => {
    due(ROLE)
    state.ahead = -3 * MINUTE
    const { worked, said } = await clock.until(igor([1]))
    expect(worked).toEqual([])
    expect(kinds('probe')).toEqual([])
    expect(said.join('\n')).toContain("3 minutes behind GitHub's")
    state.rows.length = 0
    state.files.clear()
    expect((await clock.until(igor([1]))).worked).toEqual([1])
  })
})
