import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Decrypter, Encrypter, identityToRecipient } from 'age-encryption'
import { isMap, isScalar, parseDocument, visit, type Document } from 'yaml'
import { keyCheck } from './keys.js'
import { printable } from './printable.js'

/**
 * Reads seat files, `seats/<id>.yaml` in the lore repository, one per seat. Encrypts and decrypts
 * the token that a lent seat's file carries.
 *
 * A person can paste a token anywhere in a seat file, so the error that refuses a file passes what
 * it quotes through `printable`.
 */

export const SEATS_DIR = 'seats'

/** The public key lent tokens are encrypted to, as a path in the lore repository. */
export const RECIPIENT_PATH = `${SEATS_DIR}/recipient.txt`

/** A plain token in a seat file's `encrypted_token`. It is committed to git, so it fails the whole configuration. */
export class SeatFileError extends Error {}

const SEAT_ID = /^[a-z0-9][a-z0-9-]*$/

export const isSeatId = (id: string): boolean => SEAT_ID.test(id)

/**
 * Whether `owner` has the form Igor accepts for a GitHub login. Some older logins end in a hyphen or hold
 * two in a row, as `foo-` and `john--doe` do. The login of a managed enterprise account has an underscore,
 * as in `olivia_acme`. A letter or digit must follow each underscore, or Markdown could turn part of a
 * mention into emphasis, as in `@bob-_x_`. Keep this pattern the same as the one in
 * `templates/seat-notice.yml`, which mentions the owner in a comment. This does not check that the login
 * exists.
 */
export const isLogin = (owner: string): boolean => /^[A-Za-z0-9](_?[A-Za-z0-9]|-)*$/.test(owner)

export const isReserve = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1

/** The one variable a seat file's `token_env` may name. No two seat ids give the same name. */
export const tokenVariable = (id: string): string => `IGOR_SEAT_${id.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`

/** A well-formed seat file. It holds exactly one of `tokenEnv` and `encryptedToken`. */
export interface SeatFile {
  id: string
  /** The person whose subscription it is, as the file gives it. Only `igor budget` and `igor doctor` show it. */
  owner?: string
  /** The fraction, from 0 to 1, of each usage window that Igors leave unspent at the window's start.
   *  The part they leave shrinks steadily to nothing by the window's reset. */
  reserve: number
  /** The roles that may draw on the seat. */
  roles: string[]
  /** The names it lists that no role has, where there are any. */
  unknownRoles?: string[]
  /** The environment variable that holds the token. */
  tokenEnv?: string
  /** The token, as `encryptSeatToken` encrypts it. */
  encryptedToken?: string
}

/** A malformed seat file. No role draws on its seat, and the configuration still loads. */
export interface SeatFault {
  /** The file's path in the lore repository, such as `seats/bob.yaml`. */
  file: string
  /** The seat's id. Absent where the filename is not a seat id, so the file names no seat. */
  id?: string
  /** The roles it lists. Absent where its `roles` is itself at fault or the filename is not a
   *  seat id, since the file may then be meant for any role. */
  roles?: string[]
  /** The names it lists that no role has, where there are any. */
  unknownRoles?: string[]
  /** What is wrong, naming the key or value at fault. Only an operator is shown
   *  it, never a public issue: it can quote what the file holds. */
  refusal: string
}

export interface SeatFiles {
  seats: SeatFile[]
  faults: SeatFault[]
}

const SEAT_KEYS = ['owner', 'reserve', 'roles', 'encrypted_token', 'token_env']

const TOKEN_KEYS = (id: string): string =>
  `encrypted_token, the token encrypted to ${RECIPIENT_PATH}, or token_env: ${tokenVariable(id)}, a variable in the server's environment.`

/** How every age ciphertext begins once base64-encoded: `age-encryption.org/v1`. */
const CIPHERTEXT = 'YWdlLWVuY3J5cHRpb24ub3JnL3Yx'

const refuseUnknownKeys = keyCheck(Error)

/**
 * What a file's `roles` says: the roles the seat serves, and any other names. Undefined where it is
 * not a list of names, or lists the org base.
 */
function rolesOf(listed: unknown, roles: readonly string[], base: string): Pick<SeatFile, 'roles' | 'unknownRoles'> | undefined {
  if (!Array.isArray(listed) || listed.some((r) => typeof r !== 'string' || r === base)) return undefined
  const unknown = (listed as string[]).filter((r) => !roles.includes(r))
  return {
    roles: (listed as string[]).filter((r) => roles.includes(r)),
    ...(unknown.length === 0 ? {} : { unknownRoles: unknown }),
  }
}

