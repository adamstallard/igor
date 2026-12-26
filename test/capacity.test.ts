import { describe, expect, it } from 'vitest'
import {
  CAPACITY_PATH,
  WINDOW_LENGTH,
  boundsForSeats,
  whyNoFigure,
  capacityFor,
  capacityFrom,
  currentInstance,
  instanceBounds,
  loadObservations,
  recordObservation,
  resolveReset,
  spendInInstance,
  sessionlessSince,
  spentFor,
  standingReading,
  type Observation,
} from '../src/capacity.js'
import { parseOrgBudget, type SpendRecord } from '../src/budget.js'
import type { appendRecord } from '../src/state.js'

/** A `write` that captures what it was called with, instead of touching `appendRecord`. */
function fakeWrite(): {
  write: typeof appendRecord
  calls: { path: string; record: Record<string, unknown>; message: string }[]
} {
  const calls: { path: string; record: Record<string, unknown>; message: string }[] = []
  const write: typeof appendRecord = async (_destination, path, record, message) => {
    calls.push({ path, record, message })
  }
  return { write, calls }
}

describe('recording an observation', () => {
  it('records a usage reading and a limit error as the same shape', async () => {
    const sessionAt = '2026-09-13T12:00:00.000Z'
    const sessionPhrase = 'Sep 13 at 8pm (America/Los_Angeles)'
    const sessionResolved = resolveReset(sessionPhrase, sessionAt)
    if (sessionResolved === undefined) throw new Error('expected the session phrase to resolve')
    const usageObs: Observation = {
      at: sessionAt,
      seat: 'adam',
      window: 'session',
      percentUsed: 17,
      resetsAt: sessionResolved,
      resetsPhrase: sessionPhrase,
      source: 'usage',
    }

    const weekAt = '2026-09-13T20:05:00.000Z'
    const weekPhrase = 'Sep 18 at 4pm (America/Los_Angeles)'
    const weekResolved = resolveReset(weekPhrase, weekAt)
    if (weekResolved === undefined) throw new Error('expected the week phrase to resolve')
    const limitObs: Observation = {
      at: weekAt,
      seat: 'adam',
      window: 'week',
      percentUsed: 100,
      resetsAt: weekResolved,
      resetsPhrase: weekPhrase,
      source: 'limit',
    }

    const { write, calls } = fakeWrite()
    await recordObservation('o/r', usageObs, write)
    await recordObservation('o/r', limitObs, write)

    expect(calls[0]?.path).toBe(CAPACITY_PATH)
    expect(calls[1]?.path).toBe(CAPACITY_PATH)
    expect(Object.keys(calls[0]?.record ?? {}).sort()).toEqual(Object.keys(calls[1]?.record ?? {}).sort())
    expect(calls[0]?.record).toEqual(usageObs)
    expect(calls[1]?.record).toEqual(limitObs)
  })

  it('records an unresolvable reset with its phrase and no instant', async () => {
    const obs: Observation = {
      at: '2026-09-13T20:00:00.000Z',
      seat: 'adam',
      window: 'week',
      percentUsed: 42,
      resetsPhrase: 'sometime next week, probably',
      source: 'usage',
    }
    const { write, calls } = fakeWrite()
    await recordObservation('o/r', obs, write)

    expect('resetsAt' in (calls[0]?.record ?? {})).toBe(false)
    expect(calls[0]?.record['resetsPhrase']).toBe('sometime next week, probably')
  })

  it('keeps a per-model observation scoped to its model, not the all-models week', async () => {
    const obs: Observation = {
      at: '2026-09-13T00:00:00.000Z',
      seat: 'adam',
      window: 'week',
      percentUsed: 0,
      source: 'usage',
      model: 'Fable',
    }
    const { write, calls } = fakeWrite()
    await recordObservation('o/r', obs, write)

    expect(calls[0]?.record['model']).toBe('Fable')
    expect(calls[0]?.record['window']).toBe('week')
  })

  it('appends a second observation for the same seat and window rather than replacing the first', async () => {
    let log = ''
    const write: typeof appendRecord = async (_destination, _path, record) => {
      log += `${JSON.stringify(record)}\n`
    }
    const read = async (path: string) => (path === CAPACITY_PATH ? log : undefined)

    await recordObservation('o/r', { at: 't1', seat: 'adam', window: 'session', percentUsed: 10, source: 'usage' }, write)
    await recordObservation('o/r', { at: 't2', seat: 'adam', window: 'session', percentUsed: 20, source: 'usage' }, write)

    const rows = await loadObservations(read)
    expect(rows.map((r) => r.percentUsed)).toEqual([10, 20])
    expect(rows[0]).toEqual({ at: 't1', seat: 'adam', window: 'session', percentUsed: 10, source: 'usage' })
  })
})

describe('resolving a reset phrase', () => {
  // The three phrases actually observed, read from a moment before all of them.
  const BEFORE = '2026-09-01T00:00:00.000Z'

  it('resolves "Sep 13 at 8pm (America/Los_Angeles)"', () => {
    expect(resolveReset('Sep 13 at 8pm (America/Los_Angeles)', BEFORE)).toBe('2026-09-14T03:00:00.000Z')
  })

  it('resolves "Sep 15 at 2:30pm (America/Los_Angeles)", a :30 minute', () => {
    expect(resolveReset('Sep 15 at 2:30pm (America/Los_Angeles)', BEFORE)).toBe('2026-09-15T21:30:00.000Z')
  })

  it('resolves "Sep 18 at 4pm (America/Los_Angeles)"', () => {
    expect(resolveReset('Sep 18 at 4pm (America/Los_Angeles)', BEFORE)).toBe('2026-09-18T23:00:00.000Z')
  })

  it('tells am from pm', () => {
    expect(resolveReset('Jan 5 at 9am (UTC)', '2026-01-01T00:00:00.000Z')).toBe('2026-01-05T09:00:00.000Z')
    expect(resolveReset('Jan 5 at 9pm (UTC)', '2026-01-01T00:00:00.000Z')).toBe('2026-01-05T21:00:00.000Z')
  })

  it('resolves midnight and noon, the 12am/12pm edge', () => {
    expect(resolveReset('Jan 1 at 12am (UTC)', '2025-12-01T00:00:00.000Z')).toBe('2026-01-01T00:00:00.000Z')
    expect(resolveReset('Jun 1 at 12pm (UTC)', '2026-05-01T00:00:00.000Z')).toBe('2026-06-01T12:00:00.000Z')
  })

  it('rolls over the year when the date has already passed this year', () => {
    // A reset is always in the future, so "Jan 2" read on "Dec 30" means next January.
    expect(resolveReset('Jan 2 at 9am (UTC)', '2026-12-30T00:00:00.000Z')).toBe('2027-01-02T09:00:00.000Z')
  })

  // 6:30am is a reset time this account really sees, and these are the two days a year the
  // zone's offset changes underneath it.
  it('resolves a 6:30am reset on the day the clocks spring forward', () => {
    expect(resolveReset('Mar 8 at 6:30am (America/Los_Angeles)', '2026-03-01T00:00:00.000Z')).toBe(
      '2026-03-08T13:30:00.000Z',
    )
  })

  it('resolves a 6:30am reset on the day the clocks fall back', () => {
    expect(resolveReset('Nov 1 at 6:30am (America/Los_Angeles)', '2026-10-25T00:00:00.000Z')).toBe(
      '2026-11-01T14:30:00.000Z',
    )
  })

  it('is unresolvable for an hour a spring-forward skipped', () => {
    expect(resolveReset('Mar 8 at 2:30am (America/Los_Angeles)', '2026-03-01T00:00:00.000Z')).toBeUndefined()
  })

  it('is unresolvable for an hour a fall-back ran twice', () => {
    expect(resolveReset('Nov 1 at 1:30am (America/Los_Angeles)', '2026-10-25T00:00:00.000Z')).toBeUndefined()
  })

  it('is unresolvable for a day the month does not have, rather than the next month', () => {
    expect(resolveReset('Feb 30 at 9am (UTC)', '2026-02-01T00:00:00.000Z')).toBeUndefined()
  })

  // Guards Temporal does not supply: `overflow: 'reject'` admits hour 0 and hour 13, which no
  // 12-hour clock face has.
  it('is unresolvable for an hour off the 12-hour clock face', () => {
    expect(resolveReset('Sep 13 at 0am (UTC)', BEFORE)).toBeUndefined()
    expect(resolveReset('Sep 13 at 0pm (UTC)', BEFORE)).toBeUndefined()
    expect(resolveReset('Sep 13 at 13am (UTC)', BEFORE)).toBeUndefined()
    expect(resolveReset('Sep 13 at 13pm (UTC)', BEFORE)).toBeUndefined()
  })

  it('is unresolvable for a day no month has, or a minute past :59', () => {
    expect(resolveReset('Sep 0 at 9am (UTC)', BEFORE)).toBeUndefined()
    expect(resolveReset('Sep 32 at 9am (UTC)', BEFORE)).toBeUndefined()
    expect(resolveReset('Sep 13 at 8:60pm (UTC)', BEFORE)).toBeUndefined()
  })

  it('is unresolvable when `at` is not an ISO instant', () => {
    expect(resolveReset('Sep 13 at 8pm (UTC)', 't1')).toBeUndefined()
    expect(resolveReset('Sep 13 at 8pm (UTC)', '')).toBeUndefined()
  })

  it('is unresolvable for a zone Intl does not know', () => {
    expect(resolveReset('Sep 13 at 8pm (Mars/Standard)', BEFORE)).toBeUndefined()
  })

  it('is unresolvable for junk input', () => {
    expect(resolveReset('sometime next week, probably', BEFORE)).toBeUndefined()
    expect(resolveReset('', BEFORE)).toBeUndefined()
  })
})

