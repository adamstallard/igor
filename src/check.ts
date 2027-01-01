/** What one check of a lore repository's setup found, and how a report of several is printed. */

/** Who performs a remedy. */
const PERFORMER = {
  host: 'yours to change on GitHub; no Igor command does it',
  command: 'run this command',
  edit: 'yours to edit',
} as const

export interface Fix {
  by: keyof typeof PERFORMER
  /** The setting to change, the command to run, or the file or variable to edit. */
  what: string
}

interface Said {
  /** What was checked. */
  subject: string
  says: string
  /** True where the check reads GitHub, so a report can say when nothing there was checked. */
  readsHost?: boolean
}

export type Outcome =
  | (Said & { state: 'pass'; notes?: readonly string[] })
  | (Said & { state: 'finding'; fix: Fix })
  /** The check could not be made, and `says` is why. It is never shown as a pass. */
  | (Said & { state: 'unchecked' })

const LABEL = { finding: 'FINDING  ', unchecked: 'unchecked', pass: 'ok       ' } as const
const INDENT = ' '.repeat(LABEL.pass.length + 2)

/**
 * One line that GitHub Actions cannot take for a workflow command, whatever text it holds.
 *
 * The Actions runner runs a line that starts with `::`, after any whitespace, and a line that holds
 * `##[` anywhere. Control and format characters go first: a carriage return ends a line for the
 * runner, and a character removed later could bring the parts of a command together.
 */
function inert(line: string): string {
  return line
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ')
    .replaceAll('##[', '## [')
    .replace(/^(\s*):(?=:)/, '$1: ')
}

/** Findings first, then what was not checked, since those are what a reader has to act on. */
const ORDER = ['finding', 'unchecked', 'pass'] as const

/** The whole report. Every line leaves through `inert`, so no check has to escape what it prints. */
export function renderOutcomes(outcomes: readonly Outcome[]): string {
  const lines: string[] = []
  const say = (prefix: string, text: string) => lines.push(inert(`${prefix}${text.replace(/\s+/g, ' ').trim()}`))

  for (const state of ORDER) {
    for (const o of outcomes.filter((each) => each.state === state)) {
      say(`${LABEL[state]}  `, `${o.subject}: ${o.says}`)
      if (o.state === 'finding') say(INDENT, `fix (${PERFORMER[o.fix.by]}): ${o.fix.what}`)
      if (o.state === 'pass') for (const note of o.notes ?? []) say(INDENT, `note: ${note}`)
    }
  }

  const count = (state: Outcome['state']) => outcomes.filter((o) => o.state === state).length
  lines.push('')
  say('', `${count('finding')} found wrong, ${count('unchecked')} not checked, ${count('pass')} passed.`)
  if (!outcomes.some((o) => o.readsHost === true && o.state !== 'unchecked')) {
    say('', 'Nothing on GitHub was checked, so this does not show that the setup works.')
  } else if (count('finding') === 0) {
    say('', `Nothing was found wrong in what was checked${count('unchecked') > 0 ? '. The lines marked unchecked are still open' : ''}.`)
  }
  return `${lines.join('\n')}\n`
}

/** Text that is not part of the report, such as a parser's warning, which can quote a repository file. */
export const renderAside = (text: string): string => `${text.split(/[\r\n]+/).map(inert).join('\n')}\n`

/** Runs a check and catches what it throws, reporting that check as not made, so that the rest still run. */
export async function attempt(
  subject: string,
  readsHost: boolean,
  check: () => Outcome | Outcome[] | Promise<Outcome | Outcome[]>,
): Promise<Outcome[]> {
  try {
    return [await check()].flat()
  } catch (error) {
    return [{ state: 'unchecked', subject, says: error instanceof Error ? error.message : String(error), readsHost }]
  }
}

export const foundWrong = (outcomes: readonly Outcome[]): boolean => outcomes.some((o) => o.state === 'finding')
