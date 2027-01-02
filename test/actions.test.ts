import { mkdirSync, realpathSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActionCall, ActionLog } from '../src/actions.js'
import type { ArtifactRequest, Candidate, CodeHost, Tracker } from '../src/adapter.js'
import type { ExecuteOptions, ExecutionResult, WorkerEvent, WorkerInput } from '../src/execute.js'
import type { ItemDeps } from '../src/loop.js'
import type { Role } from '../src/role.js'
import type { ChangedFile, TreeProvider, WorkingTree } from '../src/worktree.js'
import { tempDir } from './tmp.js'

/** The state branch, in memory: what each path holds, and every byte sent, commit messages included. */
const files = new Map<string, string>()
const sent: string[] = []
/** A write to a path that contains this fails. */
let unwritable: string | undefined

vi.mock('../src/gh.js', () => {
  class GhError extends Error {}
  return {
    GhError,
    gh: async (args: readonly string[], input?: string) => {
      const endpoint = args[1] ?? ''
      if (endpoint.includes('/git/ref/heads/')) return { ref: 'refs/heads/igor-state' }
      const path = /^repos\/[^/]+\/[^/]+\/contents\/(.+?)(?:\?ref=.+)?$/.exec(endpoint)?.[1]
      if (path === undefined) throw new GhError(`unexpected endpoint: ${endpoint}`)
      if (args.includes('PUT')) {
        if (unwritable !== undefined && path.includes(unwritable)) throw new GhError('HTTP 502')
        const body = JSON.parse(input ?? '{}') as { content: string; message: string }
        files.set(path, Buffer.from(body.content, 'base64').toString('utf8'))
        sent.push(body.message, files.get(path)!)
        return {}
      }
      const content = files.get(path)
      if (content === undefined) throw new GhError('404')
      return { content: Buffer.from(content, 'utf8').toString('base64'), sha: 'sha' }
    },
  }
})

const { execute, ExecutionError, recordExecution } = await import('../src/execute.js')
const { runItem } = await import('../src/loop.js')

const TREE = '/tmp/igor-12'
const TRANSCRIPT = 'transcripts/github/acme/web/12.md'

const item = {
  id: 'github:acme/web#12', tracker: 'github', repo: 'acme/web', native: '12', url: 'https://github.com/acme/web/issues/12',
  title: 'A bug', body: '', author: 'reporter', labels: [], assignees: [], holders: [], paths: [], state: 'open',
} as unknown as Candidate
const role = {
  name: 'backend', allow: ['comment', 'draft-pr'], commands: [], instructions: [], reviewers: [], settleSeconds: 0, cooldownMinutes: 60,
} as unknown as Role

/** A `tool_use` event. `parent` is the id of the call that started the subagent making this one. */
const call = (id: string, name: string, input: object = {}, parent: string | null = null): WorkerEvent =>
  ({ type: 'assistant', parent_tool_use_id: parent, message: { content: [{ type: 'tool_use', id, name, input }] } }) as unknown as WorkerEvent
/** A call's result. `details` is the event's `tool_use_result`. */
const result = (id: string, block: object = {}, details?: unknown, parent: string | null = null): WorkerEvent =>
  ({
    type: 'user', parent_tool_use_id: parent, message: { content: [{ type: 'tool_result', tool_use_id: id, ...block }] },
    ...(details === undefined ? {} : { tool_use_result: details }),
  }) as unknown as WorkerEvent
const failed = (id: string, content: unknown): WorkerEvent => result(id, { is_error: true, content }, `Error: ${String(content)}`)
const ok = (id: string, content = 'done'): WorkerEvent => result(id, { is_error: false, content }, { stdout: content })

/** A worker that sends `events`, then ends as `end` says. */
const sends = (events: readonly WorkerEvent[], end: () => object = () => ({ result: 'Done.' })) =>
  (async (input: WorkerInput) => {
    for (const event of events) input.onEvent?.(event)
    return end()
  }) as NonNullable<ExecuteOptions['worker']>
