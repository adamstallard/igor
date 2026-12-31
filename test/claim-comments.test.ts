import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, Comment, InFlight } from '../src/adapter.js'
import { CLAIM_MARKER } from '../src/claiming.js'
import { type DeferralState } from '../src/deferred.js'

/** What the stubs below serve and record. Each test runs the whole `igor run backend` command, with or without `--claim`. */
const w = vi.hoisted(() => ({
  item: {} as Candidate, comments: [] as Comment[], readFails: false, recordReadFails: false, claims: 0, posted: [] as string[], prompts: [] as string[],
  deferred: undefined as unknown, whileWorking: undefined as unknown, handedOver: undefined as string | undefined, scannedFrom: [] as string[], byBot: false,
}))
const ME = 'igor-backend[bot]'

vi.mock('../src/config.js', async (a) => ({ ...(await a<object>()), loadConfig: () => ({ destination: '.' }) }))
vi.mock('../src/role.js', async (a) => ({
  ...(await a<object>()),
  loadRole: () => ({
    role: {
      name: 'backend', reviewers: [], allow: ['draft-pr'], commands: [], instructions: [], settleSeconds: 0, cooldownMinutes: 60,
      sources: [{ tracker: 'github', repo: 'o/r', query: '' }], lane: {},
    },
  }),
}))
vi.mock('../src/github.js', async (a) => ({ ...(await a<object>()), repoFromCheckout: async () => 'o/state' }))
vi.mock('../src/app.js', async (a) => ({
  ...(await a<object>()),
  startApp: async () => ({ warnings: [], account: { login: ME, id: 7 }, tokens: { token: async () => 't', permissions: {} } }),
  canWriteWorkflows: () => true,
}))
vi.mock('../src/wiring.js', async () => ({
  wire: async () => ({ gate: async () => ({ exhausted: () => false, reason: 'room' }), loreFor: () => '', record: async () => {}, store: {} }),
}))
vi.mock('../src/state.js', async (a) => ({
  ...(await a<object>()),
  readState: async (_repo: string, path: string) => {
    if (path === 'deferred.json' && w.recordReadFails) throw new Error('HTTP 502')
    return path === 'deferred.json' ? w.deferred : undefined
  },
  writeState: async (_repo: string, path: string, value: unknown) => {
    if (path === 'deferred.json') w.deferred = value
    return true
  },
  updateState: async (_repo: string, _path: string, change: (stored: unknown) => unknown) => {
    if (w.recordReadFails) throw new Error('HTTP 502')
    w.deferred = change(w.deferred)
  },
  appendRecord: async () => undefined,
}))
vi.mock('../src/worktree.js', async (a) => ({
  ...(await a<object>()),
  CloneProvider: class {
    async provision() {
      const { tempDir } = await import('./tmp.js')
      return { path: tempDir('igor-claim-'), outbox: tempDir('igor-claim-out-'), repo: 'o/r', changes: async () => [], release: async () => {},
        merge: async () => ({ conflicts: ['a.ts'], head: 'h', broughtIn: 'b', baseChanges: [] }) }
    }
  },
}))
vi.mock('../src/execute.js', async (a) => {
  const actual = await a<typeof import('../src/execute.js')>()
  return {
    ...actual,
    execute: (...[trees, tracker, codeHost, candidate, claimant, options]: Parameters<typeof actual.execute>) =>
      actual.execute(trees, tracker, codeHost, candidate, claimant, {
        ...options, worker: async ({ prompt }) => { w.prompts.push(prompt); w.whileWorking = w.deferred; return { result: 'nothing to change', total_cost_usd: 0 } },
      }),
  }
})
vi.mock('../src/github-adapter.js', async (a) => {
  const actual = await a<typeof import('../src/github-adapter.js')>()
  class T extends actual.GitHubTracker {
    override async search() { return [w.item] }
    override async claim() { w.claims += 1; return true }
    override async verifyClaim(_c: unknown, _as: string, since: string) { w.scannedFrom.push(since); return { status: 'held' as const } }
    override async directed() { return w.handedOver === undefined ? [] : [{ ...w.item, holders: ['igor:backend'], labels: ['igor:backend'] }] }
    override async holderSetBy() { return w.handedOver === undefined ? undefined : { self: false, at: w.handedOver, ...(w.byBot ? { by: 'renovate[bot]', bot: true as const } : { by: 'adam' }) } }
    override async release() { return true }
    override async report(_c: unknown, body: string) { w.posted.push(body); return 'u' }
    override async mayWrite() { return true }
    override async commented() { return [] }
    override async editsSince() { return [] }
    override async commentsSince() {
      if (w.readFails) throw new Error('HTTP 502')
      return w.comments
    }
  }
  class H extends actual.GitHubCodeHost {
    override async catchUp() { return { outcome: 'conflict' as const } }
  }
  return { ...actual, GitHubTracker: T, GitHubCodeHost: H }
})