// One session instance: 16:30 → 21:30 on 15 Sep. A session lasts five hours, as `seat-budget`'s
// *A window's length and schedule are fixed in code* has it.
const INSTANCE_START = '2026-09-15T16:30:00.000Z'
const INSTANCE_END = '2026-09-15T21:30:00.000Z'

function spend(at: string, costUsd: number, seat = 'adam'): SpendRecord {
  return { at, seat, role: 'triage', costUsd }
}

function observed(fields: Partial<Observation> = {}): Observation {
  return {
    at: '2026-09-15T20:00:00.000Z',
    seat: 'adam',
    window: 'session',
    percentUsed: 36,
    resetsAt: INSTANCE_END,
    source: 'usage',
    ...fields,
  }
}

describe('window instance boundaries', () => {
  it('bounds the session instance by its reset and the five-hour cadence', () => {
    expect(instanceBounds(INSTANCE_END, WINDOW_LENGTH.session)).toEqual({
      start: INSTANCE_START,
      end: INSTANCE_END,
    })
  })

  it('bounds the weekly instance by seven days', () => {
    expect(instanceBounds(INSTANCE_END, WINDOW_LENGTH.week)).toEqual({
      start: '2026-09-08T21:30:00.000Z',
      end: INSTANCE_END,
    })
  })

  it('subtracts exact time rather than calendar days across a daylight-saving transition', () => {
    // US Pacific falls back on 2026-11-01, so the seven days before this reset are 169 hours of
    // local wall clock. Counting them as calendar days would put the boundary at 20:30Z — an
    // hour of spend into the instance before, or out of this one.
    expect(instanceBounds('2026-11-03T21:30:00.000Z', WINDOW_LENGTH.week)?.start).toBe(
      '2026-10-27T21:30:00.000Z',
    )
    // Spring forward, the other direction: 2026-03-08.
    expect(instanceBounds('2026-03-10T21:30:00.000Z', WINDOW_LENGTH.week)?.start).toBe(
      '2026-03-03T21:30:00.000Z',
    )
  })

  it('has no instance for a reset that is not an instant', () => {
    expect(instanceBounds('Sep 15 at 2:30pm (America/Los_Angeles)', WINDOW_LENGTH.session)).toBeUndefined()
  })
})

describe('spend inside one instance', () => {
  const bounds = { start: INSTANCE_START, end: INSTANCE_END }

  it('counts the instant the instance begins and not the instant it resets', () => {
    const records: SpendRecord[] = [
      // Instances tile, so the boundary belongs to the instance starting there.
      spend(INSTANCE_START, 3),
      spend('2026-09-15T19:00:00.000Z', 15),
      spend(INSTANCE_END, 400),
      spend('2026-09-15T16:29:59.999Z', 400),
    ]
    expect(spendInInstance(records, 'adam', bounds)).toBe(18)
  })

  it('counts only the seat asked about', () => {
    const records = [spend('2026-09-15T19:00:00.000Z', 18), spend('2026-09-15T19:00:00.000Z', 400, 'fleet-1')]
    expect(spendInInstance(records, 'adam', bounds)).toBe(18)
  })

  it('skips a row with no cost or an unreadable instant', () => {
    const records: SpendRecord[] = [
      spend('2026-09-15T19:00:00.000Z', 18),
      { at: '2026-09-15T19:30:00.000Z', seat: 'adam' },
      { at: 'whenever', seat: 'adam', costUsd: 400 },
    ]
    expect(spendInInstance(records, 'adam', bounds)).toBe(18)
  })
})

describe('the division', () => {
  it('divides spend in the instance by the fraction consumed', () => {
    expect(capacityFrom(18, 36)).toBeCloseTo(50, 10)
  })

  it('derives nothing from a fraction that is not positive', () => {
    expect(capacityFrom(18, 0)).toBeUndefined()
    expect(capacityFrom(18, -5)).toBeUndefined()
    expect(capacityFrom(18, Number.NaN)).toBeUndefined()
  })

  it('derives nothing from an instance holding no spend', () => {
    expect(capacityFrom(0, 36)).toBeUndefined()
  })
})