const killed = (): never => {
  throw new ExecutionError('worker produced nothing for 30m and was killed')
}

const trees = (changes: () => Promise<ChangedFile[]> = async () => [], path = TREE): TreeProvider => ({
  name: 'fake',
  provision: async () =>
    ({ path, outbox: tempDir('igor-actions-outbox-'), repo: 'acme/web', changes, head: async () => 'sha', release: async () => {} }) as WorkingTree,
})
const tracker = {
  name: 'fake', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true }, holder: 'igor:backend',
  holderSetBy: async () => undefined, findLinking: async () => undefined, commentsSince: async () => [],
  claim: async () => true, verifyClaim: async () => ({ status: 'held' }), report: async () => {}, release: async () => true, linkage: () => 'Closes #12',
} as unknown as Tracker
const refusing = {
  name: 'fake',
  produce: async (_: ArtifactRequest) => {
    throw new Error('422 Reference already exists')
  },
} as unknown as CodeHost

const warned: string[] = []
const record = (ran: ExecutionResult, content: 'keep' | 'withhold' = 'keep') =>
  recordExecution('acme/lore', item, role, ran, content, undefined, (what) => (error) => {
    warned.push(`${what}: ${(error as Error).message}`)
  })
const run = (worker: NonNullable<ExecuteOptions['worker']>, options: ExecuteOptions = {}) =>
  execute(trees(), tracker, refusing, item, role, { worker, ...options })

const logPaths = () => [...files.keys()].filter((path) => path.endsWith('.actions.json'))
const rows = () =>
  [...files].filter(([path]) => path.startsWith('executions/')).flatMap(([, text]) => text.trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>))
const onlyLog = () => {
  expect(logPaths()).toHaveLength(1)
  return JSON.parse(files.get(logPaths()[0]!)!) as ActionLog & Record<string, unknown>
}
/** The calls in the log of one run whose worker sends `events`. */
const logged = async (events: readonly WorkerEvent[], options?: ExecuteOptions): Promise<ActionCall[]> => {
  await record(await run(sends(events), options))
  return onlyLog().calls
}

beforeEach(() => {
  files.clear()
  sent.length = warned.length = 0
  unwritable = undefined
})
afterEach(() => vi.useRealTimers())

