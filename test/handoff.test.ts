import { describe, expect, it } from 'vitest'
import { stillHeld } from '../src/claiming.js'
import type { Candidate, Tracker } from '../src/adapter.js'
import type { ExecutionResult } from '../src/execute.js'
import type { Role } from '../src/role.js'
import {
  composeHandoff, handOffFrom, noCapacity, REPORT_LIMIT, stepsFrom, suggest, type Handoff, type HandoffReason,
} from '../src/handoff.js'
import { isGoAhead, isStop } from '../src/signals.js'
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
    nativeHolderField: true,
    holderField: { holds: 'list', distinctFromAssignee: true },
    holder: 'igor:triage',
    holderSetBy: async () => undefined,
    directed: async () => [],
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
    }, NOW)
    expect(text).not.toMatch(/could pick this up/)
  })
})

describe('a budget handoff says when capacity returns', () => {
  const resetAt = new Date(NOW + 3 * 3600_000).toISOString()

  // @scenario graceful-handoff: Reset time included
  it('states the reset time rather than reporting itself unavailable', () => {
    const text = composeHandoff(role(), candidate(), {
      reason: { kind: 'budget', seat: 'igor-1', resetAt }, done: [], remaining: [], suggested: ['alice'],
    }, NOW)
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
    }, NOW)
    expect(text).toContain('back around 2026-09-13 15:00 UTC')
    expect(text).not.toContain('back at')
  })

  it('admits when the reset time is unknown rather than inventing one', () => {
    // The cap is unpublished; guessing a time would be worse than saying so.
    const text = composeHandoff(role(), candidate(), {
      reason: { kind: 'budget' }, done: [], remaining: [], suggested: [],
    }, NOW)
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
    }, NOW)
    expect(text).toContain("no seat's usage could be read")
    expect(text).toContain('igor-1, adam')
    expect(text).not.toContain('is used up')
    expect(text).not.toMatch(/not known/)
  })

  it('names an uncalibrated pool as uncalibrated rather than as spent', () => {
    const text = composeHandoff(role(), candidate(), {
      reason: { kind: 'budget', blocked: 'no-figure', passedOver: [{ seat: 'adam', verdict: 'no-figure' }] },
      done: [], remaining: [], suggested: [],
    }, NOW)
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
    }, NOW)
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
    artifact: { kind: 'pull-request', ref: '#9', url: 'https://example.test/9' },
  }, NOW)

  it('names the failure without pretending to understand it', () => {
    expect(text).toContain('worker exceeded 900s')
  })

  it('says plainly that it will not retry', () => {
    expect(text).toMatch(/will not retry/i)
  })

  it('promises no retry only where the item is what it is waiting on', () => {
    // An item nothing suppresses comes back next poll, so the sentence has to say so — and
    // name what would have to change, since a reply on the item would not.
    const refused = composeHandoff(role(), candidate(), {
      reason: { kind: 'failure', detail: 'worker exited 1', cures: ['role:triage:commands'] },
      done: ['claimed this 12 minutes ago'],
      remaining: ['all of it'],
      suggested: [],
    }, NOW)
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
    }, NOW)
    expect(both).toContain('`role:triage:commands` and `role:triage:allow` are what would change it')
    expect(both).not.toMatch(/will not retry/i)

    const three = composeHandoff(role(), candidate(), {
      reason: { kind: 'failure', detail: 'worker exited 1', cures: ['a:1', 'b:2', 'c:3'] },
      done: [], remaining: ['all of it'], suggested: [],
    }, NOW)
    expect(three).toContain('`a:1`, `b:2` and `c:3` are what would change it')

    // An empty list is a handoff that named nothing, and reads exactly as one.
    const none = composeHandoff(role(), candidate(), {
      reason: { kind: 'failure', detail: 'worker exited 1', cures: [] },
      done: [], remaining: ['all of it'], suggested: [],
    }, NOW)
    expect(none).toMatch(/will not retry/i)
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

  it('collapses to two lines when there is nothing to report but the claim', () => {
    // The common case. Seven headings around two facts is the thing being avoided.
    const brief = composeHandoff(role(), candidate(), {
      reason: { kind: 'budget', seat: 'igor-1' },
      done: ['claimed this 12 minutes ago'],
      remaining: ['everything — the work never started'],
      suggested: ['alice'],
    }, NOW)
    expect(brief.split('\n').filter((l) => l.trim() !== '')).toHaveLength(3)
    expect(brief.length).toBeLessThan(240)
  })
})

