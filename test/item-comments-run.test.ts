import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Artifact, Candidate, CatchUp, CodeHost, Comment, HolderSetting, InFlight, Tracker } from '../src/adapter.js'
import type { Gate } from '../src/budget.js'
import { claimMessage } from '../src/claiming.js'
import type { Thread } from '../src/comments.js'
import { type Declined, type DeferralState, fingerprint, type ItemRecord, loadDeferrals, noteVerdicts, prune } from '../src/deferred.js'
import type { WorkerInput } from '../src/execute.js'
import { type CycleDeps, type CycleReport, planCycle, runItem } from '../src/loop.js'
import type { Role } from '../src/role.js'
import { serve } from '../src/serve.js'
import type { ChangedFile, TreeProvider, WorkingTree } from '../src/worktree.js'
import type { triageBatch } from '../src/triage.js'
import { tempDir } from './tmp.js'

type TriageBatch = Awaited<ReturnType<typeof triageBatch>>

/** The state branch, in memory: what one cycle writes, the next one reads. */
const branch = vi.hoisted(() => ({ files: {} as Record<string, string>, writeFails: false }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  readState: async (_repo: string, path: string) =>
    branch.files[path] === undefined ? undefined : (JSON.parse(branch.files[path]) as unknown),
  writeState: async (_repo: string, path: string, value: unknown) => {
    if (branch.writeFails) throw new Error('HTTP 409')
    branch.files[path] = JSON.stringify(value)
    return true
  },
  appendRecord: async () => undefined,
}))
beforeEach(() => { Object.assign(branch, { files: {}, writeFails: false }) })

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
  said = 0
  reads = 0
  claims = 0
  workers: WorkerInput[] = []
  triaged: { ids: string[]; threads: ReadonlyMap<string, Thread> | undefined }[] = []
  /** What triage answers. A throw is a call that failed. */
  judge = (): 'proceed' | 'skip' => 'proceed'
  /** What a worker leaves changed. With nothing changed, its run hands the item back. */
  changed: ChangedFile[] = []
  publishFails = false
  /** Called as a clone fails, where one is to fail. */
  cloneFails: (() => void) | undefined
  /** Whether a person has taken the Igor's label off, which stops the run. */
  stopped = false
  /** Whether taking the Igor's label off works. */
  released = true
  /** Whether a conflict's resolution was just published. The base moves on, so the next run meets another. */
  resolved = false
  reports: CycleReport[] = []

  /** Edits the item. */
  edit(over: Partial<Candidate>, minutesAgo: number): void {
    this.item = { ...this.item, ...over, updatedAt: ago(minutesAgo) }
  }

  /** Moves the item's `updatedAt` and changes nothing else, so that the next cycle reads it. */
  touch(minutesAgo: number): void {
    this.item = { ...this.item, updatedAt: ago(minutesAgo) }
  }

  record(): ItemRecord | undefined {
    return (JSON.parse(branch.files['deferred.json'] ?? '{"items":{}}') as DeferralState).items[this.item.id]
  }

  say(body: string, minutesAgo: number, over: Partial<Comment> = {}, on = '7'): string {
    this.said += 1
    const link = `link-${this.said}`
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
      verifyClaim: async () => (this.stopped ? { status: 'stopped', fromHolder: true } : { status: 'held' }),
      commentsSince: async (c: Candidate, since: string) => {
        this.reads += 1
        if (this.readFails()) throw new Error('HTTP 502')
        return (this.comments[c.native] ?? []).filter((x) => !(Date.parse(x.at) < Date.parse(since)))
      },
      report: async (c: Candidate, body: string) => this.say(body, 0, { author: ME, bot: true }, c.native),
      release: async () => this.released, linkage: () => 'Closes #7',
    } as unknown as Tracker
    const codeHost = {
      name: 'github', produce: async (): Promise<Artifact> => {
        if (this.publishFails) throw new Error('HTTP 500')
        return { kind: 'pull-request', ref: '#9', url: 'u' }
      },
      catchUp: async () => {
        const outcome = this.resolved ? 'current' : 'conflict'
        this.resolved = false
        return { outcome } as CatchUp
      },
      resolve: async () => { this.resolved = true; return 'sha' },
    } as unknown as CodeHost
    const trees: TreeProvider = {
      name: 'fake',
      provision: async () => {
        if (this.cloneFails !== undefined) { this.cloneFails(); throw new Error('clone failed') }
        return {
          path: tempDir('igor-comments-'), outbox: tempDir('igor-comments-outbox-'), repo: 'o/r', changes: async () => this.changed,
          merge: async () => ({ conflicts: ['a.ts'], head: 'h', broughtIn: 'b', baseChanges: [] }), release: async () => {},
        } as unknown as WorkingTree
      },
    }
    return { tracker, codeHost, trees, destination: 'o/lore' }
  }

  triage = async (candidates: readonly Candidate[], threads?: ReadonlyMap<string, Thread>) => {
    this.triaged.push({ ids: candidates.map((c) => c.id), threads })
    const answer: TriageBatch = { results: [], failures: [], costUsd: 0, costUnreported: 0 }
    for (const candidate of candidates) {
      try {
        answer.results.push({ candidate, verdict: { outcome: this.judge(), stage: 'model', reason: 'judged' } })
      } catch (error) {
        answer.failures.push({ candidate, error: error as Error })
      }
    }
    return answer
  }

  /** One cycle of `igor serve`. */
  async cycle(as: Role = role): Promise<void> {
    await serve(this.deps(), as, ME, {
      gate: async () => ({ exhausted: () => false, seat: 's', reason: 'room' }) as Gate,
      loreFor: () => '', sleep: async () => {}, triageModel: 'unused', maxCycles: 1,
      triage: (candidates, _system, _model, _env, _run, threads) => this.triage(candidates, threads),
      onEvent: (e) => { if (e.kind === 'planned') this.reports.push(e.report) },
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
  w.publishFails = true
  await w.cycle()
  expect(w.record()!.handoff).toBe(w.comments['7']!.find((c) => c.body.includes('HTTP 500'))!.link)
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

/** An item the Igor handed back, that `reply` then answered, and that triage turned down because of the reply. */
async function turnedDown(reply = 'no'): Promise<World> {
  const w = new World()
  await w.cycle()
  w.say(reply, -1)
  w.touch(-1)
  w.judge = () => 'skip'
  await w.cycle()
  expect(w.triaged).toHaveLength(2)
  expect(w.record()!.declined!['backend']).toBeDefined()
  return w
}

describe('an item triage turned down on an answer', () => {
  // @scenario work-triage: A no is taken as a no
  it('is neither claimed nor posted on, and costs no further call while nothing more answers', async () => {
    const w = await turnedDown()
    const posted = w.comments['7']!.length
    expect(w.claims).toBe(1)
    w.touch(-2)
    await w.cycle()
    w.touch(-3)
    await w.cycle()
    expect([w.triaged.length, w.claims, w.comments['7']!.length]).toEqual([2, 1, posted])
    expect(w.reports.at(-1)!.skipped).toMatchObject([{ stage: 'deferred', reason: 'turned down on an answer, and no comment has answered since' }])
  })

  it('has recorded what the verdict covers', async () => {
    const w = await turnedDown()
    const { link, at } = w.comments['7']!.at(-1)!
    expect(w.record()!.declined!['backend']).toEqual({
      last: { link, at }, readAt: w.reports[1]!.readAt, at: expect.any(String) as string,
    })
  })

  // @scenario work-triage: Another role still weighs the answer
  it('is still judged by the role that handed it back, where another role’s triage turned it down', async () => {
    const w = new World()
    await w.cycle()
    w.say('yes', -1)
    w.touch(-1)
    w.judge = () => 'skip'
    await w.cycle({ ...role, name: 'frontend' })
    expect(Object.keys(w.record()!.declined!)).toEqual(['frontend'])
    w.touch(-2)
    await w.cycle()
    expect(w.triaged).toHaveLength(3)
    expect(w.triaged[2]!.threads!.get(w.item.id)!.answers).toMatchObject([{ body: 'yes' }])
    expect(Object.keys(w.record()!.declined!)).toEqual(['frontend', 'backend'])
  })

  it('is not caught up while the no stands', async () => {
    const w = await turnedDown()
    w.item = { ...w.item, inFlight: conflicted, updatedAt: ago(-3) }
    await w.cycle()
    expect(w.workers).toHaveLength(1)
  })

  it('stays deferred by its next no, though the handoff is by then too old to count', async () => {
    const w = await turnedDown()
    const record = w.record()!
    branch.files['deferred.json'] = JSON.stringify({ items: { [w.item.id]: { ...record, at: ago(31 * 24 * 60) } } })
    w.say('still not yet', -2)
    w.touch(-2)
    w.judge = () => { throw new Error('overloaded') }
    await w.cycle()
    w.judge = () => 'skip'
    w.touch(-3)
    await w.cycle()
    expect(w.triaged).toHaveLength(4)
    w.touch(-4)
    await w.cycle()
    expect(w.triaged).toHaveLength(4)
  })

  // @scenario work-triage: A forgotten no costs one call
  it('goes to triage once more where the verdict is lost, and nothing is posted', async () => {
    const w = await turnedDown()
    const posted = w.comments['7']!.length
    const { declined: _lost, ...handoff } = w.record()!
    branch.files['deferred.json'] = JSON.stringify({ items: { [w.item.id]: handoff } })
    w.touch(-2)
    await w.cycle()
    w.touch(-3)
    await w.cycle()
    expect([w.triaged.length, w.claims, w.comments['7']!.length]).toEqual([3, 1, posted])
  })

  // @scenario work-triage: A failed call turns nothing down
  it('keeps the answer standing where the call failed', async () => {
    const w = new World()
    await w.cycle()
    w.say('yes', -1)
    w.touch(-1)
    w.judge = () => { throw new Error('overloaded') }
    await w.cycle()
    expect(w.record()!.declined).toBeUndefined()
    w.judge = () => 'proceed'
    w.touch(-2)
    await w.cycle()
    expect(w.claims).toBe(2)
  })

  // @scenario work-triage: An item never deferred is turned down
  it('gets no record where it was never deferred', async () => {
    const w = new World()
    w.say('context', 50)
    w.judge = () => 'skip'
    await w.cycle()
    expect(w.triaged).toHaveLength(1)
    expect(branch.files['deferred.json']).toBeUndefined()
  })

  // @scenario work-triage: A preview defers nothing
  it('gets no record from a preview, which writes nothing at all', async () => {
    const w = new World()
    await w.cycle()
    w.say('no', -1)
    w.touch(-1)
    w.judge = () => 'skip'
    const [files, posted] = [{ ...branch.files }, w.comments['7']!.length]
    const report = await planCycle(w.deps(), role, {
      identity: ME, preview: true, triage: (candidates, _system, _model, _env, _run, threads) => w.triage(candidates, threads),
    })
    expect(report.verdicts).toMatchObject([{ outcome: 'skip' }])
    expect([branch.files, w.comments['7']!.length]).toEqual([files, posted])
  })

  // @scenario work-triage: Not yet, and later yes
  it('goes to triage again on a later reply', async () => {
    const w = await turnedDown('not yet')
    w.say('go ahead now', -2)
    w.touch(-2)
    await w.cycle()
    expect(w.triaged).toHaveLength(3)
  })

  // @scenario work-triage: A reply posted while triage judges
  it('goes to triage again on a reply posted while triage judged, even in the same second as the last one read', async () => {
    const w = new World()
    await w.cycle()
    w.say('no', -1)
    const { at } = w.comments['7']!.at(-1)!
    w.touch(-1)
    w.judge = () => { w.say('sorry, yes', 0, { at }); return 'skip' }
    await w.cycle()
    w.touch(-2)
    await w.cycle()
    expect(w.triaged).toHaveLength(3)
  })

  // @scenario work-triage: A person rewrites the item after a no
  it('does not go to triage again on an edit, whoever made it, and does on the next comment that answers', async () => {
    const w = await turnedDown()
    w.edit({ title: 'A clearer bug', body: 'It breaks on 1.2.', labels: ['ready'] }, -2)
    await w.cycle()
    expect(w.triaged).toHaveLength(2)
    expect(w.reports.at(-1)!.skippedDeferred).toBe(1)
    w.say('go ahead now', -3)
    w.touch(-3)
    await w.cycle()
    expect(w.triaged).toHaveLength(3)
  })

  // @scenario work-triage: Triage has already read the edit that answered
  it('stays deferred where triage turned it down on an edit, through that edit’s undoing and a later one', async () => {
    const w = new World()
    await w.cycle()
    w.edit({ body: 'It breaks on 1.2.' }, -1)
    w.judge = () => 'skip'
    await w.cycle()
    expect(w.triaged).toHaveLength(2)
    for (const [i, body] of ['It breaks.', 'It breaks on 1.3.'].entries()) {
      w.edit({ body }, -2 - i)
      await w.cycle()
    }
    expect(w.triaged).toHaveLength(2)
  })

  it('goes to triage again on the first comment of a thread that was empty', async () => {
    const w = new World()
    await w.cycle()
    w.comments['7'] = []
    w.edit({ body: 'It breaks on 1.2.' }, -1)
    w.judge = () => 'skip'
    await w.cycle()
    w.say('it matters to us', -2)
    w.touch(-2)
    await w.cycle()
    expect(w.triaged).toHaveLength(3)
  })

  it('compares times where the last comment triage read is gone, and counts none from its own second', async () => {
    const w = new World()
    await w.cycle()
    const at = ago(-1)
    w.say('said just before it', 0, { at })
    w.say('no', 0, { at })
    w.touch(-1)
    w.judge = () => 'skip'
    await w.cycle()
    w.comments['7']!.pop()
    w.touch(-2)
    await w.cycle()
    expect(w.triaged).toHaveLength(2)
    w.say('yes', -2)
    w.touch(-3)
    await w.cycle()
    expect(w.triaged).toHaveLength(3)
  })
})

describe('a role’s own claim', () => {
  // The clock stands still except where a test calls `later` or `next`, which move it five minutes on.
  // So the comments, claims and records of different steps have different times.
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }) })
  afterEach(() => { vi.useRealTimers() })
  const later = (): void => { vi.setSystemTime(Date.now() + 5 * 60_000) }
  /** Moves the item's `updatedAt` to now, and runs a cycle. */
  const next = async (w: World, over: Partial<Candidate> = {}): Promise<void> => {
    later()
    w.item = { ...w.item, ...over, updatedAt: ago(0) }
    await w.cycle()
  }
  /** A person hands the item over, its run opens a pull request, and the pull request conflicts. Returns the number of workers started for the conflict. */
  async function handedOverThenConflicts(w: World): Promise<number> {
    later()
    w.setBy = { self: false, by: 'adam', at: ago(0) }
    w.changed = [{ path: 'a.ts', content: 'x', kind: 'modified' }]
    await w.cycle()
    const before = w.workers.length
    w.setBy = undefined
    w.changed = []
    await next(w, { inFlight: conflicted })
    return w.workers.length - before
  }

  // @scenario work-triage: A hand-over ends the no
  it('ends a no with no write to the record', async () => {
    const w = await turnedDown()
    branch.writeFails = true
    expect(await handedOverThenConflicts(w)).toBe(1)
  })

  // @scenario work-triage: A hand-over nobody answered first
  it('ends a handoff that nothing answered', async () => {
    const w = new World()
    await w.cycle()
    expect(await handedOverThenConflicts(w)).toBe(1)
  })

  it('ends a handoff that an edit answered before it was undone', async () => {
    const w = new World()
    await w.cycle()
    w.judge = () => 'skip'
    await next(w, { labels: ['ready'] })
    await next(w, { labels: [] })
    expect(await handedOverThenConflicts(w)).toBe(1)
  })

  // @scenario work-triage: A claim made while triage judges
  it('ends a no that triage gives without having read the claim', async () => {
    const w = new World()
    await w.cycle()
    later()
    w.say('no', 0)
    w.judge = () => {
      later()
      w.say(claimMessage(role, ME), 0, { author: ME, bot: true })
      return 'skip'
    }
    await next(w)
    expect(w.record()!.declined!['backend']).toBeDefined()
    await next(w, { inFlight: conflicted })
    expect(w.workers).toHaveLength(2)
  })

  const OWN = { labels: ['igor:backend'], holders: ['igor:backend'] }

  // @scenario work-triage: A cycle judges an item that a run is working on
  it.each([['before', {}], ['after', OWN]] as const)(
    'outlasts a verdict given while its run works, by a cycle that read the item %s the label was on', async (when, over) => {
      const w = await turnedDown()
      const [record, calls, workers] = [w.record(), w.triaged.length, w.workers.length]
      later()
      w.say(claimMessage(role, ME), 0, { author: ME, bot: true })
      const claimed = ago(0)
      later()
      w.item = { ...w.item, ...over, updatedAt: when === 'after' ? ago(0) : claimed } as Candidate
      await w.cycle()
      expect(w.triaged).toHaveLength(calls + 1)
      expect(w.record()).toEqual(record)
      await next(w, { labels: [], holders: [], inFlight: conflicted })
      expect(w.workers).toHaveLength(workers + 1)
    },
  )

  it('leaves a later no in force once its run has ended', async () => {
    const w = await turnedDown()
    later()
    w.say(claimMessage(role, ME), 0, { author: ME, bot: true })
    later()
    w.say('no, drop it', 0)
    const calls = w.triaged.length
    await next(w)
    await next(w)
    await next(w)
    expect(w.triaged).toHaveLength(calls + 1)
  })

  // @scenario work-triage: An edit after a claim and an unanswered handoff
  it('leaves an edit able to reopen the item, where triage skips it and nothing had answered the handoff', async () => {
    const w = new World()
    await w.cycle()
    later()
    w.say(claimMessage(role, ME), 0, { author: ME, bot: true })
    w.judge = () => 'skip'
    later()
    await next(w)
    const calls = w.triaged.length
    expect(calls).toBe(2)
    await next(w, { body: 'It breaks on 1.2.' })
    expect(w.triaged).toHaveLength(calls + 1)
  })

  // @scenario work-triage: A stopped run's claim ends nothing
  it('ends nothing where its run was stopped, and failed before it had checked for a stop', async () => {
    const w = new World()
    await w.cycle()
    later()
    w.setBy = { self: false, by: 'adam', at: ago(0) }
    w.cloneFails = () => { w.stopped = true; w.setBy = undefined }
    await w.cycle()
    w.cloneFails = undefined
    w.stopped = false
    vi.setSystemTime(Date.now() + role.cooldownMinutes * 60_000)
    await next(w)
    expect([w.workers.length, w.reports.at(-1)!.skippedDeferred]).toEqual([1, 1])
  })

  // @scenario work-triage: A label the run could not take off
  it.each([['directed', true], ['chosen by triage', false]])(
    'does not end the handoff of a run whose label could not be taken off (%s)', async (_how, directed) => {
      const w = new World()
      if (directed) w.setBy = { self: false, by: 'adam', at: ago(80) }
      w.released = false
      await w.cycle()
      w.setBy = undefined
      await next(w, OWN)
      await next(w, { labels: [], holders: [] })
      expect(w.workers).toHaveLength(1)
    },
  )

  // An update of a pull request leaves a person's label on. The label is older than the handoff, so it
  // must not count as a new hand-over.
  it('is not needed again where an update of a labelled item’s pull request was handed back', async () => {
    const w = new World()
    w.item = { ...w.item, ...OWN, inFlight: conflicted }
    w.setBy = { self: false, by: 'adam', at: ago(80) }
    await w.cycle()
    await next(w)
    await next(w)
    expect(w.workers).toHaveLength(1)
  })

  // @scenario work-triage: A later handoff still holds the item
  it('does not end the handoff its own run makes', async () => {
    const w = await turnedDown()
    later()
    w.setBy = { self: false, by: 'adam', at: ago(0) }
    await w.cycle()
    expect(w.workers).toHaveLength(2)
    w.setBy = undefined
    w.judge = () => 'proceed'
    await next(w)
    await next(w)
    expect([w.workers.length, w.triaged.length]).toEqual([2, 2])
  })

  // @scenario work-triage: Another role's claim leaves the no standing
  it.each([['no', turnedDown], ['handoff', async () => { const w = new World(); await w.cycle(); return w }]])(
    'leaves another role’s %s standing', async (_what, held) => {
      const w = await held()
      const calls = w.triaged.length
      later()
      w.say(claimMessage({ ...role, name: 'frontend' }, 'igor-frontend'), 0, { author: 'igor-frontend', bot: true })
      await next(w)
      expect(w.reports.at(-1)!.skippedDeferred).toBe(1)
      expect(w.triaged).toHaveLength(calls)
    },
  )
})