describe('a seat capacity estimate', () => {
  it('divides only the spend inside the observation own instance', () => {
    const records = [
      spend('2026-09-15T14:00:00.000Z', 400), // the instance before
      spend('2026-09-15T19:00:00.000Z', 18),
      spend('2026-09-15T22:00:00.000Z', 400), // the instance after
    ]
    const estimate = capacityFor([observed()], records, 'adam', 'session')
    expect(estimate?.capacityUsd).toBeCloseTo(50, 10)
    expect(estimate?.basis).toBe('observed')
  })

  it('names the observation it derived from', () => {
    const observation = observed()
    const estimate = capacityFor([observation], [spend('2026-09-15T19:00:00.000Z', 18)], 'adam', 'session')
    expect(estimate).toEqual({ capacityUsd: expect.closeTo(50, 10), basis: 'observed', from: observation })
  })

  it('derives nothing when the instance holds no recorded spend', () => {
    const records = [spend('2026-09-15T14:00:00.000Z', 400)]
    expect(capacityFor([observed()], records, 'adam', 'session')).toBeUndefined()
  })

  it('derives nothing from an observation whose reset never resolved', () => {
    const unresolved = observed({ resetsPhrase: 'sometime next week, probably' })
    delete unresolved.resetsAt
    expect(capacityFor([unresolved], [spend('2026-09-15T19:00:00.000Z', 18)], 'adam', 'session')).toBeUndefined()
  })

  it('ignores another seat and another window', () => {
    const records = [spend('2026-09-15T19:00:00.000Z', 18)]
    expect(capacityFor([observed({ seat: 'fleet-1' })], records, 'adam', 'session')).toBeUndefined()
    expect(capacityFor([observed({ window: 'week' })], records, 'adam', 'session')).toBeUndefined()
  })

  it('counts only the spend the observation could have seen', () => {
    // A reading taken a third of the way into its instance says nothing about the two thirds
    // after it. Counting those would make the reported estimate rise with every dollar Igor
    // spends after the reading.
    const records = [spend('2026-09-15T19:00:00.000Z', 18), spend('2026-09-15T21:00:00.000Z', 180)]
    expect(capacityFor([observed()], records, 'adam', 'session')?.capacityUsd).toBeCloseTo(50, 10)
  })

  it('compares the observation instant against the instance, not its text', () => {
    // 23:00+05:00 is 18:00Z — inside the instance, and lexicographically past its 22:00Z end.
    const reset = '2026-09-15T22:00:00.000Z'
    const offset = observed({ at: '2026-09-15T23:00:00.000+05:00', resetsAt: reset })
    const records = [spend('2026-09-15T17:30:00.000Z', 18), spend('2026-09-15T19:00:00.000Z', 180)]
    expect(capacityFor([offset], records, 'adam', 'session')?.capacityUsd).toBeCloseTo(50, 10)
  })

  it('derives nothing from an observation taken before its own instance began', () => {
    // `resolveReset` only promises a reset at or after the reading, never one within a window
    // of it, so a phrase naming a distant reset leaves every dollar in the instance unobserved.
    const distant = observed({ at: '2026-09-15T10:00:00.000Z' })
    expect(capacityFor([distant], [spend('2026-09-15T19:00:00.000Z', 18)], 'adam', 'session')).toBeUndefined()
  })

  it('measures a weekly observation against the seven-day cadence', () => {
    // Six days before the reset: inside the weekly instance, nowhere near a five-hour one.
    const records = [spend('2026-09-09T21:30:00.000Z', 18)]
    const weekly = observed({ window: 'week' })
    expect(capacityFor([weekly], records, 'adam', 'week')?.capacityUsd).toBeCloseTo(50, 10)
  })

  it('takes the row written last when two observations share an instant', () => {
    const records = [spend('2026-09-15T19:00:00.000Z', 18)]
    const earlierRow = observed({ percentUsed: 18 })
    const laterRow = observed({ percentUsed: 36 })
    expect(capacityFor([earlierRow, laterRow], records, 'adam', 'session')?.capacityUsd).toBeCloseTo(50, 10)
    expect(capacityFor([laterRow, earlierRow], records, 'adam', 'session')?.capacityUsd).toBeCloseTo(100, 10)
  })

  it('ignores an observation scoped to one model', () => {
    const records = [spend('2026-09-15T19:00:00.000Z', 18)]
    const perModel = observed({ at: '2026-09-15T21:00:00.000Z', percentUsed: 100, source: 'limit', model: 'opus' })
    const estimate = capacityFor([observed(), perModel], records, 'adam', 'session')
    expect(estimate?.capacityUsd).toBeCloseTo(50, 10)
    expect(estimate?.basis === 'observed' && estimate.from).toEqual(observed())
  })
})

describe('a limit error lowers the estimate that permitted it', () => {
  const records = [
    spend('2026-09-15T19:00:00.000Z', 18),
    // The next session instance: 21:30 → 02:30.
    spend('2026-09-15T23:00:00.000Z', 30),
  ]
  const refusal = observed({
    at: '2026-09-16T01:00:00.000Z',
    percentUsed: 100,
    resetsAt: '2026-09-16T02:30:00.000Z',
    source: 'limit',
  })

  it('estimates from the reading before the refusal', () => {
    expect(capacityFor([observed()], records, 'adam', 'session')?.capacityUsd).toBeCloseTo(50, 10)
  })

  it('lowers the estimate to what the refusal implies', () => {
    const before = capacityFor([observed()], records, 'adam', 'session')
    const after = capacityFor([observed(), refusal], records, 'adam', 'session')
    expect(after?.capacityUsd).toBe(30)
    expect(after?.capacityUsd).toBeLessThan(before?.capacityUsd ?? 0)
    expect(after?.basis === 'observed' && after.from).toEqual(refusal)
  })

  it('holds the figure the refusal implied when later spend lands in the same instance', () => {
    // Another Igor's run was already in flight when the refusal was written, and `appendRecord`
    // stamps a run at completion. Those dollars are not part of the 100% the provider reported.
    const inFlight = [...records, spend('2026-09-16T01:15:00.000Z', 5)]
    expect(capacityFor([refusal], inFlight, 'adam', 'session')?.capacityUsd).toBe(30)
  })

  it('takes the later observation whichever order the rows are read in', () => {
    expect(capacityFor([refusal, observed()], records, 'adam', 'session')?.capacityUsd).toBe(30)
  })

  it('falls back to an older observation when the newest derives nothing', () => {
    // The refusal's own instance holds no spend, so it yields no figure and the reading stands.
    const onlyEarlier = [spend('2026-09-15T19:00:00.000Z', 18)]
    const estimate = capacityFor([observed(), refusal], onlyEarlier, 'adam', 'session')
    expect(estimate?.capacityUsd).toBeCloseTo(50, 10)
  })
})

describe('a co-consumer makes the estimate low, not high', () => {
  it('yields a smaller figure the more of the window somebody else moved', () => {
    // The same $18 of Igor spend in the same instance. At 18% consumed Igor moved the window
    // alone; at 36% the seat owner moved as much again, and the same spend now stands for half
    // as much of the window.
    const records = [spend('2026-09-15T19:00:00.000Z', 18)]
    const alone = capacityFor([observed({ percentUsed: 18 })], records, 'adam', 'session')
    const shared = capacityFor([observed({ percentUsed: 36 })], records, 'adam', 'session')
    expect(alone?.capacityUsd).toBeCloseTo(100, 10)
    expect(shared?.capacityUsd).toBeCloseTo(50, 10)
    expect(shared?.capacityUsd).toBeLessThan(alone?.capacityUsd ?? 0)
  })
})

describe('a declared capacity', () => {
  const records = [spend('2026-09-15T19:00:00.000Z', 18)]

  it('stands, reported as declared, while the seat has no observation', () => {
    expect(capacityFor([], records, 'adam', 'session', 250)).toEqual({ capacityUsd: 250, basis: 'declared' })
  })

  it('is superseded outright by an observation rather than averaged with it', () => {
    const estimate = capacityFor([observed()], records, 'adam', 'session', 250)
    expect(estimate?.capacityUsd).toBeCloseTo(50, 10)
    expect(estimate?.basis).toBe('observed')
  })

  it('survives an observation that yields no figure of its own', () => {
    const unresolved = observed({ resetsPhrase: 'sometime next week, probably' })
    delete unresolved.resetsAt
    expect(capacityFor([unresolved], records, 'adam', 'session', 250)).toEqual({
      capacityUsd: 250,
      basis: 'declared',
    })
  })

  it('leaves a seat with neither an observation nor a declared figure with no capacity at all', () => {
    expect(capacityFor([], records, 'adam', 'session')).toBeUndefined()
  })

  it('is superseded only for the window observed, leaving the other window as declared', () => {
    const { seats } = parseOrgBudget({
      seats: [{ id: 'adam', reserve: 0.5, capacity_estimate: { session: 12, week: 250 } }],
    })
    const declared = seats[0]?.capacityEstimate
    const weekly = observed({ window: 'week' })
    // Six days before the reset: inside the weekly instance, nowhere near a five-hour one.
    const inWeek = [spend('2026-09-09T21:30:00.000Z', 18)]

    expect(capacityFor([weekly], inWeek, 'adam', 'week', declared?.week)).toEqual({
      capacityUsd: expect.closeTo(50, 10),
      basis: 'observed',
      from: weekly,
    })
    expect(capacityFor([weekly], inWeek, 'adam', 'session', declared?.session)).toEqual({
      capacityUsd: 12,
      basis: 'declared',
    })
  })
})