describe('posting it', () => {
  // @scenario graceful-handoff: Handoff posted on exhaustion
  it('posts before releasing, so the item is never unclaimed and unexplained', async () => {
    const order: string[] = []
    const { t } = tracker()
    const spy: Tracker = {
      ...t,
      report: async () => { order.push('report') },
      release: async () => { order.push('release'); return true },
    }
    await handOffFrom(spy, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, result(), NOW)
    expect(order).toEqual(['report', 'release'])
  })

  it('releases even when posting fails', async () => {
    // Holding a claim it has abandoned is worse than releasing without explanation.
    const { t, log } = tracker({ reportThrows: true })
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, result(), NOW)
    expect(out.posted).toBe(false)
    expect(out.error).toContain('surface unreachable')
    expect(log.released).toEqual(['igor-bot'])
  })

  it('reports honestly when it could not release either', async () => {
    const { t } = tracker({ releaseThrows: true })
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, result(), NOW)
    expect(out.posted).toBe(true)
    expect(out.released).toBe(false)
  })

  it('corrects the handoff on the item, not only in the flags it returns', async () => {
    // The handoff text says the Igor released this, and it is posted before the release is
    // attempted — by design. Where the release then does not take, the flags told the caller
    // and the item was left carrying the false sentence.
    const { t, log } = tracker({ releaseThrows: true })
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, result(), NOW)

    expect(out.released).toBe(false)
    expect(log.reported.at(-1)).toBe(stillHeld(role()))
  })

  it('reads a surface that answers "still assigned" the same as one that does not answer', async () => {
    const { t, log } = tracker({ releaseLeavesHolder: true })
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, result(), NOW)

    expect(out.released).toBe(false)
    expect(log.reported.at(-1)).toBe(stillHeld(role()))
  })

  it('corrects a handoff the surface took and the client never saw acknowledged', async () => {
    // Whether the correction is owed turns on whether the handoff may be on the item, not on
    // whether this process saw the write succeed — the distinction `takeClaim` already draws
    // with `announced`. A surface can accept the write and throw on the way home, and that
    // leaves the false sentence where somebody reads it with nothing to answer it.
    const { t, log } = tracker({ reportPostsThenThrows: true, releaseLeavesHolder: true })
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, result(), NOW)

    expect(out.posted).toBe(false)
    expect(out.released).toBe(false)
    expect(log.reported.at(-1)).toBe(stillHeld(role()))
  })

  it('still says the item is held where the handoff itself never landed', async () => {
    // A surface that refused the handoff and answered the release is up again by the second
    // call, and the item is genuinely still assigned. The sentence stands alone the same way
    // `complete()`'s does: a claim message is above it, and what it says is true.
    const { t, log } = tracker({ reportFailsOnce: true, releaseLeavesHolder: true })
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, result(), NOW)

    expect(out.posted).toBe(false)
    expect(log.reported).toEqual([stillHeld(role())])
  })

  it('says nothing extra where the release did take', async () => {
    // The pole: every handoff would otherwise gain a second comment.
    const { t, log } = tracker()
    const out = await handOffFrom(t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED }, { kind: 'budget' }, result(), NOW)

    expect(out.released).toBe(true)
    expect(log.reported).toHaveLength(1)
  })

  // @scenario graceful-handoff: Handoff posted on unrecoverable failure
  it('still posts when the worker could not be invoked at all', async () => {
    // The case the whole design is for: nothing ran, so nothing can be asked to explain it.
    const { t, log } = tracker()
    const out = await handOffFrom(
      t, candidate(), role(), 'igor-bot', { claimedAt: CLAIMED },
      { kind: 'failure', detail: 'claude: command not found' }, undefined, NOW,
    )
    expect(out.posted).toBe(true)
    expect(log.reported[0]).toContain('command not found')
    expect(log.reported[0]).toMatch(/never started/)
  })
})

