import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { tempDir } from './tmp.js'
import {
  budgetGate,
  BudgetError,
  chooseSeat,
  lineFor,
  parseOrgBudget,
  parseUsage,
  readAllSeats,
  hasSubscription,
  readUsage,
  describeWindow,
  renderBudget,
  roleReserves,
  type WindowState,
  resolveToken,
  percent,
  roleSharePercent,
  seatStatus,
  type Choice,
  type OrgBudget,
  type Seat,
  type SeatUsage,
  type SpendRecord,
  type Usage,
  type Window,
  type WindowReport,
} from '../src/budget.js'
import { WINDOW_LENGTH, boundsForSeats, type Observation, type SeatBounds } from '../src/capacity.js'
import { composeHandoff } from '../src/handoff.js'
import type { Role } from '../src/role.js'

/** Exactly what `claude -p '/usage'` returns. */
const REAL = `You are currently using your subscription to power your Claude Code usage

Current session: 17% used · resets Sep 13 at 8pm (America/Los_Angeles)
Current week (all models): 12% used · resets Sep 18 at 4pm (America/Los_Angeles)
Current week (Fable): 0% used · resets Sep 18 at 4pm (America/Los_Angeles)

What's contributing to your limits usage?
Approximate, based on local sessions on this machine — does not include other devices.

Last 24h · 1073 requests · 29 sessions
  100% of your usage came from subagent-heavy sessions`

const seat = (over: Partial<Seat> = {}): Seat => ({ id: 'adam', owner: 'adam@x.com', reserve: 0.5, ...over })
const usage = (session: number, week = 0): Usage => ({
  session: { percentUsed: session },
  week: { percentUsed: week },
  perModel: [],
})
const spend = (seatId: string, usd: number, role?: string): SpendRecord =>
  ({ seat: seatId, costUsd: usd, at: '2026-09-13T12:00:00Z', ...(role ? { role } : {}) })

describe('reading what the provider actually prints', () => {
  const u = parseUsage(REAL)

  it('takes both headline figures', () => {
    expect(u.session.percentUsed).toBe(17)
    expect(u.week.percentUsed).toBe(12)
  })

  it('keeps the reset times as written, since they are for a person to read', () => {
    expect(u.session.resetsAt).toBe('Sep 13 at 8pm (America/Los_Angeles)')
  })

  it('records the per-model weekly limit rather than dropping it', () => {
    // A fleet concentrated on one model can exhaust a limit the headline figures never show.
    expect(u.perModel).toEqual([
      { model: 'Fable', percentUsed: 0, resetsAt: 'Sep 18 at 4pm (America/Los_Angeles)' },
    ])
  })

  it('does not mistake the prose underneath for a limit', () => {
    expect(u.perModel).toHaveLength(1)
  })

  it('refuses output with no figures in it rather than reporting zero', () => {
    // Reporting 0% used from unparseable output would read as a completely free seat.
    expect(() => parseUsage('command not found')).toThrow(BudgetError)
  })

  it('survives a line without a reset time', () => {
    expect(parseUsage('Current session: 40% used').session).toEqual({ percentUsed: 40 })
  })
})

describe('whether a credential can have a window at all', () => {
  it('a subscription login can', () => {
    expect(hasSubscription({ authMethod: 'claude.ai', subscriptionType: 'team' })).toBe(true)
  })

  it('a setup-token credential cannot, reporting no subscription of any kind', () => {
    expect(hasSubscription({ authMethod: 'oauth_token' })).toBe(false)
  })

  it('an empty subscription is no subscription', () => {
    expect(hasSubscription({ subscriptionType: '' })).toBe(false)
  })
})

describe('a seat is read through its own credential', () => {
  // @scenario seat-budget: A seat is read through its own credential
  it('passes the seat token to the child rather than the ambient login', async () => {
    let seen: string | undefined
    await readUsage(seat({ tokenEnv: 'SEAT_ONE' }), { SEAT_ONE: 'tok-abc' }, async (env) => {
      seen = env['CLAUDE_CODE_OAUTH_TOKEN']
      return REAL
    })
    expect(seen).toBe('tok-abc')
  })

  // @scenario seat-budget: A missing token is refused, not substituted
  it('refuses when the named variable is unset, rather than falling back', async () => {
    // Falling back would read one seat and record it as another — the whole failure this
    // approach removes.
    await expect(readUsage(seat({ tokenEnv: 'MISSING' }), {}, async () => REAL)).rejects.toThrow(/is not set/)
  })

  it('uses the ambient login when a seat names no token', async () => {
    let seen: string | undefined = 'unset'
    await readUsage(seat(), {}, async (env) => {
      seen = env['CLAUDE_CODE_OAUTH_TOKEN']
      return REAL
    })
    expect(seen).toBeUndefined()
  })

  it('reads the token from a file when the seat names token_file', async () => {
    const path = join(tempDir('igor-test-token-'), 'token')
    writeFileSync(path, 'tok-from-file\n')
    let seen: string | undefined
    await readUsage(seat({ tokenFile: path }), {}, async (env) => {
      seen = env['CLAUDE_CODE_OAUTH_TOKEN']
      return REAL
    })
    expect(seen).toBe('tok-from-file')
  })

  it('refuses when token_file cannot be read', async () => {
    await expect(
      readUsage(seat({ tokenFile: '/nonexistent/igor-token' }), {}, async () => REAL),
    ).rejects.toThrow(/could not be read/)
  })

  it('runs token_command and takes its trimmed stdout', async () => {
    let seen: string | undefined
    await readUsage(seat({ tokenCommand: 'printf tok-from-cmd' }), {}, async (env) => {
      seen = env['CLAUDE_CODE_OAUTH_TOKEN']
      return REAL
    })
    expect(seen).toBe('tok-from-cmd')
  })

  it('refuses when token_command fails', async () => {
    await expect(readUsage(seat({ tokenCommand: 'exit 1' }), {}, async () => REAL)).rejects.toThrow(/failed/)
  })

  it('refuses when token_command prints nothing', async () => {
    await expect(readUsage(seat({ tokenCommand: 'true' }), {}, async () => REAL)).rejects.toThrow(/printed nothing/)
  })

  it('refuses a token_command that hangs, rather than waiting on it forever', async () => {
    // A short timeout stands in for the real one, so the test does not wait 10s on a command
    // that is never going to answer — `pass`/`op` blocked on an interactive prompt is exactly
    // this shape. The command outlives any delay a loaded machine adds to the timer, so the
    // timeout always lands first; `exec` makes the shell the sleep, so the kill reaches it.
    await expect(resolveToken({ tokenCommand: 'exec sleep 60' }, {}, 50)).rejects.toThrow(/timed out/)
  })

  it('names the credential when it carries no subscription, rather than blaming the parser', async () => {
    // A setup-token credential authenticates and spends, and `/usage` answers it with a cost
    // summary. Reporting that as unparseable output sends someone to read a regex.
    const COST = 'Total cost:  $0.0000\nTotal duration (API):  0s'
    await expect(
      readUsage(seat({ tokenEnv: 'S' }), { S: 'tok' }, async () => COST, async () => ({
        authMethod: 'oauth_token',
      })),
    ).rejects.toThrow(/carries no subscription/)
  })

  it('keeps the parse error when the credential does have a subscription', async () => {
    // Then the output changed shape, which is a different problem and wants its own text.
    await expect(
      readUsage(seat(), {}, async () => 'something else entirely', async () => ({
        authMethod: 'claude.ai',
        subscriptionType: 'team',
      })),
    ).rejects.toThrow(/no usage figures in output/)
  })

  it('keeps the parse error when the credential cannot be described at all', async () => {
    // A diagnosis that fails leaves the original standing; it never replaces it with a guess.
    await expect(
      readUsage(seat(), {}, async () => 'something else entirely', async () => undefined),
    ).rejects.toThrow(/no usage figures in output/)
  })

  it('does not ask about the credential when the reading parsed', async () => {
    let asked = false
    await readUsage(seat(), {}, async () => REAL, async () => {
      asked = true
      return undefined
    })
    expect(asked).toBe(false)
  })

  // @scenario seat-budget: One unreadable seat does not blind the rest
  it('one unreadable seat does not blind the others', async () => {
    const readings = await readAllSeats(
      [seat({ id: 'good' }), seat({ id: 'bad', tokenEnv: 'NOPE' })],
      {},
      async () => REAL,
    )
    expect(readings[0]?.usage?.session.percentUsed).toBe(17)
    expect(readings[1]?.usage).toBeUndefined()
    expect(readings[1]?.error).toMatch(/is not set/)
  })
})

describe('headroom is percent, straight from the reading', () => {
  it('takes the reserve off the top', () => {
    const s = seatStatus(seat({ reserve: 0.5 }), usage(17), 'session')
    expect(s.percentUsed).toBe(17)
    expect(s.reservePercent).toBe(50)
    expect(s.headroomPercent).toBe(33)
  })

  it('gives a dedicated seat the whole limit', () => {
    expect(seatStatus(seat({ dedicated: true, reserve: 0 }), usage(17), 'session').headroomPercent).toBe(83)
  })

  it('reports none rather than a negative once past the floor', () => {
    expect(seatStatus(seat({ reserve: 0.5 }), usage(80), 'session').headroomPercent).toBe(0)
  })
})

describe('a seat sitting exactly on its reserve', () => {
  const pool = { id: 'eng', seats: ['adam'] }
  const role = { name: 'triage' }
  const readings = (reserve: number, used: number): SeatUsage[] => [
    { seat: seat({ reserve }), usage: usage(used, 0) },
  ]

  // `reserve * 100` is inexact, so the subtraction that makes headroom can land a few ulps
  // above zero instead of on it. These are every integer usage a two-decimal reserve does it
  // at; finer reserves have their own, which the invariant below covers.
  for (const [reserve, used] of [
    [0.57, 43],
    [0.58, 42],
  ] as const) {
    it(`is not chosen at a ${reserve} reserve and ${used}% used`, () => {
      expect(chooseSeat(pool, readings(reserve, used), [], role).seat).toBeUndefined()
    })

    it(`prints no headroom at a ${reserve} reserve and ${used}% used`, () => {
      const rows = renderBudget(readings(reserve, used))
        .split('\n')
        .filter((l) => l.includes('session'))
      expect(rows).toHaveLength(1)
      // used, then reserve, then the headroom column the gate was just asked about.
      expect(rows[0]).toMatch(new RegExp(`\\s${used}%\\s+\\d+%\\s+0%\\s`))
    })
  }

  it('states the later of two shut windows\' hours, the line\'s crossing where the line shut one', () => {
    // The session is refused until 15:00Z. Half the week is left, so at a reserve of 0.57 the
    // week's line is 71.5% and a reading of 80% holds the seat until the line reaches it, which
    // is a day on and so the later of the two. At a reserve of 0.2 the line is 90%, and only the
    // session holds the seat.
    const shutOn = (reserve: number) => {
      const s = seat({ reserve })
      return budgetGate(
        { seats: [s], pools: [{ id: 'p', seats: ['adam'] }] },
        { name: 'triage', seat: 'pool:p' },
        [
          {
            seat: s,
            usage: {
              session: { percentUsed: 100, resetsAt: 'Sep 13 at 8am (America/Los_Angeles)' },
              week: { percentUsed: 80, resetsAt: 'Sep 16 at 6pm (America/Los_Angeles)' },
              perModel: [],
            },
          },
        ],
        [],
        new Map(),
        '2026-09-13T13:00:00.000Z',
      )
    }
    const crossing = Date.parse('2026-09-17T01:00:00.000Z') - (0.2 / 0.57) * 7 * 24 * 3_600_000
    expect(Date.parse(shutOn(0.57).resetAt!)).toBeCloseTo(crossing, -1)
    expect(shutOn(0.57).resetApproximate).toBe(true)
    expect(shutOn(0.57).blocked).toBe('spent')
    // The session's hour is the provider's own, so it is not hedged.
    expect(shutOn(0.2).resetAt).toBe('Sep 13 at 8am (America/Los_Angeles)')
    expect(shutOn(0.2).resetApproximate).toBeUndefined()
  })

  it('hedges the hour where a stated reset and a line\'s crossing fall on the same instant', () => {
    // The session is refused until 13:00Z. The week resets at 01:00Z on the 17th, and at a
    // reserve of 0.5 its line reaches a reading of 75% when half the week is left, also 13:00Z
    // on the 13th. The seat is back then only if the crossing holds, so the hour is approximate.
    const s = seat({ reserve: 0.5 })
    const g = budgetGate(
      { seats: [s], pools: [{ id: 'p', seats: ['adam'] }] },
      { name: 'triage', seat: 'pool:p' },
      [{ seat: s, usage: {
        session: { percentUsed: 100, resetsAt: 'Sep 13 at 6am (America/Los_Angeles)' },
        week: { percentUsed: 75, resetsAt: 'Sep 16 at 6pm (America/Los_Angeles)' },
        perModel: [],
      } }],
      [],
      new Map(),
      '2026-09-13T12:00:00.000Z',
    )
    expect(g.resetAt).toBe('2026-09-13T13:00:00.000Z')
    expect(g.resetApproximate).toBe(true)
  })

  const liveGate = (s: Seat, session: Usage['session'], week: Usage['week'], now: string) =>
    budgetGate(
      { seats: [s], pools: [{ id: 'p', seats: ['adam'] }] },
      { name: 'triage', seat: 'pool:p' },
      [{ seat: s, usage: { session, week, perModel: [] } }],
      [],
      new Map(),
      now,
    )

  // @scenario seat-budget: A crossing in either window hedges the hour
  it('hedges a stated reset that is the later hour, where the other window is shut at a crossing', () => {
    // Two of the session's five hours are left, so its line is 80% and reaches a reading of 95%
    // at 14:30Z. The week is refused until the 17th, which is the later hour.
    const g = liveGate(
      seat({ reserve: 0.5 }),
      { percentUsed: 95, resetsAt: 'Sep 13 at 8am (America/Los_Angeles)' },
      { percentUsed: 100, resetsAt: 'Sep 16 at 6pm (America/Los_Angeles)' },
      '2026-09-13T13:00:00.000Z',
    )
    expect(g.resetAt).toBe('Sep 16 at 6pm (America/Los_Angeles)')
    expect(g.resetApproximate).toBe(true)
    // The seat is named for the refused window, not for the one its line holds.
    expect(g.blocked).toBe('spent')
  })

  // @scenario seat-budget: A reading with no resolved reset is stated at its expiry
  it('states a week length from now for a seat read live and held on a reset that does not resolve', () => {
    const now = '2026-09-13T13:00:00.000Z'
    const held = (resetsAt?: string) =>
      liveGate(
        seat({ reserve: 0.3 }),
        { percentUsed: 10, resetsAt: 'Sep 13 at 8am (America/Los_Angeles)' },
        { percentUsed: 95, ...(resetsAt === undefined ? {} : { resetsAt }) },
        now,
      )
    for (const g of [held('tomorrow morning'), held()]) {
      expect(g.blocked).toBe('holding')
      expect(g.resetAt).toBe('2026-09-20T13:00:00.000Z')
      expect(g.resetApproximate).toBe(true)
    }
  })

  // @scenario seat-budget: Reporting says when the line passes the reading
  it('says in the report that a seat read live is holding back, and when its line passes the reading', () => {
    // 30% of the week is left, so a reserve of 0.3 puts the line at 91%. It reaches 94% when
    // 20% of the week is left.
    const s = seat({ reserve: 0.3 })
    const text = renderBudget(
      [{ seat: s, usage: {
        session: { percentUsed: 10, resetsAt: 'Dec 25 at 4pm (UTC)' },
        week: { percentUsed: 94, resetsAt: 'Dec 27 at 2:24pm (UTC)' },
        perModel: [],
      } }],
      new Map(),
      [],
      [],
      '2026-12-25T12:00:00.000Z',
    )
    expect(text).toContain('holding back — read live, at or past its line of 91%; the line passes it around 2026-12-26T04:48:00.000Z')
    expect(text).toContain('within its line — read live, ')
    // A window at exactly 100% is spent, not holding back.
    const full = renderBudget(
      [{ seat: s, usage: { session: { percentUsed: 100 }, week: { percentUsed: 10 }, perModel: [] } }],
      new Map(), [], [], '2026-12-25T12:00:00.000Z',
    )
    expect(full).toContain('spent — read live')
    expect(full).not.toContain('holding back')
  })

  // @scenario seat-budget: Reporting names an instant for each role's line
  it('names in the report, for each role\'s line, when that line passes the reading', () => {
    // A line is 100% less the reserve times the share of the week still left, so it rises as
    // the week runs out. With 30% left, the seat's reserve of 0.3 puts its line at 91%, and
    // the line reaches the reading of 94% when 20% is left. A role's reserve of 0.6 puts its
    // line at 82%, and that line reaches 94% when 10% is left.
    const s = seat({ reserve: 0.3 })
    const roles = roleReserves({ seats: [s], pools: [{ id: 'p', seats: ['adam'] }] }, [
      { name: 'frontend', reserve: 0.6, seat: 'pool:p' },
      { name: 'generalist' },
    ])
    const now = '2026-12-25T12:00:00.000Z'
    const reset = '2026-12-27T14:24:00.000Z'
    const live = renderBudget(
      [{ seat: s, usage: { session: { percentUsed: 10 }, week: { percentUsed: 94, resetsAt: 'Dec 27 at 2:24pm (UTC)' }, perModel: [] } }],
      new Map(), [], [], now, [], roles,
    )
    const week: Observation = { at: '2026-12-25T11:00:00.000Z', seat: 'adam', window: 'week', percentUsed: 94, resetsAt: reset, source: 'stream' }
    const logged = renderBudget(
      [{ seat: s, error: 'no subscription', unmeasured: true }],
      boundsForSeats([week], [], [s], now), [week], [], now, [], roles,
    )
    // The seat's own row carries Igor's spend in the week. A role's row does not repeat it.
    const spent = renderBudget(
      [{ seat: s, error: 'no subscription', unmeasured: true }],
      boundsForSeats([week], [{ seat: 'adam', costUsd: 4, at: '2026-12-25T10:00:00.000Z' }], [s], now), [week], [], now, [], roles,
    ).split('\n').filter((l) => l.includes(' week '))
    expect(spent[0]).toContain('Igors have spent $4.00 in the current week')
    expect(spent[1]).toContain('role "frontend": holding back')
    expect(spent[1]).not.toContain('Igors have spent')
    for (const text of [live, logged]) {
      const rows = text.split('\n').filter((l) => l.includes(' week '))
      expect(rows).toHaveLength(2)
      expect(rows[0]).toMatch(/^adam .* 30% .*at or past its line of 91%; the line passes it around 2026-12-26T04:48:00.000Z/)
      expect(rows[1]).toMatch(/^ .* 60% .*role "frontend": holding back — .*at or past its line of 82%; the line passes it around 2026-12-26T21:36:00.000Z/)
    }
  })

  // @scenario seat-budget: A role's own line is shown
  it('shows beside a seat\'s line the line of each role that draws on it with a larger reserve', () => {
    // Half the week is left at noon on the 25th, so a reserve of 0.3 puts the line at 85%.
    const a = seat({ id: 'a', reserve: 0 })
    const b = seat({ id: 'b', reserve: 0.5 })
    const org = { seats: [a, b], pools: [{ id: 'p', seats: ['a', 'b'] }] }
    const roles = roleReserves(org, [
      { name: 'frontend', reserve: 0.3 },
      { name: 'backend', reserve: 0.3, seat: 'a' },
      { name: 'ops', reserve: 0.3, seat: 'b' },
      { name: 'level', reserve: 0.5, seat: 'b' },
      { name: 'careful', reserve: 0.6, seat: 'a' },
      { name: 'generalist' },
      { name: 'lost', reserve: 0.9, seat: 'pool:gone' },
    ])
    const now = '2026-12-25T12:00:00.000Z'
    const usage = { session: { percentUsed: 10 }, week: { percentUsed: 40, resetsAt: 'Dec 29 at 12am (UTC)' }, perModel: [] }
    const text = renderBudget([{ seat: a, usage }, { seat: b, usage }], new Map(), [], [], now, [], roles)
    const week = text.split('\n').filter((l) => l.includes(' week '))
    // Seat `a` at 0: its own line of 100%, then the line its two roles at 0.3 check. They are
    // `backend`, which names the seat, and `frontend`, which names nothing and so draws on the
    // first pool.
    expect(week[0]).toMatch(/^a .* 0% .*below its line of 100%/)
    expect(week[1]).toMatch(/^ .* 30% .*roles "frontend", "backend": within its line — read live, 45% below its line of 85%/)
    // A second reserve on the same seat gets its own row, after the smaller one: a line of 70%.
    expect(week[2]).toMatch(/^ .* 60% .*role "careful": within its line — read live, 30% below its line of 70%/)
    // Seat `b` at 0.5 holds back as much as any role drawing on it does, so only its own line
    // is shown.
    expect(week[3]).toMatch(/^b .* 50% /)
    expect(week).toHaveLength(4)
    expect(text).not.toContain('lost')
    // Given no roles, the report is the seats' rows alone.
    expect(renderBudget([{ seat: a, usage }], new Map(), [], [], now).split('\n').filter((l) => l.includes(' week '))).toHaveLength(1)
  })

  it('shows a role\'s line on a seat nothing has read, which that role\'s Igor passes over', () => {
    const a = seat({ id: 'a', reserve: 0 })
    const roles = roleReserves({ seats: [a], pools: [] }, [{ name: 'frontend', reserve: 0.3, seat: 'a' }])
    const text = renderBudget([{ seat: a, error: 'no subscription', unmeasured: true }], new Map(), [], [], '2026-12-25T12:00:00.000Z', [], roles)
    const week = text.split('\n').filter((l) => l.includes(' week '))
    expect(week[0]).toContain('It carries no reserve, so work starts on it')
    expect(week[1]).toContain('role "frontend": unread')
    expect(week[1]).toContain('Passed over while a 30% reserve stands against it')
  })

  /** Both sides of the pairing at once: the gate spends a seat exactly when its row shows
   *  something to spend. Passing it means the two agree; which of them moved does not matter. */
  const agrees = (reserve: number, used: number): void => {
    const status = seatStatus(seat({ reserve }), usage(used, 0), 'session')
    const chosen = chooseSeat(pool, readings(reserve, used), [], role).seat !== undefined
    expect(chosen, `${reserve} / ${used}%`).toBe(percent(status.headroomPercent) !== '0%')
  }

  it('agrees with its row across every reserve a config can hold', () => {
    for (let r = 0; r < 100; r++) {
      for (let u = 0; u <= 100; u++) agrees(r / 100, u)
    }
  })

  it('agrees with its row on a reading finer than the column', () => {
    // `parseUsage` takes a fractional percentage, so headroom reaches the band between the
    // noise and what a column can print. A threshold finer than the column parts from the row
    // only here, and the row is what the gate has to answer to.
    agrees(0, 99.99999)
    agrees(0.5, 49.99999)
  })

  it('agrees with its row on either side of the reserve, down to what a row can print', () => {
    // A tenth of a thousandth of a point still prints, so it is still headroom, and a threshold
    // coarser than the column trades one disagreement for its mirror. Walking the boundary at
    // three-decimal reserves is also what reaches the 179 pairs whose headroom is noise rather
    // than nothing — two of them, and only two, sit at a whole percent used.
    for (let r = 0; r < 1000; r++) {
      const reserve = r / 1000
      const boundary = 100 - reserve * 100
      for (const off of [-0.1, -0.01, -0.001, -0.0001, 0, 0.0001, 0.001, 0.01, 0.1]) {
        const used = Number((boundary + off).toFixed(4))
        if (used < 0 || used > 100) continue
        agrees(reserve, used)
      }
    }
  })
})

