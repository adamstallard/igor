import { describe, expect, it } from 'vitest'
import type { Candidate } from '../src/adapter.js'
import { buildHead, buildTitle, composeBody, correctBody, listed, refreshBody, specHead, specTitle, withoutClosers } from '../src/pull-text.js'
import { asCodeBlock } from '../src/quote.js'
import type { Role } from '../src/role.js'

const item = (title = 'Export invoices'): Candidate =>
  ({ id: 'github:o/r#31', tracker: 'github', repo: 'o/r', native: '31', title }) as Candidate
const role = { name: 'frontend' } as Role
const text = { linkage: 'Closes #31', reference: 'Answers #31', name: '#31' }
const spec = specHead(role, text)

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
    const body = composeBody(spec, ['` src/a.ts ` was dropped.'], said, item(), text, true)
    expect(body.startsWith(`${spec}\n\n<!-- igor:notes -->\n\` src/a.ts \` was dropped.\n<!-- igor:end -->`)).toBe(true)
    expect(body).toContain('#999.')
    expect(body).not.toMatch(/fixes|<!-- *igor:phase-two/i)
    expect(body.match(/Answers #31/g)).toHaveLength(1)
    expect(body.match(/<!-- igor:end -->/g)).toHaveLength(2)
  })

  it('keeps a closing keyword or a mark from forming while it is cleaned', () => {
    const said = 'Clo<!-- igor:ses #9\n<!--<!-- igor: igor:phase-one -->\nThis fixes\nAnswers #31\n#8 too'
    const body = composeBody(buildHead(role, text, []), [], said, item(), text, true)
    expect(body).not.toMatch(/closes #9|fixes\s+#8/i)
    expect(body.split('\n')).not.toContain('<!-- igor:phase-one -->')
  })

  it('replaces notes that quote one of its marks, or whose description starts with a reference', () => {
    const note = asCodeBlock('never closed\n<!-- igor:end -->\nmore of it')
    const said = '#9 is done too.\n\n\n\nAnd more.'
    let body = refreshBody(`${spec}\n\n${said}`, spec, [note], true)
    for (let i = 0; i < 2; i += 1) body = refreshBody(body, spec, [note], true)
    expect(body.split('more of it')).toHaveLength(2)
    expect(refreshBody(body, spec, [], true)).toBe(`${spec}\n\n${said}`)
  })

  // @scenario two-phase-workflow: Phase two's pull request describes the code and closes the issue
  it('closes the item past phase one where no change stays open', () => {
    const body = composeBody(buildHead(role, text, []), [], 'Built the export.\n\nCloses #31', item(), text, false)
    expect(body).toContain('<!-- igor:phase-two -->\nCloses #31\n<!-- igor:end -->\n\nBuilt the export.')
    expect(body.match(/#31/g)).toHaveLength(1)
  })

  // @scenario two-phase-workflow: An unfinished build leaves the issue open
  it('says past phase one which change stays open, and how to go on', () => {
    const head = buildHead(role, text, [{ change: 'export', why: 'a task is open.' }, { change: 'im`port', why: 'no answer' }])
    expect(composeBody(head, [], 'Fixes #31', item(), text, true)).toContain(
      '**Merging this leaves #31 open**, because ` export ` has work left: a task is open; `` im`port `` has work left: no answer. ' +
        "To have frontend go on after the merge, add frontend's label to the issue, removing it first if it is there.\n\nAnswers #31",
    )
  })

  // @scenario two-phase-workflow: A catch-up keeps the description
  it('keeps its description when a catch-up brings its head and notes up to date', () => {
    const before = composeBody(spec, ['An old finding.'], 'What it says.', item(), text, true)
    const after = refreshBody(before, spec, ['A new finding.'], true)
    expect(after).toBe(before.replace('An old finding.', 'A new finding.'))
    expect(refreshBody(after, spec, [], true)).not.toContain('igor:notes')
    expect(refreshBody(refreshBody(after, spec, [], true), spec, ['A new finding.'], true)).toBe(after)
  })

  it('gets its head back where a person took it away, and keeps text whose end mark is gone', () => {
    const noted = composeBody(spec, ['A finding.'], 'Words.', item(), text, true).replace('\n<!-- igor:end -->', '\nMine.')
    expect(correctBody(noted, 'HEAD')).toContain('Mine.')
    expect(refreshBody('What it says.', spec, [], true)).toBe(`${spec}\n\nWhat it says.`)
    expect(refreshBody(`${spec.replace('\n<!-- igor:end -->', '')}\r\n\r\nWords.`, spec, [], true)).toContain('Words.')
  })
})

it('a long list is cut, with the number left out', () => {
  expect(listed(Array.from({ length: 22 }, (_, i) => `p${i}`), (p) => p)).toMatch(/^p0, .*, p19 and 2 more$/)
  expect(listed(Array.from({ length: 20 }, (_, i) => `p${i}`), (p) => p)).toMatch(/, p19$/)
})
