import { describe, expect, it } from 'vitest'
import { runsOf, type SpendRecord } from '../src/budget.js'
import {
  CONDITION_DEFAULTS, conditionOf, conditionsFrom, decides, stops, type ClearsAtOnce, type Recorded,
} from '../src/conditions.js'

/** What the log means, row by row. Every list of rows here is in storage order. */

const MINUTE = 60_000
const NOW = Date.UTC(2030, 0, 1, 12)
const at = (minutesAgo: number) => new Date(NOW - minutesAgo * MINUTE).toISOString()

const ROLE = 'role:web:commands'
const SEAT = 'seat:fleet:credential'

/** A run row of role `web` on seat `fleet`. */
const run = (id: string, ago: number, over: Partial<SpendRecord> = {}): SpendRecord =>
  ({ id, at: at(ago), item: `o/r#${id}`, role: 'web', seat: 'fleet', costUsd: 0.1, ...over })
const met = (id: string, ago: number, over: Partial<SpendRecord> = {}) => run(id, ago, { cures: [ROLE], ...over })
const refused = (id: string, ago: number, token = 'A', over: Partial<SpendRecord> = {}) =>
  run(id, ago, { cures: [SEAT], tokenFingerprint: token, ...over })
const bid = (id: string, ago: number, occurrence: string, key = ROLE): SpendRecord =>
  ({ id, at: at(ago), kind: 'probe', key, occurrence, item: `o/r#${id}`, role: 'web' })
const voids = (probe: string, ago: number, key = ROLE): SpendRecord =>
  ({ id: `void-${probe}`, at: at(ago), kind: 'probe', void: true, key, probe })
const alive = (probe: string, ago: number, key = ROLE): SpendRecord =>
  ({ id: `alive-${probe}-${ago}`, at: at(ago), kind: 'keepalive', key, probe })
const judged = (occurrence: string, verdict: 'clear' | 'stop', probes: string[], key = ROLE): SpendRecord =>
  ({ id: `judged-${occurrence}-${verdict}`, at: at(1), kind: 'judgement', key, occurrence, verdict, probes })

/** Opened long enough ago that the first cooldown, 15 minutes, has passed. `o3` opened it. */
const opened = [met('o1', 300), met('o2', 290), met('o3', 280)]
const refusedOpen = [refused('o1', 300), refused('o2', 290), refused('o3', 280)]

const role = (rows: SpendRecord[]) => conditionOf(rows, ROLE, CONDITION_DEFAULTS, NOW)
const seat = (rows: SpendRecord[], token = 'A', clears?: ClearsAtOnce) =>
  conditionOf(rows, SEAT, CONDITION_DEFAULTS, NOW, token, clears)
/** The cooldown in force, in minutes. */
const cooldown = (c: Recorded | undefined) => (Date.parse(c!.probeAt!) - Date.parse(c!.last)) / MINUTE
const standing = (c: Recorded | undefined) => c?.probe?.standing.map((p) => p.id)

describe('which row starts a cooldown', () => {
  // @scenario stuck-conditions: The row that opens a condition is its first cooldown's occurrence row
  it('is the row that opens the condition, at first', () => {
    expect(role(opened)).toMatchObject({ state: 'due', count: 3, probe: { occurrence: 'o3', item: 'o/r#o3' } })
  })

  // @scenario stuck-conditions: One cure met by several Igors is one condition
  // To meet a cure is to run into the fault its key names, not to fix it.
  it('counts a cure five Igors met as one condition, with one recurrence', () => {
    const all = conditionsFrom([1, 2, 3, 4, 5].map((n) => met(`m${n}`, 10 - n)), CONDITION_DEFAULTS, NOW, () => undefined, {})
    expect(all).toHaveLength(1)
    expect(all[0]).toMatchObject({ count: 3, probe: { occurrence: 'm3' } })
  })

  // @scenario stuck-conditions: A condition still present backs off further
  it('is the probe run that met it again, for a longer cooldown', () => {
    const c = role([...opened, bid('p', 200, 'o3'), met('r', 5, { probes: ['p'] })])
    expect(c).toMatchObject({ state: 'open', count: 4, probe: { occurrence: 'r' } })
    expect(cooldown(c)).toBe(30)
  })

  it('doubles each cooldown up to the ceiling', () => {
    const rows = [...opened]
    let occurrence = 'o3'
    for (let i = 0; i < 12; i++) {
      rows.push(bid(`p${i}`, 200, occurrence), met(`r${i}`, 200, { probes: [`p${i}`] }))
      occurrence = `r${i}`
    }
    expect(role(rows)!.count).toBe(15)
    expect(cooldown(role(rows))).toBe(360)
  })

  // @scenario stuck-conditions: Two meeting run rows at midnight start one cooldown
  // At midnight the two rows can be stored in either order, whichever run ended first.
  it.each([['r1', 'r2'], ['r2', 'r1']])('is the first of two meeting probe runs, %s before %s, as one recurrence', (x, y) => {
    const rows: Record<string, SpendRecord> = { r1: met('r1', 5, { probes: ['p1'] }), r2: met('r2', 4, { probes: ['p2'] }) }
    const log = [...opened, bid('p1', 200, 'o3'), bid('p2', 199, 'o3'), rows[x]!, rows[y]!]
    expect(role(log)).toMatchObject({ count: 4, probe: { occurrence: x } })
    expect(cooldown(role(log))).toBe(30)
    for (const named of ['r1', 'r2']) expect(role([...log, bid('next', 1, named)])!.probe!.holder).toMatchObject({ id: 'next', current: true })
  })

  // @scenario stuck-conditions: A meeting run row accepted late ahead of the occurrence row replaces it
  it('is replaced by a meeting probe run filed ahead of it, and a bid naming either still counts', () => {
    const bids = [...opened, bid('p1', 200, 'o3'), bid('p2', 199, 'o3')]
    const second = met('r2', 100, { probes: ['p2'] })
    expect(role([...bids, second])!.probe!.occurrence).toBe('r2')
    const after = [...bids, met('r1', 101, { probes: ['p1'] }), second, bid('q', 1, 'r2')]
    expect(role(after)!.probe).toMatchObject({ occurrence: 'r1', holder: { id: 'q', current: true } })
  })

  // @scenario stuck-conditions: A probe run's later meeting row starts no cooldown
  it('is never a later row of the same probe run', () => {
    const c = role([...opened, bid('p', 200, 'o3'), met('r', 100, { probes: ['p'] }), met('again', 5, { probes: ['p'] })])
    expect(c).toMatchObject({ count: 4, last: at(100), probe: { occurrence: 'r' } })
  })
})

