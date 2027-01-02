import { readAllSeats, usableSeats, type OrgBudget, type Seat, type SeatUsage, type SpendRecord } from './budget.js'
import { readSeats, type Config } from './config.js'
import { conditionOf, decryptKey, fileKey, FILENAME_KEY, isReadCleared, scopeOf } from './conditions.js'
import type { ConditionSettings } from './conditions.js'
import type { SeatFault, SeatFile } from './seat-file.js'
import { openSeat, readSeatKey, type SeatKey, type TokenFault } from './seat-token.js'

/**
 * A *lore read*: one reading of the seat files in the lore checkout, which decrypts each lent
 * seat's token, holds it in memory, and opens and clears the seats' read-cleared conditions.
 */

/** What a read found of the thing one read-cleared condition watches. */
export type Finding =
  /** The read failed. `report` becomes the condition's report. */
  | { failed: true; report: string }
  /** The read passed, or is another that the condition's rule says clears it. */
  | { failed: false }

export interface ReadClearedDeps {
  rows: () => Promise<readonly SpendRecord[]>
  append: (row: Record<string, unknown>, message: string) => Promise<unknown>
  settings: ConditionSettings
  role: string
  now: () => number
}

/** This process's failing reads in a row for one condition, up to its last read. */
interface Failing {
  reads: number
  /** When the first of them was made. */
  since: number
  /** How many rows in the log had cleared the condition before `since`. Absent until the log has been read. */
  clears?: number
}

/**
 * Opens and clears read-cleared conditions, appending a row only where a read changes one.
 *
 * Another process may clear a condition while this one's reads still fail: it may hold another
 * key, or a newer commit. This one then leaves the condition clear until a read of its own
 * passes. Otherwise the two would open and clear it in turn, a row at a time, for ever.
 *
 * `before` is the log as it stood before the read, or absent where the log could not be read then.
 * Where another process has opened or cleared a condition since `before`, this read may have seen
 * older files than that process did, so a failing read does not reopen what was cleared since, and
 * a passing one does not clear what was opened since.
 */
export function readCleared(deps: ReadClearedDeps) {
  const failing = new Map<string, Failing>()
  /**
   * `count` is how many failing reads in a row open a condition, fixed by the rule that uses it.
   * `rest` says what the read found of a condition that `findings` does not name, where it found
   * anything.
   */
  return async (
    before: readonly SpendRecord[] | undefined,
    findings: ReadonlyMap<string, Finding>,
    count = 1,
    rest: (key: string) => Finding | undefined = () => undefined,
  ): Promise<void> => {
    const found = (key: string): Finding | undefined => findings.get(key) ?? rest(key)
    // A read of the seat files counts even where the log cannot be read, so it is remembered first.
    for (const key of new Set([...findings.keys(), ...failing.keys()])) {
      const finding = found(key)
      if (finding === undefined) continue
      if (!finding.failed) {
        failing.delete(key)
        continue
      }
      const was = failing.get(key) ?? { reads: 0, since: deps.now() }
      // Where the log could not be read at the first failing read, the times on its rows say which
      // came before that read.
      const clears = was.clears ?? before?.filter((row) => changes(row, key, false) && (was.reads === 0 || Date.parse(row.at) < was.since)).length
      failing.set(key, { ...was, reads: was.reads + 1, ...(clears === undefined ? {} : { clears }) })
    }
    if (before === undefined) return
    const rows = await deps.rows()
    const logs = (key: string, met: boolean): number => rows.filter((row) => changes(row, key, met)).length
    const due: { key: string; report?: string }[] = []
    const logged = rows.flatMap((row) => (row.kind === 'check' && row.key !== undefined && isReadCleared(row.key) ? [row.key] : []))
    for (const key of new Set([...findings.keys(), ...logged])) {
      const finding = found(key)
      if (finding === undefined) continue
      const open = conditionOf(rows, key, deps.settings, deps.now()) !== undefined
      if (!finding.failed) {
        if (open && logs(key, true) === before.filter((row) => changes(row, key, true)).length) due.push({ key })
        continue
      }
      const mine = failing.get(key)!
      if (!open && mine.reads >= count && logs(key, false) === mine.clears) due.push({ key, report: finding.report })
    }
    // One row that cannot be written keeps back no other. A row skipped here waits for the next
    // lore read, and `igor serve` makes one only at its start.
    const unwritten: unknown[] = []
    for (const { key, report } of due) {
      const row = { kind: 'check', key, role: deps.role, met: report !== undefined, ...(report === undefined ? {} : { report }) }
      try {
        await deps.append(row, `${key} is ${report === undefined ? 'clear' : 'open'}`)
      } catch (error) {
        unwritten.push(error)
      }
    }
    if (unwritten.length > 0) throw unwritten[0]
  }
}

/** Whether a row opened (`met`) or cleared the condition `key`. */
const changes = (row: SpendRecord, key: string, met: boolean): boolean => row.kind === 'check' && row.key === key && row.met === met

/** The seats of one process, as its last lore read left them. */
export interface SeatReader {
  budget: () => OrgBudget
  /** One lore read of every seat file. It throws where the configuration must not be used. */
  read: () => Promise<void>
  /**
   * Reads and decrypts one lent seat's file again, outside a lore read, and says whether that gave
   * a token. It touches no condition.
   */
  again: (id: string) => Promise<boolean>
}

