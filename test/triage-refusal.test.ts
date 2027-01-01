import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, Source, Tracker } from '../src/adapter.js'
import type { Gate } from '../src/budget.js'
import { spentFor, type Observation } from '../src/capacity.js'
import { failureLine } from '../src/failure.js'
import type { CycleOptions, CycleReport } from '../src/loop.js'
import type { Role } from '../src/role.js'
import { parseEnvelope } from '../src/triage.js'

/**
 * What a cycle does when the provider refuses a triage call for a usage limit. Each test runs whole
 * cycles whose triage calls go to a stub `claude` on the PATH, and reads what they left on a state
 * branch held in memory.
 */
const branch = vi.hoisted(() => ({
  files: new Map<string, unknown>(),
  rows: [] as { path: string; row: Record<string, unknown> }[],
  read: [] as string[],
  /** Paths, or the start of one, that cannot be written. */
  shut: [] as string[],
}))
vi.mock('../src/state.js', () => {
  const guard = (path: string): void => {
    if (branch.shut.some((s) => path.startsWith(s))) throw new Error('HTTP 502')
  }
  return {
    readState: async (_repo: string, path: string) => {
      branch.read.push(path)
      return structuredClone(branch.files.get(path))
    },
    writeState: async (_repo: string, path: string, value: unknown) => {
      guard(path)
      branch.files.set(path, JSON.parse(JSON.stringify(value)))
      return true
    },
    appendRecord: async (_repo: string, path: string, row: Record<string, unknown>) => {
      guard(path)
      branch.rows.push({ path, row: JSON.parse(JSON.stringify(row)) as Record<string, unknown> })
    },
    readLog: async (_repo: string, path: string) => {
      branch.read.push(path)
      return ''
    },
  }
})

const { planCycle } = await import('../src/loop.js')
const { sourceKey } = await import('../src/discovery.js')

const HOUR = 3_600_000
/** An epoch second `hours` from now, as `resetsAt` gives it. */
const inHours = (hours: number): number => Math.floor((Date.now() + hours * HOUR) / 1000)
const iso = (epochSeconds: number): string => new Date(epochSeconds * 1000).toISOString()

const SOURCE: Source = { tracker: 'github', repo: 'acme/web', query: 'is:issue' }
const role = {
  name: 'triage', sources: [SOURCE], lane: {}, instructions: [], reviewers: [], allow: ['comment'], commands: [],
  settleSeconds: 0, cooldownMinutes: 60, pollMinutes: 10,
} as unknown as Role

const STARTED = Date.now()
/** `#n`. A lower number was updated earlier, so triage asks about it first. */
const issue = (n: number, title = `Issue ${n}`): Candidate => {
  const at = new Date(STARTED - (100 - n) * 60_000).toISOString()
  return {
    id: `github:acme/web#${n}`, tracker: 'github', repo: 'acme/web', native: String(n), url: `u${n}`, title, body: '',
    author: 'reporter', state: 'open', labels: [], assignees: [], holders: [], paths: [], createdAt: at, updatedAt: at,
    ageDays: 0, idleDays: 0,
  }
}
const id = (n: number): string => `github:acme/web#${n}`
const nine = Array.from({ length: 9 }, (_, i) => issue(i + 1))

const seat = (name: string): Gate =>
  ({ exhausted: () => false, seat: name, token: { tokenEnv: `IGOR_${name}` }, reason: 'chosen' }) as unknown as Gate
/** What the gate answers where an organization declares no seats. */
const unenforced = { exhausted: () => false, reason: 'no seats configured, so budget is not enforced' } as unknown as Gate

/** What one call prints and how it exits. */
interface Said { out: Record<string, unknown> | string; err?: string; exit?: number }

const verdict = (inLane: boolean, over: Record<string, unknown> = {}): Said =>
  ({ out: { is_error: false, result: JSON.stringify({ in_lane: inLane, reason: 'because' }), total_cost_usd: 0.01, ...over } })
/** A refused call. Unless the test adds a field, only its 429 status shows the limit. */
const refused = (over: Record<string, unknown> = {}, more: Partial<Said> = {}): Said =>
  ({ out: { is_error: true, api_error_status: 429, ...over }, exit: 1, ...more })