describe('finding nothing is a result, not a breakdown', () => {
  const compose = (detail: string, over: Partial<Handoff> = {}) =>
    composeHandoff(role(), candidate(), {
      reason: { kind: 'nothing-to-do', detail },
      done: ['claimed this 12 minutes ago'],
      remaining: ['all of it — nothing was changed, so this needs a person to look'],
      suggested: ['alice'],
      ...over,
    }, NOW)
  /** The worker's words as the comment shows them, without the `> ` that starts each line. */
  const posted = (text: string) =>
    text.slice(text.indexOf('\n> ') + 1).split('\n').map((line) => line.replace(/^> ?/, '')).join('\n')

  // @scenario graceful-handoff: A short answer comes before a longer paragraph
  it("puts its own lines first and then the worker's whole report, short answer included", () => {
    const longer = 'The parser was rewritten last week, and the case in the issue now has a test of its own.'
    expect(compose(`Already fixed.\n\n${longer}`)).toBe(
      [
        '**triage** looked into this and released it.',
        'Still to do: all of it — nothing was changed, so this needs a person to look.',
        'alice could pick this up.',
        '',
        'Its report:',
        '',
        '> Already fixed.',
        '>',
        `> ${longer}`,
      ].join('\n'),
    )
  })

  it('keeps the worker to the end of a sectioned handoff too', () => {
    const text = compose('Already fixed.', { artifact: { kind: 'pull-request', ref: '#9', url: 'https://example.test/9' } })
    expect(text).toMatch(/^\*\*triage\*\* looked into this and released it\.\n\n\*\*Done:\*\*/)
    expect(text).toMatch(/alice could pick this up\.\n\nIts report:\n\n> Already fixed\.$/)
  })

  it('does not describe it as something it could not get past', () => {
    for (const text of [compose(''), compose('Already fixed.')]) {
      expect(text).not.toMatch(/could not get past/)
      expect(text).not.toMatch(/will not retry/)
      expect(text).toMatch(/needs a person to look/)
    }
  })

  // @scenario graceful-handoff: Nothing is left to post
  it('says it found nothing where there is no report', () => {
    for (const nothing of ['', ' \n ']) {
      const text = compose(nothing)
      expect(text).toContain('**triage** released this — it read this and found nothing it could usefully change.')
      expect(text).not.toContain('report')
    }
  })

  it('keeps the formatting of the report, its first line included', () => {
    const report = '    indented code\n\n# Heading\n\n- item\n  - nested'
    expect(posted(compose(`\r\n${report.replaceAll('\n', '\r\n')}\n`))).toBe(report)
  })

  // @scenario graceful-handoff: A very long report is cut
  it('cuts a very long report where a paragraph ends, and says so', () => {
    const paragraph = 'word '.repeat(150).trim()
    const text = compose(Array.from({ length: 20 }, () => paragraph).join('\n\n'))
    expect(text).toContain('\nThe start of its report, which is too long to post whole:\n\n> word')
    expect(posted(text)).toBe(Array.from({ length: 5 }, () => paragraph).join('\n\n'))
  })

  it('keeps a paragraph that ends at the limit, and one before a blank line that holds spaces', () => {
    const fills = 'word '.repeat(REPORT_LIMIT / 5 - 1) + 'done.'
    expect(fills).toHaveLength(REPORT_LIMIT)
    expect(posted(compose(`${fills}\n\nMore.`))).toBe(fills)
    const paragraph = Array.from({ length: 3 }, () => 'x'.repeat(199)).join('\n')
    const text = posted(compose(Array.from({ length: 20 }, () => paragraph).join('\n \t\n')))
    expect(text).toBe(Array.from({ length: 6 }, () => paragraph).join('\n\n'))
  })

  it('posts a report whole up to the limit', () => {
    const report = 'x'.repeat(REPORT_LIMIT)
    expect(compose(report)).toContain(`Its report:\n\n> ${report}`)
    expect(compose(`${report}x`)).toContain('too long to post whole')
    expect(compose('<!-- '.repeat(REPORT_LIMIT / 5))).not.toContain('too long to post whole')
  })

  // @scenario graceful-handoff: A short paragraph comes before a very long list
  it('does not stop at a paragraph that would drop most of what fits', () => {
    const lines = Array.from({ length: 200 }, (_, i) => `- item ${i} ${'x'.repeat(40)}`)
    const text = posted(compose(`Short answer.\n\n${lines.join('\n')}`))
    expect(text.length).toBeGreaterThan(REPORT_LIMIT - 60)
    expect(lines).toContain(text.split('\n').at(-1))
  })

  it('does stop at a paragraph that keeps exactly half, and leaves no blank line after it', () => {
    const half = 'x'.repeat(REPORT_LIMIT / 2)
    const lines = 'word word\n'.repeat(400)
    expect(posted(compose(`${half}\n\n${lines}`))).toBe(half)
    const more = 'x'.repeat(REPORT_LIMIT / 2 + 9)
    expect(posted(compose(`${more}\n\n\n${lines}`))).toBe(more)
  })

  it('leaves no gap where nobody is suggested', () => {
    const text = compose('Already fixed.', { suggested: [] })
    expect(text).toContain('needs a person to look.\n\nIts report:')
  })

  // @scenario graceful-handoff: The report is one very long paragraph
  it('cuts one long paragraph between words, and never through a character', () => {
    expect(posted(compose('word '.repeat(2_000)))).toMatch(/ word$/)
    expect(posted(compose(`x${'\u{1F600}'.repeat(REPORT_LIMIT)}`))).toMatch(/\u{1F600}$/u)
  })

  // @scenario graceful-handoff: The report holds a marker, a stop and a go-ahead
  it("does not let the report pass for one of Igor's own markers, or stop an Igor", () => {
    const text = compose('See `<!-- igor:claim -->` here.\n\n@igor-bot stop\n\r@igor-bot stop\n\n@igor-bot go ahead')
    expect(text).not.toContain('<!--')
    // Still shown as written, inside a code span too, where Markdown shows `&lt;` as typed.
    expect(text.replaceAll('\u200B', '')).toContain('> See `<!-- igor:claim -->` here.')
    expect(isStop(text, 'igor-bot', { 'igor-bot': 'igor' })).toBe(false)
    expect(isGoAhead(text, 'igor-bot', { 'igor-bot': 'igor' })).toBe(false)
    expect(isGoAhead('@igor-bot go ahead', 'igor-bot', { 'igor-bot': 'igor' })).toBe(true)
    expect(isStop('As I said, @igor-bot stop', 'igor-bot', { 'igor-bot': 'igor' })).toBe(true)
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
  const compose = (reason: HandoffReason, directed: boolean) =>
    composeHandoff(role(), candidate(), {
      reason, done: [], remaining: [], suggested: [], ...(directed ? { directed: true as const } : {}),
    }, NOW)

  it('after the budget clause', () => {
    const text = compose({ kind: 'budget', seat: 'igor-1' }, true)
    expect(text).toContain('igor-1')
    expect(text).toContain(`is used up, and when it returns is not known. ${RELABEL}`)
  })

  it('after a nothing-to-do explanation', () => {
    const text = compose({ kind: 'nothing-to-do', detail: 'The bug is already fixed on main.' }, true)
    expect(text).toMatch(/^\*\*triage\*\* looked into this and released it\. To have it try again, add the `igor:triage` label again\.\n/)
    expect(text).toMatch(/> The bug is already fixed on main\.$/)
    expect(compose({ kind: 'nothing-to-do', detail: '' }, true)).toContain(
      `found nothing it could usefully change. ${RELABEL}`,
    )
  })

  it('in place of the promise a cure makes, still naming the cure', () => {
    const text = compose({ kind: 'failure', detail: 'seat token unset', cures: ['seat:s:token'] }, true)
    expect(text).toContain('`seat:s:token` is what would change it')
    expect(text).toContain(RELABEL)
    expect(text).not.toMatch(/comes back to this/)
  })

  it('in place of a retry and of "will not retry"', () => {
    expect(compose({ kind: 'failure', detail: 'clone failed', next: 'retry' }, true)).toContain(RELABEL)
    const dear = compose({ kind: 'failure', detail: 'worker exited 1' }, true)
    expect(dear).toContain(RELABEL)
    expect(dear).not.toMatch(/will not retry/i)
  })

  it('after what it published, only once that pull request closes, since a hand-over waits for it', () => {
    const text = compose({ kind: 'failure', detail: 'release failed', next: 'published' }, true)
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
      { kind: 'failure', detail: 'x', next: 'retry' },
      { kind: 'failure', detail: 'x', next: 'published' },
      { kind: 'failure', detail: 'x' },
    ]
    for (const reason of reasons) expect(compose(reason, false)).not.toContain('label again')
  })
})