describe("a run's action log", () => {
  it('has the shape its readers are told', async () => {
    vi.useFakeTimers({ now: Date.parse('2027-01-01T09:30:00.123Z') })
    await logged([call('a', 'Read', { file_path: `${TREE}/src/cart.ts` }), result('a'), call('b', 'Agent')])
    expect(onlyLog()).toEqual({
      item: item.id, url: item.url, role: 'backend', at: '2027-01-01T09:30:00.123Z', leftOut: 0,
      calls: [{ id: 'a', tool: 'Read', input: 'src/cart.ts', failed: false }, { id: 'b', tool: 'Agent' }],
    })
  })

  // @scenario task-execution: A failed run keeps its log
  it('is kept where the run produced nothing', async () => {
    const ran = await run(sends([call('a', 'Bash', { command: 'npm test' }), failed('a', 'Exit code 1\nbroken')]))
    expect(ran.artifact).toBeUndefined()
    await record(ran)
    expect(onlyLog().calls).toEqual([{ id: 'a', tool: 'Bash', input: 'npm test', failed: true, exit: 1 }])
  })

  // The entry of the running command has no `failed` field.
  // @scenario task-execution: A killed worker's run keeps its log
  // @scenario task-execution: A call cut short is neither failed nor not
  it('is kept where the worker was killed, with the command that was running', async () => {
    const ran = await run(sends([call('a', 'Glob', { pattern: '*.ts' }), ok('a'), call('b', 'Bash', { command: 'npm test' })], killed))
    expect(ran.outcome).toBe('failed')
    await record(ran)
    expect(onlyLog().calls).toEqual([
      { id: 'a', tool: 'Glob', input: '*.ts', failed: false },
      { id: 'b', tool: 'Bash', input: 'npm test' },
    ])
  })

  it('is kept where a person stopped the run, and where its seat ran out', async () => {
    const events = [call('a', 'Bash', { command: 'npm test' })]
    const spent = () => {
      throw new ExecutionError('worker exited 1', { is_error: true, api_error_status: 429, result: 'usage limit reached' })
    }
    const stopped = await run(sends(events), { claimStatus: async () => 'stopped' })
    const budget = await run(sends(events, spent))
    expect([stopped.outcome, budget.outcome]).toEqual(['refused', 'budget'])
    for (const ran of [stopped, budget]) expect(ran.actions?.calls).toEqual([{ id: 'a', tool: 'Bash', input: 'npm test' }])
  })

  it.each([
    ['a publish', trees(async () => [{ path: 'src/a.ts', content: 'x', kind: 'modified' } as ChangedFile]), undefined],
    ['the read of what a killed worker left', trees(async () => Promise.reject(new Error('tree gone'))), killed],
  ])('is kept where %s throws out of the run', async (_, provider, end) => {
    const deps = { tracker, codeHost: refusing, trees: provider } as ItemDeps
    let stop = false
    const worker = sends([call('a', 'Bash', { command: 'npm test' })], end ?? (() => ({ result: 'Done.' })))
    const ran = await runItem(
      { ...deps, tracker: { ...tracker, verifyClaim: async () => ({ status: stop ? 'stopped' : 'held' }) } as Tracker },
      item, role, 'igor-bot',
      {
        claim: { wait: async () => {} }, checkpointMs: 0,
        worker: async (input) => {
          stop = end !== undefined
          input.onEvent?.({ type: 'system' } as WorkerEvent)
          await vi.waitFor(() => expect(input.signal?.aborted).toBe(stop))
          return worker(input)
        },
      },
    )
    expect(ran.execution?.workerless).toBeUndefined()
    await record(ran.execution!)
    expect(onlyLog().calls).toEqual([{ id: 'a', tool: 'Bash', input: 'npm test' }])
  })

  // @scenario task-execution: A run with no tool call writes no log
  it('is not written where the worker called no tool', async () => {
    await record(await run(sends([])))
    expect(logPaths()).toEqual([])
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).not.toHaveProperty('actions')
  })

  // @scenario task-execution: A failed log write leaves the other records
  it('leaves the other records where it cannot be written', async () => {
    unwritable = '.actions.json'
    await record(await run(sends([call('a', 'Bash', { command: 'npm test' })])))
    expect(warned).toEqual([`could not write the action log of ${item.id}: HTTP 502`])
    expect(files.has(TRANSCRIPT)).toBe(true)
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).not.toHaveProperty('actions')
  })

  // @scenario task-execution: A later run of the same item keeps the earlier log
  it('has a path of its own, which its row names', async () => {
    vi.useFakeTimers({ now: Date.parse('2027-01-01T09:30:00.123Z') })
    await record(await run(sends([call('a', 'Bash', { command: 'first' })])))
    vi.setSystemTime(Date.parse('2027-01-01T10:00:00.000Z'))
    await record(await run(sends([call('a', 'Bash', { command: 'second' })])))
    const paths = ['2027-01-01T09-30-00-123Z', '2027-01-01T10-00-00-000Z'].map((at) => `transcripts/github/acme/web/12.${at}.actions.json`)
    expect(logPaths()).toEqual(paths)
    expect(rows().map((r) => [r['at'], r['actions']])).toEqual([['2027-01-01T09:30:00.123Z', paths[0]], ['2027-01-01T10:00:00.000Z', paths[1]]])
    expect(files.get(paths[0]!)).toContain('first')
  })

  // @scenario task-execution: A long run keeps its end
  // @scenario task-execution: A run at the limit keeps every call
  it.each([[1200, 200], [1000, 0]])('of %i calls leaves out the first %i', async (made, leftOut) => {
    const calls = await logged(Array.from({ length: made }, (_, i) => [call(`c${i}`, 'Bash', { command: 'ls' }), ok(`c${i}`)]).flat())
    expect(calls).toHaveLength(1000)
    expect(calls[0]!.id).toBe(`c${leftOut}`)
    expect(onlyLog().leftOut).toBe(leftOut)
  })
})

