import { describe, expect, it } from 'vitest'
import type { Candidate, ClaimVerdict, Tracker } from '../src/adapter.js'
import type { Role } from '../src/role.js'
import { checkpoint, claimMessage, claimStuck, claimWithdrawn, handingBack, stillHeld, stoodDownStuck, eligibleAfterStop, stopReceipt, takeClaim, waitingMarker, waitingNotice } from '../src/claiming.js'
import { isGoAhead, isStop } from '../src/signals.js'
import { IGORS } from './igors.js'

const NOW = Date.parse('2026-09-13T12:00:00Z')

const candidate = (over: Partial<Candidate> = {}): Candidate =>
  ({
    id: 'github:o/r#7',
    repo: 'o/r',
    native: '7',
    title: 'A bug',
    assignees: [],
    holders: [],
    labels: [],
    paths: [],
    state: 'open',
    ...over,
  }) as Candidate

const role = (over: Partial<Role> = {}): Role =>
  ({
    name: 'triage',
    settleSeconds: 10,
    cooldownMinutes: 60,
    allow: ['comment'],
    ...over,
  }) as Role

interface Log {
  claimed: string[]
  reported: string[]
  /** Every message `report` was called with, including those the call then refused. */
  reportAttempts: string[]
  released: string[]
  verifiedSince: string[]
}

function tracker(
  verdict: ClaimVerdict,
  opts: {
    claimSticks?: boolean
    /** The assignment the surface recorded before the call failed — the same shape as below. */
    claimThrows?: boolean
    native?: boolean
    /** A surface that is simply down: every call fails, the withdrawal included. */
    reportThrows?: boolean
    /** A write the surface accepted and a client that threw anyway — a timeout, a killed `gh`. */
    reportPostsThenThrows?: boolean
    /** A transient 503, up again by the next call. */
    reportFailsOnce?: boolean
    verifyThrows?: boolean
    releaseThrows?: boolean
  releaseLeavesHolder?: boolean
    holds?: 'single' | 'list'
  } = {},
) {
  const log: Log = { claimed: [], reported: [], reportAttempts: [], released: [], verifiedSince: [] }
  const t: Tracker = {
    name: 'fake',
    nativeHolderField: opts.native ?? true,
    holderField: { holds: opts.holds ?? 'list', distinctFromAssignee: true },
    holder: 'igor:triage',
    holderSetBy: async () => undefined,
    directed: async () => [],
    findLinking: async () => undefined,
    createIssue: async () => 'https://github.com/o/r/issues/100',
    identity: async () => 'igor-bot',
    search: async () => [],
    claim: async (_c, as) => {
      log.claimed.push(as)
      if (opts.claimThrows === true) throw new Error('503 from the tracker')
      return opts.claimSticks ?? true
    },
    commentsSince: async () => [],
    verifyClaim: async (_c, _as, since) => {
      log.verifiedSince.push(since)
      if (opts.verifyThrows === true) throw new Error('503 from the tracker')
      return verdict
    },
    report: async (_c, m) => {
      log.reportAttempts.push(m)
      if (opts.reportThrows === true) throw new Error('503 from the tracker')
      if (opts.reportFailsOnce === true && log.reportAttempts.length === 1) {
        throw new Error('503 from the tracker')
      }
      log.reported.push(m)
      if (opts.reportPostsThenThrows === true) throw new Error('503 from the tracker')
    },
    release: async (_c, as) => {
      if (opts.releaseThrows === true) throw new Error('503 from the tracker')
      log.released.push(as)
      // A surface that answers "still assigned" — the DELETE returned, and the holder field
      // did not clear. Distinct from the throw above, which is the surface not answering.
      return opts.releaseLeavesHolder !== true
    },
    linkage: () => 'Closes #7',
  }
  return { t, log }
}

const opts = { wait: async () => {}, now: () => NOW }

