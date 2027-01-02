import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import nodeProcess from 'node:process'
import { generateX25519Identity } from 'age-encryption'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  budgetGate, chooseSeat, fingerprintToken, readAllSeats, renderBudget, renderCredentials, resolveToken, seatsServing, usableSeats,
  type Gate, type SeatUsage, type SpendRecord,
} from '../src/budget.js'
import { ConfigError, configFindings, loadConfig, localConfig, resolveConfig } from '../src/config.js'
import { renderReconciliation } from '../src/reconcile.js'
import { CONDITION_DEFAULTS, conditionOf, conditionsFrom, describeCondition, type ConditionSettings } from '../src/conditions.js'
import { composeHandoff, noCapacity } from '../src/handoff.js'
import { readCleared, readForAPerson, seatReader, type Finding, type SeatReader } from '../src/lore-read.js'
import { encryptSeatToken, recipientOf, SeatFileError } from '../src/seat-file.js'
import type { Candidate } from '../src/adapter.js'
import type { Role } from '../src/role.js'
import { tempDir } from './tmp.js'

/**
 * What a lore read does with the seat files: which seats it leaves usable, and which conditions it
 * opens and clears. Several processes share one log, as they do on the state branch.
 */

const TOKEN = 'sk-ant-oat01-NOT-A-REAL-TOKEN'
const NOW = Date.UTC(2030, 0, 2, 12)
const VARIABLE = (id: string): string => `roles: [generalist]\ntoken_env: IGOR_SEAT_${id.toUpperCase()}\n`

let identity: string
let recipient: string
let stranger: string
beforeAll(async () => {
  identity = await generateX25519Identity()
  recipient = await recipientOf(identity)
  stranger = await generateX25519Identity()
})

let dir: string
let log: SpendRecord[]
let warned: string[]
/** Which calls to the log fail now: reads of its rows, every append, or only the next append. */
let down: 'rows' | 'append' | 'first append' | undefined
beforeEach(() => {
  down = undefined
  dir = tempDir('igor-lore-read-')
  mkdirSync(join(dir, 'roles'))
  mkdirSync(join(dir, 'seats'))
  for (const role of ['org', 'generalist', 'frontend']) writeFileSync(join(dir, 'roles', `${role}.yaml`), 'allow: [comment]\n')
  log = []
  warned = []
})

const put = (name: string, text: string): void => writeFileSync(join(dir, 'seats', name), text)
const remove = (name: string): void => rmSync(join(dir, 'seats', name))
const lent = async (id: string, over: { plaintextFor?: string; token?: string; to?: string; owner?: string } = {}): Promise<string> =>
  `${over.owner === undefined ? '' : `owner: ${over.owner}\n`}roles: [generalist]\n` +
  `encrypted_token: ${await encryptSeatToken(over.plaintextFor ?? id, over.token ?? TOKEN, over.to ?? recipient)}\n`

/** A key file outside the store, holding this identity. */
const keyFile = (holding: string): string => {
  const path = join(tempDir('igor-key-'), 'seat.key')
  writeFileSync(path, `${holding}\n`)
  return path
}

interface Process extends SeatReader {
  /** Reads the files as they are now, and returns the rows that read appended. */
  reads: () => Promise<SpendRecord[]>
  /** The gate for a role, where `/usage` answers `usage` for every seat. */
  gate: (role?: { name: string; seat?: string }, usage?: string) => Promise<Gate>
}

/** One Igor process over the store, whose `seatKey` is the path `key`. */
function process(
  key: string = keyFile(identity),
  settings: ConditionSettings = CONDITION_DEFAULTS,
  /** Runs as each read of the log returns, after its rows are taken. */
  meanwhile: (reads: number) => Promise<void> = async () => {},
): Process {
  let reads = 0
  const config = resolveConfig({ destination: '.', seatKey: key }, dir)
  const reader = seatReader(config, true, {
    rows: async () => {
      if (down === 'rows') throw new Error('HTTP 502')
      const rows = [...log]
      await meanwhile(++reads)
      return rows
    },
    append: async (row) => {
      if (down === 'append') throw new Error('HTTP 502')
      if (down === 'first append') {
        down = undefined
        throw new Error('HTTP 409')
      }
      log.push({ id: `row-${log.length}`, at: new Date(NOW).toISOString(), ...row } as unknown as SpendRecord)
    },
    settings,
    role: 'generalist',
    now: () => NOW,
  }, (line) => void warned.push(line))
  return {
    ...reader,
    reads: async () => {
      const before = log.length
      await reader.read()
      return log.slice(before)
    },
    gate: async (role = { name: 'generalist' }, usage = 'Current session: 10% used\nCurrent week (all models): 10% used') => {
      const env = { IGOR_SEAT_ADAM: 'tok-adam', IGOR_SEAT_BOB: 'tok-bob' }
      const readings = await readAllSeats(reader.budget().seats, env, async () => usage)
      const conditions = conditionsFrom(log, settings, NOW, (k) => readings.find((r) => k === `seat:${r.seat.id}:credential`)?.fingerprint, {})
      return budgetGate(reader.budget(), role, readings, [], new Map(), new Date(NOW).toISOString(), conditions)
    },
  }
}
const open = (key: string) => conditionOf(log, key, CONDITION_DEFAULTS, NOW)
const report = (key: string): string => open(key)?.report ?? ''
const met = (rows: SpendRecord[]) => rows.map((r) => [r.key, r.met])

describe('a lent seat is decrypted on a lore read', () => {
  // @scenario seat-budget: A worker gets the token Igor already holds
  it('gives the token held from the read, though the key can no longer be read', async () => {
    put('bob.yaml', await lent('bob'))
    const path = keyFile(identity)
    const igor = process(path)
    expect(await igor.reads()).toEqual([])
    rmSync(path)
    remove('bob.yaml')
    const gate = await igor.gate()
    expect(gate.seat).toBe('bob')
    expect(resolveToken(gate.token!, {})).toBe(TOKEN)
  })

  // @scenario seat-budget: Re-encrypting a token is the same credential
  // @scenario stuck-conditions: A lent seat's credential is hashed after decryption
  it('gives one hash for a token encrypted twice, so an open credential condition stays open', async () => {
    const [first, second] = [await lent('bob'), await lent('bob')]
    expect(first).not.toBe(second)
    log = [3, 2, 1].map((n) => ({
      id: `r${n}`, at: new Date(NOW - n * 60_000).toISOString(), role: 'generalist', seat: 'bob', costUsd: 0,
      cures: ['seat:bob:credential'], tokenFingerprint: fingerprintToken(TOKEN),
    }) as unknown as SpendRecord)
    const igor = process()
    for (const text of [first, second]) {
      put('bob.yaml', text)
      await igor.read()
      expect((await igor.gate()).condition?.key).toBe('seat:bob:credential')
    }
  })

  it('fails the read, and keeps what it held, where a file carries a plain token', async () => {
    put('bob.yaml', await lent('bob'))
    const igor = process()
    await igor.read()
    put('bob.yaml', `roles: [generalist]\nencrypted_token: ${TOKEN}\n`)
    await expect(igor.read()).rejects.toThrow(SeatFileError)
    expect((await igor.gate()).seat).toBe('bob')
  })
})