/** One program for the whole file: macOS takes a tenth of a second over the first run of each new one. */
const bin = mkdtempSync(join(tmpdir(), 'igor-fake-claude-'))
afterAll(() => rmSync(bin, { recursive: true, force: true }))
writeFileSync(join(bin, 'claude'), [
  '#!/bin/sh', `cd '${bin}'`, 'n=$(($(cat count)+1))', 'echo $n > count',
  'cat $n.out', 'cat $n.err >&2', 'exit $(cat $n.exit)', '',
].join('\n'))
chmodSync(join(bin, 'claude'), 0o755)

/** Puts a `claude` on the PATH whose first call says `calls[0]`, and so on. Returns a function that says how many it has answered. */
function claude(calls: Said[]): () => number {
  writeFileSync(join(bin, 'count'), '0')
  calls.forEach((said, i) => {
    writeFileSync(join(bin, `${i + 1}.out`), typeof said.out === 'string' ? said.out : JSON.stringify(said.out))
    writeFileSync(join(bin, `${i + 1}.err`), said.err ?? '')
    writeFileSync(join(bin, `${i + 1}.exit`), String(said.exit ?? 0))
  })
  vi.stubEnv('PATH', `${bin}:/usr/bin:/bin`)
  return () => Number(readFileSync(join(bin, 'count'), 'utf8'))
}

async function cycle(
  items: Candidate[],
  calls: Said[],
  options: Partial<CycleOptions> = {},
): Promise<{ report: CycleReport; asked: number }> {
  const tracker = {
    name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true },
    holder: 'igor:triage', directed: async () => [], holderSetBy: async () => undefined,
    search: async () => items, commentsSince: async () => [],
  } as unknown as Tracker
  const answered = claude(calls)
  const deps = { tracker, codeHost: {}, trees: {}, destination: 'o/lore' } as never
  const report = await planCycle(deps, role, { identity: 'igor-bot', gate: async () => seat('s1'), ...options })
  return { report, asked: answered() }
}

const observations = (): Record<string, unknown>[] =>
  branch.rows.filter((r) => r.path === 'capacity.ndjson').map((r) => r.row)
const records = (): Record<string, unknown>[] =>
  [...branch.files].filter(([path]) => path.startsWith('refusals/')).map(([, value]) => value as Record<string, unknown>)
/** The one triage refusal record a test left. */
const record = (): Record<string, unknown> => {
  expect(records()).toHaveLength(1)
  return records()[0]!
}
const lastDecisions = (): Record<string, unknown> => branch.rows.filter((r) => r.path === 'decisions.ndjson').at(-1)!.row
const untriaged = (report: CycleReport): string[] => report.untriaged.map((u) => u.candidate.id)
const discovery = () =>
  branch.files.get('discovery.json') as { watermarks: Record<string, { lastSeen: string }>; carried?: Record<string, string[]> }
/** Everything the cycles wrote, as the text the branch would hold. */
const written = (): string => JSON.stringify([[...branch.files], branch.rows])

beforeEach(() => {
  branch.files.clear()
  branch.rows.length = 0
  branch.read.length = 0
  branch.shut.length = 0
  vi.stubEnv('IGOR_s1', 'token-one')
  vi.stubEnv('IGOR_s2', 'token-two')
})
afterEach(() => vi.unstubAllEnvs())