describe('taking a claim', () => {
  // @scenario work-claiming: Claim confirmed
  it('sets the holder field and announces, then confirms', async () => {
    const { t, log } = tracker({ status: 'held' })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)
    expect(r.outcome).toBe('held')
    expect(log.claimed).toEqual(['igor-bot'])
    expect(log.reported).toHaveLength(1)
    expect(log.released).toEqual([])
  })

  it('refuses the work when the tracker did not record the claim', async () => {
    // GitHub accepts an assignment naming a non-collaborator and silently drops it. Proceeding
    // would mean working an item nobody can see is held.
    const { t, log } = tracker({ status: 'held' }, { claimSticks: false })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)
    expect(r.outcome).toBe('refused')
    expect(r.reason).toMatch(/the holder field does not name it/)
    expect(log.reported).toEqual([])
  })

  // @scenario work-claiming: Settle interval configurable
  it('waits the interval the role sets before it verifies the claim', async () => {
    for (const settleSeconds of [10, 45]) {
      const waits: number[] = []
      const { t } = tracker({ status: 'held' })
      const wait = async (ms: number) => void waits.push(ms)
      await takeClaim(t, candidate(), role({ settleSeconds }), 'igor-bot', { ...opts, wait })
      expect(waits).toEqual([settleSeconds * 1000])
    }
  })

  // @scenario work-claiming: Claim lost to an earlier writer
  it('stands down and releases when someone claimed first', async () => {
    const { t, log } = tracker({ status: 'lost', by: 'alice' })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)
    expect(r.outcome).toBe('lost')
    expect(r.reason).toContain('alice')
    expect(log.released).toEqual(['igor-bot'])
  })

  it('releases on a stop too, so nothing is left behind', async () => {
    const { t, log } = tracker({ status: 'stopped', by: 'bob' })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)
    expect(r.outcome).toBe('stopped')
    expect(log.released).toEqual(['igor-bot'])
  })

  it('scans for a stop from before the claim, not from the claim instant', async () => {
    // A stop posted in the same second as the claim is the likeliest one of all — someone
    // reacting to the announcement they just saw — and second-granularity filters would drop it.
    const { t, log } = tracker({ status: 'held' })
    await takeClaim(t, candidate(), role({ settleSeconds: 10 }), 'igor-bot', opts)
    expect(Date.parse(log.verifiedSince[0]!)).toBe(NOW - 10_000)
  })

  it('lets a go-ahead lift a stop for its own claim, never for a hand-over or a checkpoint', async () => {
    const { t } = tracker({ status: 'held' })
    const liftable: (boolean | undefined)[] = []
    const verify = t.verifyClaim.bind(t)
    t.verifyClaim = async (c, as, since, o) => {
      liftable.push(o?.liftable)
      return verify(c, as, since, o)
    }
    const claim = await takeClaim(t, candidate(), role(), 'igor-bot', opts)
    await takeClaim(t, candidate(), role(), 'igor-bot', { ...opts, directed: true })
    await checkpoint(t, claim, 'igor-bot')
    expect(liftable).toEqual([true, false, undefined])
  })

  it('posts no claim message on a surface where the caller announces itself', async () => {
    const { t, log } = tracker({ status: 'held' })
    await takeClaim(t, candidate(), role(), 'igor-bot', { ...opts, announce: false })
    expect(log.reported).toEqual([])
  })

  it('claims by message alone where there is no holder field', async () => {
    const { t, log } = tracker({ status: 'held' }, { native: false })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)
    expect(log.claimed).toEqual([])
    expect(log.reported).toHaveLength(1)
    expect(r.outcome).toBe('held')
  })
})

