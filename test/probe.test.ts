import { beforeEach, describe, expect, it } from 'vitest'
import type { SpendRecord } from '../src/budget.js'
import { CONDITION_DEFAULTS, conditionOf, type Condition } from '../src/conditions.js'
import { prober, type Prober, type Taken } from '../src/probe.js'
import { TestClock } from './clock.js'

/** What an Igor writes to the log to take, keep and judge a probe, with several sharing one log. */

const SECOND = 1_000
const MINUTE = 60 * SECOND
const NOON = Date.UTC(2030, 0, 2, 12)
const ROLE = 'role:web:commands'
const SEAT = 'seat:fleet:credential'

type Row = SpendRecord & Record<string, unknown>

let clock: TestClock
/** The execution log: each UTC day's rows, in the order the store accepted them. */
let days: Map<string, Row[]>
let ids = 0

const rows = (): Row[] => [...days.keys()].sort().flatMap((day) => days.get(day)!)
const kinds = (kind: string): Row[] => rows().filter((r) => r.kind === kind && r.void !== true)
const voids = (): Row[] => rows().filter((r) => r.void === true)
const file = (row: Record<string, unknown>, at: number): void => {
  const stamp = new Date(at).toISOString()
  const day = stamp.slice(0, 10)
  days.set(day, [...(days.get(day) ?? []), { id: `row-${++ids}`, at: stamp, ...row } as unknown as Row])
}
const condition = (key = ROLE): Condition | undefined =>
  conditionOf(rows(), key, CONDITION_DEFAULTS, clock.now(), key === SEAT ? 'A' : undefined)

interface Igor extends Prober {
  said: string[]
  /** A test replaces `append` or `read` to have GitHub misbehave for this Igor alone. */
  net: {
    append: (row: Record<string, unknown>, land: () => void) => Promise<void>
    read: () => Promise<SpendRecord[]>
    /** How far this Igor's clock is ahead of GitHub's. */
    ahead: number
    /** The credential the seat is set up with. */
    token: string
  }
}

function igor(over: { role?: string; ahead?: number } = {}): Igor {
  const said: string[] = []
  const net: Igor['net'] = {
    append: async (_row, land) => land(),
    read: async () => rows(),
    ahead: over.ahead ?? 0,
    token: 'A',
  }
  const mine = { now: () => clock.now() + net.ahead, sleep: clock.sleep }
  const made = prober({
    log: {
      read: () => net.read(),
      append: async (row) => {
        const at = mine.now()
        await net.append(row, () => file(row, at))
      },
      clockOffset: async () => net.ahead,
    },
    settings: CONDITION_DEFAULTS,
    role: over.role ?? 'web',
    seats: () => ['fleet'],
    seatProbeAt: async () => undefined,
    credentialOf: async () => net.token,
    out: { say: () => {}, warn: (line) => said.push(line) },
    clock: mine,
  })
  return { ...made, said, net }
}

/** Opens a condition whose first cooldown, 15 minutes, passed five minutes ago. */
function due(key = ROLE): void {
  for (const m of [30, 25, 20]) {
    file(
      { id: `${key}-${m}`, item: `o/r#${m}`, role: 'web', seat: 'fleet', cures: [key], ...(key === SEAT ? { tokenFingerprint: 'A' } : {}) },
      clock.now() - m * MINUTE,
    )
  }
}
/** The run row of a taken item: clean, unless told what it met. */
const ran = (taken: Taken, over: Record<string, unknown> = {}): void =>
  file({ item: 'o/r#1', role: 'web', seat: 'fleet', probes: taken.probes, ...over }, clock.now())
const never = new Promise<never>(() => {})
const refuse = async (): Promise<never> => {
  throw new Error('refused')
}

beforeEach(() => {
  clock = new TestClock(NOON)
  days = new Map()
})