export function seatReader(
  config: Config,
  /** Whether each worker runs as a user of its own, who cannot read the seat key. */
  workerUsers: boolean,
  conditions: ReadClearedDeps,
  warn: (line: string) => void,
): SeatReader {
  const settle = readCleared(conditions)
  const tokens = new Map<string, string | TokenFault>()
  let key: SeatKey | undefined
  let budget: OrgBudget = { seats: [], faults: [] }

  const load = (): OrgBudget => usableSeats(readSeats(config.destination), workerUsers)
  const open = async (seat: SeatFile): Promise<void> => {
    key ??= await readSeatKey(config.seatKey)
    const opened = await openSeat(seat, key)
    tokens.set(seat.id, 'token' in opened ? opened.token : opened.fault)
  }
  const withToken = (seat: Seat): Seat =>
    seat.encryptedToken === undefined
      ? seat
      : {
          ...seat,
          held: () => {
            const token = tokens.get(seat.id)
            if (typeof token === 'string') return token
            throw new Error(token?.line ?? 'carries an encrypted token, and nothing has decrypted it')
          },
        }

  return {
    budget: () => budget,
    read: async () => {
      const unrecorded = (error: unknown): void =>
        warn(`could not record the seat files' conditions: ${error instanceof Error ? error.message : String(error)}`)
      const before = await conditions.rows().catch((error: unknown) => void unrecorded(error))
      const read = load()
      tokens.clear()
      for (const seat of read.seats) if (seat.encryptedToken !== undefined) await open(seat)
      budget = { ...read, seats: read.seats.map(withToken) }
      try {
        await settle(before, findingsOf(read, tokens), 1, removed(read))
      } catch (error) {
        unrecorded(error)
      }
    },
    again: async (id) => {
      let seat: Seat | undefined
      try {
        seat = load().seats.find((s) => s.id === id && s.encryptedToken !== undefined)
      } catch (error) {
        warn(`seat "${id}" could not be read again: ${error instanceof Error ? error.message : String(error)}`)
      }
      if (seat === undefined) return false
      await open(seat)
      return typeof tokens.get(id) === 'string'
    },
  }
}

const passed: Finding = { failed: false }

/** What a lore read says of each read-cleared condition about the seat files that are there. */
function findingsOf(read: OrgBudget, tokens: ReadonlyMap<string, string | TokenFault>): Map<string, Finding> {
  const found = new Map<string, Finding>()
  for (const fault of read.faults) {
    if (fault.id !== undefined) found.set(fileKey(fault.id), { failed: true, report: malformed(fault) })
  }
  const unnamed = read.faults.find((f) => f.id === undefined)
  found.set(FILENAME_KEY, unnamed === undefined ? passed : { failed: true, report: malformed(unnamed) })
  for (const seat of read.seats) {
    found.set(fileKey(seat.id), passed)
    const token = tokens.get(seat.id)
    // A seat whose file now names a variable has nothing left to decrypt.
    found.set(decryptKey(seat.id), token === undefined || typeof token === 'string' ? passed : { failed: true, report: token.report })
  }
  for (const seat of read.unused ?? []) found.set(fileKey(seat.id), passed)
  return found
}

/** Clears the conditions of a seat whose file is gone, which no later read could find good. */
function removed(read: OrgBudget): (key: string) => Finding | undefined {
  const present = new Set([...read.seats, ...(read.unused ?? []), ...read.faults].map((s) => s.id))
  return (key) => {
    const scope = scopeOf(key)
    return scope?.kind === 'seat' && !present.has(scope.name) ? passed : undefined
  }
}

/** A malformed file's condition report. It quotes nothing from the file, since a handoff may repeat it in public. */
const malformed = (fault: SeatFault): string =>
  fault.id === undefined
    ? 'A file under seats/ has a name that is not a seat id, so it declares no seat. `igor doctor` names it.'
    : `${fault.file} is malformed, so no role draws on seat "${fault.id}". \`igor doctor\` says what is wrong with it.`

/**
 * Reads each seat's usage for a person's command, which makes no lore read: it decrypts a lent
 * seat's token itself, and opens and clears no condition. Where the person cannot read the key, the seat is
 * marked as not checked rather than unreadable, since the server may have access they lack.
 */
export async function readForAPerson(
  seats: readonly Seat[],
  keyPath: string | undefined,
  /** Reads the seats' usage. By then, decrypting each token has been tried. */
  read: (seats: readonly Seat[]) => Promise<SeatUsage[]> = readAllSeats,
): Promise<SeatUsage[]> {
  const key = seats.some((s) => s.encryptedToken !== undefined) ? await readSeatKey(keyPath) : 'none'
  const opened = await Promise.all(
    seats.map(async (seat): Promise<Seat> => {
      if (seat.encryptedToken === undefined) return seat
      const result = await openSeat(seat, key)
      return {
        ...seat,
        held: () => {
          if ('token' in result) return result.token
          throw new Error(result.fault.line)
        },
      }
    }),
  )
  const readings = await read(opened)
  if (key === 'none' || !('unreadable' in key) || key.unusable) return readings
  const error = `not checked, since you cannot read the key at ${key.path}, though the server may`
  return readings.map((r) => (r.seat.encryptedToken === undefined ? r : { ...r, error, notChecked: key.path }))
}