describe('the calls in an action log', () => {
  // @scenario task-execution: A subagent's calls are logged
  it("are the worker's and its subagents', in order", async () => {
    const calls = await logged([
      call('agent', 'Agent', { prompt: 'run the tests' }),
      result('agent', { content: 'launched' }, { isAsync: true, status: 'async_launched' }),
      call('sub', 'Bash', { command: 'npm test' }, 'agent'),
      call('read', 'Read', { file_path: `${TREE}/a.ts` }),
    ])
    expect(calls.map((c) => [c.id, c.in])).toEqual([['agent', undefined], ['sub', 'agent'], ['read', undefined]])
  })

  // @scenario task-execution: A subagent's call names the call that started the subagent
  it('name the subagent that made them', async () => {
    const calls = await logged([
      call('one', 'Agent'), call('two', 'Agent'), call('x', 'Bash', { command: 'x' }, 'two'), call('y', 'Bash', { command: 'y' }, 'one'),
    ])
    expect(calls.slice(2).map((c) => [c.input, c.in])).toEqual([['x', 'two'], ['y', 'one']])
  })

  // A failed `npm test` is logged with its command, `failed` and exit code, and none of its output.
  // @scenario task-execution: A failed test run's entry
  // @scenario task-execution: What a file tool read or wrote is not logged
  // @scenario task-execution: A call that starts a subagent has no input
  it('hold no output, file content, edit text or prompt, and nor does anything else written', async () => {
    const SECRET = 'do-not-log-this'
    const file = { file_path: `${TREE}/src/a.ts` }
    const calls = await logged([
      call('bash', 'Bash', { command: 'npm test', description: SECRET }), failed('bash', `Exit code 1\n${SECRET}`),
      call('read', 'Read', file), result('read', { content: SECRET }, { type: 'text', file: { content: SECRET } }),
      call('edit', 'Edit', { ...file, old_string: SECRET, new_string: SECRET }), result('edit', { content: SECRET }, { oldString: SECRET }),
      call('write', 'Write', { ...file, content: SECRET }), result('write', { content: SECRET }, { content: SECRET }),
      call('note', 'NotebookEdit', { notebook_path: `${TREE}/p.ipynb`, new_source: SECRET }),
      call('grep', 'Grep', { pattern: 'x', path: SECRET }), result('grep', { content: [{ type: 'text', text: SECRET }] }),
      call('agent', 'Agent', { prompt: SECRET, description: SECRET, subagent_type: SECRET }), result('agent', { content: [{ type: 'text', text: SECRET }] }),
      call('mcp', 'mcp__chat__post', { command: SECRET, file_path: SECRET, pattern: SECRET }), failed('mcp', SECRET),
      call('odd', 'Bash', { command: { text: SECRET } }), failed('odd', { text: SECRET }),
    ])
    expect(calls).toEqual([
      { id: 'bash', tool: 'Bash', input: 'npm test', failed: true, exit: 1 },
      { id: 'read', tool: 'Read', input: 'src/a.ts', failed: false },
      { id: 'edit', tool: 'Edit', input: 'src/a.ts', failed: false },
      { id: 'write', tool: 'Write', input: 'src/a.ts', failed: false },
      { id: 'note', tool: 'NotebookEdit', input: 'p.ipynb' },
      { id: 'grep', tool: 'Grep', input: 'x', failed: false },
      { id: 'agent', tool: 'Agent', failed: false },
      { id: 'mcp', tool: 'mcp__chat__post', failed: true },
      { id: 'odd', tool: 'Bash', failed: true },
    ])
    expect(sent.join('\n')).not.toContain(SECRET)
  })

  it('survive an event of a shape nothing here expects', async () => {
    const odd = [
      { type: 'tool_use' }, { type: 'tool_use', id: 1, name: 'Bash' }, { type: 'tool_use', id: 'n', name: 'Bash', input: null },
      { type: 'tool_result' }, { type: 'tool_result', tool_use_id: 'unknown' }, { type: 'tool_result', tool_use_id: 'n', is_error: true, content: [null] },
    ]
    const calls = await logged([{ type: 'user', message: { content: odd }, tool_use_result: null } as unknown as WorkerEvent])
    expect(calls).toEqual([{ id: 'n', tool: 'Bash', failed: true }])
  })
})

