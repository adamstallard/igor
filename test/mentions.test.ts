import { describe, expect, it } from 'vitest'
import type { Mention } from '../src/adapter.js'
import { AnswerRuns, CAUSES, type Cause, type Facts, type Hold, type Path, pathOf, type ReadKind, replyTo, waitText } from '../src/mentions.js'
import { roleNamed } from './github-world.js'
import { DAY, HOUR, type Item, ME, MINUTE, mismatch, sourcesIn, World } from './mentions-world.js'

describe('the path of a mention, against the model', () => {
  interface Case {
    store: 'private' | 'internal' | 'public' | 'failed'
    repo: 'private' | 'internal' | 'public' | 'failed'
    answers: boolean
    waiting: boolean
    bot: boolean
    read: 'ok' | 'failed' | 'dropsIgor'
    kind: 'mention' | 'stop' | 'goahead'
    access: 'write' | 'none' | 'failed'
    seat: boolean | 'failed'
    comments: 'ok' | 'failed'
    replied: boolean
    running: boolean
    settled: boolean
    exhausted: ReadKind | 'none'
    cause: Cause | 'none'
  }

  function* cases(): Generator<Case> {
    for (const store of ['private', 'internal', 'public', 'failed'] as const)
    for (const repo of ['private', 'internal', 'public', 'failed'] as const)
    for (const answers of [true, false])
    for (const waiting of [true, false])
    for (const bot of waiting ? [false] : [true, false])
    for (const read of waiting ? (['ok', 'failed', 'dropsIgor'] as const) : (['ok', 'dropsIgor'] as const))
    for (const kind of ['mention', 'stop', 'goahead'] as const)
    for (const access of ['write', 'none', 'failed'] as const)
    for (const seat of [true, false, 'failed'] as const)
    for (const comments of ['ok', 'failed'] as const)
    for (const replied of comments === 'ok' ? [true, false] : [false])
    for (const running of [true, false])
    for (const settled of running ? [false] : [true, false])
    for (const cause of ['stop', 'rule', 'slots', 'none'] as const)
    for (const exhausted of ['none', 'mention', 'access', 'files', 'visibility', 'comments'] as const) {
      // A read that failed for 24 hours fails this cycle too.
      const failsNow = {
        none: true, mention: read === 'failed', access: access === 'failed', visibility: repo === 'failed',
        files: seat === 'failed', comments: comments === 'failed',
      }
      if (!failsNow[exhausted]) continue
      yield { store, repo, answers, waiting, bot, read, kind, access, seat, comments, replied, running, settled, exhausted, cause }
    }
  }

  /** Gives each fact as it is asked for, as the source does. */
  function walk(c: Case): { path: Path; asked: string[] } {
    const given: Record<string, Partial<Facts>> = {
      read: { read: c.read === 'failed' ? 'failed' : { bot: c.bot, names: c.read === 'ok', stop: c.kind === 'stop' } },
      access: { access: c.access },
      seatFile: { seatFile: c.seat },
      repo: { repo: c.repo === 'failed' ? 'failed' : { mismatch: c.store !== 'failed' && mismatch(c.store, c.repo) } },
      item: { item: c.comments === 'failed' ? 'failed' : { answered: c.replied, liftsStop: c.kind === 'goahead' } },
      cause: { cause: c.cause },
    }
    let facts: Facts = {
      store: c.store, answers: c.answers, waiting: c.waiting, running: c.running, settled: c.settled,
      exhausted: new Set(c.exhausted === 'none' ? [] : [c.exhausted]),
    }
    const asked: string[] = []
    for (;;) {
      const next = pathOf(facts)
      if ('path' in next) return { path: next.path, asked }
      if (asked.includes(next.need)) throw new Error(`asked twice for ${next.need}`)
      asked.push(next.need)
      facts = { ...facts, ...given[next.need] }
    }
  }

  it('keeps every invariant of the model in every case', () => {
    const seen = new Set<Path>()
    let count = 0
    for (const c of cases()) {
      count += 1
      const { path, asked } = walk(c)
      seen.add(path)
      const must = (rule: string, holds: boolean): void => {
        if (!holds) throw new Error(`${rule}: ${path} for ${JSON.stringify(c)}`)
      }
      const posts = path === 'held' && c.cause !== 'stop' && c.cause !== 'slots'
      const done = c.settled || c.replied
      const known = c.store !== 'failed'
      const unknown = (c.store === 'public' || c.store === 'internal') && c.repo === 'failed'
      const mismatched = c.store !== 'failed' && c.repo !== 'failed' && mismatch(c.store, c.repo)
      // Only a read of the item shows that a go-ahead lifts a stop.
      const goAhead = c.kind === 'goahead' && c.comments === 'ok'
      const sayable = c.read === 'ok' && c.kind !== 'stop' && !c.bot && c.access !== 'none' && c.seat !== true
      const handled = c.answers && (c.waiting || (sayable && !goAhead))
      const cannot = c.seat === true || goAhead || (c.read !== 'failed' && (c.access === 'none' || c.read === 'dropsIgor' || c.kind === 'stop'))
      const failedRead = c.read === 'failed' || c.access === 'failed' || c.repo === 'failed' || c.comments === 'failed' || c.seat === 'failed'

      must('StoreFailWritesNothing', known || (path === 'untouched' && asked.length === 0))
      if (known && (!c.answers || (!c.waiting && !sayable))) must('OnlyHandledGoOn', path === 'ignored')
      if (!handled) must('OnlyHandledGoOn', !posts && !['handed on', 'held', 'unhanded'].includes(path))
      if (known && handled && mismatched) must('PrivateUnderPublicStoreDropped', path === 'dropped')
      if (handled && unknown) {
        must('UnknownUnderPublicStoreOffBranch', path === (c.waiting && c.exhausted === 'visibility' ? 'dropped' : 'kept off'))
      }
      if (path === 'dropped' || path === 'kept off') must('no read of an item to leave alone', !asked.includes('item'))
      const releasable = known && handled && c.waiting && !c.running && !done && !mismatched && !unknown && (cannot || c.exhausted !== 'none')
      must('WaitingReleased', releasable === (path === 'released'))
      if (c.running || done) must('NoSecondAnswer', path !== 'handed on' && !posts)
      if (failedRead) must('FailedReadHandsNothingOn', path !== 'handed on' && !posts)
      if (c.cause !== 'none') must('HeldNotHandedOn', path !== 'handed on')
      if (known && handled) must('HandledKeepsWaiting', path !== 'ignored' && path !== 'untouched')
    }
    expect(seen).toEqual(new Set(['untouched', 'ignored', 'dropped', 'kept off', 'released', 'skipped', 'unhanded', 'held', 'handed on']))
    expect(count).toBeGreaterThan(50_000)
  })
})

