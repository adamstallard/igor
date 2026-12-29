import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Artifact, Candidate, CatchUp, CodeHost, Comment, HolderSetting, InFlight, Tracker } from '../src/adapter.js'
import type { Gate } from '../src/budget.js'
import type { Thread } from '../src/comments.js'
import type { DeferralState } from '../src/deferred.js'
import type { WorkerInput } from '../src/execute.js'
import { runItem, type CycleDeps } from '../src/loop.js'
import type { Role } from '../src/role.js'
import { serve } from '../src/serve.js'
import type { ChangedFile, TreeProvider, WorkingTree } from '../src/worktree.js'
import { tempDir } from './tmp.js'

/** The state branch, in memory: what one cycle writes, the next one reads. */
const branch = vi.hoisted(() => ({ files: {} as Record<string, string> }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  readState: async (_repo: string, path: string) =>
    branch.files[path] === undefined ? undefined : (JSON.parse(branch.files[path]) as unknown),
  writeState: async (_repo: string, path: string, value: unknown) => {
    branch.files[path] = JSON.stringify(value)
    return true
  },
  appendRecord: async () => undefined,
}))
beforeEach(() => { branch.files = {} })

const ME = 'igor-bot'
const role = {
  name: 'backend', reviewers: [], allow: ['comment', 'draft-pr'], commands: [], instructions: [], settleSeconds: 0,
  cooldownMinutes: 60, pollMinutes: 10, lane: {}, sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue' }],
} as unknown as Role
/** Fixture times count back from when the suite runs, since a cycle reads the real clock. */
const ago = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString()

/** A GitHub with one repository, whose issues' and pull requests' comments are kept by number. */
class World {
  item = {
    id: 'github:o/r#7', tracker: 'github', repo: 'o/r', native: '7', title: 'A bug', body: 'It breaks.', author: 'maya', url: '',
    state: 'open', labels: [], assignees: [], holders: [], paths: [], createdAt: ago(5000), updatedAt: ago(100), ageDays: 3, idleDays: 0,
  } as unknown as Candidate
  comments: Record<string, Comment[]> = { 7: [] }
  setBy: HolderSetting | undefined
  /** Whether the next read of comments fails, asked at each read. */
  readFails = (): boolean => false
  reads = 0
  claims = 0
  workers: WorkerInput[] = []
  triaged: { ids: string[]; threads: ReadonlyMap<string, Thread> | undefined }[] = []
  judge = (): 'proceed' | 'skip' => 'proceed'
  /** What a worker leaves changed. With nothing changed, its run hands the item back. */
  changed: ChangedFile[] = []

  say(body: string, minutesAgo: number, over: Partial<Comment> = {}, on = '7'): string {
    const link = `link-${Object.values(this.comments).flat().length + 1}`
    ;(this.comments[on] ??= []).push({ author: 'maya', at: ago(minutesAgo), body, link, accounts: {}, ...over })
    return link
  }

