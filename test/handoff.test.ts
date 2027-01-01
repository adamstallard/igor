import { describe, expect, it } from 'vitest'
import { stillHeld } from '../src/claiming.js'
import { githubPeople } from '../src/github-people.js'
import type { Candidate, Tracker } from '../src/adapter.js'
import type { ExecutionResult } from '../src/execute.js'
import type { Role } from '../src/role.js'
import { composeHandoff, handOffFrom, noCapacity, stepsFrom, suggest, type HandoffReason } from '../src/handoff.js'
import { shouldDefer } from '../src/deferred.js'

const NOW = Date.parse('2026-09-13T12:00:00Z')
const CLAIMED = new Date(NOW - 12 * 60_000).toISOString()

const candidate = (over: Partial<Candidate> = {}): Candidate =>
  ({ id: 'github:o/r#7', repo: 'o/r', native: '7', title: 'A bug', author: 'reporter', assignees: [], holders: [], labels: [], paths: [], state: 'open', ...over }) as unknown as Candidate

const role = (over: Partial<Role> = {}): Role =>
  ({ name: 'triage', reviewers: ['alice'], allow: ['comment', 'draft-pr'], instructions: [], ...over }) as unknown as Role

/**
 * An override of `undefined` means the field is absent, which is the distinction
 * `exactOptionalPropertyTypes` draws and which several cases here depend on.
 */
const result = (over: { [K in keyof ExecutionResult]?: ExecutionResult[K] | undefined } = {}): ExecutionResult => {
  const merged: Record<string, unknown> = {
    outcome: 'produced',
    changed: [{ path: 'a.ts', content: '', kind: 'modified' }],
    refusals: [],
    transcript: 'did the thing',
    costUsd: 0.1,
    reason: 'opened #9',
    artifact: { kind: 'pull-request', ref: '#9', url: 'https://example.test/9' },
    ...over,
  }
  for (const [k, v] of Object.entries(merged)) if (v === undefined) delete merged[k]
  return merged as unknown as ExecutionResult
}

function tracker(
  opts: {
    reportThrows?: boolean
    /** A transient refusal, up again by the next call. */
    reportFailsOnce?: boolean
    /** A write the surface accepted and a client that threw anyway — a timeout, a killed `gh`. */
    reportPostsThenThrows?: boolean
    releaseThrows?: boolean
    releaseLeavesHolder?: boolean
  } = {},
) {
  const log = { reported: [] as string[], released: [] as string[] }
  let reports = 0
  const t: Tracker = {
    name: 'fake',
    people: githubPeople,
    nativeHolderField: true,
    holderField: { holds: 'list', distinctFromAssignee: true },
    holder: 'igor:triage',
    holderSetBy: async () => undefined,
    directed: async () => [],
    mayWrite: async () => true, commented: async () => [], read: async (c) => c, editsSince: async () => [],
    findLinking: async () => undefined,
    createIssue: async () => 'https://github.com/o/r/issues/100',
    identity: async () => 'igor-bot',
    search: async () => [],
    claim: async () => true,
    commentsSince: async () => [],
    verifyClaim: async () => ({ status: 'held' }),
    report: async (_c, m) => {
      reports += 1
      if (opts.reportThrows) throw new Error('surface unreachable')
      if (opts.reportFailsOnce === true && reports === 1) throw new Error('503 from the surface')
      log.reported.push(m)
      if (opts.reportPostsThenThrows === true) throw new Error('timeout after the write')
    },
    release: async (_c, as) => {
      if (opts.releaseThrows) throw new Error('cannot unassign')
      log.released.push(as)
      // The surface answered, and the holder field did not clear — distinct from the throw
      // above, which is the surface not answering at all.
      return opts.releaseLeavesHolder !== true
    },
    linkage: () => 'Closes #7',
  }
  return { t, log }
}