describe('what ends a probe row', () => {
  const taken = [...opened, bid('p', 6, 'o3')]

  // @scenario stuck-conditions: A probe is taken once
  // @scenario stuck-conditions: A probe item under way keeps other Igors from taking one
  it('is nothing yet, so it holds the scope', () => {
    const c = role(taken)
    expect(c?.state).toBe('probing')
    expect(conditionsFrom(taken, CONDITION_DEFAULTS, NOW, () => undefined, {}).map(stops)).toEqual([true])
    expect(decides(c, 'p')).toBe(true)
  })

  // @scenario stuck-conditions: A void ends only the row it names
  it('is a void row naming it, and one naming another probe row leaves it', () => {
    const two = [...taken, { ...bid('q', 5, 'o3'), item: 'o/r#p' }]
    expect(standing(role([...two, voids('q', 4)]))).toEqual(['p'])
    expect(role([...two, voids('q', 4)])!.state).toBe('probing')
    expect(role([...two, voids('q', 4), voids('p', 3)])!.state).toBe('due')
  })

  // @scenario stuck-conditions: A void row that lands ahead of the probe row it names still ends it
  it('is a void row that landed ahead of it', () => {
    expect(role([...opened, voids('p', 5), bid('p', 6, 'o3')])).toMatchObject({ state: 'due', probe: { standing: [] } })
  })

  // @scenario stuck-conditions: A run that began before the probe row does not end it
  it('is no run row that does not name it, even of its own item', () => {
    expect(role([...taken, run('early', 5, { item: 'o/r#p' })])!.state).toBe('probing')
  })

  // @scenario stuck-conditions: An end accepted late into yesterday's partition is read
  it.each([['a void row', voids('p', 5)], ['a run row', run('r', 5, { probes: ['p'], workerless: true })]])(
    'is %s accepted late into the day before, once a read shows it', (_, end) => {
      const today = met('elsewhere', 4, { role: 'docs', cures: ['role:docs:commands'] })
      expect(standing(role([...taken, today]))).toEqual(['p'])
      expect(standing(role([...taken, end, today]))).toEqual([])
    },
  )

  // @scenario stuck-conditions: A probe row nobody is taking does not hold the scope
  // Every probe row here has ended, by a void row or by its run's row.
  it('leaves the next item free to probe once every row has one', () => {
    const rows = [...taken, bid('q', 5, 'o3'), bid('s', 5, 'o3'), voids('q', 4), voids('s', 4), run('r', 3, { probes: ['p'], stopped: true })]
    expect(role(rows)).toMatchObject({ state: 'due', probe: { standing: [] } })
  })

  // @scenario stuck-conditions: Two Igors void one stale row
  // The rules never look at how old the row was, so the test needn't make it stale.
  it('is the first of two void rows, and the second changes nothing', () => {
    const once = [...taken, voids('p', 2)]
    expect(role([...once, { ...voids('p', 1), id: 'second' }])).toEqual(role(once))
  })

  // @scenario stuck-conditions: A stale row holds its scope until a void row lands
  it('is never its age alone', () => {
    expect(role([...opened, bid('p', 200, 'o3')])).toMatchObject({ state: 'probing', probe: { holder: { newest: NOW - 200 * MINUTE } } })
  })

  it('is dated by its newest keepalive', () => {
    const c = role([...opened, bid('p', 200, 'o3'), alive('p', 100), alive('p', 105), alive('other', 1)])
    expect(c!.probe!.holder!.newest).toBe(NOW - 100 * MINUTE)
  })
})