describe('the observation of a refused triage call', () => {
  // @scenario seat-budget: A refused triage call records the observation
  it('is a full reading of the seat, with the reset and no model', async () => {
    const resetsAt = inHours(30)
    const before = Date.now()
    const { report } = await cycle([issue(1)], [refused({ rate_limit_info: { status: 'rejected', resetsAt } })])

    expect(observations()).toEqual([
      { at: expect.any(String), seat: 's1', window: 'week', percentUsed: 100, resetsAt: iso(resetsAt), source: 'limit' },
    ])
    expect(Date.parse(observations()[0]!['at'] as string)).toBeGreaterThanOrEqual(before)
    expect(report.failures).toEqual([])
  })

  // @scenario seat-budget: A preview records no refusal
  // @scenario seat-budget: A preview leaves no triage refusal record
  it('is not written by a preview, and neither is a record', async () => {
    const { report } = await cycle([issue(1), issue(2)], [refused()], { preview: true })
    expect(untriaged(report)).toEqual([id(1), id(2)])
    expect(branch.rows).toEqual([])
    expect(branch.files.size).toBe(0)
  })

  // @scenario seat-budget: The observation cannot be written
  it('is reported where it cannot be written, and the cycle goes on', async () => {
    branch.shut.push('capacity.ndjson')
    const { report } = await cycle([issue(1), issue(2)], [verdict(true), refused()])
    expect(report.failures.map((f) => f.entry.sentence)).toEqual(['could not write the observation that seat "s1" is full'])
    expect(report.toClaim.map((c) => c.candidate.id)).toEqual([id(1)])
    expect(lastDecisions()['failures']).toHaveLength(1)
    expect(records()).toHaveLength(1)
  })

  // Without a seat there is a refusal record, and no observation.
  // @scenario seat-budget: A refusal with no seat behind it records nothing
  // @scenario seat-budget: A refusal with no seat is still kept
  // @scenario seat-budget: A refusal with no seat stops the stage too
  it('is not written where no seat was named, though the record is and the stage stops', async () => {
    const { report, asked } = await cycle([issue(1), issue(2)], [refused(), verdict(true)], { gate: async () => unenforced })
    expect(observations()).toEqual([])
    expect(record()).not.toHaveProperty('seat')
    expect(record()['item']).toBe(id(1))
    expect(asked).toBe(1)
    expect(report.triageSeat).toBeUndefined()
  })
})

describe("a triage refusal's reset", () => {
  // @scenario seat-budget: A date in the refusal's text does not keep Igor off the seat
  it('is not a date the text quotes, so the seat is held for five hours and no longer', async () => {
    // Keep the date less than seven days ahead. A seat's longest window lasts seven days, so a
    // `usageLimit` that ignores a later date is right to, and this test has to hold with one. With a later
    // date it would then pass even if the text were read.
    const sixDays = new Date(Date.now() + 6 * 24 * HOUR).toISOString()
    await cycle([issue(1)], [refused({ result: `The item asks to wait until ${sixDays} before the migration.` })])

    const [row] = observations() as unknown as Observation[]
    expect(row).toMatchObject({ seat: 's1', window: 'session', percentUsed: 100 })
    expect(row).not.toHaveProperty('resetsAt')
    const after = (hours: number) => new Date(Date.parse(row!.at) + hours * HOUR).toISOString()
    expect(spentFor([row!], 's1', 'session', after(4.9))).toBeDefined()
    expect(spentFor([row!], 's1', 'session', after(5))).toBeUndefined()
    expect(record()).not.toHaveProperty('resetsAt')
  })

  // @scenario seat-budget: A reset in `rate_limit_info` is used, not a date in the text
  it('is the one in rate_limit_info where the text names another', async () => {
    const resetsAt = inHours(2)
    const sixDays = new Date(Date.now() + 6 * 24 * HOUR).toISOString()
    await cycle([issue(1)], [refused({ rate_limit_info: { resetsAt }, result: `Wait until ${sixDays}.` })])
    expect(observations()).toEqual([expect.objectContaining({ window: 'session', resetsAt: iso(resetsAt) })])
  })

  // @scenario seat-budget: A reset already past is not recorded
  it('is left out where it is already past', async () => {
    await cycle([issue(1)], [refused({ rate_limit_info: { status: 'rejected', resetsAt: inHours(-1) } })])
    expect(observations()).toEqual([expect.objectContaining({ window: 'session' })])
    expect(observations()[0]).not.toHaveProperty('resetsAt')
  })

  // @scenario seat-budget: A window named only in the text is not used
  it('gives the session where only the text names the week', async () => {
    await cycle([issue(1)], [refused({ result: 'Weekly limit reached' })])
    expect(observations()).toEqual([expect.objectContaining({ window: 'session' })])
    expect(observations()[0]).not.toHaveProperty('resetsAt')
  })
})