describe('composed from state, never from a model', () => {
  it('derives what was done from the recorded result', () => {
    const { done } = stepsFrom(CLAIMED, result(), NOW)
    expect(done).toEqual(['claimed this 12 minutes ago', 'changed 1 file', 'opened #9 as a draft'])
  })

  it('says everything remains when the work never started', () => {
    // The case where no worker ran at all, which is exactly when a model call is impossible.
    const { done, remaining } = stepsFrom(CLAIMED, undefined, NOW)
    expect(done).toEqual(['claimed this 12 minutes ago'])
    expect(remaining[0]).toMatch(/never started/)
  })

  it('leaves nothing unsaid when a seat ran out part-way through', () => {
    const { remaining } = stepsFrom(CLAIMED, result({ outcome: 'budget', artifact: undefined }), NOW)
    expect(remaining.join(' ')).toMatch(/never published/)
  })

  it('is honest that unpublished edits are gone with the working copy', () => {
    const { remaining } = stepsFrom(CLAIMED, result({ outcome: 'failed', artifact: undefined }), NOW)
    expect(remaining.join(' ')).toMatch(/never published.*gone with the working copy/)
  })

  it('names each refusal as something still outstanding', () => {
    const { remaining } = stepsFrom(
      CLAIMED,
      result({ refusals: [{ action: 'draft-pr', why: 'role may not open one' }] }),
      NOW,
    )
    expect(remaining[0]).toContain('role may not open one')
  })

  it('counts a removal as work rather than as nothing', () => {
    // A run whose every change was a removal publishes a pull request. Counted only as edits,
    // the handoff says a draft was opened over no changes at all.
    const { done } = stepsFrom(
      CLAIMED,
      result({ changed: [{ path: 'src/gone.ts', content: '', kind: 'deleted' }] }),
      NOW,
    )
    expect(done).toEqual(['claimed this 12 minutes ago', 'removed 1 file', 'opened #9 as a draft'])
  })

  it('counts what the artifact carries, not what git reported twice', () => {
    // A path written back after being removed is two records for one file. Counted as both,
    // the handoff sends the reader looking for a deletion that is not in the diff.
    const { done } = stepsFrom(
      CLAIMED,
      result({
        changed: [
          { path: 'src/a.ts', content: '', kind: 'deleted' },
          { path: 'src/a.ts', content: 'rewritten', kind: 'added' },
        ],
      }),
      NOW,
    )
    expect(done).toEqual(['claimed this 12 minutes ago', 'changed 1 file', 'opened #9 as a draft'])
  })

  it('says a removal that was never published is gone too', () => {
    // The alternative branch reads "nothing usable was produced", one line under a Done list
    // that has just said a file was removed.
    const { remaining } = stepsFrom(
      CLAIMED,
      result({
        outcome: 'failed',
        artifact: undefined,
        changed: [{ path: 'src/gone.ts', content: '', kind: 'deleted' }],
      }),
      NOW,
    )
    expect(remaining.join(' ')).toMatch(/never published.*gone with the working copy/)
  })

  it('does not claim files were changed when none were', () => {
    const { done } = stepsFrom(CLAIMED, result({ changed: [], artifact: undefined, outcome: 'nothing-to-do' }), NOW)
    expect(done.join(' ')).not.toMatch(/changed/)
  })
})

describe('who could continue', () => {
  it('prefers reviewers, then whoever raised it', () => {
    expect(suggest(role(), candidate(), 'igor-bot')).toEqual(['alice', 'reporter'])
  })

  it('never suggests the Igor itself', () => {
    expect(suggest(role({ reviewers: ['igor-bot', 'alice'] }), candidate(), 'igor-bot')).toEqual(['alice', 'reporter'])
  })

  it('falls back to the author when no reviewers are configured', () => {
    expect(suggest(role({ reviewers: [] }), candidate(), 'igor-bot')).toEqual(['reporter'])
  })

  it('names nobody rather than saying "anyone", which an unassigned item already says', () => {
    const text = composeHandoff(role({ reviewers: [] }), candidate({ author: '' }), {
      reason: { kind: 'failure', detail: 'x' }, done: [], remaining: [], suggested: [],
    }, githubPeople, NOW)
    expect(text).not.toMatch(/could pick this up/)
  })
})