describe('a claim taken and not finished', () => {
  // The window from the assignment call to the claim being verified. A throw anywhere inside
  // it must not escape `takeClaim`: that leaves the item assigned with nothing said on it —
  // the one state a claim exists to prevent, and an ordinary tracker 503 reaches it. The
  // assignment call is inside, because a surface can apply it and fail on the way home.

  it('releases and refuses when the assignment call itself failed', async () => {
    // The surface can record the holder field and the call still fail on the way home, so a
    // throw from the assignment leaves the item held exactly as a throw after it does.
    const { t, log } = tracker({ status: 'held' }, { claimThrows: true })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('refused')
    expect(log.released).toEqual(['igor-bot'])
    // Nothing had been said at that point, so there is nothing on the item to withdraw.
    expect(log.reported).toEqual([])
  })

  it('releases and refuses when the claim cannot be announced', async () => {
    const { t, log } = tracker({ status: 'held' }, { reportThrows: true })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('refused')
    expect(log.claimed).toEqual(['igor-bot'])
    expect(log.released).toEqual(['igor-bot'])
    // The withdrawal is attempted and goes out over the same call that just failed, so a
    // surface that is down stays silent. Asserted over the attempts, because an empty
    // `reported` is what this fake produces whatever `takeClaim` does.
    expect(log.reportAttempts).toEqual([claimMessage(role(), 'igor-bot'), claimWithdrawn(role())])
    expect(log.reported).toEqual([])
    expect(r.reason).toContain('503')
  })

  it('withdraws where the claim message failed and the surface then recovered', async () => {
    // The withdrawal goes wherever the claim message *may* have landed, so a transient failure
    // leaves a withdrawal on an item nobody saw a claim on. That is the cheaper side of the
    // trade: the other side is a claim message nobody withdraws.
    const { t, log } = tracker({ status: 'held' }, { reportFailsOnce: true })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('refused')
    expect(log.released).toEqual(['igor-bot'])
    expect(log.reported).toEqual([claimWithdrawn(role())])
  })

  it('releases, withdraws and refuses when the claim cannot be verified', async () => {
    const { t, log } = tracker({ status: 'held' }, { verifyThrows: true })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('refused')
    expect(log.released).toEqual(['igor-bot'])
    // The claim comment did land, so the item carries "working on it" over an unassigned
    // issue unless the release says otherwise.
    expect(log.reported[0]).toContain('picked this up')
    expect(log.reported[1]).toBe(claimWithdrawn(role()))
  })

  it('still refuses where there is no holder field to release', async () => {
    const { t, log } = tracker({ status: 'held' }, { native: false, verifyThrows: true })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('refused')
    expect(log.claimed).toEqual([])
    // Released even though no holder field was ever set: the surface may express a release
    // some other way, and the adapter is the only thing that knows.
    expect(log.released).toEqual(['igor-bot'])
    expect(log.reported[1]).toBe(claimWithdrawn(role()))
  })

  it('withdraws a claim message the surface took before the call failed', async () => {
    // A write the tracker accepted and a client that threw on the way home. The comment is on
    // the item, so leaving it unwithdrawn tells everyone to stand off an item nobody holds.
    const { t, log } = tracker({ status: 'held' }, { reportPostsThenThrows: true })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('refused')
    expect(log.released).toEqual(['igor-bot'])
    expect(log.reported[0]).toContain('picked this up')
    expect(log.reported[1]).toBe(claimWithdrawn(role()))
  })

  it('says the claim is still held when the release itself failed', async () => {
    // The withdrawal reads "has released it". Where the release was refused too, the item is
    // still assigned, and a run record repeating the withdrawal's claim leaves nobody to
    // notice the name left on it.
    const { t, log } = tracker({ status: 'held' }, { verifyThrows: true, releaseThrows: true })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('refused')
    expect(log.released).toEqual([])
    expect(r.reason).toContain('still held')
    expect(r.reason).not.toMatch(/was released/)
  })

  it('releases before it withdraws, so nothing reads "released" while the item is still held', async () => {
    // Between the two calls the item is briefly assigned, and the withdrawal says it has been
    // released. Releasing first closes that window — and buys only that: where the release is
    // refused the withdrawal posts anyway and is wrong until someone reads the run's record.
    //
    // `handOffFrom` orders these the other way on purpose, because a handoff explains an item
    // that stays claimed. Aligning the two would break one of them.
    const order: string[] = []
    const { t } = tracker({ status: 'held' }, { verifyThrows: true })
    const spy: Tracker = {
      ...t,
      report: async (_c, m) => { order.push(m === claimWithdrawn(role()) ? 'withdraw' : 'announce') },
      release: async () => { order.push('release'); return true },
    }
    await takeClaim(spy, candidate(), role(), 'igor-bot', opts)

    expect(order).toEqual(['announce', 'release', 'withdraw'])
  })

  it('says the item is stuck, not released, where the surface still shows the holder', async () => {
    // The withdrawal reads "has released it". Where the release returned and the holder field
    // did not clear, that sentence is false on an item somebody is looking at.
    const { t, log } = tracker({ status: 'held' }, { verifyThrows: true, releaseLeavesHolder: true })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('refused')
    expect(log.reported[1]).toBe(claimStuck(role()))
    expect(log.reported[1]).not.toBe(claimWithdrawn(role()))
    expect(r.reason).toContain('still held')
  })

  it('says the item is stuck where the release did not answer at all', async () => {
    const { t, log } = tracker({ status: 'held' }, { verifyThrows: true, releaseThrows: true })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('refused')
    expect(log.reported[1]).toBe(claimStuck(role()))
  })

  it('withdraws rather than sticking where the release did clear the holder', async () => {
    // The negative pole for both of the above: a released claim must not read as stuck, or
    // every failed claim would ask a person to unassign an item nobody holds.
    const { t, log } = tracker({ status: 'held' }, { verifyThrows: true })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('refused')
    expect(log.reported[1]).toBe(claimWithdrawn(role()))
    expect(log.released).toEqual(['igor-bot'])
  })

  it('leaves a claim that verified cleanly exactly as it was', async () => {
    // The negative pole: none of the above may fire on the ordinary path.
    const { t, log } = tracker({ status: 'held' })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('held')
    expect(log.released).toEqual([])
    expect(log.reported).toHaveLength(1)
  })
})

