import { describe, expect, it, vi } from 'vitest'
import type { Candidate, Source, Tracker } from '../src/adapter.js'
import { budgetGate, type Gate, type Seat } from '../src/budget.js'
import { boundsForSeats, type Observation } from '../src/capacity.js'
import { noCapacity } from '../src/handoff.js'
import type { Condition } from '../src/conditions.js'
import type { Role } from '../src/role.js'

/** The state branch, in memory: the watermark and the deferrals read back, the decision record kept. */
const stored = new Map<string, unknown>()
const recorded: Record<string, unknown>[] = []
vi.mock('../src/state.js', () => ({
  readState: async (_repo: string, path: string) => stored.get(path),
  writeState: async (_repo: string, path: string, value: unknown) => {
    stored.set(path, value)
    return true
  },
  appendRecord: async (_repo: string, _path: string, record: Record<string, unknown>) => {
    recorded.push(record)
  },
}))

const { UNTRIAGED_CONDITION } = await import('../src/loop.js')
const { planCycle } = await import('./seated.js')
const { triageBatch } = await import('../src/triage.js')

/** Passed to every cycle, so nothing here reads the real clock. */
const NOW = Date.UTC(2030, 0, 1, 12)
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString()

const candidate = (n: number): Candidate =>
  ({
    id: `github:o/r#${n}`, tracker: 'github', repo: 'o/r', native: String(n), url: '', title: 'A bug',
    body: '', author: 'reporter', state: 'open', labels: [], assignees: [], holders: [], paths: [],
    createdAt: ago(30), updatedAt: ago(30), ageDays: 0, idleDays: 0,
  }) as Candidate

const role = (name: string): Role =>
  ({
    name, sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue' } as Source], lane: {},
    instructions: [], reviewers: [], allow: ['comment'], settleSeconds: 0, cooldownMinutes: 60, pollMinutes: 10,
  }) as unknown as Role

function deps(items: Candidate[]) {
  const tracker = {
    name: 'github',
    holder: 'igor:x',
    holderField: { holds: 'list', distinctFromAssignee: true },
    directed: async () => [],
    search: async () => items,
    commentsSince: async () => [],
  } as unknown as Tracker
  return { tracker, codeHost: {}, trees: {}, destination: 'o/state' } as never
}

const asked: string[][] = []
const triage: typeof triageBatch = async (cs) => {
  asked.push(cs.map((c) => c.native))
  return {
    results: cs.map((c) => ({ candidate: c, verdict: { outcome: 'proceed' as const, reason: 'go', stage: 'model' as const } })),
    failures: [],
    costUsd: 0,
    costUnreported: 0,
  }
}

const commandsRefused: Condition = {
  key: 'role:web:commands',
  scope: { kind: 'role', name: 'web' },
  count: 3,
  first: ago(40),
  last: ago(10),
  state: 'open',
  probeAt: ago(-5),
  next: { by: 'item', at: ago(-5) },
}

/** A gate that hands over a seat, so the only thing that can stop a cycle is the one under test. */
const open: Gate = { exhausted: () => false, reason: 'test' }

function reset(): void {
  stored.clear()
  recorded.length = 0
  asked.length = 0
}

describe('a role stopped on a condition takes no work', () => {
  it('asks the model about nothing and claims nothing, and its items wait rather than being passed over', async () => {
    reset()
    const report = await planCycle(deps([candidate(1), candidate(2)]), role('web'), {
      now: NOW, identity: 'igor-web', triage, budget: open, stopped: async () => commandsRefused,
    })

    expect(asked).toEqual([])
    expect(report.toClaim).toEqual([])
    expect(report.condition?.key).toBe('role:web:commands')
    expect(report.untriaged.map((u) => u.reason)).toEqual([UNTRIAGED_CONDITION, UNTRIAGED_CONDITION])
    // An untriaged item holds the discovery watermark below it, so it is read again once the
    // condition clears.
    const after = await planCycle(deps([candidate(1), candidate(2)]), role('web'), {
      now: NOW, identity: 'igor-web', triage, budget: open, stopped: async () => undefined,
    })
    expect(after.fresh).toBe(2)
    expect(asked).toEqual([['1', '2']])
  })

  it('leaves a role that shares nothing with it working', async () => {
    reset()
    const report = await planCycle(deps([candidate(1)]), role('docs'), {
      now: NOW, identity: 'igor-docs', triage, budget: open, stopped: async () => undefined,
    })

    expect(asked).toEqual([['1']])
    expect(report.toClaim).toHaveLength(1)
    expect(report.condition).toBeUndefined()
  })
})

