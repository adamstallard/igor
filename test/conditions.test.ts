import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  budgetGate, chooseSeat, fingerprintToken, loadSpend, readAllSeats, renderBudget, renderCredentials,
  type OrgBudget, type Seat, type SeatUsage, type SpendRecord,
} from '../src/budget.js'
import {
  CONDITION_DEFAULTS, conditionOf, conditionsFrom, cureFor, describeCondition, roleConditions, scopeOf,
  type Condition,
} from '../src/conditions.js'
import { boundsForSeats, type Observation } from '../src/capacity.js'
import { nextTests } from '../src/seat-probe.js'
import { ConfigError, resolveConfig } from '../src/config.js'
import { resolveRole, RoleError } from '../src/role.js'
import { tempDir } from './tmp.js'

/** Every time here is counted from this one, which is passed to everything that reads a clock. */
const NOW = Date.UTC(2030, 0, 1, 12)
const MINUTE = 60_000
const ago = (minutes: number): string => new Date(NOW - minutes * MINUTE).toISOString()

const settings = CONDITION_DEFAULTS
const A = fingerprintToken('token-a')
const B = fingerprintToken('token-b')

/** A run row on seat `fleet` for role `web`, carrying `cures`. `refused` below adds a credential. */
const run = (minutes: number, cures: string[] = [], over: Partial<SpendRecord> = {}): SpendRecord => ({
  at: ago(minutes),
  role: 'web',
  seat: 'fleet',
  costUsd: 0.1,
  ...(cures.length === 0 ? {} : { cures }),
  ...over,
})
const refused = (minutes: number, seen = A): SpendRecord =>
  run(minutes, ['seat:fleet:credential'], { tokenFingerprint: seen })
const commands = (minutes: number, role = 'web'): SpendRecord => run(minutes, [`role:${role}:commands`], { role })
const probe = (minutes: number, key: string, over: Partial<SpendRecord> = {}): SpendRecord => ({
  at: ago(minutes), kind: 'probe', key, role: 'web', ...over,
})

describe('a condition is keyed by its cure, and its scope is read off the key', () => {
  it('scopes a role, a seat and an Igor from the key alone', () => {
    expect(scopeOf('role:web:commands')).toEqual({ kind: 'role', name: 'web' })
    expect(scopeOf('seat:fleet:credential')).toEqual({ kind: 'seat', name: 'fleet' })
    expect(scopeOf('app:web:credential')).toEqual({ kind: 'igor', name: 'web' })
    expect(scopeOf('nonsense')).toBeUndefined()
  })

  it('says what would cure each kind of key', () => {
    expect(cureFor('role:web:commands')).toContain('`commands`')
    expect(cureFor('role:web:allow')).toContain('`allow`')
    expect(cureFor('seat:fleet:token')).toContain('IGOR_SEAT_FLEET')
    expect(cureFor('seat:fleet:credential')).toContain('different credential')
    expect(cureFor('app:web:credential')).toContain('App "web"')
  })
})

