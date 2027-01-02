import { describe, expect, it } from 'vitest'
import type { Candidate } from '../src/adapter.js'
import {
  answerReply, buildHead, buildTitle, composeBody, correctBody, listed, notesOn, refreshBody, specHead, specTitle, withoutClosers, type Notes,
} from '../src/pull-text.js'
import { asCodeBlock } from '../src/quote.js'
import type { Role } from '../src/role.js'
import type { SpecFacts } from '../src/spec-steps.js'

const item = (title = 'Export invoices'): Candidate =>
  ({ id: 'github:o/r#31', tracker: 'github', repo: 'o/r', native: '31', title }) as Candidate
const role = { name: 'frontend' } as Role
const text = { linkage: 'Closes #31', reference: 'Answers #31', name: '#31' }
const spec = specHead(role, text)
const notes = (...said: string[]): Notes => ({ required: said.map((t) => () => t), optional: [] })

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
    const head = buildHead(role, text, [{ change: 'export', why: 'a task is open.' }, { change: 'im`port', why: 'no answer' }])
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

it('a list too long for a post is cut, with the number left out', () => {
  const paths = Array.from({ length: 200 }, (_, i) => `${i}-${'x'.repeat(100)}`)
  const shown = listed(paths)
  expect(shown.length).toBeLessThan(15_100)
  const [, left] = / and (\d+) more$/.exec(shown)!
  expect(shown.match(/`/g)).toHaveLength(2 * (200 - Number(left)))
  expect(listed(paths.slice(0, 100))).not.toContain(' more')
})

describe('the notes of a body', () => {
  const facts: SpecFacts = {
    dropped: [], unreadable: [], recordsRead: [], unreadSpecs: [], changesCode: true, ticked: [], archived: [], reverts: [], message: '',
    findings: [{ of: 'export', text: 'two rules conflict' }],
    open: [{ name: 'export', why: 'tasks-left', detail: '', unticked: Array.from({ length: 150 }, (_, n) => `1.${n} ${'word '.repeat(54)}`) }],
  }

  const shown = (given: Partial<SpecFacts>, leftOut = 0, noCode = false): string =>
    composeBody('HEAD', notesOn({ ...facts, ...given }, leftOut, noCode), '', item(), text, true)
  const wordy = (n: number): string => `1.${n} ${'word '.repeat(54)}`

  it('cut a long list of tasks, and keep what follows it', () => {
    const body = shown({}, 2)
    expect(body).toMatch(/- ` 1\.0 word [^]*\n- and \d+ more\n[^]*two rules conflict/)
    expect(body).toContain('word '.repeat(50))
    expect(body).toContain('2 open pull requests from forks were not compared with this one.')
    expect(body.length).toBeLessThan(20_000)
  })

  it('say how many findings did not fit', () => {
    const body = shown({ findings: Array.from({ length: 20 }, (_, n) => ({ of: 'export', text: `${n} ${'x'.repeat(3900)}` })) })
    expect(body).toMatch(/\n\d+ more notes did not fit here\.\n/)
    expect(body.length).toBeLessThan(41_000)
  })

  it('name an edit that no read covers', () => {
    expect(shown({ unreadSpecs: ['openspec/specs/a/spec.md'] })).toContain('\nNo consistency read covers the edit of ` openspec/specs/a/spec.md `, because')
  })

  it('say that no code changes, however many tasks were ticked', () => {
    const ticked = Array.from({ length: 150 }, (_, n) => ({ change: 'export', task: wordy(n) }))
    expect(shown({ changesCode: false, ticked }, 0, true)).toMatch(/\nThis pull request changes no code\. It ticks [^]* and \d+ more\.\n/)
  })

  const many = Array.from({ length: 400 }, (_, n) => `src/${n}-${'x'.repeat(200)}`)
  const everything: SpecFacts = {
    ...facts, dropped: many, unreadable: many, reverts: many, unreadSpecs: many, recordsRead: many, archived: many,
    ticked: many.map((task) => ({ change: 'export', task })),
    open: [{ name: 'export', why: 'worker-said-no', detail: '`'.repeat(9_000), unticked: many }],
    findings: Array.from({ length: 30 }, () => ({ of: 'export', text: '<!--igor:'.repeat(440) + '\u0001'.repeat(2_000) })),
  }

  it.each([['an empty', ''], ['a long', 'w '.repeat(21_000)], ['a nearly full', 'w '.repeat(32_200)]])(
    'keep each sentence and %s description in a body that GitHub takes',
    (_, words) => {
      const body = refreshBody(`${spec}\n\n${words}`, spec, notesOn(everything, 3, true), true)
      expect(body.length).toBeLessThanOrEqual(65_536)
      if (words.length < 60_000) expect(body).toContain(words)
      for (const sentence of [
        'This pull request changes no code. It ticks ', 'It archives ', 'changes of the worker\'s were dropped: ', 'could not be read, so they stand',
        'changes of the base branch on purpose: ', 'No consistency read covers the edit of ', 'decision records were not checked: ',
        '3 open pull requests from forks', 'Of ` export `, the worker said:', 'Not ticked in ` export `:',
      ]) expect(body).toContain(sentence)
    },
  )

  it('leave alone what fits to the last character', () => {
    expect(listed(['ab', 'cd'], (t) => t, 8)).toBe('ab, cd')
    expect(listed(['ab', 'cd'], (t) => t, 7)).toBe('ab and 1 more')
    expect(answerReply({ url: 'u' }, [], 'c1', 'y'.repeat(15_000), true)).not.toContain('[cut]')
    const full = `${spec}\n\n${'w'.repeat(65_000 - spec.length - 2)}`
    expect(refreshBody(full, spec, notes(), true)).toBe(full)
    const near = `${spec}\n\n${'w'.repeat(65_300 - spec.length - 2)}`
    expect(refreshBody(near, spec, { required: [], optional: [] }, true)).toBe(near)
    const finding = (length: number): Notes => ({ required: [], optional: ['f'.repeat(length)] })
    expect(composeBody('HEAD', finding(39_998), '', item(), text, true)).not.toContain('did not fit')
    expect(composeBody('HEAD', finding(39_999), '', item(), text, true)).toContain('1 more note did not fit')
  })

  it('give way to a description before any of it is cut', () => {
    const dropped = Array.from({ length: 400 }, (_, n) => `src/${n}-${'x'.repeat(200)}`)
    const findings = Array.from({ length: 12 }, () => ({ of: 'export', text: 'f'.repeat(3900) }))
    for (let length = 20_000; length < 64_000; length += 499) {
      const words = `${'w'.repeat(length)} END`
      for (const more of [{ dropped }, { findings }]) {
        const made = refreshBody(`${spec}\n\n${words}`, spec, notesOn({ ...facts, ...more }, 0, false), true)
        expect([made.endsWith(words), made.length <= 65_536]).toEqual([true, true])
      }
    }
  })

  it('and its head stay where the text above them is too long', () => {
    const head = buildHead(role, text, [])
    const body = `${'word '.repeat(13_070)}\n\n${head}\n\nDesc.`
    const made = refreshBody(body, head, notesOn(facts, 3, false), false)
    expect([made.length <= 65_536, made.startsWith(head), made.includes('3 open pull requests from forks')]).toEqual([true, true, true])
    expect(made).toContain('word word')
    const full = `${spec}\n\n${'w'.repeat(65_500 - spec.length)}`
    const longer = `${head}\n${'left '.repeat(200)}`
    expect([correctBody(full, longer).length <= 65_536, correctBody(full, longer).startsWith(longer)]).toEqual([true, true])
  })

  it('leave the marks of a body to Igor, wherever a path, a task or a quote holds one', () => {
    const mark = '<!-- igor:reply stale 3 -->'
    const body = shown({ dropped: [mark], open: [{ name: 'a', why: 'new', detail: mark, unticked: [mark] }], findings: [{ of: mark, text: mark }] })
    expect(body.match(/<!-- igor:[a-z]+/g)).toEqual(['<!-- igor:notes', '<!-- igor:end'])
  })
})

it('a reply is cut, and holds no mark and no closing keyword', () => {
  const reply = answerReply({ url: 'u' }, [], 'c1', `Fixes #9 <!-- igor:reply stale 3 -->${'y'.repeat(70_000)}`, true)
  expect([reply.length < 20_000, reply.endsWith('\n[cut]')]).toEqual([true, true])
  expect(reply).not.toMatch(/fixes|<!-- igor/i)
  expect(answerReply({ url: 'u' }, [], 'c1', 'Fixes #9', false)).toContain('Fixes #9')
})