describe('a seat nothing can read live, exactly on its line', () => {
  const pool = { id: 'eng', seats: ['adam'] }
  const role = { name: 'triage' }
  const NOW = '2026-09-13T13:00:00.000Z'
  /** A seat whose credential answered and reported no window: the only way to `derivedWindow`. */
  const unreadable = (s: Seat): SeatUsage => ({
    seat: s,
    error: 'seat "adam" is authenticated as oauth_token but its credential carries no subscription',
    unmeasured: true,
  })
  /** A session reading whose reset does not resolve, so the whole reserve is held and the line
   *  is `1 − r`. The week is read at 0%, so that it never blocks the seat and the session alone
   *  decides. */
  const bounds = (s: Seat, percentUsed: number): SeatBounds =>
    boundsForSeats(
      [
        { at: '2026-09-13T12:00:00.000Z', seat: 'adam', window: 'session', percentUsed, resetsPhrase: 'soon', source: 'stream' },
        { at: '2026-09-13T12:00:00.000Z', seat: 'adam', window: 'week', percentUsed: 0, resetsPhrase: 'soon', source: 'stream' },
      ],
      [],
      [s],
      NOW,
    )
  /** Both sides of the pairing at once: the gate starts work on a seat exactly when its row
   *  shows headroom, and where the gate passes the seat over, the row's state is the gate's
   *  verdict. */
  const agrees = (reserve: number, used: number): void => {
    const s = seat({ reserve })
    const b = bounds(s, used)
    const row = describeWindow(s, 'session', b.get('adam')?.session)
    const choice = chooseSeat(pool, [unreadable(s)], [], role, b)
    expect(choice.seat !== undefined, `${reserve} / ${used}%`).toBe(row.headroom !== '0%')
    expect(row.usable, `${reserve} / ${used}%`).toBe(choice.seat !== undefined)
    if (choice.seat === undefined) expect(row.state).toBe(choice.considered[0]?.verdict)
  }

  it('agrees with its row across every reserve a config can hold', () => {
    for (let r = 0; r < 100; r++) {
      for (let u = 0; u <= 100; u += 5) agrees(r / 100, u)
      agrees(r / 100, 100 - r)
    }
  })

  it('agrees with its row on either side of the line, down to what a row can print', () => {
    for (let r = 0; r < 1000; r += 7) {
      const reserve = r / 1000
      for (const off of [-0.1, -0.001, -0.0001, 0, 0.0001, 0.001, 0.1]) {
        const used = Number((100 - reserve * 100 + off).toFixed(4))
        if (used < 0 || used > 100) continue
        agrees(reserve, used)
      }
    }
  })

  it('prints a seat on its line as holding back, with no headroom', () => {
    const s = seat({ reserve: 0.45 })
    const row = describeWindow(s, 'session', bounds(s, 55).get('adam')?.session)
    expect(row).toMatchObject({ state: 'holding', usable: false, used: '55%', headroom: '0%' })
    expect(row.note).toContain('holding back — 55% used at 2026-09-13T12:00:00.000Z (rate-limit event), at or past its line of 55%')
  })

  it('hands the pool off on the hour the reading expires, where its reset did not resolve', () => {
    const s = seat({ reserve: 0.45 })
    const g = budgetGate({ seats: [s], pools: [{ id: 'p', seats: ['adam'] }] }, { name: 'triage', seat: 'pool:p' },
      [unreadable(s)], [], bounds(s, 55), NOW)
    expect(g.exhausted()).toBe(true)
    expect(g.blocked).toBe('holding')
    expect(g.resetAt).toBe('2026-09-13T17:00:00.000Z')
    expect(g.resetApproximate).toBe(true)
  })
})

describe('pool order is the allocation mechanism', () => {
  const readings = (a: number, b: number): SeatUsage[] => [
    { seat: seat({ id: 'igor-1', dedicated: true, reserve: 0 }), usage: usage(a, a) },
    { seat: seat({ id: 'adam', reserve: 0.5 }), usage: usage(b, b) },
  ]
  const pool = { id: 'eng', seats: ['igor-1', 'adam'] }
  const role = { name: 'triage' }

  it('drains dedicated capacity before a person’s', () => {
    expect(chooseSeat(pool, readings(10, 10), [], role).seat?.id).toBe('igor-1')
  })

  // @scenario seat-budget: A spent seat is passed over
  it('passes over a spent seat rather than stopping', () => {
    const c = chooseSeat(pool, readings(100, 10), [], role)
    expect(c.seat?.id).toBe('adam')
    expect(c.considered[0]?.why).toMatch(/session is 100% used/)
  })

  it('reports none when the whole pool is spent', () => {
    expect(chooseSeat(pool, readings(100, 100), [], role).seat).toBeUndefined()
  })

  it('blocks on the week even when the session is quiet', () => {
    // The session bites first and the week bites longest; either alone misses the other.
    const mixed: SeatUsage[] = [
      { seat: seat({ id: 'igor-1', dedicated: true, reserve: 0 }), usage: { session: { percentUsed: 5 }, week: { percentUsed: 100 }, perModel: [] } },
    ]
    const c = chooseSeat({ id: 'eng', seats: ['igor-1'] }, mixed, [], role)
    expect(c.seat).toBeUndefined()
    expect(c.considered[0]?.why).toMatch(/week is 100% used/)
  })

  it('skips a seat it could not read rather than assuming it is free', () => {
    // A seat whose credential answered and carries no subscription is bounded by observation
    // instead — see the derived-bound suite. This one's credential is in doubt, so no record
    // makes it safe to spend.
    const broken: SeatUsage[] = [{ seat: seat({ id: 'igor-1', reserve: 0.5 }), error: 'token missing' }]
    const c = chooseSeat({ id: 'eng', seats: ['igor-1'] }, broken, [], role)
    expect(c.seat).toBeUndefined()
    expect(c.considered[0]?.why).toBe('token missing')
  })
})

describe('budget_share is a ceiling, not a reservation', () => {
  const readings: SeatUsage[] = [{ seat: seat({ id: 'igor-1', dedicated: true, reserve: 0 }), usage: usage(50, 50) }]
  const pool = { id: 'p', seats: ['igor-1'] }
  /** An hour after 12:00Z, the time the `spend` helper stamps on its records. */
  const AT = '2026-09-13T13:00:00.000Z'

  // @scenario seat-budget: A role's share derived from its spend
  it('apportions the limit by each role’s share of recorded spend', () => {
    // Half of Igor's spend is half of Igor's share of the limit: 50% used, so 25 points.
    const records = [spend('igor-1', 5, 'triage'), spend('igor-1', 5, 'docs')]
    expect(roleSharePercent(records, 'igor-1', 'triage', 50)).toBe(25)
  })

  it('stops a role at its ceiling while the seat still has room', () => {
    const records = [spend('igor-1', 9, 'triage'), spend('igor-1', 1, 'docs')]
    const c = chooseSeat(pool, readings, records, { name: 'triage', budgetShare: 0.4 }, new Map(), [], AT)
    expect(c.seat).toBeUndefined()
    expect(c.considered[0]?.why).toMatch(/at its 0.4 ceiling/)
  })

  it('stops a role exactly at its ceiling on a seat read live', () => {
    // Four fifths of Igor's spend on a window 50% used is 40 points, and the ceiling is 40.
    const records = [spend('igor-1', 8, 'triage'), spend('igor-1', 2, 'docs')]
    const c = chooseSeat(pool, readings, records, { name: 'triage', budgetShare: 0.4 }, new Map(), [], AT)
    expect(c.seat).toBeUndefined()
    expect(c.considered[0]).toMatchObject({ verdict: 'share' })
  })

  // @scenario seat-budget: Unused capacity is available to another role
  it('lets another role use what the first is not', () => {
    const records = [spend('igor-1', 9, 'triage'), spend('igor-1', 1, 'docs')]
    expect(chooseSeat(pool, readings, records, { name: 'docs', budgetShare: 0.4 }).seat?.id).toBe('igor-1')
  })

  // @scenario seat-budget: Ceilings need not sum to one
  it('allows several roles to declare the same ceiling', () => {
    for (const name of ['a', 'b', 'c']) {
      expect(chooseSeat(pool, readings, [], { name, budgetShare: 0.4 }).seat?.id).toBe('igor-1')
    }
  })

  // The role's ceiling of 1 never binds here. The seat's reserve line stops the role first, whatever its ceiling.
  // @scenario seat-budget: A busy role cannot starve the seat's owner
  it('cannot reach past the seat’s reserve however generous it is', () => {
    const shared: SeatUsage[] = [{ seat: seat({ id: 'adam', reserve: 0.9 }), usage: usage(15, 15) }]
    const c = chooseSeat({ id: 'p', seats: ['adam'] }, shared, [], { name: 'greedy', budgetShare: 1 })
    expect(c.seat).toBeUndefined()
    expect(c.considered[0]?.why).toMatch(/at or past its line of 10%/)
    expect(c.considered[0]?.verdict).toBe('holding')
  })

  const unreadable = (s: Seat): SeatUsage => ({ seat: s, error: 'carries no subscription', unmeasured: true })
  const weekRead = (over: Partial<Observation> = {}): Observation => ({
    at: '2026-09-13T12:30:00.000Z', seat: 'adam', window: 'week', percentUsed: 60, resetsAt: '2026-09-18T00:00:00.000Z',
    source: 'stream', noSession: true, ...over,
  })
  const shared = seat({ id: 'adam', reserve: 0 })
  const derived = (rows: Observation[], records: SpendRecord[], share = 0.3) =>
    chooseSeat({ id: 'p', seats: ['adam'] }, [unreadable(shared)], records, { name: 'triage', budgetShare: share },
      boundsForSeats(rows, records, [shared], AT))

  // @scenario seat-budget: A share is measured against the reading
  it('measures a share against the reading, on a seat with no capacity figure', () => {
    // Half of Igor's spend on a week read at 60% is 30 points, which is the ceiling.
    const records = [spend('adam', 5, 'triage'), spend('adam', 5, 'docs')]
    expect(boundsForSeats([weekRead()], [], [shared], AT).get('adam')?.week?.capacity).toBeUndefined()
    const c = derived([weekRead()], records)
    expect(c.seat).toBeUndefined()
    expect(c.considered[0]).toMatchObject({ verdict: 'share', why: 'role "triage" is at its 0.3 ceiling for the week' })
    expect(derived([weekRead({ percentUsed: 59 })], records).seat?.id).toBe('adam')
  })

  // @scenario seat-budget: Spend from an earlier window does not count toward the ceiling
  it('counts none of the cost recorded before the window the reading is of', () => {
    const lastWeek: SpendRecord = { seat: 'adam', costUsd: 50, at: '2026-09-10T23:59:59.000Z', role: 'triage' }
    const thisWeek: SpendRecord = { seat: 'adam', costUsd: 1, at: '2026-09-11T00:00:01.000Z', role: 'docs' }
    expect(derived([weekRead()], [lastWeek, thisWeek]).seat?.id).toBe('adam')
    expect(derived([weekRead()], [{ ...lastWeek, at: '2026-09-11T00:00:01.000Z' }, thisWeek]).seat).toBeUndefined()
  })

  // @scenario seat-budget: An unresolved reset counts one window length back from the reading
  it('counts the window length before the reading where its reset does not resolve', () => {
    const { resetsAt: _, ...unresolved } = weekRead({ resetsPhrase: 'soon' })
    const inside: SpendRecord = { seat: 'adam', costUsd: 5, at: '2026-09-06T12:30:01.000Z', role: 'triage' }
    const before: SpendRecord = { seat: 'adam', costUsd: 5, at: '2026-09-06T12:30:00.000Z', role: 'triage' }
    expect(derived([unresolved], [inside]).seat).toBeUndefined()
    expect(derived([unresolved], [before]).seat?.id).toBe('adam')
  })

  // The record is the spend log. Spend is recorded here, and no reading of the window.
  // @scenario seat-budget: A window with no reading gives the ceiling nothing to measure
  // @scenario seat-budget: The record does not decide exhaustion
  it('judges nothing for a window nothing has read', () => {
    const records = [spend('adam', 5, 'triage')]
    const c = derived([], records)
    expect(c.seat?.id).toBe('adam')
    expect(c.reason).toBe('adam carries no reserve and nothing has read it, so work starts on it unread')
  })

  it('counts only the current window\'s cost on a seat read live, too', () => {
    const live: SeatUsage[] = [{
      seat: shared,
      usage: { session: { percentUsed: 0 }, week: { percentUsed: 60, resetsAt: 'Sep 17 at 5pm (America/Los_Angeles)' }, perModel: [] },
    }]
    const choose = (at: string) =>
      chooseSeat({ id: 'p', seats: ['adam'] }, live, [{ seat: 'adam', costUsd: 5, at, role: 'triage' }],
        { name: 'triage', budgetShare: 0.3 }, new Map(), [], AT)
    expect(choose('2026-09-11T00:00:01.000Z').seat).toBeUndefined()
    expect(choose('2026-09-10T23:59:59.000Z').seat?.id).toBe('adam')
  })

  // @scenario seat-budget: No recorded spend attributes nothing
  it('attributes nothing when no spend is recorded yet', () => {
    expect(roleSharePercent([], 'igor-1', 'triage', 50)).toBe(0)
  })
})