describe('which probe row decides', () => {
  // @scenario stuck-conditions: Storage order, not stamps, picks the deciding row
  // @scenario stuck-conditions: A row that lands later does not change who decides
  // @scenario stuck-conditions: The first of two bids in the log wins
  it('is the first in storage order, whatever the stamps say', () => {
    const c = role([...opened, bid('a', 5, 'o3'), bid('b', 9, 'o3')])
    expect(decides(c, 'a')).toBe(true)
    expect(decides(c, 'b')).toBe(false)
  })

  // @scenario stuck-conditions: A probe row of an earlier cooldown holds the scope after a later occurrence
  // @scenario stuck-conditions: A probe held by an earlier cooldown's row is not due
  it('is none of a new cooldown while one of an earlier cooldown stands', () => {
    const rows = [...opened, bid('p', 200, 'o3'), bid('late', 199, 'o3'), met('r', 100, { probes: ['p'] })]
    expect(role(rows)).toMatchObject({ state: 'probing', probe: { occurrence: 'r', holder: { id: 'late', current: false } } })
    const and = [...rows, bid('q', 5, 'r')]
    expect(decides(role(and), 'late')).toBe(false)
    expect(decides(role(and), 'q')).toBe(false)
    expect(decides(role([...and, voids('late', 1)]), 'q')).toBe(true)
  })

  // @scenario stuck-conditions: A probe is due once its cooldown passes with nothing holding the scope
  it('is asked for only once the cooldown has passed', () => {
    const recent = [met('o1', 30), met('o2', 20), met('o3', 14)]
    expect(role(recent)!.state).toBe('open')
    expect(conditionOf(recent, ROLE, CONDITION_DEFAULTS, NOW + MINUTE)!.state).toBe('due')
  })

  // @scenario stuck-conditions: No bid follows a settling run row
  it('is none once a probe of the cooldown has shown an outcome', () => {
    const c = role([...opened, bid('p', 200, 'o3'), run('r', 100, { probes: ['p'] }), bid('q', 5, 'o3')])
    expect(decides(c, 'q')).toBe(false)
    expect(role([...opened, bid('p', 200, 'o3'), run('r', 100, { probes: ['p'] })])!.state).toBe('judging')
  })

  // @scenario stuck-conditions: A probe row filed after a new occurrence stays in its own cooldown
  it('is found by the occurrence a row names, not by where the row lies', () => {
    const c = role([...opened, bid('p', 200, 'o3'), met('r', 100, { probes: ['p'] }), bid('q', 99, 'o3')])
    expect(c!.probe!.holder).toMatchObject({ id: 'q', current: false })
    expect(c!.probe!.unjudged).toMatchObject([{ occurrence: 'o3', verdict: 'stop', probes: ['p', 'q'], ended: false }])
  })
})

