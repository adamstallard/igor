import { repoConditionKey, type Condition, type Opened } from './conditions.js'
import { REDACTED, storedForm } from './redact.js'
import { mismatch, notFound, readEach, type ReadVisibility, type VisibilityRead } from './visibility.js'

/**
 * What the visibility guard needs of the process it runs in: which repository holds the records, how
 * to read a visibility, and the log its conditions live in.
 */
export interface Guard {
  /** The lore store, whose state branch holds what Igor records. */
  store: string
  /** The role this Igor runs as, recorded on each condition it opens. */
  role: string
  read: ReadVisibility
  /** The visibility conditions open in the log, whichever role opened them. */
  conditions: () => Promise<Condition[]>
  /** Appends a row to the log. */
  append: (row: Record<string, unknown>, message: string) => Promise<void>
  /** Makes an error handler that reports `what` with the error's message, and never throws. */
  warn: (what: string) => (error: unknown) => void
}

/**
 * Whether Igor may work a repository: `works`, `mismatch` where it is less visible than the store,
 * and `unread` where GitHub gave no visibility for it or for the store.
 */
export type Standing = 'works' | 'mismatch' | 'unread'

/** One reading of the store and of some repositories, each read once. */
export interface Look {
  store: VisibilityRead
  of: (repo: string) => VisibilityRead
  standing: (repo: string) => Standing
}

export async function lookAt(guard: Pick<Guard, 'store' | 'read'>, repos: Iterable<string>): Promise<Look> {
  const of = await readEach([guard.store, ...repos], guard.read)
  const store = of(guard.store)
  return {
    store,
    of,
    standing: (repo) => {
      const worked = of(repo)
      if (store.visibility === undefined || worked.visibility === undefined) return 'unread'
      return mismatch(store.visibility, worked.visibility) ? 'mismatch' : 'works'
    },
  }
}

const unread = (name: string, error: unknown): string =>
  `the visibility of ${name} could not be read: ${error instanceof Error ? error.message : String(error)}`

/** One sentence for each read, of the store or of a repository in `repos`, that gave no visibility. */
export function unreadIn(guard: Pick<Guard, 'store'>, look: Look, repos: Iterable<string>): string[] {
  const names = new Map([guard.store, ...repos].map((repo) => [repo.toLowerCase(), repo]))
  return [...names.values()].flatMap((repo) => {
    const read = look.of(repo)
    return read.visibility === undefined ? [unread(repo, read.error)] : []
  })
}

/**
 * A mismatch in words, for a terminal. It names the store, so don't post it on an item: people who
 * can read the item may not be allowed to know that the store exists.
 */
export const mismatchIn = (guard: Pick<Guard, 'store'>, look: Look, repo: string): string =>
  `${repo} is ${look.of(repo).visibility} and the store ${guard.store} is ${look.store.visibility}`

/** Whether two condition keys are one. The log's copy of a key was redacted when it was written. */
const sameKey = (a: string, b: string): boolean => storedForm(a).toLowerCase() === storedForm(b).toLowerCase()

/**
 * Conditions read from the log, each with its repository's name as written, where that repository is
 * one of `repos`. Where the name holds a value that redaction matches, the log holds it redacted,
 * and GitHub knows no repository by that. Repositories whose redacted names are the same share one
 * condition, which gets the first one's name.
 *
 * **Don't have `readEach` key its reads by the redacted name instead.** Two repositories can have
 * the same redacted name, and a private one would then be given the visibility read for a public one.
 */
export const withNames = (open: readonly Condition[], repos: readonly string[]): Condition[] =>
  open.map((condition) => {
    const name = repos.find((repo) => sameKey(condition.key, repoConditionKey(repo)))
    return name === undefined ? condition : { ...condition, scope: { ...condition.scope, name } }
  })

/** An item's repository, and the key of the source that returned the item, where one did. */
export interface FoundIn {
  repo: string
  source?: string
}

/**
 * Opens the condition on each repository of `found` that `look` shows to be a mismatch and that has
 * none open. `open` is what the log holds. Answers what is open afterwards.
 */
export async function openConditions(
  guard: Guard,
  look: Look,
  found: readonly FoundIn[],
  open: readonly Condition[],
): Promise<Condition[]> {
  const known = [...open]
  const store = look.store.visibility
  for (const { repo, source } of found) {
    const { visibility } = look.of(repo)
    if (store === undefined || visibility === undefined || look.standing(repo) !== 'mismatch') continue
    const key = repoConditionKey(repo)
    if (known.some((c) => sameKey(c.key, key))) continue
    const opened: Opened = {
      role: guard.role,
      ...(source === undefined ? {} : { source }),
      store: guard.store,
      storeVisibility: store,
      visibility,
    }
    await guard.append({ kind: 'check', key, met: true, ...opened }, `${repo} is less visible than ${guard.store}`)
    const at = new Date().toISOString()
    known.push({ key, scope: { kind: 'repo', name: repo }, count: 1, first: at, last: at, state: 'open', opened })
  }
  return known
}