describe('the gate the loop consumes', () => {
  const org = { seats: [seat({ id: 'igor-1', dedicated: true, reserve: 0 })], pools: [{ id: 'eng', seats: ['igor-1'] }] }

  it('does not read as exhausted when no seats are configured', () => {
    expect(budgetGate({ seats: [], pools: [] }, { name: 'r' }, [], []).exhausted()).toBe(false)
  })

  // One seat below the role's line is all the role needs: the gate is then not exhausted.
  // @scenario seat-budget: One admitted seat is enough
  it('passes when there is room, naming the seat that pays', () => {
    const g = budgetGate(org, { name: 'r', seat: 'pool:eng' }, [{ seat: org.seats[0]!, usage: usage(10, 10) }], [])
    expect(g.exhausted()).toBe(false)
    expect(g.seat).toBe('igor-1')
  })

  it('carries the reset time through, so a handoff can say when capacity returns', () => {
    // Both windows are shut, so the seat waits on the later, and the week carries the reset it
    // waits on. A week with none leaves the return off the clock rather than borrowing the
    // session's, which is a different case and is tested with the rest of the live path.
    const full: SeatUsage[] = [
      { seat: org.seats[0]!, usage: {
        session: { percentUsed: 100, resetsAt: '8pm' },
        week: { percentUsed: 100, resetsAt: 'Friday 9am' },
        perModel: [],
      } },
    ]
    const g = budgetGate(org, { name: 'r', seat: 'pool:eng' }, full, [])
    expect(g.exhausted()).toBe(true)
    expect(g.resetAt).toBe('Friday 9am')
  })

  it('honours a role pinned to one seat rather than a pool', () => {
    const g = budgetGate(org, { name: 'r', seat: 'igor-1' }, [{ seat: org.seats[0]!, usage: usage(10, 10) }], [])
    expect(g.seat).toBe('igor-1')
  })

  it('refuses a name nothing declares rather than substituting the first pool', () => {
    const g = budgetGate(org, { name: 'r', seat: 'igor-2' }, [{ seat: org.seats[0]!, usage: usage(10, 10) }], [])
    expect(g.exhausted()).toBe(true)
    expect(g.seat).toBeUndefined()
    expect(g.reason).toMatch(/names "igor-2", which is not declared/)
  })

  it('still falls to the first declared pool for a role that names nothing', () => {
    const g = budgetGate(org, { name: 'r' }, [{ seat: org.seats[0]!, usage: usage(10, 10) }], [])
    expect(g.seat).toBe('igor-1')
  })
})

describe('reporting', () => {
  // @scenario seat-budget: Per-model limit surfaced
  it('shows both windows and any per-model limit', () => {
    const out = renderBudget([{ seat: seat({ id: 'igor-1', dedicated: true, reserve: 0 }), usage: parseUsage(REAL) }])
    expect(out).toMatch(/session\s+17%/)
    expect(out).toMatch(/week\s+12%/)
    expect(out).toMatch(/wk:Fable/)
  })

  it('says why a seat could not be read instead of leaving a blank row', () => {
    expect(renderBudget([{ seat: seat(), error: 'token missing' }])).toMatch(/token missing/)
  })
})

describe('an operator can tell the states apart from the report alone', () => {
  const NOW = '2026-09-13T13:00:00.000Z'
  const at = '2026-09-13T12:00:00.000Z'
  const obs = (over: Partial<Observation>): Observation =>
    ({ at, seat: 'x', window: 'session', percentUsed: 50, resetsAt: '2026-09-13T14:00:00.000Z', source: 'stream', ...over })
  const paid = (seatId: string, usd: number, when = '2026-09-13T11:00:00.000Z'): SpendRecord =>
    ({ seat: seatId, costUsd: usd, at: when })
  const unmeasurable = (s: Seat): SeatUsage =>
    ({ seat: s, unmeasured: true, error: `seat "${s.id}" carries no subscription.` })

  const seats: Seat[] = [
    { id: 'live', reserve: 0, dedicated: true, tokenEnv: 'T' },
    { id: 'badtoken', reserve: 0.5, tokenEnv: 'GONE' },
    { id: 'virgin', reserve: 0.5, tokenEnv: 'T' },
    { id: 'freewheel', reserve: 0, tokenEnv: 'T' },
    { id: 'uncalibrated', reserve: 0.5, tokenEnv: 'T' },
    { id: 'calibrated', reserve: 0.25, tokenEnv: 'T' },
    { id: 'refused', reserve: 0.1, tokenEnv: 'T' },
    { id: 'holding', reserve: 0.5, tokenEnv: 'T' },
  ]
  const observations: Observation[] = [
    // Read three times and still uncalibrated: 0% divides into nothing, and the 6% row has no
    // Igor spend inside the instance it saw. This is Adam's own seat, to the row.
    obs({ seat: 'uncalibrated', window: 'session', percentUsed: 0, resetsAt: '2026-09-13T14:00:00.000Z' }),
    obs({ seat: 'uncalibrated', window: 'week', percentUsed: 6, resetsAt: '2026-09-18T16:00:00.000Z' }),
    obs({ seat: 'uncalibrated', window: 'week', percentUsed: 0, resetsAt: '2026-09-18T16:00:00.000Z', model: 'Fable' }),
    obs({ seat: 'calibrated', window: 'session', percentUsed: 50 }),
    obs({ seat: 'refused', window: 'session', percentUsed: 100, source: 'limit' }),
    // An hour of the session's five is left, so a reserve of 0.5 puts its line at 90%.
    obs({ seat: 'holding', window: 'session', percentUsed: 95, source: 'stream' }),
  ]
  const records = [paid('calibrated', 10)]
  const bounds = boundsForSeats(observations, records, seats, NOW)
  const readings: SeatUsage[] = [
    { seat: seats[0]!, usage: parseUsage(REAL) },
    { seat: seats[1]!, error: 'seat "badtoken" names $GONE, which is not set' },
    ...seats.slice(2).map((s) => unmeasurable(s)),
  ]
  const out = renderBudget(readings, bounds, observations)
  /** The seat's own lines. A report holding eight seats matches any phrase somewhere, so every
   *  assertion here is against the lines that actually carry the id. */
  const rows = (id: string): string => out.split('\n').filter((l) => l.startsWith(id)).join('\n')

  it('reports a seat that could be read on its reading, in percent', () => {
    expect(rows('live')).toMatch(/session\s+17%\s+0%\s+83%/)
    expect(rows('live')).toContain('read live')
    expect(rows('live')).not.toContain('$')
  })

  it('tells an unreadable credential from everything a record could say about the seat', () => {
    expect(rows('badtoken')).toContain('credential unreadable')
    expect(rows('badtoken')).toContain('$GONE')
    expect(rows('badtoken')).not.toContain('never been observed')
    expect(rows('badtoken')).not.toContain('no headroom')
  })

  // The report's word for a seat with no observation is `unread`.
  // @scenario seat-budget: An unmeasured seat reads as unmeasured
  it('tells a seat nothing has read from one that is broken, or spent', () => {
    expect(rows('virgin')).toContain('unread — nothing has read the session')
    expect(rows('virgin')).toContain('Passed over while a 50% reserve stands against it, until a run or a seat probe reads it')
    expect(rows('virgin')).not.toContain('unreadable')
    expect(rows('virgin')).not.toContain('spent')
  })

  it('says an unreserved seat nothing has read is worked on anyway, rather than reading as passed over', () => {
    expect(rows('freewheel')).toContain('nothing has read the session')
    expect(rows('freewheel')).toContain("It carries no reserve, so work starts on it and the provider's refusal is what stops it")
    expect(rows('freewheel')).not.toContain('Passed over')
  })

  it('shows a seat read and below its lines as within them, with no capacity figure needed', () => {
    const text = rows('uncalibrated')
    // The seat reserves half. An hour of the session is left, so its line is 90%. Of the week,
    // 123 of 168 hours are.
    expect(text).toContain('within its line — 0% used at 2026-09-13T12:00:00.000Z (rate-limit event), 90% below its line of 90%')
    expect(text).toContain('within its line — 6% used at 2026-09-13T12:00:00.000Z (rate-limit event)')
    expect(text).not.toContain('unread')
    expect(text).not.toContain('capacity')
    // The per-model row it wrote is shown too, rather than disappearing off the derived path.
    expect(out).toContain('wk:Fable')
  })

  it('shows Igor spend on a window with no capacity figure', () => {
    const s: Seat = { id: 'observed-unbounded', reserve: 0.5, tokenEnv: 'T' }
    const o = obs({ seat: s.id, window: 'session', percentUsed: 0, resetsAt: '2026-09-13T14:00:00.000Z' })
    const b = boundsForSeats([o], [paid(s.id, 4, '2026-09-13T12:30:00.000Z')], [s], NOW)
    expect(b.get(s.id)?.session?.capacity).toBeUndefined()
    expect(renderBudget([unmeasurable(s)], b, [o])).toContain('Igors have spent $4.00 in the current session')
  })

  it('says Igors have spent nothing in a window that has a capacity figure and no spend', () => {
    const s: Seat = { id: 'idle', reserve: 0.5, tokenEnv: 'T' }
    // The figure comes from a reading of the week that ended on the 11th and the spend that
    // reading saw. No spend is recorded in the week `NOW`, the 13th, is in.
    const o = obs({ seat: s.id, window: 'week', percentUsed: 10, at: '2026-09-08T12:00:00.000Z', resetsAt: '2026-09-11T00:00:00.000Z' })
    const bound = boundsForSeats([o], [paid(s.id, 4, '2026-09-07T12:00:00.000Z')], [s], NOW).get(s.id)?.week
    expect(bound?.capacity?.capacityUsd).toBe(40)
    const d = describeWindow(s, 'week', bound)
    expect(d.note).toContain('Igors have spent $0.00 in the current week')
  })

  it('does not call the row a capacity figure came from the window\'s last reading', () => {
    // The figure came from the reading at 40%. A refusal a day later, itself expired, is newer.
    const s: Seat = { id: 'stale', reserve: 0.5, tokenEnv: 'T' }
    const read = obs({ seat: s.id, window: 'week', percentUsed: 40, at: '2026-09-01T12:00:00.000Z', resetsAt: '2026-09-05T12:00:00.000Z', source: 'stream' })
    const { resetsAt: _none, ...refused } = obs({ seat: s.id, window: 'week', percentUsed: 100, at: '2026-09-02T12:00:00.000Z', source: 'limit', resetsPhrase: 'soon' })
    const bound = boundsForSeats([read, refused], [paid(s.id, 4, '2026-09-01T10:00:00.000Z')], [s], NOW).get(s.id)?.week
    const d = describeWindow(s, 'week', bound)
    expect(d.state).toBe('unread')
    expect(d.note).not.toContain('last reading, 40% used')
    expect(d.note).toContain('nothing has read the week since it last reset')
  })

  it('keeps the columns aligned on a reading printed to four decimals', () => {
    const s: Seat = { id: 'big', reserve: 0.5, tokenEnv: 'T' }
    // The reset does not resolve, so the line is 50%.
    const o: Observation = { at, seat: 'big', window: 'week', percentUsed: 12.3456, resetsPhrase: 'soon', source: 'stream' }
    const text = renderBudget([unmeasurable(s)], boundsForSeats([o], [paid(s.id, 1200, at)], [s], NOW), [o])
    const lines = text.split('\n')
    const header = lines[0]!
    const week = lines.find((l) => l.startsWith('big') && l.includes('week'))!
    // Right-aligned columns end where their heading ends, on every row and whatever is in them.
    for (const column of ['used', 'reserve', 'headroom'] as const) {
      const cell = { used: '12.3456%', reserve: '50%', headroom: '37.6544%' }[column]
      expect(week.indexOf(cell) + cell.length, column).toBe(header.indexOf(column) + column.length)
    }
  })

  it('prints a reserve as a percentage rather than as the noise of a binary multiply', () => {
    // 0.29 * 100 is 28.999999999999996, and 100 minus that carries the noise on into headroom.
    // In a report whose job is to be believed, that reads as an arithmetic bug.
    const s: Seat = { id: 'noisy', reserve: 0.29, tokenEnv: 'T' }
    for (const text of [renderBudget([unmeasurable(s)]), renderBudget([{ seat: s, usage: parseUsage(REAL) }])]) {
      expect(text).toContain('29%')
      expect(text).not.toMatch(/\d\.\d{6,}/)
    }
  })

  it('shows a refused window as spent, on the refusal it rests on, named once', () => {
    const d = describeWindow(seats.find((s) => s.id === 'refused')!, 'session', bounds.get('refused')?.session)
    expect(d).toMatchObject({ state: 'spent', usable: false, used: '100%', headroom: '0%', resets: '2026-09-13T14:00:00.000Z' })
    expect(d.note).toContain('spent — 100% used at 2026-09-13T12:00:00.000Z (limit); it resets at 2026-09-13T14:00:00.000Z')
    expect(d.note.match(/100% used at/g)).toHaveLength(1)
  })

  // @scenario seat-budget: Headroom legible per window
  // @scenario seat-budget: A capacity figure is information
  it('shows the reading, the reserve, the headroom to the line, the reset, Igor spend and the capacity figure', () => {
    const text = rows('calibrated')
    // An hour of the session is left, so a reserve of 0.25 puts its line at 95%.
    expect(text).toMatch(/50%\s+25%\s+45%\s+2026-09-13T14:00:00\.000Z/)
    expect(text).toContain('within its line — 50% used at 2026-09-13T12:00:00.000Z (rate-limit event), 45% below its line of 95%')
    expect(text).toContain('Igors have spent $10.00 in the current session')
    expect(text).toContain('$20.00 capacity observed, from 50% used at 2026-09-13T12:00:00.000Z (rate-limit event)')
  })

  it('tells a spent window from an unread one on the same seat, and says when it is back', () => {
    const text = rows('refused')
    expect(text).toContain('spent — 100% used at 2026-09-13T12:00:00.000Z (limit); it resets at 2026-09-13T14:00:00.000Z')
    expect(text).toContain('nothing has read the week')
  })

  it('says a seat at or past its line is holding back, and when the line passes its reading', () => {
    const text = rows('holding')
    expect(text).toContain('holding back — 95% used at 2026-09-13T12:00:00.000Z (rate-limit event), at or past its line of 90%')
    // The line reaches 95% when half an hour of the session is left.
    expect(text).toContain('the line passes it around 2026-09-13T13:30:00.000Z')
    expect(text).not.toContain('spent —')
  })

  // @scenario seat-budget: A seat whose readings have all reset reads as unread
  it('shows a reading past its reset as saying nothing of the present', () => {
    const later = '2026-09-13T14:00:00.000Z'
    const d = (id: string) =>
      describeWindow(seats.find((s) => s.id === id)!, 'session', boundsForSeats(observations, records, seats, later).get(id)?.session)
    expect(d('holding')).toMatchObject({ state: 'unread', usable: false })
    expect(d('holding')).not.toHaveProperty('used')
    expect(d('holding').note).toContain(
      "unread — the session's last reading, 95% used at 2026-09-13T12:00:00.000Z (rate-limit event), has passed its reset " +
        'and says nothing of the present',
    )
    expect(d('refused').state).toBe('unread')
    expect(d('refused').note).not.toContain('spent —')
  })

  it('gives every state a line no other state could have produced', () => {
    // Two states whose sentences differ only in a number are not told apart by a reader, so the
    // shapes are compared with the numbers and instants taken out.
    const shapes = new Map<string, WindowState>()
    for (const s of seats.slice(2)) {
      for (const w of ['session', 'week'] as const) {
        const d = describeWindow(s, w, bounds.get(s.id)?.[w])
        const shape = d.note
          .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, '<at>')
          .replace(/[\d.]+/g, '<n>')
          .replace(new RegExp(`\\b(${s.id}|session|week)\\b`, 'g'), '<w>')
        const seen = shapes.get(shape)
        expect(seen ?? d.state, shape).toBe(d.state)
        shapes.set(shape, d.state)
      }
    }
    expect(new Set(shapes.values())).toEqual(new Set<WindowState>(['unread', 'within', 'holding', 'spent']))
  })

  it('classifies each seat as the state it is in, and not as a neighbouring one', () => {
    const state = (id: string, w: 'session' | 'week'): WindowState | undefined =>
      describeWindow(seats.find((s) => s.id === id)!, w, bounds.get(id)?.[w]).state
    expect(state('virgin', 'session')).toBe('unread')
    expect(state('freewheel', 'session')).toBe('unread')
    expect(state('uncalibrated', 'session')).toBe('within')
    expect(state('uncalibrated', 'week')).toBe('within')
    expect(state('calibrated', 'session')).toBe('within')
    expect(state('refused', 'session')).toBe('spent')
    expect(state('holding', 'session')).toBe('holding')
    // Unread on a reserved seat and on an unreserved one are one state and two answers: the
    // first is passed over, the second is worked on.
    expect(describeWindow(seats[2]!, 'session', undefined).usable).toBe(false)
    expect(describeWindow(seats[2]!, 'session', undefined).note).not.toContain('undefined')
    expect(describeWindow(seats[3]!, 'session', undefined).usable).toBe(true)
  })

  it('shows the derived rows of a seat with a reading, with no line saying nothing reports its windows', () => {
    expect(rows('calibrated')).toContain('$20.00 capacity observed')
    expect(out).not.toContain('seat "calibrated" has no unexpired reading')
    expect(out).not.toContain('carries no subscription')
  })
})

