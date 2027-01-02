import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, Tracker } from '../src/adapter.js'
import type { Seat, SeatUsage } from '../src/budget.js'
import type { Config } from '../src/config.js'
import type { RunOptions } from '../src/loop.js'
import type { Role } from '../src/role.js'
import { blobSha, type ChangedFile, type MergeState, type TreeProvider } from '../src/worktree.js'
import { CONDITION_DEFAULTS } from '../src/conditions.js'
import { shouldDefer } from '../src/deferred.js'
import { TestClock } from './clock.js'
import { tempDir } from './tmp.js'

/** What a condition's stop does to a run already under way, from the log to the item and the host. */

const MINUTE = 60_000
const ROLE = 'role:web:commands'
const SEAT = 'seat:fleet:credential'

type Row = Record<string, unknown>
const state = vi.hoisted(() => ({ rows: [] as Row[], now: (): number => 0, unread: false, reads: [] as number[], slowly: async (): Promise<void> => {} }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  readState: async () => undefined,
  writeState: async () => true,
  appendRecord: async (_repo: string, path: string, record: Row) => {
    if (path !== 'executions.ndjson') return
    state.rows.push({ at: new Date(state.now()).toISOString(), id: `row-${state.rows.length}`, ...record })
  },
  readLog: async (_repo: string, path: string) => {
    if (path !== 'executions.ndjson') return ''
    state.reads.push(state.now())
    await state.slowly()
    if (state.unread) throw new Error('HTTP 502')
    return state.rows.map((r) => JSON.stringify(r)).join('\n')
  },
  clockOffset: async () => 0,
}))
vi.mock('../src/budget.js', async (actual) => ({
  ...(await actual<typeof import('../src/budget.js')>()),
  readAllSeats: async (list: readonly Seat[]): Promise<SeatUsage[]> =>
    list.map((seat) => ({
      seat, usage: { session: { percentUsed: 1 }, week: { percentUsed: 1 }, perModel: [] }, fingerprint: 'A',
    })),
  seatCredential: async () => 'A',
}))
/** The writes GitHub got that anybody can see, and a hook a test sets, called at each of them. */
const github = vi.hoisted(() => ({ writes: [] as string[], onWrite: (_what: string): void => {}, branches: new Map<string, number>(), shas: new Map<string, string>(), dated: true, bodies: [] as string[], heads: [] as string[], closed: 0, pushes: 0 }))
vi.mock('../src/gh.js', async (load) => {
  const actual = await load<typeof import('../src/gh.js')>()
  return {
  ...actual,
  ghDated: async (args: readonly string[]) => {
    const ref = `refs/${decodeURIComponent(args[1]!.split('/commits/')[1]!)}`
    return { body: { sha: github.shas.get(ref), commit: { committer: { date: new Date(github.branches.get(ref)!).toISOString() } } }, ...(github.dated ? { date: state.now() } : {}) }
  },
  gh: async (args: readonly string[], input?: string) => {
    const path = args[1] ?? ''
    if (path.endsWith('git/refs')) {
      const { ref } = JSON.parse(input!) as { ref: string }
      if (github.branches.has(ref)) throw new actual.GhError('gh api failed: gh: Reference already exists (HTTP 422)', 422)
      github.branches.set(ref, state.now())
      github.shas.set(ref, `sha-${++github.pushes}`)
    }
    if (path.endsWith('/pulls')) {
      github.bodies.push(input!)
      github.heads.push(github.shas.get(`refs/heads/${(JSON.parse(input!) as { head: string }).head}`)!)
    }
    if (path.includes('/pulls?')) {
      const head = new URLSearchParams(path.split('?')[1]).get('head')
      return github.bodies
        .map((b, i) => ({ from: (JSON.parse(b) as { head: string }).head, state: i < github.closed ? 'closed' : 'open', head: { sha: github.heads[i] } }))
        .filter((pr) => `o:${pr.from}` === head)
    }
    const seen = ['git/refs', 'requested_reviewers', 'merges', 'pulls'].find((name) => path.includes(name))
    if (seen !== undefined && args.includes('--method')) {
      github.writes.push(seen)
      github.onWrite(seen)
    }
    if (path.endsWith('/merges')) return null
    return { sha: 'sha', number: 9, html_url: 'https://github.com/o/r/pull/9', default_branch: 'main' }
  },
}})
const { GitHubCodeHost } = await import('../src/github-adapter.js')
const { catchUpItem, runItem } = await import('../src/loop.js')
const { NO_PROBE, working } = await import('../src/probe.js')
const { wire } = await import('../src/wiring.js')

