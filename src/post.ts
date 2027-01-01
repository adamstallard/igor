/**
 * The most a comment may hold, in bytes of UTF-8.
 *
 * GitHub refuses a comment with "body is too long (maximum is 65536 characters)", and documents
 * neither the limit nor what it counts as a character. This counts bytes because no text has more
 * characters than bytes, by any way of counting them. It stays 1,536 below GitHub's number in
 * case the limit is not exactly what that error says.
 */
const POST_LIMIT = 64_000

const size = (text: string): number => Buffer.byteLength(text, 'utf8')

/** Returns the words that stand for a list of paths in a sentence. Each path is already formatted. */
export type PathList = (paths: readonly string[]) => string

export const everyPath: PathList = (paths) => paths.join(', ')

/**
 * The text `compose` builds, naming as many paths as one comment has room for.
 *
 * `compose` is called again for each choice of paths tried. It must pass each of its lists of
 * paths to the function it is given, in the same order every time, or the wrong paths are left
 * out. The whole text is measured, so whatever stands around the lists counts too. The shortest
 * paths are kept, over all the lists together, because more of them fit. Each list keeps its
 * own order and says how many it leaves out.
 */
export function fitPost(compose: (list: PathList) => string): string {
  const lists: (readonly string[])[] = []
  const whole = compose((list) => {
    lists.push(list)
    return everyPath(list)
  })
  if (size(whole) <= POST_LIMIT) return whole

  // `sort` is stable, so where only one of two equally long paths fits, the earlier is kept.
  const shortest = lists
    .flatMap((paths, list) => paths.map((path, at) => ({ list, at, size: size(path) })))
    .sort((a, b) => a.size - b.size)
  const naming = (paths: readonly { list: number; at: number }[]): string => {
    const kept = lists.map(() => new Set<number>())
    for (const { list, at } of paths) kept[list]!.add(at)
    let list = 0
    return compose((all) => {
      const named = all.filter((_, at) => kept[list]!.has(at))
      list++
      return shortened(named, all.length - named.length)
    })
  }

  let [fits, over] = [0, shortest.length]
  while (over - fits > 1) {
    const middle = Math.floor((fits + over) / 2)
    if (size(naming(shortest.slice(0, middle))) <= POST_LIMIT) fits = middle
    else over = middle
  }
  // Naming the one path a list still leaves out also removes the words that count it, which can
  // make the text shorter. So the search above can stop while another path still fits, and this
  // loop adds each one that does.
  const named = shortest.slice(0, fits)
  for (;;) {
    const taken = new Set(named)
    const left = shortest.filter((path) => !taken.has(path))
    const next = lists
      .map((_, list) => left.find((path) => path.list === list))
      .find((path) => path !== undefined && size(naming([...named, path])) <= POST_LIMIT)
    if (next === undefined) return naming(named)
    named.push(next)
  }
}

function shortened(named: readonly string[], left: number): string {
  if (left === 0) return everyPath(named)
  const paths = left === 1 ? 'path' : 'paths'
  return named.length === 0
    ? `${left} ${paths} not named here`
    : `${everyPath(named)} and ${left} more ${paths} not named here`
}