describe('a recurring condition stops its scope', () => {
  // @scenario stuck-conditions: A first occurrence is not a condition
  it('lets a first occurrence through, because one occurrence is what finds the cure', () => {
    const c = conditionOf([commands(5)], 'role:web:commands', settings, NOW)
    expect(c?.state).toBe('counting')
  })

  it('opens once the key has been met as often as the threshold', () => {
    const c = conditionOf([commands(30), commands(20), commands(10)], 'role:web:commands', settings, NOW)
    expect(c).toMatchObject({ state: 'open', count: 3, first: ago(30), last: ago(10) })
    expect(c?.probeAt).toBe(new Date(NOW - 10 * MINUTE + 15 * MINUTE).toISOString())
  })

  it('reads the count back after a restart, since nothing but the log holds it', () => {
    const rows = [commands(30), commands(20), commands(10)]
    const before = conditionOf(rows, 'role:web:commands', settings, NOW)
    const after = conditionOf(JSON.parse(JSON.stringify(rows)) as SpendRecord[], 'role:web:commands', settings, NOW)
    expect(after).toEqual(before)
  })

  it('scopes a seat condition to the seat, whatever role met it', () => {
    const rows = [
      refused(3),
      run(2, ['seat:fleet:credential'], { role: 'docs', tokenFingerprint: A }),
      refused(1),
    ]
    const c = conditionOf(rows, 'seat:fleet:credential', settings, NOW, A)
    expect(c).toMatchObject({ scope: { kind: 'seat', name: 'fleet' }, count: 3, state: 'open' })
  })

  it('leaves a role that shares nothing with the stopped one alone', () => {
    const rows = [commands(30), commands(20), commands(10), run(5, [], { role: 'docs', seat: 'other' })]
    const all = conditionsFrom(rows, settings, NOW)
    expect(roleConditions(all, 'web')).toHaveLength(1)
    expect(roleConditions(all, 'docs')).toEqual([])
  })

  // @scenario stuck-conditions: A refused App credential stops at once
  it('opens a refused App credential at once', () => {
    const rows: SpendRecord[] = [
      { at: ago(1), kind: 'check', key: 'app:web:credential', role: 'web', met: true, discriminator: 'k1' },
    ]
    expect(conditionOf(rows, 'app:web:credential', settings, NOW, 'k1')).toMatchObject({ state: 'open', count: 1 })
  })
})

describe('a condition carrying a discriminator counts per occurrence', () => {
  it("counts a seat's second credential from one rather than inheriting the first's count", () => {
    const rows = [refused(40), refused(30), refused(20), refused(10, B)]
    const c = conditionOf(rows, 'seat:fleet:credential', settings, NOW, B)
    expect(c).toMatchObject({ discriminator: B, count: 1, state: 'counting' })
  })

  it('clears at once where a different credential resolves, with no cooldown and no item', () => {
    const rows = [refused(3), refused(2), refused(1)]
    expect(conditionOf(rows, 'seat:fleet:credential', settings, NOW, A)?.state).toBe('open')
    expect(conditionOf(rows, 'seat:fleet:credential', settings, NOW, B)).toBeUndefined()
  })

  it('holds nothing against a refusal no credential can be named for', () => {
    // None of these rows carries a hash of the token it ran on.
    const rows = [1, 2, 3].map((n) => run(n, ['seat:fleet:credential']))
    expect(conditionOf(rows, 'seat:fleet:credential', settings, NOW, undefined)).toBeUndefined()
  })
})

describe('the decline names the key and what would cure it', () => {
  it('says the key, the count and the cure in one sentence', () => {
    const c = conditionOf([commands(30), commands(20), commands(10)], 'role:web:commands', settings, NOW)!
    const said = describeCondition(c)
    expect(said).toContain('`role:web:commands`')
    expect(said).toContain('3 times')
    expect(said).toContain(cureFor('role:web:commands'))
  })
})

const seat = (id: string, over: Partial<Seat> = {}): Seat => ({ id, reserve: 0, roles: ['web'], tokenEnv: `TOKEN_${id}`, ...over })
const reading = (id: string, fingerprint?: string): SeatUsage => ({
  seat: seat(id),
  usage: { session: { percentUsed: 10 }, week: { percentUsed: 10 }, perModel: [] },
  ...(fingerprint === undefined ? {} : { fingerprint }),
})
const org: OrgBudget = { seats: [seat('fleet'), seat('spare')], faults: [] }