describe("an entry's input", () => {
  // @scenario task-execution: A search is logged by its pattern
  // @scenario task-execution: A file in the working tree is logged by its path in the tree
  // @scenario task-execution: A file outside the working tree is logged by its whole path
  // @scenario task-execution: A watched command is logged
  // @scenario task-execution: Text inside a command is logged as part of it
  it.each([
    ['Grep', { pattern: 'recordExecution', path: 'src/' }, 'recordExecution'],
    ['Glob', { pattern: '**/*.test.ts' }, '**/*.test.ts'],
    ['Write', { file_path: `${TREE}/src/a.ts` }, 'src/a.ts'],
    ['NotebookEdit', { notebook_path: `${TREE}/plot.ipynb` }, 'plot.ipynb'],
    ['Write', { file_path: `${TREE}/..a.ts` }, '..a.ts'],
    ['Read', { file_path: '/etc/hosts' }, '/etc/hosts'],
    ['Read', { file_path: `${TREE}3/a.ts` }, `${TREE}3/a.ts`],
    ['Read', { file_path: 'src/a.ts' }, 'src/a.ts'],
    ['Read', { file_path: TREE }, TREE],
    ['Read', { file_path: '/tmp' }, '/tmp'],
    ['Glob', { pattern: `${TREE}/**/*.ts` }, `${TREE}/**/*.ts`],
    ['Monitor', { command: 'tail -f build.log' }, 'tail -f build.log'],
    ['Bash', { command: 'cat > notes.md <<E\nsome text\nE' }, 'cat > notes.md <<E\nsome text\nE'],
    ['Bash', { command: `${TREE}/run.sh` }, `${TREE}/run.sh`],
  ])('of %s %j is %j', async (tool, input, expected) => {
    expect((await logged([call('a', tool, input)]))[0]!.input).toBe(expected)
  })

  // On macOS the temporary directory, where trees are made, is reached through a symbolic link, and
  // a worker sees its own directory with links resolved.
  it.each(['real', 'link'])('is the path in the tree where the tree is reached through a link and the call names the %s path', async (named) => {
    const dir = tempDir('igor-actions-')
    mkdirSync(join(dir, 'real'))
    symlinkSync(join(dir, 'real'), join(dir, 'link'))
    const root = join(dir, named)
    const file = { file_path: join(named === 'real' ? realpathSync(root) : root, 'src/a.ts') }
    const ran = await execute(trees(undefined, join(dir, 'link')), tracker, refusing, item, role, { worker: sends([call('a', 'Read', file)]) })
    expect(ran.actions?.calls[0]?.input).toBe('src/a.ts')
  })

  // @scenario task-execution: A long command keeps its start
  it('is cut to its first 1,000 characters', async () => {
    const command = 'echo 0123456789 '.repeat(400)
    expect((await logged([call('a', 'Bash', { command })]))[0]!.input).toBe(command.slice(0, 1000))
  })

  // @scenario task-execution: A token across the cut leaves no part behind
  it('is redacted before it is cut', async () => {
    const token = 'Qz7hunter2-seat-token-that-is-long'
    vi.stubEnv('IGOR_TEST_SEAT', token)
    const [entry] = await logged([call('a', 'Bash', { command: `${'x'.repeat(989)}${token} tail` })], { seatToken: { tokenEnv: 'IGOR_TEST_SEAT' } })
    vi.unstubAllEnvs()
    expect(entry!.input).toBe(`${'x'.repeat(989)}[redacted] `)
    expect(sent.join('\n')).not.toContain(token.slice(0, 5))
  })

  // @scenario task-execution: A secret the Igor never held is logged as typed
  it('keeps a secret that redaction does not know', async () => {
    // Joined here, so that no scanner finds a key in this file.
    const command = `aws configure set aws_secret_access_key ${['wJalrXUtnFEMI', 'K7MDENG', 'bPxRfiCYEXAMPLEKEY'].join('/')}`
    expect((await logged([call('a', 'Bash', { command })]))[0]!.input).toBe(command)
  })
})