describe('bidding', () => {
  // @scenario stuck-conditions: A probe row names its occurrence row's identifier
  // @scenario stuck-conditions: A probe row stands until the run row of its item
  // @scenario stuck-conditions: A due probe is taken
  it('appends a probe row, and takes the item once that row decides', async () => {
    due()
    const a = igor()
    const taken = await clock.until(a.bid([ROLE], 'o/r#1'))
    expect(kinds('probe')).toMatchObject([{ key: ROLE, occurrence: `${ROLE}-20`, item: 'o/r#1', role: 'web' }])
    expect(taken?.probes).toEqual([kinds('probe')[0]!.id])
    expect(condition()!.state).toBe('probing')
    ran(taken!)
    a.finish(taken!.probes)
    expect(condition()!.probe!.standing).toEqual([])
  })

  // @scenario stuck-conditions: The probe settle interval is 5 minutes 30 seconds
  // @scenario stuck-conditions: Every Igor waits the same probe intervals
  // @scenario role-config: Two roles with different intervals share the fixed timings
  it.each(['web', 'docs'])('rereads the log 5 minutes 30 seconds after the row lands, whatever the role, %s here', async (role) => {
    due(SEAT)
    const a = igor({ role })
    const read: number[] = []
    a.net.read = async () => {
      read.push(clock.now() - NOON)
      return rows()
    }
    a.net.append = async (_row, land) => {
      await clock.sleep(10 * SECOND)
      land()
    }
    await clock.until(a.bid([SEAT], 'o/r#1'))
    expect(read).toEqual([0, 10 * SECOND + 5.5 * MINUTE])
  })

  // @scenario stuck-conditions: Two Igors find the probe due together
  // @scenario stuck-conditions: One item, not a resumption
  // The passed cooldown lets one item through. It does not let the scope resume all its work.
  // @scenario stuck-conditions: A void row names the probe row it ends
  it('is won by the first row in the log, and the other Igor voids its own', async () => {
    due()
    const [a, b] = [igor(), igor()]
    const [won, lost] = await clock.until(Promise.all([a.bid([ROLE], 'o/r#1'), b.bid([ROLE], 'o/r#2')]))
    expect(won?.probes).toEqual([kinds('probe')[0]!.id])
    expect(lost).toBeUndefined()
    expect(kinds('probe').map((r) => r.item)).toEqual(['o/r#1', 'o/r#2'])
    expect(voids()).toMatchObject([{ key: ROLE, probe: kinds('probe')[1]!.id }])
    expect(condition()!.probe!.standing.map((p) => p.id)).toEqual(won!.probes)
    expect(await clock.until(b.bid([ROLE], 'o/r#3'))).toBeUndefined()
    expect(kinds('probe')).toHaveLength(2)
  })

  // @scenario stuck-conditions: Two bids from one process for one probe
  // @scenario stuck-conditions: Two processes of one role find the probe due together
  it.each([
    ['one process', (): [Igor, Igor] => { const one = igor(); return [one, one] }],
    ['two processes of one role', (): [Igor, Igor] => [igor(), igor()]],
  ])('is decided bid by bid, though both are of %s and for one item', async (_, make) => {
    due()
    const [a, b] = make()
    const taken = await clock.until(Promise.all([a.bid([ROLE], 'o/r#1'), b.bid([ROLE], 'o/r#1')]))
    expect(taken.map((t) => t?.probes)).toEqual([[kinds('probe')[0]!.id], undefined])
    expect(voids().map((r) => r['probe'])).toEqual([kinds('probe')[1]!.id])
  })

  // @scenario stuck-conditions: The probe settle interval covers a row stamped before midnight on a slow clock
  it('sees a row a slower clock filed before midnight, ahead of its own', async () => {
    clock = new TestClock(Date.UTC(2030, 0, 3) - 2 * MINUTE)
    due()
    // B's clock is 2.4 minutes ahead and A's 2.4 behind, each within the bound.
    const [a, b] = [igor({ ahead: -2.4 * MINUTE }), igor({ ahead: 2.4 * MINUTE })]
    a.net.append = async (_row, land) => {
      await clock.sleep(29 * SECOND)
      land()
    }
    // Igor A's read came before B's row landed. A then took four minutes to start appending its own row.
    let reads = 0
    a.net.read = async () => {
      const shown = rows()
      if (++reads === 1) await clock.sleep(4 * MINUTE)
      return shown
    }
    const bids = Promise.all([b.bid([ROLE], 'o/r#2'), a.bid([ROLE], 'o/r#1')])
    const [second, first] = await clock.until(bids)
    expect(kinds('probe').map((r) => [r.item, r.at.slice(0, 10)])).toEqual([['o/r#1', '2030-01-02'], ['o/r#2', '2030-01-03']])
    expect(second).toBeUndefined()
    expect(first).toBeDefined()
  })

  // @scenario stuck-conditions: One item probing two conditions
  it('bids for one key at a time, in key order, and voids every row where one is lost', async () => {
    due()
    due(SEAT)
    const landed: [string, number][] = []
    const a = igor()
    a.net.append = async (row, land) => {
      const bid = row['kind'] === 'probe' && row['void'] !== true
      if (bid) landed.push([String(row['key']), clock.now() - NOON])
      // Another Igor's row for the seat gets in just ahead of this one's.
      if (bid && row['key'] === SEAT) {
        file({ id: 'rival', kind: 'probe', key: SEAT, occurrence: `${SEAT}-20`, item: 'o/r#9', role: 'docs' }, clock.now())
      }
      land()
    }
    expect(await clock.until(a.bid([SEAT, ROLE], 'o/r#1'))).toBeUndefined()
    expect(landed).toEqual([[ROLE, 0], [SEAT, 5.5 * MINUTE]])
    expect(voids().map((r) => r['key']).sort()).toEqual([ROLE, SEAT])
    expect(condition()!.state).toBe('due')
    expect(condition(SEAT)!.probe!.holder!.id).toBe('rival')
  })

  // @scenario stuck-conditions: The bidding Igor still takes its probe item and bids for its further keys
  it('takes the item once its rows decide for every key', async () => {
    due()
    due(SEAT)
    const taken = await clock.until(igor().bid([ROLE, SEAT], 'o/r#1'))
    expect(taken?.probes).toEqual(kinds('probe').map((r) => r.id))
    expect(taken?.probes).toHaveLength(2)
  })

  // @scenario stuck-conditions: An append past its deadline counts as failed
  // @scenario stuck-conditions: A failed append takes no item
  it.each([
    ['fails', refuse],
    ['has no answer in 30 seconds', () => never],
  ])('takes no item where the append %s, and voids the row it tried to write', async (_, broken) => {
    due()
    const a = igor()
    a.net.append = async (row, land) => (row['kind'] === 'probe' && row['void'] !== true ? broken() : land())
    expect(await clock.until(a.bid([ROLE], 'o/r#1'))).toBeUndefined()
    expect(clock.now() - NOON).toBeLessThanOrEqual(30 * SECOND)
    expect(kinds('probe')).toEqual([])
    expect(voids()).toHaveLength(1)
    expect(condition()!.state).toBe('due')
  })

  // @scenario stuck-conditions: A probe row the state branch refused holds nothing
  it('leaves the probe due where the branch refuses the void row too', async () => {
    due()
    const a = igor()
    a.net.append = refuse
    expect(await clock.until(a.bid([ROLE], 'o/r#1'))).toBeUndefined()
    expect(rows()).toHaveLength(3)
    expect(condition()).toMatchObject({ state: 'due', count: 3 })
  })

  it('tries the void row three times, half a minute apart', async () => {
    due()
    const a = igor()
    const taken = await clock.until(a.bid([ROLE], 'o/r#1'))
    let refused = 0
    a.net.append = async (row, land) => (row['void'] === true && ++refused < 3 ? refuse() : land())
    const began = clock.now()
    await clock.until(taken!.release())
    expect(clock.now() - began).toBe(MINUTE)
    expect(voids()).toHaveLength(1)
  })

  it('writes nothing, and warns of nothing, where the condition has gone or is on another credential', async () => {
    const a = igor()
    expect(await clock.until(a.bid([ROLE], 'o/r#1'))).toBeUndefined()
    due(SEAT)
    a.net.token = 'B'
    expect(await clock.until(a.bid([SEAT], 'o/r#1'))).toBeUndefined()
    expect(rows()).toHaveLength(3)
    expect(a.said).toEqual([])
  })

  // @scenario stuck-conditions: A failed read or a lost claim voids the row
  it('voids its row where the reread fails, and where the item then has no run', async () => {
    due()
    const a = igor()
    let reads = 0
    a.net.read = async () => (++reads === 2 ? refuse() : rows())
    expect(await clock.until(a.bid([ROLE], 'o/r#1'))).toBeUndefined()
    expect(voids().map((r) => r['probe'])).toEqual([kinds('probe')[0]!.id])

    const taken = await clock.until(a.bid([ROLE], 'o/r#1'))
    await clock.until(taken!.release())
    expect(voids().map((r) => r['probe'])).toEqual(kinds('probe').map((r) => r.id))
    expect(condition()!.state).toBe('due')
  })

  it('takes no item where the condition cleared while it waited', async () => {
    due(SEAT)
    const a = igor()
    const bid = a.bid([SEAT], 'o/r#1')
    await clock.pass(MINUTE)
    file({ item: 'o/r#8', role: 'docs', seat: 'fleet', cures: [SEAT], tokenFingerprint: 'B' }, clock.now())
    expect(await clock.until(bid)).toBeUndefined()
    expect(voids()).toHaveLength(1)
  })

  // @scenario stuck-conditions: The probe skips the item in work when the condition opened
  it('never bids with the item in work when the condition opened', async () => {
    due()
    expect(await clock.until(igor().bid([ROLE], 'o/r#20'))).toBeUndefined()
    expect(kinds('probe')).toEqual([])
    expect(await clock.until(igor().bid([ROLE], 'o/r#25'))).toBeDefined()
  })

  // @scenario stuck-conditions: The only item an Igor could take may be the probe
  it('bids with that item where it is told there is no other', async () => {
    due()
    expect(await clock.until(igor().bid([ROLE], 'o/r#20', true))).toBeDefined()
  })

  // @scenario stuck-conditions: The probe skips the item in work when the condition opened
  // Item 20 was in work when the condition opened. The probe takes item 1 and finds the fault still
  // there, which starts the second cooldown.
  it('skips that item after a later cooldown too, and not the item of the last probe', async () => {
    due()
    const a = igor()
    const first = await clock.until(a.bid([ROLE], 'o/r#1'))
    ran(first!, { cures: [ROLE] })
    a.finish(first!.probes)
    await clock.pass(30 * MINUTE)
    expect(condition()).toMatchObject({ state: 'due', count: 4 })
    expect(await clock.until(a.bid([ROLE], 'o/r#20'))).toBeUndefined()
    expect(kinds('probe')).toHaveLength(1)
    expect(await clock.until(a.bid([ROLE], 'o/r#1'))).toBeDefined()
  })
})