describe('what counts as a refused triage call', () => {
  // Each names the limit in one field, and says nothing of it in the text.
  it.each<[string, Record<string, unknown>]>([
    ['api_error_status', { api_error_status: 429 }],
    ['stop_reason', { stop_reason: 'rate_limit' }],
    ['terminal_reason', { terminal_reason: 'usage_limit' }],
    ['rate_limit_info', { rate_limit_info: { status: 'rejected' } }],
  ])('is one whose %s shows a limit', async (field, fields) => {
    await cycle([issue(1)], [{ out: { is_error: true, ...fields }, exit: 1 }])
    expect(observations()).toHaveLength(1)
    expect(record()['matched']).toEqual([field])
  })

  // @scenario seat-budget: Prose alone records nothing
  it('is not one where only the text or the error output names a limit', async () => {
    const said = 'Claude AI usage limit reached|1980000000, 429 rate_limit_error'
    const { report, asked } = await cycle(
      [issue(1), issue(2), issue(3)],
      [{ out: { is_error: true, result: said }, exit: 1 }, { out: '', err: said, exit: 1 }, verdict(true)],
    )
    expect(asked).toBe(3)
    expect(observations()).toEqual([])
    expect(records()).toEqual([])
    expect(report.failures.map((f) => f.entry.sentence)).toEqual([
      `the triage call about ${id(1)} failed`, `the triage call about ${id(2)} failed`,
    ])
  })

  // @scenario seat-budget: An ordinary triage failure is not a refusal
  // @scenario seat-budget: A failure that is no refusal does not stop the stage
  it('is not one that failed for another reason, after which the stage goes on', async () => {
    const { report, asked } = await cycle(
      [issue(1), issue(2)],
      [{ out: { is_error: true, api_error_status: 401, terminal_reason: 'api_error' }, exit: 1 }, verdict(true)],
    )
    expect(asked).toBe(2)
    expect(observations()).toEqual([])
    expect(report.failures).toHaveLength(1)
    expect(report.verdicts.map((v) => v.candidate.id)).toEqual([id(2)])
  })

  // @scenario seat-budget: An envelope that does not say whether it errored can still be a refusal
  // The program exits 0 in these cases, and then the error about the missing verdict holds no envelope.
  it.each<[string, Record<string, unknown>]>([
    ['no result', {}],
    ['a result with no JSON in it', { result: 'I cannot answer' }],
    ['a result with broken JSON in it', { result: '{in_lane: true}' }],
  ])('is one with a 429, no is_error and %s', async (_what, over) => {
    await cycle([issue(1)], [{ out: { api_error_status: 429, ...over } }])
    expect(observations()).toHaveLength(1)
    expect(record()).toMatchObject({ exit: 0, envelope: { api_error_status: 429 } })
    expect(record()['envelope']).not.toHaveProperty('is_error')
  })

  it('is one that exited 0 and says it errored', async () => {
    await cycle([issue(1)], [refused({}, { exit: 0 })])
    expect(observations()).toHaveLength(1)
    expect(record()['exit']).toBe(0)
  })

  // @scenario seat-budget: An envelope that says the call succeeded is no refusal
  it.each([0, 1])('is not one whose envelope says it succeeded, exiting %i', async (exit) => {
    const { report } = await cycle([issue(1)], [{ out: { is_error: false, api_error_status: 429 }, exit }])
    expect(observations()).toEqual([])
    expect(records()).toEqual([])
    expect(report.failures).toHaveLength(1)
  })

  // @scenario seat-budget: A 429 written as text counts
  it('is one whose status is text', async () => {
    await cycle([issue(1)], [refused({ api_error_status: '429' })])
    expect(observations()).toHaveLength(1)
    expect(record()['envelope']).toMatchObject({ api_error_status: '429' })
  })

  // @scenario seat-budget: A call that returned a verdict was not refused
  it('is not one that returned a verdict', async () => {
    const limited = { api_error_status: 429, rate_limit_info: { status: 'rejected' } }
    const { is_error: _flag, ...unsaid } = verdict(true, limited).out as Record<string, unknown>
    const { report } = await cycle([issue(1), issue(2)], [verdict(true, limited), { out: unsaid }])
    expect(report.toClaim.map((c) => c.candidate.id)).toEqual([id(1), id(2)])
    expect(observations()).toEqual([])
    expect(records()).toEqual([])
  })
})

