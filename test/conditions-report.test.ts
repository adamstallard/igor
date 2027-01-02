import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  concernsRole, fingerprintToken, renderBudget, renderCredentials, type OrgBudget, type Seat, type SeatUsage, type SpendRecord,
} from '../src/budget.js'
import {
  CONDITION_DEFAULTS, describeForCycle, describeForListing, reportedConditions, type Circumstances, type ReportedCondition,
} from '../src/conditions.js'
import { resolveConfig } from '../src/config.js'
import { evaluate } from '../src/evaluate.js'
import type { Role } from '../src/role.js'
import { seatedConfig } from './seat-store.js'
import { AppError, canMint } from '../src/app.js'
import { tempDir } from './tmp.js'

/** The state branch: the rows of the execution log, and whether GitHub answers and takes writes. */
const log = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], answers: true, writable: true }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  appendRecord: async (_repo: string, path: string, record: Record<string, unknown>) => {
    if (!log.writable) throw new Error('HTTP 401')
    if (path === 'executions.ndjson') log.rows.push({ at: new Date().toISOString(), id: `row-${log.rows.length}`, ...record })
  },
  writeState: async () => true,
  clockOffset: async () => 0,
  readLog: async (_destination: string, path: string) => {
    if (!log.answers) throw new Error('HTTP 502')
    return path === 'executions.ndjson' ? log.rows.map((r) => JSON.stringify(r)).join('\n') : ''
  },
}))
// Every seat's token can be had, and no usage can be read with it.
vi.mock('../src/budget.js', async (actual) => ({
  ...(await actual<typeof import('../src/budget.js')>()),
  readAllSeats: async (seats: Seat[]): Promise<SeatUsage[]> =>
    seats.map((seat) => ({ seat, fingerprint: fingerprintToken(process.env[seat.tokenEnv!]!), error: 'HTTP 503' })),
}))
const { wire } = await import('../src/wiring.js')

const MINUTE = 60_000
const NOW = Date.UTC(2030, 0, 1, 12)
const A = fingerprintToken('token-a')

beforeEach(() => {
  log.rows.length = 0
  log.answers = true
  log.writable = true
  vi.stubEnv('IGOR_SEAT_ALICE', 'token-alice')
  vi.stubEnv('IGOR_SEAT_BOB', 'token-a')
})

const at = (minutes: number, now = NOW) => new Date(now - minutes * MINUTE).toISOString()
const met = (key: string, over: Partial<SpendRecord> = {}, now = NOW, minutes = [3, 2, 1]): SpendRecord[] =>
  minutes.map((m) => ({ id: `${key}-${m}`, at: at(m, now), role: 'dev', cures: [key], ...over }))
const refused = (now = NOW, minutes = [3, 2, 1]) =>
  met('seat:bob:credential', { seat: 'bob', tokenFingerprint: A }, now, minutes)
const check = (key: string, report: string): SpendRecord => ({ id: key, at: at(5), kind: 'check', key, met: true, report } as SpendRecord)
const decrypt = check('seat:bob:decrypt', 'seats/bob.yaml holds a token encrypted to a different key.')

const reported = (rows: SpendRecord[], current: (key: string) => string | undefined = () => undefined, now = NOW, here: Circumstances = {}) =>
  reportedConditions(rows, CONDITION_DEFAULTS, now, current, here)
const listed = (...given: Parameters<typeof reported>) => reported(...given).map(describeForListing).join('\n')