describe('the instance containing now, placed from one stated reset', () => {
  const RESET = '2026-09-13T14:00:00.000Z'
  const WEEK_MS = 7 * 24 * 60 * 60_000

  it('gives the reading\'s own instance while now is still inside it', () => {
    expect(currentInstance(RESET, 'session', '2026-09-13T13:00:00.000Z')).toEqual({
      start: '2026-09-13T09:00:00.000Z',
      end: '2026-09-13T14:00:00.000Z',
    })
    expect(currentInstance(RESET, 'week', '2026-09-13T13:00:00.000Z')).toEqual({
      start: '2026-09-06T14:00:00.000Z',
      end: '2026-09-13T14:00:00.000Z',
    })
  })

  // Each `@scenario` tag in this file names the OpenSpec scenario the test below it checks.
  // @scenario seat-budget: One reset places every boundary on a fixed schedule
  it('places every instance of the week from one reset, a whole number of weeks away', () => {
    for (const [now, weeks] of [['2026-09-30T09:00:00.000Z', 3], ['2026-08-20T09:00:00.000Z', -3], ['2026-09-13T15:00:00.000Z', 1]] as const) {
      const instance = currentInstance(RESET, 'week', now)!
      expect(Date.parse(instance.end) - Date.parse(RESET)).toBe(weeks * WEEK_MS)
      expect(Date.parse(instance.end) - Date.parse(instance.start)).toBe(WEEK_MS)
      expect(Date.parse(instance.start) <= Date.parse(now) && Date.parse(now) < Date.parse(instance.end)).toBe(true)
    }
  })

  // @scenario seat-budget: No instance is inferred across a gap at first use
  // The gap is the stretch from one session's reset to the first use that starts the next.
  it('places no other instance of the session from one reset', () => {
    // A session starts at its first use. So nothing says where the session after this reset
    // begins, nor where the session before the one this reset ends began.
    expect(currentInstance(RESET, 'session', '2026-09-16T13:30:00.000Z')).toBeUndefined()
    expect(currentInstance(RESET, 'session', '2026-09-13T14:30:00.000Z')).toBeUndefined()
    expect(currentInstance(RESET, 'session', '2026-09-13T08:00:00.000Z')).toBeUndefined()
  })

  it('puts a moment on a boundary in the instance starting there, not the one ending', () => {
    expect(currentInstance(RESET, 'week', RESET)).toEqual({
      start: '2026-09-13T14:00:00.000Z',
      end: '2026-09-20T14:00:00.000Z',
    })
    expect(currentInstance(RESET, 'session', RESET)).toBeUndefined()
    expect(currentInstance(RESET, 'session', '2026-09-13T09:00:00.000Z')?.start).toBe('2026-09-13T09:00:00.000Z')
  })

  it('names no instance for a reset or a moment that is not an instant', () => {
    expect(currentInstance('Sep 13 at 8pm', 'week', '2026-09-13T13:00:00.000Z')).toBeUndefined()
    expect(currentInstance(RESET, 'week', 'now-ish')).toBeUndefined()
  })
})

describe('a window\'s length is fixed in code', () => {
  it('is five hours for the session and seven days for the week', () => {
    expect(WINDOW_LENGTH.session.total('hours')).toBe(5)
    expect(WINDOW_LENGTH.week.total('hours')).toBe(7 * 24)
  })

  // @scenario seat-budget: Readings do not change a window's length
  it('stays five hours for a session whose stated resets are four hours apart', () => {
    const first = '2026-09-13T14:00:00.000Z'
    const second = '2026-09-13T18:00:00.000Z'
    expect(instanceBounds(first, WINDOW_LENGTH.session)?.start).toBe('2026-09-13T09:00:00.000Z')
    expect(instanceBounds(second, WINDOW_LENGTH.session)?.start).toBe('2026-09-13T13:00:00.000Z')
    expect(currentInstance(second, 'session', '2026-09-13T13:30:00.000Z')).toEqual({ start: '2026-09-13T13:00:00.000Z', end: second })
    expect(WINDOW_LENGTH.session.total('hours')).toBe(5)
  })

  // @scenario seat-budget: A window's length is not settable
  it('refuses a window length in configuration', () => {
    expect(() => parseOrgBudget({ seats: [{ id: 'fleet', owner: 'ops', session_hours: 4 }] })).toThrow(/session_hours/)
    expect(() => parseOrgBudget({ seats: [{ id: 'fleet', owner: 'ops' }], window_length: { session: 4 } })).toThrow(/window_length/)
  })
})

describe('the bounds the gate is handed', () => {
  const NOW = '2026-09-13T13:00:00.000Z'
  const spent = (at: string, usd: number): SpendRecord => ({ seat: 'adam', costUsd: usd, at })
  const observation: Observation = {
    at: '2026-09-13T12:00:00.000Z',
    seat: 'adam',
    window: 'session',
    percentUsed: 50,
    resetsAt: '2026-09-13T14:00:00.000Z',
    source: 'usage',
  }

  it('reports the capacity and the current instance’s spend as separate figures', () => {
    const records = [spent('2026-09-13T11:00:00.000Z', 10), spent('2026-09-13T12:30:00.000Z', 6)]
    const bound = boundsForSeats([observation], records, [{ id: 'adam' }], NOW).get('adam')?.session
    expect(bound).toEqual({
      capacity: { capacityUsd: 20, basis: 'observed', spentUsd: 16, from: observation },
      reading: { from: observation, asOf: NOW, expiresAt: '2026-09-13T14:00:00.000Z', estimated: false },
      resetsAt: '2026-09-13T14:00:00.000Z',
    })
  })

  it('leaves out a window with neither an observation nor a declared figure', () => {
    const bounds = boundsForSeats([observation], [spent('2026-09-13T11:00:00.000Z', 10)], [{ id: 'adam' }], NOW)
    expect(bounds.get('adam')?.week).toBeUndefined()
  })

  it('rolls a declared figure’s window back from now, having no observed reset to tile from', () => {
    // The case a declared capacity exists for is a seat never observed at all, so there is no
    // boundary to step from. A length back from now always covers the elapsed part of the real
    // instance, which over-counts rather than under-counts.
    const records = [spent('2026-09-13T10:00:00.000Z', 4), spent('2026-09-13T07:00:00.000Z', 99)]
    const bound = boundsForSeats([], records, [{ id: 'adam', capacityEstimate: { session: 30 } }], NOW).get('adam')?.session
    // No `resetsAt`: a declared figure's window rolls back from now and names no return.
    expect(bound).toEqual({ capacity: { capacityUsd: 30, basis: 'declared', spentUsd: 4 } })
  })

  it('derives nothing from an observation dated after now', () => {
    // A row nothing but a person writes, with a mistyped `at`. For such a row `observedSpan`
    // returns the whole instance as the span the observation saw, so every dollar spent in the
    // instance would be counted and the reported capacity would rise with each one.
    const ahead = { ...observation, at: '2026-10-13T12:00:00.000Z' }
    const records = [spent('2026-09-13T11:00:00.000Z', 10), spent('2026-09-13T12:30:00.000Z', 6)]
    expect(boundsForSeats([ahead], records, [{ id: 'adam' }], NOW).get('adam')?.session).toBeUndefined()
  })

  it('names no seat at all where nothing was derived for either window', () => {
    expect(boundsForSeats([], [], [{ id: 'adam' }], NOW).has('adam')).toBe(false)
  })

  describe('a window read and still uncalibrated is not a window nobody has read', () => {
    // Adam's own case, three observations in: the report used to say his seat had never been
    // observed, which sent him to run the reading he had just run.
    it('says no Igor spend landed inside the instance the observation saw', () => {
      const why = whyNoFigure([observation], [], 'adam', 'session')
      expect(why?.from).toEqual(observation)
      expect(why?.why).toContain('no Igor spend is recorded inside the instance it observed')
    })

    it('says a window observed at nothing divides into nothing', () => {
      const idle = { ...observation, percentUsed: 0 }
      expect(whyNoFigure([idle], [spent('2026-09-13T13:30:00.000Z', 10)], 'adam', 'session')?.why).toContain(
        '0% used divides into no capacity',
      )
    })

    it('says a reset that never resolved places no instance, and quotes the phrase', () => {
      const { resetsAt, ...unplaced } = { ...observation, resetsPhrase: 'whenever' }
      const why = whyNoFigure([unplaced], [spent('2026-09-13T11:00:00.000Z', 10)], 'adam', 'session')
      expect(why?.why).toContain('"whenever"')
      expect(why?.why).toContain('resolved to no instant')
    })

    it('says nothing at all about a window nobody has observed', () => {
      expect(whyNoFigure([], [], 'adam', 'session')).toBeUndefined()
      expect(whyNoFigure([observation], [], 'adam', 'week')).toBeUndefined()
    })

    it('carries the observation on the bound, so the report can say what the window last read', () => {
      const bound = boundsForSeats([observation], [], [{ id: 'adam' }], NOW).get('adam')?.session
      expect(bound?.capacity).toBeUndefined()
      expect(bound?.noFigure?.from).toEqual(observation)
    })

    it('leaves it off a window that did yield a figure, there being nothing to explain', () => {
      const records = [spent('2026-09-13T11:00:00.000Z', 10)]
      expect(boundsForSeats([observation], records, [{ id: 'adam' }], NOW).get('adam')?.session?.noFigure)
        .toBeUndefined()
    })

    it('adds no capacity figure and no reset: the window is judged on its reading alone', () => {
      const bounds = boundsForSeats([observation], [], [{ id: 'adam' }], NOW)
      expect(bounds.get('adam')?.session?.capacity).toBeUndefined()
      expect(bounds.get('adam')?.session?.reading?.from).toEqual(observation)
      expect(bounds.get('adam')?.session?.resetsAt).toBeUndefined()
    })
  })
})