describe('a seat Igor cannot decrypt', () => {
  const cannot = (id: string) => `seat "${id}" carries a token this Igor cannot decrypt, so no role draws on it.`

  /** Reads `bob.yaml`, and returns the seat's error line and the report of its condition. */
  const failing = async (text: string, key?: string) => {
    put('bob.yaml', text)
    const igor = process(key)
    const rows = await igor.reads()
    expect(met(rows)).toEqual([['seat:bob:decrypt', true]])
    const [reading] = await readAllSeats(igor.budget().seats, {}, async () => { throw new Error('no call may be made') })
    expect((await igor.gate()).exhausted()).toBe(true)
    return { line: reading!.error, report: report('seat:bob:decrypt') }
  }

  // @scenario seat-budget: Ciphertext with no key is unreadable, not substituted
  it('says there is no seatKey', async () => {
    const line = 'seat "bob" carries an encrypted token, and igor.config.yaml names no seatKey to decrypt it with.'
    put('bob.yaml', await lent('bob'))
    const config = resolveConfig({ destination: '.' }, dir)
    const reader = seatReader(config, true, {
      rows: async () => log, append: async (row) => void log.push({ at: new Date(NOW).toISOString(), ...row } as unknown as SpendRecord),
      settings: CONDITION_DEFAULTS, role: 'generalist', now: () => NOW,
    }, () => {})
    await reader.read()
    expect(report('seat:bob:decrypt')).toBe(line)
    const [reading] = await readAllSeats(reader.budget().seats, { CLAUDE_CODE_OAUTH_TOKEN: 'stored' }, async () => 'unused')
    expect(reading).toMatchObject({ error: line })
    expect(reading).not.toHaveProperty('usage')
  })

  // @scenario seat-budget: A key that does not match is unreadable
  it('says the key at the path is another one', async () => {
    const path = keyFile(stranger)
    const said = await failing(await lent('bob'), path)
    expect(said.line).toBe(
      `seat "bob" carries a token encrypted to a different key from the one at ${path}. Its holder re-encrypts it to ` +
        'seats/recipient.txt with `igor seat add bob`.',
    )
  })

  // @scenario seat-budget: A key file that cannot be read is unreadable, not substituted
  // @scenario seat-budget: An unreadable key's report names the key
  // @scenario seat-budget: An unreadable key file's report asks for a restart
  it('names a key file it cannot read, and says to restart, in the line and in the report', async () => {
    const path = join(tempDir('igor-key-'), 'absent.key')
    const said = await failing(await lent('bob'), path)
    for (const text of [said.line, said.report]) {
      expect(text).toContain(`the key at ${path} could not be read: ENOENT`)
      expect(text).toContain('Once the file can be read, restart the Igor.')
    }
  })

  // @scenario seat-budget: A lent seat that does not decrypt is skipped, and its lender named only to the operator
  it('names the lender to the operator alone', async () => {
    const said = await failing(await lent('bob', { to: await recipientOf(stranger), owner: 'bobsmith' }))
    expect(said.report).toBe(`${cannot('bob')} Its lender re-lends it with \`igor seat add bob\`; \`igor budget\` names the lender.`)
    expect(JSON.stringify(log)).not.toContain('bobsmith')
    const table = renderBudget(await readAllSeats(process().budget().seats, {}))
    expect(table).not.toContain('bobsmith')
    const igor = process()
    await igor.read()
    expect(renderBudget(await readAllSeats(igor.budget().seats, {}))).toContain('its owner is bobsmith')
  })

  // @scenario seat-budget: A report says when a seat names no owner
  it('says so where the file names no owner', async () => {
    const said = await failing(await lent('bob', { to: await recipientOf(stranger) }))
    expect(said.report).toBe(
      `${cannot('bob')} Its seat file names no owner: the operator re-lends it with \`igor seat add bob\` or removes the file.`,
    )
  })

  // @scenario seat-budget: Ciphertext copied into another seat file is refused
  it('refuses ciphertext copied from another seat, naming the seat it is for, and leaves that seat alone', async () => {
    const text = await lent('bob', { owner: 'bobsmith' })
    put('bob.yaml', text)
    put('eve.yaml', text.replace('bobsmith', 'evelyn'))
    const igor = process()
    expect(met(await igor.reads())).toEqual([['seat:eve:decrypt', true]])
    expect(report('seat:eve:decrypt')).toContain('carries a token encrypted for seat `bob`, not for this seat.')
    expect(report('seat:eve:decrypt')).not.toContain('evelyn')
    expect((await igor.gate()).seat).toBe('bob')
    expect((await igor.gate({ name: 'generalist', seat: 'eve' })).exhausted()).toBe(true)
  })

  // @scenario seat-budget: A plaintext with no seat id is refused
  it('refuses a plaintext with no seat id, and shows none of it', async () => {
    const { Encrypter } = await import('age-encryption')
    const age = new Encrypter()
    age.addRecipient(recipient)
    const bare = Buffer.from(await age.encrypt(TOKEN)).toString('base64')
    const said = await failing(`roles: [generalist]\nencrypted_token: ${bare}\n`)
    expect(said.line).toBe('seat "bob" carries an encrypted token with no seat id before it. Its holder re-encrypts it with `igor seat add bob`.')
    expect(`${said.line}${JSON.stringify(log)}`).not.toContain(TOKEN)
  })

  // @scenario seat-budget: A plaintext with an empty token is refused
  it('refuses a plaintext with an empty token', async () => {
    const { Encrypter } = await import('age-encryption')
    const age = new Encrypter()
    age.addRecipient(recipient)
    const empty = Buffer.from(await age.encrypt('bob:')).toString('base64')
    await failing(`roles: [generalist]\nencrypted_token: ${empty}\n`)
  })

  // @scenario seat-budget: Text before the colon that is not a seat id is not shown
  it('shows no text before the colon that is not a seat id', async () => {
    const { Encrypter } = await import('age-encryption')
    const age = new Encrypter()
    age.addRecipient(recipient)
    const hostile = Buffer.from(await age.encrypt(`@everyone [x](https://example.com):${TOKEN}`)).toString('base64')
    const said = await failing(`roles: [generalist]\nencrypted_token: ${hostile}\n`)
    expect(said.report).toContain('with no seat id before it')
    expect(`${said.line}${said.report}`).not.toMatch(/everyone|example\.com|https/)
  })
})

