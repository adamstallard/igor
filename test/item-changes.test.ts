import { describe, expect, it } from 'vitest'
import { answersFor, questionsIn, tasksIn, tickedSince, tookAway, type HeldChange, type HeldChanges, type Trees } from '../src/item-changes.js'

const YES = { said: 'yes' } as const
const change = (tasks: string, questions = 0): HeldChange => ({ tasks: tasksIn(tasks), questions })
/** A tree that holds `x` with these tasks, or no change at all. */
const held = (tasks?: string): HeldChanges => new Map(tasks === undefined ? [] : [['x', change(tasks)]])
const answer = (trees: Trees, met: Parameters<typeof answersFor>[3] = YES) => answersFor(['x'], [], trees, met).get('x')
const trees = (given: string | undefined, result: string | undefined, removed = false): Trees => ({
  given: held(given), removed: new Set(removed ? ['x'] : []), result: held(result),
})

describe('what became of a change', () => {
  it('reads a task of any form, and counts only an x as done', () => {
    expect(tasksIn('## 1\n- [x] a\n* [X] b\n  - [ ] c\n1. [] d\n- [~] e\ntext\n- [1](https://example.invalid)\n- [  ] f\n')).toEqual([
      { task: 'a', done: true }, { task: 'b', done: true }, { task: 'c', done: false }, { task: 'd', done: false }, { task: 'e', done: false }, { task: 'f', done: false },
    ])
  })

  // Every combination in which a change can be there or not.
  it.each([
    { given: true, removed: false, result: true, is: 'finished', away: false },
    { given: true, removed: false, result: false, is: undefined, away: true },
    { given: true, removed: true, result: true, is: 'finished', away: false },
    { given: true, removed: true, result: false, is: 'gone', away: false },
    { given: false, removed: false, result: true, is: 'finished', away: false },
    { given: false, removed: false, result: false, is: 'gone', away: false },
    { given: false, removed: true, result: true, is: 'finished', away: false },
    { given: false, removed: true, result: false, is: 'gone', away: false },
  ])('given $given, removed by the base $removed, result $result', ({ given, removed, result, is, away }) => {
    const list = (there: boolean): string | undefined => (there ? '- [x] 1 A\n' : undefined)
    const all = trees(list(given), list(result), removed)
    expect(tookAway('x', all)).toBe(away)
    if (away) expect(() => answer(all)).toThrow('x')
    else expect(answer(all)).toMatchObject({ is })
  })

  it('is open for the first reason that holds', () => {
    const all = trees('- [ ] 1 A\n', '- [ ] 1 A\n')
    expect(answer(all, { said: 'no', why: 'half' })).toMatchObject({ is: 'open', why: 'worker-said-no', detail: 'half', tasks: { left: 1, total: 1 } })
    expect(answer(all, { said: 'nothing' })).toMatchObject({ is: 'open', why: 'worker-did-not-say' })
    expect(answer(all)).toMatchObject({ is: 'open', why: 'tasks-left', tasks: { left: 1, total: 1 } })
  })

  it('is new where the item did not have it, and is no reason to hold the others back', () => {
    const result = new Map([...held('- [x] A\n'), ['y', change('- [ ] B\n')] as const])
    const answers = answersFor(['x'], ['x', 'y', 'z'], { ...trees('- [x] A\n', undefined), result }, YES)
    expect([...answers]).toEqual([['x', { is: 'finished' }], ['y', { is: 'new', tasks: { left: 1, total: 1 } }]])
  })

  it('waits for the tasks of every change of the item', () => {
    const both = new Map([...held('- [x] A\n'), ['y', change('- [ ] B\n')] as const])
    expect([...answersFor(['x', 'y'], [], { given: both, removed: new Set(), result: both }, YES).values()]).toMatchObject([
      { is: 'open', why: 'tasks-left', tasks: { left: 0, total: 1 } }, { is: 'open', why: 'tasks-left', tasks: { left: 1, total: 1 } },
    ])
  })

  it('counts the tasks of a list that the worker removed, and lets it remove a single task', () => {
    expect(answer(trees('- [x] A\n- [ ] B\n', ''))).toMatchObject({ why: 'tasks-left', tasks: { left: 1, total: 2 } })
    expect(answer(trees('- [x] A\n- [ ] B\n', '- [x] A\n'))).toEqual({ is: 'finished' })
    // A worker that kept both sides' lines of a conflict left one open.
    expect(answer(trees('<<<<<<< HEAD\n- [x] A\n=======\n- [ ] A\n>>>>>>> b\n', '- [x] A\n- [ ] A\n'))).toMatchObject({ why: 'tasks-left', tasks: { left: 1, total: 2 } })
  })

  it('waits for an answer to the open questions of a change, and of no other', () => {
    const both = new Map([['x', change('- [x] A\n', 2)], ['y', change('- [x] B\n')]])
    expect([...answersFor(['x', 'y'], [], { given: both, removed: new Set(), result: both }, YES).values()]).toMatchObject([
      { is: 'open', why: 'open-questions' }, { is: 'finished' },
    ])
  })
})

