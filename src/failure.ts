import { dirname, isAbsolute, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * A failure of the cycle's own, in two parts that go to different readers.
 *
 * `entry` goes to the state branch, which anyone who can read the repository can read. A fault's
 * own message can quote an item's text, a role's instructions or what a program printed, so none of
 * it goes into `entry`. What `entry` does take from the fault is numbers, single words of a fixed
 * form, and places in the code. `message` holds the start of the fault's message for whoever is watching the run, and
 * must never be written to the state branch.
 */
export interface CycleFailure {
  entry: FailureEntry
  message: string
}

export interface FailureEntry {
  /** What Igor was doing, and to what. Igor's own words: never the fault's. */
  sentence: string
  identity?: FaultIdentity
  origin: FaultOrigin
}

/** What the fault says it is, in values. A field is absent where no error in its chain has a value of the form that field takes. */
export interface FaultIdentity {
  /** An error code, such as `ENOENT`. */
  code?: string | number
  /** An HTTP status. */
  status?: number
  /** The kind of error a program named in its output, such as `authentication_error`. */
  kind?: string
  /** The exit status of a program that failed. */
  exit?: number
  /** The signal that ended a program, such as `SIGTERM`. */
  signal?: string
}

/** Places in the code, each as `function (file:line)`, `file:line` where the function has no plain name, or `unknown`. */
export interface FaultOrigin {
  raised: string
  /** Each place that wrapped the fault in another error, in the order they wrapped it. */
  rethrown?: string[]
}

export const UNKNOWN = 'unknown'

/** `sentence` must hold only what Igor knew before the fault: a source, a seat or an item's id. */
export function failureOf(sentence: string, fault: unknown): CycleFailure {
  const chain = chainOf(fault)
  const identity = identityOf(chain)
  const [raised, ...rethrown] = chain.map(placeOf)
  return {
    entry: {
      sentence,
      ...(Object.keys(identity).length === 0 ? {} : { identity }),
      origin: { raised: raised ?? UNKNOWN, ...(rethrown.length === 0 ? {} : { rethrown }) },
    },
    message: startOf(messageOf(fault)),
  }
}

/** The one line a person watching the run sees. Never for the state branch: it holds the message. */
export function failureLine(failure: CycleFailure): string {
  return failure.message === '' ? failure.entry.sentence : `${failure.entry.sentence}: ${failure.message}`
}

/** What a thrown value says, whether or not it is an `Error`. */
export function messageOf(fault: unknown): string {
  try {
    return String(fault instanceof Error ? fault.message : fault)
  } catch {
    // An object with no prototype cannot be turned into a string.
    return 'a value that is not an error'
  }
}

/** A program Igor started that did not succeed, with the status it exited with or what killed it. */
export class ProgramError extends Error {
  readonly exit?: number
  readonly signal?: string

  constructor(message: string, ended: { exit: number | null; signal: string | null }) {
    super(message)
    Object.assign(this, endedAs(ended))
  }
}

/** How a child process ended, with the half that does not apply left out. */
export function endedAs(ended: { exit: number | null; signal: string | null }): { exit?: number; signal?: string } {
  return {
    ...(ended.exit === null ? {} : { exit: ended.exit }),
    ...(ended.signal === null ? {} : { signal: ended.signal }),
  }
}

const MESSAGE_LIMIT = 200

/** One line. Control characters become spaces as line breaks do, since a terminal would act on them. */
function startOf(message: string): string {
  const line = message.replace(/[\s\p{Cc}]+/gu, ' ').trim()
  return Array.from(line).slice(0, MESSAGE_LIMIT).join('')
}

/**
 * The fault and what it wraps, the original first.
 *
 * A `cause` that is present counts even where it is undefined. Code that threw `undefined` raised
 * the fault, and its place is unknown; the place of the error that wrapped it is not the answer.
 */
function chainOf(fault: unknown): unknown[] {
  const chain: unknown[] = [fault]
  let outer = fault
  while (typeof outer === 'object' && outer !== null && Object.hasOwn(outer, 'cause')) {
    const cause = (outer as { cause: unknown }).cause
    if (chain.includes(cause)) break
    chain.push(cause)
    outer = cause
  }
  return chain.reverse()
}

/**
 * Which values count as an identity. A thrower can put any text in a field of these names, so a
 * value of another form is left out rather than recorded.
 */
const IDENTITY: { [K in keyof Required<FaultIdentity>]: (value: unknown) => boolean } = {
  code: (v) => Number.isSafeInteger(v) || (typeof v === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/.test(v)),
  status: (v) => Number.isInteger(v) && (v as number) >= 100 && (v as number) <= 599,
  kind: (v) => typeof v === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(v),
  exit: (v) => Number.isSafeInteger(v),
  signal: (v) => typeof v === 'string' && /^SIG[A-Z0-9]{1,12}$/.test(v),
}

/** Each field from the error nearest the original that carries it. */
function identityOf(chain: readonly unknown[]): FaultIdentity {
  const identity: Record<string, unknown> = {}
  for (const fault of chain) {
    if (typeof fault !== 'object' || fault === null) continue
    for (const [name, valid] of Object.entries(IDENTITY)) {
      const value = (fault as Record<string, unknown>)[name]
      if (!Object.hasOwn(identity, name) && valid(value)) identity[name] = value
    }
  }
  return identity as FaultIdentity
}

/** Igor's own directory: this file is one level down, in `src` or `dist`. */
const HOME = dirname(dirname(fileURLToPath(import.meta.url)))

/**
 * Where an error was created: the first frame of its stack that names a file and a line. A frame
 * inside the engine, such as `JSON.parse (<anonymous>)`, names neither and is skipped.
 *
 * The error's name and message come before the frames in `stack`, and either can hold a line that
 * looks like one. So the stack must start with a name of one line and then the message exactly, and
 * only what follows them is read.
 */
function placeOf(fault: unknown): string {
  if (!(fault instanceof Error)) return UNKNOWN
  const { stack, message, name } = fault
  if (typeof stack !== 'string' || String(name).includes('\n')) return UNKNOWN
  const header = `${stack.match(/^[\w$.]*(?: \[\w+\])?(?:: )?/)?.[0] ?? ''}${message}\n`
  if (!stack.startsWith(header)) return UNKNOWN
  for (const frame of stack.slice(header.length).split('\n')) {
    // `at caller (file:line:column)`, or `at file:line:column` where the caller has no name. The
    // caller ends at the first ` (`, since a folder's name can hold another.
    const [, caller, file, line] =
      frame.match(/^ {4}at (.+?) \((.+):(\d+):\d+\)$/) ?? frame.match(/^ {4}at (?:async )?()(.+):(\d+):\d+$/) ?? []
    if (caller === undefined) continue
    const place = `${fileOf(file!)}:${line}`
    // A function's name can come from a computed key, so one that is not a plain name is left out.
    return /^(?:async |new )*[\w$.#<>]+(?: \[as [\w$.]+\])?$/.test(caller) ? `${caller} (${place})` : place
  }
  return UNKNOWN
}

/**
 * A file in Igor's directory is named from there, and any other by its place in `node_modules` or
 * its bare name, because an absolute path would publish the machine's user and folder names.
 */
function fileOf(raw: string): string {
  if (raw.startsWith('node:')) return raw
  const path = raw.startsWith('file:') ? fileURLToPath(raw) : raw
  const own = relative(HOME, path)
  if (isAbsolute(path) && own !== '..' && !own.startsWith(`..${sep}`) && !isAbsolute(own)) return own.split(sep).join('/')
  const parts = path.split(/[\\/]/)
  const modules = parts.lastIndexOf('node_modules')
  return parts.slice(modules === -1 ? -1 : modules).join('/')
}