describe('the conditions a lore read opens and clears', () => {
  // @scenario seat-budget: A failed decryption opens the condition, and a good read clears it
  // @scenario stuck-conditions: A failing read opens the condition at once
  // @scenario stuck-conditions: A passing read clears it, with no probe
  // @scenario stuck-conditions: A read that changes nothing appends no row
  // @scenario stuck-conditions: A configured threshold does not delay a read-cleared condition
  it('opens on the first failure, says nothing while it goes on failing, and clears on the first pass', async () => {
    put('bob.yaml', await lent('bob', { to: await recipientOf(stranger) }))
    const igor = process(keyFile(identity), { ...CONDITION_DEFAULTS, threshold: 5 })
    expect(met(await igor.reads())).toEqual([['seat:bob:decrypt', true]])
    expect(open('seat:bob:decrypt')).toMatchObject({ state: 'open' })
    expect(open('seat:bob:decrypt')).not.toHaveProperty('probeAt')
    expect(await igor.reads()).toEqual([])
    put('bob.yaml', await lent('bob'))
    expect(met(await igor.reads())).toEqual([['seat:bob:decrypt', false]])
    expect(open('seat:bob:decrypt')).toBeUndefined()
    expect(await igor.reads()).toEqual([])
    expect((await igor.gate()).seat).toBe('bob')
  })

  // @scenario stuck-conditions: A rule that sets a count opens the condition on that count
  // @scenario stuck-conditions: A passing read the rule leaves out does not clear the condition
  it('opens on the count its rule sets, and is left alone by a read its rule leaves out', async () => {
    const settle = readCleared({
      rows: async () => log, append: async (row) => void log.push({ at: new Date(NOW).toISOString(), ...row } as unknown as SpendRecord),
      settings: CONDITION_DEFAULTS, role: 'generalist', now: () => NOW,
    })
    const key = 'seat:bob:file'
    const read = (failed: boolean) => settle(log, new Map<string, Finding>([[key, failed ? { failed, report: 'broken' } : { failed }]]), 3)
    await read(true)
    await read(true)
    expect(open(key)).toBeUndefined()
    // A pass starts the count again.
    await read(false)
    await read(true)
    await read(true)
    expect(open(key)).toBeUndefined()
    await read(true)
    expect(open(key)).toMatchObject({ report: 'broken' })
    // A rule leaves a read out by making no finding of it.
    await settle(log, new Map(), 3)
    expect(open(key)).toBeDefined()
    await read(false)
    expect(open(key)).toBeUndefined()
  })

  // @scenario seat-budget: A malformed seat file takes only its seat out
  // @scenario seat-budget: A fixed seat file clears its condition
  // @scenario stuck-conditions: The condition stops no role by itself
  // Each tag's condition is the one on a malformed seat file, `seat:<id>:file`.
  it('opens and clears the condition of a malformed file, whose seat alone is out of use', async () => {
    put('bob.yaml', `${VARIABLE('bob')}reserv: 0.5\n`)
    put('adam.yaml', VARIABLE('adam'))
    const igor = process()
    expect(met(await igor.reads())).toEqual([['seat:bob:file', true]])
    expect(report('seat:bob:file')).toBe(
      'seats/bob.yaml is malformed, so no role draws on seat "bob". `igor doctor` says what is wrong with it.',
    )
    expect(await igor.gate()).toMatchObject({ seat: 'adam' })
    put('bob.yaml', VARIABLE('bob'))
    remove('adam.yaml')
    expect(met(await igor.reads())).toEqual([['seat:bob:file', false]])
    expect(await igor.gate()).toMatchObject({ seat: 'bob' })
  })

  // @scenario seat-budget: A reserve outside 0 to 1 takes only its seat out
  it('takes out only the seat whose reserve is out of range', async () => {
    put('bob.yaml', `${VARIABLE('bob')}reserve: 50\n`)
    put('adam.yaml', VARIABLE('adam'))
    const igor = process()
    expect(met(await igor.reads())).toEqual([['seat:bob:file', true]])
    expect(igor.budget().seats.map((s) => s.id)).toEqual(['adam'])
  })

  // @scenario seat-budget: Removing a malformed seat file clears its condition
  // @scenario seat-budget: A removed file that comes back broken opens its condition again
  it('clears a malformed file\'s condition when the file is removed, and opens it when the file is back', async () => {
    put('bob.yaml', 'reserv: 0.5\n')
    const igor = process()
    await igor.read()
    remove('bob.yaml')
    expect(met(await igor.reads())).toEqual([['seat:bob:file', false]])
    put('bob.yaml', 'reserv: 0.5\n')
    expect(met(await igor.reads())).toEqual([['seat:bob:file', true]])
  })

  // @scenario seat-budget: Removing a seat file Igor cannot decrypt clears its condition
  it('clears a decryption condition when the file is removed', async () => {
    put('bob.yaml', await lent('bob', { to: await recipientOf(stranger) }))
    const igor = process()
    await igor.read()
    remove('bob.yaml')
    expect(met(await igor.reads())).toEqual([['seat:bob:decrypt', false]])
  })

  it('clears a decryption condition where the file now names a variable', async () => {
    put('bob.yaml', await lent('bob', { to: await recipientOf(stranger) }))
    const igor = process()
    await igor.read()
    put('bob.yaml', VARIABLE('bob'))
    expect(met(await igor.reads())).toEqual([['seat:bob:decrypt', false]])
  })

  // @scenario seat-budget: A file whose name is not a seat id names no seat
  // @scenario seat-budget: The filename condition clears with the last badly named file
  it('opens one condition for every badly named file, and clears it with the last', async () => {
    put('adam.yaml', VARIABLE('adam'))
    put('Bob_1.yaml', VARIABLE('bob'))
    put('Eve_1.yaml', VARIABLE('eve'))
    const igor = process()
    expect(met(await igor.reads())).toEqual([['seats:filename', true]])
    expect(report('seats:filename')).toBe(
      'A file under seats/ has a name that is not a seat id, so it declares no seat. `igor doctor` names it.',
    )
    expect((await igor.gate()).seat).toBe('adam')
    remove('Bob_1.yaml')
    expect(await igor.reads()).toEqual([])
    remove('Eve_1.yaml')
    put('eve.yaml', VARIABLE('eve'))
    expect(met(await igor.reads())).toEqual([['seats:filename', false]])
  })

  it('says that a condition could not be recorded, and still uses the seats', async () => {
    put('adam.yaml', VARIABLE('adam'))
    put('bob.yaml', 'reserv: 0.5\n')
    const config = resolveConfig({ destination: '.' }, dir)
    const reader = seatReader(config, true, {
      rows: async () => log, append: async () => Promise.reject(new Error('no state branch')),
      settings: CONDITION_DEFAULTS, role: 'generalist', now: () => NOW,
    }, (line) => void warned.push(line))
    await reader.read()
    expect(warned).toEqual(["could not record the seat files' conditions: no state branch"])
    expect(reader.budget().seats.map((s) => s.id)).toEqual(['adam'])
  })
})