describe('standing down when the release does not take', () => {
  it('hands the stop back for correction rather than writing above the receipt', async () => {
    // The receipt is posted by the caller and says the claim was released. Correcting it here
    // would put the correction above the sentence it answers, so the flag goes back instead
    // and `runItem` posts after its own receipt.
    const { t, log } = tracker({ status: 'stopped', by: 'alice' }, { releaseLeavesHolder: true })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('stopped')
    expect(r.releaseStuck).toBe(true)
    expect(log.reported).toEqual([claimMessage(role(), 'igor-bot')])
  })

  it('reports a clear holder field as nothing for the caller to correct', async () => {
    const { t } = tracker({ status: 'stopped', by: 'alice' })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.releaseStuck).toBeUndefined()
  })

  it('speaks at all on a lost claim it could not give up', async () => {
    // Standing down silently is right only while the release works: otherwise the item shows
    // two holders and accounts for neither, and `cli.ts`'s silence warning excludes `lost`.
    const { t, log } = tracker({ status: 'lost', by: 'bob' }, { releaseLeavesHolder: true })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(r.outcome).toBe('lost')
    expect(log.reported.at(-1)).toBe(stoodDownStuck(role()))
  })

  it('says nothing extra where the release did clear the holder', async () => {
    // The pole: a clean stand-down must stay silent, or every lost item gains a comment.
    const { t, log } = tracker({ status: 'lost', by: 'bob' })
    await takeClaim(t, candidate(), role(), 'igor-bot', opts)

    expect(log.reported).toEqual([claimMessage(role(), 'igor-bot')])
  })
})

describe('the claim message', () => {
  it('names the Igor and tells anyone how to stop it', () => {
    const m = claimMessage(role(), 'igor-bot')
    expect(m).toContain('triage')
    expect(m).toMatch(/stop/i)
    expect(m).toMatch(/anyone/i)
  })

  it('names the account too when it differs, since one account may serve several Igors', () => {
    expect(claimMessage(role(), 'acme-igor')).toContain('acme-igor')
  })
})

describe('the withdrawal message', () => {
  it('is the approved wording, to the character', () => {
    // Pinned literally. Every other assertion on this message compares it against the
    // function that produced it, so both sides move together and a rewording is invisible.
    expect(claimWithdrawn(role())).toBe(
      '**triage** could not finish taking this and has released it. ' +
        'Nothing was done, so there is nothing to clean up.',
    )
  })
})

describe('checkpoints during long execution', () => {
  it('always re-scans from the original claim, never from the last check', async () => {
    // Scanning forward from the previous checkpoint leaves a gap a stop can fall into.
    const { t, log } = tracker({ status: 'held' })
    const claim = await takeClaim(t, candidate(), role(), 'igor-bot', opts)
    await checkpoint(t, claim, 'igor-bot')
    await checkpoint(t, claim, 'igor-bot')
    const [, first, second] = log.verifiedSince
    expect(first).toBe(second)
    expect(Date.parse(first!)).toBeLessThan(Date.parse(claim.claimedAt))
  })

  it('surfaces a stop found mid-execution', async () => {
    const { t } = tracker({ status: 'stopped', by: 'carol', reason: 'stop — wrong issue' })
    const claim = { candidate: candidate(), claimedAt: new Date(NOW).toISOString() } as never
    expect((await checkpoint(t, claim, 'igor-bot')).status).toBe('stopped')
  })
})