describe('the mentions source', () => {
  // @scenario directed-interaction: A mention GitHub lists late is still found
  it('reads from 150 seconds below its watermark, which moves to when its listings began', async () => {
    const w = await World.started()
    expect(w.state!.watermark).toBe(w.iso())
    const m = w.mention(w.item(), { changedAt: w.iso(w.now - 149_000) })
    const { on } = await w.cycle()
    expect(w.listings.at(-1)).toEqual({ repo: 'o/r', since: w.iso(w.now - 10 * MINUTE - 150_000), open: false })
    expect(on).toEqual([m.id])
  })

  it('hands on the mention as its item’s candidate, with the requester and the item’s comments', async () => {
    const w = await World.started()
    const item = w.item()
    w.say(item, 'an earlier word', { author: 'ann' })
    const m = w.mention(item)
    w.now += 10 * MINUTE
    const { handedOn } = await w.source.cycle()
    expect(handedOn).toHaveLength(1)
    expect(handedOn[0]!.candidate).toMatchObject({
      id: `github:o/r#${item.native}`, updatedAt: m.changedAt, requester: { id: m.id, author: 'wren', text: m.text },
    })
    expect(handedOn[0]!.discussion.comments.map((c) => c.body)).toEqual(['an earlier word', m.text])
  })

  it.each<[string, Partial<Mention>, (w: World, item: Item) => void]>([
    // @scenario directed-interaction: A stranger's mention is ignored
    ['by a stranger', { author: 'guest' }, () => undefined],
    // @scenario directed-interaction: A bot's mention is ignored
    ['by a bot with write access', { author: 'dependabot[bot]', bot: true }, (w) => void w.writers.add('dependabot[bot]')],
    // @scenario directed-interaction: A stop that mentions the Igor
    ['that says stop', { text: '@igor-backend stop' }, () => undefined],
    // @scenario directed-interaction: A stop command followed by a request is only a stop
    // @scenario directed-interaction: A stop when no seat is free
    ['that is a stop', { text: '@igor-backend stop retrying on 500s, add backoff' }, () => undefined],
    // @scenario directed-interaction: A go-ahead that mentions the Igor
    // @scenario directed-interaction: A go-ahead when no seat is free
    ['that lifts a stop', { text: 'go ahead @igor-backend' }, (w, item) => void w.say(item, 'stop', { at: w.iso(w.now - MINUTE) })],
    // @scenario directed-interaction: A mention on an open seat-file pull request is not handled
    ['on an open seat-file pull request', { repo: 'o/lore' }, (_w, item) => { item.seat = true }],
  ])('ignores a new mention %s: nothing is posted, handed on or kept', async (_name, over, set) => {
    const w = await World.started(undefined, sourcesIn('o/r', 'o/lore'))
    const item = w.item(over.repo === undefined ? {} : { repo: over.repo })
    set(w, item)
    w.mention(item, over)
    w.holds = [{ cause: 'seat', back: { at: w.iso(), approximate: false } }]
    expect((await w.cycle()).on).toEqual([])
    expect(w.posts).toEqual([])
    expect(w.waiting).toEqual([])
  })

  it('takes a go-ahead with no stop in force as an ordinary mention', async () => {
    const w = await World.started()
    const m = w.mention(w.item(), { text: '@igor-backend go ahead and tell me why this fails' })
    expect((await w.cycle()).on).toEqual([m.id])
  })

  // @scenario directed-interaction: A stop holds back answers too
  // @scenario directed-interaction: A held mention is not handed on
  // @scenario directed-interaction: A mention on a stopped item gets no wait reply
  it('holds a mention on a stopped item, saying nothing, until the cooldown ends', async () => {
    const w = await World.started()
    const item = w.item()
    w.say(item, 'stop', { author: 'guest' })
    w.now += MINUTE
    const m = w.mention(item)
    w.holds = [{ cause: 'share' }]
    expect(await w.cycle()).toMatchObject({ on: [], report: { held: [{ cause: 'stop', replied: false }] } })
    expect(w.waiting).toEqual([m.id])
    expect(w.posts).toEqual([])
    w.holds = []
    expect((await w.cycle(48)).on).toEqual([])
    expect((await w.cycle(1)).on).toEqual([m.id])
  })

  it.each<[string, boolean, (w: World, i: Item) => void]>([
    ['a go-ahead by another person', true, (w, i) => void w.say(i, 'go ahead', { author: 'ann' })],
    ['the Igor’s own words', false, (w, i) => void w.say(i, 'go ahead', { author: ME })],
    ['a stop that also says to continue', false, (w, i) => void w.say(i, 'stop, @igor-backend continue later', { author: 'ann' })],
    ['the label put back', true, (w, i) => { i.discussion.handedOver.push(w.iso()) }],
    ['nothing', false, () => undefined],
  ])('before the cooldown ends, a label’s removal is lifted by %s: %s', async (_name, lifted, lift) => {
    const w = await World.started()
    const item = w.item()
    item.discussion.removals.push({ id: 5, at: w.iso() })
    w.now += MINUTE
    lift(w, item)
    w.now += MINUTE
    const m = w.mention(item)
    expect((await w.cycle()).on).toEqual(lifted ? [m.id] : [])
  })

  it('answers a go-ahead said after the label was taken off while no run was at work, as any mention', async () => {
    const w = await World.started()
    const item = w.item()
    item.discussion.removals.push({ id: 5, at: w.iso(), unclaimed: true })
    w.now += MINUTE
    const m = w.mention(item, { text: '@igor-backend go ahead and tell me why this fails' })
    expect((await w.cycle()).on).toEqual([m.id])
  })

  // @scenario directed-interaction: A failed permission read leaves the mention waiting
  // @scenario directed-interaction: A permission read that keeps failing is released
  it('keeps a mention whose author’s access could not be read, and releases it after 24 hours of failures', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.fails.add('access')
    expect(await w.cycle()).toMatchObject({ on: [], report: { unhanded: [{ failed: ['access'] }] } })
    expect(w.waiting).toEqual([m.id])
    expect((await w.cycle(23 * 60)).report.released).toEqual([])
    expect((await w.cycle(60)).report.released).toEqual([{ link: m.link, why: expect.stringContaining('24 hours') }])
    expect(w.waiting).toEqual([])
    expect(w.released).toEqual([m.id])
    expect(w.posts).toEqual([])
    w.reads = []
    await w.cycle(1)
    expect(w.reads).not.toContain('mention')
  })

  it('starts a kind of read’s 24 hours again once one succeeds', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.holds = [{ cause: 'slots' }]
    w.fails.add('access')
    await w.cycle()
    w.fails.clear()
    await w.cycle(20 * 60)
    w.fails.add('access')
    expect((await w.cycle(5 * 60)).report.released).toEqual([])
    expect(w.waiting).toEqual([m.id])
  })

  // @scenario directed-interaction: A held mention whose issue was transferred is released
  // @scenario directed-interaction: A mention whose read by id fails is left unhanded
  // @scenario directed-interaction: A restart keeps the waiting mentions
  it('reads a waiting mention by its id after a restart, and releases it once that has failed for 24 hours', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.holds = [{ cause: 'slots' }]
    await w.cycle()
    Object.assign(m, { gone: true })
    w.start()
    w.holds = []
    expect(await w.cycle()).toMatchObject({ on: [], report: { unhanded: [{ link: m.link, failed: ['mention'] }] } })
    expect(w.waiting).toEqual([m.id])
    expect((await w.cycle(24 * 60)).report.released).toMatchObject([{ link: m.link }])
    expect(w.waiting).toEqual([])
  })

  // @scenario directed-interaction: A mention whose item's comments stay unreadable is released
  // @scenario directed-interaction: A failed read of the comments leaves the mention waiting
  // @scenario directed-interaction: A failed read of the comments posts no wait reply
  it('neither answers nor explains a mention whose item’s comments could not be read', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.holds = [{ cause: 'share' }]
    w.fails.add('comments')
    expect((await w.cycle()).on).toEqual([])
    expect(w.posts).toEqual([])
    expect(w.waiting).toEqual([m.id])
    expect((await w.cycle(24 * 60)).report.released).toMatchObject([{ link: m.link }])
  })

  it('releases one on a lore store pull request whose files can be read and its comments cannot', async () => {
    const w = await World.started(undefined, sourcesIn('o/lore'))
    const m = w.mention(w.item({ repo: 'o/lore' }))
    w.fails.add('comments')
    await w.cycle()
    expect((await w.cycle(24 * 60)).report.released).toMatchObject([{ link: m.link }])
  })

  // @scenario directed-interaction: A failed visibility read leaves the mention waiting
  // @scenario directed-interaction: A visibility read that keeps failing is released
  // @scenario directed-interaction: A mention whose visibility read fails gets no wait reply that cycle
  it('keeps a mention of unknown visibility under a private store, moves its watermark past it, and releases it', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.visibility['o/r'] = 'failed'
    w.holds = [{ cause: 'seat', back: { at: w.iso(), approximate: false } }]
    expect((await w.cycle()).on).toEqual([])
    expect(w.waiting).toEqual([m.id])
    expect(w.state!.watermark).toBe(w.iso())
    expect((await w.cycle(24 * 60)).report.released).toMatchObject([{ link: m.link }])
    expect(w.posts).toEqual([])
  })

  it.each<[string, (w: World, m: Mention, i: Item) => void]>([
    // @scenario directed-interaction: A held mention whose author lost write access is released
    ['its author lost write access', (w) => w.writers.clear()],
    // @scenario directed-interaction: A held mention edited to drop the Igor is released
    ['it no longer names the Igor', (_w, m) => { m.text = 'never mind' }],
    // @scenario directed-interaction: A waiting mention edited into a stop is released
    ['it became a stop', (_w, m) => { m.text = '@igor-backend stop' }],
    // @scenario directed-interaction: A waiting mention edited into a go-ahead is released
    ['it became a go-ahead that lifts a stop', (w, m, i) => {
      w.say(i, 'stop', { at: w.iso(Date.parse(m.postedAt) - MINUTE) })
      m.text = '@igor-backend go ahead'
    }],
    // @scenario directed-interaction: A waiting mention whose pull request gains a seat file is released
    ['its pull request became an open seat-file one', (_w, _m, i) => { i.seat = true }],
  ])('releases a waiting mention at once where %s', async (_name, change) => {
    const w = await World.started(undefined, sourcesIn('o/lore'))
    const item = w.item({ repo: 'o/lore' })
    const m = w.mention(item)
    w.holds = [{ cause: 'slots' }]
    await w.cycle()
    change(w, m, item)
    const { on, report } = await w.cycle()
    expect(on).toEqual([])
    expect(report.released).toMatchObject([{ link: m.link }])
    expect(w.waiting).toEqual([])
    expect(w.posts).toEqual([])
  })

  it('keeps a waiting mention whose release could not be recorded', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.holds = [{ cause: 'slots' }]
    await w.cycle()
    w.writers.clear()
    w.fails.add('record')
    await w.cycle()
    expect(w.waiting).toEqual([m.id])
    w.fails.clear()
    await w.cycle()
    expect(w.waiting).toEqual([])
    expect(w.released).toEqual([m.id])
  })

  // @scenario directed-interaction: A failed listing keeps the watermark where it was
  it.each(['list o/r', 'search'])('keeps its watermark where %s fails, and lists again', async (what) => {
    const w = await World.started()
    const before = w.state!.watermark
    const m = w.mention(w.item())
    w.fails.add(what)
    await w.cycle()
    expect(w.state!.watermark).toBe(before)
    w.fails.clear()
    expect((await w.cycle()).on).toEqual([m.id])
  })

  // @scenario directed-interaction: A failed read of the store's visibility keeps the watermark where it was
  // @scenario directed-interaction: A store whose visibility cannot be read answers no mention that cycle
  it('leaves every mention untouched where the store’s own visibility could not be read', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.store = 'failed'
    const writes = w.writes.length
    w.reads = []
    expect((await w.cycle()).on).toEqual([])
    expect(w.reads).toEqual([])
    expect(w.writes).toHaveLength(writes)
    w.store = 'private'
    expect((await w.cycle()).on).toEqual([m.id])
  })

  // @scenario directed-interaction: A waiting mention does not hold the watermark
  // @scenario directed-interaction: The waiting set and the watermark are written together
  // @scenario directed-interaction: A mention held back waits
  it('writes the waiting set and the watermark that passed it in one write', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.holds = [{ cause: 'slots' }]
    const writes = w.writes.length
    await w.cycle()
    expect(w.writes).toHaveLength(writes + 1)
    expect(w.writes.at(-1)).toMatchObject({ watermark: w.iso(), waiting: [{ id: m.id }] })
    await w.cycle()
    expect(w.state).toMatchObject({ watermark: w.iso(), waiting: [{ id: m.id }] })
  })

  it('leaves a mention that another process of the role found during its cycle to be handed on', async () => {
    const w = new World()
    await w.cycle()
    const early = w.state
    const m = w.mention(w.item())
    await w.cycle()
    const both = w.state!
    w.state = early
    w.mentions = []
    w.beforeWrite = () => { w.state = both }
    expect((await w.cycle()).on).toEqual([])
    w.mentions = [m]
    expect(w.waiting).toEqual([m.id])
    w.start()
    expect((await w.cycle()).on).toEqual([m.id])
  })

  it('lists a mention again where the state could not be written', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.fails.add('write')
    w.holds = [{ cause: 'slots' }]
    expect((await w.cycle()).report.failures).toHaveLength(1)
    w.fails.clear()
    w.holds = []
    expect((await w.cycle()).on).toEqual([m.id])
  })
})