  deps(): CycleDeps {
    const tracker = {
      name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true }, holder: 'igor:backend',
      holderSetBy: async () => this.setBy,
      directed: async () => (this.setBy === undefined ? [] : [{ ...this.item, labels: ['igor:backend'], holders: ['igor:backend'] }]),
      findLinking: async () => undefined, createIssue: async () => '', identity: async () => ME,
      search: async () => [this.item],
      claim: async () => { this.claims += 1; return true },
      verifyClaim: async () => ({ status: 'held' }),
      commentsSince: async (c: Candidate, since: string) => {
        this.reads += 1
        if (this.readFails()) throw new Error('HTTP 502')
        return (this.comments[c.native] ?? []).filter((x) => !(Date.parse(x.at) < Date.parse(since)))
      },
      report: async (c: Candidate, body: string) => this.say(body, 0, { author: ME, bot: true }, c.native),
      release: async () => true, linkage: () => 'Closes #7',
    } as unknown as Tracker
    const codeHost = {
      name: 'github', produce: async (): Promise<Artifact> => { throw new Error('HTTP 500') },
      catchUp: async () => ({ outcome: 'conflict' }) as CatchUp, resolve: async () => 'sha',
    } as unknown as CodeHost
    const trees: TreeProvider = {
      name: 'fake',
      provision: async () => ({
        path: tempDir('igor-comments-'), outbox: tempDir('igor-comments-outbox-'), repo: 'o/r', changes: async () => this.changed,
        merge: async () => ({ conflicts: ['a.ts'], head: 'h', broughtIn: 'b', baseChanges: [] }), release: async () => {},
      }) as unknown as WorkingTree,
    }
    return { tracker, codeHost, trees, destination: 'o/lore' }
  }

  /** One cycle of `igor serve`. */
  async cycle(): Promise<void> {
    await serve(this.deps(), role, ME, {
      gate: async () => ({ exhausted: () => false, seat: 's', reason: 'room' }) as Gate,
      loreFor: () => '', sleep: async () => {}, triageModel: 'unused', maxCycles: 1,
      triage: async (candidates, _system, _model, _env, _run, threads) => {
        this.triaged.push({ ids: candidates.map((c) => c.id), threads })
        return {
          results: candidates.map((candidate) => ({ candidate, verdict: { outcome: this.judge(), stage: 'model' as const, reason: 'judged' } })),
          costUsd: 0, costUnreported: 0, failures: [],
        }
      },
      worker: async (input) => {
        this.workers.push(input)
        return { result: 'I could not reproduce this.', total_cost_usd: 0 }
      },
    })
  }
}

const conflicted = {
  kind: 'pull-request', ref: '#71', url: 'u', draft: true, author: ME, mergeable: 'conflicting', branch: 'b', base: 'main',
} as unknown as InFlight

describe('what a run’s worker is given', () => {
  // Triage chose this run, so its worker is not told that a person handed the item over.
  // @scenario item-comments: A condition in a reply reaches the worker
  // @scenario item-comments: A run triage chose says no such thing
  it('gives the reply that lifts a deferral, marked, to triage and to the worker', async () => {
    const w = new World()
    await w.cycle()
    const [record] = Object.values((JSON.parse(branch.files['deferred.json'] ?? '{}') as DeferralState).items)
    const handoff = w.comments['7']!.find((c) => c.body.includes('I could not reproduce this.'))!
    expect(record!.handoff).toBe(handoff.link)

    w.say('yes, but keep the old API', -1)
    w.item = { ...w.item, updatedAt: ago(-1) }
    await w.cycle()
    expect(w.triaged[1]!.threads!.get(w.item.id)).toMatchObject({ handoff: handoff.link, answers: [{ body: 'yes, but keep the old API' }] })
    expect(w.workers).toHaveLength(2)
    expect(w.workers[1]!.prompt).toMatch(/ handoff>\n[\s\S]* answer>\nyes, but keep the old API\n<\/comment>\n<\/item>/)
    expect(w.workers[1]!.prompt).not.toContain('A person gave you this item')
  })

  // Someone answered "no", and a person then adds the Igor's label.
  // @scenario item-comments: A run triage did not choose gets the comments too
  // @scenario item-comments: A label after a no
  it('gives the comments, and when the label was added, to a run a hand-over started', async () => {
    const w = new World()
    w.say('no, leave it', 90)
    w.setBy = { self: false, by: 'adam', at: ago(80) }
    await w.cycle()
    expect(w.triaged).toEqual([])
    expect(w.workers[0]!.prompt).toContain('no, leave it')
    expect(w.workers[0]!.prompt).toContain(
      `</item>\n\nA person gave you this item at ${w.setBy.at}. This outranks any comment from before then that says not to go ahead.\n`,
    )
  })

  // @scenario item-comments: A worker resolving a conflict gets the comments
  // @scenario item-comments: Comments on a pull request are not the item's
  // @scenario item-comments: An earlier no doesn't stop an update to an open pull request
  it('gives a worker resolving a conflict the item’s comments, not the pull request’s, and nothing on a no', async () => {
    const w = new World()
    w.say('no', 200)
    w.item = { ...w.item, inFlight: conflicted }
    await w.cycle()
    expect(w.workers).toHaveLength(1)
    w.say('keep our side', -1)
    w.say('said on the pull request', -1, {}, '71')
    w.item = { ...w.item, updatedAt: ago(-1) }
    await w.cycle()
    expect(w.workers).toHaveLength(2)
    const { prompt, system } = w.workers[1]!
    expect(prompt).toMatch(/ handoff>\n[\s\S]* answer>\nkeep our side\n<\/comment>\n<\/item>/)
    expect(prompt).not.toContain('said on the pull request')
    expect(prompt).not.toContain('A person gave you this item')
    expect(system).toContain("do the task as part of the item's description. A comment with neither mark")
    expect(system).not.toMatch(/go ahead|not yet/)
  })

  // @scenario item-comments: A comment made after triage
  it('gives a comment posted after triage read the item', async () => {
    const w = new World()
    w.judge = () => { w.say('one more thing', 0); return 'proceed' }
    await w.cycle()
    expect(w.triaged[0]!.threads!.get(w.item.id)!.comments).toEqual([])
    expect(w.workers[0]!.prompt).toContain('one more thing')
  })

  it('marks the latest handoff where another Igor handed the item back after triage read it', async () => {
    const w = new World()
    await w.cycle()
    w.say('yes', 0)
    w.item = { ...w.item, updatedAt: ago(-1) }
    w.judge = () => {
      const link = w.say('handing back too', 0, { author: 'igor-frontend[bot]', bot: true })
      const record = { fingerprint: 'f', at: new Date().toISOString(), reason: 'r', handoff: link }
      branch.files['deferred.json'] = JSON.stringify({ items: { [w.item.id]: record } })
      return 'proceed'
    }
    await w.cycle()
    expect(w.workers[1]!.prompt).toMatch(/ handoff>\nhanding back too\n/)
    expect(w.workers[1]!.prompt).not.toMatch(/ answer>\nhanding back too\n/)
  })
})

