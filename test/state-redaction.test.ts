import { generateKeyPairSync } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate } from '../src/adapter.js'
import { GitHubApp, type Fetch } from '../src/app.js'
import type { ExecutionResult } from '../src/execute.js'
import { failureOf } from '../src/failure.js'
import type { CycleReport } from '../src/loop.js'
import type { Role } from '../src/role.js'
import { rememberSecret } from '../src/redact.js'
import { githubToken } from './tokens.js'

/**
 * The state branch's Contents API, in memory, keeping every byte each write sent: file
 * contents and commit messages alike, since both are readable by anyone who can read the
 * repository.
 */
const files = new Map<string, string>()
const sent: string[] = []

class FakeGhError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}

vi.mock('../src/gh.js', () => ({
  GhError: FakeGhError,
  gh: async (args: readonly string[], input?: string) => {
    const endpoint = args[1] ?? ''
    if (endpoint.includes('/git/ref/heads/')) return { ref: 'refs/heads/igor-state' }
    const contents = /^repos\/[^/]+\/[^/]+\/contents\/(.+?)(?:\?ref=.+)?$/.exec(endpoint)
    if (contents === null) throw new FakeGhError(`unexpected endpoint: ${endpoint}`)
    const path = decodeURIComponent(contents[1] as string)
    if (args.includes('PUT')) {
      const body = JSON.parse(input ?? '{}') as { content: string; message: string }
      const content = Buffer.from(body.content, 'base64').toString('utf8')
      sent.push(body.message, content)
      files.set(path, content)
      return { content: { path } }
    }
    const content = files.get(path)
    if (content === undefined) throw new FakeGhError('404', 404)
    return { content: Buffer.from(content, 'utf8').toString('base64'), sha: `sha-${path}` }
  },
}))

const { appendRecord, writeState } = await import('../src/state.js')
const { recordExecution } = await import('../src/execute.js')
const { defer, loadDeferrals, NO_DEFERRALS, saveDeferrals, stillDeferred } = await import('../src/deferred.js')
const { dropDeferred, recordDecisions } = await import('../src/loop.js')
const { recordObservation } = await import('../src/capacity.js')
const { advance, discover, loadDiscoveryState, updateDiscoveryState } = await import('../src/discovery.js')

// Assembled at run time, so no token-shaped literal sits in the source for a scanner to flag.
const GITHUB = githubToken('ghp_')
const ANTHROPIC = `sk-ant-oat01-${'Zq9_x-Y8'.repeat(6)}`
// A secret the Igor registered, such as an installation token it minted. The text below puts it
// in a remote's URL.
const MINTED = 'hunter2secret-minted'
rememberSecret(MINTED)
const URL = `https://x-access-token:${MINTED}@github.com/o/r.git`
const failure = `git push failed: remote ${URL} rejected ${GITHUB}; provider said ${ANTHROPIC}`

/** Everything written to the state branch, as one string, so no file or message escapes. */
function sentToStateBranch(): string {
  return sent.join('\n')
}

function expectClean(): void {
  const all = sentToStateBranch()
  expect(all).not.toContain(GITHUB)
  expect(all).not.toContain(ANTHROPIC)
  expect(all).not.toContain(MINTED)
  // `failure` as it should be stored: each secret replaced where it stood.
  expect(all).toContain(
    'git push failed: remote https://x-access-token:[redacted]@github.com/o/r.git rejected [redacted]; provider said [redacted]',
  )
}

const candidate = {
  id: 'github:o/r#7',
  tracker: 'github',
  repo: 'o/r',
  native: '7',
  url: 'https://github.com/o/r/issues/7',
  title: 'A bug',
  body: '',
  labels: [],
  assignees: [],
  holders: [],
  paths: [],
  state: 'open',
} as unknown as Candidate

const role = { name: 'triage', allow: ['comment'], commands: [], instructions: [], reviewers: [] } as unknown as Role