let clock: TestClock
beforeEach(() => {
  clock = new TestClock(Date.UTC(2030, 0, 2, 12))
  Object.assign(state, { rows: [], reads: [], now: clock.now, unread: false, slowly: async () => {} })
  Object.assign(github, { writes: [], onWrite: () => {}, branches: new Map(), shas: new Map(), dated: true, bodies: [], heads: [], closed: 0, pushes: 0 })
})

const draftRole = {
  name: 'web', seat: 'pool:eng', sources: [], lane: {}, instructions: [], reviewers: ['bob'],
  allow: ['comment', 'draft-pr'], commands: [], settleSeconds: 0, cooldownMinutes: 60, pollMinutes: 10,
} as unknown as Role
const config = {
  destination: '/nowhere', experts: [],
  budget: { seats: [{ id: 'fleet', reserve: 0 }], pools: [{ id: 'eng', seats: ['fleet'] }] },
  conditions: CONDITION_DEFAULTS,
} as unknown as Config
const item = {
  id: 'github:o/r#1', tracker: 'github', repo: 'o/r', native: '1', url: 'u1', title: 'A bug', body: '',
  author: 'alice', state: 'open', labels: [], assignees: [], holders: [], paths: [],
  createdAt: '2030-01-01T00:00:00Z', updatedAt: '2030-01-01T00:00:00Z', ageDays: 1, idleDays: 1,
} as unknown as Candidate
const edited = { kind: 'modified', path: 'a.ts', content: 'fixed\n' } as unknown as ChangedFile

/** Three runs of other Igors that met the condition, which stops its scope from the time they carry. */
function opens(key = ROLE, minutesAgo = 0): void {
  for (const n of [3, 2, 1]) {
    state.rows.push({
      id: `${key}-${n}`, at: new Date(clock.now() - minutesAgo * MINUTE).toISOString(), item: `github:o/r#9${n}`,
      role: key === ROLE ? 'web' : 'docs', seat: 'fleet', cures: [key], ...(key === SEAT ? { tokenFingerprint: 'A' } : {}),
    })
  }
}