describe('a seat whose credential the provider refuses is passed over', () => {
  const rows = [refused(60), refused(50), refused(40)]
  const atNow = (fingerprint = A, extra: SpendRecord[] = []): Condition[] =>
    conditionsFrom([...rows, ...extra], settings, NOW - 30 * MINUTE, () => fingerprint)

  // @scenario stuck-conditions: A seat's own reading does not overrule the condition
  it('before its headroom is checked, saying the provider refused it', () => {
    const choice = chooseSeat(org, [reading('fleet', A), reading('spare', B)], [], { name: 'web' }, new Map(), atNow())
    expect(choice.seat?.id).toBe('spare')
    expect(choice.considered[0]).toMatchObject({ seat: 'fleet', verdict: 'rejected' })
    expect(choice.considered[0]!.why).toContain('refused this credential')
  })

  // @scenario stuck-conditions: A seat's own reading does not overrule the condition
  it('whatever its reading says, including nothing at all', () => {
    const silent: SeatUsage = { seat: seat('fleet'), error: 'claude exited 1', fingerprint: A }
    const choice = chooseSeat({ seats: [seat('fleet')], faults: [] }, [silent], [], { name: 'web' }, new Map(), atNow())
    expect(choice.considered[0]?.verdict).toBe('rejected')
  })

  // @scenario stuck-conditions: A role left with no eligible seat follows seat-budget
  // @scenario seat-budget: A role whose every seat is refused its credential stops
  it('states no hour from a window of a seat held out for its credential', () => {
    // The seat's session is also at 100%, and its reset is not when the seat is back: the
    // credential is what holds it.
    const shut: SeatUsage = {
      ...reading('fleet', A),
      usage: { session: { percentUsed: 100, resetsAt: 'Sep 14 at 1pm (UTC)' }, week: { percentUsed: 10 }, perModel: [] },
    }
    const gate = budgetGate(
      { seats: [seat('fleet')], faults: [] },
      { name: 'web' },
      [shut],
      [],
      new Map(),
      new Date(NOW - 30 * MINUTE).toISOString(),
      atNow(),
    )
    expect(gate.condition?.key).toBe('seat:fleet:credential')
    expect(gate.resetAt).toBeUndefined()
    // And the same where /usage reports no window to the seat, and the session at 100% is a
    // row of the capacity log.
    const at = new Date(NOW - 30 * MINUTE).toISOString()
    const refusal: Observation = {
      at: new Date(NOW - 60 * MINUTE).toISOString(), seat: 'fleet', window: 'session', percentUsed: 100,
      resetsAt: new Date(NOW + 60 * MINUTE).toISOString(), source: 'limit',
    }
    const unmeasured: SeatUsage = { seat: seat('fleet'), error: 'no subscription', unmeasured: true, fingerprint: A }
    const logged = budgetGate(
      { seats: [seat('fleet')], faults: [] },
      { name: 'web' },
      [unmeasured],
      [],
      boundsForSeats([refusal], [], [seat('fleet')], at),
      at,
      atNow(),
    )
    expect(logged.condition?.key).toBe('seat:fleet:credential')
    expect(logged.resetAt).toBeUndefined()
  })

  it('is chosen again as soon as a different credential resolves, with no probe taken', () => {
    const gate = budgetGate(
      { seats: [seat('fleet')], faults: [] },
      { name: 'web' },
      [reading('fleet', B)],
      [],
      new Map(),
      new Date(NOW - 30 * MINUTE).toISOString(),
      atNow(B),
    )
    expect(gate.seat).toBe('fleet')
    expect(gate.probes).toBeUndefined()
  })

  it('is chosen as a probe once the cooldown has passed', () => {
    const due = conditionsFrom(rows, settings, NOW, () => A)
    const gate = budgetGate(
      { seats: [seat('fleet')], faults: [] },
      { name: 'web' },
      [reading('fleet', A)],
      [],
      new Map(),
      new Date(NOW).toISOString(),
      due,
    )
    expect(gate).toMatchObject({ seat: 'fleet', probes: ['seat:fleet:credential'] })
  })

  it('is chosen as a probe on the log\'s readings too, where /usage reports no window to it', () => {
    const due = conditionsFrom(rows, settings, NOW, () => A)
    const unmeasured: SeatUsage = { seat: { ...seat('fleet'), reserve: 0 }, error: 'no subscription', unmeasured: true, fingerprint: A }
    const gate = budgetGate(
      { seats: [unmeasured.seat], faults: [] },
      { name: 'web' },
      [unmeasured],
      [],
      new Map(),
      new Date(NOW).toISOString(),
      due,
    )
    expect(gate).toMatchObject({ seat: 'fleet', probes: ['seat:fleet:credential'] })
  })

  it('is held by one mechanism, and a failure of any other kind holds nothing', () => {
    const others = [1, 2, 3, 4].map((n) => run(n, [], { tokenFingerprint: A }))
    const choice = chooseSeat(
      { seats: [seat('fleet')], faults: [] }, [reading('fleet', A)], [], { name: 'web' }, new Map(),
      conditionsFrom(others, settings, NOW, () => A),
    )
    expect(choice.seat?.id).toBe('fleet')
  })
})