describe('repositories the App opened something in', () => {
  // @scenario directed-interaction: A mention made before the repository joined is found
  // @scenario directed-interaction: A repository joins with an item older than 30 days
  it.each([[3, 3], [40, 30]])('reads one that joins, its oldest open item %i days old, back %i days, once', async (age, back) => {
    const w = await World.started()
    w.opened = [{ repo: 'o/other', oldest: w.iso(w.now - age * DAY + 10 * MINUTE) }]
    const m = w.mention(w.item({ repo: 'o/other' }), { changedAt: w.iso(w.now - 2 * HOUR) })
    expect((await w.cycle()).on).toEqual([m.id])
    expect(w.listings.at(-1)).toEqual({ repo: 'o/other', since: w.iso(w.now - back * DAY), open: false })
    await w.cycle()
    expect(w.listings.at(-1)!.since).toBe(w.iso(w.now - 10 * MINUTE - 150_000))
  })

  it('does not read one back again after a cycle whose search failed', async () => {
    const w = await World.started()
    w.opened = [{ repo: 'o/other', oldest: w.iso(w.now - 5 * HOUR) }]
    await w.cycle()
    w.fails.add('search')
    await w.cycle()
    w.fails.clear()
    const reached = Date.parse(w.state!.watermark!)
    await w.cycle()
    expect(w.listings.at(-1)).toMatchObject({ repo: 'o/other', since: w.iso(reached - 150_000) })
  })

  it('reads back one that left and joined again although the write between them only seemed to fail', async () => {
    const w = await World.started()
    const oldest = w.iso(w.now - 5 * HOUR)
    w.opened = [{ repo: 'o/other', oldest }]
    await w.cycle()
    w.opened = []
    w.fails.add('answer to the write')
    await w.cycle()
    w.fails.clear()
    w.opened = [{ repo: 'o/other', oldest }]
    await w.cycle()
    expect(w.listings.at(-1)).toMatchObject({ repo: 'o/other', since: oldest })
  })

  it('reads one back again where its first listing failed', async () => {
    const w = await World.started()
    w.opened = [{ repo: 'o/other', oldest: w.iso(w.now - 5 * HOUR) }]
    w.fails.add('list o/other')
    await w.cycle()
    w.fails.clear()
    await w.cycle()
    expect(w.listings.at(-1)!.since).toBe(w.opened[0]!.oldest)
  })

  // @scenario directed-interaction: A mention made just before the Igor's last item there closes is found
  // The mention is in the repository where that item closed.
  // @scenario directed-interaction: A mention on the Igor's last pull request in a repository is still answered
  it('reads a repository once more after its last item closed, and its waiting mention for as long as it waits', async () => {
    const w = await World.started()
    w.opened = [{ repo: 'o/other', oldest: w.iso() }]
    await w.cycle()
    const m = w.mention(w.item({ repo: 'o/other' }))
    w.opened = [{ repo: 'o/other', oldest: w.opened[0]!.oldest, closed: w.iso() }]
    w.holds = [{ cause: 'slots' }]
    await w.cycle()
    expect(w.waiting).toEqual([m.id])
    w.listings = []
    await w.cycle()
    expect(w.listings.map((l) => l.repo)).toEqual(['o/r'])
    w.holds = []
    expect((await w.cycle()).on).toEqual([m.id])
  })
})