describe('stop is unconditional', () => {
  it('is honoured from someone who has never touched the repository', () => {
    // No permission check exists to fail: recognition is textual and takes no identity of the
    // speaker into account beyond who is being addressed.
    expect(isStop('stop', 'igor-bot', IGORS)).toBe(true)
    expect(isStop('@igor-bot stop', 'igor-bot', IGORS)).toBe(true)
  })

  it('takes no configuration, so nothing can disable it', () => {
    // The signature is the guarantee: there is no options parameter to pass a policy through.
    // The one input beyond the text and the Igor says which names are Igors, and that can only
    // widen a stop: a name that is no Igor counts as no name, which stops every Igor.
    expect(isStop.length).toBe(3)
    for (const accounts of [{}, { 'igor-other': 'igor' as const }, { 'igor-other': 'other' as const }]) {
      expect(isStop('stop', 'igor-bot', accounts)).toBe(true)
      expect(isStop('stop @igor-bot', 'igor-bot', accounts)).toBe(true)
    }
  })

  it('still does not fire on two people talking to each other', () => {
    expect(isStop('@alice stop doing that', 'igor-bot', IGORS)).toBe(false)
    expect(isStop('this will stop working soon', 'igor-bot', IGORS)).toBe(false)
  })

  it('does not read a hyphenated word as the verb', () => {
    // A word boundary matches before a hyphen, so `stop-gap` read as a stop. Harmless while
    // this only fired inside a claim; it now gates items nobody has claimed.
    expect(isStop('Stop-gap until the real fix lands', 'igor-bot', IGORS)).toBe(false)
    expect(isStop('@igor-bot stop-gap measures are fine', 'igor-bot', IGORS)).toBe(false)
    expect(isStop('stop. I will take it from here', 'igor-bot', IGORS)).toBe(true)
  })
})

describe('a stop that names an Igor', () => {
  // Decided by Adam, 2026-10-11: a bare stop stops every Igor on the item; one that names Igors
  // stops only those.
  it('stops only the Igors it names', () => {
    expect(isStop('stop @igor-backend, frontend will take this', 'igor-frontend[bot]', IGORS)).toBe(false)
    expect(isStop('stop @igor-backend, frontend will take this', 'igor-backend[bot]', IGORS)).toBe(true)
    expect(isStop('stop @igor-backend and @igor-frontend', 'igor-frontend[bot]', IGORS)).toBe(true)
    expect(isStop('stop @igor-frontend[bot]', 'igor-frontend[bot]', IGORS)).toBe(true)
  })

  it('still stops everyone where it names nobody', () => {
    expect(isStop('stop', 'igor-frontend[bot]', IGORS)).toBe(true)
    expect(isStop('stop, I have got this', 'igor-frontend[bot]', IGORS)).toBe(true)
    expect(isStop('stop. I will take it from here', 'igor-frontend[bot]', IGORS)).toBe(true)
  })

  it('keeps the addressed form and its boundaries', () => {
    expect(isStop('@igor-frontend stop', 'igor-frontend[bot]', IGORS)).toBe(true)
    expect(isStop('@code-reviewer stop', 'reviewer[bot]', IGORS)).toBe(false)
    expect(isStop('stop @code-reviewer', 'reviewer[bot]', IGORS)).toBe(false)
  })
})

describe('the stop receipt', () => {
  it('names who stopped it and what exists', () => {
    const r = stopReceipt(role(), { status: 'stopped', by: 'dana' }, 'draft PR #12')
    expect(r).toContain('dana')
    expect(r).toContain('#12')
  })

  it('says plainly when nothing was produced', () => {
    expect(stopReceipt(role(), { status: 'stopped' })).toMatch(/nothing to clean up/i)
  })
})

