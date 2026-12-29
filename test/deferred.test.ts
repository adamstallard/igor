import { describe, expect, it } from 'vitest'
import type { Candidate } from '../src/adapter.js'
import {
  defer,
  NO_DEFERRALS,
  prune,
  shouldDefer,
  type Deferral,
} from '../src/deferred.js'

const NOW = Date.parse('2026-09-14T12:00:00Z')
const DAY = 24 * 60 * 60 * 1000

function candidate(over: Partial<Candidate> = {}): Candidate {
  return {
    id: 'github:o/r#7',
    tracker: 'github',
    repo: 'o/r',
    native: '7',
    url: 'https://github.com/o/r/issues/7',
    title: 'A bug',
    body: 'It breaks.',
    author: 'reporter',
    state: 'open',
    labels: ['bug'],
    assignees: [],
    holders: [],
    paths: [],
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-14T11:00:00Z',
    ageDays: 13,
    idleDays: 0,
    ...over,
  }
}

describe('recording a handoff', () => {
  it('keys on the item and stamps when it was handed back', () => {
    const state = defer(NO_DEFERRALS, candidate(), 'could not reproduce', NOW)
    expect(state.items['github:o/r#7']).toEqual({
      at: '2026-09-14T12:00:00.000Z',
      reason: 'could not reproduce',
    })
  })

  it('replaces an earlier record for the same item rather than accumulating', () => {
    const once = defer(NO_DEFERRALS, candidate(), 'first', NOW)
    const twice = defer(once, candidate({ title: 'Edited' }), 'second', NOW + 1000)
    expect(Object.keys(twice.items)).toEqual(['github:o/r#7'])
    expect(twice.items['github:o/r#7']?.reason).toBe('second')
  })

  // The limit is on the number of items in the record: 500.
  // @scenario work-triage: A deferral past the limit is forgotten
  it('drops the item that changed longest ago where 500 others are on record', () => {
    const at = (i: number): string => new Date(NOW - i * 60_000).toISOString()
    const items = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`i${i}`, { at: at(i + 1), reason: 'x' }]))
    const kept = Object.keys(defer({ items }, candidate(), 'r', NOW).items)
    expect(kept).toHaveLength(500)
    expect(kept).toContain('github:o/r#7')
    expect(kept).not.toContain('i499')
  })

  it('leaves the original untouched, since the caller may still be reading it', () => {
    const before = defer(NO_DEFERRALS, candidate(), 'first', NOW)
    defer(before, candidate({ id: 'github:o/r#8' }), 'second', NOW)
    expect(Object.keys(before.items)).toEqual(['github:o/r#7'])
  })
})

describe('pruning', () => {
  const aged = (id: string, daysAgo: number): [string, Deferral] => [
    id,
    { at: new Date(NOW - daysAgo * DAY).toISOString(), reason: 'x' },
  ]

  it('drops no entry for its age, since time passing answers nothing', () => {
    const items = Object.fromEntries([aged('a', 5), aged('b', 1000)])
    expect(prune({ items }).items).toEqual(items)
  })

  it('caps the record and keeps the newest', () => {
    const items = Object.fromEntries(Array.from({ length: 520 }, (_, i) => aged(`i${i}`, i / 100)).reverse())
    const kept = Object.keys(prune({ items }).items)
    expect(kept).toHaveLength(500)
    expect(kept).toContain('i0')
    expect(kept).not.toContain('i519')
  })
})

describe('which outcomes are about the item', () => {
  it('records an ordinary handoff', () => {
    expect(shouldDefer('handed-off', 'nothing-to-do')).toBe(true)
    expect(shouldDefer('handed-off', 'failure')).toBe(true)
  })

  // @scenario work-triage: Running out of budget is not a decision about the item
  it('does not record running out of money, which says nothing about the item', () => {
    expect(shouldDefer('handed-off', 'budget')).toBe(false)
  })

  // Like a budget that ran out, a seat that could not be read says nothing about the item.
  // @scenario work-triage: A seat that could not be read is no more a decision about the item
  it('does not record a handoff the Igor’s own configuration caused', () => {
    // The cure key names a role's command list, which no comment on the item could change —
    // and the next item would meet the same wall.
    expect(shouldDefer('handed-off', 'failure', ['role:generalist:commands'])).toBe(false)
    expect(shouldDefer('handed-off', 'nothing-to-do', ['role:generalist:commands'])).toBe(false)
    expect(shouldDefer('handed-off', 'failure', ['seat:team:token'])).toBe(false)
  })

  it('does not record one that named several, and treats an empty list as none', () => {
    // A run can be refused an action and denied a command at once. Either key alone is reason
    // enough not to park the item, and a list with nothing in it is a handoff naming nothing.
    expect(shouldDefer('handed-off', 'failure', ['role:generalist:allow', 'seat:team:token'])).toBe(false)
    expect(shouldDefer('handed-off', 'failure', [])).toBe(true)
  })

  it('records nothing for an outcome that was not a handoff', () => {
    for (const outcome of ['produced', 'stopped', 'lost', 'refused']) {
      expect(shouldDefer(outcome, undefined)).toBe(false)
    }
  })
})