describe('a source with no watermark', () => {
  // @scenario directed-interaction: A role's first start answers an old mention
  // @scenario directed-interaction: A mention older than 30 days is not listed
  // @scenario directed-interaction: A mention on an item closed meanwhile is not listed
  // @scenario directed-interaction: An answered mention is not found again
  // @scenario directed-interaction: A stopped mention is not listed again
  // The listing returns it, but it is not handed on.
  // @scenario directed-interaction: A mention that waited is found after the state branch is lost
  it('finds what still waits on open items of the last 30 days', async () => {
    const w = new World()
    const ago = (days: number): string => w.iso(w.now - days * DAY)
    const week = w.mention(w.item(), { postedAt: ago(7) })
    w.mention(w.item(), { postedAt: ago(40) })
    w.mention(w.item({ open: false }), { postedAt: ago(2) })
    const answered = w.item()
    w.say(answered, replyTo(w.mention(answered, { postedAt: ago(3) }), 'Because of X.'), { author: ME, bot: true })
    const stopped = w.item()
    w.mention(stopped, { postedAt: ago(3) })
    w.say(stopped, 'stop', { at: ago(2) })
    const told = w.item()
    const waits = w.mention(told, { postedAt: ago(1) })
    w.say(told, replyTo(waits, 'Until 14:00 UTC.', 'seat'), { author: ME, bot: true })
    expect((await w.cycle()).on.sort()).toEqual([week.id, waits.id].sort())
    expect(w.listings).toEqual([{ repo: 'o/r', since: w.iso(w.now - 30 * DAY), open: true }])
    expect(w.state!.watermark).toBe(w.iso())
  })

  it('still leaves out a stopped mention whose item it could read only at a later cycle', async () => {
    const w = new World()
    const item = w.item()
    const m = w.mention(item)
    w.say(item, 'stop')
    w.fails.add('comments')
    await w.cycle()
    expect(w.waiting).toEqual([m.id])
    w.fails.clear()
    expect((await w.cycle(120)).on).toEqual([])
    expect(w.waiting).toEqual([])
  })

  it('rebuilds again after a listing failed, and only holds a waiting mention that somebody then stops', async () => {
    const w = new World(sourcesIn('o/r', 'o/s'))
    const item = w.item()
    const m = w.mention(item)
    w.fails.add('list o/s')
    w.holds = [{ cause: 'slots' }]
    await w.cycle()
    expect(w.state).toEqual({ waiting: [expect.objectContaining({ id: m.id })] })
    w.say(item, 'stop')
    w.fails.clear()
    w.holds = []
    expect(await w.cycle()).toMatchObject({ on: [], report: { held: [{ cause: 'stop' }] } })
    expect((await w.cycle(60)).on).toEqual([m.id])
  })
})

describe('an answered mention', () => {
  // @scenario directed-interaction: Two cycles do not answer one mention
  // @scenario directed-interaction: A mention a run is answering is skipped, not held
  // @scenario directed-interaction: A lost state branch does not start a second run in the same process
  // @scenario directed-interaction: A run that replies after the cycle's read starts no second run
  it('gets no second run while one of the process has it or once one answered it, the state branch lost included', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    expect((await w.cycle()).on).toEqual([m.id])
    expect(w.runs.begin(m, { removals: [] })).toBe(true)
    w.holds = [{ cause: 'seat', back: { at: w.iso(), approximate: false } }]
    w.state = undefined
    expect((await w.cycle()).on).toEqual([])
    expect(w.posts).toEqual([])
    expect(w.waiting).toEqual([m.id])
    expect(w.runs.begin(m, { removals: [] })).toBe(false)
    w.runs.end(m.id, 'answered', w.iso())
    expect(w.runs.begin(m, { removals: [] })).toBe(false)
    w.holds = []
    expect((await w.cycle()).on).toEqual([])
    expect(w.waiting).toEqual([])
  })

  it('may get another run after one that left it waiting', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    await w.cycle()
    w.runs.begin(m, { removals: [] })
    w.runs.end(m.id, 'waiting', w.iso())
    expect((await w.cycle()).on).toEqual([m.id])
    expect(w.runs.begin(m, { removals: [] })).toBe(true)
  })

  // @scenario directed-interaction: A run cut off before replying is not the answer
  it('is handed on again after the process that was answering it died', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    await w.cycle()
    w.runs.begin(m, { removals: [] })
    w.start()
    expect((await w.cycle()).on).toEqual([m.id])
  })

  // @scenario directed-interaction: A run row saying it replied answers the mention before the reply is seen
  // @scenario directed-interaction: An edit to an answered mention is not a new request
  it('is settled by its row, and an edit asks nothing new', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.settledRows.add(m.id)
    expect((await w.cycle()).on).toEqual([])
    expect(w.waiting).toEqual([])
    Object.assign(m, { changedAt: w.iso(), text: '@igor-backend and also this?' })
    expect((await w.cycle()).on).toEqual([])
  })

  // @scenario directed-interaction: A reply makes the mention answered
  it.each<[string, (m: Mention) => string, string, boolean]>([
    ['its own link', (m) => replyTo(m, 'yes'), ME, true],
    ['its link in a renamed repository', (m) => replyTo({ link: m.link.replace('o/r', 'o/new') }, 'yes'), ME, true],
    ['another mention’s link', (m) => replyTo({ link: `${m.link}1` }, 'yes'), ME, false],
    ['its link further down', (m) => `I said:\nIn reply to ${m.link}`, ME, false],
    ['its link, by somebody else', (m) => replyTo(m, 'yes'), 'mallory', false],
    ['its link, with a wait marker further down', (m) => replyTo(m, 'yes <!-- igor:waits:seat -->'), ME, true],
  ])('is one that a reply opens with %s', async (_name, body, author, answered) => {
    const w = await World.started()
    const item = w.item()
    const m = w.mention(item)
    w.say(item, body(m), { author })
    expect((await w.cycle()).on).toEqual(answered ? [] : [m.id])
  })
})