describe('keeping a probe row alive', () => {
  const stamps = (probe: string): number[] =>
    rows().filter((r) => r.id === probe || (r.kind === 'keepalive' && r['probe'] === probe)).map((r) => (Date.parse(r.at) - NOON) / MINUTE)

  // @scenario stuck-conditions: A probe run longer than the lapse bound keeps its row
  // @scenario stuck-conditions: A role's intervals leave the keepalive interval unchanged
  it.each(['web', 'docs'])('appends a keepalive every five minutes for as long as the run goes on, in role %s', async (role) => {
    due(SEAT)
    const [a, other] = [igor({ role }), igor()]
    const taken = await clock.until(a.bid([SEAT], 'o/r#1'))
    for (let i = 0; i < 12; i++) {
      await clock.pass(10 * MINUTE)
      await clock.until(other.tend())
    }
    expect(stamps(taken!.probes[0]!)).toEqual([...Array(26).keys()].map((n) => n * 5))
    expect(voids()).toEqual([])
    expect(condition(SEAT)!.state).toBe('probing')
    a.finish(taken!.probes)
    await clock.pass(20 * MINUTE)
    expect(kinds('keepalive')).toHaveLength(25)
  })

  // @scenario stuck-conditions: A failed keepalive is tried again before the next is due
  it('tries a failed keepalive again until it lands', async () => {
    due()
    const [a, other] = [igor(), igor()]
    a.net.append = async (row, land) => {
      const since = clock.now() - NOON
      if (row['kind'] === 'keepalive' && since >= 5 * MINUTE && since < 7 * MINUTE) return refuse()
      land()
    }
    const taken = await clock.until(a.bid([ROLE], 'o/r#1'))
    await clock.pass(10 * MINUTE)
    await clock.until(other.tend())
    expect(stamps(taken!.probes[0]!)).toEqual([0, 7, 10, 15])
    expect(voids()).toEqual([])
  })

  it('gives a failed keepalive up once the next is due, and stops when told the row is over, however often', async () => {
    due()
    const a = igor()
    a.net.append = async (row, land) => {
      if (row['kind'] === 'keepalive' && clock.now() - NOON < 10 * MINUTE) return refuse()
      land()
    }
    const taken = await clock.until(a.bid([ROLE], 'o/r#1'))
    await clock.pass(5 * MINUTE)
    expect(stamps(taken!.probes[0]!)).toEqual([0, 10])
    a.finish(taken!.probes)
    a.finish(taken!.probes)
    await clock.pass(20 * MINUTE)
    expect(stamps(taken!.probes[0]!)).toEqual([0, 10])
  })

  // @scenario stuck-conditions: An Igor whose clock steps back during a probe run stops its keepalives
  it('appends none while its clock is off, and goes on once it is right again', async () => {
    due()
    const a = igor()
    const taken = await clock.until(a.bid([ROLE], 'o/r#1'))
    a.net.ahead = -10 * MINUTE
    await clock.pass(30 * MINUTE)
    expect(kinds('keepalive')).toHaveLength(1)
    a.net.ahead = 0
    await clock.pass(5 * MINUTE)
    expect(kinds('keepalive')).toHaveLength(2)
    ran(taken!, { cures: [ROLE] })
    expect(condition()!.count).toBe(4)
  })
})