describe('the budget report tells a refused credential from an unreadable one', () => {
  const open = conditionsFrom([refused(30), refused(20), refused(10)], settings, NOW, () => A)

  // @scenario stuck-conditions: A stopped seat reads as stopped on its credential
  it('says so once, for the seat, and never calls it unreadable', () => {
    const silent: SeatUsage = { seat: seat('fleet', { tokenEnv: 'T' }), error: 'claude exited 1', fingerprint: A }
    const text = renderBudget([silent], new Map(), [], open)
    expect(text.match(/stopped on `seat:fleet:credential`/g)).toHaveLength(1)
    expect(text).not.toContain('credential unreadable')
  })

  // @scenario stuck-conditions: The condition can be inspected without being cleared
  it('prints the credential, the refusals and the next probe, and changes nothing by being read', () => {
    const rows = [refused(30), refused(20), refused(10)]
    const copy = JSON.stringify(rows)
    const text = renderCredentials([reading('fleet', A)], conditionsFrom(rows, settings, NOW, () => A), 3)
    expect(text).toContain(A)
    expect(text).toContain('refused this credential 3 times in a row, the last one counted at')
    expect(text).toContain('refuses one credential 3 times in a row')
    expect(text).toContain(new Date(NOW - 10 * MINUTE + 15 * MINUTE).toISOString())
    expect(text).toContain('different credential resolves or when a probe')
    expect(JSON.stringify(rows)).toBe(copy)
  })
})

describe('the refusals reported for a credential include a seat probe\'s', () => {
  /** A seat probe the provider refused for its credential: its `check` row. */
  const refusedProbe = (minutes: number): SpendRecord =>
    ({ at: ago(minutes), kind: 'check', key: 'seat:fleet:credential', met: true, discriminator: A })
  const report = (rows: SpendRecord[]) =>
    renderCredentials([reading('fleet', A)], conditionsFrom(rows, settings, NOW, () => A), 3)

  // @scenario stuck-conditions: Refusals of runs and seat probes are reported as one count
  it('reports two refused runs and a refused seat probe as 3 times in a row, not 3 runs', () => {
    const text = report([refused(30), refused(20), refusedProbe(10)])
    expect(text).toContain(`refused this credential 3 times in a row, the last one counted at ${ago(10)}`)
    expect(text).not.toMatch(/3 runs/)
  })

  // @scenario stuck-conditions: A refusal that does not count leaves the report as it was
  it('still says 3 times, at the third refusal, after a probe refused while the condition stops the seat', () => {
    const text = report([refused(30), refused(20), refused(10), refusedProbe(5)])
    expect(text).toContain(`refused this credential 3 times in a row, the last one counted at ${ago(10)}`)
  })

  it('reports a refused run and a refused seat probe, short of the threshold, as 2 times in a row', () => {
    expect(report([refused(20), refusedProbe(10)])).toContain('refused 2 times in a row, short of the 3 that stop the seat')
    expect(report([refusedProbe(10)])).toContain('refused 1 time in a row, short of the 3 that stop the seat')
  })
})