describe('the listing of open conditions', () => {
  // @scenario stuck-conditions: A role-scoped stop is visible to somebody who did not know which role
  it('shows a stop on a role nobody named, with its key, the role and its cure', () => {
    const text = listed(met('role:dev:commands'))
    expect(text).toContain('`role:dev:commands` stops role "dev"')
    expect(text).toContain('Cured by role "dev"\'s `commands` allowing the command the sandbox refused')
  })

  // @scenario stuck-conditions: A condition that a probe item clears says so
  it("counts a role's refusals and says that its probe item clears it", () => {
    const text = listed(met('role:dev:commands'))
    expect(text).toContain('Met 3 times in a row')
    expect(text).toContain('It clears when the model answers the run of a probe item, and that run is refused no command')
  })

  // @scenario stuck-conditions: The listing says when the probe's cooldown passes
  it('shows one instant for the probe, before it, after it, and while the probe runs or waits to be judged', () => {
    const rows = met('role:dev:commands')
    const instant = at(1 - 15)
    const says = `Its cooldown passes at ${instant}, when its probe can first run`
    const later = NOW + 20 * MINUTE
    const bid = { id: 'p', at: at(-15), kind: 'probe', key: 'role:dev:commands', occurrence: 'role:dev:commands-1', role: 'dev' } as SpendRecord
    const ran = { id: 'r', at: at(-18), role: 'dev', probes: ['p'] } as SpendRecord
    const states = [
      reported(rows), reported(rows, undefined, later), reported([...rows, bid], undefined, later), reported([...rows, bid, ran], undefined, later),
    ].map(([c]) => c!)
    expect(states.map((c) => c.state)).toEqual(['open', 'due', 'probing', 'judging'])
    for (const c of states) expect(describeForListing(c)).toContain(says)
  })

  it("says when a refused credential's cooldown passes, through every state of its probe", () => {
    const rows = refused()
    const instant = at(1 - 15)
    const later = NOW + 20 * MINUTE
    const bid = { id: 'p', at: at(-15), kind: 'probe', key: 'seat:bob:credential', occurrence: rows.at(-1)!.id, role: 'dev', seat: 'bob' } as SpendRecord
    const ran = { id: 'r', at: at(-18), role: 'dev', seat: 'bob', probes: ['p'] } as SpendRecord
    const states = [
      reported(rows, () => A), reported(rows, () => A, later), reported([...rows, bid], () => A, later), reported([...rows, bid, ran], () => A, later),
    ].map(([c]) => c!)
    expect(states.map((c) => c.state)).toEqual(['open', 'due', 'probing', 'judging'])
    for (const c of states) expect(describeForListing(c)).toContain(instant)
  })

  // @scenario stuck-conditions: A read-cleared condition says which seat it keeps out of use
  it('says that a seat that cannot be decrypted is out of use and stops no role, and that a read clears it', () => {
    const text = listed([decrypt])
    expect(text).toContain('`seat:bob:decrypt` keeps seat "bob" out of use for every Igor, and stops no role by itself')
    expect(text).toContain('makes a lore read that decrypts `seats/bob.yaml`, or finds the file removed')
    expect(text).toContain(`Open since ${at(5)}: seats/bob.yaml holds a token encrypted to a different key. Cured by`)
    expect(text).not.toMatch(/cooldown|probe|times/)
  })

  // @scenario stuck-conditions: A condition that stops nothing says so
  it('says that a file named for no seat stops nothing', () => {
    const text = listed([check('seats:filename', 'A file under seats/ has a name that is not a seat id.')])
    expect(text).toContain('`seats:filename` stops no role and keeps no seat out of use')
    expect(text).toContain('makes a lore read that finds a seat id in the name of every seat file')
  })

  // @scenario stuck-conditions: A refused App credential says a minted token clears it
  it('says that a token minted again clears a refused App, and shows no time', () => {
    const row = { id: 'x', at: at(5), kind: 'check', key: 'app:dev:credential', role: 'dev', met: true, discriminator: A } as SpendRecord
    const text = listed([row])
    expect(text).toContain('stops the Igor that acts as the App "dev"')
    expect(text).toContain('It clears when GitHub mints a token for the App again')
    expect(text).not.toMatch(/cooldown|probe|could not check/)
  })

  // @scenario stuck-conditions: A seat's refused credential is listed whatever this machine resolves
  it('shows a refused credential this machine cannot read, and one it has replaced, saying which', () => {
    for (const [current, says] of [
      [undefined, 'This machine could not check the credential'],
      ['another', 'This machine resolves another credential for the seat, and for an Igor that uses that one the condition is closed'],
      [A, undefined],
    ] as const) {
      const text = listed(refused(), () => current)
      expect(text).toContain('`seat:bob:credential` keeps seat "bob" out of use')
      expect(text.includes('This machine')).toBe(says !== undefined)
      if (says !== undefined) expect(text).toContain(says)
    }
  })

  // @scenario stuck-conditions: A seat's refused credential shows what budget reporting shows
  it("shows a refused credential's count and next test as `igor budget` does", () => {
    const seat: Seat = { id: 'bob', reserve: 0, roles: ['dev'], tokenEnv: 'IGOR_SEAT_BOB' }
    const probed = { id: 'sp', at: at(50), kind: 'seat-probe', seat: 'bob', answer: 'auth' } as SpendRecord
    const seen = evaluate({
      budget: { seats: [seat], faults: [] }, readings: [{ seat, unmeasured: true, fingerprint: A } as SeatUsage],
      rows: [probed, ...refused()], observations: [], settings: CONDITION_DEFAULTS, now: NOW,
    })
    const [c] = seen.reported()
    const listing = describeForListing(c!)
    const budget = renderCredentials([{ seat, fingerprint: A } as SeatUsage], seen.reported(), 3)
    for (const text of [listing, budget]) {
      expect(text).toMatch(/3 times in a row/)
      expect(text).toContain(`seat probe is due at ${at(50 - 60)}`)
    }
    expect(listing).not.toContain('Its cooldown passes')
  })
})

