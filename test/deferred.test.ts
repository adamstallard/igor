import { describe, expect, it } from 'vitest'
import type { Candidate, Comment } from '../src/adapter.js'
import { claimMessage, stopReceipt } from '../src/claiming.js'
import {
  defer,
  fingerprint,
  NO_DEFERRALS,
  prune,
  shouldDefer,
  stillDeferred,
  type Deferral,
} from '../src/deferred.js'
import type { Role } from '../src/role.js'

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

const said = (author: string): Comment => ({ author, at: '2026-09-14T11:30:00Z', body: 'here is why', accounts: {} })

describe('the fingerprint', () => {
  it('ignores the timestamp, which the Igor’s own handoff moves', () => {
    // The whole point: an item comes back because its updatedAt changed, so a fingerprint
    // including it would match nothing and defer nothing.
    expect(fingerprint(candidate({ updatedAt: '2026-09-20T00:00:00Z', idleDays: 6 }))).toBe(
      fingerprint(candidate()),
    )
  })

  it('changes when any field a person can edit changes', () => {
    const base = fingerprint(candidate())
    const edits: Partial<Candidate>[] = [
      { title: 'A different bug' },
      { body: 'It breaks differently.' },
      { labels: ['bug', 'urgent'] },
      { assignees: ['alice'] },
      { state: 'closed' },
    ]
    for (const edit of edits) expect(fingerprint(candidate(edit))).not.toBe(base)
  })

  it('does not change when labels are merely reordered', () => {
    expect(fingerprint(candidate({ labels: ['b', 'a'] }))).toBe(fingerprint(candidate({ labels: ['a', 'b'] })))
  })

  it('separates fields with something they cannot contain', () => {
    // Otherwise shifting the boundary between title and body is indistinguishable from an edit
    // to neither.
    expect(fingerprint(candidate({ title: 'A', body: 'B C' }))).not.toBe(
      fingerprint(candidate({ title: 'A B', body: 'C' })),
    )
  })
})

describe('whether an item is still deferred', () => {
  const entry: Deferral = { fingerprint: fingerprint(candidate()), at: '2026-09-14T11:00:00Z', reason: 'x' }

  it('holds when nothing has changed and nobody has spoken', () => {
    expect(stillDeferred(entry, candidate(), [], 'igor-bot')).toBe(true)
  })

  it('lifts when anyone else replies, since a handoff asks for one', () => {
    expect(stillDeferred(entry, candidate(), [said('alice')], 'igor-bot')).toBe(false)
  })

  it('holds when the only voice on the item is the Igor’s own', () => {
    expect(stillDeferred(entry, candidate(), [said('igor-bot'), said('igor-bot')], 'igor-bot')).toBe(true)
  })

  it('lifts on an edit even where nobody commented', () => {
    expect(stillDeferred(entry, candidate({ title: 'Rewritten' }), [], 'igor-bot')).toBe(false)
  })

  it('lifts when the holder changed, which is a person taking or releasing it', () => {
    expect(stillDeferred(entry, candidate({ assignees: ['alice'] }), [], 'igor-bot')).toBe(false)
  })

  it('defers nothing without a record, so a lost cache costs a repeat and not silence', () => {
    expect(stillDeferred(undefined, candidate(), [], 'igor-bot')).toBe(false)
  })
})