describe('a hand-over of a deferred item whose pull request conflicts', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }) })
  afterEach(() => { vi.useRealTimers() })
  const OWN = { labels: ['igor:backend'], holders: ['igor:backend'], inFlight: conflicted }

  // @scenario work-triage: A label after a handoff gets the pull request updated
  it('made after a handoff gets the pull request updated', async () => {
    const w = new World()
    await w.cycle()
    vi.setSystemTime(Date.now() + 5 * 60_000)
    w.setBy = { self: false, by: 'adam', at: ago(0) }
    w.item = { ...w.item, ...OWN, updatedAt: ago(0) }
    await w.cycle()
    expect(w.workers).toHaveLength(2)
  })

  // @scenario work-triage: A label after a no gets the pull request updated
  it.each([['after', 1], ['before', 0]] as const)('made %s the no gets the pull request %i update', async (when, updates) => {
    const w = await turnedDown()
    vi.setSystemTime(Date.now() + 5 * 60_000)
    w.setBy = { self: false, by: 'adam', at: when === 'after' ? ago(0) : ago(600) }
    w.item = { ...w.item, ...OWN, updatedAt: ago(0) }
    const before = w.workers.length
    await w.cycle()
    expect(w.workers).toHaveLength(before + updates)
  })
})

describe('the record of what triage turned down', () => {
  const { item } = new World()
  const days = (n: number): string => ago(n * 24 * 60)
  const verdict = (at: string): Declined => ({ readAt: at, at })
  const handoff = (at: string) => ({ fingerprint: 'f', at, reason: 'r' })
  const store = (items: DeferralState['items']): void => { branch.files['deferred.json'] = JSON.stringify({ items }) }
  const items = (): DeferralState['items'] => (JSON.parse(branch.files['deferred.json']!) as DeferralState).items

  // @scenario work-triage: A no lasts as long as a handoff
  it('ages from the handoff or the newest verdict, whichever is later', () => {
    const kept = (record: ItemRecord): boolean => item.id in prune({ items: { [item.id]: record } }).items
    expect(kept(handoff(days(31)))).toBe(false)
    expect(kept({ ...handoff(days(31)), declined: { backend: verdict(days(29)), frontend: verdict(days(40)) } })).toBe(true)
    expect(kept({ ...handoff(days(1)), declined: { backend: verdict(days(31)) } })).toBe(true)
    expect(kept({ declined: { backend: verdict(days(29)) } })).toBe(true)
    expect(kept({ declined: { backend: verdict(days(31)) } })).toBe(false)
  })

  it('is no handoff: a run on an item with only a verdict marks none of its comments', async () => {
    const w = new World()
    w.say('context', 50)
    store({ [w.item.id]: { declined: { frontend: verdict(ago(40)) } } })
    await w.cycle()
    expect(w.workers).toHaveLength(1)
    expect(w.triaged[0]!.threads!.get(w.item.id)).toMatchObject({ answers: [] })
    expect(w.workers[0]!.prompt).toMatch(/link="link-1">\ncontext\n/)
  })

  it('takes no verdict on an item handed back again meanwhile, and holds only the verdict where there is no other record', async () => {
    const [older, newer] = [handoff(days(2)), handoff(days(1))]
    store({ [item.id]: newer })
    await noteVerdicts('o/lore', 'backend', [{ candidate: item, record: older, declined: verdict(ago(0)) }])
    expect(items()).toEqual({ [item.id]: newer })
    store({})
    const only = verdict(ago(0))
    await noteVerdicts('o/lore', 'backend', [{ candidate: item, record: undefined, declined: only }])
    expect(items()).toEqual({ [item.id]: { declined: { backend: only } } })
  })

  it('stores one role’s verdict beside another’s, in place of its own earlier one', async () => {
    const [handed, theirs] = [handoff(days(1)), verdict(ago(5))]
    const record = { ...handed, declined: { backend: verdict(ago(5)), frontend: theirs } }
    store({ [item.id]: record })
    const now = verdict(ago(0))
    await noteVerdicts('o/lore', 'backend', [{ candidate: item, record, declined: now }])
    expect(items()).toEqual({ [item.id]: { ...handed, declined: { backend: now, frontend: theirs } } })
  })

  it('costs one read of the comments for a pull request it holds, however old the last comment triage read is', async () => {
    const w = new World()
    w.item = { ...w.item, inFlight: conflicted }
    const link = w.say('no', 4000)
    const { at } = w.comments['7']![0]!
    store({ [w.item.id]: { declined: { backend: { ...verdict(ago(3000)), last: { link, at } } } } })
    await w.cycle()
    expect([w.reads, w.workers.length]).toEqual([1, 0])
  })

  it('leaves nothing behind in memory where the state branch had no file', async () => {
    await noteVerdicts('o/lore', 'backend', [{ candidate: item, record: undefined, declined: verdict(ago(0)) }])
    branch.files = {}
    expect(await loadDeferrals('o/lore')).toEqual({ items: {} })
  })

  it('names a failed save in the cycle’s report', async () => {
    const w = new World()
    await w.cycle()
    w.say('no', -1)
    w.touch(-1)
    w.judge = () => 'skip'
    branch.writeFails = true
    await w.cycle()
    expect(w.reports.at(-1)!.failures).toContain('could not record what triage turned down: HTTP 409')
  })
})