const result = (over: Partial<ExecutionResult> = {}): ExecutionResult => ({
  outcome: 'failed',
  changed: [],
  refusals: [],
  transcript: '',
  costUsd: undefined,
  reason: 'worker exited 1',
  ...over,
})

beforeEach(() => {
  files.clear()
  sent.length = 0
})

describe('no state-branch write carries a credential from an error message', () => {
  afterEach(() => vi.unstubAllEnvs())

  // @scenario task-execution: A token in a run's failure does not reach the branch
  it("a run row's reason", async () => {
    await recordExecution('acme/lore', candidate, role, result({ reason: failure }))
    expectClean()
  })

  // @scenario task-execution: A proxy URL in a git error is redacted before any worker runs
  // Building a worker's environment registers the proxy URL too, so no test in this file builds one.
  it("a proxy URL a failed merge's git error quotes, with no worker's environment built in this file", async () => {
    const proxy = 'http://user:merge-proxy-pass@proxy-merge.corp:3128'
    vi.stubEnv('HTTPS_PROXY', proxy)
    const reason = (url: string) => `fatal: unable to access 'https://github.com/o/r.git/': CONNECT tunnel failed via ${url}`
    await recordExecution('acme/lore', candidate, role, result({ reason: reason(proxy) }))
    expect(sentToStateBranch()).toContain(reason('[redacted]'))
    expect(sentToStateBranch()).not.toContain('merge-proxy-pass')
  })

  // @scenario task-execution: A run's transcript is redacted
  it('the transcript', async () => {
    await recordExecution('acme/lore', candidate, role, result({ transcript: `The push failed: ${failure}` }))
    expectClean()
  })

  // @scenario task-execution: A refusal envelope is redacted
  it('the refusal envelope', async () => {
    await recordExecution(
      'acme/lore',
      candidate,
      role,
      result({
        outcome: 'budget',
        limitEnvelope: { is_error: true, result: `You've hit your limit · resets 3pm. ${failure}` },
      }),
    )
    expect([...files.keys()].some((p) => p.startsWith('refusals/'))).toBe(true)
    expectClean()
  })

  // @scenario task-execution: A registered secret in a deferral's reason does not reach the branch
  it("deferred.json's reason", async () => {
    await saveDeferrals('acme/lore', defer(NO_DEFERRALS, candidate, failure))
    expectClean()

    const token = 'app-minted-0123456789'
    const key = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' }).toString()
    const fetch: Fetch = async () =>
      Response.json({ token, expires_at: new Date(Date.now() + 3600_000).toISOString(), permissions: {} }, { status: 201 })
    await new GitHubApp({ identity: 'reviewer', appId: '1', key }, { fetch }).mint(7)
    const reason = (secret: string) => `cannot push to https://x-access-token:${secret}@github.com/o/r.git`
    await saveDeferrals('acme/lore', defer(NO_DEFERRALS, candidate, reason(token)))
    expect(files.get('deferred.json')).toContain(reason('[redacted]'))
  })

  it("a triage decision's failures", async () => {
    const report = {
      role: 'triage', returned: 1, fresh: 1, carried: 0, coldStart: false,
      skippedUniversal: 0, skippedLane: 0, skippedDeferred: 0, skippedStopped: 0, skippedUnreadable: 0,
      triaged: 0, untriaged: [], skipped: [], verdicts: [], toClaim: [], waiting: [], stopped: [],
      readAt: '2026-10-20T00:00:00.000Z', toCatchUp: [], triageCostUsd: 0, triageCostUnreported: 0,
      failures: [failureOf(failure, new Error(failure))],
    } as CycleReport
    await recordDecisions('acme/lore', role, report)
    expectClean()
  })

  it("a capacity observation's reset phrase", async () => {
    await recordObservation('acme/lore', {
      at: '2026-10-20T00:00:00.000Z',
      seat: 'a',
      window: 'session',
      percentUsed: 100,
      resetsPhrase: failure,
      source: 'limit',
    })
    expectClean()
  })

  // @scenario task-execution: A token in a record's object key does not reach the branch
  it("a record's object key", async () => {
    await writeState('acme/lore', 'any.json', { [`run ${GITHUB}`]: 'kept' }, 'Update')
    expect(JSON.parse(files.get('any.json') ?? '{}')).toEqual({ 'run [redacted]': 'kept' })
  })

  // @scenario task-execution: A commit message is redacted
  it('a document written by any caller of writeState, and its commit message', async () => {
    await writeState('acme/lore', 'any.json', { nested: [{ text: failure }] }, `Update after ${GITHUB}`)
    expectClean()
    expect(sent[0]).toContain('Update after [redacted]')
  })

  it('a record appended by any caller of appendRecord, and its commit message', async () => {
    await appendRecord('acme/lore', 'any.ndjson', { deep: { list: [failure] } }, `Record ${ANTHROPIC}`)
    expectClean()
  })
})