describe('what a probe run settles', () => {
  const taken = [...opened, bid('p', 200, 'o3')]

  // @scenario stuck-conditions: A probe run meets its condition or counts as clearing by what it observes
  // @scenario stuck-conditions: A run row that is its probe row's end settles
  it('is what it observed: the condition again, or a run without it', () => {
    expect(role([...taken, met('r', 100, { probes: ['p'] })])!.probe!.unjudged).toMatchObject([{ verdict: 'stop' }])
    expect(role([...taken, run('r', 100, { probes: ['p'] })])!.probe!.unjudged)
      .toEqual([{ occurrence: 'o3', verdict: 'clear', probes: ['p'], ended: true }])
  })

  it('reads a command the sandbox denied as the condition met, where the run recorded no cures', () => {
    const c = role([...taken, run('r', 100, { probes: ['p'], denials: [{ cure: ROLE }] })])
    expect(c).toMatchObject({ count: 4, probe: { occurrence: 'r' } })
  })

  // @scenario stuck-conditions: A probe run that observes nothing settles nothing
  // @scenario stuck-conditions: A cooldown whose probe runs observed nothing gets no verdict
  it.each([
    ['no worker', run('r', 100, { probes: ['p'], workerless: true })],
    ['a refused credential, before any command', refused('r', 100, 'A', { probes: ['p'] })],
    ['a stop that ended it', met('r', 100, { probes: ['p'], stopped: true })],
  ])('is nothing on %s, so the probe is due again', (_, row) => {
    expect(role([...taken, row])).toMatchObject({ state: 'due', count: 3, probe: { unjudged: [], settled: false } })
  })

  // @scenario stuck-conditions: A probe worker killed before the model answers settles nothing
  // @scenario stuck-conditions: A run the model never answered keeps the count of refusals
  it('is nothing where the model never answered the worker', () => {
    const silent = run('r', 100, { probes: ['p'], unanswered: true })
    expect(role([...taken, silent])).toMatchObject({ state: 'due', count: 3, probe: { unjudged: [], standing: [] } })
    expect(role([...taken, { ...silent, cures: [ROLE] }])!.count).toBe(4)
    // An unanswered run that is no probe leaves the count as it was. An answered one resets it to zero.
    expect(role([opened[0]!, run('s', 290, { unanswered: true }), ...opened.slice(1)])!.count).toBe(3)
    expect(role([opened[0]!, run('s', 290), ...opened.slice(1)])?.count).not.toBe(3)
  })

  // @scenario stuck-conditions: A voided probe item settles nothing
  it('is nothing where its probe row was voided and no run followed', () => {
    expect(role([...taken, voids('p', 100)])).toMatchObject({ state: 'due', count: 3, probe: { unjudged: [] } })
  })

  // @scenario stuck-conditions: A run row after a void row naming its probe row settles nothing
  // @scenario stuck-conditions: A run row after a lapse settles nothing
  // In the log, a lapse is a void row that another Igor appended.
  it.each([met('r', 90, { probes: ['p'] }), run('r', 90, { probes: ['p'] })])('is nothing after a void row, whatever it saw', (row) => {
    expect(role([...taken, voids('p', 100), row])).toMatchObject({ state: 'due', count: 3, probe: { unjudged: [] } })
  })

  // @scenario stuck-conditions: A run row filed late ahead of the void row is its probe row's end
  // The run row landed last, but under the day before, so a reader meets it first.
  it('counts where it was filed ahead of the void row, though it landed after', () => {
    const rows = [...taken, met('r', 90, { probes: ['p'] }), voids('p', 100), bid('q', 80, 'o3'), run('rq', 70, { probes: ['q'] })]
    expect(role(rows)).toMatchObject({ count: 4, probe: { unjudged: [{ verdict: 'stop', probes: ['p', 'q'], ended: true }] } })
  })

  // @scenario stuck-conditions: A run row that lands before any void row settles
  it('counts however old the probe row was', () => {
    expect(role([...opened, bid('p', 279, 'o3'), met('r', 5, { probes: ['p'] })])!.count).toBe(4)
  })

  // @scenario stuck-conditions: A meeting probe run outweighs a clearing one
  // @scenario stuck-conditions: A meeting run that lands first still outweighs a clearing one
  it.each([[0, 1], [1, 0]])('is that the condition is still there, where one of two probes met it', (x, y) => {
    const ends = [met('r', 90, { probes: ['p'] }), run('rq', 80, { probes: ['q'] })]
    const c = role([...taken, bid('q', 199, 'o3'), ends[x]!, ends[y]!])
    expect(c).toMatchObject({ count: 4, probe: { unjudged: [{ verdict: 'stop', ended: true }] } })
    expect(cooldown(c)).toBe(30)
  })

  // @scenario stuck-conditions: A clearing run does not clear while another probe row is open
  it('waits for every probe of the cooldown', () => {
    const c = role([...taken, bid('q', 199, 'o3'), run('r', 90, { probes: ['p'] })])
    expect(c).toMatchObject({ state: 'probing', probe: { unjudged: [{ verdict: 'clear', ended: false }] } })
  })
})

