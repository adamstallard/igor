import { describe, expect, it } from 'vitest'
import type { ArtifactRequest, Candidate, ClaimVerdict, CodeHost, Tracker } from '../src/adapter.js'
import type { Role } from '../src/role.js'
import { catchUpItem, runItem } from '../src/loop.js'
import type { TreeProvider } from '../src/worktree.js'
import { tempDir } from './tmp.js'

const OPENED = 'https://example.test/9'
const EXISTING = 'https://example.test/21'

const role = {
  name: 'triage', reviewers: ['alice'], allow: ['comment', 'draft-pr'], commands: [],
  instructions: [], settleSeconds: 0, cooldownMinutes: 60,
} as unknown as Role

/**
 * Runs an item whose claim is held when the run starts. Unless `lateAnswer` is set, the claim reads
 * as lost to alice once the worker finishes.
 *
 * - `existing`: the run brings the Igor's own open pull request up to date, instead of opening one.
 * - `thenThrows`: the tracker fails the read of the claim that follows publishing.
 * - `lateAnswer`: a read starts while the worker runs, and is slow. The worker finishes, the next
 *   read says "held", and the run publishes. Only then does the slow read say "lost". The release
 *   that follows fails, because only a run that throws after publishing acts on that late answer.
 */
async function lostRun(
  { existing, thenThrows = false, lateAnswer = false, as = role }:
  { existing?: { draft: boolean }; thenThrows?: boolean; lateAnswer?: boolean; as?: Role },
) {
  const posts: string[] = []
  const opened: ArtifactRequest[] = []
  let resolved = 0
  let reads = 0
  let releases = 0
  let answerLate = () => {}
  const published = new Promise<void>((resolve) => { answerLate = resolve })
  const tracker = {
    name: 'fake', nativeHolderField: true, holder: 'igor:triage',
    holderField: { holds: 'list', distinctFromAssignee: true },
    holderSetBy: async () => undefined, identity: async () => 'igor-bot',
    claim: async () => true, commentsSince: async () => [],
    verifyClaim: async (): Promise<ClaimVerdict> => {
      reads++
      if (reads === 1 || (lateAnswer && reads === 3)) return { status: 'held' }
      if (lateAnswer && reads === 2) await published
      if (reads === 3 && thenThrows) throw new Error('503')
      return { status: 'lost', by: 'alice' }
    },
    report: async (_c: Candidate, m: string) => { posts.push(m) },
    release: async () => {
      if (lateAnswer && ++releases === 1) throw new Error('503')
      return true
    },
    linkage: () => 'Closes #7',
  } as unknown as Tracker
  const codeHost = {
    name: 'fake',
    catchUp: async () => ({ outcome: 'conflict' }),
    resolve: async () => { resolved++; return 'sha' },
    produce: async (request: ArtifactRequest) => {
      opened.push(request)
      answerLate()
      await new Promise((resolve) => setImmediate(resolve))
      return { kind: 'pull-request', ref: '#9', url: OPENED }
    },
  } as unknown as CodeHost
  const trees = {
    name: 'fake',
    provision: async () => ({
      path: tempDir('igor-note-'), outbox: tempDir('igor-note-outbox-'), repo: 'o/r',
      changes: async () => [{ path: 'src/a.ts', content: 'merged\n', kind: 'modified' }],
      merge: async () => ({ conflicts: ['src/a.ts'], head: 'h', broughtIn: 'b', baseChanges: [] }),
      release: async () => {},
    }),
  } as unknown as TreeProvider
  const item = {
    id: 'github:o/r#7', tracker: 'github', repo: 'o/r', native: '7', title: 'A bug', body: '',
    author: 'reporter', assignees: [], holders: [], labels: [], paths: [], state: 'open',
    ...(existing === undefined ? {} : {
      inFlight: {
        kind: 'pull-request', ref: '#21', url: EXISTING, draft: existing.draft, author: 'igor-bot',
        mergeable: 'conflicting', branch: 'igor/triage/7-a-bug', base: 'main',
      },
    }),
  } as unknown as Candidate

  const run = await (existing === undefined ? runItem : catchUpItem)(
    { tracker, codeHost, trees }, item, as, 'igor-bot',
    {
      claim: { wait: async () => {} },
      ...(lateAnswer ? { checkpointMs: 0 } : {}),
      worker: async ({ onEvent }) => {
        if (lateAnswer) onEvent?.({ type: 'assistant' })
        return { result: 'Done.', total_cost_usd: 0.02 }
      },
    },
  )
  expect(run.outcome).toBe('lost')
  expect(run.surfaceFailed === true).toBe(thenThrows || lateAnswer)
  expect(resolved).toBe(existing === undefined ? 0 : 1)
  expect(opened).toHaveLength(existing === undefined ? 1 : 0)
  return { note: posts.at(-1), opened: opened[0] }
}

describe('the note left on an item whose claim was lost', () => {
  // With `thenThrows`, `runItem`'s catch block posts the note. Without it, `runClaimedItem` does.
  for (const thenThrows of [false, true]) {
    const when = thenThrows ? ', where the tracker then fails' : ''

    // @scenario task-execution: The new holder is told what exists
    it(`says a pull request the run opened was left as a draft${when}`, async () => {
      const { note, opened } = await lostRun({ thenThrows })
      expect(opened).toMatchObject({ draft: true, reviewers: [] })
      expect(note).toBe(
        `**triage** was working this and has released it. alice has it now, and what exists so far is ${OPENED}, ` +
          'left as a draft with no review requested. It is yours to keep, continue, or discard.',
      )
    })

    for (const draft of [true, false]) {
      // @scenario task-execution: The new holder is told what exists
      it(`does not say so of one that was already open, ${draft ? 'a draft' : 'ready for review'}${when}`, async () => {
        const { note } = await lostRun({ existing: { draft }, thenThrows })
        expect(note).toBe(
          `**triage** was working this and has released it. alice has it now, and what exists so far is ${EXISTING}. ` +
            'It is yours to keep, continue, or discard.',
        )
      })
    }
  }

  for (const { as, how } of [
    { as: role, how: { draft: true, reviewers: ['alice'] } },
    { as: { ...role, allow: ['comment', 'pr'], reviewers: [] } as Role, how: { draft: false, reviewers: [] } },
  ]) {
    const opening = how.draft ? 'as a draft with a review requested' : 'ready for review with no reviewer'
    it(`does not say so of one opened ${opening}, before the loss was read`, async () => {
      const { note, opened } = await lostRun({ lateAnswer: true, as })
      expect(opened).toMatchObject(how)
      expect(note).toBe(
        `**triage** was working this and has released it. alice has it now, and what exists so far is ${OPENED}. ` +
          'It is yours to keep, continue, or discard.',
      )
    })
  }
})