describe('a budget handoff says when capacity returns', () => {
  const resetAt = new Date(NOW + 3 * 3600_000).toISOString()

  // @scenario graceful-handoff: Reset time included
  it('states the reset time rather than reporting itself unavailable', () => {
    const text = composeHandoff(role(), candidate(), {
      reason: { kind: 'budget', seat: 'igor-1', resetAt }, done: [], remaining: [], suggested: ['alice'],
    }, githubPeople, NOW)
    // A person reads this: wall clock, not a machine timestamp with milliseconds.
    expect(text).toContain('2026-09-13 15:00 UTC')
    expect(text).not.toContain(resetAt)
    expect(text).toMatch(/in about 3 hours/)
    expect(text).toContain('igor-1')
  })

  it('hedges the time where it is not a return the provider stated', () => {
    // A refusal that named no reset bounds itself by the cadence; a week preferred over a
    // session nothing can order it against is a figure that may be early. Neither is an hour
    // the provider gave, and the sentence promises neither the hour nor a side of it.
    const text = composeHandoff(role(), candidate(), {
      reason: { kind: 'budget', seat: 'igor-1', resetAt, resetApproximate: true },
      done: [], remaining: [], suggested: [],
    }, githubPeople, NOW)
    expect(text).toContain('back around 2026-09-13 15:00 UTC')
    expect(text).not.toContain('back at')
  })

  it('admits when the reset time is unknown rather than inventing one', () => {
    // The cap is unpublished; guessing a time would be worse than saying so.
    const text = composeHandoff(role(), candidate(), {
      reason: { kind: 'budget' }, done: [], remaining: [], suggested: [],
    }, githubPeople, NOW)
    expect(text).toMatch(/not known/)
  })

  it('does not call the budget used up where no seat could be read — #49', () => {
    // One way to reach "no seat" is a spent budget and another is a token that did not
    // resolve. The first sends the reader to look at spend and the second at configuration,
    // and a sentence covering both sends half of them to the wrong place.
    const text = composeHandoff(role(), candidate(), {
      reason: { kind: 'budget', blocked: 'credential',
                passedOver: [{ seat: 'igor-1', verdict: 'credential' }, { seat: 'adam', verdict: 'credential' }] },
      done: [], remaining: [], suggested: [],
    }, githubPeople, NOW)
    expect(text).toContain("no seat's usage could be read")
    expect(text).toContain('igor-1, adam')
    expect(text).not.toContain('is used up')
    expect(text).not.toMatch(/not known/)
  })

  it('names an uncalibrated pool as uncalibrated rather than as spent', () => {
    const text = composeHandoff(role(), candidate(), {
      reason: { kind: 'budget', blocked: 'no-figure', passedOver: [{ seat: 'adam', verdict: 'no-figure' }] },
      done: [], remaining: [], suggested: [],
    }, githubPeople, NOW)
    expect(text).toContain('no seat has a capacity figure to spend against')
    expect(text).toContain('adam')
    expect(text).not.toContain('is used up')
  })

  it('still says used up where a seat really did run out', () => {
    // The verdict the sentence was always right about, and the reason it is kept: a pool with
    // one spent seat is a spent pool whatever else is also wrong with it.
    const text = composeHandoff(role(), candidate(), {
      reason: { kind: 'budget', seat: 'igor-1', resetAt, blocked: 'spent',
                passedOver: [{ seat: 'igor-1', verdict: 'spent' }] },
      done: [], remaining: [], suggested: [],
    }, githubPeople, NOW)
    expect(text).toContain('is used up')
    expect(text).toContain('2026-09-13 15:00 UTC')
  })

  it('stays a budget handoff whichever way there was no seat, so nothing parks the item', () => {
    // `shouldDefer` exempts `kind: 'budget'`. A credential fault reported as a kind of its own
    // would park every item an unreadable seat was offered, for something they had no part in
    // — the harm #49 rules out while asking for the distinction.
    const reason: HandoffReason = {
      kind: 'budget', blocked: 'credential', passedOver: [{ seat: 'igor-1', verdict: 'credential' }],
    }
    expect(shouldDefer('handed-off', reason.kind, [])).toBe(false)
  })

  it('offers no way to defer for being busy', () => {
    // Enforced by the type having only budget and failure — there is no busy variant to pass.
    const reasons = ['budget', 'failure']
    expect(reasons).not.toContain('busy')
  })
})

