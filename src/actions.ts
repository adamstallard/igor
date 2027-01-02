import { relative, sep } from 'node:path'
import type { Block, WorkerEvent } from './execute.js'
import { redactedStart } from './redact.js'

/** One tool call of a run. */
export interface ActionCall {
  id: string
  /** On a subagent's call: the id of the call that started the subagent. */
  in?: string
  tool: string
  /** The command, path or pattern. Absent on a call of any tool that `INPUT_FIELD` does not list. */
  input?: string
  /** Absent where no result came for the call, or the result came before the call's work ended. */
  failed?: boolean
  /** The exit code, only on a failed `Bash` call whose result states one. */
  exit?: number
}

/** What a run's worker did: its last tool calls, and how many earlier ones are left out. */
export interface ActionLog {
  leftOut: number
  calls: ActionCall[]
}

/** The most calls a log holds. */
export const MAX_CALLS = 1000

/** The most characters a call's input holds. */
export const MAX_INPUT = 1000

/**
 * The one field of each tool's input that the log keeps. A command can hold any text, and is kept
 * because a log without commands would not show what a worker ran. **Don't add another field that
 * can hold text the worker writes**, such as the new text of an edit or the prompt of a subagent:
 * everyone who can read the lore store can read the log.
 */
const INPUT_FIELD: ReadonlyMap<string, string> = new Map([
  ['Bash', 'command'],
  ['Monitor', 'command'],
  ['Read', 'file_path'],
  ['Write', 'file_path'],
  ['Edit', 'file_path'],
  ['NotebookEdit', 'notebook_path'],
  ['Grep', 'pattern'],
  ['Glob', 'pattern'],
])

/** A path under one of `roots` relative to it, and any other path as given. */
function inTree(roots: readonly string[], path: string): string {
  const outside = (inside: string) => inside === '' || inside === '..' || inside.startsWith(`..${sep}`)
  return roots.map((root) => relative(root, path)).find((inside) => !outside(inside)) ?? path
}

function inputOf(roots: readonly string[], tool: string, input: Record<string, unknown> | undefined): string | undefined {
  const field = INPUT_FIELD.get(tool)
  const value = field === undefined ? undefined : input?.[field]
  if (typeof value !== 'string') return undefined
  return redactedStart(field === 'command' || field === 'pattern' ? value : inTree(roots, value), MAX_INPUT)
}

/** The text a result opens with. Its content is a string, or blocks of which the first holds text. */
function opening(content: unknown): string {
  const first: unknown = Array.isArray(content) ? (content[0] as { text?: unknown } | null | undefined)?.text : content
  return typeof first === 'string' ? first : ''
}

/**
 * Whether a result came back before the call's work ended. Ask it only of a result that is not an
 * error. Claude Code marks a background command with `backgroundTaskId`, and a background subagent
 * or workflow with the status `async_launched`. A `Monitor` call that did not fail comes back as
 * soon as its watch starts.
 */
function cameBackEarly(tool: string, event: WorkerEvent): boolean {
  const details = event['tool_use_result'] as { backgroundTaskId?: unknown; status?: unknown } | null | undefined
  return tool === 'Monitor' || typeof details?.backgroundTaskId === 'string' || details?.status === 'async_launched'
}

/**
 * Collects a run's action log from the stream events of its worker and the worker's subagents. It
 * keeps only what `ActionCall` holds, so no output, no edit's text and no prompt.
 */
export class ActionCollector {
  private readonly calls = new Map<string, ActionCall>()
  private leftOut = 0

  /** `roots` are the paths a worker can name its working tree by: as given, and with links resolved. */
  constructor(private readonly roots: readonly string[]) {}

  /**
   * Takes one event and the blocks of its message. Keep it from throwing on any event: the listener
   * that calls it would drop the events that arrived with this one.
   */
  note(event: WorkerEvent, blocks: readonly Block[]): void {
    for (const block of blocks) {
      if (block.type === 'tool_use') this.called(event, block)
      if (block.type === 'tool_result') this.returned(event, block)
    }
  }

  /** What was collected, or nothing where no tool was called. */
  log(): ActionLog | undefined {
    return this.calls.size === 0 ? undefined : { leftOut: this.leftOut, calls: [...this.calls.values()] }
  }

  private called(event: WorkerEvent, { id, name, input }: Block): void {
    if (typeof id !== 'string' || typeof name !== 'string') return
    const parent = event.parent_tool_use_id
    const kept = inputOf(this.roots, name, input)
    this.calls.set(id, {
      id,
      ...(typeof parent === 'string' ? { in: parent } : {}),
      tool: name,
      ...(kept === undefined ? {} : { input: kept }),
    })
    if (this.calls.size <= MAX_CALLS) return
    const [oldest] = this.calls.keys()
    this.calls.delete(oldest!)
    this.leftOut++
  }

  private returned(event: WorkerEvent, block: Block): void {
    const call = block.tool_use_id === undefined ? undefined : this.calls.get(block.tool_use_id)
    if (call === undefined) return
    const failed = block.is_error === true
    if (!failed && cameBackEarly(call.tool, event)) return
    call.failed = failed
    const code = failed && call.tool === 'Bash' ? /^Exit code (\d+)/.exec(opening(block.content)) : null
    if (code !== null) call.exit = Number(code[1])
  }
}