describe('a refusal shuts the window it names', () => {
  const NOW = '2026-09-13T13:00:00.000Z'
  const refusal = (over: Partial<Observation> = {}): Observation => ({
    at: '2026-09-13T12:00:00.000Z',
    seat: 'adam',
    window: 'session',
    percentUsed: 100,
    resetsAt: '2026-09-13T14:00:00.000Z',
    source: 'limit',
    ...over,
  })

  it('holds the window shut until the reset the provider named', () => {
    expect(spentFor([refusal()], 'adam', 'session', NOW)).toEqual({
      from: refusal(),
      resetsAt: '2026-09-13T14:00:00.000Z',
      estimated: false,
    })
  })

  it('opens it on the reset itself, which belongs to the instance starting there', () => {
    // Half-open, as every other boundary in this module is. A moment on the boundary is in the
    // new instance, and the new instance has not been refused anything.
    expect(spentFor([refusal()], 'adam', 'session', '2026-09-13T14:00:00.000Z')).toBeUndefined()
    expect(spentFor([refusal()], 'adam', 'session', '2026-09-13T13:59:59.999Z')).toBeDefined()
  })

  it('holds a refusal that named no reset for one window length and no longer', () => {
    // The window resets at most one cadence after the refusal, so the ceiling is knowable even
    // where the return is not. The alternative to a ceiling is a row that never expires, which
    // is a seat nobody can use again.
    const { resetsAt, ...rest } = refusal()
    expect(spentFor([rest], 'adam', 'session', NOW)).toEqual({
      from: rest,
      resetsAt: '2026-09-13T17:00:00.000Z',
      estimated: true,
    })
    expect(spentFor([rest], 'adam', 'session', '2026-09-13T17:00:00.000Z')).toBeUndefined()
  })

  it('reads at 100% or over, and leaves anything under it to the arithmetic', () => {
    expect(spentFor([refusal({ percentUsed: 105 })], 'adam', 'session', NOW)).toBeDefined()
    expect(spentFor([refusal({ percentUsed: 99.9 })], 'adam', 'session', NOW)).toBeUndefined()
  })

  it('answers for the seat and window asked about and no other', () => {
    expect(spentFor([refusal()], 'adam', 'week', NOW)).toBeUndefined()
    expect(spentFor([refusal()], 'sam', 'session', NOW)).toBeUndefined()
  })

  it('leaves a per-model cap alone, which this change reports rather than acts on', () => {
    expect(spentFor([refusal({ model: 'opus' })], 'adam', 'session', NOW)).toBeUndefined()
  })

  it('ignores a row dated after now, which is a mistyped `at` and not news', () => {
    expect(spentFor([refusal({ at: '2026-10-13T12:00:00.000Z' })], 'adam', 'session', NOW)).toBeUndefined()
  })

  it('takes the row taken last, whatever order the rows were recorded in', () => {
    const later = refusal({ at: '2026-09-13T12:30:00.000Z', resetsAt: '2026-09-13T16:00:00.000Z' })
    expect(spentFor([later, refusal()], 'adam', 'session', NOW)?.resetsAt).toBe('2026-09-13T16:00:00.000Z')
    expect(spentFor([refusal(), later], 'adam', 'session', NOW)?.resetsAt).toBe('2026-09-13T16:00:00.000Z')
  })

  it('shuts a window it derives no capacity for at all', () => {
    // The refused run recorded no cost, so there is nothing in the instance to divide. The
    // refusal is still the window's reading, and that is what shuts it.
    const bound = boundsForSeats([refusal()], [], [{ id: 'adam' }], NOW).get('adam')?.session
    expect(bound?.capacity).toBeUndefined()
    expect(bound?.reading?.from).toEqual(refusal())
    // Nothing was summed, so no instance ended; the refusal's own clock is the only one here.
    expect(bound?.resetsAt).toBeUndefined()
    expect(bound?.reading?.expiresAt).toBe('2026-09-13T14:00:00.000Z')
  })

  it('stops shutting the window without anything being deleted, and still divides', () => {
    // Expiry is a comparison made here, at read time. The row is the same row an hour later;
    // only `now` moved. It no longer says the seat is spent and still says what it cost.
    const records = [{ seat: 'adam', costUsd: 10, at: '2026-09-13T11:00:00.000Z' }]
    const before = boundsForSeats([refusal()], records, [{ id: 'adam' }], NOW).get('adam')?.session
    const after = boundsForSeats([refusal()], records, [{ id: 'adam' }], '2026-09-13T15:00:00.000Z').get('adam')?.session
    expect(before?.reading).toBeDefined()
    expect(after?.reading).toBeUndefined()
    expect(after?.capacity).toEqual({ capacityUsd: 10, basis: 'observed', spentUsd: 0, from: refusal() })
  })

  it('tiles from the newest resolved reset, whichever row supplies the magnitude', () => {
    // The boundary is where the provider last said it was. Which row divides depends on where
    // spend happens to have landed, so letting it choose the boundary makes the instance a
    // function of the spend log — and every figure taken against it move with an unrelated
    // dollar.
    const older = refusal({ at: '2026-09-13T09:00:00.000Z', resetsAt: '2026-09-13T13:30:00.000Z' })
    const newer = refusal({ at: '2026-09-13T12:00:00.000Z', resetsAt: '2026-09-13T14:00:00.000Z' })
    const obs = [older, newer]
    // Only the older row divides: nothing was spent inside the newer one's span.
    const divideOlder = [{ seat: 'adam', costUsd: 10, at: '2026-09-13T08:45:00.000Z' }]
    // One more dollar, 95 minutes later, and the newer row divides too.
    const divideBoth = [...divideOlder, { seat: 'adam', costUsd: 1, at: '2026-09-13T10:20:00.000Z' }]
    const endOf = (records: SpendRecord[]) =>
      boundsForSeats(obs, records, [{ id: 'adam' }], NOW).get('adam')?.session?.resetsAt
    expect(endOf(divideOlder)).toBe('2026-09-13T14:00:00.000Z')
    expect(endOf(divideBoth)).toBe('2026-09-13T14:00:00.000Z')
  })

  it('leaves a row that resolved no reset out of the anchoring, not out of the log', () => {
    // A phrase that never resolved places nothing, so the boundary stays where the last
    // resolved one put it — and the row still holds the window shut on its own cadence.
    const placed = refusal({ at: '2026-09-13T09:00:00.000Z', resetsAt: '2026-09-13T13:30:00.000Z' })
    const { resetsAt, ...unplaced } = refusal({ resetsPhrase: 'whenever' })
    const records = [{ seat: 'adam', costUsd: 10, at: '2026-09-13T08:45:00.000Z' }]
    const bound = boundsForSeats([placed, unplaced], records, [{ id: 'adam' }], NOW).get('adam')?.session
    expect(bound?.resetsAt).toBe('2026-09-13T13:30:00.000Z')
    expect(bound?.reading?.estimated).toBe(true)
  })

  it('names the end of the instance its spend was summed inside, not the refusal’s expiry', () => {
    // Two clocks, and not the same clock: the spend is summed inside an instance that ends at one
    // hour, and the refusal expires at another. The bound keeps them apart.
    const placed = refusal({ at: '2026-09-13T09:00:00.000Z', resetsAt: '2026-09-13T13:30:00.000Z' })
    // The later refusal named no reset, so it places no boundary and the instance is tiled from
    // the one that did: 08:30 → 13:30. Its own hold runs a cadence past it, to 17:00.
    const { resetsAt, ...unplaced } = refusal()
    const records = [{ seat: 'adam', costUsd: 10, at: '2026-09-13T08:45:00.000Z' }]
    const bound = boundsForSeats([placed, unplaced], records, [{ id: 'adam' }], NOW).get('adam')?.session
    expect(bound?.capacity?.spentUsd).toBe(10)
    expect(bound?.resetsAt).toBe('2026-09-13T13:30:00.000Z')
    expect(bound?.reading?.expiresAt).toBe('2026-09-13T17:00:00.000Z')
  })
})