/** Runs `igor run backend` with `args`, and returns what it printed. */
async function igorRun(...args: string[]): Promise<string> {
  let printed = ''
  const out = vi.spyOn(process.stdout, 'write').mockImplementation((s) => { printed += String(s); return true })
  process.argv = ['node', 'igor', 'run', 'backend', ...args]
  vi.resetModules()
  try {
    await import('../src/cli.js')
  } finally {
    out.mockRestore()
  }
  return printed
}

const claim = (): Promise<string> => igorRun('--claim', w.item.id)
const recorded = (): string | undefined => (w.deferred as DeferralState).items[w.item.id]?.handoff
const conflicted = {
  kind: 'pull-request', ref: '#9', url: 'u', draft: true, author: ME, mergeable: 'conflicting', branch: 'b', base: 'main',
} as unknown as InFlight

beforeEach(() => {
  w.item = {
    id: 'github:o/r#7', tracker: 'github', repo: 'o/r', native: '7', url: '', title: 'A bug', body: 'It breaks.', author: 'maya', state: 'open',
    labels: [], assignees: [], holders: [], paths: [], createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z', ageDays: 1, idleDays: 1,
  } as unknown as Candidate
  Object.assign(w, { readFails: false, recordReadFails: false, claims: 0, posted: [], prompts: [], handedOver: undefined, scannedFrom: [], byBot: false })
  w.comments = [
    { author: ME, bot: true, at: '2026-12-20T10:00:00Z', body: 'Which side?', link: 'handoff-link', accounts: {} },
    { author: 'maya', at: '2026-12-20T11:00:00Z', body: 'no', link: 'answer-link', accounts: {} },
  ]
  w.deferred = {
    items: { [w.item.id]: { at: '2026-12-20T10:00:01Z', reason: 'r', handoff: 'handoff-link' } },
  }
})