interface Options {
  /** The keys of the conditions the item is taken to probe. None where it is no probe. */
  probes?: string[]
  /** What happens while the worker runs. Its signal aborts where something ends the run. */
  during?: (signal: AbortSignal) => Promise<void>
  /** Called once the item is claimed. */
  claimed?: () => void
  changes?: () => Promise<ChangedFile[]>
  /** Makes the run a catch-up, whose merge of the base into the pull request came to this. */
  merge?: MergeState
  verdict?: () => 'held' | 'stopped' | 'lost'
  release?: () => void
  /** Where true, the role opens its pull requests ready for review. */
  ready?: true
  /** What the worker leaves in its outbox as `reverts.json`. */
  reverts?: string
}
/** Works the item in one Igor, put together as `igor run` and `igor serve` do it. */
async function work(options: Options = {}) {
  const role: Role = options.ready === true ? { ...draftRole, allow: ['comment', 'pr'] } : draftRole
  const said: string[] = []
  const warned: string[] = []
  let released = 0
  let started = false
  const tracker = {
    name: 'github', nativeHolderField: true, holderField: { holds: 'list', distinctFromAssignee: true },
    holder: 'igor:web', holderSetBy: async () => undefined, commentsSince: async () => [],
    claim: async () => {
      options.claimed?.()
      return true
    },
    verifyClaim: async () => ({ status: options.verdict?.() ?? 'held', by: 'carol' }),
    report: async (_: Candidate, text: string) => void said.push(text),
    release: async () => {
      options.release?.()
      released++
      return true
    },
    linkage: () => 'Closes #1',
  } as unknown as Tracker
  const { merge } = options
  const trees: TreeProvider = {
    name: 'fake',
    provision: async () => ({
      path: tempDir('igor-ended-'), outbox: tempDir('igor-ended-outbox-'), repo: 'o/r',
      changes: options.changes ?? (async () => [edited]), release: async () => {},
      ...(merge === undefined ? {} : { merge: async () => merge }),
    }),
  }
  const out = { say: () => {}, warn: (line: string) => void warned.push(line) }
  const w = await wire(config, role, 'o/state', out, { root: tempDir('igor-ended-sweep-') }, clock)
  const taken = options.probes === undefined ? NO_PROBE : (await w.take(options.probes, item.id))!
  const codeHost = new GitHubCodeHost({}, clock)
  const how: RunOptions = {
    watch: w.watchFor(item.id, 'fleet'), seat: 'fleet', checkpointMs: 0,
    worker: async ({ signal, onEvent, outbox }) => {
      started = true
      if (options.reverts !== undefined) writeFileSync(join(outbox!, 'reverts.json'), options.reverts)
      onEvent?.({ type: 'assistant' })
      await options.during?.(signal!)
      if (signal!.aborted) throw new Error('worker was stopped')
      return { result: 'Fixed it.', total_cost_usd: 0.25 }
    },
  }
  const run = await working(taken, () => {
    if (merge === undefined) return runItem({ tracker, codeHost, trees }, item, role, 'igor-bot', how)
    const inFlight = { ref: '#5', url: 'https://github.com/o/r/pull/5', branch: 'igor/web/1-a-bug', base: 'main' }
    const ask = codeHost.catchUp.bind(codeHost)
    let asked = false
    // The host first reports the conflict, and is asked again once a resolution is up.
    codeHost.catchUp = async (request) => {
      if (asked) return ask(request)
      asked = true
      return { outcome: 'conflict' }
    }
    return catchUpItem({ tracker, codeHost, trees }, { ...item, inFlight } as unknown as Candidate, role, 'igor-bot', how)
  })
  if (run.execution) await w.record(item, run.execution, 'fleet')
  return { run, said, warned, started, released, gate: await w.gate().catch(() => undefined) }
}
/** Lets the worker go on for this long, or until it is stopped. */
const lasting = (minutes: number) => (signal: AbortSignal) => clock.sleep(minutes * MINUTE, signal)
const runRow = () => state.rows.find((r) => r['item'] === item.id && r['kind'] === undefined)
const voided = () => state.rows.filter((r) => r['void'] === true).map((r) => r['probe'])
const probe = () => state.rows.find((r) => r['kind'] === 'probe' && r['void'] !== true)