describe('the reading a window is judged on', () => {
  const NOW = '2026-09-13T13:00:00.000Z'
  const WEEK_RESET = '2026-09-18T00:00:00.000Z'
  const week = (over: Partial<Observation> = {}): Observation => ({
    at: '2026-09-13T09:00:00.000Z', seat: 'adam', window: 'week', percentUsed: 60, resetsAt: WEEK_RESET, source: 'stream',
    ...over,
  })
  const judged = (rows: Observation[], now = NOW) => standingReading(rows, 'adam', 'week', now)

  // @scenario seat-budget: An old reading still bounds the present
  it('is the newest reading, hours old or not, while its reset has not passed', () => {
    expect(judged([week()])).toEqual({ from: week(), asOf: NOW, expiresAt: '2026-09-18T00:00:00.000Z', estimated: false })
  })

  // @scenario seat-budget: A reset ends what the reading says
  it('is nothing once the reset the reading reported has passed', () => {
    expect(judged([week()], '2026-09-17T23:59:59.999Z')).toBeDefined()
    expect(judged([week()], WEEK_RESET)).toBeUndefined()
  })

  it('is replaced by a newer, lower reading of the same instance', () => {
    const newer = week({ at: '2026-09-13T11:00:00.000Z', percentUsed: 40 })
    expect(judged([week(), newer])?.from).toEqual(newer)
    expect(judged([newer, week()])?.from).toEqual(newer)
  })

  // @scenario seat-budget: Readings recorded out of order are judged by their times
  it('goes by when each reading was taken, whatever order they were recorded in', () => {
    const refusal = week({ at: '2026-09-13T10:05:00.000Z', percentUsed: 100, source: 'limit' })
    const lower = week({ at: '2026-09-13T11:00:00.000Z', percentUsed: 2 })
    expect(judged([lower, refusal])?.from).toEqual(lower)
    expect(spentFor([lower, refusal], 'adam', 'week', NOW)).toBeUndefined()
  })

  it('keeps a refusal over a lower reading taken before it and recorded after it', () => {
    const before = week({ at: '2026-09-13T10:00:00.000Z', percentUsed: 95 })
    const refusal = week({ at: '2026-09-13T10:05:00.000Z', percentUsed: 100, source: 'limit' })
    expect(spentFor([refusal, before], 'adam', 'week', NOW)?.from).toEqual(refusal)
  })

  // @scenario seat-budget: Two readings taken at once count as the higher
  it('counts the higher of two readings taken at the same instant as the newer', () => {
    const refusal = week({ percentUsed: 100, source: 'limit' })
    const lower = week({ percentUsed: 40 })
    expect(spentFor([refusal, lower], 'adam', 'week', NOW)?.from).toEqual(refusal)
    expect(spentFor([lower, refusal], 'adam', 'week', NOW)?.from).toEqual(refusal)
  })

  it('counts, of two readings taken at once at the same figure, the one that bears for longer, in either order', () => {
    const { resetsAt: _, ...open } = week({ percentUsed: 100, source: 'limit' })
    const stated = week({ percentUsed: 100, source: 'limit', resetsAt: '2026-09-13T14:00:00.000Z' })
    expect(judged([open, stated])?.from).toEqual(open)
    expect(judged([stated, open])?.from).toEqual(open)
    expect(judged([stated, open], '2026-09-13T16:30:00.000Z')?.expiresAt).toBe('2026-09-20T09:00:00.000Z')
  })

  it('counts a stated reset over an estimated one where two readings tie in every other way, in either order', () => {
    const { resetsAt: _, ...open } = week()
    const stated = week({ resetsAt: '2026-09-20T09:00:00.000Z' })
    expect(judged([open, stated])?.estimated).toBe(false)
    expect(judged([stated, open])?.estimated).toBe(false)
  })

  it('reads an instant written with an offset as the instant it is', () => {
    const newer = week({ at: '2026-09-13T06:00:00.000-05:00', percentUsed: 40 })
    expect(judged([newer, week()])?.from).toEqual(newer)
  })

  it('is never an older reading once the newest has reset', () => {
    // The older row names no reset, so it would bear until 13:30, past the newer row's reset at
    // 12:00. It was taken before the newer row, in the session that reset at 12:00 or an earlier one.
    const { resetsAt: _, ...older } = week({ window: 'session', at: '2026-09-13T08:30:00.000Z', percentUsed: 100, source: 'limit' })
    const newer = week({ window: 'session', at: '2026-09-13T09:00:00.000Z', percentUsed: 30, resetsAt: '2026-09-13T12:00:00.000Z' })
    expect(standingReading([older, newer], 'adam', 'session', '2026-09-13T11:00:00.000Z')?.from).toEqual(newer)
    expect(standingReading([older, newer], 'adam', 'session', '2026-09-13T12:30:00.000Z')).toBeUndefined()
  })

  it('bears for one window length where its reset did not resolve', () => {
    const { resetsAt: _, ...unresolved } = week({ resetsPhrase: 'soon' })
    expect(judged([unresolved])).toEqual({ from: unresolved, asOf: NOW, expiresAt: '2026-09-20T09:00:00.000Z', estimated: true })
    expect(judged([unresolved], '2026-09-20T09:00:00.000Z')).toBeUndefined()
  })

  it('leaves out a row scoped to one model, a row of another seat or window, and a row dated after now', () => {
    expect(judged([week({ model: 'opus' })])).toBeUndefined()
    expect(judged([week({ seat: 'sam' })])).toBeUndefined()
    expect(judged([week({ window: 'session' })])).toBeUndefined()
    expect(judged([week({ at: '2026-09-13T13:00:00.001Z' })])).toBeUndefined()
    expect(judged([week({ at: NOW })])).toBeDefined()
  })

  it('is handed to the gate for each window, whatever its source, with nothing else known of the seat', () => {
    const refusal = week({ window: 'session', percentUsed: 100, resetsAt: '2026-09-13T14:00:00.000Z', source: 'limit' })
    const bounds = boundsForSeats([week(), refusal], [], [{ id: 'adam' }], NOW).get('adam')
    expect(bounds?.week?.reading?.from).toEqual(week())
    expect(bounds?.session?.reading).toEqual({ from: refusal, asOf: NOW, expiresAt: '2026-09-13T14:00:00.000Z', estimated: false })
  })

  it('keeps a seat whose runs carry no events on its older readings until they reset, and on none after', () => {
    const session = week({ window: 'session', resetsAt: '2026-09-13T14:00:00.000Z' })
    const at = (now: string) => boundsForSeats([week(), session], [], [{ id: 'adam' }], now).get('adam')
    expect(at(NOW)?.session?.reading?.from).toEqual(session)
    expect(at('2026-09-13T14:00:00.000Z')?.session?.reading).toBeUndefined()
    expect(at('2026-09-13T14:00:00.000Z')?.week?.reading?.from).toEqual(week())
    expect(at(WEEK_RESET)?.week?.reading).toBeUndefined()
  })

  // @scenario seat-budget: The run's own spend is not in the numerator
  it('leaves spend recorded after a stream reading out of the capacity derived from it', () => {
    const before: SpendRecord = { seat: 'adam', costUsd: 12, at: '2026-09-13T08:00:00.000Z' }
    const own: SpendRecord = { seat: 'adam', costUsd: 5, at: '2026-09-13T09:20:00.000Z' }
    expect(capacityFor([week()], [before, own], 'adam', 'week')).toMatchObject({ capacityUsd: 20, basis: 'observed' })
  })
})