describe("a seat's line in `igor budget`", () => {
  const seat: Seat = { id: 'bob', reserve: 0, roles: ['dev'], tokenEnv: 'IGOR_SEAT_BOB' }
  const budgetOf = (conditions: ReportedCondition[], fingerprint?: string) =>
    renderBudget([{ seat, error: 'x', unmeasured: true, ...(fingerprint === undefined ? {} : { fingerprint }) } as SeatUsage], new Map(), [], conditions, at(0))

  // @scenario seat-budget: A refused credential is named as stopping its seat
  it('names a refused credential as stopping the seat, and says what clears it', () => {
    const text = budgetOf(reported(refused(), () => A), A)
    expect(text).toContain('stopped on `seat:bob:credential`')
    expect(text.split('A different credential resolving for this seat clears it at once, and so does a probe of this one that the provider accepts')).toHaveLength(2)
  })

  // @scenario seat-budget: A condition whose probe is due is named as not stopping its seat
  it('names a condition due its probe as not stopping the seat, and says what clears it', () => {
    const text = budgetOf(reported(refused(), () => A, NOW + 20 * MINUTE), A)
    expect(text).toContain('`seat:bob:credential` is due a probe, so it does not stop the seat now: the next item taken under it is its probe')
    expect(text).toContain('A different credential resolving for this seat clears it at once')
    expect(text).not.toContain('stopped on')
  })

  // @scenario seat-budget: A seat Igor cannot decrypt says that a read clears its condition
  it('says that a running `igor serve` clears an undecrypted seat, in the words of the listing', () => {
    const clears = 'It clears when a running `igor serve`, not this command, makes a lore read that decrypts `seats/bob.yaml`, or finds the file removed'
    for (const text of [budgetOf(reported([decrypt])), listed([decrypt])]) expect(text).toContain(clears)
  })

  // @scenario seat-budget: A stop on a role or on the App credential is not in the budget
  it('is the same whatever stops a role or an App', () => {
    const row = { id: 'x', at: at(5), kind: 'check', key: 'app:dev:credential', role: 'dev', met: true, discriminator: A } as SpendRecord
    const conditions = reported([...met('role:dev:commands'), row], () => A)
    expect(conditions).toHaveLength(2)
    expect(budgetOf(conditions, A)).toBe(budgetOf([], A))
  })
})

describe("which conditions a role's report names", () => {
  const files = {
    seats: [{ id: 'alice', roles: ['dev'] }, { id: 'carol', roles: ['docs'] }],
    faults: [
      { file: 'seats/bob.yaml', id: 'bob', refusal: '' }, { file: 'seats/Bob_1.yaml', refusal: '' },
      { file: 'seats/dan.yaml', id: 'dan', roles: ['dev'], refusal: '' }, { file: 'seats/eve.yaml', id: 'eve', roles: ['docs'], refusal: '' },
    ],
    unused: [{ id: 'lent', roles: ['dev'] }],
  } as unknown as OrgBudget
  const named = (role: { name: string; seat?: string }) => [
    'role:dev:commands', 'role:docs:commands', 'app:dev:credential', 'app:docs:credential', 'seats:filename',
    'seat:alice:credential', 'seat:bob:file', 'seat:bob:credential', 'seat:carol:credential', 'seat:dan:file', 'seat:eve:file', 'seat:lent:decrypt',
    'seat:gone:credential',
  ].filter((key) => concernsRole(files, role, key))

  it('takes the role, its App, its seats, and each broken file that may turn out to be for it', () => {
    expect(named({ name: 'dev' })).toEqual([
      'role:dev:commands', 'app:dev:credential', 'seats:filename', 'seat:alice:credential', 'seat:bob:file', 'seat:dan:file', 'seat:lent:decrypt',
    ])
  })

  it('leaves out the file of a seat that a role naming another can never draw on', () => {
    expect(named({ name: 'dev', seat: 'alice' })).toEqual(['role:dev:commands', 'app:dev:credential', 'seats:filename', 'seat:alice:credential'])
    // No other seat can serve the role, so the file stops it whatever roles the file lists.
    expect(named({ name: 'dev', seat: 'eve' })).toEqual(['role:dev:commands', 'app:dev:credential', 'seats:filename', 'seat:eve:file'])
    expect(named({ name: 'dev', seat: 'bob' })).toEqual(['role:dev:commands', 'app:dev:credential', 'seats:filename', 'seat:bob:file'])
  })
})