describe('what may follow a stop', () => {
  const said = (...bodies: string[]) => async () => bodies.map((body) => ({ body, at: '', accounts: IGORS }))
  const base = {
    candidate: candidate(),
    stoppedAt: new Date(NOW - 30 * 60000).toISOString(),
    cooldownMinutes: 60,
    since: said(),
    identity: 'igor-bot',
    now: NOW,
  }

  it('waits out the cooldown and says how long is left', async () => {
    const e = await eligibleAfterStop(base)
    expect(e.eligible).toBe(false)
    expect(e.reason).toContain('30 minutes left')
  })

  it('stays out where the go-ahead names only another Igor', async () => {
    const e = await eligibleAfterStop({ ...base, since: said('go ahead @igor-other') })
    expect(e.eligible).toBe(false)
    expect((await eligibleAfterStop({ ...base, since: said('go ahead @igor-bot') })).eligible).toBe(true)
  })

  it('becomes eligible once the cooldown elapses and nobody took it', async () => {
    expect((await eligibleAfterStop({ ...base, cooldownMinutes: 20 })).eligible).toBe(true)
  })

  it('stays out when a human assigned themselves', async () => {
    const e = await eligibleAfterStop({ ...base, candidate: candidate({ assignees: ['alice'] }), cooldownMinutes: 0 })
    expect(e.eligible).toBe(false)
    expect(e.reason).toContain('alice')
  })

  it('ignores its own name among the assignees', async () => {
    const e = await eligibleAfterStop({
      ...base,
      candidate: candidate({ assignees: ['igor-bot'] }),
      cooldownMinutes: 0,
    })
    expect(e.eligible).toBe(true)
  })

  it('short-circuits the cooldown on an explicit go-ahead', async () => {
    const e = await eligibleAfterStop({ ...base, since: said('go ahead') })
    expect(e.eligible).toBe(true)
    expect(e.reason).toMatch(/carry on/)
  })

  it('keeps waiting when people are talking but nobody said to carry on', async () => {
    // The difference from a handoff, which any reply lifts: a stop asked for silence, and a
    // conversation about the item is not permission to rejoin it.
    const e = await eligibleAfterStop({ ...base, since: said('why is this broken', 'no idea') })
    expect(e.eligible).toBe(false)
  })

  it('does not let a go-ahead override a human who took the item', async () => {
    // The person holding it outranks a passing remark; otherwise an Igor could talk its way
    // back onto work somebody else is now doing.
    const e = await eligibleAfterStop({
      ...base,
      candidate: candidate({ assignees: ['alice'] }),
      since: said('go ahead'),
    })
    expect(e.eligible).toBe(false)
  })

  it('reads the comments only inside the cooldown, which is the cost bound', async () => {
    // A go-ahead can only make an item eligible sooner, so a verdict the item's own fields
    // already settled needs no request — which is every cycle in the steady state.
    let asked = 0
    const counted = async () => {
      asked += 1
      return []
    }
    await eligibleAfterStop({ ...base, since: counted, cooldownMinutes: 20 })
    await eligibleAfterStop({ ...base, since: counted, candidate: candidate({ assignees: ['alice'] }) })
    expect(asked).toBe(0)

    await eligibleAfterStop({ ...base, since: counted })
    expect(asked).toBe(1)
  })
})

describe('go-ahead recognition', () => {
  it('accepts the ordinary ways of saying it', () => {
    for (const s of ['go ahead', 'resume', 'carry on', 'continue', 'all yours', '@igor-bot go ahead']) {
      expect(isGoAhead(s, 'igor-bot', IGORS)).toBe(true)
    }
  })

  it('does not fire on a remark about the work itself', () => {
    expect(isGoAhead('we should go ahead with the redesign', 'igor-bot', IGORS)).toBe(false)
    expect(isGoAhead('I will continue this tomorrow', 'igor-bot', IGORS)).toBe(false)
  })
})

