import { setImmediate as settle } from 'node:timers/promises'
import { expect, it } from 'vitest'
import type { Mention } from '../src/adapter.js'
import { answerMention, type AnswerOptions } from '../src/answering.js'
import type { WorkerOutput } from '../src/execute.js'
import type { HandedOn, Hold } from '../src/mentions.js'
import { DAY, HOUR, type Item, ME, MINUTE, mismatch, sourcesIn, World } from './mentions-world.js'

/**
 * Random histories of a few items, played against the real source and the real answering run. The
 * rules checked are those of the `directed-interaction` spec and of its model, `Mentions.tla`, kept
 * here as plain bookkeeping that shares no code with the source.
 */

function random(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const READS = ['time', 'search', 'list o/r', 'mention', 'access', 'comments'] as const
const WRITES = ['write', 'record'] as const
const COOLDOWN = 60 * MINUTE

/** What the spec promises one mention. */
interface Promised {
  mention: World['mentions'][number]
  item: Item
  /** A writer wrote it, it names the Igor, and it is neither a stop nor a go-ahead that lifts one. */
  asks: boolean
  /** Why it may go without an answer for good. */
  excused?: string
  /**
   * The mentions source has had no saved state at some time since this mention was posted, and has not
   * read the mention's item after that.
   */
  lost: boolean
}

/** A run the process holds, paused at each point where a crash can fall. */
interface Run {
  of: Promised
  /** How many stops the item had when the cycle read it. */
  stops: number
  at: 'working' | 'writing its row'
  finish(output: WorkerOutput | Error): void
  write(): void
}

/** A promise that a test settles. */
function later<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (error: Error) => void } {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

const RAN_OUT = { is_error: true, result: 'You have hit your session limit', api_error_status: 429 } as WorkerOutput

async function walk(seed: number, steps: number): Promise<void> {
  const next = random(seed)
  const pick = <T,>(from: readonly T[]): T => from[Math.floor(next() * from.length)]!
  const log: string[] = []
  // In some walks the role's `sources` do not name the repository. Its mentions are read only from
  // partway through, when GitHub's search first lists an item there that the App opened.
  const joinsAt = next() < 0.3 ? Math.floor(next() * steps / 2) : undefined
  const w = joinsAt === undefined ? new World() : new World(sourcesIn('o/src'))
  const born = w.iso()
  let joined = joinsAt === undefined
  const store = pick(['private', 'private', 'public'] as const)
  const worked = store === 'public' ? 'public' : pick(['private', 'public'] as const)
  w.store = store
  w.visibility = { 'o/r': worked }
  const items = [w.item(), w.item(), w.item()]
  const deleted = new Set<Item>()
  const stops = new Map<Item, number[]>(items.map((i) => [i, []]))
  /** The items whose last stop was taken back. */
  const lifted = new Set<Item>()
  const promised: Promised[] = []
  /** When each kind of read began to fail, as the cycles saw it. */
  const failingSince = new Map<string, number>()
  let runs: Run[] = []
  let answering = true

  const live = (): Item[] => items.filter((i) => !deleted.has(i))
  const stopped = (item: Item): boolean => {
    const last = stops.get(item)!.at(-1)
    return last !== undefined && w.now - last < COOLDOWN && !lifted.has(item)
  }
  const late = (p: Promised['mention']): void => {
    if (next() < 0.3) p.listedAt = w.now + Math.floor(next() * 2 * MINUTE)
  }
  const post = (item: Item, asks: boolean, over: Partial<Mention> = {}): void => {
    w.mention(item, over)
    const mention = w.mentions.at(-1)!
    late(mention)
    promised.push({ mention, item, asks, lost: w.state?.watermark === undefined })
    log.push(`${mention.author} posts ${mention.id} on #${item.native}: ${mention.text}`)
  }
  const stop = (item: Item): void => {
    stops.get(item)!.push(w.now)
    lifted.delete(item)
    // A source that lost its state cannot tell whether a stop said after a mention had ended a run
    // that was answering the mention, so it never hands that mention on.
    for (const p of promised) if (p.item === item && p.lost) p.excused ??= 'a stop came before a rebuild had read its item'
  }
  /** An event on an item that still exists. */
  const on = (act: (item: Item) => void) => (): void => {
    const item = pick(live())
    if (item !== undefined) act(item)
  }

  const someoneStops = on((item) => {
    if (next() < 0.5) w.say(item, '@igor-backend stop')
    else item.discussion.removals.push({ id: stops.get(item)!.length + 1, at: w.iso() } as never)
    stop(item)
    log.push(`a stop on #${item.native}`)
  })

  const EVENTS: [weight: number, act: () => void][] = [
    [6, on((item) => post(item, true))],
    [1, on((item) => post(item, false, { author: 'guest' }))],
    [1, on((item) => post(item, false, { bot: true }))],
    [1, on((item) => post(item, false, { text: 'what is this?' }))],
    [1, on((item) => { post(item, false, { text: '@igor-backend stop' }); stop(item) })],
    [2, someoneStops],
    [0.7, on((item) => {
      item.discussion.handedOver.push(w.iso())
      lifted.add(item)
      log.push(`#${item.native} has the label put on it`)
    })],
    [1, on((item) => { w.say(item, 'go ahead', { author: 'ann' }); lifted.add(item); log.push(`ann says go ahead on #${item.native}`) })],
    [2, on((item) => { post(item, !stopped(item), { text: '@igor-backend go ahead' }); lifted.add(item) })],
    [2, () => {
      const p = pick(promised.filter((x) => !deleted.has(x.item) && !/stop|go ahead/.test(x.mention.text)))
      if (p === undefined) return
      const names = !p.mention.text.includes('@igor-backend')
      p.mention.text = names ? '@igor-backend and this?' : 'never mind'
      p.mention.changedAt = w.iso()
      late(p.mention)
      p.asks = names && p.mention.author === 'wren' && !p.mention.bot
      log.push(`${p.mention.id} is edited, and ${names ? 'names' : 'no longer names'} the Igor`)
    }],
    [2, on((item) => { item.open = !item.open; log.push(`#${item.native} open: ${item.open}`) })],
    [0.3, on((item) => {
      deleted.add(item)
      w.items = w.items.filter((i) => i !== item)
      for (const p of promised) if (p.item === item) { p.mention.gone = true; p.excused ??= 'its item was deleted' }
      log.push(`#${item.native} is deleted`)
    })],
    [0.5, () => { if (!w.writers.delete('wren')) w.writers.add('wren'); log.push(`wren writes: ${w.writers.has('wren')}`) }],
    [2, () => {
      const holds: Hold[] = [
        { cause: 'share' }, { cause: 'slots' }, { cause: 'rule', why: 'a run failed' },
        { cause: 'seat', back: { at: w.iso(w.now + HOUR), approximate: false } },
      ]
      w.holds = next() < 0.5 ? [] : holds.filter(() => next() < 0.4)
      log.push(`holds: ${w.holds.map((h) => h.cause).join(', ') || 'none'}`)
    }],
    [3, () => {
      const what = pick([...READS, ...WRITES, 'reply'])
      if (!w.fails.delete(what)) w.fails.add(what)
      log.push(`${what} fails: ${w.fails.has(what)}`)
    }],
    [1, () => { w.visibility['o/r'] = pick(['public', 'private', 'failed', 'failed'] as const); log.push(`o/r is ${w.visibility['o/r']}`) }],
    [0.5, () => { w.store = w.store === 'failed' ? store : 'failed'; log.push(`the store is ${w.store}`) }],
    [0.7, () => {
      w.state = undefined
      w.settledRows.clear()
      for (const p of promised) p.lost = true
      log.push('the state branch is lost')
    }],
    [1.5, () => { runs = []; answering = true; w.start({ allow: ['comment'] }); log.push('crash') }],
    [0.2, () => { runs = []; answering = false; w.start({ allow: [] }); log.push('restart, answering nothing') }],
    [2, () => { w.now += pick([5 * MINUTE, 2 * HOUR, 2 * HOUR, 25 * HOUR]); log.push(`it is ${w.iso()}`) }],
  ]
  const total = EVENTS.reduce((sum, [weight]) => sum + weight, 0)

  /** The first lines of the replies that say why the mention waits, or, where `waits` is false, of all other replies to it. */
  const replies = (p: Promised, waits: boolean): string[] =>
    w.posts.map((body) => body.split('\n')[0]!).filter((line) =>
      line.split(' ')[3] === p.mention.link && line.includes('igor:waits') === waits)
  const settled = (p: Promised): boolean => w.settledRows.has(p.mention.id) || replies(p, false).length > 0

  const check = (): void => {
    for (const p of promised) {
      const { id, author, bot } = p.mention
      const answers = replies(p, false)
      const told = replies(p, true)
      expect(answers.length, `answers to ${id}`).toBeLessThanOrEqual(1)
      expect(new Set(told).size, `wait replies to ${id}, one for each cause`).toBe(told.length)
      if (author !== 'wren' || bot) expect([...told, ...answers], `replies to ${id}`).toEqual([])
      expect(runs.filter((r) => r.of === p).length, `runs of ${id}`).toBeLessThanOrEqual(1)
    }
  }

  const start = async (handed: HandedOn, of: Promised): Promise<void> => {
    const worker = later<WorkerOutput>()
    const row = later<void>()
    const run: Run = {
      of, stops: stops.get(of.item)!.length, at: 'working',
      finish: (output) => (output instanceof Error ? worker.reject(output) : worker.resolve(output)), write: row.resolve,
    }
    const options: AnswerOptions = {
      role: w.role, identity: ME, igors: [], lore: '',
      provider: { name: 'fake', provision: async () => ({ path: '/nowhere', outbox: '/nowhere', release: async () => undefined }) as never },
      worker: () => worker.promise, surface: () => w.surface(), visibility: async () => 'private',
      notice: (error) => log.push(`notice: ${String(error)}`),
      record: async ({ mention }) => {
        run.at = 'writing its row'
        await row.promise
        if (mention!.state === 'waiting') return
        w.settledRows.add(mention!.id)
        of.excused ??= `its run ended it: ${mention!.state}`
      },
    }
    runs.push(run)
    void answerMention(w.runs, handed, options)
    await settle()
  }

  const cycle = async (minutes: number, slots = 3): Promise<void> => {
    const before = new Set(w.waiting)
    const posted = w.posts.length
    const released = w.released.length
    const rebuilds = w.state?.watermark === undefined
    w.now += minutes * MINUTE
    const seen = w.visibility['o/r']!
    for (const [what, fails] of [...READS.map((r) => [r, w.fails.has(r)] as const), ['visibility', seen === 'failed'] as const]) {
      if (!fails) failingSince.delete(what)
      else if (!failingSince.has(what)) failingSince.set(what, w.now)
    }
    if (next() < 0.1) w.meanwhile = () => { w.now += 5000; log.push('during the cycle:'); someoneStops() }
    const { handedOn, report } = await w.source.cycle()
    w.meanwhile = undefined
    log.push(`cycle at ${w.iso()}: on ${handedOn.map((h) => h.candidate.requester.id).join(', ') || '-'}; ` +
      `waiting ${w.waiting.join(', ') || '-'}; ${JSON.stringify(report)}`)

    if (w.store === 'failed') {
      expect({ on: handedOn.length, posts: w.posts.length, waiting: new Set(w.waiting) }).toEqual({ on: 0, posts: posted, waiting: before })
      return
    }
    const hidden = seen === 'failed' ? store === 'public' : mismatch(store, seen)
    if (hidden) {
      expect(w.waiting.filter((id) => !before.has(id)), 'new on the state branch').toEqual([])
      expect([handedOn.length, w.posts.length, w.released.length], 'hand-ons, posts and records').toEqual([0, posted, released])
    }
    const long = [...failingSince].filter(([, since]) => w.now - since >= DAY).map(([what]) => what)
    const clean = [...READS, ...WRITES].every((r) => !w.fails.has(r)) && !hidden && seen !== 'failed'
    for (const p of promised) {
      const { mention, item } = p
      if (!answering) p.excused ??= 'the role answered nothing'
      if (!w.writers.has('wren')) p.excused ??= 'its author could not write'
      if (!p.asks) p.excused ??= 'it asked nothing'
      if (hidden && seen !== 'failed') p.excused ??= 'its repository was hidden from the store'
      if (long.length > 0) p.excused ??= `reads failed for a day: ${long.join(', ')}`
      if (rebuilds && p.lost) {
        const stoppedSince = stops.get(item)!.some((at) => at >= Date.parse(mention.postedAt))
        if (!item.open || w.now - Date.parse(mention.postedAt) > 29 * DAY || stoppedSince) p.excused ??= 'a rebuild misses it'
      }
      if (clean && (mention.listedAt ?? 0) <= w.now && joined && !runs.some((r) => r.of === p)) p.lost = false
      if (before.has(mention.id) && !w.waiting.includes(mention.id) && !settled(p)) {
        expect(p.excused, `why ${mention.id} stopped waiting`).toBeDefined()
      }
    }
    for (const handed of handedOn) {
      const p = promised.find((x) => x.mention.id === handed.candidate.requester.id)!
      const { id } = p.mention
      expect(p.asks && w.writers.has('wren'), `${id} was handed on`).toBe(true)
      expect(stopped(p.item), `${id} was handed on under a stop`).toBe(false)
      expect(w.holds, `${id} was handed on though held`).toEqual([])
      expect(runs.some((r) => r.of === p), `${id} was handed on with a run going`).toBe(false)
      if (runs.length < slots) await start(handed, p)
    }
  }

  const proceed = async (how?: 'answers'): Promise<void> => {
    const run = pick(runs)
    if (run === undefined) return
    const { id } = run.of.mention
    if (run.at === 'writing its row') {
      run.write()
      await settle()
      runs = runs.filter((r) => r !== run)
      log.push(`${id}: its row is written`)
      return
    }
    const ends = how ?? pick(['answers', 'answers', 'answers', 'fails', 'ran out'] as const)
    const posted = w.posts.length
    const stoppedSince = stops.get(run.of.item)!.length > run.stops
    const reachable = !deleted.has(run.of.item) && !w.fails.has('comments')
    run.finish(ends === 'ran out' ? RAN_OUT : ends === 'fails' ? new Error('broke') : ({ is_error: false, result: 'It is a cache.' } as WorkerOutput))
    await settle()
    log.push(`${id}: its worker ${ends}`)
    const due = !stoppedSince && ends !== 'ran out' && reachable && !w.fails.has('reply')
    expect(w.posts.length - posted, `replies of the run of ${id}`).toBe(due ? 1 : 0)
    expect(run.at).toBe('writing its row')
  }

  try {
    for (let i = 0; i < steps; i += 1) {
      w.now += 1000
      if (i === joinsAt) { w.opened = [{ repo: 'o/r', oldest: born }]; joined = true; log.push('o/r joins the reads') }
      const roll = next()
      if (roll < 0.35) await cycle(pick([1, 1, 10, 10, 30]))
      else if (roll < 0.55) await proceed()
      else {
        let at = next() * total
        EVENTS.find(([weight]) => (at -= weight) < 0)![1]()
      }
      check()
    }
    // Everything works again and nobody says anything more, so every mention must come to an end.
    log.push('--- all works again')
    w.fails.clear()
    w.holds = []
    w.store = store
    w.visibility = { 'o/r': worked }
    w.writers.add('wren')
    if (!answering) w.start({ allow: ['comment'] })
    answering = true
    for (let i = 0; i < 6; i += 1) {
      await cycle(i < 4 ? 70 : 25 * 60, 9)
      check()
      while (runs.length > 0) await proceed('answers')
      check()
    }
    expect(w.waiting, 'the waiting set drains').toEqual([])
    for (const p of promised) {
      if (p.asks && p.excused === undefined) expect(settled(p), `${p.mention.id} is answered or marked unanswerable`).toBe(true)
    }
  } catch (error) {
    throw new Error(`seed ${seed}, after:\n${log.join('\n')}\n${error instanceof Error ? error.message : String(error)}`)
  }
}

const WALKS = Number(process.env['IGOR_WALKS'] ?? 1000)

it('answers each mention once, or has a reason not to, over random histories', async () => {
  for (let seed = 1; seed <= WALKS; seed += 1) await walk(seed, 60)
}, 600_000)