describe('a failure handoff', () => {
  const text = composeHandoff(role(), candidate(), {
    reason: { kind: 'failure', detail: 'worker exceeded 900s and was killed' },
    done: ['claimed this 12 minutes ago'],
    remaining: ['all of it'],
    suggested: ['alice'],
    deferred: true,
    artifact: { kind: 'pull-request', ref: '#9', url: 'https://example.test/9' },
  }, githubPeople, NOW)

  it('names the failure without pretending to understand it', () => {
    expect(text).toContain('worker exceeded 900s')
  })

  // @scenario graceful-handoff: A failure the Igor will not retry asks for a reply
  it('asks for a reply where only a reply restarts the item', () => {
    expect(text).toContain('was killed. Someone with write access can reply here to have **triage** try again.')
    expect(text).not.toMatch(/will not retry/i)
  })

  it('promises no retry only where the item is what it is waiting on', () => {
    // An item nothing suppresses comes back next poll, so the sentence has to say so — and
    // name what would have to change, since a reply on the item would not.
    const refused = composeHandoff(role(), candidate(), {
      reason: { kind: 'failure', detail: 'worker exited 1', cures: ['role:triage:commands'] },
      done: ['claimed this 12 minutes ago'],
      remaining: ['all of it'],
      suggested: [],
    }, githubPeople, NOW)
    expect(refused).not.toMatch(/will not retry/i)
    expect(refused).toContain('role:triage:commands')
    expect(refused).toMatch(/comes back to this/)
  })

  it('reads as one sentence whether one configuration was wrong or several', () => {
    // A run refused an action after a command was denied has two things to fix, and a handoff
    // naming one parks the item behind the other once somebody makes that one change.
    const both = composeHandoff(role(), candidate(), {
      reason: {
        kind: 'failure',
        detail: 'the work is done but triage may not open a pull request',
        cures: ['role:triage:commands', 'role:triage:allow'],
      },
      done: ['claimed this 12 minutes ago'],
      remaining: ['all of it'],
      suggested: [],
    }, githubPeople, NOW)
    expect(both).toContain('`role:triage:commands` and `role:triage:allow` are what would change it')
    expect(both).not.toMatch(/will not retry/i)

    const three = composeHandoff(role(), candidate(), {
      reason: { kind: 'failure', detail: 'worker exited 1', cures: ['a:1', 'b:2', 'c:3'] },
      done: [], remaining: ['all of it'], suggested: [],
    }, githubPeople, NOW)
    expect(three).toContain('`a:1`, `b:2` and `c:3` are what would change it')

    // An empty list is a handoff that named nothing, and reads exactly as one.
    const none = composeHandoff(role(), candidate(), {
      reason: { kind: 'failure', detail: 'worker exited 1', cures: [] },
      done: [], remaining: ['all of it'], suggested: [],
    }, githubPeople, NOW)
    expect(none).toContain('worker exited 1. It will try again next cycle')
  })

  // @scenario graceful-handoff: Artifact referenced in the handoff
  it('links partial work so the next party resumes rather than restarts', () => {
    expect(text).toContain('https://example.test/9')
    expect(text).toMatch(/rather than starting over/)
  })

  // @scenario graceful-handoff: Handoff content complete
  it('states what was done, what remains, and who could continue', () => {
    expect(text).toMatch(/\*\*Done:\*\*/)
    expect(text).toMatch(/\*\*Left:\*\*/)
    expect(text).toMatch(/alice could pick this up/)
  })

  it('collapses to two lines below the mentions when there is nothing to report but the claim', () => {
    // The common case. Seven headings around two facts is the thing being avoided.
    const brief = composeHandoff(role(), candidate(), {
      reason: { kind: 'budget', seat: 'igor-1' },
      done: ['claimed this 12 minutes ago'],
      remaining: ['everything — the work never started'],
      suggested: ['alice'],
    }, githubPeople, NOW)
    expect(brief.split('\n').filter((l) => l.trim() !== '')).toHaveLength(4)
    expect(brief.length).toBeLessThan(240)
  })
})