describe('processes that read different things', () => {
  // @scenario seat-budget: Two hosts with different keys do not open and clear it in turn
  it('leaves clear a condition another process cleared, while its own key still fails', async () => {
    put('bob.yaml', await lent('bob'))
    const a = process(keyFile(stranger))
    const b = process()
    expect(met(await a.reads())).toEqual([['seat:bob:decrypt', true]])
    expect(met(await b.reads())).toEqual([['seat:bob:decrypt', false]])
    for (let n = 0; n < 3; n++) expect(await a.reads()).toEqual([])
    const gate = await a.gate()
    expect(gate.exhausted()).toBe(true)
    expect(gate.reason).toContain('encrypted to a different key')
    expect((await b.gate()).seat).toBe('bob')
  })

  // @scenario seat-budget: A new fault after a pass opens the condition
  it('opens the condition on a failure after a pass of its own', async () => {
    put('bob.yaml', await lent('bob'))
    const igor = process()
    await igor.read()
    put('bob.yaml', await lent('bob', { to: await recipientOf(stranger) }))
    expect(met(await igor.reads())).toEqual([['seat:bob:decrypt', true]])
  })

  // @scenario seat-budget: A file removed and brought back undecryptable opens the condition
  it('opens it again where the process had found the file removed since the clear', async () => {
    const text = await lent('bob')
    put('bob.yaml', text)
    const [a, b] = [process(keyFile(stranger)), process(keyFile(stranger))]
    await a.read()
    await b.read()
    remove('bob.yaml')
    expect(met(await b.reads())).toEqual([['seat:bob:decrypt', false]])
    expect(await a.reads()).toEqual([])
    put('bob.yaml', text)
    expect(met(await a.reads())).toEqual([['seat:bob:decrypt', true]])
  })

  // @scenario seat-budget: A process whose fetches fail does not reopen the condition
  // @scenario seat-budget: A file malformed again after the fix opens the condition again
  it('does not reopen a malformed file\'s condition from an old commit, and does from a new fault', async () => {
    const [old, fixed] = ['reserv: 0.5\n', VARIABLE('bob')]
    const [a, b] = [process(), process()]
    put('bob.yaml', old)
    await a.read()
    await b.read()
    put('bob.yaml', fixed)
    expect(met(await b.reads())).toEqual([['seat:bob:file', false]])
    // `a` could not fetch, so it reads the older commit again.
    put('bob.yaml', old)
    expect(await a.reads()).toEqual([])
    expect((await a.gate()).exhausted()).toBe(true)
    expect((await b.gate()).seat).toBe('bob')
    // Now `a` has the fix too, and a later commit breaks the file again.
    put('bob.yaml', fixed)
    expect(await a.reads()).toEqual([])
    put('bob.yaml', old)
    expect(met(await a.reads())).toEqual([['seat:bob:file', true]])
  })

  it('remembers a read that passed while the log could not be read', async () => {
    const [broken, fixed] = ['reserv: 0.5\n', VARIABLE('bob')]
    const [a, b] = [process(), process()]
    put('bob.yaml', broken)
    await a.read()
    put('bob.yaml', fixed)
    await b.read()
    down = 'rows'
    await a.read()
    down = undefined
    put('bob.yaml', broken)
    expect(met(await a.reads())).toEqual([['seat:bob:file', true]])
  })

  it.each(['rows', 'append'] as const)('does not reopen a condition cleared since its failing read, where that read met an error on the log (%s)', async (half) => {
    const [old, fixed] = ['reserv: 0.5\n', VARIABLE('bob')]
    const [a, b] = [process(), process()]
    put('bob.yaml', old)
    down = half
    await a.read()
    down = undefined
    expect(log).toEqual([])
    expect(met(await b.reads())).toEqual([['seat:bob:file', true]])
    put('bob.yaml', fixed)
    expect(met(await b.reads())).toEqual([['seat:bob:file', false]])
    put('bob.yaml', old)
    expect(await a.reads()).toEqual([])
  })

  // @scenario seat-budget: A process whose fetches fail does not reopen the condition
  it('does not reopen a condition cleared after it read the files', async () => {
    const [broken, fixed] = ['reserv: 0.5\n', VARIABLE('bob')]
    put('bob.yaml', broken)
    const b = process()
    await b.read()
    // `b` reads the fix and clears the condition while `a` still reads the older commit.
    const a = process(undefined, undefined, async (reads) => {
      if (reads !== 1) return
      put('bob.yaml', fixed)
      await b.read()
      put('bob.yaml', broken)
    })
    expect(met(await a.reads())).toEqual([['seat:bob:file', false]])
    expect(open('seat:bob:file')).toBeUndefined()
  })

  it('does not clear a condition opened after it read the files', async () => {
    const [good, broken] = [VARIABLE('bob'), 'reserv: 0.5\n']
    const b = process()
    const a = process(undefined, undefined, async (reads) => {
      if (reads !== 1) return
      put('bob.yaml', broken)
      await b.read()
      put('bob.yaml', good)
    })
    put('bob.yaml', good)
    expect(met(await a.reads())).toEqual([['seat:bob:file', true]])
    // A later read of its own that passes does clear it.
    expect(met(await a.reads())).toEqual([['seat:bob:file', false]])
  })

  it('records each condition though the row of another could not be written', async () => {
    const broken = 'reserv: 0.5\n'
    put('ann.yaml', broken)
    put('bob.yaml', broken)
    const igor = process()
    down = 'first append'
    expect(met(await igor.reads())).toEqual([['seat:bob:file', true]])
    await igor.read()
    expect(open('seat:ann:file')).toBeDefined()
    put('ann.yaml', VARIABLE('ann'))
    put('bob.yaml', VARIABLE('bob'))
    down = 'first append'
    expect(met(await igor.reads())).toEqual([['seat:bob:file', false]])
    expect(warned).toEqual(Array(2).fill("could not record the seat files' conditions: HTTP 409"))
  })

  it('opens a condition its failing read could not record, at its next failing read', async () => {
    put('bob.yaml', 'reserv: 0.5\n')
    const igor = process()
    down = 'rows'
    await igor.read()
    down = undefined
    expect(met(await igor.reads())).toEqual([['seat:bob:file', true]])
  })
})

