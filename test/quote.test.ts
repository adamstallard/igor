import { describe, expect, it } from 'vitest'
import { asCode, asCodeBlock, quoted } from '../src/quote.js'

describe('text shown as code', () => {
  // @scenario two-phase-workflow: A path that reads like a mention is shown as a path
  it('ends inline code only where the text ends', () => {
    expect(asCode('fixes #12 `@alice.md')).toBe('`` fixes #12 `@alice.md ``')
    expect(asCode('a``b```c')).toBe('```` a``b```c ````')
    expect(asCode('`')).toBe('`` ` ``')
  })

  it('keeps a name on one line, and shows what a reader could not see', () => {
    expect(asCode('a\n\nfixes #12')).toBe('` a\\u{a}\\u{a}fixes #12 `')
    expect(asCode('a\u202Eb\u2028c')).toBe('` a\\u{202e}b\\u{2028}c `')
  })

  it('ends a block only where the text ends', () => {
    expect(asCodeBlock('one\n```\nfixes #12\n````\r\ntwo\n')).toBe('`````text\none\n```\nfixes #12\n````\ntwo\n`````')
    expect(asCodeBlock('\u001B[2Kx')).toBe('```text\n\\u{1b}[2Kx\n```')
  })
})

it('takes text with any number of runs of backticks', () => {
  expect(asCodeBlock('` '.repeat(200_000)).startsWith('```text\n')).toBe(true)
})

it('a quote takes the room it has, whatever its characters are shown as', () => {
  const tabs = Array.from({ length: 80 }, (_, n) => `\tsrc/components/invoices/export/file-number-${n}.ts`).join('\n')
  for (const text of [tabs, 'a\u{1b}bcdefgh'.repeat(500), 'x'.repeat(9000)]) {
    const shown = quoted(text, 4000)
    expect([shown.length > 3_500, shown.length <= 4_050]).toEqual([true, true])
  }
  expect(quoted(tabs, 0)).toBe('```text\n\n[cut]\n```')
})
