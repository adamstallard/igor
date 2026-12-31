import type { MentionRef } from './adapter.js'
import { EXECUTIONS_PATH, loadLog, type SpendRecord } from './budget.js'
import { keepingOthers, type MentionDeps, type MentionState, type Waiting } from './mentions.js'
import { appendRecord, readLog, readState, updateState } from './state.js'

/** The state file of the role's mentions source: its watermark and its waiting mentions, written as one. */
export const mentionStatePath = (role: string): string => `mentions/${role}.json`

const text = (value: unknown): value is string => typeof value === 'string' && value !== ''
const time = (value: unknown): value is string => text(value) && !Number.isNaN(Date.parse(value))

function isWaiting(value: unknown): value is Waiting {
  if (typeof value !== 'object' || value === null) return false
  const { id, kind, repo, repoId, native, link, postedAt, failing } = value as Record<string, unknown>
  return (
    text(id) && text(kind) && text(repo) && typeof repoId === 'number' && text(native) && text(link) && time(postedAt) &&
    (failing === undefined || (typeof failing === 'object' && failing !== null && Object.values(failing).every(time)))
  )
}

/**
 * The file's content where every part of it can be used. Any other counts as gone, so the source
 * then looks for its waiting mentions afresh.
 */
function usable(value: unknown): MentionState | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const { watermark, waiting } = value as Record<string, unknown>
  if (watermark !== undefined && !time(watermark)) return undefined
  if (!Array.isArray(waiting) || !waiting.every(isWaiting)) return undefined
  return { ...(watermark === undefined ? {} : { watermark }), waiting }
}

/** What a role's mentions source keeps on the state branch of `destination`, the lore store's repository. */
export function mentionStore(
  destination: string,
  role: string,
): Pick<MentionDeps, 'settled' | 'readState' | 'writeState' | 'recordReleased'> {
  const path = mentionStatePath(role)
  return {
    // `readLog` gives no rows where its read fails, so until it throws, a failed read here looks like an
    // empty log. Do not start the mentions source from the serving loop before then.
    settled: async () => settledIn(await loadLog((log) => readLog(destination, log)), role),
    readState: async () => usable(await readState<unknown>(destination, path, undefined, 'throw')),
    writeState: (read, next) =>
      updateState<unknown>(destination, path, (held) => keepingOthers(read, next, usable(held)), `Mentions of ${role}`),
    recordReleased: ({ id, link }: MentionRef) =>
      appendRecord(
        destination, EXECUTIONS_PATH,
        { kind: 'mention', role, mention: { id, link, state: 'unanswerable' } },
        `A mention of ${role} that no run can answer`,
      ),
  }
}

/** What the execution log settled: the role's mentions that a row says are answered or unanswerable. */
export function settledIn(rows: readonly SpendRecord[], role: string): Set<string> {
  return new Set(rows.flatMap(({ role: by, mention }) =>
    by === role && mention !== undefined && mention.state !== 'waiting' ? [mention.id] : []))
}