describe('a role with no seat to draw on', () => {
  // @scenario seat-budget: An undecryptable seat is passed over, not stopped on
  // @scenario stuck-conditions: A seat-scoped condition passes the seat over for a role with another seat
  it('draws on its other seat, and does not stop', async () => {
    put('adam.yaml', VARIABLE('adam'))
    put('bob.yaml', await lent('bob', { to: await recipientOf(stranger) }))
    const igor = process()
    await igor.read()
    const gate = await igor.gate()
    expect(gate).toMatchObject({ seat: 'adam' })
    expect(gate.condition).toBeUndefined()
  })

  // @scenario stuck-conditions: An undecryptable seat's condition stops no role
  // @scenario stuck-conditions: Where the failed read leaves a role no seat, seat-budget decides
  // @scenario task-execution: A seat Igor could not decrypt never reaches a worker
  it('does not stop where its only seat does not decrypt, and has the condition to name', async () => {
    put('bob.yaml', await lent('bob', { to: await recipientOf(stranger) }))
    const igor = process()
    await igor.read()
    const gate = await igor.gate()
    expect(gate.exhausted()).toBe(true)
    expect(gate.condition).toBeUndefined()
    expect(gate.token).toBeUndefined()
    expect(gate.heldByConditions).toBe(true)
    expect(gate.open?.map((c) => c.key)).toEqual(['seat:bob:decrypt'])
    expect(gate.resetAt).toBeUndefined()
  })

  it.each([
    // @scenario seat-budget: A role whose only seat file is malformed hands off
    ['its only seat file is malformed', { 'bob.yaml': 'roles: [generalist]\nreserv: 1\n' }, { name: 'generalist' }, ['seat:bob:file']],
    // @scenario seat-budget: A seat file that does not parse leaves unlisted roles handing off
    ['a file that may list it does not parse', { 'bob.yaml': 'roles: [generalist\n' }, { name: 'generalist' }, ['seat:bob:file']],
    // @scenario seat-budget: A role naming a malformed file's seat is not refused
    ['it names a malformed file\'s seat', { 'bob.yaml': 'reserv: 1\n', 'adam.yaml': VARIABLE('adam') }, { name: 'generalist', seat: 'bob' }, ['seat:bob:file']],
    ['a badly named file may list it', { 'Bob_1.yaml': 'roles: []\n' }, { name: 'generalist' }, ['seats:filename']],
  ])('hands off rather than stops where %s', async (why, files, role, keys) => {
    for (const [name, text] of Object.entries(files)) put(name, text)
    const igor = process()
    await igor.read()
    const gate = await igor.gate(role)
    expect(gate.exhausted()).toBe(true)
    expect(gate.condition).toBeUndefined()
    expect(gate.heldByConditions).toBe(true)
    expect(gate.open?.map((c) => c.key)).toEqual(keys)
    // Where no file is known to list the role, the reason names those that may be meant for it.
    if (why !== 'its only seat file is malformed' && !('seat' in role)) {
      expect(gate.reason).toContain(`may be meant for it: seats/${Object.keys(files)[0]}`)
    }
  })

  it('names a malformed file as why its seat is out where no condition is recorded for it', async () => {
    put('bob.yaml', 'roles: [generalist]\nreserv: 1\n')
    const igor = process()
    down = 'append'
    await igor.read()
    const gate = await igor.gate()
    expect(gate.passedOver).toEqual([{ seat: 'bob', verdict: 'file' }])
    expect(gate.reason).toContain('seats/bob.yaml is malformed')
  })

  // @scenario stuck-conditions: A refused seat whose file no longer decrypts names both
  it.each([['within', 1], ['past', 24 * 60]])('names both conditions of a seat that is refused and does not decrypt, %s its cooldown', async (when, minutes) => {
    log = [3, 2, 1].map((n) => ({
      id: `r${n}`, at: new Date(NOW - n * minutes * 60_000).toISOString(), role: 'generalist', seat: 'bob', costUsd: 0,
      cures: ['seat:bob:credential'], tokenFingerprint: fingerprintToken(TOKEN),
    }) as unknown as SpendRecord)
    put('bob.yaml', await lent('bob', { to: await recipientOf(stranger) }))
    const igor = process()
    await igor.read()
    expect(open('seat:bob:decrypt')).toBeDefined()
    const conditions = conditionsFrom(log, CONDITION_DEFAULTS, NOW, () => undefined, {})
    expect(conditions.map((c) => c.key).sort()).toEqual(['seat:bob:credential', 'seat:bob:decrypt'])
    const readings = await readAllSeats(igor.budget().seats, {})
    const { considered } = chooseSeat(seatsServing(igor.budget(), { name: 'generalist' }), readings, [], { name: 'generalist' }, new Map(), conditions)
    expect(considered[0]?.why).toContain('refused')
    expect(considered[0]?.why).toContain('cannot decrypt')
    const table = renderBudget(readings, new Map(), [], conditions)
    expect(table).toContain('`seat:bob:credential`')
    expect(table).toContain('`seat:bob:decrypt`')
    // No item can probe the seat while its file does not decrypt, so none is promised.
    expect(considered[0]?.why).toContain("o item can probe it until Igor can use the seat's file")
    expect(considered[0]?.why?.includes('ts cooldown ends at')).toBe(when === 'within')
    expect(considered[0]?.why).not.toContain('let through')
    const credentials = renderCredentials(readings, conditions, 3)
    expect(credentials).toContain('credential hash not computed')
    expect(credentials).toContain('refused this credential 3 times in a row')
    expect(credentials).toContain('`seat:bob:decrypt`')
    expect(`${table}${credentials}`).not.toMatch(/let through|no refusal can be held/)
    // One of them clears on a read, so the role does not stop.
    expect((await igor.gate()).condition).toBeUndefined()
  })

  describe('says why on an item it holds', () => {
    const at = (percentUsed: number) =>
      `Current session: 10% used\nCurrent week (all models): ${percentUsed}% used · resets Jan 5 at 12:00pm (UTC)`
    const comment = (gate: Gate): string => {
      const { open = [], heldByConditions } = gate
      const reason = heldByConditions === true ? { kind: 'condition' as const, open } : { ...gate, kind: 'budget' as const }
      const item = { id: 'github:o/r#7', native: '7', title: 'A bug', author: 'eve', assignees: [], holders: [] } as unknown as Candidate
      const role = { name: 'generalist', reviewers: [], allow: [] } as unknown as Role
      return composeHandoff(role, item, { reason, done: [], remaining: [], suggested: [] }, NOW)
    }
    const undecryptable = async (): Promise<void> => put('bob.yaml', await lent('bob', { to: await recipientOf(stranger) }))

    // @scenario seat-budget: A role whose only seat is undecryptable hands off rather than stops
    it('names the condition and its cure and gives no hour, where its only seat does not decrypt', async () => {
      await undecryptable()
      const igor = process()
      await igor.read()
      const gate = await igor.gate()
      expect(gate.condition).toBeUndefined()
      expect(gate.heldByConditions).toBe(true)
      const said = comment(gate)
      expect(said).toContain('`seat:bob:decrypt`')
      expect(said).toContain("re-lending the seat with `igor seat add bob`, or fixing the server's seat key")
      expect(said).not.toMatch(/\bback (at|around)\b|holding back|used up/)
      expect(noCapacity(gate, NOW)).toContain('`seat:bob:decrypt`')
    })

    // @scenario seat-budget: Exhausting every seat that serves a role is a handoff
    // @scenario seat-budget: A handoff beside a seat at its line is a budget handoff
    it('gives the hour of a seat at its line, and names the condition of the other', async () => {
      await undecryptable()
      put('adam.yaml', `${VARIABLE('adam')}reserve: 0.5\n`)
      const igor = process()
      await igor.read()
      const gate = await igor.gate(undefined, at(90))
      expect(gate.exhausted()).toBe(true)
      expect(gate.condition).toBeUndefined()
      expect(gate.heldByConditions).toBeUndefined()
      expect(gate.passedOver).toEqual([{ seat: 'adam', verdict: 'holding' }, { seat: 'bob', verdict: 'decrypt' }])
      const said = comment(gate)
      expect(said).toMatch(/One is back around \d{4}-/)
      expect(said).toContain('`seat:bob:decrypt`')
      expect(said.match(/back (at|around)/g)).toHaveLength(1)
    })

    // @scenario seat-budget: A seat under a condition beside an unread one is a condition handoff
    it('is a condition handoff where the other seat is one nothing has read', async () => {
      await undecryptable()
      // No variable is set for `eve`, so `eve` is judged on the log, which holds no reading.
      put('eve.yaml', `${VARIABLE('eve')}reserve: 0.5\n`)
      const igor = process()
      await igor.read()
      const gate = await igor.gate()
      expect(gate.passedOver).toEqual([{ seat: 'bob', verdict: 'decrypt' }, { seat: 'eve', verdict: 'unread' }])
      expect(gate.heldByConditions).toBe(true)
      expect(comment(gate)).toContain('`seat:bob:decrypt`')
      expect(comment(gate)).not.toContain('used up')
    })
  })
})