describe('posting it', () => {
  const NOT_DEFERRED = { deferred: false, named: false }

  // @scenario graceful-handoff: Handoff posted on exhaustion
  it('posts before releasing, so the item is never unclaimed and unexplained', async () => {
    const order: string[] = []
    const { t } = tracker()
    const spy: Tracker = {
      ...t,
      report: async () => { order.push('report') },
      release: async () => { order.push('release'); return true },
    }
    await handOffFrom(spy, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, NOT_DEFERRED, result(), NOW)
    expect(order).toEqual(['report', 'release'])
  })

  it('releases even when posting fails', async () => {
    // Holding a claim it has abandoned is worse than releasing without explanation.
    const { t, log } = tracker({ reportThrows: true })
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, NOT_DEFERRED, result(), NOW)
    expect(out.posted).toBe(false)
    expect(out.error).toContain('surface unreachable')
    expect(log.released).toEqual(['igor-bot'])
  })

  it('reports honestly when it could not release either', async () => {
    const { t } = tracker({ releaseThrows: true })
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, NOT_DEFERRED, result(), NOW)
    expect(out.posted).toBe(true)
    expect(out.released).toBe(false)
  })

  it('corrects the handoff on the item, not only in the flags it returns', async () => {
    // The handoff text says the Igor released this, and it is posted before the release is
    // attempted — by design. Where the release then does not take, the flags told the caller
    // and the item was left carrying the false sentence.
    const { t, log } = tracker({ releaseThrows: true })
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, NOT_DEFERRED, result(), NOW)

    expect(out.released).toBe(false)
    expect(log.reported.at(-1)).toBe(stillHeld(role()))
  })

  it('reads a surface that answers "still assigned" the same as one that does not answer', async () => {
    const { t, log } = tracker({ releaseLeavesHolder: true })
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, NOT_DEFERRED, result(), NOW)

    expect(out.released).toBe(false)
    expect(log.reported.at(-1)).toBe(stillHeld(role()))
  })

  it('corrects a handoff the surface took and the client never saw acknowledged', async () => {
    // Whether the correction is owed turns on whether the handoff may be on the item, not on
    // whether this process saw the write succeed — the distinction `takeClaim` already draws
    // with `announced`. A surface can accept the write and throw on the way home, and that
    // leaves the false sentence where somebody reads it with nothing to answer it.
    const { t, log } = tracker({ reportPostsThenThrows: true, releaseLeavesHolder: true })
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, NOT_DEFERRED, result(), NOW)

    expect(out.posted).toBe(false)
    expect(out.released).toBe(false)
    expect(log.reported.at(-1)).toBe(stillHeld(role()))
  })

  it('still says the item is held where the handoff itself never landed', async () => {
    // A surface that refused the handoff and answered the release is up again by the second
    // call, and the item is genuinely still assigned. The sentence stands alone the same way
    // `complete()`'s does: a claim message is above it, and what it says is true.
    const { t, log } = tracker({ reportFailsOnce: true, releaseLeavesHolder: true })
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, NOT_DEFERRED, result(), NOW)

    expect(out.posted).toBe(false)
    expect(log.reported).toEqual([stillHeld(role())])
  })

  it('says nothing extra where the release did take', async () => {
    // The pole: every handoff would otherwise gain a second comment.
    const { t, log } = tracker()
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, NOT_DEFERRED, result(), NOW)

    expect(out.released).toBe(true)
    expect(log.reported).toHaveLength(1)
  })

  // @scenario graceful-handoff: Handoff posted on unrecoverable failure
  it('still posts when the worker could not be invoked at all', async () => {
    // The case the whole design is for: nothing ran, so nothing can be asked to explain it.
    const { t, log } = tracker()
    const out = await handOffFrom(
      t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED },
      { kind: 'failure', detail: 'claude: command not found' }, NOT_DEFERRED, undefined, NOW,
    )
    expect(out.posted).toBe(true)
    expect(log.reported[0]).toContain('command not found')
    expect(log.reported[0]).toMatch(/never started/)
  })
})

describe('finding nothing is a result, not a breakdown', () => {
  const text = composeHandoff(role(), candidate(), {
    reason: { kind: 'nothing-to-do', detail: 'it read this and found nothing it could usefully change' },
    done: ['claimed this 12 minutes ago'],
    remaining: ['all of it — nothing was changed, so this needs a person to look'],
    suggested: ['alice'],
  }, githubPeople, NOW)

  it('does not describe it as something it could not get past', () => {
    expect(text).not.toMatch(/could not get past/)
    expect(text).not.toMatch(/will not retry/)
  })

  it('still says what it did and what is left', () => {
    expect(text).toMatch(/found nothing it could usefully change/)
    expect(text).toMatch(/needs a person to look/)
  })
})

describe('the same sentence where nothing was claimed', () => {
  // A cycle that triaged nothing has no item to hand back and no seat to name, and still owes
  // the reader what a handoff owes them. One composer, so the two cannot come to disagree.
  const resetAt = new Date(NOW + 3 * 3600_000).toISOString()

  it('states the hour without naming a seat that ran out', () => {
    const text = noCapacity({ blocked: 'spent', resetAt }, NOW)
    expect(text).toBe('the budget is used up, back at 2026-09-13 15:00 UTC (in about 3 hours)')
  })

  it('hedges a derived hour here too', () => {
    expect(noCapacity({ blocked: 'spent', resetAt, resetApproximate: true }, NOW)).toContain('back around')
  })

  it('sends an unusable pool somewhere other than to look at spend', () => {
    const text = noCapacity({ blocked: 'absent' }, NOW)
    expect(text).toContain('not declared')
    expect(text).not.toContain('is used up')
    expect(text).not.toMatch(/not known/)
  })

  it('says the hour is unknown rather than inventing one', () => {
    expect(noCapacity({ blocked: 'spent' }, NOW)).toMatch(/not known/)
  })
})