describe('a seat with no session window', () => {
  const NOW = '2026-09-13T13:00:00.000Z'
  const SESSION_RESET = '2026-09-13T14:00:00.000Z'
  const row = (over: Partial<Observation> = {}): Observation => ({
    at: '2026-09-13T11:00:00.000Z', seat: 'adam', window: 'week', percentUsed: 2, resetsAt: '2026-09-18T00:00:00.000Z',
    source: 'stream', ...over,
  })
  /** A week row of an event that showed no session window. */
  const weekOnly = (over: Partial<Observation> = {}) => row({ noSession: true, ...over })
  const session = (over: Partial<Observation> = {}) => row({ window: 'session', resetsAt: SESSION_RESET, percentUsed: 30, ...over })
  const bounds = (rows: Observation[], now = NOW) => boundsForSeats(rows, [], [{ id: 'adam' }], now).get('adam')

  it('is known from the newest event that says anything of the session', () => {
    expect(sessionlessSince([weekOnly()], 'adam', NOW)).toBe('2026-09-13T11:00:00.000Z')
    expect(bounds([weekOnly()])?.session).toEqual({ noSession: true })
    expect(bounds([weekOnly()])?.week).not.toHaveProperty('noSession')
  })

  // @scenario seat-budget: An older session refusal no longer holds the seat
  it('reads no session row taken before the event that showed it, a refusal included', () => {
    const refusal = session({ at: '2026-09-13T10:00:00.000Z', percentUsed: 100, source: 'limit' })
    expect(spentFor([refusal], 'adam', 'session', NOW)).toBeDefined()
    expect(spentFor([refusal, weekOnly()], 'adam', 'session', NOW)).toBeUndefined()
    expect(bounds([refusal, weekOnly()])?.session).toMatchObject({ noSession: true })
    expect(bounds([refusal, weekOnly()])?.session).not.toHaveProperty('reading')
  })

  it('reads a session refusal recorded from an envelope after the event', () => {
    const refusal = session({ at: '2026-09-13T12:00:00.000Z', percentUsed: 100, source: 'limit' })
    expect(bounds([weekOnly(), refusal])?.session).toMatchObject({ noSession: true, reading: { from: refusal } })
  })

  // @scenario seat-budget: A session window that appears is judged again
  it('has a session window again once a newer event reports one', () => {
    const appeared = [weekOnly(), session({ at: '2026-09-13T12:00:00.000Z', percentUsed: 90 }), row({ at: '2026-09-13T12:00:00.000Z', noSession: false })]
    expect(sessionlessSince(appeared, 'adam', NOW)).toBeUndefined()
    expect(bounds(appeared)?.session?.reading?.from.percentUsed).toBe(90)
    expect(bounds(appeared)?.session).not.toHaveProperty('noSession')
  })

  it('keeps a refusal from before the event lapsed once a later event names a session window with no figure', () => {
    const refusal = session({ at: '2026-09-13T10:00:00.000Z', percentUsed: 100, source: 'limit' })
    const named = row({ at: '2026-09-13T12:00:00.000Z', noSession: false })
    expect(spentFor([refusal, weekOnly(), named], 'adam', 'session', NOW)).toBeUndefined()
    expect(bounds([refusal, weekOnly(), named])?.session).not.toHaveProperty('reading')
    expect(bounds([refusal, weekOnly(), named])?.session).not.toHaveProperty('noSession')
  })

  it('has a session window again where the newer event names one with no figure', () => {
    const named = [weekOnly(), row({ at: '2026-09-13T12:00:00.000Z', noSession: false })]
    expect(sessionlessSince(named, 'adam', NOW)).toBeUndefined()
  })

  // @scenario seat-budget: An observation without the record shows nothing
  it('is not shown by a week row that carries no record of it', () => {
    const refusal = row({ percentUsed: 100, source: 'limit' })
    expect(sessionlessSince([refusal], 'adam', NOW)).toBeUndefined()
    expect(sessionlessSince([weekOnly({ source: 'limit' })], 'adam', NOW)).toBeUndefined()
  })

  // @scenario seat-budget: An unreadable event does not remove the session window
  it('is not shown by a newer event that left nothing to say which windows the seat has', () => {
    // Both windows were read at 10:00. An event with no readable week and no five-hour window
    // records no row, and one that names only its week records a week row with no `noSession`.
    const read = [session({ at: '2026-09-13T10:00:00.000Z' }), row({ at: '2026-09-13T10:00:00.000Z', noSession: false })]
    expect(sessionlessSince(read, 'adam', NOW)).toBeUndefined()
    expect(sessionlessSince([...read, row()], 'adam', NOW)).toBeUndefined()
    expect(bounds([...read, row()])?.session?.reading?.from.percentUsed).toBe(30)
  })

  it('is not undone by a later week row that carries no record of it', () => {
    const later = row({ at: '2026-09-13T12:00:00.000Z', percentUsed: 100, source: 'limit' })
    expect(sessionlessSince([weekOnly(), later], 'adam', NOW)).toBe('2026-09-13T11:00:00.000Z')
  })

  it('goes by when the events were taken, and by the week row where two were taken at once', () => {
    const older = session({ at: '2026-09-13T10:00:00.000Z' })
    expect(sessionlessSince([weekOnly(), older], 'adam', NOW)).toBeDefined()
    expect(sessionlessSince([weekOnly(), session()], 'adam', NOW)).toBeDefined()
    expect(sessionlessSince([weekOnly({ at: '2026-09-13T13:00:00.001Z' })], 'adam', NOW)).toBeUndefined()
    expect(sessionlessSince([weekOnly({ seat: 'sam' })], 'adam', NOW)).toBeUndefined()
  })

  it('has a session window again once a later session row alone reports one, and not on a later week row with no record', () => {
    expect(sessionlessSince([weekOnly(), session({ at: '2026-09-13T12:00:00.000Z' })], 'adam', NOW)).toBeUndefined()
    expect(sessionlessSince([weekOnly(), row({ at: '2026-09-13T12:00:00.000Z' })], 'adam', NOW)).toBe('2026-09-13T11:00:00.000Z')
  })

  it('counts an event taken at this very instant', () => {
    expect(sessionlessSince([weekOnly({ at: NOW })], 'adam', NOW)).toBe(NOW)
  })

  it('goes by the week row where a session row was taken at the same instant, whichever was recorded first', () => {
    expect(sessionlessSince([session(), weekOnly()], 'adam', NOW)).toBe('2026-09-13T11:00:00.000Z')
  })

  it('still reads a session row taken at the instant of the event that showed no session window', () => {
    const refusal = session({ percentUsed: 100, source: 'limit' })
    expect(spentFor([weekOnly(), refusal], 'adam', 'session', NOW)?.from).toEqual(refusal)
  })

  // @scenario seat-budget: The record outlives the week's reset
  it('still has none after the reset of the week row that says so', () => {
    const after = '2026-09-18T00:00:01.000Z'
    expect(bounds([weekOnly()], after)?.week).not.toHaveProperty('reading')
    expect(bounds([weekOnly()], after)?.session).toEqual({ noSession: true })
  })

  // @scenario seat-budget: A restarted Igor still judges the seat on its week
  it('is read back from the log, as a restarted Igor reads it', async () => {
    const { write, calls } = fakeWrite()
    await recordObservation('acme/lore', weekOnly(), write)
    const log = calls.map((c) => JSON.stringify(c.record)).join('\n')
    const rows = await loadObservations(async () => log)
    expect(bounds(rows)?.session).toEqual({ noSession: true })
    expect(bounds(rows)?.week?.reading?.from.percentUsed).toBe(2)
  })
})