describe('the stage after a refused triage call', () => {
  // The stub would refuse every call after the first. The stage stops at the second, so it makes two calls.
  // @scenario seat-budget: Many refused calls record one row
  // @scenario seat-budget: Earlier verdicts survive the refusal
  // @scenario seat-budget: The refused call's own cost is counted
  it('makes no further call, records one row, and keeps the verdict and the costs before it', async () => {
    const { report, asked } = await cycle(nine, [verdict(true), ...Array.from({ length: 8 }, () => refused({ total_cost_usd: 0.5 }))])
    expect(asked).toBe(2)
    expect(observations()).toHaveLength(1)
    expect(records()).toHaveLength(1)
    expect(report.toClaim.map((c) => c.candidate.id)).toEqual([id(1)])
    expect(report.triaged).toBe(1)
    expect(untriaged(report)).toEqual(nine.slice(1).map((c) => c.id))
    expect(report.triageCostUsd).toBeCloseTo(0.51)
    expect(report.triageCostUnreported).toBe(0)
  })

  it('counts a refused call that stated no cost as unreported', async () => {
    const { report } = await cycle([issue(1)], [refused()])
    expect(report.triageCostUnreported).toBe(1)
  })

  // @scenario seat-budget: Another seat with room waits for the next cycle
  it('leaves another seat with room to the next cycle, which chooses a seat again', async () => {
    const gates = [seat('s1'), seat('s2')]
    const gate = vi.fn(async () => gates.shift()!)
    const first = await cycle([issue(1), issue(2)], [refused(), verdict(true)], { gate })
    expect(first.asked).toBe(1)
    expect(gate).toHaveBeenCalledTimes(1)
    const second = await cycle([issue(1), issue(2)], [verdict(true), verdict(true)], { gate })
    expect(second.asked).toBe(2)
    expect(second.report.triageSeat).toBe('s2')
  })

  // The row is written once because the stage reports one refusal, not because the log was checked.
  // @scenario seat-budget: Exactly-once is not read-modify-write
  it('does not read the log to decide whether to write', async () => {
    await cycle([issue(1)], [refused()])
    expect(observations()).toHaveLength(1)
    expect(branch.read).not.toContain('capacity.ndjson')
  })

  // @scenario seat-budget: A later cycle records its own refusal
  it('lets a later cycle record its own', async () => {
    await cycle([issue(1)], [refused()])
    await cycle([issue(1)], [refused()])
    expect(observations()).toHaveLength(2)
    expect(records()).toHaveLength(2)
  })

  it('writes nothing where no call was refused', async () => {
    await cycle([issue(1)], [verdict(false)])
    expect(observations()).toEqual([])
    expect(records()).toEqual([])
  })
})

describe('a candidate whose triage call was refused', () => {
  // @scenario seat-budget: A refused candidate comes back
  it('is untriaged, holds the mark, is not carried, and comes back with the ones not reached', async () => {
    const items = [issue(1), issue(2), issue(3)]
    const { report } = await cycle(items, [verdict(false), refused()])

    expect(report.failures).toEqual([])
    expect(lastDecisions()).toMatchObject({ untriaged: 2 })
    expect(lastDecisions()).not.toHaveProperty('failures')
    expect(lastDecisions()['decisions']).toEqual(expect.arrayContaining([
      expect.objectContaining({
        item: id(2), stage: 'model', outcome: 'untriaged', reason: 'the provider refused its triage call for a usage limit',
      }),
      expect.objectContaining({
        item: id(3), stage: 'model', outcome: 'untriaged',
        reason: 'the provider refused an earlier triage call for a usage limit, so none was made for this item',
      }),
    ]))
    expect(discovery().carried).toBeUndefined()
    expect(Date.parse(discovery().watermarks[sourceKey(SOURCE)]!.lastSeen)).toBeLessThan(Date.parse(items[1]!.updatedAt))

    const next = await cycle(items, [verdict(false), verdict(false)])
    expect(next.report.verdicts.map((v) => v.candidate.id)).toEqual([id(2), id(3)])
  })

  it('is not carried where a decided candidate was updated at the same time, as a failed one is', async () => {
    const items = [issue(1), { ...issue(2), updatedAt: issue(1).updatedAt }]
    await cycle(items, [verdict(false), refused()])
    expect(discovery().carried).toBeUndefined()
  })

  it('stays carried where it already was, and holds no mark', async () => {
    const items = [issue(1), issue(2)]
    await cycle(items, [{ out: { is_error: true }, exit: 1 }, verdict(false)])
    const carried = { [sourceKey(SOURCE)]: [id(1)] }
    const mark = discovery().watermarks
    expect(discovery().carried).toEqual(carried)

    const { report } = await cycle(items, [refused()])
    expect(untriaged(report)).toEqual([id(1)])
    expect(discovery()).toEqual({ watermarks: mark, carried })
  })
})

