import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, Comment, Source, Tracker } from '../src/adapter.js'
import {
  chooseSeat, credentialFingerprint, renderBudget, renderCredentials, roleSharePercent, spendByRole,
  type SeatUsage, type SpendRecord,
} from '../src/budget.js'
import { issueFromChat } from '../src/chat.js'
import { capacityFor, spendInInstance, spentFor, type Observation } from '../src/capacity.js'
import { claimMessage, stopReceipt } from '../src/claiming.js'
import { CONDITION_DEFAULTS, conditionOf, conditionsFrom, roleConditions } from '../src/conditions.js'
import { GitHubTracker } from '../src/github-adapter.js'
import { dropStopped } from '../src/loop.js'
import { redact, stringifyRedacted } from '../src/redact.js'
import type { Role } from '../src/role.js'
import { sortHandedOver } from './support/guard.js'

/**
 * A value the state branch holds, or a text the Igor posted, was redacted when it was written. A
 * credential-named variable can hold a value that is no secret, such as a seat's name or a
 * Discord server's id. So the code tested here compares a stored value with the redacted form of
 * the seat, key or link it is looking for.
 */
const VARIABLE = 'IGOR_TEST_STORED_FORM_TOKEN'
const SEAT = 'teamseat01'
const STORED_SEAT = '[redacted]'

beforeEach(() => {
  process.env[VARIABLE] = SEAT
})
afterEach(() => {
  delete process.env[VARIABLE]
})

const NOW = Date.UTC(2030, 0, 1, 12)
const ago = (minutes: number): string => new Date(NOW - minutes * 60_000).toISOString()

describe('a seat whose id was redacted on the state branch', () => {
  // @scenario task-execution: A seat's spend is counted where its id was redacted
  it('has its spend counted, by role and in its window instance', () => {
    const records: SpendRecord[] = [
      { at: '2026-09-15T19:00:00.000Z', seat: STORED_SEAT, role: 'triage', costUsd: 6 },
      { at: '2026-09-15T19:30:00.000Z', seat: STORED_SEAT, role: 'docs', costUsd: 2 },
    ]
    expect(redact(SEAT)).toBe(STORED_SEAT)
    expect(spendByRole(records, SEAT).total).toBe(8)
    expect(roleSharePercent(records, SEAT, 'triage', 40)).toBe(30)
    const bounds = { start: '2026-09-15T16:30:00.000Z', end: '2026-09-15T21:30:00.000Z' }
    expect(spendInInstance(records, SEAT, bounds)).toBe(8)
  })

  // @scenario task-execution: A capacity observation is found where its seat's id was redacted
  it('has its capacity observation found', () => {
    const observation: Observation = {
      at: '2026-09-15T20:00:00.000Z',
      seat: STORED_SEAT,
      window: 'session',
      percentUsed: 36,
      resetsAt: '2026-09-15T21:30:00.000Z',
      source: 'usage',
    }
    const records: SpendRecord[] = [{ at: '2026-09-15T19:00:00.000Z', seat: STORED_SEAT, role: 'triage', costUsd: 18 }]
    expect(capacityFor([observation], records, SEAT, 'session')?.capacityUsd).toBeCloseTo(50, 10)
  })

  // @scenario task-execution: A condition is found where its key was redacted
  it('has the condition on it found, and a role whose name was redacted has its own', () => {
    const rows: SpendRecord[] = [30, 20, 10].map((minutes) => ({
      at: ago(minutes),
      role: STORED_SEAT,
      seat: STORED_SEAT,
      costUsd: 0.1,
      cures: [`seat:${STORED_SEAT}:token`, `role:${STORED_SEAT}:commands`],
    }))
    const seat = conditionOf(rows, `seat:${SEAT}:token`, CONDITION_DEFAULTS, NOW)
    expect(seat?.count).toBe(3)
    expect(seat?.key).toBe(`seat:${STORED_SEAT}:token`)
    const role = conditionOf(rows, `role:${SEAT}:commands`, CONDITION_DEFAULTS, NOW)
    expect(role?.count).toBe(3)
    expect(roleConditions([role!], SEAT)).toHaveLength(1)
  })
})

