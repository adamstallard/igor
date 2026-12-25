import { chmodSync, existsSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, CodeHost, Source, Tracker } from '../src/adapter.js'
import type { Config } from '../src/config.js'
import type { Limits } from '../src/execute.js'
import type { Role } from '../src/role.js'
import type { TreeProvider } from '../src/worktree.js'
import { CONDITION_DEFAULTS } from '../src/conditions.js'
import { TestClock } from './clock.js'
import { tempDir } from './tmp.js'

/** Probe items whose worker is a real process, stopped or killed before the provider answers it. */

const KEY = 'seat:fleet:credential'
type Row = Record<string, unknown>
/** The state branch, in memory. */
const state = vi.hoisted(() => ({ files: new Map<string, unknown>(), rows: [] as Row[], now: (): number => 0 }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  readState: async (_repo: string, path: string) => state.files.get(path),
  writeState: async (_repo: string, path: string, value: unknown) => {
    state.files.set(path, value)
    return true
  },
  appendRecord: async (_repo: string, path: string, record: Row) => {
    if (path !== 'executions.ndjson') return
    state.rows.push({ at: new Date(state.now()).toISOString(), id: `row-${state.rows.length}`, ...record })
  },
  readLog: async (_repo: string, path: string) =>
    path === 'executions.ndjson' ? state.rows.map((r) => JSON.stringify(r)).join('\n') : '',
  clockOffset: async () => 0,
}))

const { serve } = await import('../src/serve.js')
const { wire } = await import('../src/wiring.js')

let clock: TestClock
/** A file that keeps the fake worker waiting while it exists. Where it says `repeat`, the worker keeps printing. */
let waiting = ''
/** Written by the fake worker once it waits, so that a test can stop it only then. */
let started = ''

beforeEach(() => {
  clock = new TestClock(Date.UTC(2030, 0, 2, 12))
  state.now = clock.now
  state.files.clear()
  state.rows.length = 0
  const bin = tempDir('igor-fake-claude-')
  waiting = join(bin, 'waiting')
  started = join(bin, 'started')
  // A `claude` on a `claude setup-token` credential, which reports no usage windows. Unless told to
  // wait, its worker is refused with a 401 and exits non-zero.
  writeFileSync(
    join(bin, 'claude'),
    `#!/bin/sh
case "$*" in
  *stream-json*)
    if [ -e '${waiting}' ]; then
      echo '{"type":"system","subtype":"init"}'
      touch '${started}'
      while :; do
        if grep -q repeat '${waiting}'; then echo '{"type":"system","subtype":"init"}'; fi
        sleep 0.05
      done
    fi
    echo '{"type":"result","is_error":true,"api_error_status":401,"result":"Invalid API key","total_cost_usd":0}'
    exit 1 ;;
  *'/usage'*) echo '{"result":"Total cost: $0.00"}' ;;
  'auth status') echo '{"authMethod":"oauth_token"}' ;;
  *) exit 1 ;;
esac
`,
  )
  chmodSync(join(bin, 'claude'), 0o755)
  vi.stubEnv('PATH', `${bin}:${process.env['PATH']}`)
  vi.stubEnv('SEAT_TOKEN', 'token-a')
})
afterEach(() => vi.unstubAllEnvs())

const issue = (n: number): Candidate => {
  const at = new Date(clock.now() - 60_000).toISOString()
  return {
    id: `github:o/r#${n}`, tracker: 'github', repo: 'o/r', native: String(n), url: `u${n}`, title: `Issue ${n}`,
    body: '', author: 'reporter', state: 'open', labels: [], assignees: [], holders: [], paths: [],
    createdAt: at, updatedAt: at, ageDays: 0, idleDays: 0,
  } as unknown as Candidate
}
const role = {
  name: 'web', seat: 'pool:eng', sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue' } as Source], lane: {},
  instructions: [], reviewers: [], allow: ['comment', 'draft-pr'], commands: [], settleSeconds: 0,
  cooldownMinutes: 60, pollMinutes: 10,
} as unknown as Role
const config = {
  destination: '/nowhere', experts: [],
  budget: { seats: [{ id: 'fleet', reserve: 0, tokenEnv: 'SEAT_TOKEN' }], pools: [{ id: 'eng', seats: ['fleet'] }] },
  conditions: CONDITION_DEFAULTS,
} as unknown as Config

/**
 * Serves these issues in one cycle, wired as `igor serve` wires them, and returns the gate the next
 * issue would meet. With `stop`, a person stops the item once its worker is running.
 */