describe('a stopped scope counts nothing but its probes', () => {
  // @scenario stuck-conditions: A run's row whose append raced the stop counts as nothing
  it.each([met('late', 270), run('late', 270)])('not a run whose row raced the stop', (row) => {
    expect(role([...opened, row])).toEqual(role(opened))
  })

  // @scenario stuck-conditions: A check row that clears nothing counts as nothing
  it('not a check that met the condition', () => {
    const check: SpendRecord = { id: 'k', at: at(100), kind: 'check', key: SEAT, met: true, discriminator: 'A' }
    expect(seat([...refusedOpen, check])).toEqual(seat(refusedOpen))
  })

  // @scenario stuck-conditions: A seat probe that gets an event clears the condition
  it('but a check that found a seat\'s credential accepted clears the condition at once', () => {
    const check: SpendRecord = { id: 'k', at: at(100), kind: 'check', key: SEAT, met: false, discriminator: 'A' }
    expect(seat([...refusedOpen, check])).toBeUndefined()
  })

  it('and such a check of any other condition of a seat clears nothing', () => {
    const KEY = 'seat:fleet:commands'
    const open = refusedOpen.map((row) => ({ ...row, cures: [KEY] }))
    const other = (rows: SpendRecord[]) => conditionOf(rows, KEY, CONDITION_DEFAULTS, NOW, 'A')
    const check: SpendRecord = { id: 'k', at: at(100), kind: 'check', key: KEY, met: false, discriminator: 'A' }
    expect(other(open)).toBeDefined()
    expect(other([...open, check])).toEqual(other(open))
  })

  // @scenario stuck-conditions: A token check inside a stop clears at once or counts as nothing
  it('clears at once on a row the rules say does, and ends its probe rows', () => {
    const accepted: SpendRecord = { id: 'k', at: at(100), kind: 'check', key: SEAT, met: false }
    const clears: ClearsAtOnce = (row) => row.kind === 'check' && row.met === false
    const taken = [...refusedOpen, bid('p', 101, 'o3', SEAT)]
    expect(seat([...taken, accepted], 'A', clears)).toBeUndefined()
    // Reopened, the condition finds the earlier probe row ended, so it holds nothing.
    const again = [refused('n1', 90), refused('n2', 80), refused('n3', 70)]
    expect(seat([...taken, accepted, ...again], 'A', clears)).toMatchObject({ state: 'due', count: 3, probe: { occurrence: 'n3', standing: [] } })
    const asked: SpendRecord = { ...accepted, met: true }
    expect(seat([...taken, asked], 'A', clears)!.state).toBe('probing')
  })

  // @scenario stuck-conditions: A keepalive row settles and spends nothing
  it('not a keepalive, which no spend counts either', () => {
    const rows = [...opened, bid('p', 200, 'o3'), alive('p', 195)]
    expect(role(rows)).toMatchObject({ state: 'probing', count: 3 })
    expect(runsOf(rows)).toHaveLength(3)
  })

  // @scenario stuck-conditions: A keepalive after a lapse revives nothing
  it('not a keepalive for a row that has ended, whatever its stamp', () => {
    const rows = [...opened, bid('p', 200, 'o3'), voids('p', 100), alive('p', 0)]
    expect(role(rows)).toMatchObject({ state: 'due', probe: { standing: [] } })
  })
})