describe("what each cycle's report says is open", () => {
  const role = { name: 'dev' } as unknown as Role
  const quiet = { say: () => {}, warn: () => {} }
  const seats = () => seatedConfig(['alice', 'bob'].map((id) => ({ id, reserve: 0, roles: ['dev'] })))
  const start = (config = seats()) => wire(config, role, 'o/lore', quiet, { root: tempDir('igor-report-') })
  const push = (rows: SpendRecord[]) => void log.rows.push(...(rows as unknown as Record<string, unknown>[]))
  const names = async (wiring: Awaited<ReturnType<typeof wire>>) => (await wiring.openConditions()).conditions.map(describeForCycle)

  // @scenario stuck-conditions: A stop is named at each cycle
  it('names a stop on the role and each seat out of use, every time, with its effect and cure', async () => {
    push([...met('role:dev:commands', {}, Date.now()), ...refused(Date.now())])
    const wiring = await start()
    for (const said of [await names(wiring), await names(wiring)]) {
      expect(said).toEqual([
        expect.stringMatching(/^stops role "dev": `role:dev:commands` .*Cured by role "dev"'s `commands`/),
        expect.stringMatching(/^keeps seat "bob" out of use: `seat:bob:credential` .*Cured by a different credential/),
      ])
    }
  })

  // @scenario stuck-conditions: A seat out of use is named while the role works on another
  it('names a seat out of use though another serves the role', async () => {
    const wiring = await start()
    push([decrypt])
    expect(await names(wiring)).toEqual([expect.stringMatching(/^keeps seat "bob" out of use for every Igor.*`seat:bob:decrypt`.*Cured by re-lending/)])
  })

  // @scenario stuck-conditions: A broken seat file that may serve the role is named
  it('names the file whose roles cannot be read, and the one whose name is no seat id', async () => {
    const dir = tempDir('igor-report-')
    mkdirSync(join(dir, 'roles'))
    mkdirSync(join(dir, 'seats'))
    for (const name of ['org', 'dev']) writeFileSync(join(dir, 'roles', `${name}.yaml`), 'allow: [comment]\n')
    writeFileSync(join(dir, 'seats', 'alice.yaml'), 'roles: [dev]\ntoken_env: IGOR_SEAT_ALICE\n')
    writeFileSync(join(dir, 'seats', 'bob.yaml'), 'roles: dev\ntoken_env: IGOR_SEAT_BOB\n')
    writeFileSync(join(dir, 'seats', 'Bob_1.yaml'), 'roles: [dev]\ntoken_env: IGOR_SEAT_BOB\n')
    const said = await names(await start(resolveConfig({ destination: '.' }, dir)))
    expect(said.sort()).toEqual([
      expect.stringMatching(/`seat:bob:file`.*Cured by fixing or removing `seats\/bob.yaml`/),
      expect.stringMatching(/^stops no role.*`seats:filename`.*Cured by renaming or removing the file/),
    ])
  })

  // @scenario stuck-conditions: Another role's condition is left to the listing
  it("leaves another role's stop out, which the listing shows", async () => {
    const rows = met('role:docs:commands', { role: 'docs' }, Date.now())
    push(rows)
    expect(await (await start()).openConditions()).toEqual({ conditions: [] })
    expect(listed(rows, undefined, Date.now())).toContain('stops role "docs"')
  })

  it('leaves out a fault still short of the threshold', async () => {
    push(met('role:dev:commands', {}, Date.now(), [2, 1]))
    expect(await (await start()).openConditions()).toEqual({ conditions: [] })
  })

  // @scenario stuck-conditions: A refused App credential is named even where it could not be recorded
  it('names a refused App that the log does not show, whether or not the log can be read', async () => {
    log.writable = false
    let answer: true | string = '401 Bad credentials'
    const wiring = await start()
    const credential = wiring.appCredential('key', async () => answer)
    for (const answers of [true, false]) {
      log.answers = answers
      await credential()
      expect(log.rows).toEqual([])
      const { unknown = '' } = await wiring.openConditions()
      expect(unknown.includes('could not tell which conditions are open')).toBe(!answers)
      expect(await names(wiring)).toEqual([
        expect.stringMatching(/^stops the Igor that acts as the App "dev": `app:dev:credential`.*Cured by GitHub minting a token for the App "dev" again$/),
      ])
    }
    log.answers = true
    answer = true
    await credential()
    expect(await names(wiring)).toEqual([])
  })

  it("says nothing of when a seat's credential is next tested, which takes the seat's usage or another machine's token to know", async () => {
    for (const minutes of [[3, 2, 1], [63, 62, 61]]) {
      for (const token of ['token-a', '']) {
        log.rows.length = 0
        push(refused(Date.now(), minutes))
        vi.stubEnv('IGOR_SEAT_BOB', token)
        const [said, ...more] = await names(await start())
        expect(more).toEqual([])
        expect(said).toMatch(minutes[0] === 3 ? /^keeps seat "bob" out of use: / : /^has served its cooldown, so it does not stop seat "bob" now: /)
        expect(said).not.toMatch(/is due|next item|let through|no item/)
      }
    }
  })

  it('names no refused App where GitHub did not answer the mint', async () => {
    const wiring = await start()
    const tokens = { renew: async () => { throw new AppError('HTTP 502', 502, 'unanswered') } } as unknown as Parameters<typeof canMint>[0]
    expect(await wiring.appCredential('key', () => canMint(tokens))()).toBe('HTTP 502')
    expect(log.rows).toEqual([])
    expect(await names(wiring)).toEqual([])
  })

  it('names a refused App once where the log shows it too', async () => {
    const wiring = await start()
    await wiring.appCredential('key', async () => 'refused')()
    expect(log.rows).toHaveLength(1)
    const said = await names(wiring)
    expect(said).toHaveLength(1)
    expect(said[0]).not.toContain('This machine could not check the credential')
  })

  // @scenario stuck-conditions: A refused credential this machine cannot read is still named
  // @scenario stuck-conditions: A refused credential this machine has replaced is left out
  it('names a refused credential this machine cannot read, and leaves out one it has replaced, as `igor budget` does', async () => {
    push(refused(Date.now()))
    const seat: Seat = { id: 'bob', reserve: 0, roles: ['dev'], tokenEnv: 'IGOR_SEAT_BOB' }
    const budget = (fingerprint?: string) => {
      const reading = { seat, error: 'not set', ...(fingerprint === undefined ? {} : { fingerprint }) } as SeatUsage
      const seen = evaluate({ budget: { seats: [seat], faults: [] }, readings: [reading], rows: refused(), observations: [], settings: CONDITION_DEFAULTS, now: NOW })
      return renderBudget([reading], new Map(), [], seen.reported().filter((c) => c.otherCredential !== 'replaced'), at(0))
    }
    vi.stubEnv('IGOR_SEAT_BOB', '')
    for (const text of [(await names(await start())).join('\n'), budget()]) {
      expect(text).toContain('`seat:bob:credential`')
      expect(text).toContain('This machine could not check the credential')
    }
    vi.stubEnv('IGOR_SEAT_BOB', 'token-b')
    for (const text of [(await names(await start())).join('\n'), budget(fingerprintToken('token-b'))]) expect(text).not.toContain('seat:bob:credential')
  })

  it('says that it cannot tell what is open where the log cannot be read', async () => {
    const wiring = await start()
    log.answers = false
    expect(await wiring.openConditions()).toEqual({
      conditions: [], unknown: 'could not tell which conditions are open, because the execution log could not be read: HTTP 502',
    })
  })
})
