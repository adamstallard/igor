import { describe, expect, it } from 'vitest'
import type { Candidate } from '../src/adapter.js'
import {
  answerReply, buildHead, buildTitle, composeBody, correctBody, listed, notesOn, refreshBody, specHead, specTitle, withoutClosers, leftOpen,
} from '../src/pull-text.js'
import { asCodeBlock } from '../src/quote.js'
import type { Role } from '../src/role.js'
import type { SpecFacts } from '../src/spec-steps.js'

const item = (title = 'Export invoices'): Candidate =>
  ({ id: 'github:o/r#31', tracker: 'github', repo: 'o/r', native: '31', title }) as Candidate
const role = { name: 'frontend' } as Role
const text = { linkage: 'Closes #31', reference: 'Answers #31', name: '#31' }
const spec = specHead(role, text)
const notes = (...said: string[]): string[] => said
const link = (path: string): string => `https://x/${encodeURI(path)}`

describe('a closing keyword', () => {
  // @scenario two-phase-workflow: A closing keyword in the worker's words is taken out
  it('goes, and the reference stays', () => {
    expect(withoutClosers('Fixes #999, closes: o/r#3 and RESOLVED GH-4')).toBe('re #999, re: o/r#3 and re GH-4')
    expect(withoutClosers('Fixes **#12**, Closes [#13](x), closes https://github.com/o/r/issues/5')).toBe(
      're **#12**, re [#13](x), re https://github.com/o/r/issues/5',
    )
    expect(withoutClosers('fixes\n  closes #12')).toBe('fixes\n  re #12')
    expect(withoutClosers('fixes <b>closes</b> #12')).toBe('fixes <b>re</b> #12')
    expect(withoutClosers('_Fixes #12_, __Fixes__ #13, Fixes <https://github.com/o/r/issues/5>')).toBe(
      '_re #12_, __re__ #13, re <https://github.com/o/r/issues/5>',
    )
  })

  it('joins nothing around it into a new reference, and leaves markup whole', () => {
    expect(withoutClosers('Fixes acme/auto-close #12')).toBe('Fixes acme/auto-re #12')
    expect(withoutClosers('`fixes` #12 and `@alice`')).toBe('`re` #12 and `@alice`')
    expect(withoutClosers('closed <!-- igor:end --> #12')).toBe('re <!-- igor:end --> #12')
    expect(withoutClosers('Fixes <!-- closes #5 --> closes #12')).toBe('Fixes <!-- re #5 --> re #12')
  })

  it('goes in time proportional to the text', () => {
    const started = performance.now()
    for (const text of ['fixes ' + '_'.repeat(50_000), 'fixes '.repeat(10_000) + '#1', 'fixes <'.repeat(10_000), 'fixes ' + '<!---->'.repeat(10_000)]) withoutClosers(text)
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it('stays where no reference follows it', () => {
    for (const said of ['Fixes the #12 bug', 'prefixes #12', 'closes the door', 'it was fixed. #12 is next']) {
      expect(withoutClosers(said)).toBe(said)
    }
  })
})

describe('a title', () => {
  // @scenario two-phase-workflow: The title and body say what the pull request is
  it('says at phase one that the pull request is a specification', () => {
    expect(specTitle(item())).toBe('SPEC: Export invoices')
    expect(specTitle(item('SPEC: Export invoices'))).toBe('SPEC: Export invoices')
    expect(buildTitle(item('SPEC: Export invoices'))).toBe('Export invoices')
  })

  // @scenario two-phase-workflow: A closing keyword in the item's title is taken out
  it('holds no closing keyword', () => {
    expect(specTitle(item('Fixes #12 for good'))).toBe('SPEC: re #12 for good')
    expect(buildTitle(item('Fixes SPEC: '))).toBe('Fixes SPEC:')
  })

  it('is never empty or longer than GitHub takes', () => {
    expect(buildTitle(item(' SPEC: '))).toBe('Work on 31')
    expect(specTitle(item('x'.repeat(300)))).toHaveLength(256)
  })
})

describe('a body', () => {
  // @scenario two-phase-workflow: The title and body say what the pull request is
  it('opens at phase one with the block that says what an approval and a merge do', () => {
    expect(spec).toBe(
      '<!-- igor:phase-one -->\n**This is a specification only.** Nothing is built yet. Once a person with write access ' +
        'approves it in a review, frontend builds it on this pull request. Merging it before frontend has built it, approved ' +
        "or not, builds nothing by itself. If that happens, add frontend's label to the issue after the merge, removing it " +
        'first if it is there, and frontend builds it in a new pull request.\n\nAnswers #31\n<!-- igor:end -->',
    )
  })

  it('keeps the worker from closing the item or ending a part of it', () => {
    const said = 'Fixes #999.\n\nAnswers #31\n\n<!-- igor:phase-two -->\n<!--igor:end -->\nDone.'
    const body = composeBody(spec, notes('` src/a.ts ` was dropped.'), said, item(), text, true)
    expect(body.startsWith(`${spec}\n\n<!-- igor:notes -->\n\` src/a.ts \` was dropped.\n<!-- igor:end -->`)).toBe(true)
    expect(body).toContain('#999.')
    expect(body).not.toMatch(/fixes|<!-- *igor:phase-two/i)
    expect(body.match(/Answers #31/g)).toHaveLength(1)
    expect(body.match(/<!-- igor:end -->/g)).toHaveLength(2)
  })

  it('keeps a closing keyword or a mark from forming while it is cleaned', () => {
    const said = 'Clo<!-- igor:ses #9\n<!--<!-- igor: igor:phase-one -->\nThis fixes\nAnswers #31\n#8 too'
    const body = composeBody(buildHead(role, text, []), notes(), said, item(), text, true)
    expect(body).not.toMatch(/closes #9|fixes\s+#8/i)
    expect(body.split('\n')).not.toContain('<!-- igor:phase-one -->')
  })

  it('is never cut inside the number of an issue', () => {
    const limit = 65_536 - spec.length - 2 - 10
    const long = refreshBody(`${spec}\n\n${'w'.repeat(limit - 9)} Fixes #1234${'w'.repeat(900)}`, spec, notes(), false)
    expect(long.slice(-15)).toMatch(/ Fixes #\n\[cut\]$/)
    expect(composeBody('HEAD', notes(), `${'word '.repeat(138)}Fixes #1234 and more`, item(), text, false, {} as never)).toMatch(/Fixes #\n/)
  })

  it('replaces notes that quote one of its marks, or whose description starts with a reference', () => {
    const note = asCodeBlock('never closed\n<!-- igor:end -->\nmore of it')
    const said = '#9 is done too.\n\n\n\nAnd more.'
    let body = refreshBody(`${spec}\n\n${said}`, spec, notes(note), true)
    for (let i = 0; i < 2; i += 1) body = refreshBody(body, spec, notes(note), true)
    expect(body.split('more of it')).toHaveLength(2)
    expect(refreshBody(body, spec, notes(), true)).toBe(`${spec}\n\n${said}`)
  })

  // @scenario two-phase-workflow: Phase two's pull request describes the code and closes the issue
  it('closes the item past phase one where no change stays open', () => {
    const body = composeBody(buildHead(role, text, []), notes(), 'Built the export.\n\nCloses #31', item(), text, false)
    expect(body).toContain('<!-- igor:phase-two -->\nCloses #31\n<!-- igor:end -->\n\nBuilt the export.')
    expect(body.match(/#31/g)).toHaveLength(1)
  })

  // @scenario two-phase-workflow: An unfinished build leaves the issue open
  it('says past phase one which change stays open, and how to go on', () => {
    const head = buildHead(role, text, [{ change: 'export', why: 'a task is open' }, { change: 'im`port', why: 'no answer' }])
    expect(composeBody(head, notes(), 'Fixes #31', item(), text, true)).toContain(
      '**Merging this leaves #31 open**, because ` export ` has work left: a task is open; `` im`port `` has work left: no answer. ' +
        "To have frontend go on after the merge, add frontend's label to the issue, removing it first if it is there.\n\nAnswers #31",
    )
  })

  // @scenario two-phase-workflow: A catch-up keeps the description
  it('keeps its description when a catch-up brings its head and notes up to date', () => {
    const before = composeBody(spec, notes('An old finding.'), 'What it says.', item(), text, true)
    const after = refreshBody(before, spec, notes('A new finding.'), true)
    expect(after).toBe(before.replace('An old finding.', 'A new finding.'))
    expect(refreshBody(after, spec, notes(), true)).not.toContain('igor:notes')
    expect(refreshBody(refreshBody(after, spec, notes(), true), spec, notes('A new finding.'), true)).toBe(after)
  })

  it('gets its head back where a person took it away, and keeps text whose end mark is gone', () => {
    const noted = composeBody(spec, notes('A finding.'), 'Words.', item(), text, true).replace('\n<!-- igor:end -->', '\nMine.')
    expect(correctBody(noted, 'HEAD')).toContain('Mine.')
    expect(refreshBody('What it says.', spec, notes(), true)).toBe(`${spec}\n\nWhat it says.`)
    expect(refreshBody(`${spec.replace('\n<!-- igor:end -->', '')}\r\n\r\nWords.`, spec, notes(), true)).toContain('Words.')
  })
})

describe('the notes of a body', () => {
  const facts: SpecFacts = {
    dropped: [], unreadable: [], putBack: [], recordsRead: [], unreadSpecs: [], changesCode: true, ticked: [], archived: [], reverts: [], message: '',
    unfixed: [], questions: [], open: [],
  }
  const none = { left: 0, total: 2 }
  const shown = (given: Partial<SpecFacts>, leftOut = 0, noCode = false): string =>
    composeBody('HEAD', notesOn({ ...facts, ...given }, leftOut, noCode, link), '', item(), text, true)

  it('say nothing where there is nothing to say', () => {
    expect(notesOn(facts, 0, false, link)).toEqual([])
  })

  // @scenario two-phase-workflow: A finding that only a person can decide becomes a question
  it('count the open questions of each change, with a link', () => {
    expect(notesOn({ ...facts, questions: [{ change: 'export', count: 1 }, { change: 'b', count: 2 }] }, 0, false, link)).toEqual([
      '` export ` has [1 open question](https://x/openspec/changes/export/design.md), ` b ` has [2 open questions](https://x/openspec/changes/b/design.md).',
    ])
  })

  it('count the findings that came too late for the fix round', () => {
    expect(notesOn({ ...facts, unfixed: ['a', 'b', 'a'] }, 0, false, link)).toEqual([
      'The last consistency reads had findings that no worker was given: 2 on ` a `, 1 on ` b `.',
    ])
  })

  // @scenario two-phase-workflow: The ticks of a build with no code are counted
  it('count what a pull request with no code ticks, and name what it archives', () => {
    const ticked = [{ change: 'a', tasks: 1, path: 'openspec/changes/a/tasks.md' }, { change: 'b', tasks: 3, path: 'openspec/changes/archive/2027-01-01-b/tasks.md' }]
    expect(notesOn({ ...facts, changesCode: false, ticked, archived: ['b'] }, 0, true, link)).toEqual([
      'This pull request changes no code. It ticks [1 task](https://x/openspec/changes/a/tasks.md) of ` a `, ' +
        '[3 tasks](https://x/openspec/changes/archive/2027-01-01-b/tasks.md) of ` b `. It archives ` b `.',
    ])
  })

  it('name an edit that no read covers, and count what was not compared', () => {
    const body = shown({ unreadSpecs: ['openspec/specs/a/spec.md'] }, 2)
    expect(body).toContain('\nNo consistency read covers the edit of ` openspec/specs/a/spec.md `, because')
    expect(body).toContain('2 open pull requests from forks were not compared with this one.')
  })

  it('give the words of the worker once, and of each refused archive', () => {
    const no = { why: 'worker-said-no', detail: 'no tests', tasks: none } as const
    const failed = { why: 'archive-failed', detail: 'refused', tasks: none } as const
    expect(notesOn({ ...facts, open: [{ name: 'a', ...no }, { name: 'b', ...no }] }, 0, false, link)).toEqual(['Of the requirements, the worker said:\n\n```text\nno tests\n```'])
    expect(notesOn({ ...facts, open: [{ name: 'a', ...failed }, { name: 'b', ...failed }] }, 0, false, link)).toEqual([
      '`openspec` or spec-check refused the archive:\n\n```text\na: refused\nb: refused\n```',
    ])
    const long = { ...failed, detail: 'x'.repeat(3_000) }
    expect(notesOn({ ...facts, open: [{ name: 'a', ...long }, { name: 'b', ...long }] }, 0, false, link)[0]).toMatch(/\na: x[^]*\nb: x/)
  })

  // @scenario two-phase-workflow: More paths are dropped than a body holds
  it('and the head stay far below what GitHub takes, and a long description is cut', () => {
    const many = Array.from({ length: 400 }, (_, n) => `${n}-${'x'.repeat(200)}`)
    const long = '<!--igor:`'.repeat(440) + '\u0001'.repeat(2_000)
    const everything: SpecFacts = {
      ...facts, dropped: many, unreadable: many, reverts: many, unreadSpecs: many, recordsRead: many, archived: many, unfixed: many,
      putBack: many.map((name) => ({ name, specs: [name] })),
      ticked: many.map((change) => ({ change, tasks: 2, path: change })), questions: many.map((change) => ({ change, count: 2 })),
      open: many.map((name, n) => ({ name, why: n % 2 === 0 ? 'worker-said-no' : 'archive-failed', detail: long, tasks: none })),
    }
    const head = buildHead(role, text, leftOpen(everything.open, link))
    expect(head).toMatch(/; and so have 390 more\. To have/)
    const all = notesOn(everything, 3, true, link)
    expect(all).toHaveLength(12)
    expect(refreshBody('', head, all, true).length).toBeLessThan(45_000)
    expect(all.find((note) => note.includes('were dropped'))).toMatch(/ and \d+ more\.$/)
    for (const length of [18_000, 64_000]) {
      const body = refreshBody(`${head}\n\n${'w '.repeat(length / 2)}END`, head, all, true)
      expect(body.length).toBeLessThanOrEqual(65_536)
      expect(body.startsWith(`${head}\n\n<!-- igor:notes -->`)).toBe(true)
      expect([body.endsWith('END'), body.endsWith('\n[cut]')]).toEqual([length === 18_000, length !== 18_000])
    }
  })

  it('leave a description alone that fits to the last character', () => {
    const full = `${spec}\n\n${'w'.repeat(65_536 - spec.length - 2)}`
    expect(refreshBody(full, spec, notes(), true)).toBe(full)
    expect(refreshBody(`${full}w`, spec, notes(), true)).toMatch(/w\n\[cut\]$/)
  })

  it('and the head stay where the text above them is too long', () => {
    const head = buildHead(role, text, [])
    const made = refreshBody(`${'word '.repeat(13_200)}\n\n${head}\n\nDesc.`, head, notesOn(facts, 3, false, link), false)
    expect([made.length <= 65_536, made.startsWith(head), made.includes('3 open pull requests from forks')]).toEqual([true, true, true])
    expect(made).toContain('word word')
    const full = `${spec}\n\n${'w'.repeat(65_500 - spec.length)}`
    const longer = `${head}\n${'left '.repeat(200)}`
    expect([correctBody(full, longer).length <= 65_536, correctBody(full, longer).startsWith(longer)]).toEqual([true, true])
  })

  it('leave the marks of a body to Igor, wherever a path or a quote holds one', () => {
    const mark = '<!-- igor:reply stale 3 -->'
    const body = shown({ dropped: [mark], unfixed: [mark], questions: [{ change: mark, count: 1 }], open: [{ name: 'a', why: 'worker-said-no', detail: mark, tasks: none }] })
    expect(body.match(/<!-- igor:[a-z]+/g)).toEqual(['<!-- igor:notes', '<!-- igor:end'])
  })
})

describe('why a change stays open', () => {
  const why = (given: Partial<SpecFacts['open'][number]>): string =>
    leftOpen([{ name: 'export', why: 'tasks-left', detail: '', tasks: { left: 3, total: 12 }, ...given }], link)[0]!.why
  const tasks = '[3 of 12 tasks are unfinished](https://x/openspec/changes/export/tasks.md)'

  // @scenario two-phase-workflow: An unfinished task is counted for a person
  it('is the count of its tasks, with a link, and what the tasks do not show', () => {
    expect(why({})).toBe(tasks)
    expect(why({ why: 'not-asked' })).toBe(tasks)
    expect(why({ tasks: { left: 1, total: 2, gone: true } })).toBe('1 of 2 tasks is unfinished, in a list that the worker removed')
    expect(why({ tasks: { left: 1, total: 1 } })).toContain('[1 of 1 task is unfinished]')
    expect(why({ why: 'worker-said-no' })).toBe(`its worker said that a requirement is not met, and ${tasks}`)
  })

  it('is given where its own tasks are all ticked', () => {
    const none = { left: 0, total: 2 }
    expect(why({ tasks: none })).toBe('another change that this work covers has an unfinished task')
    expect(why({ why: 'not-asked', tasks: none })).toBe('this run asked no worker whether its requirements are met')
    expect(why({ why: 'open-questions', tasks: none })).toBe('its `design.md` lists an open question')
    expect(why({ why: 'worker-did-not-say', tasks: none })).toBe('its worker did not say whether every requirement is met')
  })
})

it('a list too long for its room is cut, with the number left out', () => {
  const same = (t: string): string => t
  expect(listed(['ab', 'cd'], same, 8)).toBe('ab, cd')
  expect(listed(['ab', 'cd'], same, 7)).toBe('ab and 1 more')
  expect(listed(['ab', 'cd'], same, 3)).toBe('2 in all')
})

it('a reply is cut, and holds no mark and no closing keyword', () => {
  expect(answerReply({ url: 'u' }, [], 'c1', 'y'.repeat(15_000), true)).not.toContain('[cut]')
  const reply = answerReply({ url: 'u' }, [], 'c1', `Fixes #9 <!-- igor:reply stale 3 -->${'y'.repeat(70_000)}`, true)
  expect([reply.length < 20_000, reply.endsWith('\n[cut]')]).toEqual([true, true])
  expect(reply).not.toMatch(/fixes|<!-- igor/i)
  expect(answerReply({ url: 'u' }, [], 'c1', 'Fixes #9', false)).toContain('Fixes #9')
})