describe('a lent seat this process holds no token for is read again outside a lore read', () => {
  it('gives a token where the file now decrypts, and appends no row either way', async () => {
    put('bob.yaml', await lent('bob', { to: await recipientOf(stranger) }))
    const igor = process()
    await igor.read()
    const rows = log.length
    expect(await igor.again('bob')).toBe(false)
    put('bob.yaml', await lent('bob'))
    expect(await igor.again('bob')).toBe(true)
    expect(log).toHaveLength(rows)
    expect(resolveToken(igor.budget().seats[0]!, {})).toBe(TOKEN)
    remove('bob.yaml')
    expect(await igor.again('bob')).toBe(false)
  })
})

describe('a person\'s command checks the seats without a lore read', () => {
  const usage = (seats: Parameters<typeof readForAPerson>[0]): Promise<SeatUsage[]> =>
    readAllSeats(seats, { IGOR_SEAT_ADAM: 'tok' }, async () => 'Current session: 1% used')
  const seats = () => resolveConfig({ destination: '.' }, dir).budget.seats

  it('decrypts the tokens itself where it can read the key', async () => {
    put('bob.yaml', await lent('bob'))
    const [bob] = await readForAPerson(seats(), keyFile(identity), usage)
    expect(bob).toMatchObject({ fingerprint: fingerprintToken(TOKEN) })
    expect(bob).not.toHaveProperty('notChecked')
  })

  // @scenario seat-budget: A person's command that cannot read the key shows the seat not checked
  // @scenario seat-budget: A person's command names an open decryption condition
  it('shows a lent seat as not checked where it cannot read the key, beside any open condition', async () => {
    put('adam.yaml', VARIABLE('adam'))
    put('bob.yaml', await lent('bob', { owner: 'bobsmith' }))
    const path = keyFile(identity)
    chmodSync(path, 0)
    const readings = await readForAPerson(seats(), path, usage)
    expect(readings.map((r) => r.notChecked)).toEqual([undefined, path])
    const lines = (text: string) => text.split('\n').filter((l) => l.startsWith('bob')).join('\n')
    const table = renderBudget(readings)
    expect(lines(table)).toContain('not checked')
    expect(lines(table)).toContain(path)
    expect(lines(table)).not.toContain('unreadable')
    expect(renderCredentials(readings, [], 3)).toContain('credential hash not computed')
    expect(log).toEqual([])
    const undecrypted = conditionsFrom(
      [{ at: new Date(NOW).toISOString(), kind: 'check', key: 'seat:bob:decrypt', met: true, report: 'r' } as unknown as SpendRecord],
      CONDITION_DEFAULTS, NOW, () => undefined, {},
    )
    const named = renderBudget(readings, new Map(), [], undecrypted)
    expect(lines(named)).toContain('not checked')
    expect(named).toContain('`seat:bob:decrypt`')
    expect(named).toContain('its owner is bobsmith')
    // Where only this seat serves a role, the role's line says the seat was not checked too, and
    // sends nobody to fix the server.
    remove('adam.yaml')
    const only = await readForAPerson(seats(), path, usage)
    const { reason } = budgetGate({ seats: seats(), faults: [] }, { name: 'generalist' }, only, [], new Map(), new Date(NOW).toISOString())
    expect(reason).toContain('bob — not checked')
    expect(reason).not.toContain('restart')
  })

  it.each([
    ['whose usage it reads', 'Current session: 1% used\nCurrent week (all models): 1% used'],
    ['whose usage reports no window', undefined],
  ])('names the owner of a seat under a decryption condition that it can decrypt itself, %s', async (_which, answer) => {
    put('bob.yaml', await lent('bob', { owner: 'bobsmith' }))
    const [bob] = await readForAPerson(seats(), keyFile(identity), (s) => readAllSeats(s, {}, async () => answer ?? ''))
    const reading: SeatUsage = answer === undefined ? { seat: bob!.seat, unmeasured: true, error: 'no window', fingerprint: 'f' } : bob!
    const row = { at: new Date(NOW).toISOString(), kind: 'check', key: 'seat:bob:decrypt', met: true, report: 'r' } as unknown as SpendRecord
    const under = renderBudget([reading], new Map(), [], conditionsFrom([row], CONDITION_DEFAULTS, NOW, () => undefined, {}))
    expect(under).toContain('its owner is bobsmith')
    expect(renderBudget([reading])).not.toContain('bobsmith')
  })

  it('shows a lent seat as unreadable where the key file can be read and holds no key', async () => {
    put('bob.yaml', await lent('bob'))
    const [bob] = await readForAPerson(seats(), keyFile('# empty'), usage)
    expect(bob).not.toHaveProperty('notChecked')
    expect(renderBudget([bob!])).toContain('holds no age identity')
  })

  it('names the owner of a seat under a decryption condition whose file now names a variable', async () => {
    put('bob.yaml', `owner: bobsmith\n${VARIABLE('bob')}`)
    const row = { at: new Date(NOW).toISOString(), kind: 'check', key: 'seat:bob:decrypt', met: true, report: 'r' } as unknown as SpendRecord
    const readings = await readForAPerson(seats(), undefined, usage)
    expect(renderBudget(readings, new Map(), [], conditionsFrom([row], CONDITION_DEFAULTS, NOW, () => undefined, {}))).toContain('its owner is bobsmith')
    expect(renderBudget(readings)).not.toContain('bobsmith')
  })

  it('hides a token pasted as the owner', async () => {
    put('bob.yaml', await lent('bob', { owner: 'sk-ant-oat01-SECRET' }))
    const [bob] = await readForAPerson(seats(), undefined, usage)
    const table = renderBudget([bob!])
    expect(table).toContain('its owner is [hidden: ')
    expect(table).not.toContain('SECRET')
  })

  it('shows a lent seat as not used where no worker has a user of its own', async () => {
    put('adam.yaml', VARIABLE('adam'))
    put('bob.yaml', await lent('bob'))
    const budget = usableSeats(resolveConfig({ destination: '.' }, dir).budget, false)
    const table = renderBudget(await readForAPerson(budget.seats, undefined, usage), new Map(), [], [], undefined, [], undefined, budget)
    expect(table).toMatch(/^bob +— +not used: its token is lent, and this version of igor serve has no worker users/m)
    expect(table).toMatch(/^adam/m)
    expect(table).not.toContain('unreadable')
  })

  // @scenario seat-budget: `igor budget` shows an owner only in a login's form
  it('shows none of an owner that is not a login', async () => {
    put('bob.yaml', `owner: "x\\n\\n@everyone"\n${await lent('bob', { to: await recipientOf(stranger) })}`)
    const table = renderBudget(await readForAPerson(seats(), keyFile(identity), usage))
    expect(table).toContain('its `owner` is not a GitHub login')
    expect(table).not.toContain('everyone')
  })

  // @scenario seat-budget: `igor budget` shows the login of a managed enterprise account
  it('shows an owner whose login holds an underscore', async () => {
    put('bob.yaml', `owner: olivia_acme\n${await lent('bob', { to: await recipientOf(stranger) })}`)
    const table = renderBudget(await readForAPerson(seats(), keyFile(identity), usage))
    expect(table).toContain('its owner is olivia_acme')
  })

  // @scenario seat-budget: A seat serves its other roles where one listed name has no role file
  // @scenario seat-budget: A token pasted as a role is not printed
  it('draws on a seat for the roles that exist, and shows each other name in its file', async () => {
    put('bob.yaml', `roles: [generalist, frontnd, ${TOKEN}]\ntoken_env: IGOR_SEAT_BOB\n`)
    const igor = process()
    await igor.read()
    expect((await igor.gate()).seat).toBe('bob')
    expect(log.some((r) => r.key === 'seat:bob:file')).toBe(false)
    const config = resolveConfig({ destination: '.' }, dir)
    const table = renderBudget(await readForAPerson(config.budget.seats, undefined, usage))
    for (const text of [table, configFindings(config).join('\n')]) {
      expect(text).toContain('seats/bob.yaml lists role "frontnd", which has no file under roles/')
      expect(text).toMatch(/revoke it at Anthropic/)
      expect(text).not.toContain(TOKEN)
    }
    expect(table).toMatch(/^bob +generalist$/m)
  })

  it('shows the unknown names in a malformed file and in a lent seat\'s, and escapes the known ones', async () => {
    put('bob.yaml', 'roles: [generalist, frontnd]\nreserv: 1\n')
    put('dana.yaml', (await lent('dana')).replace(/roles: .*/, 'roles: [docz]'))
    const config = resolveConfig({ destination: '.', seatKey: '/etc/igor/seat.key' }, dir)
    const budget = usableSeats(config.budget, false)
    const table = renderBudget([], new Map(), [], [], undefined, [], [], budget)
    for (const text of [table, configFindings(config).join('\n')]) {
      expect(text).toContain('seats/bob.yaml lists role "frontnd"')
      expect(text).toContain('seats/dana.yaml lists role "docz"')
    }
    const named = renderBudget([], new Map(), [], [], undefined, [], [], { unused: [{ id: 'eve', reserve: 0, roles: ['a\nb'] }] })
    expect(named).toContain(String.raw`a\u000ab`)
  })

  // @scenario seat-budget: `igor budget` shows a malformed file's refusal
  // @scenario seat-budget: A token pasted into `token_env` is not printed
  it('shows the refusal of a malformed file, and no token pasted into it', async () => {
    put('bob.yaml', `${VARIABLE('bob')}reserv: 0.5\n`)
    put('eve.yaml', `roles: []\ntoken_env: ${TOKEN}\n`)
    const { budget } = resolveConfig({ destination: '.' }, dir)
    const table = renderBudget([], new Map(), [], [], new Date(NOW).toISOString(), [], [], budget)
    expect(table).toContain('seats/bob.yaml')
    expect(table).toContain('reserv')
    expect(table).toContain('IGOR_SEAT_EVE')
    expect(table).toMatch(/revoke it at Anthropic/)
    expect(table).not.toContain(TOKEN)
    await process().read()
    expect(report('seat:bob:file')).not.toContain('reserv')
  })
})

