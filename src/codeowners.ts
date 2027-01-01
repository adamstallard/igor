/** A CODEOWNERS file as GitHub reads it: which line governs a path, and whom it names. */

/** Where GitHub looks, in order. It uses the first that exists. */
export const CODEOWNERS_PATHS = ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS'] as const

export interface OwnersRule {
  /** Counted from 1. */
  line: number
  pattern: string
  /** `@person`, `@organization/team` or an email address. Empty where the line leaves its paths with no owner. */
  owners: string[]
  governs: RegExp
}

/**
 * A pattern as a regular expression over repository paths. It follows gitignore, with one
 * difference that matters here: a pattern ending in `/*` governs the files directly in that
 * directory and nothing below them.
 */
function pathPattern(pattern: string): RegExp {
  const body = pattern.replace(/^\/|\/$/g, '')
  const anchored = pattern.replace(/\/$/, '').includes('/')
  const source = body
    .split(/(\*\*\/|\/\*\*$|\*\*|\*|\?)/)
    .map((part) => {
      if (part === '**/') return '(?:.*/)?'
      if (part === '/**') return '/.+'
      if (part === '**') return '.*'
      if (part === '*') return '[^/]*'
      if (part === '?') return '[^/]'
      return part.replace(/[\\^$.()|[\]{}+]/g, '\\$&')
    })
    .join('')
  const below = pattern.endsWith('/') ? '/.+' : pattern.endsWith('/*') ? '' : '(?:/.+)?'
  return new RegExp(`^${anchored ? '' : '(?:.*/)?'}${source}${below}$`)
}

export function parseCodeowners(text: string): OwnersRule[] {
  const rules: OwnersRule[] = []
  text.split(/\r?\n/).forEach((raw, index) => {
    const [pattern, ...rest] = raw.trim().match(/(?:\\.|\S)+/g) ?? []
    // GitHub skips a line that uses gitignore's negation or character ranges.
    if (pattern === undefined || pattern.startsWith('#') || pattern.startsWith('!') || pattern.includes('[')) return
    const comment = rest.findIndex((word) => word.startsWith('#'))
    const plain = pattern.replace(/\\(.)/g, '$1')
    rules.push({
      line: index + 1,
      pattern: plain,
      owners: comment === -1 ? rest : rest.slice(0, comment),
      governs: pathPattern(plain),
    })
  })
  return rules
}

/** The rule that governs `path`: the last one that matches it. */
export const ruleFor = (rules: readonly OwnersRule[], path: string): OwnersRule | undefined =>
  rules.filter((rule) => rule.governs.test(path)).at(-1)