describe('whether the Igor’s own claim ends a handoff', () => {
  const entry: Deferral = { fingerprint: fingerprint(candidate()), at: '2026-09-14T11:00:00Z', reason: 'x', handoff: 'handoff' }
  const role = { name: 'backend' } as Role
  const own = (body: string, link: string): Comment => ({ author: 'igor-bot', bot: true, at: '2026-09-14T11:00:00Z', body, link, accounts: {} })
  const handoff = own('Which side?', 'handoff')
  const claim = own(claimMessage(role, 'igor-bot'), 'claim')
  const catchUp = own(claimMessage(role, 'igor-bot', true), 'catch-up')
  const receipt = own(stopReceipt(role, { status: 'stopped', fromHolder: true }), 'receipt')
  const holds = (record: Deferral, ...spoken: Comment[]): boolean => stillDeferred(record, candidate(), spoken, 'igor-bot')

  it('does where it follows the handoff', () => {
    expect(holds(entry, handoff, claim)).toBe(false)
    // An Igor that runs under a person's own account.
    const { bot: _bot, ...unmarked } = claim
    expect(holds(entry, handoff, unmarked)).toBe(false)
    // The read of comments starts at the time of the record. That can be a moment after the handoff
    // was posted, and then the handoff is not among them.
    expect(holds(entry, claim)).toBe(false)
  })

  it('does not where it is the claim of the run that handed the item back, though the clocks disagree', () => {
    expect(holds(entry, claim, handoff)).toBe(true)
    const { handoff: _link, ...unlinked } = entry
    expect(holds(unlinked, claim, handoff)).toBe(true)
  })

  // @scenario work-triage: An update's claim ends nothing
  it('does not where it only updates the open pull request, or is quoted in another message', () => {
    expect(holds(entry, handoff, catchUp)).toBe(true)
    expect(holds(entry, handoff, own(`${claim.body}\n\nThat is what I said.`, 'quote'))).toBe(true)
  })

  // @scenario work-triage: A stopped run's claim ends nothing
  it('does not where somebody stopped its run, and does where they stopped only a later update', () => {
    expect(holds(entry, handoff, claim, receipt)).toBe(true)
    expect(holds(entry, handoff, claim, receipt, claim)).toBe(false)
    expect(holds(entry, handoff, claim, catchUp, receipt)).toBe(false)
    expect(holds(entry, handoff, claim, own('Waiting on #5.', 'note'), receipt)).toBe(true)
  })

  it('does not where two processes of the Igor claimed the item and both were stopped', () => {
    expect(holds(entry, handoff, claim, { ...claim, link: 'claim-2' }, receipt, { ...receipt, link: 'receipt-2' })).toBe(true)
  })

  it('does where a run finished before the one that was stopped', () => {
    expect(holds(entry, handoff, claim, own('Opened #9.', 'pr'), { ...claim, link: 'claim-2' }, receipt)).toBe(false)
  })
})

describe('recording a handoff', () => {
  it('keys on the item and stamps when it was handed back', () => {
    const state = defer(NO_DEFERRALS, candidate(), 'could not reproduce', NOW)
    expect(state.items['github:o/r#7']).toEqual({
      fingerprint: fingerprint(candidate()),
      at: '2026-09-14T12:00:00.000Z',
      reason: 'could not reproduce',
    })
  })

  it('holds the item whether or not the Igor’s own label is still on, and lifts on any other label', () => {
    const label = 'igor:backend'
    const handedOver = candidate({ labels: ['bug', label], holders: [label] })
    const [entry] = Object.values(defer(NO_DEFERRALS, handedOver, 'r', NOW).items) as Deferral[]
    for (const [item, holds] of [[candidate(), true], [handedOver, true], [candidate({ labels: [] }), false]] as const) {
      expect(stillDeferred(entry, item, [], 'igor-bot')).toBe(holds)
    }
  })

  it('replaces an earlier record for the same item rather than accumulating', () => {
    const once = defer(NO_DEFERRALS, candidate(), 'first', NOW)
    const twice = defer(once, candidate({ title: 'Edited' }), 'second', NOW + 1000)
    expect(Object.keys(twice.items)).toEqual(['github:o/r#7'])
    expect(twice.items['github:o/r#7']?.reason).toBe('second')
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
    { fingerprint: 'f', at: new Date(NOW - daysAgo * DAY).toISOString(), reason: 'x' },
  ]

  it('drops entries past thirty days, so a quiet Igor’s record shrinks', () => {
    const state = { ...NO_DEFERRALS, items: Object.fromEntries([aged('a', 5), aged('b', 31)]) }
    expect(Object.keys(prune(state, NOW).items)).toEqual(['a'])
  })

  it('caps the record and keeps the newest', () => {
    const items = Object.fromEntries(Array.from({ length: 520 }, (_, i) => aged(`i${i}`, i / 100)).reverse())
    const kept = Object.keys(prune({ ...NO_DEFERRALS, items }, NOW).items)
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

  it('does not record running out of money, which says nothing about the item', () => {
    expect(shouldDefer('handed-off', 'budget')).toBe(false)
  })

  it('does not record a handoff the Igor’s own configuration caused', () => {
    // The cure key names a role's command list, which no comment on the item could change —
    // and the next item would meet the same wall.
    expect(shouldDefer('handed-off', 'failure', ['role:generalist:commands'])).toBe(false)
    expect(shouldDefer('handed-off', 'nothing-to-do', ['role:generalist:commands'])).toBe(false)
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