describe('the report says what a seat\'s events showed', () => {
  const NOW = '2026-09-27T15:00:00.000Z'
  const AT = '2026-09-27T14:02:11.000Z'
  const adam: Seat = { id: 'adam', reserve: 0.2, tokenEnv: 'T' }
  const sam: Seat = { id: 'sam', reserve: 0.2, tokenEnv: 'T' }
  const unmeasurable = (s: Seat): SeatUsage => ({ seat: s, unmeasured: true, error: `seat "${s.id}" carries no subscription.` })
  const obs = (over: Partial<Observation>): Observation => ({
    at: AT, seat: 'adam', window: 'week', percentUsed: 86, resetsAt: '2026-10-02T23:00:00.000Z', source: 'stream', ...over,
  })
  const session = (over: Partial<Observation> = {}) => obs({ window: 'session', percentUsed: 10, resetsAt: '2026-09-27T18:00:00.000Z', ...over })
  const report = (rows: Observation[], now = NOW, readings: SeatUsage[] = [unmeasurable(adam), unmeasurable(sam)]) => {
    const spend: SpendRecord[] = [{ seat: 'adam', costUsd: 17.2, at: '2026-09-27T10:00:00.000Z' }]
    return renderBudget(readings, boundsForSeats(rows, spend, [adam, sam], now), rows)
  }
  const WARNING = '!  the provider warned at 2026-09-27T14:02:11.000Z that seat "adam" is past 75% of its week'
  const UNREAD = (id: string) =>
    `!  seat "${id}" has no unexpired reading: /usage reports no window to its token, and no worker run or probe ` +
    'has read a window of it since that window last reset'

  it('names the route of a figure derived from a stream row, and of one from a refusal', () => {
    expect(report([obs({})])).toContain('$20.00 capacity observed, from 86% used at 2026-09-27T14:02:11.000Z (rate-limit event)')
    expect(report([obs({ source: 'limit' })])).toContain('from 86% used at 2026-09-27T14:02:11.000Z (limit)')
    expect(report([obs({ source: 'limit' })])).not.toContain('rate-limit event')
  })

  // @scenario seat-budget: A warning is shown
  it('shows the provider\'s warning under the seat whose newest reading carries it', () => {
    const out = report([obs({ status: 'allowed_warning', surpassedThreshold: 0.75 }), session()])
    expect(out).toContain(WARNING)
    expect(out.split('\n').filter((l) => l.includes('the provider warned'))).toHaveLength(1)
  })

  it('shows a warning that came with no threshold without inventing one', () => {
    expect(report([obs({ status: 'allowed_warning' })])).toContain(
      '!  the provider warned at 2026-09-27T14:02:11.000Z that seat "adam" has passed a warning threshold of its week',
    )
  })

  it('shows no warning for a reading that carries none, one a newer reading replaced, or one that has reset', () => {
    const warned = obs({ status: 'allowed_warning', surpassedThreshold: 0.75 })
    expect(report([obs({ status: 'allowed', surpassedThreshold: 0.75 })])).not.toContain('the provider warned')
    expect(report([obs({ status: 'allowed' })]).trimEnd().split('\n')).not.toContain('')
    expect(report([warned, obs({ at: '2026-09-27T14:30:00.000Z', status: 'allowed' })])).not.toContain('the provider warned')
    expect(report([warned], '2026-10-02T23:00:00.000Z')).not.toContain('the provider warned')
  })

  it('shows the warning under a seat whose usage was read live, too', () => {
    const live: SeatUsage[] = [{ seat: adam, usage: parseUsage(REAL) }]
    expect(report([obs({ status: 'allowed_warning', surpassedThreshold: 0.75 })], NOW, live)).toContain(WARNING)
  })

  it('says a seat nothing has read has no reading, and says it of no seat with one', () => {
    const out = report([obs({})])
    expect(out).toContain(UNREAD('sam'))
    expect(out).not.toContain(UNREAD('adam'))
    expect(out).not.toContain('carries no subscription')
  })

  it('says so again once every reading of the seat has reset', () => {
    expect(report([session()], '2026-09-27T17:59:59.000Z')).not.toContain(UNREAD('adam'))
    expect(report([session()], '2026-09-27T18:00:00.000Z')).toContain(UNREAD('adam'))
  })

  it('counts a refusal read from an envelope as a reading of the seat', () => {
    expect(report([session({ percentUsed: 100, source: 'limit' })])).not.toContain(UNREAD('adam'))
  })

  // @scenario seat-budget: A seat with no session window is not reported as unread
  it('says a seat has no session window, with no figure, and does not call the session unread', () => {
    const out = report([obs({ noSession: true })])
    const row = out.split('\n').find((l) => l.startsWith('adam') && l.includes('session'))
    expect(row).toMatch(/^adam\s+session\s+—\s+—\s+—\s+—\s+no session window — the provider reports only a week for this seat$/)
    expect(out.split('\n').filter((l) => l.includes('no session window'))).toHaveLength(1)
    expect(out.split('\n').filter((l) => l.startsWith('adam') && l.includes('session'))).toHaveLength(1)
    expect(out.split('\n').find((l) => l.startsWith('sam') && l.includes('session'))).toContain('nothing has read the session')
  })

  it('shows the warning under a seat whose usage could not be read at all', () => {
    const failed: SeatUsage[] = [{ seat: adam, error: 'claude /usage timed out after 30s', fingerprint: 'abc' }]
    const out = report([obs({ status: 'allowed_warning', surpassedThreshold: 0.75 })], NOW, failed)
    expect(out).toContain('credential unreadable')
    expect(out).toContain(WARNING)
  })

  // @scenario seat-budget: A later refusal still holds the seat
  // @scenario seat-budget: A role can spend a seat with no session window
  it('agrees with the gate, which judges a seat with no session window on its week alone', () => {
    // First a seat the log says has no session window: chosen on its week. Then the same seat
    // with a session window nothing has read: passed over as unread. Last, a refused session,
    // which shuts the seat though an older row said it has no session window.
    const reserved: Seat = { ...adam }
    const choose = (rows: Observation[]) =>
      chooseSeat({ id: 'p', seats: ['adam'] }, [unmeasurable(reserved)], [], { name: 'triage' },
        boundsForSeats(rows, [], [reserved], NOW))
    expect(choose([obs({ percentUsed: 10, noSession: true })]).seat?.id).toBe('adam')
    expect(choose([obs({ percentUsed: 10, noSession: false })]).seat).toBeUndefined()
    const refused = session({ at: '2026-09-27T14:30:00.000Z', percentUsed: 100, source: 'limit' })
    expect(choose([obs({ percentUsed: 10, noSession: true }), refused]).seat).toBeUndefined()
  })

  // @scenario seat-budget: A reserved seat with no session window is drawn on
  it('gives the week\'s figure as the reason a seat with no session window was chosen', () => {
    const reserved: Seat = { ...adam }
    const choice = chooseSeat({ id: 'p', seats: ['adam'] }, [unmeasurable(reserved)], [], { name: 'triage' },
      boundsForSeats([obs({ percentUsed: 10, noSession: true })], [], [reserved], NOW))
    // Of the week, 128 of 168 hours are left, so a reserve of 0.2 puts its line at 84.7619%.
    expect(choice.reason).toBe('adam is 74.7619% below its week line')
  })

  it('measures a role\'s share on the week alone where the seat has no session window', () => {
    const spend: SpendRecord[] = [{ seat: 'adam', role: 'dev', costUsd: 6, at: '2026-09-27T14:30:00.000Z' }]
    const choose = (budgetShare: number) =>
      chooseSeat({ id: 'p', seats: ['adam'] }, [unmeasurable(adam)], spend, { name: 'dev', budgetShare },
        boundsForSeats([obs({ percentUsed: 10, noSession: true })], spend, [adam], NOW))
    expect(choose(0.5).seat?.id).toBe('adam')
    expect(choose(0.1).considered[0]).toMatchObject({ verdict: 'share', why: 'role "dev" is at its 0.1 ceiling for the week' })
  })

  it('shows a refusal of the session taken after the event that showed none as the reading it is', () => {
    const refusal = session({ at: '2026-09-27T14:30:00.000Z', percentUsed: 100, source: 'limit' })
    const out = report([obs({ noSession: true }), refusal])
    expect(out).not.toContain('no session window')
    expect(out.split('\n').find((l) => l.startsWith('adam') && l.includes('session'))).toContain('100% used')
  })
})

describe('parsing org budget config', () => {
  it('reads seats and pools', () => {
    const b = parseOrgBudget({
      seats: [{ id: 'igor-1', dedicated: true }, { id: 'adam', owner: 'a@x', reserve: 0.5, token_env: 'T' }],
      pools: [{ id: 'eng', seats: ['igor-1', 'adam'] }],
    })
    expect(b.seats[0]).toEqual({ id: 'igor-1', dedicated: true, reserve: 0 })
    expect(b.seats[1]?.tokenEnv).toBe('T')
  })

  it('reads token_file and token_command alongside token_env', () => {
    const b = parseOrgBudget({
      seats: [
        { id: 'file', reserve: 0, token_file: '/run/secrets/igor-file' },
        { id: 'cmd', reserve: 0, token_command: 'pass show igor/seat' },
      ],
    })
    expect(b.seats[0]?.tokenFile).toBe('/run/secrets/igor-file')
    expect(b.seats[1]?.tokenCommand).toBe('pass show igor/seat')
  })

  it('rejects a seat naming more than one token source', () => {
    expect(() =>
      parseOrgBudget({ seats: [{ id: 'x', reserve: 0, token_env: 'T', token_file: '/f' }] }),
    ).toThrow(/only one of token_env, token_file, token_command/)
  })

  it('rejects a pool naming a seat that does not exist', () => {
    expect(() => parseOrgBudget({ seats: [], pools: [{ id: 'eng', seats: ['ghost'] }] })).toThrow(/not declared/)
  })

  // @scenario seat-budget: A seat nobody works on may declare a reserve
  it('takes a reserve on a seat nobody works on, and holds the seat to its line', () => {
    const { seats } = parseOrgBudget({ seats: [{ id: 'x', dedicated: true, reserve: 0.5 }] })
    expect(seats[0]).toStrictEqual({ id: 'x', dedicated: true, reserve: 0.5 })
    // The reading's reset, 'soon', names no instant. The window is then taken to have all of
    // itself still ahead, so the whole reserve is held and the line is 50%.
    const at = '2026-09-13T12:00:00.000Z'
    const week = (percentUsed: number): Observation => ({ at, seat: 'x', window: 'week', percentUsed, resetsPhrase: 'soon', source: 'stream' })
    const state = (percentUsed: number) =>
      describeWindow(seats[0]!, 'week', boundsForSeats([week(percentUsed)], [], seats, '2026-09-13T13:00:00.000Z').get('x')?.week).state
    expect(state(60)).toBe('holding')
    expect(state(40)).toBe('within')
  })

  it('gives a seat nobody works on a reserve of 0 where it declares none', () => {
    expect(parseOrgBudget({ seats: [{ id: 'x', dedicated: true }] }).seats[0]?.reserve).toBe(0)
  })

  // @scenario seat-budget: A reserve of 1 is accepted
  it('takes a reserve of 1, and of 0', () => {
    expect(parseOrgBudget({ seats: [{ id: 'x', reserve: 1 }] }).seats[0]?.reserve).toBe(1)
    expect(parseOrgBudget({ seats: [{ id: 'x', reserve: 0 }] }).seats[0]?.reserve).toBe(0)
  })

  // @scenario seat-budget: A seat reserve out of range is refused
  it.each([
    [1.2, '1.2'],
    [-0.1, '-0.1'],
    [Number.NaN, 'NaN'],
    [Number.POSITIVE_INFINITY, 'Infinity'],
    ['0.5', '"0.5"'],
    [null, 'null'],
  ])('refuses a seat reserve of %s, naming the seat and the value', (reserve, named) => {
    expect(() => parseOrgBudget({ seats: [{ id: 'x', reserve }] })).toThrow(
      `seat "x".reserve is ${named}, and must be a number from 0 to 1`,
    )
  })

  it('takes a seat that declares an id and a reserve, and adds nothing to it', () => {
    const b = parseOrgBudget({ seats: [{ id: 'adam', reserve: 0.5 }] })
    expect(b.seats[0]).toStrictEqual({ id: 'adam', reserve: 0.5 })
  })

  it('refuses a seat key it does not know, rather than dropping it in silence', () => {
    expect(() => parseOrgBudget({ seats: [{ id: 'x', capacity: { week: 250 } }] })).toThrow(
      /seat "x" names "capacity", which is not a seat key/,
    )
    expect(() => parseOrgBudget({ seats: [{ id: 'x', reserv: 0.5 }] })).toThrow(/names "reserv"/)
    // A capacity cannot be declared: a seat that tries is refused like any other unknown key.
    expect(() => parseOrgBudget({ seats: [{ id: 'x', capacity_estimate: { week: 250 } }] })).toThrow(
      /seat "x" names "capacity_estimate", which is not a seat key/,
    )
  })

  it('refuses a seat that tries to allow extra usage, naming the key', () => {
    expect(() => parseOrgBudget({ seats: [{ id: 'x', allow_overage: true }] })).toThrow(
      /seat "x" names "allow_overage", which is not a seat key/,
    )
  })

  it('takes every seat key it documents', () => {
    const every = {
      id: 'x',
      owner: 'adamstallard',
      reserve: 0.5,
      token_command: 'pass show igor/x',
    }
    expect(() => parseOrgBudget({ seats: [every] })).not.toThrow()
    expect(() => parseOrgBudget({ seats: [{ id: 'y', dedicated: true, token_env: 'T' }] })).not.toThrow()
    expect(() => parseOrgBudget({ seats: [{ id: 'z', token_file: '/tmp/t' }] })).not.toThrow()
  })

  it('refuses a budget key it does not know', () => {
    expect(() => parseOrgBudget({ seat: [{ id: 'x' }] })).toThrow(
      /budget names "seat", which is not a budget key: seats, pools/,
    )
  })

  it('refuses a seats list that is not one, rather than enforcing nothing', () => {
    // One level up from the seat key, and the worst of the family: read as empty, a misspelt
    // or malformed `seats:` leaves every ceiling gone and nothing saying so.
    expect(() => parseOrgBudget({ seats: { id: 'x' } })).toThrow(/budget\.seats must be a list/)
    expect(() => parseOrgBudget({ seats: null })).toThrow(/budget\.seats must be a list/)
    expect(() => parseOrgBudget({ pools: 'engineering' })).toThrow(/budget\.pools must be a list/)
  })

  it('names a misspelt id key rather than reporting the id absent', () => {
    // The same order the config level keeps: "each seat needs an id" over a line reading
    // `- di: adam` sends somebody looking for a key they can see. Positional until the id is
    // known to be readable, because `seat "undefined"` names nothing.
    expect(() => parseOrgBudget({ seats: [{ di: 'adam', reserve: 0.5 }] })).toThrow(
      /budget\.seats\[0\] names "di", which is not a seat key/,
    )
    expect(() => parseOrgBudget({ seats: [{ id: 'a' }], pools: [{ ip: 'eng', seats: ['a'] }] })).toThrow(
      /budget\.pools\[0\] names "ip", which is not a pool key/,
    )
    // An id that is simply missing still says so.
    expect(() => parseOrgBudget({ seats: [{ reserve: 0.5 }] })).toThrow(/each seat needs an id/)
  })

  it('refuses a seat or a pool written as a list, rather than naming its indices as keys', () => {
    expect(() => parseOrgBudget({ seats: [['adam', 0.5]] })).toThrow(/each seat must be a mapping/)
    expect(() => parseOrgBudget({ seats: [{ id: 'a' }], pools: [['a']] })).toThrow(
      /each pool must be a mapping/,
    )
  })

  it('refuses a pool key it does not know', () => {
    expect(() => parseOrgBudget({ seats: [{ id: 'x' }], pools: [{ id: 'p', seat: ['x'] }] })).toThrow(
      /pool "p" names "seat", which is not a pool key: id, seats/,
    )
  })

  it('refuses a pool whose seats are not a list, rather than reading it as an empty pool', () => {
    expect(() => parseOrgBudget({ seats: [{ id: 'x' }], pools: [{ id: 'p', seats: 'x' }] })).toThrow(
      /pool "p"\.seats must be a list/,
    )
  })

  it('treats absent budget config as no seats rather than an error', () => {
    // The discrimination the refusals must not swallow: no budget declared is the documented
    // way to run unenforced, and only a budget that is declared and misspelt fails.
    expect(parseOrgBudget(undefined)).toEqual({ seats: [], pools: [] })
    expect(parseOrgBudget(null)).toEqual({ seats: [], pools: [] })
    expect(parseOrgBudget({})).toEqual({ seats: [], pools: [] })
    expect(parseOrgBudget({ seats: [{ id: 'x' }] }).pools).toEqual([])
  })
})

