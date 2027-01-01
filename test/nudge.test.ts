import { describe, expect, it } from 'vitest'
import { newestNudge, nudgeBody } from '../src/nudge.js'

const NOW = new Date('2026-04-20T12:00:00Z')

function body(assignees = ['sarah', 'adam'], reviewers = ['abram']): string {
  return nudgeBody('2026-03-20T09:30:00Z', NOW, assignees, reviewers)
}

describe('the nudge distinguishes approving, rejecting and deferring', () => {
  // @scenario lore-review: All three endings are stated
  it('states all three endings', () => {
    const text = body()
    expect(text).toMatch(/\*\*Merge\*\* to approve every candidate still in it/)
    expect(text).toMatch(/\*\*Delete a candidate's file, then merge\*\*, to reject that candidate/)
    expect(text).toMatch(/\*\*Close without merging\*\* to defer/)
  })

  // @scenario lore-review: Rejecting is marked as remembered
  it('marks rejecting as the ending that is remembered, and says how to undo it', () => {
    expect(body()).toContain(
      'Rejecting is the one that is remembered: a rejected candidate is not proposed again ' +
        'unless its record in `rejected/` is deleted.',
    )
  })

  // @scenario lore-review: Deferring is stated as reversible
  it('states deferring as reversible', () => {
    expect(body()).toContain('Nothing is rejected, and every candidate may be proposed again.')
  })
})

describe('the nudge stands on its own', () => {
  // @scenario lore-review: The comment stands on its own
  it('says when the proposal went quiet and how long ago that was', () => {
    expect(body()).toContain('no activity since 2026-03-20, 31 days before this comment')
  })

  it('counts from the instant, and says so plainly under a day', () => {
    const at = (lastActivity: string) => nudgeBody(lastActivity, NOW, [], [])
    expect(at('2026-04-19T11:00:00Z')).toContain('since 2026-04-19, 1 day before')
    expect(at('2026-04-19T13:00:00Z')).toContain('since 2026-04-19, less than a day before')
  })

  // @scenario lore-review: The comment stands on its own
  // @scenario lore-review: Nobody is mentioned
  it('names the assignees and the store reviewers', () => {
    const text = body()
    expect(text).toContain('Assigned to review it: sarah, adam.')
    expect(text).toContain('the store reviewers can: abram.')
  })

  // @scenario lore-review: The comment stands on its own
  it('says where nobody is assigned and no store reviewers are configured', () => {
    const text = body([], [])
    expect(text).toContain('Nobody is assigned to review it.')
    expect(text).toContain('No store reviewers are configured.')
  })
})

describe('the nudge mentions nobody', () => {
  // @scenario lore-review: Nobody is mentioned
  it('carries no @ anywhere, even for a reviewer configured with one', () => {
    expect(body(['sarah'], ['@abram'])).not.toContain('@')
  })
})

describe('a nudge is recognized by its marker', () => {
  const comment = (body: string, createdAt: string, author = 'sarah') => ({
    number: 7,
    author,
    body,
    createdAt,
  })

  it('finds none where nobody has commented', () => {
    expect(newestNudge([])).toBeUndefined()
  })

  it('finds the newest nudge among replies, whoever posted it', () => {
    const found = newestNudge([
      comment(nudgeBody('2026-01-01', NOW, ['sarah'], []), '2026-01-09T10:00:00Z', 'github-actions[bot]'),
      comment('I will look at this next week.', '2026-01-10T10:00:00Z'),
      comment(nudgeBody('2026-01-10', NOW, ['sarah'], []), '2026-01-18T10:00:00Z', 'sarah'),
      comment('Still meaning to.', '2026-01-19T10:00:00Z'),
    ])
    expect(found).toEqual({ at: '2026-01-18T10:00:00Z', quietSince: '2026-01-10' })
  })

  it('does not take a reply quoting a nudge for a nudge', () => {
    const raw = nudgeBody('2026-01-01', NOW, [], [])
    const quoted = raw.split('\n').map((l) => `> ${l}`).join('\n')
    const rendered = raw.split('\n').slice(1).join('\n')
    for (const reply of [quoted, `Done, see below.\n\n${raw}`, rendered]) {
      expect(newestNudge([comment(reply, '2026-01-09T10:00:00Z')])).toBeUndefined()
    }
  })
})