describe('whether a call failed, and its exit code', () => {
  const command = { command: 'npm test' }
  const open = {}
  // @scenario task-execution: A result with no error flag is not a failure
  // @scenario task-execution: A background command is neither failed nor not
  // @scenario task-execution: A command moved to the background is neither failed nor not
  // @scenario task-execution: A watched command is neither failed nor not
  // @scenario task-execution: A subagent in the background is neither failed nor not
  // @scenario task-execution: A subagent that could not start is a failed call
  // @scenario task-execution: A failure hidden by a pipe is not recorded as one
  // @scenario task-execution: A failing command's code is read from its text
  // Claude Code sends a search that finds nothing as a result that is not an error.
  // @scenario task-execution: A search that finds nothing has no exit code
  // @scenario task-execution: A refused command has no exit code
  it.each([
    ['a read with no error flag', 'Read', {}, result('a', { content: 'text' }), { failed: false }],
    ['a command started in the background', 'Bash', { ...command, run_in_background: true }, result('a', { is_error: false }, { backgroundTaskId: 'b1' }), open],
    ['a command moved there at its time limit', 'Bash', command, result('a', { is_error: false }, { backgroundTaskId: 'b1', timedOutAfterMs: 5000 }), open],
    ['a watch that started', 'Monitor', command, result('a', { content: 'Monitor started' }, { taskId: 'm1' }), open],
    ['a watch that was refused', 'Monitor', command, failed('a', 'Permission denied'), { failed: true }],
    ['a subagent launched in the background', 'Agent', {}, result('a', {}, { isAsync: true, status: 'async_launched' }), open],
    ['a workflow launched in the background', 'Workflow', {}, result('a', {}, { status: 'async_launched', workflowName: 'w', runId: 'r1' }), open],
    ['a subagent of an unknown type', 'Agent', {}, failed('a', "Agent type 'x' not found"), { failed: true }],
    ['a failure behind a pipe', 'Bash', { command: 'npm test | tail -5' }, ok('a', '3 failed'), { failed: false }],
    ['a failing command', 'Bash', command, failed('a', 'Exit code 128\nfatal'), { failed: true, exit: 128 }],
    ['a failing command whose text is in blocks', 'Bash', command, failed('a', [{ type: 'text', text: 'Exit code 2' }]), { failed: true, exit: 2 }],
    ['a search that found nothing', 'Bash', { command: 'grep -r oldName src' }, ok('a', ''), { failed: false }],
    ['a refused command', 'Bash', command, failed('a', 'This command requires approval. Exit code 1'), { failed: true }],
    ['a failed call of another tool', 'Read', {}, failed('a', 'Exit code 1'), { failed: true }],
  ])('of %s', async (_, tool, input, returned, expected) => {
    const ended = { type: 'system', subtype: 'task_notification', tool_use_id: 'a', status: 'completed' } as unknown as WorkerEvent
    const [{ failed: didFail, exit } = {} as ActionCall] = await logged([call('a', tool, input), returned, ended])
    expect({ failed: didFail, exit }).toEqual({ failed: undefined, exit: undefined, ...expected })
  })
})