describe('the configuration beside the seat files', () => {
  // @scenario seat-budget: Validation reports ciphertext with no key
  it('reports a lent seat with no seatKey, and loads', async () => {
    put('bob.yaml', await lent('bob'))
    const config = resolveConfig({ destination: '.' }, dir)
    expect(configFindings(config)).toEqual([
      'seats/bob.yaml carries an encrypted token, and igor.config.yaml names no seatKey to decrypt it with.',
    ])
    expect(configFindings(resolveConfig({ destination: '.', seatKey: '/etc/igor/seat.key' }, dir))).toEqual([])
  })

  // @scenario seat-budget: A configuration without ciphertext needs no key
  it('needs no key where every seat names a variable', () => {
    put('adam.yaml', VARIABLE('adam'))
    const config = resolveConfig({ destination: '.' }, dir)
    expect(config.seatKey).toBeUndefined()
    expect(configFindings(config)).toEqual([])
  })

  // @scenario seat-budget: A plain token still fails the configuration
  it('fails to load where a file carries a plain token, whose refusal does not repeat it', () => {
    put('bob.yaml', `roles: [generalist]\nencrypted_token: ${TOKEN}\n`)
    const load = () => resolveConfig({ destination: '.' }, dir)
    expect(load).toThrow(/seats\/bob\.yaml: encrypted_token is not an age ciphertext.*revoke it at Anthropic/s)
    expect(load).not.toThrow(new RegExp(TOKEN))
  })

  // @scenario seat-budget: A key path outside the lore checkout is read
  // @scenario seat-budget: A key path inside the lore checkout is refused
  it('takes a key path outside the store, resolved against its directory, and refuses one inside', () => {
    expect(resolveConfig({ destination: '.', seatKey: '/etc/igor/seat.key' }, dir).seatKey).toBe('/etc/igor/seat.key')
    expect(resolveConfig({ destination: '.', seatKey: '../seat.key' }, dir).seatKey).toBe(join(dir, '..', 'seat.key'))
    expect(() => resolveConfig({ destination: '.', seatKey: 'keys/seat.key' }, dir)).toThrow(
      `seatKey ${join(dir, 'keys/seat.key')} is inside the lore repository. The private key must live outside it`,
    )
  })

  it('refuses a key path that a link leads into the store, and one that is blank or no text', () => {
    mkdirSync(join(dir, 'keys'))
    const link = join(tempDir('igor-key-'), 'keys')
    symlinkSync(join(dir, 'keys'), link)
    expect(() => resolveConfig({ destination: '.', seatKey: join(link, 'seat.key') }, dir)).toThrow('is inside the lore repository')
    for (const seatKey of ['', '  ', 7]) {
      expect(() => resolveConfig({ destination: '.', seatKey } as never, dir)).toThrow('seatKey must be a path')
    }
  })

  // @scenario seat-budget: A key that breaks the configuration's YAML is not printed
  it('refuses a configuration that a pasted private key leaves broken, without printing the key', () => {
    const pasted = `AGE-SECRET-KEY-1${'Q'.repeat(58)}`
    const refusal = (text: string): string => {
      writeFileSync(join(dir, 'igor.config.yaml'), text)
      try {
        loadConfig(join(dir, 'igor.config.yaml'))
      } catch (error) {
        expect(error).toBeInstanceOf(ConfigError)
        return (error as Error).message
      }
      throw new Error('loaded')
    }
    expect(refusal(`destination: .\nseatKey:\n${pasted}\n`)).toMatch(/igor\.config\.yaml is not valid YAML at line 3: Implicit map keys need to be followed by map values$/)
    expect(refusal(`destination: .\nseatKey: |${pasted}\n`)).toContain('is not valid YAML at line 2: ')
    for (const text of [
      `destination: .\nseatKey:\n${pasted}\n`, `destination: .\nseatKey:${pasted}\n`, `destination: .\nseatKey: "${pasted}\n`,
      `destination: .\nseatKey: a\nseatKey: ${pasted}\n`, `destination: ${pasted}\n`, `destination: .\n${pasted}: a\n`,
      `destination: .\nseatKey: [*${pasted}]\n`,
    ]) {
      expect(refusal(text)).not.toContain('QQQQ')
    }
  })

  it('shows no warning of the YAML library, which would quote a pasted private key', async () => {
    const warnings: string[] = []
    const keep = (warning: Error): void => void warnings.push(warning.message)
    nodeProcess.on('warning', keep)
    execFileSync('git', ['init', '-q', dir])
    writeFileSync(join(dir, 'igor.config.yaml'), `destination: .\nexperts: [!secret AGE-SECRET-KEY-1${'Q'.repeat(58)}]\n`)
    loadConfig(join(dir, 'igor.config.yaml'))
    await new Promise((done) => setImmediate(done))
    nodeProcess.off('warning', keep)
    expect(warnings).toEqual([])
  })

  // @scenario seat-budget: A key file named like a key is accepted
  it('takes a key file whose name begins as a key does, and names it in a refusal', () => {
    const path = join(tempDir('igor-key-'), 'age-secret-key-1.txt')
    expect(resolveConfig({ destination: '.', seatKey: path }, dir).seatKey).toBe(path)
    expect(() => resolveConfig({ destination: '.', seatKey: 'age-secret-key-1.txt' }, dir)).toThrow(
      'age-secret-key-1.txt is inside the lore repository',
    )
  })

  // @scenario seat-budget: A key pasted as `seatKey` is not printed
  it('refuses a private key pasted as seatKey, without printing it', async () => {
    const pasted = await generateX25519Identity()
    for (const key of [pasted, pasted.toLowerCase(), ` ${pasted}`]) {
      const load = () => resolveConfig({ destination: '.', seatKey: key }, dir)
      expect(load).toThrow(/must be the path of the file.*make a new pair/s)
      expect(load).not.toThrow(new RegExp(pasted.slice(20, 40), 'i'))
    }
  })

  // @scenario seat-budget: A key pasted as a reviewer is hidden
  it('hides a private key pasted as a reviewer or an expert', () => {
    const pasted = `AGE-SECRET-KEY-1${'Q'.repeat(58)}`
    const config = resolveConfig({ destination: '.', reviewers: ['bob', pasted, 'carol'], experts: [pasted] }, dir)
    const stale = [{ pr: 7, url: 'https://example.test/7', assignees: [], lastActivity: '2026-01-01' }]
    const empty = { promoted: [], declined: [], deferred: [], carried: [], evicted: [], missingLocally: [], unreadable: [] }
    const text = renderReconciliation({ ...empty, stale } as never, config.reviewers)
    expect(text).toContain('escalate to bob, [hidden: it begins as an age private key does.')
    expect(text).toContain(', carol\n')
    expect(text + config.experts.join()).not.toContain('QQQQ')
  })

  // @scenario seat-budget: A key pasted as a role is not printed
  it('hides a private key pasted as a role', async () => {
    const pasted = await generateX25519Identity()
    put('dana.yaml', `roles: [${pasted.toLowerCase()}]\ntoken_env: IGOR_SEAT_DANA\n`)
    put('erin.yaml', `roles: [AGE-SECRET-KEY-PQ-1${'Q'.repeat(58)}]\ntoken_env: IGOR_SEAT_ERIN\n`)
    put('bob.yaml', `roles: [generalist, ${pasted}]\ntoken_env: IGOR_SEAT_BOB\n`)
    const config = resolveConfig({ destination: '.' }, dir)
    for (const text of [renderBudget(await readForAPerson(config.budget.seats, undefined)), configFindings(config).join('\n')]) {
      expect(text).toContain('seats/bob.yaml lists role "[hidden: it begins as an age private key does.')
      expect(text).toContain('seats/dana.yaml lists role "[hidden: it begins as an age private key does.')
      expect(text.toUpperCase()).not.toContain(pasted.slice(20, 40))
      expect(text).not.toContain('QQQQ')
    }
  })

  // @scenario seat-budget: A damaged key is reported without being shown
  it('reports a damaged key without showing it', async () => {
    const damaged = (await generateX25519Identity()).slice(0, -3)
    put('bob.yaml', await lent('bob'))
    const config = resolveConfig({ destination: '.', seatKey: keyFile(damaged) }, dir)
    const table = renderBudget(await readForAPerson(config.budget.seats, config.seatKey))
    expect(table).toContain('the age identity in it is damaged')
    expect(table).not.toContain(damaged.slice(20, 40))
  })

  it('describes a read-cleared condition by its report', async () => {
    put('bob.yaml', 'reserv: 1\n')
    await process().read()
    expect(describeCondition(conditionsFrom(log, CONDITION_DEFAULTS, NOW, () => undefined, {}).find((c) => c.key === 'seat:bob:file')!)).toContain('seats/bob.yaml is malformed')
  })
})