describe('a public or internal store', () => {
  // @scenario directed-interaction: A mention whose visibility cannot be read holds the watermark on a public store
  // @scenario directed-interaction: An internal store keeps a mention of unknown visibility off its state branch
  // @scenario directed-interaction: A new mention whose repository's visibility stays unreadable for a day is moved past
  it.each(['public', 'internal'] as const)('keeps a new mention of unknown visibility off a %s store’s branch, and passes it after a day', async (store) => {
    const w = await World.started((x) => { x.store = store; x.visibility['o/r'] = store })
    w.now += 5 * MINUTE
    const m = w.mention(w.item())
    w.visibility['o/r'] = 'failed'
    await w.cycle(5)
    expect(w.state).toEqual({ watermark: w.iso(Date.parse(m.changedAt) - 1000), waiting: [] })
    await w.cycle(23 * 60)
    expect(Date.parse(w.state!.watermark!)).toBeLessThan(Date.parse(m.changedAt))
    const { report } = await w.cycle(60)
    expect(report.passed).toEqual([m.link])
    expect(w.state!.watermark).toBe(w.iso())
    expect(JSON.stringify(w.writes)).not.toContain(m.id)
    expect([...w.released, ...w.posts]).toEqual([])
  })

  it('answers a new mention once its repository’s visibility is read', async () => {
    const w = await World.started((x) => { x.store = 'public'; x.visibility['o/r'] = 'public' })
    const m = w.mention(w.item())
    w.visibility['o/r'] = 'failed'
    await w.cycle(60)
    w.visibility['o/r'] = 'public'
    expect((await w.cycle(60)).on).toEqual([m.id])
  })

  it('rebuilds again while it keeps a mention off the branch', async () => {
    const w = new World()
    w.store = 'public'
    w.visibility['o/r'] = 'failed'
    const m = w.mention(w.item())
    await w.cycle()
    expect(w.state).toEqual({ waiting: [] })
    w.visibility['o/r'] = 'public'
    expect((await w.cycle()).on).toEqual([m.id])
  })

  // @scenario directed-interaction: A waiting mention of unknown visibility stays waiting
  // @scenario directed-interaction: A public store's waiting mention of unknown visibility is not released
  // The visibility is that of the mention's repository. Dropped is not released: no row records it.
  // @scenario directed-interaction: A waiting mention whose repository's visibility stays unreadable for a day is dropped
  it('keeps a waiting mention of unknown visibility, its clock off the branch, and drops it after a day', async () => {
    const w = await World.started((x) => { x.store = 'public'; x.visibility['o/r'] = 'public' })
    const m = w.mention(w.item())
    w.holds = [{ cause: 'slots' }]
    await w.cycle()
    w.visibility['o/r'] = 'failed'
    w.writers.clear()
    w.holds = [{ cause: 'share' }]
    expect(await w.cycle()).toMatchObject({ on: [], report: { released: [], dropped: [] } })
    expect(w.waiting).toEqual([m.id])
    expect(w.state!.waiting[0]).not.toHaveProperty('failing')
    expect((await w.cycle(24 * 60)).report.dropped).toEqual([m.link])
    expect(w.waiting).toEqual([])
    expect([...w.released, ...w.posts]).toEqual([])
  })

  // @scenario directed-interaction: A private repository's mention with a public store holds nothing
  // Such a mention is neither handed on, held nor kept waiting, and it does not hold the watermark back.
  // @scenario directed-interaction: A private repository's mention with an internal store is dropped
  // @scenario directed-interaction: An internal repository's mention with an internal store is answered
  it.each([
    ['public', 'private', false], ['public', 'internal', false], ['internal', 'private', false], ['internal', 'internal', true],
  ] as const)('under a %s store, a mention in a repository that is %s is answered: %s', async (store, repo, answered) => {
    const w = await World.started((x) => { x.store = store; x.visibility['o/r'] = repo })
    const m = w.mention(w.item())
    const { on, report } = await w.cycle()
    expect(on).toEqual(answered ? [m.id] : [])
    expect(report.dropped).toEqual(answered ? [] : [m.link])
    expect(w.waiting).toEqual(answered ? [m.id] : [])
    expect(w.released).toEqual([])
    expect(Date.parse(w.state?.watermark ?? '')).toBeGreaterThan(Date.parse(m.changedAt))
    expect(w.reads.includes('comments')).toBe(answered)
  })

  // @scenario directed-interaction: A waiting mention whose lore store turns public is dropped
  it('drops a waiting mention of a private repository once the store turns public', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.holds = [{ cause: 'slots' }]
    await w.cycle()
    w.store = 'public'
    expect((await w.cycle()).report.dropped).toEqual([m.link])
    expect(w.waiting).toEqual([])
    expect([...w.released, ...w.posts]).toEqual([])
  })
})