describe('a judgement', () => {
  const taken = [...opened, bid('p', 200, 'o3')]
  const clean = [...taken, run('r', 100, { probes: ['p'] })]

  // @scenario stuck-conditions: A cured condition clears itself
  // No person clears it: an Igor appends the judgement row once a probe's run comes back clean.
  it('that clears closes the condition, and counting starts again', () => {
    expect(role([...clean, judged('o3', 'clear', ['p'])])).toBeUndefined()
    expect(role([...clean, judged('o3', 'clear', ['p']), met('n', 0)])).toMatchObject({ state: 'counting', count: 1 })
  })

  // @scenario stuck-conditions: The same credential still clears by probe
  it('clears a condition on a credential that has not changed', () => {
    const rows = [...refusedOpen, bid('p', 200, 'o3', SEAT), run('r', 100, { probes: ['p'] })]
    expect(seat(rows)!.state).toBe('judging')
    expect(seat([...rows, judged('o3', 'clear', ['p'], SEAT)])).toBeUndefined()
  })

  // @scenario stuck-conditions: A probe run's later row filed after a clearing judgement counts as nothing
  it('is not followed by a count from a later row of the run it judged', () => {
    const rows = [...clean, judged('o3', 'clear', ['p']), met('later', 0, { probes: ['p'] })]
    expect(role(rows)).toBeUndefined()
    expect(role([...rows, met('n', 0)])!.count).toBe(1)
  })

  // @scenario stuck-conditions: A run row filed late after the judgement changes no verdict
  it('stands though a run that met the condition is then filed ahead of the lapse', () => {
    const rows = [...taken, met('late', 150, { probes: ['p'] }), voids('p', 140), bid('q', 130, 'o3'), run('rq', 100, { probes: ['q'] })]
    expect(role([...rows, judged('o3', 'clear', ['p', 'q'])])).toBeUndefined()
  })

  // @scenario stuck-conditions: Two judgement rows that disagree
  // @scenario stuck-conditions: Two judgement rows for one cooldown agree
  it('is the first of two in storage order', () => {
    const stop = judged('o3', 'stop', ['p', 'q'])
    const clear = judged('o3', 'clear', ['p', 'q'])
    const rows = [...taken, met('late', 150, { probes: ['p'] }), voids('p', 140), bid('q', 130, 'o3'), run('rq', 100, { probes: ['q'] })]
    expect(role([...rows, clear, stop])).toBeUndefined()
    expect(role([...rows, stop, clear])).toMatchObject({ count: 4, probe: { unjudged: [] } })
    expect(role([...clean, judged('o3', 'clear', ['p']), judged('o3', 'clear', ['p', 'given-up'])])).toBeUndefined()
  })

  it('that stops the scope keeps the occurrence a later bid names, whatever a void row filed late displaces', () => {
    const c = role([
      ...opened, bid('p', 200, 'o3'), voids('p', 170), bid('q', 160, 'o3'), met('rp', 150, { probes: ['p'] }),
      voids('q', 121), met('rq', 120, { probes: ['q'] }), judged('o3', 'stop', ['p', 'q']), bid('q2', 60, 'rq'),
    ])
    expect(c).toMatchObject({ state: 'probing', probe: { occurrence: 'rq' } })
    expect(decides(c, 'q2')).toBe(true)
  })

  it('lets no run it left out open the condition again', () => {
    const rows = [...taken, bid('late', 199, 'o3'), run('r', 100, { probes: ['p'] }), judged('o3', 'clear', ['p'])]
    expect(role([...rows, met('rl', 5, { probes: ['late'] })])).toBeUndefined()
  })

  it('counts nothing filed while the scope was stopped', () => {
    const rows = [...opened, met('raced', 270), bid('p', 200, 'o3'), run('r', 100, { probes: ['p'] })]
    expect(role([...rows, judged('o3', 'clear', ['p'])])).toBeUndefined()
  })

  it('starts the next cooldown at the run it judged, not at one it left out', () => {
    const rows = [...taken, bid('late', 199, 'o3'), met('rl', 110, { probes: ['late'] }), met('r', 100, { probes: ['p'] })]
    expect(role([...rows, judged('o3', 'stop', ['p'])])).toMatchObject({ count: 4, probe: { occurrence: 'r' } })
  })

  it('leaves the second of two meeting runs a name for the cooldown the first started', () => {
    const c = role([
      ...taken, bid('p2', 199, 'o3'), met('r1', 101, { probes: ['p'] }), met('r2', 100, { probes: ['p2'] }),
      judged('o3', 'stop', ['p', 'p2']), bid('q', 5, 'r2'),
    ])
    expect(c!.probe!.occurrence).toBe('r1')
    expect(decides(c, 'q')).toBe(true)
  })

  it('is nothing once a new credential has cleared the condition', () => {
    const rows = [...refusedOpen, bid('p', 200, 'o3', SEAT), run('r', 100, { probes: ['p'] }), refused('b1', 90, 'B')]
    expect(seat([...rows, judged('o3', 'clear', ['p'], SEAT)], 'B')).toMatchObject({ state: 'counting', count: 1 })
  })

  it('that stops the scope stands though a void row is then filed ahead of the run it was made from', () => {
    const c = role([...taken, voids('p', 120), met('r', 100, { probes: ['p'] }), judged('o3', 'stop', ['p'])])
    expect(c).toMatchObject({ count: 4, probe: { occurrence: 'r' } })
  })

  // @scenario stuck-conditions: A probe row that lands after the judgement row is given up
  // @scenario stuck-conditions: A probe row given up before judging leaves the judgement
  it('ends the probe rows it leaves out, wherever they are filed', () => {
    const late = bid('late', 199, 'o3')
    expect(role([...taken, late, run('r', 100, { probes: ['p'] }), judged('o3', 'clear', ['p'])])).toBeUndefined()
    const stop = role([...taken, late, met('r', 100, { probes: ['p'] }), judged('o3', 'stop', ['p'])])
    expect(stop).toMatchObject({ state: 'due', count: 4, probe: { occurrence: 'r', standing: [] } })
  })
})

describe('a row filed where nobody expects it', () => {
  it('is no end of a probe row it was filed ahead of', () => {
    const c = role([...opened, run('early', 201, { probes: ['p'] }), bid('p', 200, 'o3')])
    expect(c!.state).toBe('probing')
    expect(decides(c, 'p')).toBe(true)
  })

  it("holds the scope as an earlier cooldown's probe, though filed after a bid of this one", () => {
    const c = role([...opened, bid('p', 200, 'o3'), met('r', 100, { probes: ['p'] }), bid('q', 5, 'r'), bid('late', 199, 'o3')])
    expect(c!.probe!.holder!.id).toBe('late')
    expect(decides(c, 'q')).toBe(false)
  })

  it('stands in storage order beside the probe rows of other cooldowns', () => {
    const rows = [...opened, bid('p', 200, 'o3'), met('r', 190, { probes: ['p'] }), bid('q', 150, 'r'), bid('q2', 149, 'r')]
    expect(standing(role([...rows, met('r2', 100, { probes: ['q'] }), bid('late', 99, 'o3')]))).toEqual(['q2', 'late'])
  })

  it('counts for nothing as an occurrence, and as older than any bound as a probe row, with no stamp to read', () => {
    expect(role([opened[0]!, opened[1]!, { ...opened[2]!, at: 'nonsense' }])).toBeUndefined()
    expect(role([...opened, { ...bid('p', 5, 'o3'), at: 'nonsense' }])!.probe!.holder!.newest).toBe(0)
  })
})