describe('ending the probe row of an Igor that stopped', () => {
  /** An Igor that took the probe and died: its row stands, and nothing keeps it alive. */
  const died = (minutesAgo: number, key = ROLE): void =>
    file({ id: 'dead', kind: 'probe', key, occurrence: `${key}-20`, item: 'o/r#7', role: 'web' }, clock.now() - minutesAgo * MINUTE)

  // @scenario stuck-conditions: A dead Igor's row lapses once another Igor voids it
  // @scenario stuck-conditions: A row whose Igor died lapses
  // @scenario stuck-conditions: A role's intervals leave the probe lapse bound unchanged
  it.each(['web', 'docs'])('voids it once its newest stamp is more than 20 minutes old, in role %s', async (role) => {
    due(SEAT)
    died(4, SEAT)
    file({ kind: 'keepalive', key: SEAT, probe: 'dead' }, clock.now())
    const a = igor({ role })
    await clock.pass(20 * MINUTE)
    await clock.until(a.tend())
    expect(voids()).toEqual([])
    await clock.pass(SECOND)
    await clock.until(a.tend())
    expect(voids()).toMatchObject([{ key: SEAT, probe: 'dead' }])
    expect(condition(SEAT)!.state).toBe('due')
  })

  // @scenario stuck-conditions: A stale row holds its scope until a void row lands
  it('leaves it holding the scope where the void row does not land, for the next Igor to void', async () => {
    due()
    died(25)
    const [a, b] = [igor(), igor()]
    a.net.append = refuse
    await clock.until(a.tend())
    expect(condition()!.state).toBe('probing')
    await clock.until(b.tend())
    expect(condition()!.state).toBe('due')
  })

  // @scenario stuck-conditions: An Igor working a probe item does not void its own row
  it('never voids the row of an item it is still working', async () => {
    due()
    const a = igor()
    a.net.append = async (row, land) => (row['kind'] === 'keepalive' ? refuse() : land())
    await clock.until(a.bid([ROLE], 'o/r#1'))
    await clock.pass(25 * MINUTE)
    await clock.until(a.tend())
    expect(voids()).toEqual([])
  })

  it("leaves the probe rows of a role that isn't its own, or of a seat it doesn't draw on", async () => {
    due()
    died(25)
    file({ id: 'spare', item: 'o/r#9', role: 'web', seat: 'spare', cures: ['seat:spare:token'] }, clock.now())
    await clock.until(igor({ role: 'docs' }).tend())
    expect(voids()).toEqual([])
  })

  // @scenario stuck-conditions: A probe row whose run row and void row are both refused holds the scope until its lapse
  it('voids its own row at the lapse where no row could end it before', async () => {
    due()
    const a = igor()
    const taken = await clock.until(a.bid([ROLE], 'o/r#1'))
    a.net.append = refuse
    await clock.until(taken!.release())
    expect(condition()!.state).toBe('probing')
    a.net.append = async (_row, land) => land()
    await clock.pass(21 * MINUTE)
    await clock.until(a.tend())
    expect(voids().map((r) => r['probe'])).toEqual(taken!.probes)
    expect(condition()).toMatchObject({ state: 'due', count: 3 })
  })

  // @scenario stuck-conditions: A reader's clock within the skew does not lapse a live row
  it("leaves a live row alone at its oldest, on a clock five minutes ahead of its Igor's", async () => {
    due()
    // The writer's clock is 2.5 minutes behind GitHub's and the reader's 2.5 ahead. The
    // row's newest stamp in the log is 10 minutes old, and the keepalive after it is 30 seconds late.
    died(10.5 + 2.5)
    const a = igor({ ahead: 2.5 * MINUTE })
    await clock.until(a.tend())
    expect(a.said).toEqual([])
    expect(voids()).toEqual([])
  })

  // @scenario stuck-conditions: An Igor whose clock is off voids no other Igor's row
  it("voids no other Igor's row while its own clock is off", async () => {
    due()
    died(2)
    const a = igor({ ahead: 30 * MINUTE })
    await clock.until(a.tend())
    expect(voids()).toEqual([])
    expect(a.said).toEqual([expect.stringContaining('30 minutes ahead')])
  })
})