describe('a seat whose file Igor cannot use is never due a probe', () => {
  const closed = (kind: string): SpendRecord => ({ at: ago(1), kind: 'check', key: `seat:fleet:${kind}`, role: 'web', met: true })
  const token = (minutes: number) => run(minutes, ['seat:fleet:token'])
  const credential = (minutes: number) => refused(minutes)
  /** Every sentence an operator or a handoff is given of the seat. */
  const told = (rows: SpendRecord[], resolved: string | undefined): string => {
    const conditions = conditionsFrom(rows, settings, NOW, () => resolved)
    const readings = [resolved === undefined ? { seat: seat('fleet'), error: 'not set', unmeasured: true, tokenless: true } : reading('fleet', resolved)]
    const { why } = chooseSeat({ seats: [seat('fleet')], faults: [] }, readings, [], { name: 'web' }, new Map(), conditions).considered[0]!
    return [why, ...conditions.map(describeCondition), renderBudget(readings, new Map(), [], conditions, ago(0)), renderCredentials(readings, conditions, 3)].join('\n')
  }

  it.each([
    ['whose credential resolves', credential, A], ['whose credential does not', credential, undefined], ['whose variable was unset', token, undefined],
  ])('and says so of a seat %s, within its cooldown and past it', (_, met, resolved) => {
    for (const kind of ['file', 'decrypt']) {
      for (const minutes of [[30, 20, 10], [90, 80, 70]]) {
        const text = told([...minutes.map(met), closed(kind)], resolved)
        expect(text).not.toMatch(/let through|due a probe|the next item/)
        const sentence = "no item can probe it until Igor can use the seat's file"
        // The sentence is in four places: the reason the seat is passed over, the condition's own
        // description, the table and the `--credentials` list. So it splits the text in five.
        expect(text.split(sentence)).toHaveLength(5)
        expect(/ts cooldown ends at/.test(text)).toBe(minutes[2] === 10)
      }
    }
  })
})

describe('igor budget --credentials', () => {
  const seats = [90, 80, 70].map((minutes) => refused(minutes))
  const malformed: SpendRecord = { at: ago(1), kind: 'check', key: 'seat:fleet:file', role: 'web', met: true, report: 'seats/fleet.yaml is malformed.' }
  const fault = { file: 'seats/fleet.yaml', id: 'fleet', refusal: 'no' }

  it('shows a malformed file\'s seat with its refusals, and a lent seat this Igor does not use', () => {
    const conditions = conditionsFrom([...seats, malformed], settings, NOW)
    for (const readings of [[], [reading('other', B)]]) {
      const text = renderCredentials(readings, conditions, 3, { faults: [fault], unused: [{ id: 'bob', reserve: 0, roles: [], encryptedToken: 'x' }] })
      expect(text).toContain('refused this credential 3 times in a row')
      expect(text).toContain('seats/fleet.yaml is malformed')
      expect(text).toMatch(/^bob .*encrypted_token/m)
    }
    expect(renderCredentials([], [], 3)).toBe('no seats configured\n')
  })

  it('names the owner of a lent seat this Igor does not use, where its token does not decrypt', () => {
    const undecrypted: SpendRecord = { at: ago(1), kind: 'check', key: 'seat:bob:decrypt', role: 'web', met: true, report: 'r' }
    const unused = [{ id: 'bob', reserve: 0, roles: [], owner: 'bobsmith', encryptedToken: 'x' }]
    expect(renderBudget([], new Map(), [], conditionsFrom([undecrypted], settings, NOW), ago(0), [], [], { unused })).toContain('its owner is bobsmith')
  })

  it('has both reports name the conditions on a lent seat this Igor does not use', () => {
    const closed: SpendRecord = { at: ago(1), kind: 'check', key: 'seat:fleet:file', role: 'web', met: true, report: 'seats/fleet.yaml is malformed.' }
    const conditions = conditionsFrom([...seats, closed], settings, NOW)
    const files = { unused: [{ id: 'fleet', reserve: 0, roles: [], encryptedToken: 'x' }] }
    for (const text of [renderCredentials([], conditions, 3, files), renderBudget([], new Map(), [], conditions, ago(0), [], [], files)]) {
      expect(text).toContain('`seat:fleet:credential`')
      expect(text).toContain('`seat:fleet:file`')
    }
  })

  it('says of a condition due a probe what the table says, and names no hour gone by', () => {
    const conditions = conditionsFrom([90, 80, 70].map((minutes) => run(minutes, ['seat:fleet:token'])), settings, NOW)
    const text = renderCredentials([{ seat: seat('fleet'), error: 'not set', unmeasured: true, tokenless: true }], conditions, 3)
    expect(text).toContain('`seat:fleet:token` is due a probe')
    expect(text).not.toMatch(/stopped on|let through/)
  })
})