describe('a run under way when a condition stops its scope', () => {
  // @scenario stuck-conditions: A run under way when its role stops ends as a handoff
  // @scenario stuck-conditions: A stop is read within a keepalive interval
  it.each([ROLE, SEAT])('ends within five minutes of the stop of %s, handed off, with nothing published', async (key) => {
    let stopped = 0
    let ended = 0
    const { run, said, released } = await clock.until(work({
      during: async (signal) => {
        await clock.sleep(7 * MINUTE)
        opens(key)
        stopped = clock.now()
        await lasting(300)(signal)
        ended = clock.now()
      },
    }))
    expect(ended - stopped).toBeLessThanOrEqual(5 * MINUTE)
    expect(github.writes).toEqual([])
    expect(run).toMatchObject({ outcome: 'handed-off', handoff: 'stopped' })
    expect(said.at(-1)).toContain(key)
    expect(said.at(-1)).toContain('It comes back to this without a reply')
    expect(released).toBe(1)
    expect(shouldDefer(run.outcome, run.handoff, run.cures)).toBe(false)
    expect(runRow()).toMatchObject({ outcome: 'refused', stopped: true, usage: { assistantTurns: 1 } })
  })

  it('records what the worker cost where it had finished', async () => {
    const { run } = await clock.until(work({ during: async () => opens() }))
    expect(run.handoff).toBe('stopped')
    expect(runRow()).toMatchObject({ stopped: true, costUsd: 0.25 })
  })

  it('ends though its working tree can no longer be read', async () => {
    const { run } = await clock.until(work({
      changes: async () => {
        throw new Error('the tree is gone')
      },
      during: async (signal) => {
        opens()
        await lasting(300)(signal)
      },
    }))
    expect(run).toMatchObject({ handoff: 'stopped', execution: { stopped: true, changed: [] } })
  })

  // @scenario stuck-conditions: A probe item's run goes on through the stop
  it("goes on where it is that condition's own probe item", async () => {
    opens(ROLE, 20)
    const { run } = await clock.until(work({ probes: [ROLE], during: lasting(60) }))
    expect(run.outcome).toBe('produced')
    expect(github.writes).toEqual(['git/refs', 'pulls', 'requested_reviewers'])
    expect(runRow()).toMatchObject({ probes: [probe()!['id']] })
    expect(runRow()!['stopped']).toBeUndefined()
  })

  // @scenario stuck-conditions: A row whose keepalives all fail lapses while its run goes on
  // The run goes on until its Igor reads the void row, and then ends as stopped.
  it('ends once another Igor has ended its probe row as stale', async () => {
    opens(ROLE, 20)
    const { run } = await clock.until(work({
      probes: [ROLE],
      during: async (signal) => {
        await clock.sleep(12 * MINUTE)
        expect(signal.aborted).toBe(false)
        state.rows.push({
          id: 'v', at: new Date(clock.now()).toISOString(), kind: 'probe', void: true, key: ROLE, probe: probe()!['id'],
        })
        await lasting(300)(signal)
      },
    }))
    expect(run.handoff).toBe('stopped')
    expect(runRow()).toMatchObject({ stopped: true, probes: [probe()!['id']] })
  })

  // @scenario stuck-conditions: Another condition's probe item ended by a stop settles nothing
  it("ends where it is another condition's probe item, whose probe is then due again", async () => {
    opens(ROLE, 20)
    const { run } = await clock.until(work({
      probes: [ROLE],
      during: async (signal) => {
        opens(SEAT)
        await lasting(300)(signal)
      },
    }))
    expect(run.handoff).toBe('stopped')
    expect(runRow()).toMatchObject({ stopped: true, probes: [probe()!['id']] })
    // Once the seat takes items again, the role's condition waits only for another probe item.
    state.rows = state.rows.filter((r) => !String(r['id']).startsWith(SEAT))
    const w = await wire(config, draftRole, 'o/state', undefined, { root: tempDir('igor-ended-sweep-') }, clock)
    expect((await w.gate('github:o/r#2')).probes).toEqual([ROLE])
    await clock.until(w.settleProbes())
    expect(state.rows.filter((r) => r['kind'] === 'judgement')).toEqual([])
  })

  // @scenario stuck-conditions: A condition that takes no probe ends no run
  it("goes on through a condition on the App's credential, which no probe clears", async () => {
    const met = { kind: 'check', key: 'app:web:credential', role: 'web', met: true, discriminator: 'k' }
    const { run } = await clock.until(work({
      during: async (signal) => {
        state.rows.push({ id: 'app', at: new Date(clock.now()).toISOString(), ...met })
        await lasting(20)(signal)
      },
    }))
    expect(run.outcome).toBe('produced')
  })

  it.each(['role:docs:commands', 'seat:spare:credential'])('goes on through a condition on %s', async (key) => {
    const { run } = await clock.until(work({
      during: async (signal) => {
        opens()
        for (const r of state.rows) Object.assign(r, { role: 'docs', seat: 'spare', cures: [key], tokenFingerprint: 'A' })
        await lasting(20)(signal)
      },
    }))
    expect(run.outcome).toBe('produced')
  })

  // @scenario stuck-conditions: A failed periodic read leaves the run going
  it('goes on where the log cannot be read, and reads it again within five minutes', async () => {
    const { run, warned } = await clock.until(work({
      during: async (signal) => {
        state.unread = true
        state.reads = []
        await lasting(11)(signal)
        expect(signal.aborted).toBe(false)
        state.unread = false
      },
    }))
    expect(state.reads[1]! - state.reads[0]!).toBeLessThanOrEqual(5 * MINUTE)
    expect(warned.join('\n')).toContain('HTTP 502')
    expect(run.outcome).toBe('produced')
  })

  it('stops watching the log once the worker is done', async () => {
    const { run } = await clock.until(work())
    expect(run.outcome).toBe('produced')
    const reads = state.reads.length
    await clock.pass(20 * MINUTE)
    expect(state.reads).toHaveLength(reads)
  })

  it('is not ended by a read that answers after its worker is done', async () => {
    let answer = () => {}
    const { run } = await clock.until(work({
      during: async () => {
        state.slowly = () => new Promise((resolve) => (answer = resolve))
        await clock.sleep(6 * MINUTE)
      },
      changes: async () => {
        opens()
        state.slowly = async () => {}
        answer()
        for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve))
        return []
      },
    }))
    expect(run).toMatchObject({ outcome: 'handed-off', handoff: 'nothing-to-do' })
  })

  it('ends the same way where its claim cannot be read just then', async () => {
    let fails = true
    const { run } = await clock.until(work({
      verdict: () => {
        if (fails && state.rows.length > 0) {
          fails = false
          throw new Error('HTTP 502')
        }
        return 'held'
      },
      during: async (signal) => {
        opens()
        await lasting(300)(signal)
      },
    }))
    expect(fails).toBe(false)
    expect(run).toMatchObject({ handoff: 'stopped', execution: { stopped: true } })
  })

  it('is silent on an item it knew was lost, though its claim can then not be read', async () => {
    let reads = 0
    const { run, said } = await clock.until(work({
      verdict: () => {
        if (!state.rows.some((r) => r['cures'] !== undefined)) return 'held'
        if (++reads > 1) throw new Error('HTTP 502')
        return 'lost'
      },
      during: async (signal) => {
        opens()
        await lasting(300)(signal)
      },
    }))
    expect(run.outcome).toBe('lost')
    expect(said.join('\n')).not.toContain('It comes back to this')
  })

  it("still gives a person's stop its receipt", async () => {
    let stop = false
    const { run, said } = await clock.until(work({
      verdict: () => (stop ? 'stopped' : 'held'),
      during: async (signal) => {
        opens()
        await lasting(300)(signal)
        stop = true
      },
    }))
    expect(run).toMatchObject({ outcome: 'stopped', execution: { stopped: true } })
    expect(said.join('\n')).not.toContain(ROLE)
  })
})