describe('the messages that name the label', () => {
  // Wording carried verbatim from one-claiming-surface's task 3.6a, approved by the reviewer.
  it('says so where the claim could not be finished or released', () => {
    expect(claimStuck(role())).toBe(
      '**triage** could not finish taking this and could not release it either, so it still carries ' +
        'its `igor:triage` label. Nothing was done. Remove the label to let another run pick it up.',
    )
  })

  it('corrects a release that did not take', () => {
    expect(stillHeld(role())).toBe(
      'This still carries the `igor:triage` label — releasing it did not take. Remove the label to free it.',
    )
  })

  it('says so where it stood down and could not remove its label', () => {
    expect(stoodDownStuck(role())).toBe(
      '**triage** stood down here, and could not remove its own `igor:triage` label. Remove the label to free it.',
    )
  })
})

describe('an item a person handed to this Igor', () => {
  it('is not written again, waits no settle interval, and still posts the claim message', async () => {
    const { t, log } = tracker({ status: 'held' })
    let waited = false
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', {
      ...opts,
      directed: true,
      wait: async () => {
        waited = true
      },
    })
    expect(r.outcome).toBe('held')
    expect(log.claimed).toEqual([])
    expect(waited).toBe(false)
    expect(log.reported).toEqual([claimMessage(role(), 'igor-bot')])
  })

  it('still stands down where the person took it back before the claim', async () => {
    const { t } = tracker({ status: 'stopped', by: 'alice', reason: 'removed the igor:triage label' })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', { ...opts, directed: true })
    expect(r.outcome).toBe('stopped')
  })
})

describe('losing on a holder field that holds one value', () => {
  // @scenario work-claiming: Losing Igor leaves a single-valued field alone
  it("replies and changes nothing, since the field names the winner", async () => {
    const { t, log } = tracker({ status: 'lost', by: 'other-agent' }, { holds: 'single' })
    const r = await takeClaim(t, candidate(), role(), 'igor-bot', opts)
    expect(r.outcome).toBe('lost')
    expect(log.released).toEqual([])
    expect(log.reported.at(-1)).toBe(handingBack(role()))
  })

  // @scenario work-claiming: Losing Igor removes itself from a list
  it('removes only its own entry on a list', async () => {
    const { t, log } = tracker({ status: 'lost', by: 'other-igor[bot]' })
    await takeClaim(t, candidate(), role(), 'igor-bot', opts)
    expect(log.released).toEqual(['igor-bot'])
    expect(log.reported).not.toContain(handingBack(role()))
  })

  it('still removes itself on a stop', async () => {
    const { t, log } = tracker({ status: 'stopped', by: 'alice' }, { holds: 'single' })
    await takeClaim(t, candidate(), role(), 'igor-bot', opts)
    expect(log.released).toEqual(['igor-bot'])
  })
})

describe('the waiting notice', () => {
  it('names the holding Igor and how to hand the item over, and carries its marker', () => {
    const text = waitingNotice(role({ name: 'frontend' }), ['igor:backend'])
    expect(text).toContain('**frontend** was asked to take this, but `igor:backend` holds it.')
    expect(text).toContain('Removing that label hands it to **frontend**.')
    expect(text).toContain(waitingMarker(['igor:backend']))
  })

  it('marks the same holders the same way, whatever their order', () => {
    expect(waitingMarker(['igor:b', 'igor:a'])).toBe(waitingMarker(['igor:a', 'igor:b']))
  })
})

describe('what may follow a stop, with a holder field distinct from the assignee', () => {
  const holding = { holder: 'igor:triage', distinctFromAssignee: true }
  const base = {
    stoppedAt: new Date(NOW - 5 * 60000).toISOString(),
    cooldownMinutes: 0,
    since: async () => [],
    identity: 'igor-bot',
    now: NOW,
    holding,
  }

  it('leaves the item to a person who assigned themselves after the stop', async () => {
    const e = await eligibleAfterStop({ ...base, candidate: candidate({ assignees: ['alice'] }) })
    expect(e.eligible).toBe(false)
  })

  it('takes it back where a person also handed it to this Igor', async () => {
    const e = await eligibleAfterStop({ ...base, candidate: candidate({ assignees: ['alice'], holders: ['igor:triage'] }) })
    expect(e.eligible).toBe(true)
  })

  it("leaves it to another Igor whose label is on it", async () => {
    const e = await eligibleAfterStop({ ...base, candidate: candidate({ holders: ['igor:backend'] }) })
    expect(e.eligible).toBe(false)
  })
})