describe('the limit on how many items one cycle triages', () => {
  /** Plans one cycle, with a limit of two, over `count` items, of which `deferred` have a record. */
  async function plan(count: number, deferred: readonly number[], w = new World()): Promise<CycleReport> {
    const items = Array.from({ length: count }, (_, i) => ({ ...w.item, id: `github:o/r#${i + 1}`, native: String(i + 1) }))
    const records = deferred.map((n) => [items[n - 1]!.id, { fingerprint: fingerprint(items[n - 1]!), at: ago(200), reason: 'r' }])
    branch.files['deferred.json'] = JSON.stringify({ items: Object.fromEntries(records) as DeferralState['items'] })
    const deps = w.deps()
    deps.tracker.search = async () => items
    return planCycle(deps, role, { identity: ME, preview: true, limit: 2, triage: (candidates) => w.triage(candidates) })
  }
  const numbers = (candidates: readonly Candidate[]): string[] => candidates.map((c) => c.native)

  it('counts no item still deferred, however many there are, and leaves the rest for a later cycle', async () => {
    const report = await plan(8, [1, 2, 3, 5])
    expect(numbers(report.verdicts.map((v) => v.candidate))).toEqual(['4', '6'])
    expect(numbers(report.skipped.map((s) => s.candidate))).toEqual(['1', '2', '3', '5'])
    expect(numbers(report.untriaged.map((u) => u.candidate))).toEqual(['7', '8'])
  })

  it('makes no further request once a read of comments fails', async () => {
    const w = new World()
    w.readFails = () => w.reads > 3
    const report = await plan(8, [1, 2, 3], w)
    expect(w.reads).toBe(4)
    expect(report.verdicts).toEqual([])
    expect(report.skippedUnreadable).toBe(5)
  })
})