describe('an operator tells the four idle reasons apart from the record alone', () => {
  const record = async (items: Candidate[], options: Parameters<typeof planCycle>[2]) => {
    reset()
    await planCycle(deps(items), role('web'), { now: NOW, identity: 'igor-web', triage, ...options })
    return recorded
  }

  // @scenario stuck-conditions: The record says which kind of idle this is
  it('a condition names its key, its cure and when the probe is due, even with nothing to do', async () => {
    const rows = await record([], { budget: open, stopped: async () => commandsRefused })
    expect(rows).toHaveLength(1)
    expect(rows[0]?.['condition']).toMatchObject({
      key: 'role:web:commands', state: 'open', count: 3, since: ago(40), probeAt: ago(-5),
    })
    expect(String((rows[0]?.['condition'] as { cure: string }).cure)).toContain('`commands`')
    expect(rows[0]?.['heldSeats']).toBeUndefined()
  })

  it('an exhausted budget is held seats that ran out, with no condition', async () => {
    const spent: Gate = { exhausted: () => true, blocked: 'spent', reason: 'spent' }
    const rows = await record([candidate(1)], { budget: spent, stopped: async () => undefined })
    expect(rows[0]?.['heldSeats']).toMatchObject({ blocked: 'spent' })
    expect(rows[0]?.['condition']).toBeUndefined()
  })

  it("pacing holds the seats at the role's own share, with no condition", async () => {
    const share: Gate = { exhausted: () => true, blocked: 'share', reason: 'share' }
    const rows = await record([candidate(1)], { budget: share, stopped: async () => undefined })
    expect(rows[0]?.['heldSeats']).toMatchObject({ blocked: 'share' })
    expect(rows[0]?.['condition']).toBeUndefined()
  })

  it('an empty queue writes no record at all', async () => {
    const rows = await record([], { budget: open, stopped: async () => undefined })
    expect(rows).toEqual([])
  })

  /**
   * The gate as `igor serve` builds it, over seats whose usage cannot be read live and is taken
   * from the observations recorded for them. A line is 100% less the reserve times the share
   * of the window still left. At `NOW` half the week is left, so a reserve of 0.5 puts a week's
   * line at 75%. `a` and `b` are read at 80%, past that line. `refused` holds a refusal of its
   * week. Nothing has read `quiet`.
   */
  const gateOver = (ids: string[]): Gate => {
    const seats: Seat[] = ids.map((id) => ({ id, reserve: 0.5, roles: ['web'], tokenEnv: 'T' }))
    const resetsAt = new Date(NOW + 3.5 * 24 * 3_600_000).toISOString()
    const row = (seat: string, window: 'session' | 'week', percentUsed: number, source: 'stream' | 'limit'): Observation => ({
      at: ago(30), seat, window, percentUsed, source,
      resetsAt: window === 'week' ? resetsAt : new Date(NOW + 3_600_000).toISOString(),
    })
    const observations = [
      ...['a', 'b'].flatMap((id) => [row(id, 'session', 5, 'stream'), row(id, 'week', 80, 'stream')]),
      row('refused', 'session', 5, 'stream'), row('refused', 'week', 100, 'limit'),
    ].filter((o) => ids.includes(o.seat))
    const now = new Date(NOW).toISOString()
    return budgetGate(
      { seats, faults: [] },
      { name: 'web' },
      seats.map((seat) => ({ seat, error: 'no subscription', unmeasured: true as const })),
      [],
      boundsForSeats(observations, [], seats, now),
      now,
    )
  }
  const held = async (ids: string[]) => {
    const gate = gateOver(ids)
    const rows = await record([candidate(1)], { budget: gate, stopped: async () => undefined })
    const seats = rows[0]?.['heldSeats'] as Parameters<typeof noCapacity>[0]
    return { gate, seats, sentence: noCapacity(seats, NOW) }
  }

  // The record says whether the seats were holding back or had run out.
  // @scenario seat-budget: The record says which
  it('seats at their lines are recorded as holding back, not as run out', async () => {
    const { gate, seats, sentence } = await held(['a', 'b'])
    expect(seats).toMatchObject({
      blocked: 'holding',
      passedOver: [{ seat: 'a', verdict: 'holding' }, { seat: 'b', verdict: 'holding' }],
    })
    expect(gate.reason).toBe('every seat serving role "web" is holding back at its reserve line')
    expect(sentence).toContain('is holding back its reserve, back around')
    expect(sentence).not.toContain('used up')
  })

  // @scenario seat-budget: Seats passed over for different reasons are each named
  it('a seat at its line and a refused seat are each named with their own reason', async () => {
    const { gate, seats, sentence } = await held(['a', 'refused'])
    expect(seats.passedOver).toEqual([{ seat: 'a', verdict: 'holding' }, { seat: 'refused', verdict: 'spent' }])
    expect(sentence).toContain("none of the role's seats can take work — a is holding back its reserve; refused has run out. One is back")
    expect(sentence).not.toContain('the budget')
    expect(gate.reason).toMatch(/^no seat serving role "web" could be used: a — .*; refused — /)
  })

  // @scenario seat-budget: A seat nothing has read is named as unread
  it('a seat at its line and a reserved seat nothing has read are each named with their own reason', async () => {
    const { gate, seats, sentence } = await held(['a', 'quiet'])
    expect(seats.passedOver).toEqual([{ seat: 'a', verdict: 'holding' }, { seat: 'quiet', verdict: 'unread' }])
    expect(gate.reason).toMatch(/^no seat serving role "web" could be used: a — .*; quiet — /)
    expect(sentence).toContain('a is holding back its reserve; nothing has read quiet')
    expect(sentence).not.toContain('used up')
  })

  it('orders no seat against the one hour a role has', () => {
    // The gate gives a role one hour, the earliest return it knows. Here `a` ran out and named
    // no return, so the hour would be `b`'s. Nothing says `a` is back later than that, so the
    // sentence does not call `b` the first.
    const sentence = noCapacity({
      blocked: 'spent', resetAt: new Date(NOW + 17 * 3_600_000).toISOString(), resetApproximate: true,
      passedOver: [{ seat: 'a', verdict: 'spent' }, { seat: 'b', verdict: 'holding' }],
    }, NOW)
    expect(sentence).toBe(
      "none of the role's seats can take work — a has run out; b is holding back its reserve. " +
        'One is back around 2030-01-02 05:00 UTC (in about 17 hours)',
    )
    expect(noCapacity({
      blocked: 'holding', passedOver: [{ seat: 'a', verdict: 'holding' }, { seat: 'b', verdict: 'unread' }],
    }, NOW)).toBe("none of the role's seats can take work — a is holding back its reserve; nothing has read b. When one returns is not known")
  })

  it('a seat whose readings have all reset is recorded as unread, not as at its line or refused', async () => {
    // Both of `a`'s readings are from before `NOW`'s windows began, so neither stands.
    const seat: Seat = { id: 'a', reserve: 0.5, roles: ['web'], tokenEnv: 'T' }
    const now = new Date(NOW).toISOString()
    const old = (window: 'session' | 'week', percentUsed: number, source: 'stream' | 'limit'): Observation => ({
      at: ago(60 * 24 * 9), seat: 'a', window, percentUsed, source, resetsAt: ago(60 * 24 * 8),
    })
    const gate = budgetGate(
      { seats: [seat], faults: [] },
      { name: 'web' },
      [{ seat, error: 'no subscription', unmeasured: true }],
      [],
      boundsForSeats([old('session', 100, 'limit'), old('week', 90, 'stream')], [], [seat], now),
      now,
    )
    const rows = await record([candidate(1)], { budget: gate, stopped: async () => undefined })
    expect(rows[0]?.['heldSeats']).toMatchObject({ blocked: 'unread', passedOver: [{ seat: 'a', verdict: 'unread' }] })
  })
})