describe('a clear without a probe', () => {
  const taken = [...refusedOpen, bid('p', 200, 'o3', SEAT)]

  // @scenario stuck-conditions: A changed discriminator clears without a probe
  // @scenario stuck-conditions: A probe row holds nothing once its condition clears without a probe
  it('closes the condition as soon as another credential resolves', () => {
    expect(seat(taken, 'A')!.state).toBe('probing')
    expect(seat(taken, 'B')).toBeUndefined()
    // One item can probe two keys, with a probe row for each. Only the cleared key's row ends.
    const both = [...refusedOpen, ...opened.map((r) => ({ ...r, id: `w${r.id}` })), bid('p', 200, 'o3', SEAT), bid('q', 199, 'wo3')]
    expect(role(both)!.probe!.holder!.id).toBe('q')
    expect(role([...both, run('r', 5, { probes: ['p', 'q'] })])!.probe!.unjudged).toMatchObject([{ verdict: 'clear', probes: ['q'] }])
  })

  // @scenario stuck-conditions: A probe row that lands after a clear without a probe holds nothing
  // @scenario stuck-conditions: A probe row ended by a clear stays ended when its condition reopens
  it.each(['before', 'after'])('ends a probe row that landed %s the row that shows it, for good', (when) => {
    const reopened = [refused('b1', 100, 'B'), refused('b2', 90, 'B'), refused('b3', 80, 'B')]
    const probe = bid('p', 101, 'o3', SEAT)
    const rows = when === 'before' ? [...refusedOpen, probe, ...reopened] : [...refusedOpen, ...reopened, probe]
    expect(seat(rows, 'B')).toMatchObject({ state: 'due', count: 3, probe: { occurrence: 'b3', standing: [] } })
  })

  // @scenario stuck-conditions: An old credential returns before any row carries the new one
  it('is undone where the old credential returns and no row shows the new one', () => {
    expect(seat(taken, 'B')).toBeUndefined()
    expect(seat(taken, 'A')).toMatchObject({ state: 'probing', probe: { holder: { id: 'p' } } })
    const ran = [...taken, refused('r', 100, 'A', { probes: ['p'] })]
    expect(seat(ran, 'A')).toMatchObject({ count: 4, probe: { occurrence: 'r' } })
  })

  // @scenario stuck-conditions: An old credential returns once a row carries the new one
  it('stands once a row shows the new credential, whatever returns', () => {
    const rows = [...taken, refused('b1', 100, 'B')]
    expect(seat(rows, 'A')).toBeUndefined()
    expect(seat(rows, 'B')).toMatchObject({ state: 'counting', count: 1 })
    expect(seat([...rows, refused('a1', 90, 'A')], 'A')).toMatchObject({ state: 'counting', count: 1 })
  })

  // The clear without a probe ended the probe row, so its run is an ordinary run again.
  // @scenario stuck-conditions: The run of a probe row a clear ended counts as any run's
  it('leaves the run of its probe to count as any other', () => {
    const rows = [...taken, refused('b1', 100, 'B'), refused('b2', 90, 'B', { probes: ['p'] })]
    expect(seat(rows, 'B')).toMatchObject({ state: 'counting', count: 2 })
    expect(seat([...taken, refused('r', 100, 'B', { probes: ['p'] })], 'B')).toMatchObject({ count: 1 })
    expect(seat([...rows, run('clean', 80, { probes: ['p'] })], 'B')).toBeUndefined()
  })

  it('is no outcome of the cooldown it ends, though the run that made it was a probe', () => {
    const rows = [
      refused('o', 300), bid('p', 200, 'o', SEAT), refused('r', 100, 'B', { probes: ['p'] }),
      bid('q', 80, 'r', SEAT), run('clean', 70, { probes: ['q'] }), judged('r', 'clear', ['q'], SEAT),
      refused('later', 5, 'B', { probes: ['q'] }),
    ]
    expect(conditionOf(rows, SEAT, { ...CONDITION_DEFAULTS, threshold: 1 }, NOW, 'B')).toBeUndefined()
  })

  it("is not made by a run on another seat, nor by a refusal of a credential nobody can name", () => {
    const other = run('x', 100, { seat: 'other', tokenFingerprint: 'B' })
    expect(seat([...refusedOpen, other])).toMatchObject({ state: 'due', count: 3 })
    const unnamed = run('r', 100, { cures: [SEAT], probes: ['p'] })
    expect(seat([...refusedOpen, bid('p', 200, 'o3', SEAT), unnamed])).toMatchObject({ state: 'due', count: 3 })
  })

  it('ends a probe row whose occurrence a row filed late had displaced', () => {
    const rows = [
      refused('o1', 300), refused('o2', 290), refused('late', 281), refused('o3', 280), bid('p', 200, 'o3', SEAT),
      refused('b1', 150, 'B'), refused('b2', 100, 'B', { probes: ['p'] }),
    ]
    expect(seat(rows, 'B')).toMatchObject({ state: 'counting', count: 2 })
  })

  it('is not made by a run that a stop ended', () => {
    expect(seat([...taken, refused('b1', 100, 'B', { stopped: true })], 'A')!.state).toBe('probing')
  })
})

