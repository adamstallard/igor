import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BACKEND, GitHub, GUEST, WRITER } from './github-world.js'

/** The state branch, in memory: what one cycle writes, the next one reads. */
const branch = vi.hoisted(() => ({ files: {} as Record<string, string> }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  readState: async (_repo: string, path: string) =>
    branch.files[path] === undefined ? undefined : (JSON.parse(branch.files[path]) as unknown),
  writeState: async (_repo: string, path: string, value: unknown) => { branch.files[path] = JSON.stringify(value); return true },
  updateState: async (_repo: string, path: string, change: (stored: unknown) => unknown) => {
    const stored = branch.files[path]
    branch.files[path] = JSON.stringify(change(stored === undefined ? undefined : JSON.parse(stored)))
  },
  appendRecord: async () => undefined,
}))
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }) })
afterEach(() => { vi.useRealTimers() })

/** A small generator, so that a failing walk can be run again by its seed. */
function random(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A close or a handoff, with what has come after it. */
interface Point {
  /** A writer replied or edited. */
  answered: boolean
  /** A person added the Igor's label, and since then nobody took it off or said stop. */
  handed: boolean
}
type End = 'pull request' | 'nothing to do' | 'clone failed' | 'stopped'

/**
 * The rules of `work-triage` and `work-claiming` for one item, kept as a few flags that each event
 * changes. The code under test keeps no such flags. It works all of this out
 * from the item's history.
 */
class Model {
  closes = new Map<number, Point & { asked: boolean }>()
  /** The pull requests now closed, in the order in which they were closed. */
  order: number[] = []
  handoff: Point | undefined
  /** Whether the handoff came after the newest close. */
  handoffIsLater = false
  /** Triage turned the item down on an answer. `lifted` once a writer has replied since. */
  verdict: { lifted: boolean } | undefined
  /** The pull request that is open now. */
  open: number | undefined
  theirs = false
  /** Set while the Igor's label is on: whether that hand-over still waits to be taken up, and when the label was added. */
  label: { live: boolean; since: 'before the close' | 'after the close' } | undefined
  stoppedAt: number | undefined
  /** Whether a stop came after the label was added, with no run to answer it. */
  idleStop = false

  get close() { return this.closes.get(this.order.at(-1)!) }
  private get points(): Point[] { return [...this.closes.values(), ...(this.handoff === undefined ? [] : [this.handoff])] }

  answer(by: 'reply' | 'edit'): void {
    for (const p of this.points) p.answered = true
    if (by === 'reply' && this.verdict !== undefined) this.verdict.lifted = true
  }
  stop(at: number): void {
    this.stoppedAt = at
    for (const p of this.points) p.handed = false
    if (this.label !== undefined) { this.label.live = false; this.idleStop = true }
  }
  labelled(): void {
    if (this.label !== undefined) return
    this.label = { live: true, since: 'after the close' }
    this.idleStop = false
    for (const p of this.points) p.handed = true
  }
  unlabelled(): void {
    if (this.label === undefined) return
    this.label = undefined
    for (const p of this.points) p.handed = false
  }
  closed(pull: number): void {
    this.open = undefined
    this.closes.set(pull, { answered: false, handed: false, asked: false })
    this.order = [...this.order.filter((n) => n !== pull), pull]
    this.handoffIsLater = false
    this.verdict = undefined
    if (this.label !== undefined) this.label.since = 'before the close'
  }
  reopened(pull: number): void {
    this.open = pull
    this.order = this.order.filter((n) => n !== pull)
    this.closes.delete(pull)
  }
  /** Nothing from before a merge defers the item. A person's label from before it then starts work, as one added after a close does. */
  merged(): void {
    this.open = undefined
    this.closes.clear()
    this.order = []
    this.lost()
    if (this.label !== undefined) this.label.since = 'after the close'
  }
  lost(): void {
    this.verdict = undefined
    this.handoff = undefined
    this.handoffIsLater = false
  }

  holds(at: number): boolean { return this.stoppedAt !== undefined && at - this.stoppedAt < 60 * 60_000 }
  get inFlight(): boolean { return this.open !== undefined || this.theirs }
  /** Whether the hand-over starts work without triage. */
  get handedOver(): boolean {
    return this.label !== undefined && this.label.live && this.label.since === 'after the close' && !this.inFlight
  }
  /** Whether something has deferred the item since the last merge, answered or not. */
  get wasDeferred(): boolean { return this.verdict !== undefined || this.handoff !== undefined || this.close !== undefined }
  get deferred(): boolean {
    if (this.verdict !== undefined) return !this.verdict.lifted
    const point = this.handoffIsLater ? this.handoff! : this.close
    return point !== undefined && !point.answered && !point.handed
  }
  get owesQuestion(): boolean {
    const { close } = this
    return this.verdict === undefined && close !== undefined && !close.asked && !close.answered && !close.handed
  }

  ran(end: End, at: number, pull: number | undefined): void {
    this.label = undefined
    this.idleStop = false
    if (end === 'stopped') { this.stop(at); return }
    if (end === 'pull request') this.open = pull
    if (end === 'nothing to do') {
      this.handoff = { answered: false, handed: false }
      this.handoffIsLater = true
      this.verdict = undefined
    }
  }
}

async function walk(seed: number, steps: number): Promise<void> {
  const next = random(seed)
  const pick = <T>(of: readonly T[]): T => of[Math.floor(next() * of.length)]!
  branch.files = {}
  vi.setSystemTime(Date.parse('2026-12-20T10:00:00Z'))
  const g = new GitHub((minutes) => { vi.setSystemTime(Date.now() + minutes * 60_000) })
  const { issue, pull } = g.closed({ queried: next() < 0.5, repo: pick(['o/r', 'o/api']) })
  if (issue.repo === 'o/api') issue.queried = false
  const theirs = g.pull(issue, { author: 'guest', branch: 'fix', state: 'merged' })
  const own = () => issue.pulls.filter((p) => p !== theirs)
  const model = new Model()
  model.closed(pull.number)
  const log: string[] = []
  const deps = g.deps.bind(g)
  let end: End = 'pull request'
  g.deps = (role) => {
    const made = deps(role)
    return end === 'clone failed' ? { ...made, trees: { name: 'fake', provision: async () => { throw new Error('clone failed') } } } : made
  }

  const run = async (start: () => Promise<unknown>): Promise<{ asked: number; triaged: number; claims: number }> => {
    end = pick(['pull request', 'nothing to do', 'clone failed', 'stopped'])
    g.works = end !== 'nothing to do'
    g.duringWork = end === 'stopped' ? () => { g.say(issue, 'stop') } : undefined
    const before = [g.questions(issue).length, g.triaged.length, g.claims(issue).length] as const
    await start()
    g.duringWork = undefined
    return { asked: g.questions(issue).length - before[0], triaged: g.triaged.length - before[1], claims: g.claims(issue).length - before[2] }
  }

  const EVENTS: Record<string, () => void> = {
    'a writer replies': () => { g.say(issue, 'yes'); model.answer('reply') },
    'a writer says to go ahead': () => { g.say(issue, 'go ahead'); model.answer('reply'); model.stoppedAt = undefined },
    'a writer edits': () => { g.rewrite(issue); model.answer('edit') },
    'a writer relabels': () => { g.label(issue, `l${issue.edits.length}`, WRITER); model.answer('edit') },
    'a guest comments': () => { g.say(issue, 'me too', GUEST) },
    'a guest edits': () => { g.rewrite(issue, GUEST) },
    'a bot comments': () => { g.say(issue, 'bump', { login: 'x[bot]', bot: true }) },
    'nobody known edits': () => { g.rewrite(issue, {}) },
    'somebody says stop': () => { g.say(issue, 'stop'); model.stop(Date.now()) },
    'the label is added': () => { g.label(issue); model.labelled() },
    'the label is taken off': () => { g.unlabel(issue); model.unlabelled() },
    'the pull request is closed': () => {
      if (model.open === undefined) return
      g.close(issue.pulls.find((p) => p.number === model.open)!)
      model.closed(model.open)
    },
    'the pull request is merged': () => {
      if (model.open === undefined) return
      g.merge(issue.pulls.find((p) => p.number === model.open)!)
      model.merged()
    },
    'the newest pull request is reopened': () => {
      const newest = issue.pulls.filter((p) => p !== theirs).at(-1)!
      if (newest.state !== 'closed') return
      g.reopen(newest)
      model.reopened(newest.number)
    },
    'somebody else’s pull request opens': () => { theirs.state = 'open'; model.theirs = true },
    'somebody else’s pull request is merged': () => { theirs.state = 'merged'; model.theirs = false },
    'time passes': () => { g.sleep(61) },
    'the state branch is lost': () => { branch.files = {}; model.lost() },
  }

  const cycle = async (): Promise<void> => {
    const seat = next() < 0.85
    const failing = next() < 0.2 ? pick(['access', 'comments', 'edits', 'waiting', 'who', 'post'] as const) : undefined
    const judged = next() < 0.5 ? 'skip' as const : 'proceed' as const
    const maybe = next() < 0.15 ? pick(['a writer replies', 'a writer edits', 'closed again'] as const) : undefined
    // 'closed again' reopens the newest pull request and closes it, so that one has to be closed.
    const during = maybe === 'closed again' && own().at(-1)!.state !== 'closed' ? undefined : maybe
    g.judge = () => judged
    if (failing !== undefined) g.fails.add(failing)
    let judging = false
    g.duringTriage = during === undefined ? undefined : () => { judging = true }
    log.push(`cycle ${JSON.stringify({ seat, failing, judged, during })}`)

    const at = Date.now() + 5 * 60_000
    const idle = model.label !== undefined && model.idleStop
    const quiet = model.inFlight || model.holds(at)
    // After a merge the item no longer waits. Then the cycle finds it only where the role's source
    // returns it, or by its label where it is in the source's repository. The cycle is given a window long enough that the watermark hides nothing.
    const waits = model.close !== undefined
    const handedOver = model.handedOver && (waits || issue.repo === 'o/r')
    const may = {
      handOver: seat && handedOver,
      ask: seat && !quiet && !handedOver && model.owesQuestion,
      triage: seat && !quiet && !handedOver && !model.deferred && (waits || issue.queried),
    }
    // What happens while triage judges is applied to the world in the hook, and to the model once
    // the cycle is over.
    const verdictOn = model.wasDeferred
    const apply = (): void => {
      if (during === 'a writer replies') g.say(issue, 'yes')
      if (during === 'a writer edits') g.rewrite(issue)
      if (during === 'closed again') {
        g.reopen(own().at(-1)!)
        g.close(own().at(-1)!)
      }
    }
    if (during !== undefined) g.duringTriage = () => { judging = true; apply() }
    const saw = await run(() => g.cycle(BACKEND, { seat, ...(waits ? {} : { sinceDays: 99_999 }) }))
    g.duringTriage = undefined
    g.fails.clear()
    log.push(`  ${end}: ${JSON.stringify(saw)}`)

    const reclosed = judging && during === 'closed again'
    const starts = may.handOver || (may.triage && judged === 'proceed' && !reclosed)
    const expected = { asked: may.ask ? 1 : 0, triaged: may.triage ? 1 : 0, claims: starts ? 1 : 0 }
    if (failing === undefined) {
      expect(saw).toEqual(expected)
    } else if (failing === 'who') {
      // The read of who added the label failed, so the cycle can't tell that a person handed the item
      // over, and treats it as any other candidate.
      // Where the label is on, a cycle whose read of who added it failed asks nothing either.
      if (model.label === undefined) expect(saw.asked).toBe(expected.asked)
      else expect(saw.asked).toBeLessThanOrEqual(expected.asked)
      expect(saw.claims).toBeLessThanOrEqual(model.handedOver || !model.deferred ? 1 : 0)
    } else {
      // A request that fails can hold back what is due, and starts nothing that is not.
      for (const what of ['asked', 'triaged', 'claims'] as const) expect(saw[what]).toBeLessThanOrEqual(expected[what])
    }

    if (saw.triaged > 0) {
      if (judged === 'skip' && verdictOn) model.verdict = { lifted: false }
      if (during === 'a writer replies') model.answer('reply')
      if (during === 'a writer edits') model.answer('edit')
      if (reclosed) model.closed(issue.pulls.filter((p) => p !== theirs).at(-1)!.number)
    }
    if (saw.asked > 0) model.close!.asked = true
    if (idle && model.label !== undefined && issue.labels.includes('igor:backend') === false) {
      // Somebody said stop before any run took the hand-over up. This cycle answered them, and took the label off.
      model.label = undefined
      model.idleStop = false
    }
    // A claim whose comment cannot be posted is given up, which takes off the label a person added.
    if (failing === 'post' && may.handOver && saw.claims === 0) model.label = undefined
    if (saw.claims > 0) model.ran(end, Date.now(), issue.pulls.at(-1)!.number)
    expect(issue.labels.includes('igor:backend')).toBe(model.label !== undefined)
  }

  const named = async (): Promise<void> => {
    if (model.inFlight) return
    const saw = await run(() => g.named(issue))
    log.push(`named, ${end}: ${JSON.stringify(saw)}`)
    expect(saw).toEqual({ asked: 0, triaged: 0, claims: 1 })
    model.ran(end, Date.now(), issue.pulls.at(-1)!.number)
  }

  try {
    for (let i = 0; i < steps; i += 1) {
      const roll = next()
      if (roll < 0.45) await cycle()
      else if (roll < 0.5) await named()
      else {
        const name = pick(Object.keys(EVENTS))
        log.push(name)
        EVENTS[name]!()
      }
    }
  } catch (error) {
    throw new Error(`seed ${seed}, after:\n${log.join('\n')}\n${error instanceof Error ? error.message : String(error)}`)
  }
}

const WALKS = Number(process.env['IGOR_WALKS'] ?? 300)

it('asks, defers and starts work as the rules say, over random histories of one item', async () => {
  for (let seed = 1; seed <= WALKS; seed += 1) await walk(seed, 40)
}, 600_000)