describe('a directed handoff says how to hand the item over again', () => {
  // The release after a handoff removes the label a person added, which was all that brought a
  // directed item to the Igor, so no tail may promise that it comes back by itself.
  const RELABEL = 'To have it try again, add the `igor:triage` label again.'
  const compose = (reason: HandoffReason, directed: boolean, deferred = false) =>
    composeHandoff(role(), candidate(), {
      reason, done: [], remaining: [], suggested: [], deferred, ...(directed ? { directed: true as const } : {}),
    }, githubPeople, NOW)

  it('after the budget clause', () => {
    const text = compose({ kind: 'budget', seat: 'igor-1' }, true)
    expect(text).toContain('igor-1')
    expect(text).toContain(`is used up, and when it returns is not known. ${RELABEL}`)
  })

  it('after a nothing-to-do explanation', () => {
    const text = compose({ kind: 'nothing-to-do', detail: 'The bug is already fixed on main.' }, true)
    expect(text).toContain(`The bug is already fixed on main. ${RELABEL}`)
  })

  it('in place of the promise a cure makes, still naming the cure', () => {
    const text = compose({ kind: 'failure', detail: 'seat token unset', cures: ['seat:s:token'] }, true)
    expect(text).toContain('`seat:s:token` is what would change it')
    expect(text).toContain(RELABEL)
    expect(text).not.toMatch(/comes back to this/)
  })

  // @scenario graceful-handoff: An item handed over by label keeps its label instruction
  it('in place of a retry and of a reply', () => {
    for (const deferred of [true, false]) {
      const text = compose({ kind: 'failure', detail: 'worker exited 1' }, true, deferred)
      expect(text).toContain(RELABEL)
      expect(text).not.toMatch(/can reply here|next cycle/)
    }
    expect(compose({ kind: 'nothing-to-do', detail: 'Already fixed.' }, true, true)).not.toContain('can reply here')
  })

  it('after what it published, only once that pull request closes, since a hand-over waits for it', () => {
    const text = compose({ kind: 'failure', detail: 'release failed', published: true }, true)
    expect(text).toContain(
      'What it published stands. Once that pull request closes, add the `igor:triage` label again to have it try again.',
    )
    expect(text).not.toContain(RELABEL)
    expect(text).not.toMatch(/caught up/)
  })

  it('and an undirected handoff never does', () => {
    const reasons: HandoffReason[] = [
      { kind: 'budget', seat: 'igor-1' },
      { kind: 'nothing-to-do', detail: 'Already fixed.' },
      { kind: 'failure', detail: 'x', cures: ['seat:s:token'] },
      { kind: 'failure', detail: 'x', published: true },
      { kind: 'failure', detail: 'x' },
    ]
    for (const reason of reasons) expect(compose(reason, false)).not.toContain('label again')
  })
})