describe('judging', () => {
  const judgements = () => kinds('judgement')
  const cleanRun = async (a: Igor): Promise<Taken> => {
    const taken = await clock.until(a.bid([ROLE], 'o/r#1'))
    ran(taken!)
    a.finish(taken!.probes)
    return taken!
  }
  /** A second probe row of the cooldown. Filed by hand, since nothing bids once a run row has settled it. */
  const beside = (): void =>
    file({ id: 'beside', kind: 'probe', key: ROLE, occurrence: `${ROLE}-20`, item: 'o/r#2', role: 'web' }, clock.now())

  // @scenario stuck-conditions: A read before the probe settle interval judges nothing
  it('waits 5 minutes 30 seconds after first seeing the outcome, then clears the condition', async () => {
    due()
    const a = igor()
    const taken = await cleanRun(a)
    await clock.until(a.tend())
    await clock.pass(5.5 * MINUTE - 1)
    await clock.until(a.tend())
    expect(judgements()).toEqual([])
    expect(condition()!.state).toBe('judging')
    await clock.pass(1)
    await clock.until(a.tend())
    expect(judgements()).toMatchObject([{ key: ROLE, occurrence: `${ROLE}-20`, verdict: 'clear', probes: taken.probes }])
    expect(condition()).toBeUndefined()
    await clock.until(a.tend())
    expect(judgements()).toHaveLength(1)
  })

  it('waits the interval out in a process that ends after one item', async () => {
    due()
    const a = igor()
    await cleanRun(a)
    const began = clock.now()
    await clock.until(a.settle())
    expect(judgements()).toHaveLength(1)
    expect(clock.now() - began).toBe(5.5 * MINUTE)
    const now = clock.now()
    await clock.until(a.settle())
    expect(clock.now()).toBe(now)
  })

  it('judges every outcome before it is done, those seen later too', async () => {
    due()
    due(SEAT)
    const a = igor()
    await cleanRun(a)
    await clock.until(a.tend())
    const seat = await clock.until(a.bid([SEAT], 'o/r#2'))
    ran(seat!)
    a.finish(seat!.probes)
    await clock.until(a.settle())
    expect(judgements().map((r) => r['key'])).toEqual([ROLE, SEAT])
  })

  // @scenario stuck-conditions: A judgement row lists the probe rows it judged
  it('names every probe row of the cooldown, however each ended', async () => {
    due()
    const [a, b] = [igor(), igor()]
    const [won] = await clock.until(Promise.all([a.bid([ROLE], 'o/r#1'), b.bid([ROLE], 'o/r#2')]))
    ran(won!)
    a.finish(won!.probes)
    await clock.until(a.settle())
    expect(judgements()).toMatchObject([{ verdict: 'clear', probes: kinds('probe').map((r) => r.id) }])
  })

  // @scenario stuck-conditions: A judging read shows a probe row landed before it
  // @scenario stuck-conditions: A probe item still running is judged with the others
  it('judges nothing while a probe row of the cooldown stands, and then judges its run with the rest', async () => {
    due()
    const [a, b] = [igor(), igor()]
    const taken = await cleanRun(a)
    beside()
    await clock.until(b.tend())
    await clock.pass(6 * MINUTE)
    await clock.until(b.tend())
    await clock.until(b.settle())
    expect(judgements()).toEqual([])
    file({ item: 'o/r#2', role: 'web', cures: [ROLE], probes: ['beside'] }, clock.now())
    await clock.until(b.tend())
    expect(judgements()).toMatchObject([{ verdict: 'stop', probes: [...taken.probes, 'beside'] }])
    expect(condition()).toMatchObject({ count: 4, state: 'open' })
  })

  it('judges from a read of its own, not from the one that found the cooldown ready', async () => {
    due()
    const a = igor()
    await cleanRun(a)
    await clock.until(a.tend())
    await clock.pass(6 * MINUTE)
    let reads = 0
    a.net.read = async () => {
      if (++reads === 2) beside()
      return rows()
    }
    await clock.until(a.tend())
    expect(reads).toBe(2)
    expect(judgements()).toEqual([])
  })

  // @scenario stuck-conditions: A judging read that fails judges nothing
  it('judges nothing from a read that failed', async () => {
    due()
    const a = igor()
    await cleanRun(a)
    await clock.until(a.tend())
    await clock.pass(6 * MINUTE)
    let reads = 0
    a.net.read = async () => (++reads === 2 ? refuse() : rows())
    await clock.until(a.tend())
    expect(reads).toBe(2)
    expect(judgements()).toEqual([])
    expect(a.said).toEqual([expect.stringContaining('refused')])
  })

  // @scenario stuck-conditions: A judgement row that fails to land is written again
  it('is written again by any Igor that finds none', async () => {
    due()
    const [a, b] = [igor(), igor()]
    await cleanRun(a)
    await clock.until(Promise.all([a.tend(), b.tend()]))
    await clock.pass(6 * MINUTE)
    a.net.append = refuse
    await clock.until(a.tend())
    expect(judgements()).toEqual([])
    await clock.until(b.tend())
    expect(judgements()).toHaveLength(1)
  })

  // @scenario stuck-conditions: An Igor whose clock is 3 minutes ahead judges no cooldown
  it('is not made on a clock three minutes ahead', async () => {
    due()
    await cleanRun(igor())
    const a = igor({ ahead: 3 * MINUTE })
    await clock.until(a.tend())
    await clock.pass(6 * MINUTE)
    await clock.until(a.tend())
    expect(judgements()).toEqual([])
    expect(a.said).toEqual([expect.stringContaining('3 minutes ahead')])
  })
})

describe('the clock', () => {
  // @scenario stuck-conditions: An Igor whose clock is off writes the offset to its output
  it('bids for no probe three minutes off, and says how far off it is', async () => {
    due()
    const a = igor({ ahead: -3 * MINUTE })
    expect(await clock.until(a.bid([ROLE], 'o/r#1'))).toBeUndefined()
    expect(rows()).toHaveLength(3)
    expect(a.said).toEqual([expect.stringContaining("3 minutes behind GitHub's")])
  })

  // @scenario stuck-conditions: An Igor whose clock is 1 minute off bids as usual
  it.each([1, 2.5])('bids as usual %s minutes off', async (minutes) => {
    due()
    expect(await clock.until(igor({ ahead: minutes * MINUTE }).bid([ROLE], 'o/r#1'))).toBeDefined()
  })
})