describe('a pool nobody could read is not a pool that ran out', () => {
  // #49: `kind: 'budget'` said "the budget is used up" for every way of reaching no seat. It
  // is true of one of them. The rest send their reader to look at spend when the fix is a
  // credential nobody can resolve or a reading nobody has taken.
  const org = (seats: Seat[]): OrgBudget => ({ seats, pools: [{ id: 'eng', seats: seats.map((s) => s.id) }] })
  const role = { name: 'triage', seat: 'pool:eng' }

  it('says the credential is what stopped it, not the money', () => {
    const s = seat({ id: 'adam', reserve: 0 })
    const g = budgetGate(org([s]), role, [{ seat: s, error: 'seat "adam" names $GONE, which is not set' }], [])
    expect(g.exhausted()).toBe(true)
    expect(g.blocked).toBe('credential')
    expect(g.passedOver).toEqual([{ seat: 'adam', verdict: 'credential' }])
    expect(g.reason).not.toContain('has headroom')
  })

  it('says a reserved seat nothing has read is unread, not spent', () => {
    const s = seat({ id: 'adam', reserve: 0.5 })
    const g = budgetGate(org([s]), role, [{ seat: s, unmeasured: true, error: 'no subscription' }], [])
    expect(g.blocked).toBe('unread')
    expect(g.passedOver).toEqual([{ seat: 'adam', verdict: 'unread' }])
  })

  it('still calls a spent pool spent, whatever else is also wrong with it, and names each seat\'s own reason', () => {
    // One seat that really ran out gives the pool the verdict `spent`. The reason names each
    // seat, because "no seat has headroom" is not true of the seat nobody could read.
    const bad = seat({ id: 'badtoken', reserve: 0 })
    const done = seat({ id: 'full', reserve: 0 })
    const g = budgetGate(
      org([bad, done]),
      role,
      [{ seat: bad, error: 'token missing' }, { seat: done, usage: usage(100, 100) }],
      [],
    )
    expect(g.blocked).toBe('spent')
    // Every passed-over seat, not only the one that won: a sentence about the pool has to be
    // true of each of them.
    expect(g.passedOver).toEqual([
      { seat: 'badtoken', verdict: 'credential' },
      { seat: 'full', verdict: 'spent' },
    ])
    expect(g.reason).toMatch(/^no seat in "eng" could be used: badtoken — .*token missing.*; full — /)
  })

  it('leaves a gate that chose a seat carrying no verdict at all', () => {
    const s = seat({ id: 'adam', reserve: 0 })
    const g = budgetGate(org([s]), role, [{ seat: s, usage: usage(10, 10) }], [])
    expect(g.exhausted()).toBe(false)
    expect(g.blocked).toBeUndefined()
  })

  it('calls an empty pool a configuration fault too, there never having been anything to spend', () => {
    const g = budgetGate({ seats: [], pools: [{ id: 'eng', seats: [] }] }, role, [], [])
    // No seats at all is the unenforced case and must stay that; an empty *pool* is not.
    const g2 = budgetGate({ seats: [seat({ id: 'other' })], pools: [{ id: 'eng', seats: [] }] }, role, [], [])
    expect(g.exhausted()).toBe(false)
    expect(g2.exhausted()).toBe(true)
    expect(g2.blocked).toBe('absent')
    expect(g2.reason).toContain('declares no seats')
  })

  it('calls a role naming a pool nothing declares a configuration fault, not a spent budget', () => {
    const s = seat({ id: 'adam', reserve: 0 })
    const g = budgetGate(org([s]), { name: 'triage', seat: 'pool:nope' }, [{ seat: s, usage: usage(1, 1) }], [])
    expect(g.exhausted()).toBe(true)
    expect(g.blocked).toBe('absent')
  })
})

describe('the gate names the source the chosen seat pays from', () => {
  it('carries the seat token variable beside the seat id', () => {
    const org: OrgBudget = {
      seats: [
        { id: 'igor-1', tokenEnv: 'IGOR_SEAT_1', reserve: 0 },
        { id: 'adam', tokenEnv: 'IGOR_SEAT_ADAM', reserve: 0 },
      ],
      pools: [{ id: 'eng', seats: ['igor-1', 'adam'] }],
    }
    const readings: SeatUsage[] = org.seats.map((seat) => ({ seat, usage: usage(10, 10) }))
    expect(budgetGate(org, { name: 'triage', seat: 'eng' }, readings, []).token?.tokenEnv).toBe('IGOR_SEAT_1')
  })

  it('carries a token_file or token_command just as well', () => {
    const org: OrgBudget = {
      seats: [{ id: 'igor-1', tokenFile: '/run/secrets/igor', reserve: 0 }],
      pools: [{ id: 'eng', seats: ['igor-1'] }],
    }
    const gate = budgetGate(org, { name: 'triage', seat: 'eng' }, [{ seat: org.seats[0]!, usage: usage(10, 10) }], [])
    expect(gate.token).toEqual({ tokenFile: '/run/secrets/igor' })
  })

  it('names nothing where the chosen seat declares no source', () => {
    const org: OrgBudget = { seats: [{ id: 'igor-1', reserve: 0 }], pools: [{ id: 'eng', seats: ['igor-1'] }] }
    const gate = budgetGate(org, { name: 'triage', seat: 'eng' }, [{ seat: org.seats[0]!, usage: usage(10, 10) }], [])
    expect(gate.token?.tokenEnv).toBeUndefined()
    expect(gate.token?.tokenFile).toBeUndefined()
    expect(gate.token?.tokenCommand).toBeUndefined()
  })
})

describe('a seat nothing can read live is judged on its readings and its line', () => {
  // One session instance, 09:00 → 14:00, read half gone at 12:00. An hour of it is left at
  // 13:00, so a reserve of `r` puts the session's line at `1 − r × 0.2`.
  const RESET = '2026-09-13T14:00:00.000Z'
  const OBSERVED_AT = '2026-09-13T12:00:00.000Z'
  const NOW = '2026-09-13T13:00:00.000Z'

  const sessionObs = (over: Partial<Observation> = {}): Observation => ({
    at: OBSERVED_AT,
    seat: 'adam',
    window: 'session',
    percentUsed: 50,
    resetsAt: RESET,
    source: 'stream',
    ...over,
  })
  /** Generous on purpose: these cases are about the session, and a blocked week would hide it. */
  const weekObs = (seatId = 'adam'): Observation => ({
    at: OBSERVED_AT,
    seat: seatId,
    window: 'week',
    percentUsed: 5,
    resetsAt: '2026-09-18T00:00:00.000Z',
    source: 'stream',
  })
  const paid = (at: string, usd: number, role?: string, seatId = 'adam'): SpendRecord => ({
    seat: seatId,
    costUsd: usd,
    at,
    ...(role === undefined ? {} : { role }),
  })
  /** The #30 seat: its credential answers and carries no subscription, so a window will never
   *  be reported against it. That is every seat in the configuration in use. */
  const unreadable = (s: Seat): SeatUsage => ({
    seat: s,
    error: 'seat "adam" is authenticated as oauth_token but its credential carries no subscription',
    unmeasured: true,
  })
  const choose = (
    s: Seat,
    obs: Observation[],
    records: SpendRecord[],
    role: { name: string; budgetShare?: number; reserve?: number } = { name: 'triage' },
    now = NOW,
  ) =>
    chooseSeat({ id: 'p', seats: [s.id] }, [unreadable(s)], records, role, boundsForSeats(obs, records, [s], now))

  // @scenario seat-budget: A seat with readings needs no capacity figure
  it('chooses a reserved seat whose readings are below their lines, with no capacity figure', () => {
    const s = seat({ reserve: 0.5 })
    const obs = [sessionObs({ percentUsed: 20 }), weekObs()]
    expect(boundsForSeats(obs, [], [s], NOW).get('adam')?.session?.capacity).toBeUndefined()
    const c = choose(s, obs, [])
    expect(c.seat?.id).toBe('adam')
    // The session's line is 90%.
    expect(c.reason).toBe('adam is 70% below its session line')
  })

  // @scenario seat-budget: Just after a reset the whole reserve is held
  it('passes over a seat whose reading is at or past its line', () => {
    // The session has just reset and nothing of its reserve is released: the line is 70%.
    const s = seat({ reserve: 0.3 })
    const fresh = sessionObs({ percentUsed: 72, at: '2026-09-13T13:00:00.000Z', resetsAt: '2026-09-13T18:00:00.000Z' })
    const c = choose(s, [fresh, weekObs()], [])
    expect(c.seat).toBeUndefined()
    expect(c.considered[0]).toMatchObject({ verdict: 'holding' })
    expect(c.considered[0]?.why).toBe('its session was 72% used when observed at 2026-09-13T13:00:00.000Z, at or past its line of 70%')
    expect(choose(s, [{ ...fresh, percentUsed: 69 }, weekObs()], []).seat?.id).toBe('adam')
  })

  // @scenario seat-budget: The reserve is released toward the reset
  // @scenario seat-budget: Work may start once the line has risen past the reading
  it('starts work on unchanged readings once the line has risen past them, with no probe made', () => {
    // A week read at 90% against a reserve of 0.3: the line is 85% with half the week left and
    // 97% with a tenth of it left.
    const s = seat({ reserve: 0.3 })
    const week: Observation = { ...weekObs(), percentUsed: 90, resetsAt: '2026-09-20T00:00:00.000Z', noSession: true, source: 'stream' }
    const half = choose(s, [week], [], { name: 'triage' }, '2026-09-16T12:00:00.000Z')
    expect(half.seat).toBeUndefined()
    expect(half.considered[0]?.why).toContain('at or past its line of 85%')
    expect(choose(s, [week], [], { name: 'triage' }, '2026-09-19T07:12:00.000Z').seat?.id).toBe('adam')
  })

  // The reserve is held as a line: the share of the remaining window that is left for the seat's owner, the person these scenarios call human.
  // @scenario seat-budget: Igor stops at the reserve
  // @scenario seat-budget: A seat with no session window is held by its week
  // @scenario seat-budget: Human capacity preserved
  it('stops at the line: a week read at 85% with half of it left and a reserve of 0.3', () => {
    const s = seat({ reserve: 0.3 })
    const week: Observation = { ...weekObs(), percentUsed: 85, resetsAt: '2026-09-20T00:00:00.000Z', noSession: true, source: 'stream' }
    expect(choose(s, [week], [], { name: 'triage' }, '2026-09-16T12:00:00.000Z').seat).toBeUndefined()
  })

  // @scenario seat-budget: Both windows must pass
  it('needs both windows\' readings below their lines', () => {
    const s = seat({ reserve: 0.5 })
    const fullWeek: Observation = { ...weekObs(), percentUsed: 70 }
    // Of the week, 107 of 168 hours are left, so its line is 68.2%.
    const c = choose(s, [sessionObs({ percentUsed: 20 }), fullWeek], [])
    expect(c.seat).toBeUndefined()
    expect(c.considered[0]?.why).toContain('its week was 70% used')
  })

  // The floor is the reserve line. It is judged on the whole seat's reading, which counts the owner's use without saying whose it is, so Igor's own spend records change no verdict.
  // @scenario seat-budget: A capacity figure decides nothing
  // @scenario seat-budget: The floor holds without observing the owner
  it('reaches the same verdict with a capacity figure as without one', () => {
    const records = [paid('2026-09-13T11:00:00.000Z', 16)]
    for (const percentUsed of [20, 95]) {
      for (const reserve of [0, 0.25, 0.5]) {
        const bare = seat({ reserve })
        const obs = [sessionObs({ percentUsed }), weekObs()]
        const verdicts = [choose(bare, obs, []), choose(bare, obs, records)].map(
          (c) => c.considered[0]?.verdict,
        )
        expect(new Set(verdicts).size, `${percentUsed}% at ${reserve}`).toBe(1)
      }
    }
  })

  it('leaves spend recorded after a reading out of every decision', () => {
    // The reading is what the provider said at 12:00. What Igors spent after it is in no figure
    // the gate reads.
    const s = seat({ reserve: 0.5 })
    const obs = [sessionObs({ percentUsed: 20 }), weekObs()]
    expect(choose(s, obs, [paid('2026-09-13T12:30:00.000Z', 99)]).seat?.id).toBe('adam')
  })

  it('counts only the current instance, not spend that has already reset', () => {
    // $30 in the instance before this one, which ended at 09:00 and bounds nothing now.
    const s = seat({ reserve: 0.25 })
    const records = [paid('2026-09-13T08:00:00.000Z', 30), paid('2026-09-13T11:00:00.000Z', 10)]
    const c = choose(s, [sessionObs(), weekObs()], records)
    expect(c.seat?.id).toBe('adam')
  })

  // The seat's credential has no subscription, so no live read gives its usage. The seat is neither
  // taken to be unused nor passed over for that: it is judged on its logged readings against its line.
  // @scenario seat-budget: An unreadable seat is not treated as free
  // @scenario seat-budget: A seat that answers without a window is judged on its readings
  it('does not pass a seat over on the unreadable ground alone', () => {
    const s = seat({ reserve: 0.25 })
    const c = choose(s, [sessionObs(), weekObs()], [paid('2026-09-13T11:00:00.000Z', 10)])
    expect(c.considered[0]?.why).toBe('chosen')
    expect(c.considered.some((x) => /token/.test(x.why))).toBe(false)
  })

  // @scenario seat-budget: A reserved seat is not spent from on a guess
  it('passes a reserved seat over where nothing has read a window, in words of its own', () => {
    const s = seat({ reserve: 0.5 })
    const c = choose(s, [sessionObs({ percentUsed: 20 })], [])
    expect(c.seat).toBeUndefined()
    expect(c.considered[0]).toMatchObject({ verdict: 'unread' })
    expect(c.considered[0]?.why).toBe('nothing has read its week since that window last reset, and a 50% reserve stands against it')
    // Not the wording of the credential error: the reader must not go and fix a token.
    expect(c.considered[0]?.why).not.toContain('subscription')
  })

  it('passes a reserved seat over once its readings have reset', () => {
    const s = seat({ reserve: 0.5 })
    const obs = [sessionObs({ percentUsed: 20 }), weekObs()]
    expect(choose(s, obs, []).seat?.id).toBe('adam')
    const after = choose(s, obs, [], { name: 'triage' }, RESET)
    expect(after.considered[0]).toMatchObject({ verdict: 'unread' })
    expect(after.considered[0]?.why).toContain('nothing has read its session')
  })

  // The scenario's seat is any seat at reserve 0 that nothing has read, whether or not it is declared dedicated.
  // @scenario seat-budget: A dedicated seat runs uncalibrated
  // @scenario seat-budget: A role can spend an unread seat with no reserve
  it('starts work on a seat with no reserve that nothing has read', () => {
    const c = choose(seat({ reserve: 0 }), [], [])
    expect(c.seat?.id).toBe('adam')
    expect(c.reason).toBe('adam carries no reserve and nothing has read it, so work starts on it unread')
  })

  // @scenario seat-budget: A role's reserve needs a reading even on a reserve-0 seat
  it('passes a reserve-0 seat over for a role that declares a reserve, until something reads it', () => {
    const s = seat({ reserve: 0 })
    expect(choose(s, [], [], { name: 'cautious', reserve: 0.3 }).considered[0]).toMatchObject({ verdict: 'unread' })
    expect(choose(s, [], [], { name: 'triage' }).seat?.id).toBe('adam')
    expect(choose(s, [sessionObs({ percentUsed: 20 }), weekObs()], [], { name: 'cautious', reserve: 0.3 }).seat?.id).toBe('adam')
  })

  // The lender in the scenario's name is the seat's owner, whose reserve is the seat's own.
  // @scenario seat-budget: A role cannot lower a lender's reserve
  it('takes the larger of the seat\'s reserve and the role\'s as the line\'s reserve', () => {
    // The session's line is 90% at a reserve of 0.5 and 96% at 0.2.
    const obs = [sessionObs({ percentUsed: 93 }), weekObs()]
    expect(choose(seat({ reserve: 0.2 }), obs, []).seat?.id).toBe('adam')
    expect(choose(seat({ reserve: 0.2 }), obs, [], { name: 'cautious', reserve: 0.5 }).seat).toBeUndefined()
    expect(choose(seat({ reserve: 0.5 }), obs, [], { name: 'bold', reserve: 0.2 }).seat).toBeUndefined()
  })

  // @scenario seat-budget: A higher-reserve role yields to a lower one
  it('holds a role with a reserve back from a reading that a role with none may still spend', () => {
    // Half the week is left at 13:00, so `frontend`'s line is 85% and `generalist`'s is 100%.
    const s = seat({ reserve: 0 })
    const week: Observation = { ...weekObs(), percentUsed: 88, resetsAt: '2026-09-17T01:00:00.000Z' }
    const obs = [sessionObs({ percentUsed: 5 }), week]
    const frontend = choose(s, obs, [], { name: 'frontend', reserve: 0.3 })
    expect(frontend.seat).toBeUndefined()
    expect(frontend.considered[0]).toMatchObject({ verdict: 'holding' })
    expect(frontend.considered[0]?.why).toContain('85%')
    expect(choose(s, obs, [], { name: 'generalist' }).seat?.id).toBe('adam')
  })

  // @scenario seat-budget: One reserve for every seat the role draws on
  it('judges every seat a role draws on against a line that uses at least the role\'s reserve', () => {
    // Half the week is left, so a reserve of 0.3 puts the line at 85% and one of 0.5 at 75%.
    const seats = [seat({ id: 'a', reserve: 0 }), seat({ id: 'b', reserve: 0.1 }), seat({ id: 'c', reserve: 0.5 })]
    const obs = (week: number) =>
      seats.flatMap((x) => [
        sessionObs({ seat: x.id, percentUsed: 5 }),
        { ...weekObs(x.id), percentUsed: week, resetsAt: '2026-09-17T01:00:00.000Z' },
      ])
    const considered = (week: number, role: { name: string; reserve?: number }) =>
      chooseSeat({ id: 'p', seats: ['a', 'b', 'c'] }, seats.map(unreadable), [], role, boundsForSeats(obs(week), [], seats, NOW))
        .considered.map((x) => x.verdict)
    expect(considered(86, { name: 'frontend', reserve: 0.3 })).toEqual(['holding', 'holding', 'holding'])
    // The first seat in the pool with room is taken, and the rest are not looked at.
    expect(considered(86, { name: 'generalist' })).toEqual(['chosen'])
    expect(considered(80, { name: 'frontend', reserve: 0.3 })[0]).toBe('chosen')
  })

  // @scenario seat-budget: A warning changes no gate decision
  it('reaches the same decision on a reading the provider sent with a warning as on one without', () => {
    const s = seat({ reserve: 0.5 })
    const decided = (percentUsed: number, warned: boolean) => {
      const c = choose(s, [
        sessionObs({ percentUsed, ...(warned ? { status: 'allowed_warning', surpassedThreshold: 0.75 } : { status: 'allowed' }) }),
        weekObs(),
      ], [])
      return { seat: c.seat?.id, reason: c.reason, verdict: c.considered[0]?.verdict }
    }
    // The session's line is 90%. Below the line work starts on the reading, warned or not. At
    // the line it starts on neither reading.
    expect(decided(80, true)).toEqual(decided(80, false))
    expect(decided(80, true).seat).toBe('adam')
    expect(decided(90, true)).toEqual(decided(90, false))
    expect(decided(90, true).verdict).toBe('holding')
  })

  // @scenario seat-budget: At reserve 0 the line is the whole window
  it('starts work at 99% on a seat with no reserve, and holds it only at 100%', () => {
    const s = seat({ reserve: 0 })
    const at = (session: number, week: number) =>
      choose(s, [sessionObs({ percentUsed: session }), { ...weekObs(), percentUsed: week }], [])
    expect(at(99, 99).seat?.id).toBe('adam')
    expect(at(100, 99).seat).toBeUndefined()
    expect(at(100, 99).considered[0]?.verdict).toBe('spent')
    expect(at(99, 100).considered[0]?.verdict).toBe('spent')
  })

  // @scenario seat-budget: At reserve 1 the line is the elapsed fraction
  it('starts work on a seat with a reserve of 1 only while its reading is below the elapsed share of the window', () => {
    // At 13:00, 40% of this week has elapsed and 60% is left, so the week's line is 40%. The
    // session's line is 80%, and its reading is well below that.
    const s = seat({ reserve: 1 })
    const at = (week: number) =>
      choose(s, [sessionObs({ percentUsed: 5 }), { ...weekObs(), percentUsed: week, resetsAt: '2026-09-17T17:48:00.000Z' }], [])
    expect(at(39).seat?.id).toBe('adam')
    expect(at(40).seat).toBeUndefined()
    expect(at(40).considered[0]?.verdict).toBe('holding')
  })

  // The bound is the seat's reading against its line.
  // @scenario seat-budget: Several Igors share one bound
  it('judges every Igor that draws on a seat on the same reading, whoever spent what', () => {
    const s = seat({ reserve: 0.5 })
    // Two roles' Igors spent very different amounts. Neither amount enters the decision.
    const records = [paid('2026-09-13T11:00:00.000Z', 40, 'frontend'), paid('2026-09-13T11:10:00.000Z', 1, 'backend')]
    const verdict = (role: string, percentUsed: number) =>
      choose(s, [sessionObs({ percentUsed }), weekObs()], records, { name: role }).considered[0]?.verdict
    // The session's line is 90%.
    expect([verdict('frontend', 89), verdict('backend', 89)]).toEqual(['chosen', 'chosen'])
    expect([verdict('frontend', 90), verdict('backend', 90)]).toEqual(['holding', 'holding'])
  })

  it('lets an unreserved seat run on one window and no figure for the other', () => {
    const s = seat({ id: 'adam', dedicated: true, reserve: 0 })
    const c = choose(s, [sessionObs()], [paid('2026-09-13T11:00:00.000Z', 10)])
    expect(c.seat?.id).toBe('adam')
  })

  it('holds a role to its budget_share on the derived path too', () => {
    // Nine of the ten dollars are triage's, so triage is at 45% of a $20 capacity where its
    // ceiling is 40%. Skipping the check here would have made the ceiling readable-seats-only.
    const s = seat({ reserve: 0 })
    const records = [paid('2026-09-13T11:00:00.000Z', 9, 'triage'), paid('2026-09-13T11:30:00.000Z', 1, 'docs')]
    const obs = [sessionObs(), weekObs()]
    const c = choose(s, obs, records, { name: 'triage', budgetShare: 0.4 })
    expect(c.considered[0]?.why).toMatch(/at its 0.4 ceiling/)
    expect(choose(s, obs, records, { name: 'docs', budgetShare: 0.4 }).seat?.id).toBe('adam')
  })

  it('is never the pool’s fallback once the dedicated seats are spent', () => {
    const fleet = seat({ id: 'fleet-1', dedicated: true, reserve: 0 })
    const adam = seat({ reserve: 0.5 })
    const readings: SeatUsage[] = [{ seat: fleet, usage: usage(100, 100) }, unreadable(adam)]
    const c = chooseSeat({ id: 'eng', seats: ['fleet-1', 'adam'] }, readings, [], { name: 'triage' })
    expect(c.seat).toBeUndefined()
    expect(c.considered[1]).toMatchObject({ verdict: 'unread' })
    const gate = budgetGate({ seats: [fleet, adam], pools: [{ id: 'eng', seats: ['fleet-1', 'adam'] }] },
      { name: 'triage', seat: 'pool:eng' }, readings, [])
    expect(gate.exhausted()).toBe(true)
  })

  it('passes over every seat whose credential is in doubt, bound or no bound', () => {
    // A bound says what a seat may spend; it does not give it anything to spend with. Chosen,
    // such a seat claims an item, fails on the worker's spawn, and does the same next cycle.
    // Only a credential that answered and reported no window gets the derived path.
    const obs = [sessionObs(), weekObs()]
    const records = [paid('2026-09-13T11:00:00.000Z', 10)]
    for (const [why, s] of [
      ['its token is not set', seat({ reserve: 0 })],
      ['the provider rejected it', seat({ reserve: 0.25 })],
    ] as const) {
      const readings: SeatUsage[] = [{ seat: s, error: why }]
      const c = chooseSeat({ id: 'p', seats: ['adam'] }, readings, records, { name: 'triage' },
        boundsForSeats(obs, records, [s], NOW))
      expect(c.seat, why).toBeUndefined()
      expect(c.considered[0]?.why).toBe(why)
    }
  })

  it('tells a credential that carries no subscription from one that failed', async () => {
    // The join: only the first is marked, and only the marked one reaches the bounded path.
    const noSubscription = await readAllSeats(
      [seat({ id: 'no-sub', reserve: 0 })],
      {},
      async () => 'Total cost: $1.23',
      async () => ({ authMethod: 'oauth_token' }),
    )
    expect(noSubscription[0]?.unmeasured).toBe(true)

    const noToken = await readAllSeats([seat({ id: 'no-token', reserve: 0, tokenEnv: 'NOPE' })], {}, async () => REAL)
    expect(noToken[0]?.error).toMatch(/is not set/)
    expect(noToken[0]?.unmeasured).toBeUndefined()
  })

  describe('a seat whose readings in the log are below its lines, where the live read fails', () => {
    const cases: [string, Partial<Seat>, () => Promise<string>, RegExp][] = [
      // @scenario seat-budget: A missing token is refused, not substituted
      ['its token variable is unset', { tokenEnv: 'NOPE' }, async () => REAL, /NOPE, which is not set/],
      // @scenario seat-budget: A missing token is refused, not substituted
      ['its token variable is empty', { tokenEnv: 'EMPTY' }, async () => REAL, /EMPTY, which is not set/],
      // @scenario seat-budget: A token source that cannot be read keeps its seat out
      ['its token file cannot be read', { tokenFile: '/nonexistent/igor-token' }, async () => REAL, /could not be read/],
      // @scenario seat-budget: A live read that fails keeps its seat out
      ['`/usage` fails with a token in hand', { tokenEnv: 'SET' }, async () => Promise.reject(new BudgetError('claude exited 1')), /claude exited 1/],
    ]
    it.each(cases)('is passed over and reported where %s, and the next seat is used', async (_, names, run, why) => {
      const bad = seat({ id: 'bad', reserve: 0, ...names })
      const good = seat({ id: 'good', reserve: 0, tokenEnv: 'GOOD' })
      const obs = [sessionObs({ seat: 'bad' }), weekObs('bad')]
      // Where a token is missing, a read made with the ambient login instead would give `bad` a reading.
      const env = { CLAUDE_CODE_OAUTH_TOKEN: 'ambient', EMPTY: '', SET: 'tok', GOOD: 'good' }
      const readings = await readAllSeats([bad, good], env, (e) => (e['CLAUDE_CODE_OAUTH_TOKEN'] === 'good' ? Promise.resolve(REAL) : run()))
      const bounds = boundsForSeats(obs, [], [bad, good], NOW)
      const c = chooseSeat({ id: 'p', seats: ['bad', 'good'] }, readings, [], { name: 'triage' }, bounds)
      expect(c.considered[0]).toMatchObject({ seat: 'bad', verdict: 'credential' })
      expect(c.considered[0]?.why).toMatch(why)
      expect(c.seat?.id).toBe('good')
      expect(renderBudget(readings, bounds, [], [], NOW)).toMatch(/^bad +— +credential unreadable, so the seat is passed over/m)
    })
  })

  it('leaves a seat that could be read judged on its reading alone', () => {
    // The log's readings must not reach a seat that was read live: this seat is read live at
    // 17% against a line of 50%, whatever the log holds.
    const s = seat({ reserve: 0.5 })
    const records = [paid('2026-09-13T11:00:00.000Z', 10), paid('2026-09-13T12:30:00.000Z', 99)]
    const bounds = boundsForSeats([sessionObs(), weekObs()], records, [s], NOW)
    const c = chooseSeat({ id: 'p', seats: ['adam'] }, [{ seat: s, usage: usage(17, 17) }], records, { name: 'triage' }, bounds)
    expect(c.seat?.id).toBe('adam')
    expect(c.reason).toBe('adam is 33% below its session line')
  })
})

