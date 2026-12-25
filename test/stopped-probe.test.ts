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

/** Runs whose worker is a real process that a person stops, that a time limit kills or that gives up. */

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
/**
 * The path of a file whose one word tells the fake worker what to do. `silent` prints one event and waits,
 * `repeat` keeps printing that event, `answered` waits once the model has answered, and `offline`
 * gives up as `claude` 2.1.358 does where it cannot reach the provider. `offline-lingering` gives up
 * the same way, but its process does not end.
 */
let mode = ''
type Mode = 'silent' | 'repeat' | 'answered' | 'offline' | 'offline-lingering'
/** Written by the fake worker once it waits, so that a test can stop it only then. */
let started = ''

beforeEach(() => {
  clock = new TestClock(Date.UTC(2030, 0, 2, 12))
  state.now = clock.now
  state.files.clear()
  state.rows.length = 0
  const bin = tempDir('igor-fake-claude-')
  mode = join(bin, 'mode')
  started = join(bin, 'started')
  // A `claude` on a `claude setup-token` credential, which reports no usage windows. Without a
  // file at `mode`, its worker is refused with a 401 and exits non-zero. `synthetic` is the assistant
  // message that `claude` writes itself where the model sent none.
  const synthetic = '{"type":"assistant","message":{"model":"<synthetic>","content":[{"type":"text","text":"API Error"}]}}'
  writeFileSync(
    join(bin, 'claude'),
    `#!/bin/sh
case "$*" in
  *stream-json*)
    if [ -e '${mode}' ]; then
      echo '{"type":"system","subtype":"init"}'
      if grep -q offline '${mode}'; then
        echo '${synthetic}'
        echo '{"type":"result","is_error":true,"api_error_status":null,"terminal_reason":"api_error","result":"API Error: Connection refused","total_cost_usd":0,"modelUsage":{}}'
        touch '${started}'
        if grep -q lingering '${mode}'; then sleep 30; fi
        exit 1
      fi
      if grep -q answered '${mode}'; then
        echo '{"type":"assistant","message":{"model":"claude-opus-5-6","content":[{"type":"text","text":"hi"}]}}'
      fi
      touch '${started}'
      while :; do
        if grep -q repeat '${mode}'; then echo '{"type":"system","subtype":"init"}'; fi
        sleep 0.05
      done
    fi
    echo '${synthetic}'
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
 * issue would meet. With `stop`, a person stops the item once its worker is running. With `down`, every
 * read of the claim fails once the worker is running.
 */
async function work(numbers: number[], options: { does?: Mode; stop?: boolean; down?: boolean; limits?: Partial<Limits> } = {}) {
  // `issue` dates each issue one minute before now. A cycle skips issues dated before the previous
  // cycle began, so the clock moves on by that minute first.
  await clock.pass(60_000)
  rmSync(started, { force: true })
  if (options.does === undefined) rmSync(mode, { force: true })
  else writeFileSync(mode, options.does)
  const stopped = () => options.stop === true && existsSync(started)
  const tracker = {
    name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true },
    holder: 'igor:web', holderSetBy: async () => undefined, directed: async () => [],
    findLinking: async () => undefined, identity: async () => 'igor-bot', search: async () => numbers.map(issue),
    claim: async () => true, commentsSince: async () => [],
    verifyClaim: async () => {
      if (options.down === true && existsSync(started)) throw new Error('fetch failed')
      return stopped() ? { status: 'stopped', by: 'alice' } : { status: 'held' }
    },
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
  const { outcomes, gate } = await work([4], { does: 'repeat', stop: true })
  expect(outcomes).toEqual(['stopped'])
  expect(rows(undefined).at(-1)).toMatchObject({ item: 'github:o/r#4', stopped: true })
  expect(gate.probes).toEqual([KEY])
  await probesAgain()
})

describe('a run whose worker the model never answers', () => {
  const killed: [string, { does: Mode; down?: boolean; limits?: Partial<Limits> }][] = [
    ['is killed under the limit on silence', { does: 'silent', limits: { modelMs: 1000 } }],
    ['is killed under the limit on the whole run', { does: 'repeat', limits: { ceilingMs: 1000 } }],
  ]
  const gaveUp: typeof killed = [
    ['gives up by itself', { does: 'offline' }],
    // The worker prints its final event, does not exit, and is killed. `claudeWorker` then returns that
    // event instead of throwing. When the read of the claim throws next, `execute` has no result, and
    // `standIn` in `src/loop.ts` builds the run's row.
    ['gives up, and GitHub then fails too', { does: 'offline-lingering', down: true, limits: { modelMs: 1000 } }],
  ]

  const settlesNothing = async (options: (typeof killed)[number][1]) => {
    await seatDueForProbe()
    const { outcomes, gate } = await work([4], options)
    expect(outcomes).toEqual(['handed-off'])
    expect(rows(undefined).at(-1)).toMatchObject({ item: 'github:o/r#4', outcome: 'failed', unanswered: true })
    expect(gate.probes).toEqual([KEY])
    await probesAgain()
  }
  const keepsTheCount = async (options: (typeof killed)[number][1]) => {
    await work([1, 2])
    expect((await work([3], options)).gate.blocked).toBeUndefined()
    expect(rows(undefined).at(-1)).toMatchObject({ item: 'github:o/r#3', outcome: 'failed', unanswered: true })
    expect((await work([4])).gate.blocked).toBe('rejected')
  }

  // @scenario stuck-conditions: A probe worker killed before the model answers settles nothing
  // The condition stays open, and the next item is another probe.
  it.each(killed)('settles nothing as a probe, where it %s', (_, options) => settlesNothing(options))

  // @scenario stuck-conditions: A worker that gives up before the model answers counts as nothing
  // The scenario's second outcome, for a condition that has stopped the seat.
  it.each(gaveUp)('settles nothing as a probe, where it %s', (_, options) => settlesNothing(options))

  // @scenario stuck-conditions: A run the model never answered keeps the count of refusals
  // Two refusals, then the unanswered run, then the third refusal, which stops the seat.
  it.each(killed)('keeps the count of refusals, where it %s', (_, options) => keepsTheCount(options))

  // @scenario stuck-conditions: A worker that gives up before the model answers counts as nothing
  // The scenario's first outcome, for a condition still being counted.
  it.each(gaveUp)('keeps the count of refusals, where it %s', (_, options) => keepsTheCount(options))
})

// @scenario stuck-conditions: A worker killed after the model answered can still clear a condition
// The limit on silence kills it here. It heard from the provider, so its credential was accepted.
describe('a run whose worker is killed after the model answers', () => {
  const options = { does: 'answered', limits: { modelMs: 1000 } } as const

  it('clears the condition as its probe', async () => {
    await seatDueForProbe()
    const { gate } = await work([4], options)
    expect(rows(undefined).at(-1)).toMatchObject({ outcome: 'failed', usage: { assistantTurns: 1 } })
    expect(rows(undefined).at(-1)).not.toHaveProperty('unanswered')
    expect(rows('judgement')).toMatchObject([{ key: KEY, verdict: 'clear' }])
    expect(gate.blocked).toBeUndefined()
  })

  it('starts the count of refusals again', async () => {
    await work([1, 2])
    await work([3], options)
    expect((await work([4])).gate.blocked).toBeUndefined()
  })
})