/** A line for each name a seat file lists that no role has. Only an operator is shown them. */
export const unknownRoleLines = ({ id, unknownRoles = [] }: { id?: string; unknownRoles?: string[] | undefined }): string[] =>
  unknownRoles.map((name) =>
    printable(`${SEATS_DIR}/${id}.yaml lists role "${name}", which has no file under roles/, so the seat serves no role by that name.`),
  )

/** A plain token as the value of `encrypted_token`, on the key's line or the next. */
const PLAIN_ENCRYPTED_TOKEN = /encrypted_token["']?\s*:?\s*(?:[>|][-+\d]*\s+)?["']?sk-ant-/

/**
 * A file's keys and values in order, a line each, which leaves out the comments. So a key and its
 * value are found together at any depth. So is a pair with no space after its colon, which YAML takes
 * as one string, and may join to the value on the line above.
 */
function scalarsOf(doc: Document.Parsed): string {
  const found: string[] = []
  visit(doc, { Scalar: (_, { value }) => void found.push(String(value)) })
  return found.join('\n')
}

/** Whether a `token_env` value could not be a variable's name, and might be a pasted token. */
const maybeToken = (variable: unknown): boolean =>
  variable !== undefined &&
  variable !== null &&
  variable !== '' &&
  (typeof variable === 'object' || !/^[A-Za-z0-9_]+$/.test(String(variable)))

const NOT_A_NAME =
  "token_env does not hold a variable's name. If it holds a token, that token is now in this repository's " +
  'history: revoke it at Anthropic.'
/** For a file refused with a token pasted anywhere but `token_env` or `encrypted_token`. */
const HOLDS_A_TOKEN = "if the file holds a token, that token is now in this repository's history: revoke it at Anthropic."

const mustBe = (id: string): string => `The token variable of seat "${id}" must be ${tokenVariable(id)}.`

/**
 * Reads one seat file. `name` is its filename and `roles` are the roles a seat may serve. `base` is
 * the role file every other role inherits from, which is not among them.
 *
 * Throws only for a plain token in `encrypted_token`. That is checked first, so that no other
 * fault in the file keeps its holder from being told to revoke the token.
 */
export function parseSeatFile(
  name: string,
  text: string,
  roles: readonly string[],
  base: string,
): SeatFile | SeatFault {
  const file = printable(`${SEATS_DIR}/${name}`)
  const id = name.replace(/\.yaml$/, '')
  const named = isSeatId(id)
  // Not `silent`, which drops the error on a second document and reads the first alone. The
  // parser's own messages quote the lines around a fault, so none is passed on.
  const doc = parseDocument(text, { logLevel: 'error' })
  const broken = doc.errors[0]
  const top = broken === undefined && isMap(doc.contents) ? doc.contents : undefined
  const cipher: unknown = top?.get('encrypted_token')
  if (
    (cipher === undefined && PLAIN_ENCRYPTED_TOKEN.test(broken === undefined ? scalarsOf(doc) : text)) ||
    (cipher !== undefined && cipher !== null && cipher !== '' && !(typeof cipher === 'string' && cipher.startsWith(CIPHERTEXT)))
  ) {
    throw new SeatFileError(
      `${file}: encrypted_token is not an age ciphertext. If it is a token, it is now in this repository's history: ` +
        `revoke it at Anthropic, then run \`igor seat add ${named ? id : '<id>'}\` with a new one.`,
    )
  }
  // Every refusal below also says to revoke a token pasted in the file. Without
  // that, a holder could delete the line it is on and never learn that git history holds the token.
  const pasted =
    top !== undefined && maybeToken(top.get('token_env'))
      ? NOT_A_NAME
      : (top === undefined ? text : scalarsOf(doc)).includes('sk-ant-')
        ? HOLDS_A_TOKEN
        : undefined
  const refused = (reason: string): string => {
    const said = printable(reason)
    return pasted !== undefined && !said.includes(pasted)
      ? [`${said.replace(/\.$/, '')}. Also, ${pasted}`, ...(named ? [mustBe(id)] : [])].join(' ')
      : said
  }
  if (!named) {
    return { file, refusal: refused(`${file}: a seat's id is lowercase letters, digits and hyphens, starting with a letter or digit`) }
  }
  let served: ReturnType<typeof rolesOf>
  try {
    if (broken !== undefined) {
      const line = broken.linePos?.[0].line
      throw new Error(`${file} is not valid YAML${line === undefined ? '' : `: see line ${line}`}`)
    }
    if (top === undefined) throw new Error(`${file} must be a mapping of the keys ${SEAT_KEYS.join(', ')}`)
    let data: Record<string, unknown>
    try {
      data = doc.toJS() as Record<string, unknown>
    } catch {
      throw new Error(`${file} is not valid YAML`)
    }
    served = rolesOf(data['roles'], roles, base)
    // As the file spells it: YAML reads the login 007 as the number 7.
    const owner = top.get('owner', true)
    if (isScalar(owner)) data['owner'] = owner.source
    return seatFrom(id, file, data, roles, base)
  } catch (error) {
    return { file, id, ...served, refusal: refused((error as Error).message) }
  }
}

function seatFrom(
  id: string,
  file: string,
  data: Record<string, unknown>,
  roles: readonly string[],
  base: string,
): SeatFile {
  if ('id' in data) {
    throw new Error(`${file}: the filename is the seat's id, so a seat file does not declare \`id\``)
  }
  for (const key of ['token_command', 'token_file']) {
    if (key in data) throw new Error(`${file} names \`${key}\`. A seat file names its token only with ${TOKEN_KEYS(id)}`)
  }
  refuseUnknownKeys(data, SEAT_KEYS, file, 'a seat file key')

  const owner = data['owner']
  if ('owner' in data && (typeof owner !== 'string' || owner === '')) {
    throw new Error(`${file}: \`owner\` must be the GitHub login of the seat's holder, or left out`)
  }

  const reserve = data['reserve'] === undefined ? 0 : data['reserve']
  if (!isReserve(reserve)) {
    const given = Array.isArray(reserve)
      ? 'a list'
      : typeof reserve === 'object' && reserve !== null
        ? 'a mapping'
        : typeof reserve === 'string'
          ? JSON.stringify(reserve)
          : String(reserve)
    throw new Error(
      `${file}: \`reserve\` is ${given}. It must be a number ` +
        `from 0 to 1: how much of each usage window Igors try to leave for the seat's holder`,
    )
  }

  const listed = data['roles']
  if (listed === undefined || listed === null) {
    throw new Error(`${file}: \`roles\` is required: the list of roles this seat serves, which may be empty`)
  }
  if (!Array.isArray(listed) || listed.some((r) => typeof r !== 'string')) {
    throw new Error(`${file}: \`roles\` must be a list of role names`)
  }
  const served = rolesOf(listed, roles, base)
  if (served === undefined) {
    const names = roles.map(printable).join(', ') || '(none)'
    throw new Error(`${file} lists "${base}", the org base, which is not a role a seat serves. Roles: ${names}`)
  }

  return {
    id,
    ...(typeof owner === 'string' ? { owner } : {}),
    reserve,
    ...served,
    ...tokenFrom(id, file, data),
  }
}

function tokenFrom(id: string, file: string, data: Record<string, unknown>): Pick<SeatFile, 'tokenEnv' | 'encryptedToken'> {
  const cipher = data['encrypted_token']
  const variable = data['token_env']
  if ('encrypted_token' in data && 'token_env' in data) {
    throw new Error(`${file} names both encrypted_token and token_env. Keep one.`)
  }
  if (typeof cipher === 'string' && cipher !== '') return { encryptedToken: cipher }
  if (variable === undefined || variable === null || variable === '') {
    throw new Error(`${file} names no token. A seat file names its token with ${TOKEN_KEYS(id)}`)
  }
  const wanted = tokenVariable(id)
  if (variable === wanted) return { tokenEnv: wanted }
  if (maybeToken(variable)) throw new Error(`${file}: ${NOT_A_NAME} ${mustBe(id)}`)
  throw new Error(`${file} names token_env: ${String(variable)}. ${mustBe(id)}`)
}

export const isFault = (parsed: SeatFile | SeatFault): parsed is SeatFault => 'refusal' in parsed

/**
 * Reads every `*.yaml` file under `seats/` in the lore checkout at `dir`, in filename order. Where
 * there is no `seats/` directory, it returns no seats. `roles` and `base` are as for `parseSeatFile`, and so is what it
 * throws for. It decrypts nothing and reads no key.
 */
export function readSeatFiles(dir: string, roles: readonly string[], base: string): SeatFiles {
  const found: SeatFiles = { seats: [], faults: [] }
  const seatsDir = join(dir, SEATS_DIR)
  if (!existsSync(seatsDir)) return found
  for (const name of readdirSync(seatsDir).filter((f) => f.endsWith('.yaml')).sort()) {
    let parsed: SeatFile | SeatFault
    try {
      parsed = parseSeatFile(name, readFileSync(join(seatsDir, name), 'utf8'), roles, base)
    } catch (error) {
      if (error instanceof SeatFileError) throw error
      // A name the parser refuses is refused whether or not the file can be read.
      parsed = parseSeatFile(name, '', roles, base)
      if (isFault(parsed) && parsed.id !== undefined) {
        parsed = { ...parsed, refusal: `${SEATS_DIR}/${name} could not be read: ${(error as Error).message}` }
      }
    }
    if (isFault(parsed)) found.faults.push(parsed)
    else found.seats.push(parsed)
  }
  return found
}

/**
 * Encrypts a seat's token to the public key in `seats/recipient.txt`, as the one line a seat
 * file's `encrypted_token` holds.
 *
 * The seat's id goes in with the token. Without it, anyone could copy the ciphertext into a seat
 * file of their own, with roles and a reserve the lender never chose, and Igor would spend it.
 */
export async function encryptSeatToken(id: string, token: string, recipient: string): Promise<string> {
  const age = new Encrypter()
  age.addRecipient(recipient.trim())
  return Buffer.from(await age.encrypt(`${id}:${token}`)).toString('base64')
}

/** Why a seat's ciphertext gave no token. The error's messages hold nothing of the decrypted text but a seat id. */
export class SeatDecryptError extends Error {
  constructor(
    /**
     * - `key`: it was encrypted to another key.
     * - `cipher`: it could not be decrypted for another reason, or the token in it is empty.
     * - `seat`: the plaintext names `found`, another seat.
     * - `unnamed`: the plaintext names no seat.
     */
    readonly kind: 'key' | 'cipher' | 'seat' | 'unnamed',
    message: string,
    readonly found?: string,
  ) {
    super(message)
  }
}

/** Decrypts seat `id`'s `encrypted_token` with any of these age identities, and returns the token alone. */
export async function decryptSeatToken(id: string, ciphertext: string, identities: readonly string[]): Promise<string> {
  const age = new Decrypter()
  let plaintext: string
  try {
    for (const identity of identities) age.addIdentity(identity)
    plaintext = await age.decrypt(Buffer.from(ciphertext, 'base64'), 'text')
  } catch (error) {
    const said = (error as Error).message
    if (said.startsWith('no identity matched')) throw new SeatDecryptError('key', 'it was encrypted to another key')
    // The library's messages can quote the ciphertext's first line, or a damaged identity whole.
    throw new SeatDecryptError('cipher', 'it is damaged, or is not in the form `igor seat add` writes')
  }
  const colon = plaintext.indexOf(':')
  const found = colon === -1 ? '' : plaintext.slice(0, colon)
  if (found === id) {
    if (plaintext.length === colon + 1) throw new SeatDecryptError('cipher', 'the token in it is empty')
    return plaintext.slice(colon + 1)
  }
  // Anyone can encrypt any text to the public key, so only text in a seat id's form is passed on.
  if (isSeatId(found)) throw new SeatDecryptError('seat', 'its plaintext names another seat', found)
  throw new SeatDecryptError('unnamed', 'its plaintext is not a seat id, a colon and a token')
}

/** The public key of an age identity, which `seats/recipient.txt` holds. Where the identity is damaged, the error thrown repeats no part of it. */
export async function recipientOf(identity: string): Promise<string> {
  try {
    return await identityToRecipient(identity)
  } catch {
    throw new Error('the age identity is damaged')
  }
}

/**
 * The age identities a key file holds, without the comments `age-keygen` writes beside them. Throws
 * where it holds none that is whole, saying what is wrong and repeating none of the file.
 */
export async function identitiesIn(keyFile: string): Promise<string[]> {
  const lines = keyFile.split('\n').map((line) => line.trim()).filter((line) => line.startsWith('AGE-SECRET-KEY-1'))
  if (lines.length === 0) throw new Error('it holds no age identity')
  const whole = await Promise.all(lines.map((line) => recipientOf(line).then(() => [line], () => [])))
  if (whole.flat().length === 0) throw new Error('the age identity in it is damaged')
  return whole.flat()
}