describe('the triage refusal record', () => {
  // @scenario seat-budget: A refusal with a seat
  it('names the stage, the candidate and the seat', async () => {
    await cycle([issue(7)], [refused()])
    expect(record()).toMatchObject({ stage: 'triage', item: id(7), seat: 's1', url: 'u7', role: 'triage' })
    expect([...branch.files.keys()].filter((p) => p.startsWith('refusals/'))[0]).toMatch(/^refusals\/[\w-]+\.json$/)
  })

  // @scenario seat-budget: A triage refusal record cannot be written
  it('stops neither the observation nor the cycle where it cannot be written', async () => {
    branch.shut.push('refusals/')
    const { report } = await cycle([issue(1)], [refused()])
    expect(observations()).toHaveLength(1)
    expect(report.failures.map((f) => f.entry.sentence)).toEqual([
      `could not write the record of the refused triage call about ${id(1)}`,
    ])
    expect(lastDecisions()['failures']).toHaveLength(1)
  })

  // @scenario seat-budget: The evidence is kept and nothing else is
  it('holds the listed fields and the exit code, and nothing else the call returned', async () => {
    await cycle([issue(1)], [refused({
      api_error_type: 'rate_limit_error', api_error: 'usage_limit_reached', terminal_reason: 'api_error',
      subtype: 'success', stop_reason: 'stop_sequence',
      result: 'some text', session_id: 'abc',
      a_field_added_later: 'word',
    })])
    expect(record()['envelope']).toEqual({
      is_error: true, api_error_status: 429, api_error_type: 'rate_limit_error', api_error: 'usage_limit_reached',
      terminal_reason: 'api_error', subtype: 'success', stop_reason: 'stop_sequence',
    })
    // `matched` names the fields that showed the limit. `api_error_type` and `api_error` are never
    // among them: Igor only copies them into the record, for a person to read.
    expect(record()['matched']).toEqual(['api_error_status'])
    expect(record()['exit']).toBe(1)
    expect(Object.keys(record()).sort()).toEqual([
      'at', 'envelope', 'exit', 'item', 'leftOut', 'matched', 'returned', 'role', 'seat', 'stage', 'unlistedLimitFields',
      'url', 'window',
    ])
  })

  // @scenario seat-budget: A limit's state is kept in part
  it("holds part of the limit's state", async () => {
    const day = { status: 'allowed', utilization: 0.86, resetsAt: 1790600400 }
    await cycle([issue(1)], [refused({
      rate_limit_info: {
        status: 'rejected', resetsAt: 1780000000, accountId: 'acct', rateLimitType: 'five_hour',
        unifiedWindows: { five_hour: { utilization: 1, extra: 'x' }, seven_day: day, other_window: day },
      },
    })])
    expect(record()['envelope']).toMatchObject({
      rate_limit_info: {
        status: 'rejected', resetsAt: 1780000000, rateLimitType: 'five_hour',
        unifiedWindows: { five_hour: { utilization: 1 }, seven_day: day },
      },
    })
    const text = JSON.stringify(record())
    for (const absent of ['acct', 'accountId', 'extra', 'other_window']) expect(text).not.toContain(absent)
    expect(record()['unlistedLimitFields']).toBe(1)
    expect(record()['leftOut']).toEqual([])
  })

  // @scenario seat-budget: A sentence in a provider's field is left out
  it('names a listed field whose value could be prose, and leaves the value out', async () => {
    const sentence = 'You have hit your usage limit'
    await cycle([issue(1)], [refused({
      api_error: sentence, api_error_type: sentence, terminal_reason: sentence, stop_reason: { why: sentence }, subtype: 'a'.repeat(65),
      rate_limit_info: { status: sentence, resetsAt: '2026-12-25T10:00:00Z', unifiedWindows: { five_hour: sentence, seven_day: { status: sentence } } },
    })])
    expect(JSON.stringify(record())).not.toContain('hit your')
    expect(record()['envelope']).toEqual({
      is_error: true, api_error_status: 429,
      rate_limit_info: { resetsAt: '2026-12-25T10:00:00Z', unifiedWindows: { seven_day: {} } },
    })
    expect(record()['leftOut']).toEqual([
      'subtype', 'api_error', 'api_error_type', 'terminal_reason', 'stop_reason', 'rate_limit_info.status',
      'rate_limit_info.unifiedWindows.five_hour', 'rate_limit_info.unifiedWindows.seven_day.status',
    ])
    expect(record()['matched']).toEqual(['api_error_status', 'terminal_reason', 'rate_limit_info'])
  })

  it('holds values as the envelope held them, whatever their type', async () => {
    await cycle([issue(1)], [{
      out: { is_error: true, api_error_status: null, terminal_reason: 7, rate_limit_info: { status: 'rejected' } }, exit: 1,
    }])
    expect(record()).toMatchObject({
      envelope: { is_error: true, api_error_status: null, terminal_reason: 7, rate_limit_info: { status: 'rejected' } },
      leftOut: [], matched: ['rate_limit_info'],
    })
  })

  it('names nothing as left out where the envelope holds null in place of an object', async () => {
    await cycle([issue(1)], [refused({ rate_limit_info: { status: 'rejected', unifiedWindows: { five_hour: null, seven_day: { utilization: 1 } } } })])
    await cycle([issue(1)], [refused({ rate_limit_info: null })])
    expect(records().map((r) => r['leftOut'])).toEqual([[], []])
  })

  // @scenario seat-budget: What Igor concluded is beside the evidence
  it('says which field showed the limit, the window, and what the call returned', async () => {
    await cycle([issue(1), issue(2)], [refused({ result: 'some text' })])
    expect(record()).toMatchObject({
      matched: ['api_error_status'], window: 'session', returned: { result: true, errorOutput: false }, unlistedLimitFields: 0,
    })
    expect(record()).not.toHaveProperty('resetsAt')
  })

  it('states the reset and the week it concluded', async () => {
    const resetsAt = inHours(6)
    await cycle([issue(1)], [refused({ rate_limit_info: { resetsAt } })])
    expect(record()).toMatchObject({ resetsAt: iso(resetsAt), window: 'week', returned: { result: false } })
  })
})

