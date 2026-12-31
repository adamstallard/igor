import { readFile } from 'node:fs/promises'
import { decryptSeatToken, identitiesIn, RECIPIENT_PATH, SeatDecryptError, tokenVariable, type SeatFile } from './seat-file.js'

/**
 * The tokens of lent seats: the key that decrypts them, and what to say where one does not
 * decrypt. Nothing here writes a token anywhere.
 */

/** The key `seatKey` names, or why there is none to use. */
export type SeatKey =
  | { path: string; identities: readonly string[] }
  /** The key file could not be read, or was read and holds no usable identity (`unusable`). */
  | { path: string; unreadable: string; unusable: boolean }
  /** `igor.config.yaml` names no `seatKey`. */
  | 'none'

/** Reads the key file at `path`. It never throws: a key nobody can read makes seats unusable, not Igor. */
export async function readSeatKey(path: string | undefined): Promise<SeatKey> {
  if (path === undefined) return 'none'
  let unusable = false
  try {
    const text = await readFile(path, 'utf8')
    unusable = true
    return { path, identities: await identitiesIn(text) }
  } catch (error) {
    return { path, unreadable: (error as Error).message, unusable }
  }
}

/** Why a lent seat has no token, in the two forms it is told. */
export interface TokenFault {
  /** What `igor budget` and Igor's own output print after `seat "<id>"`. */
  line: string
  /** The report of the seat's condition. A handoff quotes it where anyone may read, so it names
   *  no owner. */
  report: string
}

/** Decrypts a lent seat's token with the key, or says why it cannot. */
export async function openSeat(seat: SeatFile, key: SeatKey): Promise<{ token: string } | { fault: TokenFault }> {
  const { id } = seat
  if (key === 'none') return aboutKey(id, 'carries an encrypted token, and igor.config.yaml names no seatKey to decrypt it with.')
  if ('unreadable' in key) {
    return aboutKey(
      id,
      `carries an encrypted token, and the key at ${key.path} could not be read: ${key.unreadable}. ` +
        'Once the file can be read, restart the Igor.',
    )
  }
  try {
    return { token: await decryptSeatToken(id, seat.encryptedToken ?? '', key.identities) }
  } catch (error) {
    if (!(error instanceof SeatDecryptError)) throw error
    const cure =
      seat.owner === undefined
        ? `Its seat file names no owner: the operator re-lends it with \`igor seat add ${id}\` or removes the file.`
        : `Its lender re-lends it with \`igor seat add ${id}\`; \`igor budget\` names the lender.`
    const report = `seat "${id}" carries a token this Igor cannot decrypt, so no role draws on it. ${cure}`
    switch (error.kind) {
      case 'key': {
        const line =
          `carries a token encrypted to a different key from the one at ${key.path}. ` +
          `Its holder re-encrypts it to ${RECIPIENT_PATH} with \`igor seat add ${id}\`.`
        return { fault: { line, report } }
      }
      case 'cipher':
        return { fault: { line: `carries an encrypted token that could not be decrypted: ${error.message}`, report } }
      case 'seat': {
        const line =
          `carries a token encrypted for seat \`${error.found ?? ''}\`, not for this seat. ` +
          `Its holder encrypts a token for this seat with \`igor seat add ${id}\`.`
        return { fault: { line, report: `${report} It ${line}` } }
      }
      case 'unnamed': {
        const line = `carries an encrypted token with no seat id before it. Its holder re-encrypts it with \`igor seat add ${id}\`.`
        return { fault: { line, report: `${report} It ${line}` } }
      }
    }
  }
}

/** A fault of the server's key rather than of the seat's file, whose report names the key. */
const aboutKey = (id: string, line: string): { fault: TokenFault } => ({ fault: { line, report: `seat "${id}" ${line}` } })

/** The variable `igor run` takes the token it spends from. */
export const RUN_TOKEN = 'IGOR_RUN_TOKEN'

const RUN_SEAT = '_run-'

/** The id of the seat `igor run` spends: one for each token, holding only its hash. No seat file can have such an id. */
export const runSeatId = (hash: string): string => `${RUN_SEAT}${hash}`

/** The variable that holds a seat's token where its file or `igor run` takes it from one. */
export const variableOf = (seat: string): string => (seat.startsWith(RUN_SEAT) ? RUN_TOKEN : tokenVariable(seat))