describe('state the Igor reads back keeps its keys', () => {
  it('a deferral for an item whose repository name holds a GitHub prefix still holds', async () => {
    const item = { ...candidate, id: 'github:acme/highs_and_lows#7', repo: 'acme/highs_and_lows' } as Candidate
    await saveDeferrals('acme/lore', defer(NO_DEFERRALS, item, 'needs a reply'))
    const loaded = await loadDeferrals('acme/lore')
    expect(stillDeferred(loaded.items[item.id], item, [], 'igor')).toBe(true)
  })

  // @scenario task-execution: A deferral is found for an item whose id was redacted
  // The item keeps its own id. Only the id its deferral is stored under is redacted.
  it('a deferral for an item whose id holds a registered value is still found', async () => {
    // The id holds a registered value, as it does where a credential-named variable holds an
    // owner's name. Its deferral must still be found.
    rememberSecret('acme-widgets-org')
    const item = { ...candidate, id: 'github:acme-widgets-org/lore#7', repo: 'acme-widgets-org/lore' } as Candidate
    await saveDeferrals('acme/lore', defer(NO_DEFERRALS, item, 'needs a reply'))
    expect(sentToStateBranch()).not.toContain('acme-widgets-org')
    const loaded = await loadDeferrals('acme/lore')
    const report = { skipped: [], skippedDeferred: 0 } as Pick<CycleReport, 'skipped' | 'skippedDeferred'>
    const quiet = { commentsSince: async () => [] }
    expect(await dropDeferred(quiet, [item], loaded, 'igor', report)).toEqual([])
    expect(report.skippedDeferred).toBe(1)
  })

  // @scenario task-execution: A watermark is found for a source whose repository name was redacted
  // The source keeps its own name. Only the name its watermark is stored under is redacted.
  it('a watermark for a source whose repository name holds a registered value is still found', async () => {
    // The registered value stands in for a credential-named variable that holds an owner's name.
    rememberSecret('acme-quiet-org')
    const source = { tracker: 'github', repo: 'acme-quiet-org/lore', query: 'is:issue' }
    const at = '2026-10-20T00:00:00.000Z'
    const trackers = { github: { search: async () => [] } as never }
    const search = async () => discover(trackers, [source], await loadDiscoveryState('acme/lore', 'triage'), Date.parse(at))
    const first = await search()
    expect(first.results[0]!.coldStart).toBe(true)
    await updateDiscoveryState('acme/lore', 'triage', (file) => ({ state: advance(file, first.results) }))
    expect(sentToStateBranch()).not.toContain('acme-quiet-org')
    expect((await search()).results[0]!.coldStart).toBe(false)
  })

  it('a second handoff of such an item replaces its deferral', () => {
    rememberSecret('acme-widgets-org')
    const item = { ...candidate, id: 'github:acme-widgets-org/lore#8' } as Candidate
    const once = defer(NO_DEFERRALS, item, 'first', Date.parse('2026-10-20T00:00:00Z'))
    const twice = defer(once, item, 'second', Date.parse('2026-10-21T00:00:00Z'))
    expect(Object.keys(twice.items)).toEqual(['github:[redacted]/lore#8'])
    expect(twice.items['github:[redacted]/lore#8']?.reason).toBe('second')
  })
})