async function work(numbers: number[], options: { stop?: boolean; limits?: Partial<Limits> } = {}) {
  rmSync(started, { force: true })
  const stopped = () => options.stop === true && existsSync(started)
  const tracker = {
    name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true },
    holder: 'igor:web', holderSetBy: async () => undefined, directed: async () => [],
    findLinking: async () => undefined, identity: async () => 'igor-bot', search: async () => numbers.map(issue),
    claim: async () => true, commentsSince: async () => [],
    verifyClaim: async () => (stopped() ? { status: 'stopped', by: 'alice' } : { status: 'held' }),
    report: async () => {}, release: async () => true, linkage: () => 'Closes #1',
  } as unknown as Tracker
  const codeHost = { name: 'github' } as unknown as CodeHost
  const trees: TreeProvider = {
    name: 'fake',
    provision: async () => ({
      path: tempDir('igor-stopped-'), outbox: tempDir('igor-stopped-outbox-'), repo: 'o/r',
      changes: async () => [], release: async () => {},
    }),
  }
  const w = await wire(config, role, 'o/state', undefined, { root: tempDir('igor-stopped-sweep-') }, clock)
  const outcomes: string[] = []
  const recording: Promise<void>[] = []
  await clock.until(serve({ tracker, codeHost, trees, destination: 'o/state' } as never, role, 'igor-bot', {
    maxCycles: 1, sleep: clock.sleep, limit: 3, loreFor: () => '', triageModel: 'unused', checkpointMs: 0,
    ...(options.limits === undefined ? {} : { limits: options.limits }),
    triage: async (cs: readonly Candidate[]) => ({
      results: cs.map((candidate) => ({
        candidate, verdict: { outcome: 'proceed' as const, stage: 'model' as const, reason: 'in lane' },
      })),
      costUsd: 0, costUnreported: 0, failures: [],
    }),
    gate: w.gate, stopped: w.stopped, take: w.take, watchFor: w.watchFor, tend: w.tend, store: w.store,
    onEvent: (e) => {
      // The worker is a real process, so the test's clock stands still while it runs.
      if (e.kind === 'working') clock.held = true
      if (e.kind !== 'worked') return
      clock.held = false
      outcomes.push(e.run.outcome)
      if (e.run.execution) recording.push(w.record(e.item, e.run.execution, e.seat))
    },
  }))
  await clock.until(Promise.all(recording))
  await clock.until(w.settleProbes())
  return { gate: await w.gate(), outcomes }
}

const rows = (kind: string | undefined) => state.rows.filter((r) => r['kind'] === kind && r['void'] !== true)

/** Three refused runs stop the seat. Then its cooldown passes, so the next item is the probe. */
async function seatDueForProbe() {
  expect((await work([1, 2, 3])).gate.blocked).toBe('rejected')
  await clock.pass(CONDITION_DEFAULTS.cooldownMs)
}

/** The probe item settled nothing: the next item is another probe, whose run the provider refuses. */
async function probesAgain() {
  const [probe] = rows('probe')
  expect(rows(undefined).at(-1)!['probes']).toEqual([probe!['id']])
  expect(rows('judgement')).toEqual([])
  rmSync(waiting)
  const next = await work([5])
  const bids = rows('probe')
  expect(bids.map((r) => r['item'])).toEqual(['github:o/r#4', 'github:o/r#5'])
  expect(bids[1]!['occurrence']).toBe(probe!['occurrence'])
  expect(rows('judgement')).toMatchObject([{ key: KEY, verdict: 'stop' }])
  expect(next.gate.blocked).toBe('rejected')
}

it('stops the seat again when the probe item is refused', async () => {
  await seatDueForProbe()
  expect((await work([4])).gate.blocked).toBe('rejected')
  expect(rows('judgement')).toMatchObject([{ key: KEY, verdict: 'stop' }])
})

// @scenario stuck-conditions: A probe item a person stops settles nothing
it('settles nothing where a person stopped the probe item', async () => {
  await seatDueForProbe()
  writeFileSync(waiting, 'repeat')
  const { outcomes, gate } = await work([4], { stop: true })
  expect(outcomes).toEqual(['stopped'])
  expect(rows(undefined).at(-1)).toMatchObject({ item: 'github:o/r#4', stopped: true })
  expect(gate.probes).toEqual([KEY])
  await probesAgain()
})

describe('a probe worker killed before the model answers', () => {
  // @scenario stuck-conditions: A probe worker killed before the model answers settles nothing
  it.each([
    ['the limit on silence', '', { modelMs: 400 }],
    ['the limit on the whole run', 'repeat', { ceilingMs: 400 }],
  ])('settles nothing under %s', async (_, prints, limits) => {
    await seatDueForProbe()
    writeFileSync(waiting, prints)
    const { outcomes, gate } = await work([4], { limits })
    expect(outcomes).toEqual(['handed-off'])
    expect(rows(undefined).at(-1)).toMatchObject({ item: 'github:o/r#4', outcome: 'failed', usage: { assistantTurns: 0 } })
    expect(gate.probes).toEqual([KEY])
    await probesAgain()
  })
})
