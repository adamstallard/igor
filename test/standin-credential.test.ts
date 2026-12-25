import { chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Candidate, CodeHost, Source, Tracker } from '../src/adapter.js'
import type { Config } from '../src/config.js'
import type { Role } from '../src/role.js'
import type { ChangedFile, TreeProvider } from '../src/worktree.js'
import { credentialFingerprint } from '../src/budget.js'
import { CONDITION_DEFAULTS } from '../src/conditions.js'
import { tempDir } from './tmp.js'

/** The state branch, in memory. */
const state = vi.hoisted(() => ({ files: new Map<string, unknown>(), rows: [] as Record<string, unknown>[] }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  readState: async (_repo: string, path: string) => state.files.get(path),
  writeState: async (_repo: string, path: string, value: unknown) => {
    state.files.set(path, value)
    return true
  },
  appendRecord: async (_repo: string, path: string, record: Record<string, unknown>) => {
    if (path === 'executions.ndjson') state.rows.push({ at: new Date().toISOString(), ...record })
  },
  readLog: async (_repo: string, path: string) =>
    path === 'executions.ndjson' ? state.rows.map((r) => JSON.stringify(r)).join('\n') : '',
}))

const { serve } = await import('../src/serve.js')
const { wire } = await import('../src/wiring.js')

/**
 * A `claude` on a `claude setup-token` credential, which reports no usage windows. Its worker is
 * refused with a 401 and still exits zero.
 */
const CLAUDE = `#!/bin/sh
case "$*" in
  *stream-json*) echo '{"type":"result","is_error":true,"api_error_status":401,"result":"Invalid API key","total_cost_usd":0.1}' ;;
  *'/usage'*) echo '{"result":"Total cost: $0.00"}' ;;
  'auth status') echo '{"authMethod":"oauth_token"}' ;;
  *) exit 1 ;;
esac
`

beforeEach(() => {
  state.files.clear()
  state.rows.length = 0
  const bin = tempDir('igor-fake-claude-')
  writeFileSync(join(bin, 'claude'), CLAUDE)
  chmodSync(join(bin, 'claude'), 0o755)
  vi.stubEnv('PATH', `${bin}:${process.env['PATH']}`)
  vi.stubEnv('SEAT_TOKEN', 'token-a')
})
afterEach(() => vi.unstubAllEnvs())

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const issue = (n: number): Candidate =>
  ({
    id: `github:o/r#${n}`, tracker: 'github', repo: 'o/r', native: String(n), url: `u${n}`, title: `Issue ${n}`,
    body: '', author: 'reporter', state: 'open', labels: [], assignees: [], holders: [], paths: [],
    createdAt: ago(60 - n), updatedAt: ago(60 - n), ageDays: 0, idleDays: 0,
  }) as unknown as Candidate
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
 * Serves three items, wired as `igor serve` wires them, and returns the gate a fourth would meet.
 * Every run's worker is refused with a 401. `publishFailsOn` is the run, counted from 1, whose
 * pull request cannot be opened.
 */
async function afterThreeRefusals(publishFailsOn?: number) {
  const tracker = {
    name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true },
    holder: 'igor:web', holderSetBy: async () => undefined, directed: async () => [],
    findLinking: async () => undefined, identity: async () => 'igor-bot', search: async () => [issue(1), issue(2), issue(3)],
    claim: async () => true, commentsSince: async () => [], verifyClaim: async () => ({ status: 'held' }),
    report: async () => {}, release: async () => true, linkage: () => 'Closes #1',
  } as unknown as Tracker
  let published = 0
  const codeHost: CodeHost = {
    name: 'github',
    produce: async () => {
      if (++published === publishFailsOn) throw new Error('422 Reference already exists')
      return { kind: 'pull-request', ref: '#9', url: 'u' }
    },
    catchUp: async () => ({ outcome: 'already-current' }),
    resolve: async () => 'sha',
  }
  const trees: TreeProvider = {
    name: 'fake',
    provision: async () => ({
      path: tempDir('igor-standin-'), outbox: tempDir('igor-standin-outbox-'), repo: 'o/r',
      changes: async () => [{ kind: 'modified', path: 'a.ts', content: 'x' } as unknown as ChangedFile],
      release: async () => {},
    }),
  }
  const w = await wire(config, role, 'o/state', undefined, { root: tempDir('igor-standin-sweep-') })
  const recording: Promise<void>[] = []
  await serve({ tracker, codeHost, trees, destination: 'o/state' } as never, role, 'igor-bot', {
    maxCycles: 1, sleep: async () => {}, limit: 3, loreFor: () => '', triageModel: 'unused',
    triage: async (cs: readonly Candidate[]) => ({
      results: cs.map((candidate) => ({
        candidate, verdict: { outcome: 'proceed' as const, stage: 'model' as const, reason: 'in lane' },
      })),
      costUsd: 0, costUnreported: 0, failures: [],
    }),
    gate: w.gate, stopped: w.stopped, probe: w.probe, store: w.store,
    onEvent: (e) => {
      if (e.kind === 'worked' && e.run.execution) recording.push(w.record(e.item, e.run.execution, e.seat))
    },
  })
  await Promise.all(recording)
  expect(published).toBe(3)
  expect(state.rows).toHaveLength(3)
  return w.gate()
}

it('passes over a seat refused three times, where every pull request opened', async () => {
  expect((await afterThreeRefusals()).blocked).toBe('rejected')
})

// @scenario stuck-conditions: A refused credential is named where it is refused
// @scenario stuck-conditions: The published record discloses no credential
it('names the refused credential in the row, and never the token, where the pull request could not be opened', async () => {
  await afterThreeRefusals(1)
  expect(state.rows[0]).toMatchObject({
    outcome: 'failed',
    seat: 'fleet',
    conditions: ['seat:fleet:credential'],
    tokenFingerprint: credentialFingerprint({ CLAUDE_CODE_OAUTH_TOKEN: 'token-a' }),
  })
  expect(state.rows[0]!['tokenFingerprint']).toMatch(/^[0-9a-f]{64}$/)
  expect(JSON.stringify([state.rows, [...state.files]])).not.toContain('token-a')
})

it('passes over a seat refused three times, where the third pull request could not be opened', async () => {
  expect((await afterThreeRefusals(3)).blocked).toBe('rejected')
})
