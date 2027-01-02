import { describe, expect, it } from 'vitest'
import { fateOf, type Fate, type Kind } from '../src/path-fate.js'

const KINDS: Kind[] = ['absent', 'file', 'link', 'submodule', 'ignored', 'unreadable']
const SPEC = 'openspec/changes/add-x/proposal.md'

/** What each pair of states comes to, in the order of `KINDS`, past phase one. */
const NOW: Record<Kind, Fate[]> = {
  // before:      absent       file         link         submodule    ignored      unreadable
  absent:     ['nothing',   'deleted',   'deleted',   'deleted',   'nothing',   'deleted'],
  file:       ['published', 'published', 'published', 'published', 'published', 'published'],
  link:       ['published', 'published', 'published', 'published', 'published', 'published'],
  submodule:  ['left-out',  'left-out',  'left-out',  'left-out',  'left-out',  'left-out'],
  ignored:    ['nothing',   'nothing',   'nothing',   'nothing',   'nothing',   'nothing'],
  unreadable: ['left-out',  'left-out',  'left-out',  'left-out',  'left-out',  'left-out'],
}

describe('what a run does with a path that its worker changed', () => {
  const each = KINDS.flatMap((now) => KINDS.map((before, n) => ({ before, now, two: NOW[now][n]! })))

  it.each(each)('from $before to $now: $two', ({ before, now, two }) => {
    expect(fateOf(before, now, 'src/a', 'two')).toBe(two)
    expect(fateOf(before, now, SPEC, 'two')).toBe(two)
    // Phase one publishes a specification alone, and stops on what it cannot read, wherever that is.
    const unread = now === 'unreadable'
    expect(fateOf(before, now, SPEC, 'one')).toBe(unread ? 'stops' : two)
    expect(fateOf(before, now, 'src/a', 'one')).toBe(unread ? 'stops' : two === 'nothing' ? 'nothing' : 'left-out')
    // No run can publish a name that is not text, and none leaves one out without stopping.
    for (const phase of ['one', 'two'] as const) expect(fateOf(before, now, undefined, phase)).toBe(two === 'nothing' ? 'nothing' : 'stops')
  })
})