describe('a held mention', () => {
  const seat: Hold = { cause: 'seat', back: { at: '2026-12-01T14:00:00Z', approximate: false } }
  const pause: Hold = { cause: 'rule', why: 'a seat’s token is unset' }

  // @scenario directed-interaction: Each reply is given once
  // @scenario directed-interaction: A mention told the hour a seat is back is told of a later pause
  // @scenario directed-interaction: A mention told of a seat is told of the share once the seat returns
  // @scenario directed-interaction: A wait reply is not an answer
  // @scenario directed-interaction: A mention held for a pause is answered once the pause ends
  it('is told why it waits once for each highest cause, and answered once none holds it', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.holds = [seat]
    await w.cycle()
    expect(w.posts).toEqual([expect.stringContaining(`In reply to ${m.link} `)])
    expect(w.posts[0]).toContain('2026-12-01 at 14:00 UTC')
    await w.cycle()
    expect(w.posts).toHaveLength(1)
    w.holds = [{ cause: 'share' }]
    await w.cycle()
    expect(w.posts).toHaveLength(2)
    w.holds = [{ cause: 'slots' }, { cause: 'share' }, seat, pause]
    await w.cycle()
    await w.cycle()
    expect(w.posts).toHaveLength(3)
    expect(w.posts[2]).toContain('paused (a seat’s token is unset)')
    w.holds = []
    expect((await w.cycle()).on).toEqual([m.id])
  })

  // @scenario directed-interaction: A mention held for both a seat and a pause gets only the pause reply
  // @scenario directed-interaction: A mention held through a pause gets the seat reply once the pause lifts
  it('gets the seat reply only once the pause above it lifts', async () => {
    const w = await World.started()
    w.mention(w.item())
    w.holds = [seat, pause]
    await w.cycle()
    expect(w.posts.map((p) => p.split('\n')[0]!.split('waits:')[1])).toEqual(['rule -->'])
    w.holds = [seat]
    await w.cycle()
    expect(w.posts.map((p) => p.split('\n')[0]!.split('waits:')[1])).toEqual(['rule -->', 'seat -->'])
  })

  // @scenario directed-interaction: No hour, no reply
  // @scenario directed-interaction: Full slots get no reply
  it('is told nothing for an unknown hour, full slots or a rule on its item alone', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    for (const hold of [{ cause: 'seat' }, { cause: 'slots' }, { cause: 'rule' }] as const) {
      w.holds = [hold]
      expect((await w.cycle()).report.held).toEqual([{ link: m.link, cause: hold.cause, replied: false }])
    }
    expect(w.posts).toEqual([])
    expect(w.waiting).toEqual([m.id])
  })

  it('has its reply worded for each cause', () => {
    const role = roleNamed('backend')
    expect(CAUSES).toEqual(['stop', 'rule', 'seat', 'share', 'slots'])
    // @scenario directed-interaction: The wait for the share is told
    expect(waitText(role, { cause: 'share' })).toContain('until there is room again')
    // @scenario directed-interaction: An uncertain reset time is marked approximate
    expect(waitText(role, { cause: 'seat', back: { at: '2026-12-01T14:05:00Z', approximate: true } })).toContain('about 2026-12-01 at 14:05 UTC')
    // @scenario directed-interaction: A role stopped by another rule says why
    expect(waitText(role, { cause: 'rule', why: 'its budget is being changed' })).toContain('paused (its budget is being changed)')
  })

  it('waits on where its reply could not be posted, and is told at the next cycle', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.holds = [seat]
    w.fails.add('reply')
    expect((await w.cycle()).report).toMatchObject({ held: [{ replied: false }], failures: [expect.stringContaining(m.link)] })
    w.fails.clear()
    await w.cycle()
    expect(w.posts).toHaveLength(1)
  })
})

describe('a role that answers no mention', () => {
  // @scenario directed-interaction: A mention waiting when the share becomes 0 takes the ignored path
  // @scenario directed-interaction: A conversation share of 0 turns answering off
  // @scenario directed-interaction: A role that may not comment handles no mention
  it.each([{ conversationShare: 0 }, { allow: [] }])('%o drops what waits, names it, and posts and records nothing', async (over) => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.holds = [{ cause: 'slots' }]
    await w.cycle()
    w.start(over)
    w.holds = [{ cause: 'share' }]
    const { on, report } = await w.cycle()
    expect(on).toEqual([])
    expect(report.stoppedWaiting).toEqual([m.link])
    expect(w.waiting).toEqual([])
    w.mention(w.item())
    await w.cycle()
    expect(w.waiting).toEqual([])
    expect([...w.posts, ...w.released]).toEqual([])
  })
})

describe('who may ask', () => {
  // @scenario directed-interaction: Authority is read per repository
  it('is read for the mention’s own repository', async () => {
    const w = await World.started(undefined, sourcesIn('o/r', 'o/s'))
    const mayWrite: string[] = []
    const surface = w.surface()
    w.surface = () => ({ ...surface, mayWrite: async (repo, login) => (mayWrite.push(`${repo} ${login}`), repo === 'o/r') })
    w.start()
    const here = w.mention(w.item())
    w.mention(w.item({ repo: 'o/s' }))
    expect((await w.cycle()).on).toEqual([here.id])
    expect(mayWrite.sort()).toEqual(['o/r wren', 'o/s wren'])
  })

  // @scenario directed-interaction: A store reviewer without write access is not authority
  it('is not a reviewer of the lore store who cannot write to the repository', async () => {
    const w = await World.started(undefined, { reviewers: ['rhea'] })
    w.mention(w.item(), { author: 'rhea' })
    expect((await w.cycle()).on).toEqual([])
    expect(w.waiting).toEqual([])
  })
})