describe('a row of the log that is no observation', () => {
  const stream = { at: '2026-09-13T11:00:00.000Z', seat: 'adam', window: 'week', percentUsed: 20, resetsAt: '2026-09-18T00:00:00.000Z', source: 'stream' }
  const load = (rows: unknown[]) => loadObservations(async () => rows.map((r) => JSON.stringify(r)).join('\n'))

  // @scenario seat-budget: A row from an unknown source changes nothing
  it('skips a row whose source it does not know, and raises nothing', async () => {
    const rows = await load([stream, { ...stream, at: '2026-09-13T12:00:00.000Z', percentUsed: 100, source: 'oracle' }])
    expect(rows).toEqual([stream])
    expect(standingReading(rows, 'adam', 'week', '2026-09-13T13:00:00.000Z')?.from.percentUsed).toBe(20)
  })

  it('skips a row whose figure is not a finite number, and a row that is no object', async () => {
    const rows = await load([{ ...stream, percentUsed: null }, { ...stream, percentUsed: '20' }, { ...stream, source: undefined }, 7, null, stream])
    expect(rows).toEqual([stream])
  })

  it('keeps a row of each source it knows', async () => {
    const rows = [stream, { ...stream, source: 'limit' }, { ...stream, source: 'usage' }]
    expect(await load(rows)).toEqual(rows)
  })
})

describe('a window\'s spend is counted in the instance its schedule places', () => {
  const seat = [{ id: 'adam' }]
  const reading = (over: Partial<Observation>): Observation => ({
    at: '2026-09-13T12:00:00.000Z', seat: 'adam', window: 'session', percentUsed: 50, source: 'stream',
    resetsAt: '2026-09-13T14:00:00.000Z', ...over,
  })
  const spent = (at: string, costUsd: number): SpendRecord => ({ at, seat: 'adam', role: 'web', costUsd })
  const session = (records: SpendRecord[], now: string) =>
    boundsForSeats([reading({})], records, seat, now).get('adam')?.session

  it('counts a session from five hours before its own reset, and names that reset', () => {
    const bound = session([spent('2026-09-13T08:30:00.000Z', 3), spent('2026-09-13T11:00:00.000Z', 4)], '2026-09-13T13:00:00.000Z')
    expect(bound?.capacity?.spentUsd).toBe(4)
    expect(bound?.resetsAt).toBe('2026-09-13T14:00:00.000Z')
  })

  // @scenario seat-budget: No instance is inferred across a gap at first use
  // The gap is the stretch from one session's reset to the first use that starts the next.
  it('names no reset for the session after the one a reading placed, and counts no spend from before that reset', () => {
    const records = [spent('2026-09-13T11:00:00.000Z', 4), spent('2026-09-13T15:30:00.000Z', 2)]
    const bound = session(records, '2026-09-13T16:00:00.000Z')
    expect(bound?.resetsAt).toBeUndefined()
    expect(bound?.capacity?.spentUsd).toBe(2)
    // With no spend inside the reading's own instance, no capacity figure is derived. The window
    // then reports the same spend since the reset, on `noFigure`.
    const bare = boundsForSeats([reading({})], [spent('2026-09-13T15:30:00.000Z', 2)], seat, '2026-09-13T16:00:00.000Z').get('adam')?.session
    expect(bare?.capacity).toBeUndefined()
    expect(bare?.noFigure?.spentUsd).toBe(2)
    expect(bare?.noFigure?.resetsAt).toBeUndefined()
    // At the very moment of the reset nothing has been spent since it.
    expect(session(records, '2026-09-13T14:00:00.000Z')?.capacity?.spentUsd).toBe(0)
    // Days later the last five hours are all that can be the session now running.
    const later = session([...records, spent('2026-09-16T08:00:00.000Z', 1), spent('2026-09-16T12:00:00.000Z', 6)], '2026-09-16T13:30:00.000Z')
    expect(later?.resetsAt).toBeUndefined()
    expect(later?.capacity?.spentUsd).toBe(6)
  })

  // @scenario seat-budget: One reset places every boundary on a fixed schedule
  it('counts the week from its boundary a whole number of weeks after the one reset read', () => {
    const week = reading({ window: 'week', resetsAt: '2026-09-14T00:00:00.000Z' })
    const records = [spent('2026-09-13T11:00:00.000Z', 4), spent('2026-09-27T23:00:00.000Z', 5), spent('2026-09-28T01:00:00.000Z', 2)]
    const bound = boundsForSeats([week], records, seat, '2026-09-30T00:00:00.000Z').get('adam')?.week
    expect(bound?.resetsAt).toBe('2026-10-05T00:00:00.000Z')
    expect(bound?.capacity?.spentUsd).toBe(2)
  })
})

describe('a gap between readings is waiting, not a fault', () => {
  const seat = [{ id: 'adam', reserve: 0.5 }]
  const old: Observation = {
    at: '2026-09-13T12:00:00.000Z', seat: 'adam', window: 'week', percentUsed: 20, source: 'stream',
    resetsAt: '2026-09-14T00:00:00.000Z',
  }

  // @scenario seat-budget: A gap is not a fault
  // @scenario seat-budget: A gap is not filled in
  it('raises nothing after days with no reading, repeats no reading, and keeps the last one with its own time', () => {
    const observations = [old]
    const copy = JSON.stringify(observations)
    const bound = boundsForSeats(observations, [], seat, '2026-09-20T12:00:00.000Z').get('adam')?.week
    // The reading expired at its reset, so nothing stands in for the days since.
    expect(bound?.reading).toBeUndefined()
    expect(bound?.noFigure?.from).toEqual(old)
    expect(bound?.noFigure?.from?.at).toBe('2026-09-13T12:00:00.000Z')
    expect(JSON.stringify(observations)).toBe(copy)
  })
})