describe('an item whose worker has not started when the stop is read', () => {
  // @scenario stuck-conditions: An item whose worker has not started has no run under way
  it('gets no worker and no run row, and is handed off with its probe row voided', async () => {
    opens(ROLE, 20)
    const { run, said, started, released } = await clock.until(work({ probes: [ROLE], claimed: () => opens(SEAT) }))
    expect(started).toBe(false)
    expect(run).toMatchObject({ outcome: 'handed-off', handoff: 'stopped', costUsd: 0 })
    expect(run.execution).toBeUndefined()
    expect(runRow()).toBeUndefined()
    expect(voided()).toEqual([probe()!['id']])
    expect(said.at(-1)).toContain('the work never started')
    expect(released).toBe(1)
  })

  it('works the item all the same where the log cannot be read then', async () => {
    const { started, run } = await clock.until(work({
      claimed: () => {
        state.unread = true
      },
      during: async () => {
        state.unread = false
      },
    }))
    expect(started).toBe(true)
    expect(run.outcome).toBe('produced')
  })
})

describe('the read just before each write that publishes', () => {
  /** Opens the condition as GitHub gets this write, so the read before the next one shows it. */
  const stopAt = (what: string) => {
    github.onWrite = (made) => {
      if (made === what) opens()
    }
  }

  /**
   * Leaves a minute between the next push and its pull request, by slowing the read of the execution
   * log that a process makes between the two.
   */
  const slowToOpen = () => {
    github.onWrite = (made) => {
      if (made !== 'git/refs') return
      github.onWrite = () => {}
      state.slowly = async () => {
        state.slowly = async () => {}
        await clock.sleep(MINUTE)
      }
    }
  }

  // @scenario stuck-conditions: A stop that lands before the push stops the push
  it('keeps back the push of a run whose worker finished before the stop', async () => {
    const { run, said } = await clock.until(work({ during: async () => opens() }))
    expect(github.writes).toEqual([])
    expect(run.handoff).toBe('stopped')
    expect(said.at(-1)).toContain('never published')
  })

  it('publishes nothing where the claim cannot be read, though no condition has stopped the run', async () => {
    let done = false
    const { run } = await clock.until(work({
      verdict: () => {
        if (done) throw new Error('HTTP 502')
        return 'held'
      },
      during: async () => {
        done = true
      },
    }))
    expect(github.writes).toEqual([])
    expect(run).toMatchObject({ outcome: 'handed-off', handoff: 'failure' })
  })

  it('records a run that published as one that did, though its claim could not then be given back', async () => {
    const { run } = await clock.until(work({
      release: () => {
        throw new Error('HTTP 503')
      },
    }))
    expect(run.execution).toMatchObject({ outcome: 'produced', costUsd: 0.25 })
  })

  // @scenario stuck-conditions: A write made before the stop is read stays made
  it('keeps back the pull request, and hands off with a link to the branch already pushed', async () => {
    stopAt('git/refs')
    const { run, said } = await clock.until(work())
    expect(github.writes).toEqual(['git/refs'])
    expect(said.at(-1)).toContain('https://github.com/o/r/tree/igor/web/1-a-bug')
    expect(said.at(-1)).toContain('pushed the branch')
    expect(run.execution).toMatchObject({ stopped: true, artifact: { kind: 'branch' } })
  })

  it('publishes on the next run under a second name, leaving the branch the ended run pushed', async () => {
    stopAt('git/refs')
    await clock.until(work())
    Object.assign(state, { rows: [] })
    github.onWrite = () => {}
    const pushed = clock.now()
    const { run } = await clock.until(work())
    expect(run.outcome).toBe('produced')
    // It waited until the branch was 2 minutes old, in case another process had pushed it and was
    // about to open its pull request.
    expect(clock.now() - pushed).toBe(2 * MINUTE)
    expect([...github.branches.keys()]).toEqual(['refs/heads/igor/web/1-a-bug', 'refs/heads/igor/web/1-a-bug-2'])
    expect(JSON.parse(github.bodies[0]!)).toMatchObject({ head: 'igor/web/1-a-bug-2' })
  })

  it('opens no second pull request where another process of the role has one open for the item', async () => {
    await clock.until(work())
    const { run } = await clock.until(work())
    expect(run).toMatchObject({ outcome: 'handed-off', handoff: 'failure' })
    expect(github.bodies).toHaveLength(1)
  })

  it('publishes at once under a second name where the pull request from the first was closed', async () => {
    await clock.until(work())
    github.closed = 1
    const closed = clock.now()
    const { run } = await clock.until(work())
    expect(run.outcome).toBe('produced')
    expect(github.bodies).toHaveLength(2)
    expect(clock.now()).toBe(closed)
  })

  it('opens no second pull request where one from an earlier branch of the same name was closed', async () => {
    await clock.until(work())
    github.closed = 1
    github.branches.clear()
    slowToOpen()
    await clock.until(Promise.all([work({ during: lasting(5) }), work({ during: lasting(5.5) })]))
    expect(github.bodies).toHaveLength(2)
  })

  it.each([
    ['stopped', 'publishes nothing', 0],
    ['lost', 'opens only a draft and asks no reviewer', 1],
  ] as const)('where the claim is %s while it waits on a branch another process may have pushed, %s', async (status, _, opened) => {
    stopAt('git/refs')
    await clock.until(work())
    Object.assign(state, { rows: [] })
    Object.assign(github, { writes: [], onWrite: () => {} })
    const pushed = clock.now()
    const { run } = await clock.until(work({ ready: true, verdict: () => (clock.now() > pushed + MINUTE ? status : 'held') }))
    expect(run.execution).toMatchObject({ outcome: 'refused' })
    expect(github.bodies.map((b) => (JSON.parse(b) as { draft: boolean }).draft)).toEqual(Array(opened).fill(true))
    expect(github.writes).not.toContain('requested_reviewers')
  })

  it.each([
    ['', true],
    [', though GitHub dates no answer', false],
  ])('opens no second pull request where the other process has pushed its branch and opens its own a moment later%s', async (_, dated) => {
    github.dated = dated
    slowToOpen()
    const runs = await clock.until(Promise.all([work({ during: lasting(5) }), work({ during: lasting(5.5) })]))
    expect(runs.map((r) => r.run.outcome).sort()).toEqual(['handed-off', 'produced'])
    expect(github.bodies).toHaveLength(1)
  })

  it('says a branch with no pull request is that, to whoever took the item meanwhile', async () => {
    let lost = false
    github.onWrite = () => {
      opens()
      lost = true
    }
    const { run, said } = await clock.until(work({ verdict: () => (lost ? 'lost' : 'held') }))
    expect(run.outcome).toBe('lost')
    expect(said.at(-1)).toContain('https://github.com/o/r/tree/igor/web/1-a-bug, a branch with no pull request')
    expect(said.at(-1)).not.toContain('draft')
  })

  it('keeps back the review request, and hands off with the pull request', async () => {
    stopAt('pulls')
    const { said } = await clock.until(work())
    expect(github.writes).toEqual(['git/refs', 'pulls'])
    expect(said.at(-1)).toContain('https://github.com/o/r/pull/9')
    expect(said.at(-1)).toContain('What it published stands')
    expect(said.at(-1)).toContain('the rest is still to do')
  })

  // @scenario stuck-conditions: A failed read before a write ends the run as a handoff
  // @scenario stuck-conditions: The handoff of a run a stop ends waits on no read
  it.each([undefined, [ROLE]])('ends the run where the log cannot be read, as the probe of %s', async (probes) => {
    if (probes !== undefined) opens(ROLE, 20)
    const { run, said, released } = await clock.until(work({
      ...(probes === undefined ? {} : { probes }),
      during: async () => {
        state.unread = true
      },
    }))
    expect(github.writes).toEqual([])
    expect(run).toMatchObject({ outcome: 'handed-off', handoff: 'stopped' })
    expect(shouldDefer(run.outcome, run.handoff, run.cures)).toBe(false)
    expect(said.at(-1)).toContain('could not read its own record of runs')
    expect(released).toBe(1)
    expect(runRow()).toMatchObject({ stopped: true })
  })

  describe('of a catch-up', () => {
    const merge: MergeState = { conflicts: ['a.ts'], head: 'h', broughtIn: 'b', baseChanges: [] }

    it('lets a resolution and its note through where nothing has stopped', async () => {
      const { run, said } = await clock.until(work({ merge }))
      expect(run.outcome).toBe('produced')
      expect(github.writes).toEqual(['git/refs', 'merges'])
      expect(said.at(-1)).toContain('resolved a merge conflict on [#5]')
    })

    it('keeps back the resolution', async () => {
      const { run } = await clock.until(work({ merge, during: async () => opens() }))
      expect(github.writes).toEqual([])
      expect(run.handoff).toBe('stopped')
    })

    it.each([['git/refs', ['git/refs']], ['merges', ['git/refs', 'merges']]])(
      'keeps back what follows a stop at %s, and says in the handoff what was published', async (at, writes) => {
        stopAt(at)
        const { run, said } = await clock.until(work({ merge }))
        expect(github.writes).toEqual(writes)
        expect(run).toMatchObject({ handoff: 'stopped', execution: { stopped: true, caughtUp: true } })
        expect(said.join('\n')).not.toContain('resolved a merge conflict')
        expect(said.at(-1)).toContain('brought #5 up to date')
      },
    )

    it('records what its resolution undid of the base, though a stop then ends the run', async () => {
      stopAt('git/refs')
      const { run } = await clock.until(work({
        merge: { ...merge, baseChanges: [{ path: 'a.ts', before: blobSha('fixed\n'), after: blobSha('theirs\n'), head: blobSha('ours\n') }] },
        reverts: JSON.stringify({ reverts: [{ path: 'a.ts', discards: blobSha('theirs\n') }] }),
      }))
      expect(run.execution).toMatchObject({ stopped: true, reverts: [expect.stringContaining('a.ts')] })
    })

    it('leaves no run row where the merge needed no worker and nothing was published', async () => {
      const { run } = await clock.until(work({ merge: { ...merge, conflicts: [] }, claimed: () => opens() }))
      expect(run).toMatchObject({ handoff: 'stopped', costUsd: 0 })
      expect(runRow()).toBeUndefined()
    })
  })
})