describe('a seat the provider refused is spent until it resets', () => {
  const REFUSED_AT = '2026-09-13T12:00:00.000Z'
  const RESET = '2026-09-13T14:00:00.000Z'
  const NOW = '2026-09-13T13:00:00.000Z'

  const seat = (over: Partial<Seat> = {}): Seat => ({ id: 'adam', owner: 'adam', reserve: 0, ...over })
  const unreadable = (s: Seat): SeatUsage => ({ seat: s, error: 'its credential carries no subscription', unmeasured: true })
  const paid = (at: string, usd: number): SpendRecord => ({ seat: 'adam', costUsd: usd, at })
  const refusal = (over: Partial<Observation> = {}): Observation => ({
    at: REFUSED_AT, seat: 'adam', window: 'session', percentUsed: 100, resetsAt: RESET, source: 'limit', ...over,
  })
  const weekObs = (): Observation => ({
    at: REFUSED_AT, seat: 'adam', window: 'week', percentUsed: 5, resetsAt: '2026-09-18T00:00:00.000Z', source: 'stream',
  })
  const choose = (s: Seat, obs: Observation[], records: SpendRecord[], now = NOW) =>
    chooseSeat({ id: 'p', seats: [s.id] }, [unreadable(s)], records, { name: 'triage' },
      boundsForSeats(obs, records, [s], now))
  const gate = (s: Seat, obs: Observation[], records: SpendRecord[], now = NOW) =>
    budgetGate({ seats: [s], pools: [{ id: 'p', seats: [s.id] }] }, { name: 'triage', seat: 'pool:p' },
      [unreadable(s)], records, boundsForSeats(obs, records, [s], now), now)

  // The refusal is the seat's first reading, and it shuts the window it is counted against.
  // @scenario seat-budget: The first refusal calibrates it
  it('passes over a seat refused a minute ago, with nothing in the instance to divide', () => {
    // The refused run recorded no cost, so the derived arithmetic has no capacity to compare
    // against and the seat reads as one nobody has ever measured. Without the scan it is
    // chosen, told it is uncalibrated, and refused again.
    const c = choose(seat(), [refusal(), weekObs()], [])
    expect(c.seat).toBeUndefined()
    expect(c.considered[0]?.why).toContain('its session was 100% used when observed at')
    expect(c.considered[0]?.why).toContain(RESET)
  })

  it('tells a reserved seat that was refused from one never observed at all', () => {
    // Both were passed over; only one of them is waiting on a reading.
    const c = choose(seat({ reserve: 0.25 }), [refusal(), weekObs()], [])
    expect(c.considered[0]?.why).not.toContain('nothing has read')
    expect(c.considered[0]?.why).toContain('100% used when observed')
    expect(c.considered[0]?.why).toContain(`does not reset until ${RESET}`)
    // A refusal that named no reset says so, and names the latest it can stand until.
    const { resetsAt: _none, ...unnamed } = refusal()
    const d = choose(seat({ reserve: 0.25 }), [unnamed, weekObs()], [])
    expect(d.considered[0]?.why).toContain('the provider named no reset, so it stands until 2026-09-13T17:00:00.000Z at the latest')
  })

  it('takes no hour from the log for a seat whose credential is in doubt, or one read live', () => {
    // The log holds a session reading of each seat, at 95% and past the seat's line. Neither
    // seat is judged on the log:
    // one's credential did not resolve, and the other was read live and stopped by its role's
    // ceiling, which no hour clears.
    const a = seat({ id: 'a', reserve: 0.5 })
    const b = seat({ id: 'b', reserve: 0.5 })
    const rows: Observation[] = ['a', 'b'].flatMap((id) => [
      { ...refusal(), seat: id, percentUsed: 95, source: 'stream' as const },
      { ...weekObs(), seat: id },
    ])
    const g = budgetGate(
      { seats: [a, b], pools: [{ id: 'p', seats: ['a', 'b'] }] },
      { name: 'triage', seat: 'pool:p', budgetShare: 0.05 },
      [{ seat: a, error: 'seat "a" names $GONE, which is not set' }, { seat: b, usage: usage(10, 10) }],
      [{ seat: 'b', costUsd: 1, at: NOW, role: 'triage' }],
      boundsForSeats(rows, [], [a, b], NOW),
      NOW,
    )
    expect(g.exhausted()).toBe(true)
    expect(g.passedOver).toEqual([{ seat: 'a', verdict: 'credential' }, { seat: 'b', verdict: 'share' }])
    expect(g.resetAt).toBeUndefined()
  })

  it('states a pool-mate\'s hour where the first seat\'s week places no return, and the stated one on a tie', () => {
    // `a` is refused in its session and nothing has read its week, so it is off the clock. `b`
    // is refused until 14:00, and that is the pool's hour.
    const a = seat({ id: 'a', reserve: 0.5 })
    const b = seat({ id: 'b', reserve: 0.5 })
    const c = seat({ id: 'c', reserve: 0.5 })
    const pool = (seats: Seat[], obs: Observation[]) =>
      budgetGate({ seats, pools: [{ id: 'p', seats: seats.map((s) => s.id) }] }, { name: 'triage', seat: 'pool:p' },
        seats.map(unreadable), [], boundsForSeats(obs, [], seats, NOW), NOW)
    const g = pool([a, b], [{ ...refusal(), seat: 'a', resetsAt: '2026-09-13T13:30:00.000Z' }, { ...refusal(), seat: 'b' }, { ...weekObs(), seat: 'b' }])
    expect(g.resetAt).toBe(RESET)
    expect(g.resetApproximate).toBeUndefined()
    // `c`'s line passes its reading of 95% at 13:30, an estimate. `b` is refused until 13:30, as
    // the provider stated. One hour, and the stated reset fixes it, whichever seat comes first.
    const rows: Observation[] = [
      { ...refusal(), seat: 'c', percentUsed: 95, source: 'stream' }, { ...weekObs(), seat: 'c' },
      { ...refusal(), seat: 'b', resetsAt: '2026-09-13T13:30:00.000Z' }, { ...weekObs(), seat: 'b' },
    ]
    for (const order of [[c, b], [b, c]]) {
      const tied = pool(order, rows)
      expect(tied.resetAt).toBe('2026-09-13T13:30:00.000Z')
      expect(tied.resetApproximate).toBeUndefined()
    }
  })

  it('states the crossing of the role\'s line where the role reserves more than the seat', () => {
    // The seat reserves nothing and the role half. An hour of the session is left, so the
    // role's line is 90%, and it reaches a reading of 95% when half an hour is left.
    const s = seat({ reserve: 0 })
    const read: Observation = { ...refusal(), percentUsed: 95, source: 'stream' }
    const g = budgetGate({ seats: [s], pools: [{ id: 'p', seats: ['adam'] }] }, { name: 'triage', seat: 'pool:p', reserve: 0.5 },
      [unreadable(s)], [], boundsForSeats([read, weekObs()], [], [s], NOW), NOW)
    expect(g.blocked).toBe('holding')
    expect(g.resetAt).toBe('2026-09-13T13:30:00.000Z')
    expect(g.resetApproximate).toBe(true)
  })

  // @scenario seat-budget: A newer, lower reading governs
  it('is replaced by a later, lower reading of the same instance of the window', () => {
    const later: Observation = {
      at: '2026-09-13T12:01:00.000Z', seat: 'adam', window: 'session', percentUsed: 50, resetsAt: RESET, source: 'stream',
    }
    const c = choose(seat(), [refusal(), later, weekObs()], [paid('2026-09-13T11:00:00.000Z', 10)])
    expect(c.seat?.id).toBe('adam')
  })

  // @scenario seat-budget: A newer reading at or past the line reopens nothing
  it('stays shut on a later reading of the same instance that is at or past the line', () => {
    // Two hours of the five are left at noon, so a reserve of 0.5 puts the session's line at 80%.
    const noon = '2026-09-13T12:00:00.000Z'
    const held = seat({ reserve: 0.5 })
    const refused = refusal({ at: '2026-09-13T11:30:00.000Z' })
    const later = (percentUsed: number): Observation => ({
      at: '2026-09-13T11:45:00.000Z', seat: 'adam', window: 'session', percentUsed, resetsAt: RESET, source: 'stream',
    })
    const past = choose(held, [refused, later(90), weekObs()], [], noon)
    expect(past.seat).toBeUndefined()
    expect(past.considered[0]).toMatchObject({ verdict: 'holding' })
    expect(past.considered[0]?.why).toContain('90% used when observed at 2026-09-13T11:45:00.000Z, at or past its line of 80%')
    expect(choose(held, [refused, later(80), weekObs()], [], noon).seat).toBeUndefined()
    expect(choose(held, [refused, later(79), weekObs()], [], noon).seat?.id).toBe('adam')
  })

  it.each([0.3, 0.45, 0.58, 0.7, 0.99])('holds a seat whose reading is exactly on a line of 1 − %s', (reserve) => {
    // The reset does not resolve, so the whole reserve is held and the line is 1 − r.
    const held = seat({ reserve })
    const week = (percentUsed: number): Observation => ({
      at: REFUSED_AT, seat: 'adam', window: 'week', percentUsed, resetsPhrase: 'garbage', source: 'stream',
    })
    const session: Observation = { at: REFUSED_AT, seat: 'adam', window: 'session', percentUsed: 0, resetsAt: RESET, source: 'stream' }
    const on = 100 - 100 * reserve
    expect(choose(held, [session, week(on)], []).seat).toBeUndefined()
    expect(choose(held, [session, week(on - 0.5)], []).seat?.id).toBe('adam')
  })

  // @scenario seat-budget: A newer, lower reading reopens a refused window
  it('reopens a refused week on a later reading below its line', () => {
    // `choose` judges at 13:00, when half this week is left, so a reserve of 0.3 puts its line at 85%.
    const reset = '2026-09-17T01:00:00.000Z'
    const held = seat({ reserve: 0.3 })
    const week = (over: Partial<Observation>): Observation => ({
      at: '2026-09-13T09:00:00.000Z', seat: 'adam', window: 'week', percentUsed: 100, resetsAt: reset, source: 'limit', ...over,
    })
    const session: Observation = {
      at: '2026-09-13T11:00:00.000Z', seat: 'adam', window: 'session', percentUsed: 1, resetsAt: '2026-09-13T16:00:00.000Z', source: 'stream',
    }
    expect(choose(held, [week({}), session], []).seat).toBeUndefined()
    const probed = week({ at: '2026-09-13T11:00:00.000Z', percentUsed: 2, source: 'stream' })
    expect(choose(held, [week({}), session, probed], []).seat?.id).toBe('adam')
  })

  // @scenario seat-budget: A reading from before a refusal does not lift it
  it('is not replaced by a lower reading taken before it and recorded after it', () => {
    const earlier: Observation = {
      at: '2026-09-13T11:59:00.000Z', seat: 'adam', window: 'session', percentUsed: 50, resetsAt: RESET, source: 'stream',
    }
    const c = choose(seat(), [refusal(), earlier, weekObs()], [paid('2026-09-13T11:00:00.000Z', 10)])
    expect(c.seat).toBeUndefined()
  })

  it('holds a refusal that named no reset for one window length, then lets the seat run', () => {
    const noReset = (): Observation => {
      const { resetsAt, ...rest } = refusal()
      return rest
    }
    expect(choose(seat(), [noReset(), weekObs()], []).seat).toBeUndefined()
    expect(choose(seat(), [noReset(), weekObs()], [], '2026-09-13T17:00:00.000Z').seat?.id).toBe('adam')
  })

  // @scenario seat-budget: A refusal is the reading until its reset
  it('lets the seat run again on the next cycle, with nothing having been run to clear it', () => {
    // One log, two cycles, and only `now` differs between them. An expiry computed anywhere
    // but at the moment of the comparison survives the first of these and fails the second.
    const obs = [refusal(), weekObs()]
    expect(choose(seat(), obs, [], '2026-09-13T13:59:59.999Z').seat).toBeUndefined()
    expect(choose(seat(), obs, [], RESET).seat?.id).toBe('adam')
  })

  it('holds an unreserved seat a hair under 100% until its reset, having no crossing to state', () => {
    // The reading rounds onto a line of 100%. Nothing is reserved, so the line never moves.
    const read: Observation = { ...refusal(), percentUsed: 99.9999999, source: 'stream' }
    const g = gate(seat({ reserve: 0 }), [read, weekObs()], [])
    expect(g.blocked).toBe('holding')
    expect(g.resetAt).toBe(RESET)
    expect(g.resetApproximate).toBeUndefined()
  })

  // The gate's `resetAt` is the hour the handoff states.
  // @scenario seat-budget: A refused window still returns at its reset
  // @scenario seat-budget: The reset time reaches the handoff
  it('states the reset recorded with the observation when it hands off', () => {
    const g = gate(seat(), [refusal(), weekObs()], [])
    expect(g.exhausted()).toBe(true)
    expect(g.resetAt).toBe(RESET)
    expect(g.resetApproximate).toBeUndefined()
  })

  // A cadence ceiling is the refusal's time plus one window length, which stands in where the refusal named no reset.
  // @scenario seat-budget: A cadence ceiling is still approximate
  it('states the cadence ceiling, marked as one, where the provider named no reset', () => {
    const { resetsAt, ...noReset } = refusal()
    const g = gate(seat(), [noReset, weekObs()], [])
    expect(g.resetAt).toBe('2026-09-13T17:00:00.000Z')
    expect(g.resetApproximate).toBe(true)
  })

  // @scenario seat-budget: The later hour is stated for a seat that could not be read
  it('states the later reset where both windows are shut, not the first one to open', () => {
    // A seat back in the session at 14:00 and in the week on Friday is back on Friday.
    const weekRefusal: Observation = { ...refusal(), window: 'week', resetsAt: '2026-09-18T00:00:00.000Z' }
    expect(gate(seat(), [refusal(), weekRefusal], []).resetAt).toBe('2026-09-18T00:00:00.000Z')
  })

  it('states the earliest of the seats, since the first seat back is the first Igor back', () => {
    const adam = seat()
    const sam = seat({ id: 'sam', owner: 'sam' })
    const samRefusal: Observation = { ...refusal(), seat: 'sam', resetsAt: '2026-09-13T13:30:00.000Z' }
    const g = budgetGate(
      { seats: [adam, sam], pools: [{ id: 'p', seats: ['adam', 'sam'] }] },
      { name: 'triage', seat: 'pool:p' },
      [unreadable(adam), unreadable(sam)],
      [],
      boundsForSeats([refusal(), weekObs(), samRefusal], [], [adam, sam], NOW),
    )
    expect(g.exhausted()).toBe(true)
    expect(g.resetAt).toBe('2026-09-13T13:30:00.000Z')
  })

  // @scenario seat-budget: A reserve line's crossing is stated, and hedged
  // @scenario graceful-handoff: A window the line shut states its crossing
  // @scenario seat-budget: Seats at their lines leave none to spend
  it('states the hour the line passes the reading for a seat its line shut, marked approximate', () => {
    // An hour of the session is left, so a reserve of 0.5 puts its line at 90%. It reaches a
    // reading of 95% when half an hour is left.
    const s = seat({ reserve: 0.5 })
    const read: Observation = { ...refusal(), percentUsed: 95, source: 'stream' }
    const g = gate(s, [read, weekObs()], [])
    expect(g.exhausted()).toBe(true)
    expect(g.blocked).toBe('holding')
    expect(g.resetAt).toBe('2026-09-13T13:30:00.000Z')
    expect(g.resetApproximate).toBe(true)
  })

  it('states the later hour where a refusal shuts one window and the line the other', () => {
    // The session is refused until 14:00. The week, read at 80% with 107 of its 168 hours left,
    // is past a line of 68.2%, which reaches 80% when 67.2 hours are left: 04:48 on the 15th.
    const s = seat({ reserve: 0.5 })
    const week: Observation = { ...weekObs(), percentUsed: 80, source: 'stream' }
    const g = gate(s, [refusal(), week], [])
    expect(g.resetAt).toBe('2026-09-15T04:48:00.000Z')
    expect(g.resetApproximate).toBe(true)
    // And the refusal's own reset where that is the later of the two, still approximate: which
    // of the two is later rests on the crossing.
    const late = refusal({ resetsAt: '2026-09-15T05:00:00.000Z', window: 'week' })
    const session: Observation = { ...refusal(), percentUsed: 95, source: 'stream' }
    const other = gate(s, [late, session], [])
    expect(other.resetAt).toBe('2026-09-15T05:00:00.000Z')
    expect(other.resetApproximate).toBe(true)
    expect(other.blocked).toBe('spent')
  })

  it('names a seat whose week is refused as spent, though nothing has read its session since', () => {
    // Reading the session would not open the seat, so it is not passed over as unread. The
    // week's reset is stated, approximate because the session places no return.
    const week = refusal({ resetsAt: '2026-09-15T05:00:00.000Z', window: 'week' })
    const g = gate(seat({ reserve: 0.5 }), [week], [])
    expect(g.blocked).toBe('spent')
    expect(g.passedOver).toEqual([{ seat: 'adam', verdict: 'spent' }])
    expect(g.resetAt).toBe('2026-09-15T05:00:00.000Z')
    expect(g.resetApproximate).toBe(true)
  })

  it('does not let a readable seat that is not out of headroom answer for the pool', () => {
    // A seat passed over for a role's own ceiling is not waiting on a reset, and its reading's
    // reset phrase is not an answer to when the pool is back. The instant the refused seat is
    // waiting on was in `bounds` and was being thrown away.
    const fleet = seat({ id: 'fleet-1', owner: 'fleet' })
    const adam = seat()
    const readings: SeatUsage[] = [
      unreadable(fleet),
      { seat: adam, usage: { session: { percentUsed: 10, resetsAt: 'Sep 13 at 8pm (America/Los_Angeles)' }, week: { percentUsed: 10 }, perModel: [] } },
    ]
    const fleetRefusal: Observation = { ...refusal(), seat: 'fleet-1', at: '2026-09-13T11:00:00.000Z', resetsAt: '2026-09-13T12:00:00.000Z' }
    const now = '2026-09-13T11:30:00.000Z'
    const g = budgetGate(
      { seats: [fleet, adam], pools: [{ id: 'p', seats: ['fleet-1', 'adam'] }] },
      { name: 'triage', seat: 'pool:p', budgetShare: 0.05 },
      readings,
      [{ seat: 'adam', costUsd: 5, at: '2026-09-13T11:00:00.000Z', role: 'triage' }],
      boundsForSeats([fleetRefusal], [], [fleet, adam], now),
      now,
    )
    expect(g.exhausted()).toBe(true)
    expect(g.resetAt).toBe('2026-09-13T12:00:00.000Z')
  })

  it('states the reset of the window that shut a readable seat, not always the session’s', () => {
    // Late in the week the session is fine and the week is gone. Both resets are in the same
    // reading; naming the session's puts the return days early.
    const s = seat({ reserve: 0.2 })
    const live = (week: number) =>
      budgetGate(
        { seats: [s], pools: [{ id: 'p', seats: ['adam'] }] },
        { name: 'triage', seat: 'pool:p' },
        [{ seat: s, usage: {
          session: { percentUsed: 10, resetsAt: 'Sep 13 at 8pm (America/Los_Angeles)' },
          week: { percentUsed: week, resetsAt: 'Sep 16 at 6pm (America/Los_Angeles)' },
          perModel: [],
        } }],
        [],
        new Map(),
        '2026-09-13T13:00:00.000Z',
      )
    const refused = live(100)
    expect(refused.exhausted()).toBe(true)
    expect(refused.blocked).toBe('spent')
    expect(refused.resetAt).toBe('Sep 16 at 6pm (America/Los_Angeles)')
    expect(refused.resetApproximate).toBeUndefined()
    // Half the week is left, so the line is 90%. It reaches a reading of 95% when a quarter of
    // the week is left, 42 hours before the reset.
    const held = live(95)
    expect(held.blocked).toBe('holding')
    expect(held.resetAt).toBe('2026-09-15T07:00:00.000Z')
    expect(held.resetApproximate).toBe(true)
  })

  it('leaves the seat whose return nothing knows out of the earliest-reset race', () => {
    // Earliest across the pool is what makes an unknowable return dangerous: contributed as the
    // refusal's own hour it wins the race, and the pool is then promised the one seat whose
    // hour means nothing over a pool-mate whose hour is real.
    const rolling = seat({})
    const clocked = seat({ id: 'sam', owner: 'sam' })
    const records = [paid('2026-09-13T12:50:00.000Z', 12)]
    // Nothing has ever named a reset for `adam`, so its bound has no boundary to clear at.
    const { resetsAt, ...unplaced } = refusal()
    const g = budgetGate(
      { seats: [rolling, clocked], pools: [{ id: 'p', seats: ['adam', 'sam'] }] },
      { name: 'triage', seat: 'pool:p' },
      [unreadable(rolling), unreadable(clocked)],
      records,
      boundsForSeats(
        [unplaced, refusal({ seat: 'sam', resetsAt: RESET })],
        records,
        [rolling, clocked],
        '2026-09-13T13:00:00.000Z',
      ),
      '2026-09-13T13:00:00.000Z',
    )
    expect(g.exhausted()).toBe(true)
    expect(g.resetAt).toBe(RESET)
  })

  it('does not answer for this pool with a seat outside it', () => {
    // The reset belongs to whichever seat carries it, and a readable seat elsewhere in the
    // configuration says nothing about when this pool is back.
    const adam = seat()
    const other = seat({ id: 'fleet-1', owner: 'fleet' })
    const readings: SeatUsage[] = [
      unreadable(adam),
      { seat: other, usage: { session: { percentUsed: 100, resetsAt: '8pm' }, week: { percentUsed: 100 }, perModel: [] } },
    ]
    const g = budgetGate(
      { seats: [adam, other], pools: [{ id: 'p', seats: ['adam'] }] },
      { name: 'triage', seat: 'pool:p' },
      readings,
      [],
      boundsForSeats([refusal(), weekObs()], [], [adam], NOW),
    )
    expect(g.resetAt).toBe(RESET)
  })

  it('says nothing where the window that shut a readable seat named no reset', () => {
    // The week is shut and gave no reset; the session's is an hour away and is not this seat's
    // return. Stating it promises a seat back within the hour that the week holds for days.
    const s = seat()
    const g = budgetGate(
      { seats: [s], pools: [{ id: 'p', seats: ['adam'] }] },
      { name: 'triage', seat: 'pool:p' },
      [{ seat: s, usage: {
        session: { percentUsed: 100, resetsAt: 'Sep 13 at 2pm (America/Los_Angeles)' },
        week: { percentUsed: 100 },
        perModel: [],
      } }],
      [],
    )
    expect(g.exhausted()).toBe(true)
    expect(g.resetAt).toBeUndefined()
  })

  // A seat shut in both windows is back when the later of the two clears, whichever window
  // that is. Pinned in both directions: a rule that names one window by preference states a
  // return the seat does not keep on exactly the inputs the other preference gets right.
  const bothShut = (sessionReset: string, weekReset: string) => {
    const s = seat()
    return budgetGate(
      { seats: [s], pools: [{ id: 'p', seats: ['adam'] }] },
      { name: 'triage', seat: 'pool:p' },
      [{ seat: s, usage: {
        session: { percentUsed: 100, resetsAt: sessionReset },
        week: { percentUsed: 100, resetsAt: weekReset },
        perModel: [],
      } }],
      [],
      new Map(),
      NOW,
    )
  }

  // @scenario seat-budget: The later hour is stated for a seat that could be read
  it('states the session’s hour where the session is the later of two shut windows', () => {
    // Inside the last session of a week instance the session is the later, and the week's
    // hour passes with the seat still held. The week is the later everywhere else, which is
    // what makes preferring it look safe: it is wrong by up to five hours on exactly these
    // inputs and on no others.
    const g = bothShut('Sep 13 at 8pm (America/Los_Angeles)', 'Sep 13 at 5pm (America/Los_Angeles)')
    expect(g.resetAt).toBe('Sep 13 at 8pm (America/Los_Angeles)')
    // Comparing two stated hours yields one of them, so there is nothing to hedge.
    expect(g.resetApproximate).toBeUndefined()
  })

  // @scenario seat-budget: A compared pair of stated hours is exact
  it('states the week’s hour where the week is the later, rather than swapping the preference', () => {
    const g = bothShut('Sep 13 at 5pm (America/Los_Angeles)', 'Sep 18 at 4pm (America/Los_Angeles)')
    expect(g.resetAt).toBe('Sep 18 at 4pm (America/Los_Angeles)')
    expect(g.resetApproximate).toBeUndefined()
  })

  // @scenario seat-budget: A return that cannot be placed is not ordered against
  it('leaves the week’s hour standing, hedged, where the session’s phrase places nowhere', () => {
    // `"next Friday morning"` is not a moment, so there is nothing to order the week against
    // and the rules already governing an unplaceable return decide it — deliberately
    // undisturbed here. Ordering the two on their text would answer with whichever phrase
    // sorts lower, which is not an answer about time at all.
    const g = bothShut('next Friday morning', 'Sep 18 at 4pm (America/Los_Angeles)')
    expect(g.resetAt).toBe('Sep 18 at 4pm (America/Los_Angeles)')
    expect(g.resetApproximate).toBe(true)
    // And the same where it is the week's own phrase that places nowhere: the week's hour is
    // still the one stated, still hedged.
    const w = bothShut('Sep 18 at 4pm (America/Los_Angeles)', 'next Friday morning')
    expect(w.resetAt).toBe('next Friday morning')
    expect(w.resetApproximate).toBe(true)
  })

  // @scenario seat-budget: Both paths answer alike
  it('states the same hour for a seat that was read and one derived from the same two returns', () => {
    // The rule is about the seat, not about how its figures were reached. Same two returns,
    // one seat judged on its own reading and one on what was observed and recorded: one
    // answer. Run in both orders, so neither path can be right by preferring a window.
    const earlier = '2026-09-13T17:00:00.000Z'
    const later = '2026-09-13T20:00:00.000Z'
    const read = (sessionReset: string, weekReset: string) => bothShut(sessionReset, weekReset)
    const derived = (sessionReset: string, weekReset: string) =>
      gate(seat(), [refusal({ resetsAt: sessionReset }), { ...refusal(), window: 'week', resetsAt: weekReset }], [])

    for (const [sessionReset, weekReset] of [
      [later, earlier],
      [earlier, later],
    ] as const) {
      const r = read(sessionReset, weekReset)
      const d = derived(sessionReset, weekReset)
      expect(r.resetAt).toBe(later)
      expect(d.resetAt).toBe(r.resetAt)
      expect(d.resetApproximate).toBe(r.resetApproximate)
    }
  })

  // @scenario seat-budget: The role is still back on its earliest seat
  it('states the pool’s earliest hour once each seat states the later of its own two', () => {
    // Per seat the later of its two shut windows, across the pool the earliest of those. The
    // pool is not back at 16:00 or 17:00: each of those is one window of a seat the other
    // window still holds.
    const adam = seat()
    const sam = seat({ id: 'sam', owner: 'sam' })
    const shutBoth = (s: Seat, sessionReset: string, weekReset: string): SeatUsage => ({
      seat: s,
      usage: {
        session: { percentUsed: 100, resetsAt: sessionReset },
        week: { percentUsed: 100, resetsAt: weekReset },
        perModel: [],
      },
    })
    const g = budgetGate(
      { seats: [adam, sam], pools: [{ id: 'p', seats: ['adam', 'sam'] }] },
      { name: 'triage', seat: 'pool:p' },
      [
        shutBoth(adam, '2026-09-13T20:00:00.000Z', '2026-09-13T17:00:00.000Z'),
        shutBoth(sam, '2026-09-13T16:00:00.000Z', '2026-09-13T18:00:00.000Z'),
      ],
      [],
      new Map(),
      NOW,
    )
    expect(g.resetAt).toBe('2026-09-13T18:00:00.000Z')
    expect(g.resetApproximate).toBeUndefined()
  })

  it('states a stated hour flatly where one window shut the seat on its own', () => {
    const s = seat()
    const g = budgetGate(
      { seats: [s], pools: [{ id: 'p', seats: ['adam'] }] },
      { name: 'triage', seat: 'pool:p' },
      [{ seat: s, usage: {
        session: { percentUsed: 100, resetsAt: 'Sep 13 at 8pm (America/Los_Angeles)' },
        week: { percentUsed: 10 },
        perModel: [],
      } }],
      [],
    )
    expect(g.resetAt).toBe('Sep 13 at 8pm (America/Los_Angeles)')
    expect(g.resetApproximate).toBeUndefined()
  })

  it('says nothing where the one window that shut the seat named no reset', () => {
    // The week has room, so the week's hour is not the seat's to state and there is no second
    // hour to fall back on. An hour invented here is one no reading gave.
    const s = seat()
    const g = budgetGate(
      { seats: [s], pools: [{ id: 'p', seats: ['adam'] }] },
      { name: 'triage', seat: 'pool:p' },
      [{ seat: s, usage: { session: { percentUsed: 100 }, week: { percentUsed: 10 }, perModel: [] } }],
      [],
      new Map(),
      NOW,
    )
    expect(g.exhausted()).toBe(true)
    expect(g.resetAt).toBeUndefined()
    expect(g.resetApproximate).toBeUndefined()
  })

  // The first seat back is the first Igor back, whichever seat it is and however its hour was
  // arrived at. Pinned in both directions: a rule that always prefers one kind of figure states
  // a return the pool does not keep on exactly the inputs the other kind gets right.
  describe('the pool is back on the earliest hour any of its seats has', () => {
    const refused = seat()
    const readable = seat({ id: 'sam', owner: 'sam' })
    const bothShut = (weekReset: string) =>
      budgetGate(
        { seats: [readable, refused], pools: [{ id: 'p', seats: ['sam', 'adam'] }] },
        { name: 'triage', seat: 'pool:p' },
        [
          { seat: readable, usage: {
            session: { percentUsed: 10 },
            week: { percentUsed: 100, resetsAt: weekReset },
            perModel: [],
          } },
          unreadable(refused),
        ],
        [],
        boundsForSeats([refusal(), weekObs()], [], [refused], NOW),
        NOW,
      )

    it('states the derived pool-mate’s hour where the reading is days out', () => {
      // The reading is this cycle's truth about `sam`, and says nothing about `adam`, who is
      // back within the hour. Answering `sam`'s Friday leaves the pool idle for five days.
      const g = bothShut('Sep 18 at 9am (America/Los_Angeles)')
      expect(g.exhausted()).toBe(true)
      expect(g.resetAt).toBe(RESET)
    })

    it('states the reading’s own words where the reading is the earlier', () => {
      // Resolved only to be ordered. What the handoff says is the phrase the provider printed,
      // not this module's rendering of the instant behind it.
      const g = bothShut('Sep 13 at 6:30am (America/Los_Angeles)')
      expect(g.resetAt).toBe('Sep 13 at 6:30am (America/Los_Angeles)')
    })

    it('takes the seat whose stated hour has just gone by over one still hours out', () => {
      // A reading is a snapshot taken before the gate runs, so the hour it names can already
      // have passed — that seat is back now and is the pool's answer. Reading the phrase from
      // `now` forward makes it next year's date instead, and the seat that is back loses every
      // race it should win.
      const back = seat({ id: 'sam', owner: 'sam' })
      const out = seat()
      const shutWeek = (s: Seat, resetsAt: string): SeatUsage => ({
        seat: s,
        usage: { session: { percentUsed: 10 }, week: { percentUsed: 100, resetsAt }, perModel: [] },
      })
      const g = budgetGate(
        { seats: [back, out], pools: [{ id: 'p', seats: ['sam', 'adam'] }] },
        { name: 'triage', seat: 'pool:p' },
        // 5:30am Pacific is 12:30Z, half an hour before `now`; 9am the next day is 16:00Z.
        [shutWeek(back, 'Sep 13 at 5:30am (America/Los_Angeles)'), shutWeek(out, 'Sep 14 at 9am (America/Los_Angeles)')],
        [],
        new Map(),
        NOW,
      )
      expect(g.exhausted()).toBe(true)
      expect(g.resetAt).toBe('Sep 13 at 5:30am (America/Los_Angeles)')
    })

    it('leaves a phrase nothing can place out of the race rather than ordering it on its text', () => {
      // `"next Friday morning"` sorts before every ISO instant as a string and is not a moment
      // at all. A placeable hour about another seat beats it: the handoff can say how long that
      // one is, where the phrase renders bare.
      const g = bothShut('next Friday morning')
      expect(g.resetAt).toBe(RESET)
    })
  })

  // @scenario seat-budget: An unstated return still hedges the hour
  it('states a shut week’s hour though the session that also shut the seat named none', () => {
    // The seat returns on the later of its two shut windows, but only one of them named an
    // hour, so there is nothing to compare and the week's stands. It rests on the session's
    // own cadence: a session runs five hours, so the week is either the later of the two or
    // under five hours early — bounded, which is why an hour is stated at all, and not fixed,
    // which is why it is hedged. Dropping it answers "not known" for an hour the reading gave.
    const s = seat()
    const g = budgetGate(
      { seats: [s], pools: [{ id: 'p', seats: ['adam'] }] },
      { name: 'triage', seat: 'pool:p' },
      [{ seat: s, usage: {
        session: { percentUsed: 100 },
        week: { percentUsed: 100, resetsAt: 'Sep 18 at 4pm (America/Los_Angeles)' },
        perModel: [],
      } }],
      [],
    )
    expect(g.resetAt).toBe('Sep 18 at 4pm (America/Los_Angeles)')
    expect(g.resetApproximate).toBe(true)
  })

  it('leaves a seat that could be read judged on its reading, refusal or no refusal', () => {
    // The live figure is this cycle's; the observation is a snapshot of some earlier one.
    const s = seat()
    const bounds = boundsForSeats([refusal(), weekObs()], [], [s], NOW)
    const c = chooseSeat({ id: 'p', seats: ['adam'] }, [{ seat: s, usage: usage(17, 17) }], [], { name: 'triage' }, bounds)
    expect(c.seat?.id).toBe('adam')
  })
})

