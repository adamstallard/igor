import type { Met } from './phase-prompts.js'

/**
 * What became of each OpenSpec change of an item in one run. The archive, the facts for the pull
 * request's body and the closing of the item all go by this one answer.
 */

export interface Task {
  task: string
  done: boolean
}

/** The changes that a tree holds under `openspec/changes/`. */
export type HeldChanges = ReadonlyMap<string, HeldChange>

export interface HeldChange {
  /** What its tasks.md lists. */
  tasks: readonly Task[]
  /** How many open questions its design.md lists. */
  questions: number
}

/** How many of a change's tasks are not ticked. */
export interface TaskCount {
  left: number
  total: number
  /** Set where the worker removed the list. The counts are then those of the list that the worker was given. */
  gone?: true
}

/** What decides the answer for an item's changes. */
export interface Trees {
  /** The files that the worker was given: the branch, or git's merge of the base into it. */
  given: HeldChanges
  /** The changes that the base archived or removed since the branch left it. Only a catch-up has any. */
  removed: ReadonlySet<string>
  /** What the run publishes, before any archive. */
  result: HeldChanges
}

export type ChangeAnswer =
  /** Every requirement is met, every task ticked and every question answered, so the loop archives it. */
  | { is: 'finished' }
  | { is: 'open'; why: 'worker-said-no' | 'worker-did-not-say' | 'not-asked' | 'tasks-left' | 'open-questions'; detail: string; tasks: TaskCount }
  /** The pull request edits it, and it was none of the item's when the worker started. */
  | { is: 'new'; tasks: TaskCount }
  /** The base archived or removed it, so it is no longer the item's. */
  | { is: 'gone' }

/** The tasks of a `tasks.md`, by their text. */
export function tasksIn(text: string): Task[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const m = /^\s*(?:[-*+]|\d+[.)])\s+\[\s*(\S?)\s*\](?!\()\s*(.*)$/u.exec(line)
    return m === null ? [] : [{ task: m[2]!.trim(), done: /x/i.test(m[1]!) }]
  })
}