describe('the open questions of a design.md', () => {
  it.each([
    ['one for each list item', '## Open Questions\n\n- One?\n  - a detail\n- Two?\n\n## More\n- x\n', 2],
    ['one for each heading', '## Open Questions\n### One?\n- a\n- b\n### Two?\ntext\n', 2],
    ['one where they are in plain text', '# Design\n\n## open questions\n\nShould it retry?\n', 1],
    ['none in an empty section', '## Open Questions\n\n<!-- - Example? -->\n', 0],
    ['none where it says so', '## Open Questions\nNone.\n', 0],
    ['none elsewhere', '## Risks\n- One?\n', 0],
    ['those of every section, each up to the next heading of its level', '### Open questions:\n- One?\n#### Two?\n- CSV\n- JSON\n### Risks\n- x\n## 5. Open Questions ##\nNone.\n# Open Question\nThree?\n', 3],
    ['one that says no to something', '## Open Questions\nNo format is chosen yet.\n', 1],
    ['one without a question mark, added below none', '## Open Questions\nNone.\n\n- Decide whether the export holds drafts.\n', 1],
    ['one in another alphabet', '## Open Questions\n- Какой формат выбрать?\n', 1],
    ['one in the heading', '## 2. Open question: which format?\n', 1],
    ['those under a heading of another form', 'Open Questions\n---\n- A?\n\n**Open questions:**\n\n - B?\n## Risks\n- x\n', 2],
    ['those below headings that only group them', '## Open Questions\n\n- A?\n\n### Facts to measure\n\n- B\n- C\n\n### The format\n\nCSV or JSON.\n', 4],
    ['one that starts with none', '## **Open Questions**\nNone of the two formats is chosen yet: which one?\n', 1],
    ...['- None.', '(none)', '_None._', 'N/A', 'No open questions.', 'None at this time.', 'There are no open questions.'].map((text) => [`none in ${JSON.stringify(text)}`, `## Open Questions\n\n${text}\n`, 0] as [string, string, number]),
  ] as [string, string, number][])('%s', (_, design, count) => expect(questionsIn(design)).toBe(count))
})

describe('the tasks that a pull request ticks', () => {
  it.each([
    ['one that it reworded too', '- [ ] Add tests\n', '- [x] Add the tests\n', 1],
    ['a numbered one that it reworded too', '- [x] 1.1 A\n- [ ] 1.2 B\n', '- [x] 1.1 A\n- [x] 1.2 B now\n', 1],
    ['one of two with the same words', '- [x] T\n- [ ] T\n', '- [x] T\n- [x] T\n', 1],
    ['none, where the list is numbered anew', '- [x] 1.1 A\n- [ ] 1.2 B\n', '- [ ] 1.1 New\n- [x] 1.2 A\n- [ ] 1.3 B\n', 0],
    ['one, where a done one is removed beside it', '- [x] A\n- [ ] B\n', '- [x] B\n', 1],
    ['none, where a done one is reworded', '- [x] 1.1 A\n- [ ] 1.2 B\n', '- [x] 1.1 A well\n- [ ] 1.2 B\n', 0],
    ['none, where nothing changed and two have the same words', '- [x] T\n- [ ] T\n', '- [x] T\n- [ ] T\n', 0],
    ['every done one of a change that the base does not hold', '', '- [x] A\n- [ ] B\n- [x] C\n', 2],
    ['none, where a done one is unticked', '- [x] A\n', '- [ ] A\n', 0],
  ])('%s', (_, base, now, expected) => expect(tickedSince(tasksIn(base), tasksIn(now))).toBe(expected))
})
