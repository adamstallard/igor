import { describe, expect, it } from 'vitest'
import type { Candidate, ClaimVerdict, CodeHost, Tracker } from '../src/adapter.js'
import { runItem } from '../src/loop.js'
import type { Role } from '../src/role.js'
import type { TreeProvider } from '../src/worktree.js'
import { tempDir } from './tmp.js'

const PR = 'https://example.test/9'
const HELD: ClaimVerdict = { status: 'held' }
const LOST: ClaimVerdict = { status: 'lost', by: 'alice' }
const STOPPED: ClaimVerdict = { status: 'stopped', by: 'bob' }

/**
 * Runs an item whose claim is read when the run starts, while the worker runs (`early`), and when
 * the worker finishes (`last`). The early read is still waiting when the last one starts, and
 * `earlyAnswers` says when its answer comes. Any read after the last one answers `later`, or fails
 * with a 503 when `later` is not given. The first release of the claim always fails with a 503, so
 * that a run that published ends in the failure handling, which goes by the verdict kept.
 */
async function runWithOverlappingReads(reads: {
  early: ClaimVerdict
  last: ClaimVerdict
  earlyAnswers: 'before the last read answers' | 'while publishing'
  later?: ClaimVerdict
}) {
  const posts: string[] = []
  let asked = 0
  let releases = 0
  let published = 0
  let answerEarly = () => {}
  const early = new Promise<ClaimVerdict>((resolve) => {
    answerEarly = () => resolve(reads.early)
  })
  // Gives the early answer, then lets the code that was waiting for it run before returning.
  const letEarlyAnswer = async () => {
    answerEarly()
    await new Promise((resolve) => setImmediate(resolve))
  }
  const tracker = {
    name: 'fake', nativeHolderField: true, holder: 'igor:triage',
    holderField: { holds: 'list', distinctFromAssignee: true },
    holderSetBy: async () => undefined,
    identity: async () => 'igor-bot',
    claim: async () => true,
    commentsSince: async () => [],
    verifyClaim: async (): Promise<ClaimVerdict> => {
      asked += 1
      if (asked === 1) return HELD
      if (asked === 2) return early
      if (asked > 3) {
        if (reads.later === undefined) throw new Error('503')
        return reads.later
      }
      if (reads.earlyAnswers === 'before the last read answers') await letEarlyAnswer()
      return reads.last
    },
    report: async (_c: Candidate, message: string) => {
      posts.push(message)
    },
    release: async () => {
      releases += 1
      if (releases === 1) throw new Error('503')
      return true
    },
    linkage: () => 'Closes #7',
  } as unknown as Tracker
  const codeHost = {
    name: 'fake',
    produce: async () => {
      published += 1
      if (reads.earlyAnswers === 'while publishing') await letEarlyAnswer()
      return { kind: 'pull-request', ref: '#9', url: PR }
    },
  } as unknown as CodeHost
  const trees = {
    name: 'fake',
    provision: async () => ({
      path: tempDir('igor-late-'), outbox: tempDir('igor-late-outbox-'), repo: 'o/r',
      changes: async () => [{ path: 'src/a.ts', content: 'fixed\n', kind: 'modified' }],
      release: async () => {},
    }),
  } as unknown as TreeProvider
  const item = {
    id: 'github:o/r#7', tracker: 'github', repo: 'o/r', native: '7', title: 'A bug', body: '',
    author: 'reporter', assignees: [], holders: [], labels: [], paths: [], state: 'open',
  } as unknown as Candidate
  const role = {
    name: 'triage', reviewers: ['bob'], allow: ['comment', 'draft-pr'], commands: [],
    instructions: [], settleSeconds: 0, cooldownMinutes: 60,
  } as unknown as Role

  const run = await runItem({ tracker, codeHost, trees }, item, role, 'igor-bot', {
    claim: { wait: async () => {} },
    checkpointMs: 0,
    worker: async ({ onEvent }) => {
      onEvent!({ type: 'assistant' })
      return { result: 'Done.', total_cost_usd: 0.02 }
    },
  })
  expect(asked).toBeGreaterThanOrEqual(3)
  return { outcome: run.outcome, said: posts.join('\n'), published, releases }
}

describe('two reads of the claim under way at once', () => {
  // @scenario work-claiming: A failure after the claim hands the item back
  it.each([
    ['held', HELD],
    ['lost', LOST],
  ])('hands off a failed release when a late "%s" follows a newer "held"', async (_name, early) => {
    const run = await runWithOverlappingReads({ early, last: HELD, earlyAnswers: 'while publishing' })
    expect(run.said).toMatch(/503/)
    expect(run.said).not.toMatch(/alice/)
    expect(run.outcome).toBe('refused')
    expect(run.releases).toBe(2)
  })

  it('keeps a newer "lost" when a late "held" follows it', async () => {
    const run = await runWithOverlappingReads({ early: HELD, last: LOST, earlyAnswers: 'while publishing' })
    expect(run.said).toMatch(/alice has it now/)
    expect(run.said).not.toMatch(/503/)
    expect(run.outcome).toBe('lost')
  })

  it('counts a late "stopped", which the newer read can have missed', async () => {
    const run = await runWithOverlappingReads({ early: STOPPED, last: HELD, earlyAnswers: 'while publishing' })
    expect(run.outcome).toBe('stopped')
    expect(run.said).toMatch(/stopped at bob's request/)
    expect(run.said).toContain(PR)
  })

  it.each([
    ['fails', undefined],
    ['says "held"', HELD],
  ])('ends as a stop once a read saw one, when the newer read says "held" and the next %s', async (_name, later) => {
    const run = await runWithOverlappingReads({
      early: STOPPED, last: HELD, earlyAnswers: 'before the last read answers', ...(later && { later }),
    })
    expect(run.published).toBe(0)
    expect(run.outcome).toBe('stopped')
    expect(run.said).toMatch(/stopped at bob's request/)
  })
})