describe('igor run --claim', () => {
  // Someone answered "no", and a person then names the item to `--claim`.
  // @scenario item-comments: A named item after a no
  // @scenario item-comments: A run triage did not choose gets the comments too
  it('gives the worker the comments, marked, and says when the command was run', async () => {
    const before = Math.floor(Date.now() / 1000) * 1000
    await claim()
    expect(w.prompts).toHaveLength(1)
    expect(w.prompts[0]).toMatch(/link="handoff-link" handoff>\nWhich side\?\n[\s\S]*link="answer-link" answer>\nno\n/)
    const at = /\nA person gave you this item at (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)\. This outranks any comment from before then/.exec(w.prompts[0]!)![1]!
    expect(Date.parse(at)).toBeGreaterThanOrEqual(before)
    expect(Date.parse(at)).toBeLessThanOrEqual(Date.now())
    expect(recorded()).toBe('u')
  })

  // @scenario work-triage: A named item needs no record
  it('works the item where the record of deferrals cannot be read, and leaves the record as it was', async () => {
    const before = structuredClone(w.deferred)
    w.recordReadFails = true
    await claim()
    expect(w.prompts).toHaveLength(1)
    expect(w.deferred).toEqual(before)
  })

  it('claims an item triage turned down, and leaves the record of that as it was', async () => {
    const { items } = w.deferred as DeferralState
    const at = '2026-12-20T12:00:00Z'
    w.deferred = { items: { [w.item.id]: { ...items[w.item.id]!, declined: { backend: { at } } } } }
    const before = structuredClone(w.deferred)
    await claim()
    expect(w.prompts).toHaveLength(1)
    expect(w.posted[0]!.endsWith(CLAIM_MARKER)).toBe(true)
    // Read while the worker runs: a handoff at the end of the run replaces the record.
    expect(w.whileWorking).toEqual(before)
  })

  it('says so too where the item has the Igor’s own conflicting pull request', async () => {
    w.item = { ...w.item, inFlight: conflicted }
    await claim()
    expect(w.prompts[0]).toContain('#9')
    expect(w.prompts[0]).toMatch(/link="answer-link" answer>\nno\n<\/comment>\n<\/item>\n\nA person gave you this item at /)
    expect(recorded()).toBe('u')
  })

  // @scenario item-comments: A named item's comments cannot be read
  it('says that the comments could not be read, and ends without claiming the item', async () => {
    w.readFails = true
    expect(await claim()).toContain('refused: the comments on github:o/r#7 could not be read, so it was not claimed: HTTP 502')
    expect([w.claims, w.posted, w.prompts]).toEqual([0, [], []])
  })
})

describe('igor run, over a cycle', () => {
  it('gives a hand-over’s worker the marks and when the label was added, and records its handoff’s link', async () => {
    w.handedOver = '2026-12-22T08:30:00Z'
    await igorRun()
    expect(w.prompts).toHaveLength(1)
    expect(w.prompts[0]).toMatch(/link="handoff-link" handoff>\n[\s\S]*link="answer-link" answer>\n/)
    expect(w.prompts[0]).toContain('\nA person gave you this item at 2026-12-22T08:30:00Z. This outranks')
    expect(w.scannedFrom[0]).toBe(w.handedOver)
    expect(recorded()).toBe('u')
  })

  it('gives the worker of a bot’s hand-over no go-ahead, and looks for a stop since the label', async () => {
    Object.assign(w, { handedOver: '2026-12-22T08:30:00Z', byBot: true, deferred: { items: {} } })
    w.comments = [{ author: 'maya', at: '2026-12-20T11:00:00Z', body: "don't do this yet", link: 'l', accounts: {} }]
    await igorRun()
    expect(w.prompts).toHaveLength(1)
    expect(w.prompts[0]).toContain("don't do this yet")
    expect(w.prompts[0]).not.toContain('A person gave you this item')
    expect(w.scannedFrom[0]).toBe(w.handedOver)
    expect(w.claims).toBe(0)
  })

  it.each([[true, 'a bot', 'renovate[bot]'], [false, 'a person', 'adam']])('says in its plan who added the label (bot: %s)', async (byBot, who, name) => {
    Object.assign(w, { handedOver: '2026-12-22T08:30:00Z', byBot, deferred: { items: {} } })
    const printed = await igorRun('--plan')
    expect(printed).toContain(`handed to this Igor by ${who} (1), claimed without triage:`)
    expect(printed).toContain(`${name} handed it to igor:backend`)
    expect(printed.match(/handed to this Igor by/g)).toHaveLength(1)
  })

  it('gives a catch-up’s worker the marks and no go-ahead, and records its handoff’s link', async () => {
    w.item = { ...w.item, inFlight: conflicted }
    await igorRun()
    expect(w.prompts).toHaveLength(1)
    expect(w.prompts[0]).toMatch(/link="handoff-link" handoff>\n[\s\S]*link="answer-link" answer>\n/)
    expect(w.prompts[0]).not.toContain('A person gave you this item')
    expect(recorded()).toBe('u')
  })
})
