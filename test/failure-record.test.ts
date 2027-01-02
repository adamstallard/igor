import { chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, Source, Tracker } from '../src/adapter.js'
import { ProgramError, failureLine, failureOf, type FailureEntry } from '../src/failure.js'
import type { CycleOptions, CycleReport } from '../src/loop.js'
import type { Role } from '../src/role.js'
import { tempDir } from './tmp.js'

/**
 * What a cycle writes to `decisions.ndjson` about its own failures. Each test drives a cycle to a
 * fault and reads the row as the text the state branch would hold, because the requirement is about
 * what a later reader finds and not about what `planCycle` returned.
 */
const rows = vi.hoisted(() => [] as string[])
vi.mock('../src/state.js', () => ({
  readState: async () => undefined,
  writeState: async () => true,
  appendRecord: async (_repo: string, path: string, record: Record<string, unknown>) => {
    if (path === 'decisions.ndjson') rows.push(JSON.stringify(record))
  },
  readLog: async () => '',
}))

const { planCycle } = await import('../src/loop.js')
const { gh, GhError } = await import('../src/gh.js')

/** Stands for private text. The tests put it in items, instructions, errors and output; no row may hold it. */
const SECRET = 'the client is Acme, password hunter2'

const issue = (over: Partial<Candidate> = {}): Candidate => {
  const at = new Date(Date.now() - 60_000).toISOString()
  return {
    id: 'github:o/r#7', tracker: 'github', repo: 'o/r', native: '7', url: 'u7', title: `Crash: ${SECRET}`,
    body: SECRET, author: 'reporter', state: 'open', labels: [], assignees: [], holders: [], paths: [],
    createdAt: at, updatedAt: at, ageDays: 0, idleDays: 0, ...over,
  }
}

const source: Source = { tracker: 'github', repo: 'o/r', query: 'is:issue' }
const role = {
  name: 'triage', sources: [source], lane: {}, instructions: [`Never say ${SECRET}`], reviewers: [], allow: ['comment'],
  commands: [], settleSeconds: 0, cooldownMinutes: 60, pollMinutes: 10,
} as unknown as Role

const tracker = (over: Partial<Tracker> = {}): Tracker =>
  ({
    name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true },
    holder: 'igor:triage', directed: async () => [], holderSetBy: async () => undefined,
    search: async () => [issue()], commentsSince: async () => [], ...over,
  }) as unknown as Tracker

/** One cycle, the failures its row holds, and the row itself as text. */
async function cycle(options: Partial<CycleOptions> = {}, on: Partial<Tracker> = {}) {
  const deps = { tracker: tracker(on), codeHost: {}, trees: {}, destination: 'o/lore' } as never
  const report: CycleReport = await planCycle(deps, role, { identity: 'igor-bot', ...options })
  const row = rows.at(-1) ?? '{}'
  return { report, row, failures: (JSON.parse(row) as { failures?: FailureEntry[] }).failures ?? [] }
}

/** Puts a program on the PATH that prints and exits as asked. */
function program(name: string, says: { out?: string; err?: string; exit?: number }): NodeJS.ProcessEnv {
  const bin = tempDir('igor-fake-bin-')
  writeFileSync(join(bin, 'out'), says.out ?? '')
  writeFileSync(join(bin, 'err'), says.err ?? '')
  writeFileSync(join(bin, name), `#!/bin/sh\ncat '${bin}/out'\ncat '${bin}/err' >&2\nexit ${says.exit ?? 0}\n`)
  chmodSync(join(bin, name), 0o755)
  vi.stubEnv('PATH', `${bin}:/usr/bin:/bin`)
  return process.env
}

const FIELDS = ['identity', 'origin', 'sentence']
const onlyNamedFields = (entry: FailureEntry): void => {
  for (const key of Object.keys(entry)) expect(FIELDS).toContain(key)
}

beforeEach(() => {
  rows.length = 0
})
afterEach(() => vi.unstubAllEnvs())

