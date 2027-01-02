import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateX25519Identity } from 'age-encryption'
import { describe, expect, it } from 'vitest'
import {
  decryptSeatToken, encryptSeatToken, identitiesIn, isFault, isLogin, parseSeatFile, readSeatFiles, recipientOf,
  SeatFileError, tokenVariable, unknownRoleLines, type SeatFault, type SeatFile,
} from '../src/seat-file.js'
import { tempDir } from './tmp.js'

const ROLES = ['frontend', 'generalist']
const CIPHER = `${Buffer.from('age-encryption.org/v1\n-> X25519 abc').toString('base64')}`
const TOKEN = 'sk-ant-oat01-NOT-A-REAL-TOKEN'

const read = (name: string, text: string) => parseSeatFile(name, text, ROLES, 'org')

const seat = (name: string, text: string): SeatFile => {
  const parsed = read(name, text)
  if (isFault(parsed)) throw new Error(`refused: ${parsed.refusal}`)
  return parsed
}

const fault = (name: string, text: string): SeatFault => {
  const parsed = read(name, text)
  if (!isFault(parsed)) throw new Error('accepted')
  return parsed
}

const refusal = (name: string, text: string): string => fault(name, text).refusal

const bob = (rest: string): string => `roles: [generalist]\ntoken_env: IGOR_SEAT_BOB\n${rest}`

function lore(files: Record<string, string>): string {
  const dir = tempDir('igor-seats-')
  mkdirSync(join(dir, 'seats'))
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, 'seats', name), text)
  return dir
}