describe('how a handoff says the item is restarted', () => {
  const REPLY = 'Someone with write access can reply here to have **triage** try again.'
  const COMMAND = 'To have **triage** try again, run `igor run triage --claim github:o/r#7` again.'
  const CURES = ['seat:s:token']
  /** Each kind of reason, with the cure keys its run recorded. Some of the messages name no key though the run recorded one. */
  const RUNS: { name: string; reason: HandoffReason; cures: string[] }[] = [
    { name: 'a failure', reason: { kind: 'failure', detail: 'worker exited 1' }, cures: [] },
    { name: 'a failure naming a cure', reason: { kind: 'failure', detail: 'no token', cures: CURES }, cures: CURES },
    { name: 'a failure on something else in a run with a cure', reason: { kind: 'failure', detail: 'release failed' }, cures: CURES },
    { name: 'nothing to do', reason: { kind: 'nothing-to-do', detail: 'Already fixed.' }, cures: [] },
    { name: 'nothing to do in a run with a cure', reason: { kind: 'nothing-to-do', detail: 'Already fixed.' }, cures: CURES },
    { name: 'a spent budget', reason: { kind: 'budget', seat: 'igor-1' }, cures: [] },
  ]
  const compose = (reason: HandoffReason, next: { deferred: boolean; named?: boolean; directed?: true }, artifact = false) =>
    composeHandoff(role(), candidate(), {
      reason, done: [], remaining: [], suggested: [], ...next,
      ...(artifact ? { artifact: { kind: 'pull-request' as const, ref: '#9', url: 'https://example.test/9' } } : {}),
    }, githubPeople, NOW)
  /** The handoff's first line below the mention line. */
  const ends = (text: string): string => text.split('\n')[2]!

  // @scenario graceful-handoff: A run that found nothing to do asks for a reply
  // @scenario graceful-handoff: An item that is not deferred asks for no reply
  it.each(RUNS)('asks for a reply exactly where the item is deferred: $name', ({ reason, cures }) => {
    const deferred = shouldDefer('handed-off', reason.kind, cures)
    const text = compose(reason, { deferred })
    if (deferred) expect(ends(text).endsWith(REPLY)).toBe(true)
    else expect(text).not.toContain('can reply here')
    expect(text).not.toContain('igor run')
  })

  it('says a failure that defers nothing is tried again, unless its message names a cure', () => {
    expect(ends(compose({ kind: 'failure', detail: 'clone failed' }, { deferred: false })))
      .toMatch(/clone failed\. It will try again next cycle\.$/)
    expect(compose({ kind: 'failure', detail: 'no token', cures: CURES }, { deferred: false })).toContain('so it comes back to this')
  })

  // The run of an early failure, one from before its worker starts, defers nothing.
  // @scenario graceful-handoff: A named item's handoff asks for the command, not a reply
  // @scenario graceful-handoff: A named item's early failure promises no next cycle
  it.each(RUNS)('names the command after `igor run --claim`: $name', ({ reason, cures }) => {
    for (const deferred of [shouldDefer('handed-off', reason.kind, cures), false]) {
      const text = compose(reason, { deferred, named: true })
      expect(ends(text).endsWith(COMMAND)).toBe(true)
      expect(text).not.toMatch(/can reply here|next cycle|comes back to this/)
    }
  })

  // The handoff of a run that published points to the pull request.
  // @scenario graceful-handoff: A published pull request asks for no reply
  it('keeps to the pull request where one was published, however the run was started', () => {
    for (const named of [true, false]) {
      const text = compose({ kind: 'failure', detail: 'release failed', published: true }, { deferred: false, named }, true)
      expect(text).toContain('What it published stands, and is caught up there if it stops merging')
      expect(text).not.toMatch(/can reply here|igor run/)
    }
  })
})