describe('the message of a refused triage call', () => {
  const MARK = 'the client is Acme, password hunter2'

  // @scenario seat-budget: A message that quotes the item is not kept
  // @scenario seat-budget: The candidate's reason does not quote the message
  it.each([0, 1])('is in nothing the cycle writes, exiting %i', async (exit) => {
    const { report } = await cycle(
      [issue(1, `Crash: ${MARK}`), issue(2)],
      [refused({ result: `Refused: ${MARK}`, error: MARK, errors: [MARK] }, { err: `stderr says ${MARK}`, exit })],
    )
    expect(records()).toHaveLength(1)
    expect(record()['returned']).toEqual({ result: true, errorOutput: true })
    expect(written()).not.toContain('hunter2')
    expect(report.untriaged[0]!.reason).toBe('the provider refused its triage call for a usage limit')
    // The message is not in the cycle's failures either, part of which is written to the branch.
    expect(report.failures.map(failureLine)).toEqual([])
  })

  // @scenario seat-budget: A message no model wrote is not kept either
  it('is not kept where the call spent no tokens', async () => {
    await cycle([issue(1)], [refused({ result: MARK, usage: { input_tokens: 0, output_tokens: 0 }, total_cost_usd: 0 })])
    expect(record()['returned']).toEqual({ result: true, errorOutput: false })
    expect(written()).not.toContain('hunter2')
  })
})

describe('the limit fields of an envelope', () => {
  const parse = (envelope: Record<string, unknown>) => parseEnvelope(JSON.stringify(envelope))

  it('are admitted as the type they claim', () => {
    const fields = {
      is_error: true, api_error_status: '429', terminal_reason: 'a', stop_reason: 'b', rate_limit_info: { status: 'rejected' },
    }
    expect(parse(fields)).toMatchObject(fields)
    expect(parse({ api_error_status: 429 }).api_error_status).toBe(429)
  })

  it('are absent where they are of another type, or were absent', () => {
    const typed = ['is_error', 'api_error_status', 'terminal_reason', 'stop_reason', 'rate_limit_info']
    const wrong = parse({ is_error: 'yes', api_error_status: [429], terminal_reason: 7, stop_reason: null, rate_limit_info: 'x' })
    for (const field of typed) {
      expect(wrong).not.toHaveProperty(field)
      expect(parse({})).not.toHaveProperty(field)
    }
    expect(parse({ rate_limit_info: ['rejected'] })).not.toHaveProperty('rate_limit_info')
  })
})