describe('regression: what the hunt on §5 found', () => {
  const NOW = '2026-09-13T13:00:00.000Z'
  const obs = (over: Partial<Observation>): Observation =>
    ({ at: '2026-09-13T12:00:00.000Z', seat: 'adam', window: 'session', percentUsed: 50,
       resetsAt: '2026-09-13T14:00:00.000Z', source: 'stream', ...over })

  it('does not say nothing was spent about a pool holding a seat that was read and spent', () => {
    // One seat's token did not resolve; the other was read fine and was passed over for the
    // role's own ceiling. "No seat's usage could be read" is false of the second, and so is
    // "nothing was spent" — it is the ceiling on Igor spend that stopped it.
    const a: Seat = { id: 'a', reserve: 0, tokenEnv: 'GONE' }
    const b: Seat = { id: 'b', reserve: 0, tokenEnv: 'T' }
    const g = budgetGate(
      { seats: [a, b], pools: [{ id: 'p', seats: ['a', 'b'] }] },
      { name: 'triage', seat: 'pool:p', budgetShare: 0.05 },
      [{ seat: a, error: 'seat "a" names $GONE, which is not set' }, { seat: b, usage: usage(10, 10) }],
      [{ seat: 'b', costUsd: 1, at: NOW, role: 'triage' }],
      new Map(),
      NOW,
    )
    expect(g.exhausted()).toBe(true)
    const text = composeHandoff({ name: 'triage', reviewers: [] } as unknown as Role, { id: 'x' } as never, {
      reason: { kind: 'budget', ...(g.blocked === undefined ? {} : { blocked: g.blocked }),
                ...(g.passedOver === undefined ? {} : { passedOver: g.passedOver }) },
      done: [], remaining: [], suggested: [],
    }, Date.parse(NOW))
    // Both clauses of the credential sentence are false of `b`, which was read fine and was
    // stopped by the ceiling on Igor spend. Each seat gets a clause that is true of it.
    expect(text).not.toContain("no seat's usage could be read")
    expect(text).toContain("b is at this role's share")
    expect(text).toContain("a's usage could not be read")
  })

  it('states the same return in the table as the gate does, for a seat its line holds back', () => {
    // `igor budget` prints its table of seats and, beneath the table, the gate's answer for
    // each pool. A table naming another hour than that answer would promise a return the gate
    // does not honour.
    const s: Seat = { id: 'adam', reserve: 0.5, tokenEnv: 'T' }
    const rows = [obs({ percentUsed: 95, source: 'stream' }), obs({ window: 'week', percentUsed: 1, resetsAt: '2026-09-18T00:00:00.000Z' })]
    const bounds = boundsForSeats(rows, [], [s], NOW)
    const gate = budgetGate(
      { seats: [s], pools: [{ id: 'p', seats: ['adam'] }] },
      { name: 'triage', seat: 'pool:p' },
      [{ seat: s, unmeasured: true, error: 'no subscription' }],
      [], bounds, NOW,
    )
    const d = describeWindow(s, 'session', bounds.get('adam')?.session)
    expect(gate.resetAt).toBe('2026-09-13T13:30:00.000Z')
    expect(d.note).toContain(`the line passes it around ${gate.resetAt}`)
  })

  it('shows the spend a refused window carries even where no capacity came of it', () => {
    // A refusal on the first run of an instance derives no capacity, since there was nothing in
    // the observed span to divide. The report still says what Igors spent in the window.
    const s: Seat = { id: 'adam', reserve: 0.5, tokenEnv: 'T' }
    const refusal = obs({ percentUsed: 100, source: 'limit', at: '2026-09-13T09:00:00.000Z',
                          resetsAt: '2026-09-13T13:00:00.000Z' })
    const records = [{ seat: 'adam', costUsd: 7, at: '2026-09-13T10:00:00.000Z' }]
    const bounds = boundsForSeats([refusal], records, [s], '2026-09-13T12:00:00.000Z')
    const d = describeWindow(s, 'session', bounds.get('adam')?.session)
    expect(d.state).toBe('spent')
    expect(d.used).toBe('100%')
    expect(bounds.get('adam')?.session?.capacity).toBeUndefined()
    expect(d.note).toContain('Igors have spent $7.00 in the current session')
  })

  // @scenario seat-budget: Reporting says when a reading with no resolved reset expires
  it('names the hour a reading expires where it holds the seat and its reset did not resolve', () => {
    // The newest reading's reset did not resolve, so the whole reserve is held: the line is 50%
    // and stays there until the reading expires, five hours after it was taken.
    const s: Seat = { id: 'adam', reserve: 0.5, tokenEnv: 'T' }
    const placed = obs({ percentUsed: 40, at: '2026-09-13T11:00:00.000Z', resetsAt: '2026-09-13T16:30:00.000Z' })
    const { resetsAt: _unresolved, ...unplaced } = obs({
      percentUsed: 50, at: '2026-09-13T12:00:00.000Z', resetsPhrase: '9pm',
    })
    const bounds = boundsForSeats([placed, unplaced], [], [s], '2026-09-13T12:30:00.000Z')
    const d = describeWindow(s, 'session', bounds.get('adam')?.session)
    expect(d).toMatchObject({ state: 'holding', used: '50%' })
    // The expiry is not printed as the provider's reset.
    expect(d.resets).toBeUndefined()
    const below = describeWindow({ ...s, reserve: 0.2 }, 'session', bounds.get('adam')?.session)
    expect(below.state).toBe('within')
    expect(below.resets).toBeUndefined()
    expect(below.note).toContain('no reset of it resolved, and the reading expires at 2026-09-13T17:00:00.000Z')
    expect(d.note).toContain('at or past its line of 50%; the reading expires at 2026-09-13T17:00:00.000Z')
  })
})

