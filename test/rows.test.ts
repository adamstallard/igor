import { describe, expect, it } from 'vitest'
import { runsOf, type SpendRecord } from '../src/budget.js'
import { conditionOf, conditionsFrom, CONDITION_DEFAULTS } from '../src/conditions.js'
import { failedInARow } from '../src/failures.js'
import { kindOf, ROWS, type RowKind } from '../src/rows.js'
import { eachRunOnce } from '../src/state.js'

const NOW = Date.parse('2026-01-01T12:00:00Z')
const at = (minutes: number): string => new Date(NOW - minutes * 60_000).toISOString()
const ROLE = 'role:web:commands'
const SEAT = 'seat:fleet:token'

/** A row of each kind, written as its writer writes it. */
const written: Record<RowKind, Partial<SpendRecord>> = {
  run: {},
  end: { workerless: true },
  worker: { kind: 'worker' },
  later: { kind: 'later' },
  probe: { kind: 'probe', key: 'role:other:commands' },
  check: { kind: 'check', key: 'app:other:credential', met: true },
}
const row = (kind: RowKind, more: Partial<SpendRecord> = {}): SpendRecord => ({
  at: at(5), item: 'o/r#1', role: 'web', seat: 'fleet', run: `${kind}-5`, ...written[kind], ...more,
})
const failed = [3, 2].map((n) => row('end', { at: at(n * 10), run: `f${n}`, failed: true }))
const met = (key: string): SpendRecord[] => [60, 50, 40].map((n) => row('run', { at: at(n), run: `m${n}`, cures: [key] }))

/** What the real readers make of one more row of the kind. */
const read = (kind: RowKind) => {
  const clean = row(kind)
  const twice = eachRunOnce([clean, clean].map((r) => JSON.stringify(r)).join('\n')).split('\n').length
  const clears = (key: string): boolean => conditionOf([...met(key), clean], key, CONDITION_DEFAULTS, NOW) === undefined
  const counts = (key: string): boolean => conditionsFrom([row(kind, { cures: [key] })], CONDITION_DEFAULTS, NOW).some((c) => c.key === key)
  return {
    cost: runsOf([clean]).length === 1,
    onceById: twice === 1,
    clearsRole: clears(ROLE), countsForRole: counts(ROLE),
    clearsSeat: clears(SEAT), countsForSeat: counts(SEAT),
    endsFailures: failedInARow([...failed, row(kind, { artifact: '#7' })], 'o/r#1', 'web') === 0,
  }
}

it('counts the sessions of one run as one occurrence', () => {
  const met = (run: string, minutes: number) => [
    row('worker', { at: at(minutes), run: `${run}/1`, cures: [ROLE] }),
    row('later', { at: at(minutes - 1), run: `${run}/3`, cures: [ROLE] }),
  ]
  expect(conditionOf([...met('a', 60), ...met('b', 50)], ROLE, CONDITION_DEFAULTS, NOW)).toMatchObject({ count: 2, state: 'counting', last: at(49) })
  // The worker's clean session stands before the one that met the key, so it does not end the count.
  const late = (run: string, minutes: number) => [
    row('worker', { at: at(minutes), run: `${run}/1` }),
    row('later', { at: at(minutes - 1), run: `${run}/3`, cures: [ROLE, SEAT] }),
  ]
  const three = [...late('a', 60), ...late('b', 50), ...late('c', 40)]
  for (const key of [ROLE, SEAT]) {
    expect(conditionOf(three, key, CONDITION_DEFAULTS, NOW)).toMatchObject({ count: 3 })
    expect(conditionOf([...three, row('worker', { run: 'd/1' })], key, CONDITION_DEFAULTS, NOW)).toBeUndefined()
  }
  const unnamed = row('run', { cures: [ROLE] })
  delete unnamed.run
  expect(conditionOf([unnamed, unnamed], ROLE, CONDITION_DEFAULTS, NOW)!.count).toBe(2)
})

describe('each kind of row tells each reader', () => {
  const ofRun = { cost: true, onceById: true, countsForRole: true, countsForSeat: true }
  const nothing = {
    cost: false, onceById: false, clearsRole: false, countsForRole: false, clearsSeat: false, countsForSeat: false, endsFailures: false,
  }
  const expected: Record<RowKind, ReturnType<typeof read>> = {
    run: { ...ofRun, clearsRole: true, clearsSeat: true, endsFailures: true },
    end: { ...ofRun, clearsRole: false, clearsSeat: false, endsFailures: true },
    worker: { ...ofRun, clearsRole: true, clearsSeat: true, endsFailures: false },
    later: { ...ofRun, clearsRole: false, clearsSeat: true, endsFailures: false },
    probe: nothing,
    check: nothing,
  }
  for (const kind of Object.keys(ROWS) as RowKind[]) {
    it(kind, () => {
      expect(kindOf(row(kind))).toBe(kind)
      expect(read(kind)).toEqual(expected[kind])
    })
  }

  it('and one of a kind that this build does not know tells nothing', () => {
    const strange = { ...row('run'), kind: 'constructor' } as unknown as SpendRecord
    expect(runsOf([strange])).toEqual([])
    expect(conditionOf([...met(ROLE), strange], ROLE, CONDITION_DEFAULTS, NOW)).toBeDefined()
    expect(conditionOf([...met(ROLE), { ...strange, cures: [ROLE] }], ROLE, CONDITION_DEFAULTS, NOW)!.count).toBe(3)
  })
})
