import { unanswered } from './claiming.js'

/** How visible GitHub says a repository is. */
export type Visibility = 'private' | 'internal' | 'public'

const RANK: Record<Visibility, number> = { private: 0, internal: 1, public: 2 }

export const isVisibility = (value: unknown): value is Visibility =>
  typeof value === 'string' && Object.hasOwn(RANK, value)

/**
 * Whether `worked` is less visible than the lore store, so that the store's readers may not be
 * allowed to read it. Every check of a repository against the store asks this function.
 */
export const mismatch = (store: Visibility, worked: Visibility): boolean => RANK[worked] < RANK[store]

/** The changes that would cure a mismatch: each visibility the store, or the repository, could be given. */
export function cureOf(repo: string, store: string, seen: { visibility: Visibility; storeVisibility: Visibility }): string {
  const levels = Object.keys(RANK) as Visibility[]
  const forStore = levels.filter((v) => !mismatch(v, seen.visibility))
  const forRepo = levels.filter((v) => !mismatch(seen.storeVisibility, v))
  return `making ${store} ${forStore.join(' or ')}, or ${repo} ${forRepo.join(' or ')}`
}

/** Reads one repository's visibility, or throws where GitHub gives none. */
export type ReadVisibility = (repo: string) => Promise<Visibility>

/** What one read came back with: a visibility, or why there is none, such as an outage, a refusal or a 404. */
export type VisibilityRead = { visibility: Visibility } | { visibility?: undefined; error: unknown }

/** Whether GitHub answered the read with a 404: the repository is gone, or the App cannot see it. */
export const notFound = (read: VisibilityRead): boolean =>
  read.visibility === undefined && (read.error as { status?: unknown } | undefined)?.status === 404

/** What each repository's read came back with, looked up by name. Upper and lower case count as the same, as on GitHub. */
export type VisibilityReads = (repo: string) => VisibilityRead

/** Reads each repository in `repos` once. A repository it was not given is unanswered. */
export async function readEach(repos: Iterable<string>, read: ReadVisibility): Promise<VisibilityReads> {
  const names = new Map([...repos].map((repo) => [repo.toLowerCase(), repo]))
  const reads = new Map(
    await Promise.all(
      [...names].map(async ([key, repo]): Promise<[string, VisibilityRead]> => {
        try {
          return [key, { visibility: await read(repo) }]
        } catch (error) {
          return [key, { error }]
        }
      }),
    ),
  )
  return (repo) => reads.get(repo.toLowerCase()) ?? { error: new Error(`${repo} was not read`) }
}

/** The exit status of a start that a check refused: starting again cannot change the answer. */
export const REFUSED = 78

/** Ends a start before the first cycle, with the reason and the status the process exits with. */
export class StartError extends Error {
  constructor(
    message: string,
    readonly exitStatus: typeof REFUSED | 1,
  ) {
    super(message)
  }
}

/**
 * Whether a later start may be answered: GitHub gave no answer, or refused the App's token, which
 * each start asks for afresh.
 */
const mayPassLater = (error: unknown): boolean =>
  unanswered(error) || (error as { status?: unknown } | undefined)?.status === 401

const why = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * Refuses a start, before the first cycle, where even one repository a role works is less visible
 * than the store. All roles in a lore repository share its store, so `others`, the repositories
 * other roles' sources name, are compared with it too. A repository in both lists counts as `own`.
 *
 * - One of `others` alone whose read gets a 404 counts as `internal`: a 404 rules out only `public`, and
 *   that role's own start, whose App can read it, compares the exact visibility.
 * - A store whose visibility is not known counts as `public`, so the start is refused unless every
 *   repository is public.
 * - A mismatch exits 78 even beside a read that got no answer, because starting again cannot cure
 *   it. A mismatch found only because the store's own read got no answer exits 1, because a later
 *   start may read the store.
 */
export async function checkStart(
  store: string,
  own: readonly string[],
  others: readonly string[],
  read: ReadVisibility,
): Promise<void> {
  const reads = await readEach([store, ...own, ...others], read)
  const storeRead = reads(store)
  const storeVisibility = storeRead.visibility ?? 'public'
  const ownNames = new Set(own.map((repo) => repo.toLowerCase()))

  const less: string[] = []
  const failed: { repo: string; error: unknown }[] = []
  for (const repo of new Map([...others, ...own].map((name) => [name.toLowerCase(), name])).values()) {
    const got = reads(repo)
    if (got.visibility !== undefined) {
      if (mismatch(storeVisibility, got.visibility)) less.push(`${repo} is ${got.visibility}`)
    } else if (!ownNames.has(repo.toLowerCase()) && notFound(got)) {
      if (mismatch(storeVisibility, 'internal')) {
        less.push(`${repo}, which only another role's sources name, is not public: GitHub answered its read with a 404`)
      }
    } else {
      failed.push({ repo, error: got.error })
    }
  }

  if (less.length > 0) {
    const known = storeRead.visibility !== undefined
    throw new StartError(
      `not starting: the lore store ${store} ` +
        (known
          ? `is ${storeVisibility}`
          : `counts as public, because its visibility could not be read (${why(storeRead.error)})`) +
        `, which is more visible than a repository its roles work: ${less.join('; ')}. What an Igor records ` +
        `there could be read by people who may not read that repository. Make the store no more visible ` +
        `than each of them, or each of them at least as visible as the store`,
      !known && mayPassLater(storeRead.error) ? 1 : REFUSED,
    )
  }
  if (failed.length > 0) {
    throw new StartError(
      `not starting: cannot tell whether the lore store ${store} is more visible than the repositories its roles work: ` +
        failed.map((f) => `the visibility of ${f.repo} could not be read (${why(f.error)})`).join('; '),
      failed.every((f) => mayPassLater(f.error)) ? 1 : REFUSED,
    )
  }
}