describe('a window\'s reserve line', () => {
  const RESET = '2026-09-20T00:00:00.000Z'
  const WEEK = WINDOW_LENGTH.week
  /** The line, in whole percent, with `left` of the week still ahead of its reset. */
  const line = (r: number, left: number) =>
    Math.round(lineFor(r, RESET, WEEK, new Date(Date.parse(RESET) - left * 7 * 24 * 3_600_000).toISOString()) * 100)

  it.each([
    [0, [100, 100, 100, 100, 100]],
    [0.3, [70, 74, 85, 97, 100]],
    [0.5, [50, 57, 75, 95, 100]],
    [1, [0, 14, 50, 90, 100]],
  ] as const)('releases a reserve of %s toward the reset', (r, expected) => {
    expect([1, 6 / 7, 0.5, 0.1, 0].map((left) => line(r, left))).toEqual(expected)
  })

  it('holds the whole reserve before the window began, and none after its reset', () => {
    expect(line(0.3, 1.5)).toBe(70)
    expect(line(0.3, -0.5)).toBe(100)
  })

  // @scenario seat-budget: An unresolved reset holds the whole reserve
  it('holds the whole reserve where the reset is absent or does not resolve', () => {
    const now = '2026-09-19T23:00:00.000Z'
    expect(lineFor(0.3, undefined, WEEK, now)).toBeCloseTo(0.7)
    expect(lineFor(0.3, 'soon', WEEK, now)).toBeCloseTo(0.7)
  })

  it('goes by the length of the window it is given', () => {
    expect(lineFor(1, '2026-09-13T14:00:00.000Z', WINDOW_LENGTH.session, '2026-09-13T13:00:00.000Z')).toBeCloseTo(0.8)
  })
})