describe('a condition on the App\'s credential', () => {
  it('is dropped where nothing resolves for it, though a malformed seat file has the role\'s name', () => {
    const app: SpendRecord = { at: ago(5), kind: 'check', key: 'app:web:credential', role: 'web', met: true, discriminator: A }
    const file: SpendRecord = { at: ago(5), kind: 'check', key: 'seat:web:file', role: 'web', met: true }
    expect(conditionsFrom([app, file], settings, NOW, () => A).map((c) => c.key).sort()).toEqual(['app:web:credential', 'seat:web:file'])
    expect(conditionsFrom([app, file], settings, NOW).map((c) => c.key)).toEqual(['seat:web:file'])
  })
})

describe('an open credential condition\'s next test may be a seat probe', () => {
  // Opened 10 minutes ago, so its first cooldown, 15 minutes, ends in 5.
  const rows = [refused(30), refused(20), refused(10)]
  const probedAt = (minutes: number): SpendRecord => ({ at: ago(minutes), kind: 'seat-probe', seat: 'fleet', costUsd: 0, answer: 'auth' })
  const cooldownEnds = new Date(NOW + 5 * MINUTE).toISOString()
  const report = (seats: Seat[], log: SpendRecord[], observations: Observation[] = []) =>
    renderCredentials(
      [reading('fleet', A)],
      nextTests(conditionsFrom(log, settings, NOW, () => A), seats, observations, log, NOW),
      3,
    )
  const named = seat('fleet', { tokenEnv: 'TOKEN_fleet' })

  // @scenario stuck-conditions: The next test reported is the sooner of the probe and the cooldown
  it('names the seat probe where it comes before the cooldown ends', () => {
    // Probed 58 minutes ago, so the next hourly probe is due in 2 minutes.
    const text = report([named], [...rows, probedAt(58)])
    expect(text).toContain(`A seat probe is due at ${new Date(NOW + 2 * MINUTE).toISOString()} to find out`)
    expect(text).not.toContain(cooldownEnds)
    // The sentence a stopped run reports names the probe too.
    const [open] = nextTests(conditionsFrom([...rows, probedAt(58)], settings, NOW, () => A), [named], [], [...rows, probedAt(58)], NOW)
    expect(describeCondition(open!)).toContain(`a seat probe is due at ${new Date(NOW + 2 * MINUTE).toISOString()} to find out whether it still holds`)
    // Probed 20 minutes ago, the probe comes after the cooldown ends, so the cooldown is named.
    expect(report([named], [...rows, probedAt(20)])).toContain(`One item is let through at ${cooldownEnds}`)
    // Due at the very minute the cooldown ends, the probe is not sooner.
    expect(report([named], [...rows, probedAt(55)])).toContain(`One item is let through at ${cooldownEnds}`)
  })

  // @scenario stuck-conditions: A seat that cannot be probed reports its cooldown
  // A seat Igor holds no token for is one it cannot probe.
  it('names the end of the cooldown for a seat whose token does not decrypt', () => {
    const undecrypted: SpendRecord = { at: ago(1), kind: 'check', key: 'seat:fleet:decrypt', role: 'web', met: true }
    expect(report([named], [...rows, undecrypted])).toContain(`Its cooldown ends at ${cooldownEnds}`)
  })

  // @scenario stuck-conditions: An excluded seat reports its cooldown
  // A reading of extra usage excludes the seat from seat probes.
  it('names the end of the cooldown for a seat a reading of extra usage keeps from being probed', () => {
    const overage: Observation = {
      at: ago(40), seat: 'fleet', window: 'week', percentUsed: 100, source: 'stream', named: true,
      isUsingOverage: true, resetsAt: new Date(NOW + 600 * MINUTE).toISOString(),
    }
    expect(report([named], rows, [overage])).toContain(`One item is let through at ${cooldownEnds}`)
    expect(report([named], rows)).toContain('A seat probe is due at')
  })
})