describe('what igor run spends in place of the seat files', () => {
  const config = (seatKey?: string) => resolveConfig({ destination: '.', ...(seatKey === undefined ? {} : { seatKey }) }, dir)

  // @scenario seat-budget: `igor run` refuses where it can read the server's key
  it('refuses where it can read the seat key, naming its path, whatever token it was given', async () => {
    put('bob.yaml', await lent('bob'))
    const path = keyFile(identity)
    expect(() => localConfig(config(path), { IGOR_RUN_TOKEN: 'tok' })).toThrow(`can read the seat key at ${path}`)
  })

  // @scenario seat-budget: Without the variable, the run refuses
  it.each([['unset', {}], ['empty', { IGOR_RUN_TOKEN: '' }]])('refuses where the variable is %s, naming it and saying how to make a token', (_is, env) => {
    put('adam.yaml', VARIABLE('adam'))
    const given = { ...env, IGOR_SEAT_ADAM: 'tok-adam', CLAUDE_CODE_OAUTH_TOKEN: 'stored' }
    expect(() => localConfig(config(), given)).toThrow(/IGOR_RUN_TOKEN[^]*claude setup-token/)
  })

  it('declares one seat of its own, and none of the files, where the key cannot be read', () => {
    put('adam.yaml', VARIABLE('adam'))
    const { budget } = localConfig(config(join(tempDir('igor-key-'), 'absent.key')), { IGOR_RUN_TOKEN: 'tok' })
    expect(budget.seats.map((s) => [s.id, s.reserve])).toEqual([[`_run-${fingerprintToken('tok')}`, 0]])
  })
})