describe('a seat file declares a seat', () => {
  // @scenario seat-budget: A seat file declares a seat
  it('reads its owner, reserve, roles and ciphertext', () => {
    expect(seat('bob.yaml', `owner: bob\nreserve: 0.5\nroles: [generalist]\nencrypted_token: ${CIPHER}\n`)).toEqual({
      id: 'bob', owner: 'bob', reserve: 0.5, roles: ['generalist'], encryptedToken: CIPHER,
    })
  })

  // @scenario seat-budget: A seat file with no reserve has reserve 0
  // @scenario seat-budget: A seat file may list no roles
  // @scenario seat-budget: The name follows the id
  it('needs neither an owner nor a reserve, and may serve no role', () => {
    expect(seat('fleet-1.yaml', 'roles: []\ntoken_env: IGOR_SEAT_FLEET_1\n')).toEqual({
      id: 'fleet-1', reserve: 0, roles: [], tokenEnv: 'IGOR_SEAT_FLEET_1',
    })
  })

  it.each(['12345', '007', '1e5', '0x10', '12345678901234567890', 'null', 'true', '"bob"', "'007'"])(
    'keeps the owner %s as the file spells it, whatever YAML would read it as',
    (given) => expect(seat('bob.yaml', bob(`owner: ${given}`)).owner).toBe(given.replace(/['"]/g, '')),
  )

  it.each(['owner:', 'owner: [bob]', 'owner: ""'])('refuses %s, which names nobody', (line) => {
    expect(refusal('bob.yaml', bob(line))).toMatch(/^seats\/bob\.yaml: `owner` must be the GitHub login/)
  })

  it.each(['reserve: 0', 'reserve: 1', 'reserve: 0.25'])('takes %s', (line) => {
    expect(seat('bob.yaml', bob(line)).reserve).toBe(Number(line.split(' ')[1]))
  })
})

describe('a seat file is refused, naming what is wrong', () => {
  // @scenario seat-budget: An id outside the format is refused
  it.each(['Bob_1.yaml', '-bob.yaml', 'bo b.yaml', '.yaml', 'bob.old.yaml'])('refuses the filename %s, and reads no seat or roles from it', (name) => {
    expect(fault(name, bob(''))).toEqual({
      file: `seats/${name}`,
      refusal: `seats/${name}: a seat's id is lowercase letters, digits and hyphens, starting with a letter or digit`,
    })
  })

  // @scenario seat-budget: A redundant id is refused
  it('refuses an id field', () => {
    expect(refusal('bob.yaml', bob('id: bob'))).toBe(
      "seats/bob.yaml: the filename is the seat's id, so a seat file does not declare `id`",
    )
  })

  // @scenario seat-budget: A key nobody reads is refused
  // @scenario seat-budget: A `dedicated` key is refused
  it.each([['reserv', 'reserv: 0.5'], ['dedicated', 'dedicated: true']])('refuses the key %s, naming the accepted ones', (key, line) => {
    expect(refusal('bob.yaml', bob(line))).toMatch(
      new RegExp(`^seats/bob\\.yaml names "${key}", .*owner, reserve, roles, encrypted_token, token_env`),
    )
  })

  it.each([['50', '50'], ['-0.1', '-0.1'], ['"0.5"', '"0.5"'], ['.nan', 'NaN'], ['', 'null']])('refuses a reserve of %s', (given, shown) => {
    expect(refusal('bob.yaml', bob(`reserve: ${given}`))).toBe(
      `seats/bob.yaml: \`reserve\` is ${shown}. It must be a number from 0 to 1: how much of each usage window ` +
        "Igors try to leave for the seat's holder",
    )
  })

  // @scenario seat-budget: A seat file without roles is refused
  it('refuses a file with no roles', () => {
    expect(refusal('bob.yaml', 'token_env: IGOR_SEAT_BOB')).toBe(
      'seats/bob.yaml: `roles` is required: the list of roles this seat serves, which may be empty',
    )
  })

  // @scenario seat-budget: Roles that are not a list are refused
  it.each(['roles: generalist', 'roles: [1]', 'roles: {generalist: true}'])('refuses %s, which is not a list of role names', (line) => {
    expect(refusal('bob.yaml', `token_env: IGOR_SEAT_BOB\n${line}`)).toBe('seats/bob.yaml: `roles` must be a list of role names')
  })

  it('keeps a seat whose file lists names no role has, apart from the roles it serves', () => {
    expect(seat('bob.yaml', 'roles: [generalist, backend]\ntoken_env: IGOR_SEAT_BOB')).toEqual({
      id: 'bob', reserve: 0, roles: ['generalist'], unknownRoles: ['backend'], tokenEnv: 'IGOR_SEAT_BOB',
    })
    expect(seat('bob.yaml', 'roles: [backend]\ntoken_env: IGOR_SEAT_BOB').roles).toEqual([])
  })

  it.each([
    ['a key', 'bob.yaml', bob(String.raw`"z\e[31m\nadam": 1`)],
    ['a filename', 'z\u001b[31m\nadam.yaml', bob('')],
  ])('escapes the control characters of %s it quotes, which could forge a line of a report', (_what, name, text) => {
    const { file, refusal: said } = fault(name, text)
    expect(said).toContain(String.raw`z\u001b[31m\u000aadam`)
    expect(`${file}${said}`).not.toMatch(/\p{Cc}/u)
  })

  // A token from `claude setup-token` begins `sk-ant-`, and a person can paste one in the wrong place.
  it.each([
    ['a key', 'bob.yaml', bob('sk-ant-oat01-SECRET: 1'), 'seats/bob.yaml names "[hidden: '],
    ['a reserve', 'bob.yaml', bob('reserve: sk-ant-oat01-SECRET'), 'seats/bob.yaml: `reserve` is "[hidden: '],
    ['a filename', 'sk-ant-oat01-SECRET.yaml', bob('reserv: 1'), 'seats/[hidden: '],
  ])('hides a token pasted as %s, and says to revoke it', (_what, name, text, start) => {
    const { file, refusal: said } = fault(name, text)
    expect(said.startsWith(start)).toBe(true)
    expect(said).toContain('revoke it at Anthropic')
    expect(`${file}${said}`).not.toMatch(/SECRET|sk-ant/)
  })

  // @scenario seat-budget: Control characters in a role's name are shown as escapes
  it('escapes the control characters of a listed name no role has', () => {
    const lines = unknownRoleLines(seat('bob.yaml', String.raw`{roles: ["z\e[31m\nadam"], token_env: IGOR_SEAT_BOB}`))
    expect(lines).toEqual([expect.stringContaining(String.raw`z\u001b[31m\u000aadam`)])
    expect(lines.join('')).not.toMatch(/\p{Cc}/u)
  })

  it.each(['sk-ant-oat01-SECRET', String.raw`"sk-ant-oat01-ab\n cd SECRET"`])('hides a token pasted as a role, and says to revoke it: %s', (given) => {
    const [line, ...rest] = unknownRoleLines(seat('bob.yaml', `roles: [generalist, ${given}]\ntoken_env: IGOR_SEAT_BOB`))
    expect(rest).toEqual([])
    expect(line).toMatch(/^seats\/bob\.yaml lists role "\[hidden: .*revoke it at Anthropic/)
    expect(line).not.toMatch(/SECRET|sk-ant/)
  })

  it.each(['[sk-ant-oat01-SECRET, org]', '[org, sk-ant-oat01-SECRET]', '[sk-ant-oat01-SECRET, 1]', 'sk-ant-oat01-SECRET'])(
    'says to revoke a token pasted in a `roles` that is refused: %s',
    (roles) => {
      const said = refusal('bob.yaml', `roles: ${roles}\ntoken_env: IGOR_SEAT_BOB`)
      expect(said).toContain('revoke it at Anthropic')
      expect(said).not.toMatch(/SECRET|sk-ant/)
    },
  )

  it('escapes the control characters of the name of a file that holds a plain token', () => {
    expect(() => read('z\nadam.yaml', 'encrypted_token: sk-ant-x')).toThrow(String.raw`seats/z\u000aadam.yaml: encrypted_token`)
  })

  // @scenario seat-budget: The org base is not a role a seat can serve
  it('refuses the org base', () => {
    expect(refusal('bob.yaml', 'roles: [org]\ntoken_env: IGOR_SEAT_BOB')).toBe(
      'seats/bob.yaml lists "org", the org base, which is not a role a seat serves. Roles: frontend, generalist',
    )
  })

  it.each(['', '- a\n', 'just text'])('refuses a file that is not a mapping: %j', (text) => {
    expect(refusal('bob.yaml', text)).toMatch(/must be a mapping of the keys owner, reserve/)
  })

  it('refuses YAML that does not parse by its line, quoting none of it', () => {
    expect(refusal('bob.yaml', 'roles: [generalist]\nowner: "bob\n')).toMatch(/^seats\/bob\.yaml is not valid YAML: see line \d+$/)
  })

  it('refuses a second document, rather than drop what it holds', () => {
    expect(refusal('bob.yaml', bob('---\nreserve: 0.5'))).toMatch(/^seats\/bob\.yaml is not valid YAML/)
  })

  it.each(['roles: *all', 'roles: [*all]', 'roles: []\nowner: *bob'])(
    'refuses an alias nothing defines, naming the file and quoting none of it: %s',
    (text) => expect(refusal('bob.yaml', text)).toBe('seats/bob.yaml is not valid YAML'),
  )

  it('refuses a mapping as a reserve', () => {
    expect(refusal('bob.yaml', bob('reserve: {toString: 1}'))).toMatch(/^seats\/bob\.yaml: `reserve` is a mapping\. It must be a number/)
  })

  it('refuses a reserve that refers to itself like any other that is not a number', () => {
    expect(refusal('bob.yaml', bob('reserve: &a [*a]'))).toMatch(/^seats\/bob\.yaml: `reserve` is .*It must be a number/)
  })

  it('keeps the roles of a malformed file unless its `roles` is itself at fault', () => {
    expect(fault('bob.yaml', bob('reserv: 1')).roles).toEqual(['generalist'])
    expect(fault('bob.yaml', 'roles: [generalist, backend]\nreserv: 1')).toMatchObject({ roles: ['generalist'], unknownRoles: ['backend'] })
    for (const roles of ['generalist', '[generalist, 1]', '[generalist, org]']) {
      expect(fault('bob.yaml', `roles: ${roles}\ntoken_env: IGOR_SEAT_BOB`)).not.toHaveProperty('roles')
    }
  })
})

describe('a seat file names its token by ciphertext or its own variable', () => {
  const forms =
    'encrypted_token, the token encrypted to seats/recipient.txt, or token_env: IGOR_SEAT_BOB, ' +
    "a variable in the server's environment."

  // @scenario seat-budget: A command is refused, naming the key
  // @scenario seat-budget: A file path is refused, naming the key
  it.each(['token_command', 'token_file'])('refuses %s', (key) => {
    expect(refusal('bob.yaml', `roles: []\n${key}: x`)).toBe(
      `seats/bob.yaml names \`${key}\`. A seat file names its token only with ${forms}`,
    )
  })

  // @scenario seat-budget: Both forms are refused
  it('refuses both forms at once', () => {
    expect(refusal('bob.yaml', bob(`encrypted_token: ${CIPHER}`))).toBe(
      'seats/bob.yaml names both encrypted_token and token_env. Keep one.',
    )
  })

  // @scenario seat-budget: A seat naming no token is refused
  it.each(['roles: []', 'roles: []\ntoken_env:', 'roles: []\nencrypted_token: ""'])('refuses a file naming no token: %j', (text) => {
    expect(refusal('bob.yaml', text)).toBe(`seats/bob.yaml names no token. A seat file names its token with ${forms}`)
  })

  // @scenario seat-budget: Another variable is refused
  it.each(['GH_TOKEN', 'IGOR_SEAT_ADAM'])('refuses token_env: %s', (given) => {
    expect(refusal('bob.yaml', `roles: []\ntoken_env: ${given}`)).toBe(
      `seats/bob.yaml names token_env: ${given}. The token variable of seat "bob" must be IGOR_SEAT_BOB.`,
    )
  })

  it.each([TOKEN, `[${TOKEN}]`, `{a: ${TOKEN}}`])('does not repeat a token_env that may be a token: %s', (given) => {
    const said = refusal('bob.yaml', `roles: []\ntoken_env: ${given}`)
    expect(said).toBe(
      "seats/bob.yaml: token_env does not hold a variable's name. If it holds a token, that token is now in this " +
        "repository's history: revoke it at Anthropic. The token variable of seat \"bob\" must be IGOR_SEAT_BOB.",
    )
  })

  it('names the variable by the id', () => {
    expect(tokenVariable('a-1b')).toBe('IGOR_SEAT_A_1B')
  })

  // @scenario seat-budget: A plain token in a seat file is refused
  it.each([
    ['alone', 'bob.yaml', 'roles: []', 'bob'],
    ['beside another fault', 'bob.yaml', 'reserv: 1', 'bob'],
    ['under a filename that is no seat id', 'Bob.yaml', 'roles: []', '<id>'],
  ])('fails the configuration on a plain token %s', (_, name, rest, id) => {
    const parse = () => read(name, `${rest}\nencrypted_token: ${TOKEN}`)
    expect(parse).toThrow(SeatFileError)
    expect(parse).toThrow(
      `seats/${name}: encrypted_token is not an age ciphertext. If it is a token, it is now in this repository's ` +
        `history: revoke it at Anthropic, then run \`igor seat add ${id}\` with a new one.`,
    )
    expect(parse).not.toThrow(TOKEN)
  })
})

describe('a plain token is refused whatever else is wrong with its file', () => {
  it.each([
    ['on the line after its key', `encrypted_token: >-\n  ${TOKEN}\nreserve: 0\nreserve: 1\nroles: []`],
    ['a second encrypted_token line', `roles: []\nencrypted_token: ${CIPHER}\nencrypted_token: ${TOKEN}`],
    ['an unclosed quote', `roles: []\nencrypted_token: "${TOKEN}`],
    ['an unclosed list above it', `roles: [generalist\nencrypted_token: ${TOKEN}`],
    ['no space after the colon', `roles: []\nencrypted_token:${TOKEN}`],
    ['no space after the colon, in braces', `{roles: [], encrypted_token:${TOKEN}}`],
    ['a list around it', `- roles: []\n  encrypted_token: ${TOKEN}`],
  ])('%s', (_, text) => {
    expect(() => read('bob.yaml', text)).toThrow(/^seats\/bob\.yaml: encrypted_token is not an age ciphertext\..*revoke it/)
  })
})

describe('a token pasted as token_env is to be revoked, whatever else its file gets wrong', () => {
  it.each([
    `roles: [generalist]\nencrypted_token: ${CIPHER}`,
    'roles: [generalist]\nreserve: 50',
    'roles: [generalist]\nreserv: 1',
    'roles: [generalst]',
    'reserve: 0',
    'roles: []\nroles: [generalist]',
    'roles: *all',
  ])('beside %s', (text) => {
    const said = refusal('bob.yaml', `${text}\ntoken_env: ${TOKEN}`)
    expect(said).toMatch(/revoke it at Anthropic/)
    expect(said).toContain('IGOR_SEAT_BOB')
    expect(said).not.toContain(TOKEN)
  })
})

describe('a token pasted after token_env in a file that is no mapping of keys', () => {
  it.each([
    `token_env: IGOR_SEAT_BOB: ${TOKEN}`, `token_env = ${TOKEN}`, `token_env=${TOKEN}`, `token_env: 'bob's ${TOKEN}'`,
    `token_env: !!str ${TOKEN}\nroles: [`, `token_env: # mine\n  ${TOKEN}\nroles: [`, `token_env:\n- ${TOKEN}\nroles: [`,
  ])('is to be revoked too: %j', (text) => {
    for (const name of ['bob.yaml', 'Bob_1.yaml']) {
      const said = refusal(name, text)
      expect(said).toMatch(/revoke it at Anthropic/)
      expect(said).not.toContain(TOKEN)
    }
  })

  it('is not suspected of a file that holds none', () => {
    expect(refusal('bob.yaml', 'roles: [generalist\ntoken_env: IGOR_SEAT_BOB')).not.toMatch(/revoke/)
  })
})

describe('a token pasted as token_env in a badly named file', () => {
  it('is to be revoked too', () => {
    const said = refusal('Bob Smith.yaml', `roles: []\ntoken_env: ${TOKEN}`)
    expect(said).toMatch(/a seat's id is lowercase.*revoke it at Anthropic\.$/)
    expect(said).not.toContain(TOKEN)
  })
})

describe('what a seat file mentions is not what it holds', () => {
  it.each([`encrypted_token: ${CIPHER} # replaces sk-ant-oat01-x9`, `# encrypted_token is my sk-ant- token, encrypted\nencrypted_token: ${CIPHER}`])(
    'reads ciphertext beside a comment on a token: %s',
    (text) => expect(seat('bob.yaml', `roles: []\n${text}`).encryptedToken).toBe(CIPHER),
  )

  it('takes only its own seat out where a token sits beside the ciphertext', () => {
    expect(refusal('bob.yaml', `{roles: [], encrypted_token: ${CIPHER}, token_env: ${TOKEN}}`)).toMatch(/names both encrypted_token and token_env/)
  })
})

describe('a token that YAML folds into the value of the key above it', () => {
  it.each([
    `owner: adam\n  encrypted_token:${TOKEN}\nroles: []\ntoken_env: IGOR_SEAT_BOB`, `{owner: adam encrypted_token:${TOKEN}, roles: []}`,
  ])('fails the configuration as any plain token does: %j', (text) => {
    expect(() => read('bob.yaml', text)).toThrow(/encrypted_token is not an age ciphertext\..*revoke it/)
  })
})

describe('a plain token in a seat file whose keys are not at its top', () => {
  it.each([
    `bob:\n  roles: []\n  encrypted_token: ${TOKEN}`, `roles: []\nseat: {encrypted_token: ${TOKEN}}`,
  ])('fails the configuration too: %j', (text) => {
    expect(() => read('bob.yaml', text)).toThrow(/encrypted_token is not an age ciphertext\..*revoke it/)
  })
})

describe('a file that names a variable', () => {
  it('loads though a comment holds a token under `encrypted_token`', () => {
    expect(seat('bob.yaml', bob(`# not encrypted_token: ${TOKEN}`)).tokenEnv).toBe('IGOR_SEAT_BOB')
  })
})

describe('the seats of a lore checkout', () => {
  it('fails on a plain token, which no other fault in seats/ does', () => {
    const dir = lore({ 'bob.yaml': `roles: []\nencrypted_token: ${TOKEN}`, 'eve.yaml': 'nothing: here' })
    expect(() => readSeatFiles(dir, ROLES, 'org')).toThrow(SeatFileError)
  })

  // @scenario seat-budget: The public key is not a seat
  it('reads every *.yaml file under seats/, in filename order, and nothing else', () => {
    const dir = lore({
      'recipient.txt': 'age1abc', 'notes.yml': 'x', 'fleet.yaml': 'roles: []\ntoken_env: IGOR_SEAT_FLEET',
      'bob.yaml': bob(''), 'Bad.yaml': bob(''), 'eve.yaml': 'nothing: here',
    })
    const found = readSeatFiles(dir, ROLES, 'org')
    expect(found.seats.map((s) => s.id)).toEqual(['bob', 'fleet'])
    expect(found.faults.map((f) => f.file)).toEqual(['seats/Bad.yaml', 'seats/eve.yaml'])
  })

  it('finds none where there is no seats/', () => {
    expect(readSeatFiles(tempDir('igor-seats-'), ROLES, 'org')).toEqual({ seats: [], faults: [] })
  })

  it('takes out only the seat whose file cannot be read', () => {
    const dir = lore({ 'bob.yaml': bob('') })
    mkdirSync(join(dir, 'seats', 'eve.yaml'))
    mkdirSync(join(dir, 'seats', 'Eve.d.yaml'))
    const found = readSeatFiles(dir, ROLES, 'org')
    expect(found.seats.map((s) => s.id)).toEqual(['bob'])
    expect(found.faults.map((f) => [f.id, f.refusal])).toEqual([
      [undefined, expect.stringContaining("a seat's id is")],
      ['eve', expect.stringMatching(/^seats\/eve\.yaml could not be read: /)],
    ])
  })
})

describe("a seat's token travels as ciphertext", () => {
  const pair = async () => {
    const identity = await generateX25519Identity()
    return { identity, recipient: await recipientOf(identity) }
  }

  // @scenario seat-budget: Ciphertext is decrypted
  it('gives back the token, from one line a seat file takes', async () => {
    const { identity, recipient } = await pair()
    const cipher = await encryptSeatToken('bob', `${TOKEN}:with:colons`, `${recipient}\n`)
    expect(cipher).toMatch(/^[A-Za-z0-9+/=]+$/)
    expect(seat('bob.yaml', `roles: []\nencrypted_token: ${cipher}`).encryptedToken).toBe(cipher)
    expect(await decryptSeatToken('bob', cipher, [identity])).toBe(`${TOKEN}:with:colons`)
  })

  it('tries every identity it is given', async () => {
    const [old, now] = [await pair(), await pair()]
    const cipher = await encryptSeatToken('bob', TOKEN, now.recipient)
    expect(await decryptSeatToken('bob', cipher, [old.identity, now.identity])).toBe(TOKEN)
  })

  it('tells another key, damage, another seat, no seat and an empty token apart, and repeats no plaintext', async () => {
    const { identity, recipient } = await pair()
    const other = await pair()
    const age = async (text: string) => {
      const { Encrypter } = await import('age-encryption')
      const e = new Encrypter()
      e.addRecipient(recipient)
      return Buffer.from(await e.encrypt(text)).toString('base64')
    }
    const good = await encryptSeatToken('bob', TOKEN, recipient)
    const cases: [string, string, string][] = [
      ['key', await encryptSeatToken('bob', TOKEN, other.recipient), ''],
      ['cipher', good.slice(0, -12), ''],
      ['cipher', CIPHER, ''],
      ['cipher', await age('bob:'), ''],
      ['seat', await age(`eve:${TOKEN}`), 'eve'],
      ['unnamed', await age(TOKEN), ''],
      ['unnamed', await age(`${TOKEN}:x`), ''],
      ['unnamed', await age(':x'), ''],
    ]
    for (const [kind, cipher, found] of cases) {
      const error: unknown = await decryptSeatToken('bob', cipher, [identity]).catch((e: unknown) => e)
      expect(error).toMatchObject({ kind, found: found === '' ? undefined : found })
      expect(String(error)).not.toContain('sk-ant')
    }
  })

  it('reads the identities of an age-keygen file, whatever its line ends', async () => {
    const { identity } = await pair()
    expect(await identitiesIn(`# created: 2026\r\n# public key: age1x\r\n${identity}\r\n`)).toEqual([identity])
    await expect(identitiesIn('nothing here')).rejects.toThrow('it holds no age identity')
  })

  it('never repeats a damaged identity, and still uses a good one beside it', async () => {
    const { identity } = await pair()
    const damaged = identity.slice(0, -3)
    expect(await identitiesIn(`${damaged}\n${identity}`)).toEqual([identity])
    const error: unknown = await identitiesIn(damaged).catch((e: unknown) => e)
    expect(String(error)).toBe('Error: the age identity in it is damaged')
    const used: unknown = await decryptSeatToken('bob', CIPHER, [damaged]).catch((e: unknown) => e)
    expect(String(used)).not.toContain(damaged.slice(16, 30))
  })

  it('shows none of a ciphertext in the reason it does not decrypt', async () => {
    const { identity } = await pair()
    const cipher = Buffer.from('age-encryption.org/v1 @everyone\n').toString('base64')
    const error: unknown = await decryptSeatToken('bob', cipher, [identity]).catch((e: unknown) => e)
    expect(error).toMatchObject({ kind: 'cipher' })
    expect(String(error)).not.toContain('@everyone')
  })
})

it.each([
  ['adam', true], ['a-b', true], ['A1', true], ['olivia_acme', true], ['a-b_acme', true], ['a', true], ['1a', true],
  ['foo-', true], ['x--', true], ['john--doe', true], ['a-_acme', true], ['a_b-', true],
  ['', false], ['-', false], ['-a', false], ['_a', false], ['a_', false], ['a__b', false], ['a_-b', false], ['a-_b_', false], ['a-_b_-c', false],
  ['a b', false], ['@a', false], ['a/b', false], ['a_b\n', false], ['a\n@b', false], ['*a*', false], ['<b>a</b>', false], ['[a](b)', false],
])(
  'says whether %j has the form of a login',
  (login, is) => expect(isLogin(login)).toBe(is),
)