describe('which items a mention is taken from', () => {
  // @scenario directed-interaction: A private repository's mention under a public store opens no condition
  // No row about it is written, and conditions are read from rows.
  it('takes none from a private repository under a public store, and writes nothing that names it', async () => {
    const w = await World.started((x) => { x.store = 'public'; x.visibility['o/r'] = 'private' })
    const m = w.mention(w.item())
    const { on, report } = await w.cycle()
    expect(on).toEqual([])
    expect(report.dropped).toEqual([m.link])
    expect(w.released).toEqual([])
    expect(JSON.stringify(w.writes)).not.toMatch(/o\/r|comment:/)
  })

  // @scenario directed-interaction: Mentioned on an item discovery would not return
  it('takes one from an item outside the role’s query', async () => {
    const w = await World.started(undefined, { sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue label:backend' }] })
    const m = w.mention(w.item())
    expect((await w.cycle()).on).toEqual([m.id])
  })

  // @scenario directed-interaction: A mention on a repository the role does not work in
  it('reads no repository but its sources and those the App has something open in', async () => {
    const w = await World.started()
    w.mention(w.item({ repo: 'o/elsewhere' }))
    expect((await w.cycle()).on).toEqual([])
    expect(new Set(w.listings.map((l) => l.repo))).toEqual(new Set(['o/r']))
  })

  // @scenario directed-interaction: A lost state branch loses a mention in a repository no longer read
  it('does not find again a mention that waited in a repository it no longer reads', async () => {
    const w = await World.started()
    w.opened = [{ repo: 'o/other', oldest: w.iso() }]
    const m = w.mention(w.item({ repo: 'o/other' }))
    w.holds = [{ cause: 'slots' }]
    await w.cycle()
    expect(w.waiting).toEqual([m.id])
    w.opened = [{ repo: 'o/other', oldest: w.opened[0]!.oldest, closed: w.iso() }]
    w.state = undefined
    w.holds = []
    expect((await w.cycle()).on).toEqual([])
    expect(w.waiting).toEqual([])
  })

  // @scenario directed-interaction: A mention whose unanswerable row was lost gets one more run
  it('hands on again a mention whose unanswerable row was lost with the state branch', async () => {
    const w = await World.started()
    const m = w.mention(w.item())
    w.settledRows.add(m.id)
    expect((await w.cycle()).on).toEqual([])
    w.settledRows.clear()
    w.state = undefined
    expect((await w.cycle()).on).toEqual([m.id])
  })

  // @scenario directed-interaction: A fourth question is answered
  it('takes a fourth question on an item whose first three were answered', async () => {
    const w = await World.started()
    const item = w.item()
    for (let n = 1; n <= 4; n += 1) {
      const m = w.mention(item)
      expect((await w.cycle()).on, `question ${n}`).toEqual([m.id])
      w.say(item, replyTo(m, 'Because of X.'), { author: ME, bot: true })
      await w.cycle()
    }
  })
})

// @scenario directed-interaction: A role cannot change the mentions source's timing
it('keeps its margin, look-back and 24 hours whatever intervals the role sets', async () => {
  const w = new World({ settleSeconds: 9000, cooldownMinutes: 9000, pollMinutes: 900 })
  await w.cycle()
  expect(w.listings.at(-1)!.since).toBe(w.iso(w.now - 30 * DAY))
  const m = w.mention(w.item())
  w.fails.add('access')
  await w.cycle()
  expect(w.listings.at(-1)!.since).toBe(w.iso(w.now - 10 * MINUTE - 150_000))
  expect((await w.cycle(23 * 60)).report.released).toEqual([])
  expect((await w.cycle(60)).report.released).toMatchObject([{ link: m.link }])
})

describe('two things in the same second', () => {
  it('holds a mention for a stop said in the second the cycle began', async () => {
    const w = await World.started()
    const item = w.item()
    w.mention(item)
    w.now += 10 * MINUTE
    w.say(item, 'stop')
    expect((await w.source.cycle()).handedOn).toEqual([])
  })

  it('does not take a label put back in the second it was removed as lifting the removal', async () => {
    const w = await World.started()
    const item = w.item()
    item.discussion.removals.push({ id: 5, at: w.iso() })
    item.discussion.handedOver.push(w.iso())
    w.mention(item)
    expect((await w.cycle()).on).toEqual([])
  })
})

describe('a store that turns public, or a repository nobody can see for a while', () => {
  it('takes the clock of failed visibility reads off the branch', async () => {
    const w = await World.started()
    w.mention(w.item())
    w.visibility['o/r'] = 'failed'
    await w.cycle()
    expect(w.state!.waiting[0]).toHaveProperty('failing.visibility')
    w.store = 'public'
    await w.cycle()
    expect(w.state!.waiting[0]).not.toHaveProperty('failing')
  })

  const waitingInPublic = async (): Promise<{ w: World; m: Mention }> => {
    const w = await World.started((x) => { x.store = 'public'; x.visibility['o/r'] = 'public' })
    const m = w.mention(w.item())
    w.holds = [{ cause: 'slots' }]
    await w.cycle()
    return { w, m }
  }

  it('starts the 24 hours again once a read succeeds', async () => {
    const { w, m } = await waitingInPublic()
    w.visibility['o/r'] = 'failed'
    await w.cycle()
    w.visibility['o/r'] = 'public'
    await w.cycle(60)
    w.visibility['o/r'] = 'failed'
    expect((await w.cycle(24 * 60)).report.dropped).toEqual([])
    expect(w.waiting).toEqual([m.id])
  })

  it('ends the wait of an answered mention all the same', async () => {
    const { w, m } = await waitingInPublic()
    w.settledRows.add(m.id)
    w.visibility['o/r'] = 'failed'
    await w.cycle()
    expect(w.waiting).toEqual([])
  })

  // @scenario directed-interaction: A mention whose visibility cannot be read holds the watermark on a public store
  it('finds again a mention older than the watermark, in a repository that has just joined', async () => {
    const w = await World.started((x) => { x.store = 'public'; x.visibility['o/r'] = 'public' })
    w.opened = [{ repo: 'o/other', oldest: w.iso(w.now - 5 * HOUR) }]
    const m = w.mention(w.item({ repo: 'o/other' }), { changedAt: w.iso(w.now - 2 * HOUR) })
    w.visibility['o/other'] = 'failed'
    expect((await w.cycle()).on).toEqual([])
    expect(Date.parse(w.state!.watermark!)).toBeLessThan(Date.parse(m.changedAt))
    w.visibility['o/other'] = 'public'
    expect((await w.cycle()).on).toEqual([m.id])
  })

  it('starts new 24 hours for a mention found again days after it was passed by', async () => {
    const w = await World.started((x) => { x.store = 'public'; x.visibility['o/r'] = 'failed' })
    const m = w.mention(w.item())
    await w.cycle()
    expect((await w.cycle(25 * 60)).report.passed).toEqual([m.link])
    w.visibility['o/r'] = 'public'
    await w.cycle(5 * 24 * 60)
    m.changedAt = w.iso()
    w.visibility['o/r'] = 'failed'
    expect((await w.cycle(10)).report.passed).toEqual([])
    w.visibility['o/r'] = 'public'
    expect((await w.cycle(10)).on).toEqual([m.id])
  })

  it('never moves the watermark past the start of the listings', async () => {
    const w = await World.started((x) => { x.store = 'public'; x.visibility['o/r'] = 'failed' })
    w.mention(w.item(), { changedAt: w.iso(w.now + 20 * MINUTE) })
    await w.cycle()
    expect(w.state!.watermark).toBe(w.iso())
  })
})

it('reads back a repository that left the reads and joins again', async () => {
  const w = await World.started()
  w.opened = [{ repo: 'o/other', oldest: w.iso() }]
  await w.cycle()
  w.opened = []
  await w.cycle()
  w.opened = [{ repo: 'o/other', oldest: w.iso(w.now - 5 * HOUR) }]
  await w.cycle()
  expect(w.listings.at(-1)).toEqual({ repo: 'o/other', since: w.opened[0]!.oldest, open: false })
})

it('lists no source on another tracker', async () => {
  const w = await World.started(undefined, { sources: [{ tracker: 'github', repo: 'o/r' }, { tracker: 'linear', repo: 'o/linear' }] } as never)
  await w.cycle()
  expect(new Set(w.listings.map((l) => l.repo))).toEqual(new Set(['o/r']))
})

// @scenario directed-interaction: A stop holds back answers too
it('holds a mention for a stop said between the start of the cycle and its read of the item', async () => {
  const w = await World.started()
  const item = w.item()
  w.mention(item)
  w.now += 10 * MINUTE
  w.now += 5_000
  w.say(item, 'stop')
  w.now -= 5_000
  w.holds = [{ cause: 'share' }]
  const { handedOn, report } = await w.source.cycle()
  expect(handedOn).toEqual([])
  expect(report.held[0]).toMatchObject({ cause: 'stop', replied: false })
})

it('reads a joining repository back again where the state could not be written', async () => {
  const w = await World.started()
  w.opened = [{ repo: 'o/other', oldest: w.iso(w.now - 5 * HOUR) }]
  const m = w.mention(w.item({ repo: 'o/other' }), { changedAt: w.iso(w.now - 2 * HOUR) })
  w.holds = [{ cause: 'slots' }]
  w.fails.add('write')
  await w.cycle()
  w.fails.delete('write')
  w.holds = []
  expect((await w.cycle()).on).toEqual([m.id])
})

it.each([[0], [1]])('says that the role is paused, whichever order the holds come in: %i', async (first) => {
  const w = await World.started()
  w.mention(w.item())
  const holds = [{ cause: 'rule' as const }, { cause: 'rule' as const, why: 'role:web:commands' }]
  w.holds = first === 0 ? holds : holds.reverse()
  await w.cycle()
  expect(w.posts).toHaveLength(1)
})

// @scenario directed-interaction: A label taken off after a mention keeps a rebuild from handing it on
it('rebuilds no mention that the label\'s removal follows, though no run held a claim', async () => {
  const w = new World()
  const item = w.item()
  w.mention(item)
  w.now += MINUTE
  item.discussion.removals.push({ id: 6, at: w.iso(), unclaimed: true })
  expect((await w.cycle(24 * 60)).on).toEqual([])
  expect(w.waiting).toEqual([])
})

describe('a label taken off during a run that answers', () => {
  const on = (id: string, native = '1', repoId = 9) => ({ id, native, repoId })
  const at = (second: number): string => new Date(second * 1000).toISOString()
  const off = (second: number) => ({ id: 3, at: at(second), unclaimed: true as const })
  const NONE = { removals: [] }

  it('is on the item of that run, not on one with its number in another repository', () => {
    const runs = new AnswerRuns()
    runs.begin(on('a'), NONE)
    expect([on('b'), on('b', '2'), on('b', '1', 10)].map((m) => runs.during(off(1), m))).toEqual([true, false, false])
  })

  it('counts up to the second the run ended, in each run of one mention', () => {
    const runs = new AnswerRuns()
    runs.begin(on('a'), NONE)
    runs.end('a', 'waiting', at(1))
    expect([1, 2].map((s) => runs.during(off(s), on('b')))).toEqual([true, false])
    runs.begin(on('a'), NONE)
    runs.end('a', 'answered', at(9))
    expect([9, 10].map((s) => runs.during(off(s), on('b')))).toEqual([true, false])
  })

  it('counts while that run works, though another has ended', () => {
    const runs = new AnswerRuns()
    runs.begin(on('a', '1'), NONE)
    runs.begin(on('b', '2'), NONE)
    runs.end('b', 'answered', at(5))
    expect([on('c', '1'), on('c', '2')].map((m) => runs.during(off(9), m))).toEqual([true, false])
  })

  it('is a stop that a go-ahead lifts, so the go-ahead gets no answer', async () => {
    const w = await World.started(undefined, { cooldownMinutes: 60 })
    const item = w.item()
    w.runs.begin(on('a', item.native), NONE)
    item.discussion.removals.push({ id: 3, at: w.iso(), unclaimed: true })
    w.now += MINUTE
    w.runs.end('a', 'answered', w.iso())
    w.mention(item, { text: '@igor-backend go ahead' })
    expect(await w.cycle(1)).toMatchObject({ on: [], report: { held: [] } })
  })

  it('is still such a stop where a cycle first reads the go-ahead long after the cooldown', async () => {
    const w = await World.started(undefined, { cooldownMinutes: 60 })
    const item = w.item()
    w.runs.begin(on('a', item.native), NONE)
    item.discussion.removals.push({ id: 3, at: w.iso(), unclaimed: true })
    w.now += MINUTE
    w.runs.end('a', 'answered', w.iso())
    w.mention(item, { text: '@igor-backend go ahead' })
    w.now += 48 * 60 * MINUTE
    w.runs.begin(on('b', '77'), NONE)
    w.runs.end('b', 'answered', w.iso())
    expect(await w.cycle(1)).toMatchObject({ on: [], report: { held: [], passed: [] } })
  })
})

it('rebuilds a mention that only the Igor\'s own receipt for an earlier stop follows', async () => {
  const w = new World()
  const item = w.item()
  item.discussion.removals.push({ id: 6, at: w.iso() })
  w.now += MINUTE
  const m = w.mention(item)
  w.now += 2 * MINUTE
  w.say(item, 'Stopped.\n\n<!-- igor:stopped -->', { author: 'igor-backend[bot]', bot: true })
  await w.cycle()
  expect(w.waiting).toEqual([m.id])
})

it('answers a go-ahead posted once the label was back, though the label is put on again later', async () => {
  const w = await World.started()
  const item = w.item()
  w.say(item, '@igor-backend stop')
  w.now += MINUTE
  item.discussion.handedOver.push(w.iso())
  w.now += MINUTE
  const m = w.mention(item, { text: '@igor-backend go ahead and tell me why this fails' })
  w.holds = [{ cause: 'slots' }]
  await w.cycle()
  item.discussion.handedOver.push(w.iso())
  w.holds = []
  expect((await w.cycle(24 * 60)).on).toEqual([m.id])
})

it('reads a go-ahead that lifts a stop as one, though the repository is renamed between two reads of a cycle', async () => {
  const w = await World.started()
  const item = w.item()
  w.say(item, '@igor-backend stop')
  w.now += MINUTE
  w.mention(item, { text: '@igor-backend go ahead' })
  for (const c of item.discussion.comments) c.link = c.link!.replace('/o/r/', '/o/new/')
  expect((await w.cycle()).on).toEqual([])
  expect(w.waiting).toEqual([])
})

it('reads a go-ahead that lifted a stop as one, though the label was put on since', async () => {
  const w = await World.started()
  const item = w.item()
  w.say(item, '@igor-backend stop')
  w.now += MINUTE
  w.mention(item, { text: '@igor-backend go ahead' })
  w.now += MINUTE
  item.discussion.handedOver.push(w.iso())
  expect((await w.cycle()).on).toEqual([])
  expect(w.waiting).toEqual([])
})

// @scenario directed-interaction: A mention made just before the Igor's last item there closes is found
// The mention is in the repository where that item closed.
it('still reads a joining repository back where its first listing fails and its last item closes', async () => {
  const w = await World.started()
  const oldest = w.iso(w.now - 5 * HOUR)
  w.opened = [{ repo: 'o/other', oldest }]
  const m = w.mention(w.item({ repo: 'o/other' }), { changedAt: w.iso(w.now - 2 * HOUR) })
  w.fails.add('list o/other')
  await w.cycle()
  w.fails.clear()
  w.opened = [{ repo: 'o/other', oldest: w.opened[0]!.oldest, closed: w.iso() }]
  expect((await w.cycle()).on).toEqual([m.id])
})

it('names a rebuilt mention that was edited into a stop before its item could be read', async () => {
  const w = new World()
  const m = w.mention(w.item())
  w.fails.add('comments')
  await w.cycle()
  expect(w.waiting).toEqual([m.id])
  w.fails.clear()
  m.text = '@igor-backend stop'
  w.items[0]!.discussion.comments[0]!.body = m.text
  expect((await w.cycle()).report.released).toMatchObject([{ link: m.link }])
  expect(w.released).toEqual([m.id])
})