const clear = (guard: Guard, condition: Condition, message: string): Promise<void> =>
  guard.append({ kind: 'check', key: condition.key, met: false, role: guard.role }, message)

/**
 * An open condition with the store's name as written, which the log holds redacted, and with the
 * visibilities just read, which can differ from those that opened it.
 */
function asNow(guard: Guard, look: Look, condition: Condition): Condition {
  if (condition.opened === undefined) return condition
  const opened = { ...condition.opened, store: guard.store }
  const storeVisibility = look.store.visibility
  const { visibility } = look.of(condition.scope.name)
  if (storeVisibility === undefined || visibility === undefined) return { ...condition, opened }
  return { ...condition, opened: { ...opened, storeVisibility, visibility } }
}

/**
 * What cured a condition, by one cycle's reads: its repository's read finds no mismatch, or gets a
 * 404 at a cycle of the role that opened it, because an App that cannot read a repository finds no
 * item there to work. A 404 at any other role's cycle
 * shows only that that role's App cannot see the repository.
 * A 404 for a name that is still redacted shows nothing, because no repository has that name.
 */
function cured(guard: Guard, look: Look, condition: Condition): string | undefined {
  const repo = condition.scope.name
  if (look.standing(repo) === 'works') return `${repo} is at least as visible as ${guard.store}`
  const gone = notFound(look.of(repo)) && !repo.includes(REDACTED)
  if (gone && condition.opened?.role === storedForm(guard.role)) return `${repo} is gone`
  return undefined
}

/** The conditions one cycle's reads do not cure. It writes nothing. */
export const stillOpen = (guard: Guard, look: Look, open: readonly Condition[]): Condition[] =>
  open.filter((condition) => cured(guard, look, condition) === undefined).map((condition) => asNow(guard, look, condition))

/** Clears the conditions one cycle's reads cure. */
export async function clearCured(guard: Guard, look: Look, open: readonly Condition[]): Promise<void> {
  for (const condition of open) {
    const message = cured(guard, look, condition)
    if (message !== undefined) await clear(guard, condition, message)
  }
}

/**
 * The repositories whose content a write to the state branch must leave out. Every write that can
 * hold content calls this just before it, because any visibility can have changed since the cycle
 * read it, and content once pushed to a branch others can read cannot be taken back.
 *
 * `items` are the items the write is about, and `others` every further repository its content comes
 * from. It returns each one less visible than the store, each whose read gave no visibility, and all
 * of them where the store's read gave none. `undefined` in `others` stands for a repository nobody
 * can name, which may be private: it is returned unless the store is private.
 *
 * It opens the visibility condition, as `openConditions` does, on each repository of `items` that is
 * a mismatch, and on none of `others`, which are read for their text and not worked. If opening one
 * fails, that is reported, and the repositories returned are the same.
 */
export async function withheld(
  guard: Guard,
  items: readonly FoundIn[],
  others: readonly (string | undefined)[] = [],
): Promise<ReadonlySet<string | undefined>> {
  const repos = [...items.map((item) => item.repo), ...others.filter((repo) => repo !== undefined)]
  const look = await lookAt(guard, repos)
  if (items.some((item) => look.standing(item.repo) === 'mismatch')) {
    try {
      await openConditions(guard, look, items, await guard.conditions())
    } catch (error) {
      guard.warn('could not record the visibility conditions')(error)
    }
  }
  const unnamed = others.includes(undefined) && look.store.visibility !== 'private' ? [undefined] : []
  return new Set([...repos.filter((repo) => look.standing(repo) !== 'works'), ...unnamed])
}

/**
 * Whether a pull request may name the transcript of a run whose content comes from `repos`: only
 * where `withheld` would return none of them. This one opens no condition: the `withheld` that runs
 * before the run's records are written does.
 */
export async function mayNameTranscript(guard: Pick<Guard, 'store' | 'read'>, repos: readonly string[]): Promise<boolean> {
  const look = await lookAt(guard, repos)
  return repos.every((repo) => look.standing(repo) === 'works')
}

/**
 * Clears, at a start, each condition no later read can be relied on to clear: one whose source no
 * role has, and one opened on an item no source returned. `sources` holds the key of every source of
 * every role, so call this only where every role's file loads. Call it only after the start check
 * passed, too. That check shows that no repository a source names is a mismatch, so none of the
 * conditions cleared here is on one that still is.
 */
export async function clearUnsourced(guard: Guard, sources: ReadonlySet<string>): Promise<void> {
  for (const condition of await guard.conditions()) {
    const source = condition.opened?.source
    if (source !== undefined && sources.has(source)) continue
    await clear(guard, condition, `No role has the source that opened ${condition.key}`)
  }
}