describe('a run that a stop ended', () => {
  // @scenario stuck-conditions: A run a person stops leaves a condition's count as it was
  it('neither adds to a count nor starts it again', () => {
    const two = [refused('a', 30), refused('b', 20), run('stopped', 10, { stopped: true })]
    expect(seat(two)).toMatchObject({ state: 'counting', count: 2 })
    expect(seat([...two, refused('c', 5)])).toMatchObject({ state: 'open', count: 3 })
    expect(seat([refused('a', 30), refused('b', 20), refused('c', 10, 'A', { stopped: true })])!.count).toBe(2)
  })
})

describe('a probe row whose occurrence a row filed late undid', () => {
  /** `clean` is filed ahead of `o3`, so the condition is never met three times in a row. */
  const undone = [opened[0]!, opened[1]!, run('clean', 281), opened[2]!]

  // @scenario stuck-conditions: A probe row ends when a row filed late undoes its occurrence row
  it('has ended, and holds nothing', () => {
    expect(role([...undone, bid('p', 200, 'o3')])).toMatchObject({ state: 'counting', count: 1 })
    const reopened = [...undone, bid('p', 200, 'o3'), met('n1', 100), met('n2', 90)]
    expect(role(reopened)).toMatchObject({ state: 'due', probe: { occurrence: 'n2', standing: [] } })
  })

  // @scenario stuck-conditions: A meeting probe run row that stands opens the condition again
  // @scenario stuck-conditions: A meeting probe run row that lands later opens the condition too
  // @scenario stuck-conditions: A run row that lands after another end was read is the end
  // @scenario stuck-conditions: One such run row is enough
  // One meeting run of such a probe opens the condition, though the threshold is three.
  it('opens the condition by itself where its run met it', () => {
    const c = role([...undone, run('clear', 210), bid('p', 200, 'o3'), met('r', 100, { probes: ['p'] })])
    expect(c).toMatchObject({ state: 'due', count: 3, first: at(100), probe: { occurrence: 'r', standing: [] } })
    expect(cooldown(c)).toBe(15)
  })

  // @scenario stuck-conditions: A second meeting run row counts as nothing
  it('opens it once, whatever a second such run saw', () => {
    const c = role([...undone, bid('p', 200, 'o3'), bid('q', 199, 'o3'), met('r', 100, { probes: ['p'] }), met('rq', 90, { probes: ['q'] })])
    expect(c).toMatchObject({ count: 3, last: at(100), probe: { occurrence: 'r', unjudged: [] } })
  })

  it('counts for nothing where its run was clean, or came after a void row', () => {
    const rows = [...undone, met('n1', 210), bid('p', 200, 'o3')]
    expect(role([...rows, run('r', 100, { probes: ['p'] })])!.count).toBe(2)
    expect(role([...rows, voids('p', 150), met('r', 100, { probes: ['p'] })])!.count).toBe(2)
  })
})

describe('the App credential', () => {
  const check = (id: string, ago: number, saw: boolean): SpendRecord =>
    ({ id, at: at(ago), kind: 'check', key: 'app:web:credential', role: 'web', met: saw, ...(saw ? { discriminator: 'k' } : {}) })
  const app = (rows: SpendRecord[]) => conditionOf(rows, 'app:web:credential', CONDITION_DEFAULTS, NOW, 'k')

  // @scenario stuck-conditions: An accepted App credential clears its condition
  it('takes no probe, and a check that finds it accepted clears it', () => {
    expect(app([check('a', 300, true)])).toMatchObject({ state: 'open', count: 1 })
    expect(app([check('a', 300, true)])).not.toHaveProperty('probe')
    expect(app([check('a', 300, true), check('b', 5, false)])).toBeUndefined()
  })
})

describe('a log no Igor writes', () => {
  it('is read to its end, whatever it names', () => {
    const own = met('r', 100, { probes: ['p'] })
    expect(role([...opened, bid('p', 200, 'r'), own])).toMatchObject({ count: 3 })
    expect(role([...opened, bid('p', 200, 'o3'), bid('q', 199, 'r'), own, { ...met('r', 90), probes: ['q'] }])!.count).toBeGreaterThan(3)
    const { id: _id, ...noId } = met('x', 1)
    expect(() => role([noId, { at: 'nonsense', kind: 'probe', key: ROLE, void: true }, { at: at(1), kind: 'probe', key: ROLE }, noId, noId])).not.toThrow()
  })
})