describe('what a failure entry on the state branch holds', () => {
  // @scenario work-discovery: A fault carrying a code
  // The code here is an HTTP status; the table below has an error code.
  it('holds the code and the HTTP status a failed search arrived with, apart from the sentence', async () => {
    program('gh', { err: `gh: ${SECRET} (HTTP 502)`, exit: 1 })
    const { failures } = await cycle({}, { search: () => gh(['api', 'graphql']) })

    expect(failures).toHaveLength(1)
    expect(failures[0]!.identity).toEqual({ status: 502, exit: 1 })
    expect(failures[0]!.sentence).toMatch(/^the query of source github:o\/r:[0-9a-f]{8} failed$/)
    expect(failures[0]!.origin.raised).toMatch(/\(src\/gh\.ts:\d+\)$/)
  })

  // @scenario work-discovery: A fault carrying no code
  it('is written for a fault with no code, with its origin and no identity', async () => {
    const { failures } = await cycle({}, {
      search: async function searchThatFails() {
        throw new Error(SECRET)
      },
    })
    expect(failures[0]!.identity).toBeUndefined()
    expect('identity' in failures[0]!).toBe(false)
    expect(failures[0]!.origin.raised).toMatch(/searchThatFails .*\(test\/failure-record\.test\.ts:\d+\)$/)
    expect(failures[0]!.origin.rethrown).toBeUndefined()
  })

  // @scenario work-discovery: A cycle's own faults are what is governed
  // Each row is one place where a cycle, rather than a run on a claimed item, can fail.
  it.each<[string, Partial<CycleOptions>, Partial<Tracker>, string]>([
    ['a source that does not answer', {}, { search: async () => { throw coded() } }, 'the query of source'],
    ['comments that cannot be read', {}, { commentsSince: async () => { throw coded() } }, 'could not read comments on github, so 1 item(s) wait'],
    ['a condition check that throws', { stopped: async () => { throw coded() } }, {}, 'could not read whether a condition stops this role'],
    ['a triage call that throws', { triage: async (cs) => ({ results: [], costUsd: 0, costUnreported: 0, failures: cs.map((candidate) => ({ candidate, error: coded() })) }) }, {}, 'the triage call about github:o/r#7 failed'],
    ['a hand-over search that throws', {}, { directed: async () => { throw coded() } }, 'could not look for items handed to igor:triage in o/r'],
    ['a hand-over read that throws', {}, { directed: async () => [issue()], holderSetBy: async () => { throw coded() } }, 'could not read who handed github:o/r#7 to igor:triage'],
  ])('holds the code and the origin of %s', async (_what, options, on, sentence) => {
    const { failures, row } = await cycle({ triage: noVerdicts, ...options }, on)
    expect(failures).toHaveLength(1)
    expect(failures[0]!.sentence).toContain(sentence)
    expect(failures[0]!.identity).toEqual({ code: 'ECONNRESET' })
    expect(failures[0]!.origin.raised).toMatch(/^coded \(test\/failure-record\.test\.ts:\d+\)$/)
    onlyNamedFields(failures[0]!)
    expect(row).not.toContain('hunter2')
  })

  // @scenario work-discovery: An error object that lists a program's arguments
  it('holds no argument of a triage program that cannot be started', async () => {
    const empty = tempDir('igor-no-claude-')
    vi.stubEnv('PATH', empty)
    const { failures, row, report } = await cycle()

    expect(failures).toHaveLength(1)
    onlyNamedFields(failures[0]!)
    expect(failures[0]!.identity).toEqual({ code: 'ENOENT' })
    expect(failures[0]!.origin.raised).toContain('node:internal/child_process')
    expect(row).not.toContain('hunter2')
    expect(row).not.toContain('spawnargs')
    expect(failureLine(report.failures[0]!)).toContain('spawn claude ENOENT')
  })

  // @scenario work-discovery: A model's answer cannot be read
  it.each([
    ['no JSON object', `${SECRET}, so no verdict`],
    ['no in_lane field', `{"reason": "${SECRET}"}`],
    ['broken JSON', `{in_lane: "${SECRET}"}`],
  ])('says which triage call failed and quotes nothing where the answer holds %s', async (_what, result) => {
    program('claude', { out: JSON.stringify({ result, total_cost_usd: 0 }) })
    const { failures, row } = await cycle()

    expect(failures[0]!.sentence).toBe('the triage call about github:o/r#7 failed')
    expect(failures[0]!.origin.raised).toMatch(/^parseVerdict \(src\/triage\.ts:\d+\)$/)
    expect(row).not.toContain('hunter2')
  })

  // @scenario work-discovery: A program fails and prints why
  it("names the seat and holds the exit status, and neither the command nor its output", async () => {
    const gate = async () =>
      ({ exhausted: () => false, seat: 'seat-2', reason: 'chosen', token: { tokenCommand: `echo '${SECRET}' >&2; exit 3` } }) as never
    const { failures, row, report } = await cycle({ gate })

    expect(failures).toHaveLength(1)
    expect(failures[0]!.sentence).toBe('could not read the credential of seat "seat-2" before triage')
    expect(failures[0]!.identity).toEqual({ exit: 3 })
    // `raised` is where the token command's failure was created. `readToken` wrapped that failure in an
    // error of its own, and `workerEnv` wrapped `readToken`'s.
    expect(failures[0]!.origin.raised).toMatch(/src\/budget\.ts:\d+/)
    expect(failures[0]!.origin.rethrown).toEqual([
      expect.stringMatching(/readToken \(src\/budget\.ts:\d+\)$/),
      expect.stringMatching(/workerEnv \(src\/execute\.ts:\d+\)$/),
    ])
    expect(row).not.toContain('hunter2')
    expect(row).not.toContain('echo')
    expect(failureLine(report.failures[0]!)).toContain('hunter2')
  })

  // @scenario work-discovery: A triage call is refused for its credential
  it.each([1, 0])('holds the status and the kind claude printed as values, exiting %i', async (exit) => {
    program('claude', {
      out: JSON.stringify({
        is_error: true, result: `Invalid API key · ${SECRET}`, api_error_status: 401, api_error_type: 'authentication_error',
      }),
      exit,
    })
    const { failures, row } = await cycle()
    expect(failures[0]!.identity).toEqual({ status: 401, kind: 'authentication_error', ...(exit === 0 ? {} : { exit }) })
    expect(row).not.toContain('hunter2')
  })

  it('names both places where claude printed something that is not JSON', async () => {
    program('claude', { out: `Segmentation fault: ${SECRET}` })
    const { failures, row } = await cycle()
    expect(failures[0]!.origin.raised).toMatch(/^parseEnvelope \(/)
    expect(failures[0]!.origin.rethrown).toEqual([expect.stringMatching(/^parseEnvelope \(/)])
    expect(row).not.toContain('hunter2')
  })

  // @scenario work-discovery: What was thrown is not an error object
  it('says the origin of a thrown string is unknown, and names the wrap only as a re-throw', async () => {
    const { failures, row, report } = await cycle({}, {
      search: async () => {
        throw SECRET
      },
    })
    expect(failures[0]!.origin).toEqual({
      raised: 'unknown',
      rethrown: [expect.stringMatching(/discover \(src\/discovery\.ts:\d+\)$/)],
    })
    expect(row).not.toContain('hunter2')
    expect(failureLine(report.failures[0]!)).toContain('hunter2')
  })

  it('says the origin of a string thrown where nothing wraps it is unknown', async () => {
    const { failures } = await cycle({ triage: noVerdicts }, {
      commentsSince: async () => {
        throw SECRET
      },
    })
    expect(failures[0]!.origin).toEqual({ raised: 'unknown' })
  })

  // @scenario work-discovery: A fault wrapped before it was recorded
  it('names where a twice-wrapped fault was raised and both places that re-threw it', async () => {
    function raise(): never {
      throw Object.assign(new Error(SECRET), { code: 'ETIMEDOUT' })
    }
    function first(): never {
      try {
        raise()
      } catch (e) {
        throw new Error(`first: ${SECRET}`, { cause: e })
      }
    }
    const { failures, row } = await cycle({}, {
      search: async function second() {
        try {
          first()
        } catch (e) {
          throw new GhError(`second: ${SECRET}`, undefined, { cause: e })
        }
      },
    })
    const { identity, origin } = failures[0]!
    expect(identity).toEqual({ code: 'ETIMEDOUT' })
    expect(origin.raised).toMatch(/^raise \(/)
    expect(origin.rethrown).toHaveLength(2)
    expect(origin.rethrown![0]).toMatch(/^first \(/)
    expect(origin.rethrown![1]).toMatch(/second \(/)
    expect(row).not.toContain('hunter2')
  })

  it('keeps the code of a gh that cannot be started, and none of its arguments', async () => {
    vi.stubEnv('PATH', tempDir('igor-no-gh-'))
    const { failures, row } = await cycle({}, { search: () => gh(['api', SECRET]) })
    expect(failures[0]!.identity).toEqual({ code: 'ENOENT' })
    expect(failures[0]!.origin.rethrown).toHaveLength(1)
    expect(row).not.toContain('hunter2')
  })

  // @scenario work-discovery: A live reader sees the message
  it('gives whoever watches one line, with the start of what the program printed', async () => {
    program('claude', { err: `error: overloaded\n  retry later\r\n${'x'.repeat(500)}`, exit: 1 })
    const { report } = await cycle()
    const line = failureLine(report.failures[0]!)
    expect(line).toBe(`the triage call about github:o/r#7 failed: error: overloaded retry later ${'x'.repeat(200 - 30)}`)
    expect(line).not.toMatch(/[\r\n]/)
  })
})

const coded = (): Error => Object.assign(new Error(SECRET), { code: 'ECONNRESET', spawnargs: ['-p', SECRET] })
const noVerdicts: NonNullable<CycleOptions['triage']> = async () => ({ results: [], costUsd: 0, costUnreported: 0, failures: [] })

describe('text a thrower put where a value belongs', () => {
  const entryOf = (fault: unknown): string => JSON.stringify(failureOf('it failed', fault).entry)

  // @scenario work-discovery: A sentence where an error code belongs
  it('is left out of the identity, whichever field holds it', () => {
    const fault = Object.assign(new Error('x'), {
      code: SECRET, status: SECRET, kind: SECRET, exit: SECRET, signal: SECRET, spawnargs: [SECRET], path: SECRET,
    })
    fault.name = SECRET
    expect(entryOf(fault)).not.toContain('hunter2')
    expect(failureOf('it failed', fault).entry.identity).toBeUndefined()
  })

  it('is left out of the origin where the message or the stack imitates a stack frame', () => {
    const forged = `oops\n    at hunter2 (/hunter2/file.ts:1:2)`
    const inMessage = failureOf('it failed', new Error(forged)).entry
    expect(JSON.stringify(inMessage)).not.toContain('hunter2')
    expect(inMessage.origin.raised).toMatch(/^test\/failure-record\.test\.ts:\d+$/)

    const changed = new Error(forged)
    // The first read of `stack` fixes its text. A message changed later no longer matches it.
    void changed.stack
    changed.message = 'something else'
    expect(failureOf('it failed', changed).entry.origin.raised).toBe('unknown')

    const plain = { message: 'm', stack: `Error: m\n    at hunter2 (/hunter2/file.ts:1:2)` }
    expect(failureOf('it failed', plain).entry.origin.raised).toBe('unknown')
  })

  // @scenario work-discovery: A fault raised outside Igor's directory
  // @scenario work-discovery: A fault raised in a file of no package
  it('never publishes the path of a file outside Igor', () => {
    const fault = new Error('m')
    fault.stack = 'Error: m\n    at run (/Users/somebody/client-acme/plugin.js:4:2)'
    expect(failureOf('it failed', fault).entry.origin.raised).toBe('run (plugin.js:4)')
    fault.stack = 'Error: m\n    at run (/Users/somebody/node_modules/yaml/dist/parse.js:4:2)'
    expect(failureOf('it failed', fault).entry.origin.raised).toBe('run (node_modules/yaml/dist/parse.js:4)')
  })

  it('is left out where a name with line breaks imitates a frame', () => {
    const forged = new Error('')
    forged.name = 'Oops\n    at hunter2 (/hunter2/file.ts:1:2)'
    forged.stack = `${forged.name}\n    at run (/x/y.ts:1:2)`
    expect(JSON.stringify(failureOf('it failed', forged).entry)).not.toContain('hunter2')
  })

  it('is left out where a function took its name from a computed key', () => {
    const run = { [SECRET]: () => { throw new Error('m') } }
    let fault: unknown
    try {
      run[SECRET]!()
    } catch (error) {
      fault = error
    }
    expect(failureOf('it failed', fault).entry.origin.raised).toMatch(/^test\/failure-record\.test\.ts:\d+$/)
  })

  it.each([[42, undefined], [99, undefined], [100, 100], [599, 599], [600, undefined], [200.5, undefined]])(
    'takes %d as a status only in the range HTTP has', (status, held) => {
      const { identity } = failureOf('it failed', Object.assign(new Error('m'), { status })).entry
      expect(identity?.status).toBe(held)
    },
  )

  it('names the function and the file where the checkout has parentheses in its path', () => {
    const home = join(import.meta.dirname, '..')
    const fault = new Error('m')
    const placed = (frame: string): string => {
      fault.stack = `Error: m\n    at ${frame}`
      return failureOf('it failed', fault).entry.origin.raised
    }
    expect(placed(`run (${home}/src (copy)/gh.ts:4:2)`)).toBe('run (src (copy)/gh.ts:4)')
    expect(placed(`${home}/src (copy)/gh.ts:4:2`)).toBe('src (copy)/gh.ts:4')
    expect(placed(`async file://${home}/src/gh.ts:4:2`)).toBe('src/gh.ts:4')
  })

  it('is not needed to record a fault: null, undefined, or an error with no stack', () => {
    for (const fault of [null, undefined, new Error('m', { cause: null }), new Error('m', { cause: undefined })]) {
      expect(failureOf('it failed', fault).entry.origin.raised).toBe('unknown')
    }
    const bare = new Error('m')
    Object.assign(bare, { stack: undefined })
    expect(failureOf('it failed', bare).entry.origin.raised).toBe('unknown')
  })

  it('survives a cause that loops, and a value no string can be made of', () => {
    const a = new Error('a')
    const b = new Error('b', { cause: a })
    a.cause = b
    expect(failureOf('it failed', b).entry.origin.rethrown).toHaveLength(1)
    expect(failureLine(failureOf('it failed', Object.create(null)))).toBe('it failed: a value that is not an error')
  })

  it('names the signal that ended a program', () => {
    const { identity } = failureOf('it failed', new ProgramError('killed', { exit: null, signal: 'SIGKILL' })).entry
    expect(identity).toEqual({ signal: 'SIGKILL' })
  })
})