/** A heading that names open questions, or a line that holds only those words, as an underlined or bold heading does. */
const QUESTIONS = /^ {0,3}(#{1,6})[ \t]+(.*\bopen questions?\b.*)$|^[ \t]*[*_]*open questions?[*_:]*[ \t]*$/i

/** Whether a text says that there is no question, and nothing else. "None, except one" says more. */
const asksNothing = (text: string): boolean =>
  /^(?:(?:none|nothing|n\/a|(?:there are )?no open questions)(?: (?:remain|left|so far|for now|currently|at this time))?)?$/i.test(
    text.replace(/[\s*_().:#-]+/g, ' ').trim(),
  )

/**
 * How many open questions a design.md lists, in each section whose heading names them. Any text in such a
 * section counts as a question, unless `asksNothing` knows it. An archive with a question left loses that
 * question, while a change held open by mistake only waits for a person.
 */
export function questionsIn(design: string): number {
  const sections: { title: string; lines: string[] }[] = []
  let level = 0
  for (const line of design.replace(/<!--[^]*?-->/g, '').split(/\r?\n/)) {
    const named = QUESTIONS.exec(line)
    const marks = /^ {0,3}(#{1,6})[ \t]/.exec(line)?.[1]?.length
    if (named !== null && (level === 0 || (marks ?? 6) <= level)) {
      level = marks ?? 6
      // What the heading says beside its number and "open questions" can itself be the question.
      sections.push({ title: (named[2] ?? '').replace(/^\d[\d.)]*|\bopen questions?\b/gi, ' '), lines: [] })
    } else if (marks !== undefined && marks <= level) level = 0
    else if (level > 0) sections.at(-1)!.lines.push(line)
  }
  return sections.reduce((sum, { title, lines }) => {
    if (asksNothing(title) && asksNothing(lines.join('\n'))) return sum
    // A heading that is a question is one question, and the entries below it are not counted, since they
    // can be its possible answers. Any other heading groups its entries, and is one question if it has none.
    const groups: { heading: string; entries: number }[] = [{ heading: '', entries: 0 }]
    for (const line of lines) {
      if (/^ {0,3}#+\s/.test(line)) groups.push({ heading: line, entries: 0 })
      else if (/^ ?(?:[-*+]|\d+[.)])\s/.test(line)) groups.at(-1)!.entries++
    }
    const counts = groups.map(({ heading, entries }) => (heading.includes('?') ? 1 : entries || Number(heading !== '')))
    return sum + (counts.reduce((all, count) => all + count, 0) || 1)
  }, 0)
}

/** Whether this run's worker archived or removed the change, where the files it was given held it. */
export const tookAway = (name: string, trees: Trees): boolean =>
  trees.given.has(name) && !trees.removed.has(name) && !trees.result.has(name)

/**
 * The answer for each change in `item`, and for each in `edited`, the changes that the pull request edits.
 * `edited` has to hold more than the changes that the worker wrote: a merge can give an item's change
 * another name, and nothing else would report the change under that name. Call this only after whatever
 * the worker took away is back in `trees.result`.
 */
export function answersFor(item: readonly string[], edited: readonly string[], trees: Trees, met: Met): Map<string, ChangeAnswer> {
  const out = new Map<string, ChangeAnswer>()
  const held = item.filter((name) => trees.result.has(name))
  const counts = new Map(held.map((name) => [name, countOf(name, trees)]))
  // The worker answers for all the changes at once, so one that has a task left holds back the others.
  const allTicked = [...counts.values()].every((tasks) => tasks.left === 0)
  for (const name of item) {
    const tasks = counts.get(name)
    if (tasks === undefined) {
      if (tookAway(name, trees)) throw new Error(`the change ${name} is missing from what the run would publish`)
      out.set(name, { is: 'gone' })
      continue
    }
    const open = (why: Extract<ChangeAnswer, { is: 'open' }>['why'], detail = ''): ChangeAnswer => ({ is: 'open', why, detail, tasks })
    out.set(
      name,
      met.said === 'no' ? open('worker-said-no', met.why)
        : met.said === 'nothing' ? open('worker-did-not-say')
        : met.said === 'not-asked' ? open('not-asked')
        : !allTicked ? open('tasks-left')
        : trees.result.get(name)!.questions > 0 ? open('open-questions')
        : { is: 'finished' },
    )
  }
  for (const name of edited) {
    if (!item.includes(name) && trees.result.has(name)) out.set(name, { is: 'new', tasks: countOf(name, trees) })
  }
  return out
}

function countOf(name: string, trees: Trees): TaskCount {
  const now = trees.result.get(name)?.tasks ?? []
  // For a list that the worker removed, the one that it was given counts. Otherwise the change would seem
  // to have no task left.
  const gone = now.length === 0
  const tasks = gone ? (trees.given.get(name)?.tasks ?? []) : now
  return { left: tasks.filter((t) => !t.done).length, total: tasks.length, ...(gone && tasks.length > 0 ? { gone } : {}) }
}

/**
 * How many tasks of one change the pull request ticks. A worker may also renumber, reword, add or remove
 * tasks, so this counts in two ways and takes the higher number: how many more tasks are done now than in
 * `base`, and how many tasks that are open in `base` are done now under the same words.
 */
export function tickedSince(base: readonly Task[], now: readonly Task[]): number {
  const words = (tasks: readonly Task[], done: boolean): string[] =>
    tasks.filter((t) => t.done === done).map((t) => t.task.replace(/^\d+(?:\.\d+)*[.)]?\s*/, ''))
  const [was, is] = [words(base, true), words(now, true)]
  const gained = (text: string): number => is.filter((t) => t === text).length - was.filter((t) => t === text).length
  const known = [...new Set(words(base, false))].reduce((sum, text) => sum + Math.max(0, gained(text)), 0)
  return Math.max(0, is.length - was.length, known)
}