describe('an issue made from a chat message whose link was redacted', () => {
  // @scenario task-execution: An issue made from a chat message is found again where its link was redacted
  it('is found again by the link as written, and no second one is made', async () => {
    const url = `https://discord.com/channels/${SEAT}/2/3`
    const issue = 'https://github.com/o/r/issues/12'
    const tracker = new GitHubTracker({ role: 'triage', account: { login: 'acme-triage[bot]', id: 99 } })
    const queries: string[] = []
    vi.spyOn(tracker, 'search').mockImplementation(async (source: Source) => {
      queries.push(source.query)
      return [{ url: issue, body: redact(`From chat: ${url}`) } as unknown as Candidate]
    })
    expect(await tracker.findLinking('o/r', url)).toBe(issue)
    expect(queries[0]).not.toContain(SEAT)
    const create = vi.spyOn(tracker, 'createIssue').mockResolvedValue('https://github.com/o/r/issues/13')
    const chat = { hasReply: async () => true, reply: async () => {} }
    const read = await issueFromChat(tracker, chat, { url, author: 'adam', text: 'fix it' }, { repo: 'o/r', title: 'Fix it', body: 'Fix it.' })
    expect(read.issue).toBe(issue)
    expect(create).not.toHaveBeenCalled()
  })
})

describe("the Igor's own comment, whose marker was redacted when it was posted", () => {
  const ME = 'igor-frontend[bot]'
  const frontend = { name: 'frontend', sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue' }] } as unknown as Role
  const holding = { holder: 'igor:frontend', distinctFromAssignee: true }
  const handed = { self: false, by: 'adam', at: ago(30) }

  /** What `findDirected` returns for one handed-over item with these holders and comments. */
  const cycle = (holders: string[], comments: Comment[], over: Partial<Candidate> = {}) => {
    const item = { id: 'github:o/r#1', tracker: 'github', repo: 'o/r', native: '1', state: 'open', holders, ...over } as unknown as Candidate
    const tracker = { directed: async () => [item], holderSetBy: async () => handed, commentsSince: async () => comments }
    return sortHandedOver(tracker as unknown as Tracker, frontend, ME, holding, { failures: [] })
  }
  /** A comment by this Igor, redacted as `GitHubTracker.report` redacts it before posting. */
  const posted = (body: string, minutes: number): Comment => ({ author: ME, at: ago(minutes), body: redact(body), accounts: {} })

  // @scenario task-execution: A waiting notice is posted once where the role name in it was redacted
  // The notice's hidden marker names the other Igor's role, here `SEAT`, a value redaction matches.
  it('is found on the next cycle, so a waiting notice is posted once', async () => {
    const holders = ['igor:frontend', `igor:${SEAT}`]
    const first = await cycle(holders, [])
    expect(first.waiting).toHaveLength(1)
    const second = await cycle(holders, [posted(first.waiting[0]!.notice!, 20)])
    expect(second.waiting).toEqual([])
  })

  it('is found where it says work is already in flight, so that notice is posted once too', async () => {
    process.env[VARIABLE] = 'igor:waiting'
    const inFlight = { inFlight: { ref: '#9', url: 'https://github.com/o/r/pull/9' } } as unknown as Partial<Candidate>
    const first = await cycle(['igor:frontend'], [], inFlight)
    expect(first.waiting).toHaveLength(1)
    const second = await cycle(['igor:frontend'], [posted(first.waiting[0]!.notice!, 20)], inFlight)
    expect(second.waiting).toEqual([])
  })

  it('is found where it is a receipt for a removed label, so the cooldown runs from it', async () => {
    process.env[VARIABLE] = 'igor:stopped'
    const receipt = posted(stopReceipt(frontend, { status: 'stopped', by: 'adam', at: ago(10), fromHolder: true }), 10)
    const report = { skipped: [], skippedStopped: 0, skippedUnreadable: 0 }
    const item = { id: 'github:o/r#1', holders: [], assignees: [], labels: [] } as unknown as Candidate
    expect(await dropStopped({ commentsSince: async () => [receipt] }, [item], 60, ME, report, NOW)).toEqual([])
    expect(report.skippedStopped).toBe(1)
  })

  it('is found where it is a claim, so the hand-over counts as answered', async () => {
    process.env[VARIABLE] = 'igor:claim'
    expect((await cycle(['igor:frontend'], [posted(claimMessage(frontend, ME), 20)])).directed).toEqual([])
  })

  it('is found where it is a receipt, so the stop counts as answered', async () => {
    process.env[VARIABLE] = 'igor:receipt'
    const stop: Comment = { author: 'adam', at: ago(20), body: 'stop', accounts: {} }
    const receipt = posted(stopReceipt(frontend, { status: 'stopped', by: 'adam', at: ago(20) }), 10)
    expect((await cycle(['igor:frontend'], [stop, receipt])).stopped).toEqual([])
  })
})

describe('a stored value read back where a credential-named variable holds a word inside `[redacted]`', () => {
  const PLACEHOLDER = 'IGOR_TEST_PLACEHOLDER_API_KEY'
  beforeEach(() => {
    process.env[PLACEHOLDER] = 'redacted'
  })
  afterEach(() => {
    delete process.env[PLACEHOLDER]
  })

  // Redacting text that is already redacted changes nothing.
  // @scenario task-execution: Text redacted twice is redacted once
  it('is redacted once, so a condition rebuilt from stored rows is still found', () => {
    const rows = [30, 20, 10].map(
      (minutes) =>
        JSON.parse(
          stringifyRedacted({ at: ago(minutes), role: SEAT, seat: 'fleet', costUsd: 0.1, cures: [`role:${SEAT}:commands`] }),
        ) as SpendRecord,
    )
    const once = redact(`role:${SEAT}:commands`)
    expect(redact(once)).toBe(once)
    const found = conditionsFrom(rows, CONDITION_DEFAULTS, NOW)
    expect(found).toHaveLength(1)
    expect(roleConditions(found, SEAT)).toHaveLength(1)
  })
})

describe('the seat reads that look up a condition or a refusal under a redacted seat id', () => {
  const A = credentialFingerprint({ CLAUDE_CODE_OAUTH_TOKEN: 'token-a' })!
  const reading = (): SeatUsage => ({
    seat: { id: SEAT, reserve: 0, tokenEnv: 'TOKEN_SEAT' },
    usage: { session: { percentUsed: 10 }, week: { percentUsed: 10 }, perModel: [] },
    fingerprint: A,
  })
  const refusedRows = (): SpendRecord[] =>
    [30, 20, 10].map((minutes) => ({
      at: ago(minutes),
      role: 'web',
      seat: STORED_SEAT,
      costUsd: 0.1,
      cures: [`seat:${STORED_SEAT}:credential`],
      tokenFingerprint: A,
    }))

  // @scenario task-execution: A condition is found where its key was redacted
  it('pass the seat over, report its stop and name its refused credential', () => {
    const conditions = conditionsFrom(refusedRows(), CONDITION_DEFAULTS, NOW, () => A)
    const choice = chooseSeat({ id: 'one', seats: [SEAT] }, [reading()], [], { name: 'web' }, new Map(), conditions)
    expect(choice.considered[0]?.verdict).toBe('rejected')
    expect(renderBudget([reading()], new Map(), [], conditions)).toContain(`stopped on \`seat:${STORED_SEAT}:credential\``)
    expect(renderCredentials([reading()], conditions, 3)).toContain('refused this credential on the last 3 runs')
  })

  it('hold the seat shut on a refusal observed under its redacted id', () => {
    const refusal: Observation = {
      at: '2026-09-13T12:00:00.000Z',
      seat: STORED_SEAT,
      window: 'session',
      percentUsed: 100,
      resetsAt: '2026-09-13T14:00:00.000Z',
      source: 'limit',
    }
    expect(spentFor([refusal], SEAT, 'session', '2026-09-13T13:00:00.000Z')?.resetsAt).toBe('2026-09-13T14:00:00.000Z')
  })
})