it('records the link of a handoff made because publishing failed', async () => {
  const w = new World()
  w.changed = [{ path: 'a.ts', content: 'x', kind: 'modified' }]
  await w.cycle()
  const { items } = JSON.parse(branch.files['deferred.json'] ?? '{}') as DeferralState
  expect(items[w.item.id]!.handoff).toBe(w.comments['7']!.find((c) => c.body.includes('HTTP 500'))!.link)
})

describe('a read of the comments that fails', () => {
  // @scenario item-comments: The read before the claim fails
  // @scenario item-comments: An unchanged item is considered again
  it('claims nothing, posts nothing, and leaves the unchanged item to the next cycle', async () => {
    const w = new World()
    let failing = true
    w.readFails = () => failing && w.triaged.length > 0
    await w.cycle()
    expect([w.triaged.length, w.claims, w.workers.length, w.comments['7']!.length]).toEqual([1, 0, 0, 0])

    failing = false
    await w.cycle()
    expect([w.triaged.length, w.claims, w.workers.length]).toEqual([2, 1, 1])
  })

  it('is reported as a claim the tracker did not answer', async () => {
    const w = new World()
    w.readFails = () => true
    expect(await runItem(w.deps(), w.item, role, ME)).toMatchObject({
      outcome: 'refused', spoke: false, surfaceFailed: true, unanswered: true, costUsd: 0,
      reason: 'the comments on github:o/r#7 could not be read, so it was not claimed: HTTP 502',
    })
  })
})

it('reads an item once for the gates and triage, and once more just before its claim', async () => {
  const w = new World()
  w.say('context', 50)
  let atTriage = 0
  w.judge = () => { atTriage = w.reads; return 'proceed' }
  await w.cycle()
  expect([atTriage, w.reads]).toEqual([1, 2])
})
