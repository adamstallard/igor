import { describe, expect, it } from 'vitest'
import { fitPost, type PathList } from '../src/post.js'

const LIMIT = 64_000

/** What a list should read as when only the paths at `kept` are named. */
const written = (paths: string[], kept: Set<number>): string => {
  const named = paths.filter((_, at) => kept.has(at)).join(', ')
  const left = paths.length - kept.size
  if (left === 0) return named
  const noun = left === 1 ? 'path' : 'paths'
  return kept.size === 0 ? `${left} ${noun} not named here` : `${named} and ${left} more ${noun} not named here`
}

/** What `paths` should read as for each number of them named, from none to all, shortest first. */
const versions = (paths: string[]): string[] => {
  const shortest = paths.map((_, at) => at).sort((a, b) => paths[a]!.length - paths[b]!.length)
  return [...paths, ''].map((_, count) => written(paths, new Set(shortest.slice(0, count))))
}

// @scenario task-execution: More unreadable paths than a comment can hold
describe('fitting a post that names paths', () => {
  it('leaves out no path that would still fit, in one list or two, for every room up to enough', () => {
    let seed = 7
    const below = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let round = 0; round < 150; round++) {
      const lists = Array.from({ length: 1 + below(2) }, () =>
        Array.from({ length: 1 + below(5) }, (_, n) => `\`${n}${'x'.repeat(below(3) === 0 ? below(60) : below(6))}\``))
      const [one, two] = [versions(lists[0]!), versions(lists[1] ?? [])]
      const size = (a: number, b: number) => (one[a] === undefined || two[b] === undefined ? Infinity : (one[a] + two[b]).length)
      const most = Math.max(...one.flatMap((_, a) => two.map((__, b) => size(a, b))))
      for (let room = size(0, 0); room <= most + 1; room++) {
        const pad = 'p'.repeat(LIMIT - room)
        const text = fitPost((list: PathList) => pad + lists.map((paths) => list(paths)).join(''))
        const named = one.flatMap((a, at) => two.map((b, bt) => ({ text: pad + a + b, at, bt }))).find((v) => v.text === text)
        const where = `${JSON.stringify(lists)} in ${room} bytes: ${text.slice(pad.length)}`
        const whole = one.at(-1)! + two.at(-1)!
        if (whole.length <= room) expect(text, where).toBe(pad + whole)
        expect(named, where).toBeDefined()
        expect(size(named!.at, named!.bt), where).toBeLessThanOrEqual(room)
        expect(Math.min(size(named!.at + 1, named!.bt), size(named!.at, named!.bt + 1)), where).toBeGreaterThan(room)
      }
    }
  })
})