describe('readers that count runs skip condition rows', () => {
  it('loads runs only for spend', async () => {
    const lines = [run(3), probe(2, 'role:web:commands'), { at: ago(1), kind: 'check', key: 'app:web:credential', met: true }]
    const spend = await loadSpend(async () => lines.map((l) => JSON.stringify(l)).join('\n'))
    expect(spend).toHaveLength(1)
    expect(spend[0]?.kind).toBeUndefined()
  })
})

describe('reading a seat resolves its credential once and keeps the hash', () => {
  it('keeps the hash of what resolved even where the reading fails', async () => {
    const [r] = await readAllSeats(
      [seat('fleet', { tokenEnv: 'FLEET_TOKEN' })],
      { FLEET_TOKEN: 'token-a' },
      async () => {
        throw new Error('claude exited 1')
      },
    )
    expect(r).toMatchObject({ error: 'claude exited 1', fingerprint: A })
  })
})

describe('the threshold and cooldown are configurable, and nothing grades a condition', () => {
  const dir = tempDir('igor-conditions-config-')

  it('takes the provisional defaults where nothing is set', () => {
    expect(resolveConfig({ destination: '.' }, dir).conditions).toEqual(CONDITION_DEFAULTS)
  })

  it('reads the three settings in minutes', () => {
    const c = resolveConfig(
      { destination: '.', conditions: { threshold: 5, cooldown_minutes: 10, max_cooldown_minutes: 120 } },
      dir,
    ).conditions
    expect(c).toEqual({ threshold: 5, cooldownMs: 10 * MINUTE, maxCooldownMs: 120 * MINUTE })
  })

  it('refuses a severity in the config, saying why rather than naming an unknown key', () => {
    expect(() => resolveConfig({ destination: '.', conditions: { fatal: ['role:web:commands'] } }, dir)).toThrow(
      /counted, not graded/,
    )
  })

  it('refuses a role or its org base that declares a condition fatal or degraded', () => {
    const store = tempDir('igor-conditions-roles-')
    mkdirSync(join(store, 'roles'))
    writeFileSync(join(store, 'roles', 'org.yaml'), 'severity: { "role:web:commands": fatal }\n')
    writeFileSync(join(store, 'roles', 'web.yaml'), 'allow: [comment]\n')
    expect(() => resolveRole(store, 'web')).toThrow(RoleError)
    expect(() => resolveRole(store, 'web')).toThrow(/counted, not graded/)

    writeFileSync(join(store, 'roles', 'org.yaml'), 'allow: [comment]\n')
    writeFileSync(join(store, 'roles', 'web.yaml'), 'conditions: { degraded: [seat:fleet:token] }\n')
    expect(() => resolveRole(store, 'web')).toThrow(/counted, not graded/)
  })

  it('refuses a ceiling below the first cooldown', () => {
    expect(() =>
      resolveConfig({ destination: '.', conditions: { cooldown_minutes: 60, max_cooldown_minutes: 30 } }, dir),
    ).toThrow(ConfigError)
  })
})

describe('iteration 2: the report', () => {
  it('reports a seat whose probe is due as due, not as stopped', () => {
    const due = conditionsFrom([refused(60), refused(50), refused(40)], settings, NOW, () => A)
    const text = renderBudget([reading('fleet', A)], new Map(), [], due)
    expect(text).not.toContain('stopped on')
    expect(text).toContain('`seat:fleet:credential`')
    expect(text).toContain('next item')
  })
})

describe('iteration 3: the report', () => {
  it('reports a due seat whose reading failed as passed over, not as due a probe', () => {
    const due = conditionsFrom([refused(60), refused(50), refused(40)], settings, NOW, () => A)
    const failed: SeatUsage = { seat: seat('fleet', { tokenEnv: 'T' }), error: 'claude exited 1', fingerprint: A }
    const text = renderBudget([failed], new Map(), [], due)
    expect(text).not.toContain('due a probe')
    expect(text).toContain('passed over')
  })
})