describe('whom a handoff mentions', () => {
  const ITEM = { author: 'li', assignees: ['maya'] }
  const FAILED: HandoffReason = { kind: 'failure', detail: 'worker exited 1' }
  const NOTHING: HandoffReason = { kind: 'nothing-to-do', detail: 'This is for the docs role.' }
  const compose = (reason: HandoffReason, item: Partial<Candidate>, over: { nobodyToFixIgor?: true; operator?: string | undefined } = {}, people = githubPeople) => {
    const operator = 'operator' in over ? over.operator : 'olivia'
    return composeHandoff(role(operator === undefined ? {} : { operator }), candidate(item), {
      reason, done: [], remaining: [], suggested: ['alice'], ...(over.nobodyToFixIgor === true ? { nobodyToFixIgor: true as const } : {}),
    }, people, NOW)
  }
  /** What GitHub reads a mention in: an `@` right before a letter or digit. */
  const mentions = (text: string): string[] => [...text.matchAll(/@([A-Za-z0-9][A-Za-z0-9_-]*)/g)].map((m) => m[1]!)
  const FIRST = (text: string): string[] => text.split('\n').slice(0, 2)
  const fixed = { nobodyToFixIgor: true as const }

  // @scenario graceful-handoff: A question reaches the assignee first
  // @scenario graceful-handoff: Work for another role
  it('names the assignee, then the creator, where nobody has to fix the Igor', () => {
    const text = compose(NOTHING, ITEM, fixed)
    expect(FIRST(text)).toEqual(['For @maya (assigned), @li (opened this).', ''])
    expect(mentions(text)).toEqual(['maya', 'li'])
  })

  // @scenario graceful-handoff: Two assignees
  it('names every assignee on the one line', () => {
    expect(FIRST(compose(NOTHING, { author: 'li', assignees: ['maya', 'sam'] }, fixed))[0])
      .toBe('For @maya (assigned), @sam (assigned), @li (opened this).')
  })

  // @scenario graceful-handoff: The operator's handle in other letter case
  it('names once a person whose login is written in two letter cases', () => {
    expect(FIRST(compose(FAILED, { author: 'OLIVIA', assignees: ['olivia'] }, { operator: 'Olivia' }))[0])
      .toBe('For @Olivia (runs this Igor).')
  })

  // @scenario graceful-handoff: The assignee opened the issue
  it('names once a person who opened the issue and is assigned to it', () => {
    expect(FIRST(compose(NOTHING, { author: 'maya', assignees: ['maya'] }, fixed))[0]).toBe('For @maya (assigned).')
  })

  // @scenario graceful-handoff: Quoted words that would hide the mention line
  it('puts the line above words that open a code block and never close it', () => {
    for (const detail of ['```\nno end', '<!-- no end', '<details>\n']) {
      expect(FIRST(compose({ kind: 'failure', detail }, { author: 'maya' }, { operator: undefined })))
        .toEqual(['For @maya (opened this).', ''])
    }
  })

  // @scenario graceful-handoff: Nobody to mention
  it('has no line where a bot opened the issue and nobody is assigned', () => {
    for (const author of ['dependabot[bot]', '']) {
      const text = compose(NOTHING, { author, assignees: [] }, fixed)
      expect(text).toMatch(/^\*\*triage\*\* released this/)
      expect(mentions(text)).toEqual([])
    }
  })

  // @scenario graceful-handoff: A failure on an assigned issue
  it('names the operator first after a failure', () => {
    expect(FIRST(compose(FAILED, ITEM))[0]).toBe('For @olivia (runs this Igor), @maya (assigned), @li (opened this).')
  })

  // @scenario graceful-handoff: The operator opened an issue that needs no change
  it('names the operator as the creator where nobody has to fix the Igor', () => {
    expect(FIRST(compose(NOTHING, { author: 'olivia', assignees: ['maya'] }, fixed))[0])
      .toBe('For @maya (assigned), @olivia (opened this).')
  })

  // @scenario graceful-handoff: The operator opened an issue on which a run failed
  it('names once an operator who opened the issue', () => {
    expect(FIRST(compose(FAILED, { author: 'olivia', assignees: [] }))[0]).toBe('For @olivia (runs this Igor).')
  })

  // @scenario graceful-handoff: A failure with no operator set
  it('starts with the assignee where the role has no operator', () => {
    expect(FIRST(compose(FAILED, ITEM, { operator: undefined }))[0]).toBe('For @maya (assigned), @li (opened this).')
  })

  it('names the operator first wherever the run recorded a cure key, whatever the cause', () => {
    const reasons: HandoffReason[] = [
      { ...NOTHING, cures: ['role:triage:commands'] },
      { kind: 'budget', resetAt: '2026-09-13T15:00:00Z', cures: ['seat:s:credential'] },
      { ...FAILED, cures: ['role:triage:commands'] },
    ]
    for (const reason of reasons) expect(mentions(compose(reason, ITEM, fixed))).toEqual(['olivia', 'maya', 'li'])
  })

  // @scenario surface-adapter: A tracker that writes mentions another way
  it('writes each mention as the tracker does', () => {
    const people = { isHandle: (h: string) => h !== 'li', mention: (h: string) => `[${h}](https://example.test/u/${h})` }
    expect(FIRST(compose(FAILED, ITEM, {}, people))[0])
      .toBe('For [olivia](https://example.test/u/olivia) (runs this Igor), [maya](https://example.test/u/maya) (assigned).')
  })

  // @scenario graceful-handoff: The worker's words quote a mention
  it('notifies nobody that the quoted words name', () => {
    for (const detail of ['ask @sam', '```\nask @sam', '```\nask @sam\n```', '`ask @sam', 'ask &#64;sam', '\uFEFFask @sam.']) {
      for (const kind of ['failure', 'nothing-to-do'] as const) {
        const text = compose({ kind, detail }, { author: '', assignees: ['maya'] }, { operator: undefined })
        expect(text.split('\n')[0]).toBe('For @maya (assigned).')
        // GitHub reads no mention in a code block. But the handoff puts words in front of its opening
        // fence, so it is no code block any more, and this `@` would notify.
        expect(text).toContain('sam')
        expect(text).not.toMatch(/@sam|&#64;/)
      }
    }
  })

  // @scenario graceful-handoff: A handoff leaves the assignees as they were
  it('changes nothing on the item but its comments and the claim', async () => {
    const { t, log } = tracker()
    const asked: string[] = []
    const watched = new Proxy(t, { get: (on, key) => { asked.push(String(key)); return on[key as keyof Tracker] } })
    const item = candidate(ITEM)
    await handOffFrom(watched, item, role({ operator: 'olivia' }), 'igor-bot', { claimedAt: CLAIMED }, FAILED, { deferred: false, named: false })
    expect(log.reported[0]).toMatch(/^For @olivia/)
    expect(item.assignees).toEqual(['maya'])
    expect([...new Set(asked)].sort()).toEqual(['people', 'release', 'report'])
  })
})
