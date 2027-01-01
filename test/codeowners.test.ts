import { describe, expect, it } from 'vitest'
import { parseCodeowners, ruleFor } from '../src/codeowners.js'

/** The examples of GitHub's page on CODEOWNERS, and the cases it describes in words. */
describe('which paths a CODEOWNERS pattern governs', () => {
  const governs = (pattern: string, path: string) => ruleFor(parseCodeowners(`${pattern} @a`), path) !== undefined
  it.each([
    ['*', 'a/b.md', true],
    ['*.js', 'src/a.js', true],
    ['*.js', 'src/a.ts', false],
    ['/build/logs/', 'build/logs/a/b', true],
    ['/build/logs/', 'x/build/logs/a', false],
    ['docs/*', 'docs/a.md', true],
    ['docs/*', 'docs/build/a.md', false],
    ['/*', 'README.md', true],
    ['/*', 'entries/a.md', false],
    ['apps/', 'x/apps/a', true],
    ['apps/', 'apps', false],
    ['/docs', 'docs/a/b', true],
    ['docs/a', 'x/docs/a', false],
    ['**/logs', 'x/y/logs/a', true],
    ['/scripts/**', 'scripts/a/b', true],
    ['a?c.md', 'abc.md', true],
    ['a\\ b.md', 'a b.md', true],
    ['a.b', 'axb', false],
  ])('%s and %s: %s', (pattern, path, expected) => {
    expect(governs(pattern, path)).toBe(expected)
  })

  it('is settled by the last line that matches, even one that names nobody', () => {
    const rules = parseCodeowners('# all\n* @a @o/t # why\n\n/gen/\n!x @b\n[ab] @c\n')
    expect(rules.map((r) => [r.line, r.pattern, r.owners])).toEqual([
      [2, '*', ['@a', '@o/t']],
      [4, '/gen/', []],
    ])
    expect(ruleFor(rules, 'gen/a')?.line).toBe(4)
    expect(ruleFor(rules, 'b')?.line).toBe(2)
  })
})
