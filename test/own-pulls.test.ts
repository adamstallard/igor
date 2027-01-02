import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Candidate, Comment, HolderSetting, InFlight, Tracker } from '../src/adapter.js'
import type { PullReading } from '../src/phases.js'
import type { Role } from '../src/role.js'
import { at, igorCommit, pullHost, review, specification, type FakeHost } from './pulls.js'

const stored = vi.hoisted(() => new Map<string, unknown>())
vi.mock('../src/state.js', () => ({
  readState: async (_repo: string, path: string) => stored.get(path),
  writeState: async (_repo: string, path: string, value: unknown) => (stored.set(path, value), true),
  appendRecord: async () => undefined,
}))

const { planCycle } = await import('../src/loop.js')
const { HANDED_BACK_MARKER, handOffFrom } = await import('../src/handoff.js')
const { CATCH_UP_MARKER, CLAIM_MARKER, RECEIPT_MARKER } = await import('../src/claiming.js')
const { defer, NO_DEFERRALS, STATE_PATH: DEFERRALS } = await import('../src/deferred.js')
const { STATE_PATH: MARKS } = await import('../src/discovery.js')
type HandoffReason = import('../src/handoff.js').HandoffReason
type ExecutionResult = import('../src/execute.js').ExecutionResult
type Triage = typeof import('../src/triage.js').triageBatch

afterEach(() => stored.clear())

const LABEL = 'igor:frontend'
const NOW = Date.parse(at(120))

const item = (over: Partial<Candidate> = {}): Candidate => ({
  id: 'github:o/r#31', tracker: 'github', repo: 'o/r', native: '31', url: 'https://x/31', title: 'Export invoices',
  body: '', author: 'reporter', state: 'open', labels: [], assignees: [], holders: [], paths: [],
  createdAt: at(0), updatedAt: at(0), ageDays: 0, idleDays: 0, ...over,
})
const labelled = (over: Partial<Candidate> = {}): Candidate => item({ labels: [LABEL], holders: [LABEL], ...over })
const inFlight: InFlight = {
  kind: 'pull-request', ref: '#71', url: 'https://x/71', draft: false, author: 'igor-bot', mergeable: 'clean',
  branch: 'igor/frontend/31-export', base: 'main',
}

const role = (over: Partial<Role> = {}): Role => ({
  name: 'frontend', workflow: 'two-phase', sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue' }],
  lane: {}, instructions: [], reviewers: ['rev'], allow: ['pr'], settleSeconds: 0, cooldownMinutes: 60, pollMinutes: 10, ...over,
}) as unknown as Role

interface World {
  /** What the role's query returns. */
  found?: Candidate[]
  setting?: HolderSetting | (() => never)
  spoken?: Comment[]
  role?: Partial<Role>
  preview?: boolean
}
const said = (author: string, minute: number, body: string): Comment => ({ author, at: at(minute), body, accounts: {} })
const byPerson = (minute: number): HolderSetting => ({ self: false, by: 'adam', at: at(minute) })

async function plan(host: FakeHost, on: Candidate, world: World = {}) {
  const asked: string[] = []
  const triage = (async (cs: readonly Candidate[]) => {
    asked.push(...cs.map((c) => c.id))
    return {
      results: cs.map((candidate) => ({ candidate, verdict: { outcome: 'proceed', reason: 'fine', stage: 'model' } })),
      failures: [], costUsd: 0, costUnreported: 0,
    }
  }) as unknown as Triage
  const tracker = {
    name: 'github', holder: LABEL, holderField: { holds: 'list', distinctFromAssignee: true }, nativeHolderField: true,
    search: async () => world.found ?? [],
    directed: async () => (on.holders.includes(LABEL) ? [on] : []),
    holderSetBy: async () => (typeof world.setting === 'function' ? world.setting() : world.setting),
    commentsSince: async (_c: Candidate, since: string) => (world.spoken ?? []).filter((c) => Date.parse(c.at) >= Date.parse(since)),
    linkage: (c: Candidate) => `Closes #${c.native}`, reference: (c: Candidate) => `Answers #${c.native}`,
  } as unknown as Tracker
  const report = await planCycle(
    { tracker, twoPhase: { pulls: host }, codeHost: {}, trees: {}, destination: 'o/state' } as never, role(world.role),
    { now: NOW, identity: 'igor-bot', triage, ...(world.preview === undefined ? {} : { preview: world.preview }) },
  )
  return {
    report, asked,
    started: report.toContinue.map((c) => c.reason.split(': ')[1]),
    claimed: report.toClaim.map((c) => c.start?.from),
  }
}

const approved = (over: Partial<PullReading> = {}) => specification({ reviews: [review('900', 'ann', 'approved', 's1', 20)], ...over })
const built = (over: Partial<PullReading> = {}) => specification({
  commits: [igorCommit('s1', 10, ['base'], 'one'), igorCommit('b1', 40, ['s1'], 'two')], head: 'b1',
  requests: [{ reviewer: 'rev', kind: 'requested', at: at(41) }], ...over,
})

describe('a run on an open two-phase pull request', () => {
  // @scenario two-phase-workflow: An approval on an old item starts phase two
  it('needs no triage, no query and no watermark, and passes the age limit', async () => {
    stored.set(MARKS, { watermarks: {} })
    const old = item({ ageDays: 400 })
    const r = await plan(pullHost(old, [approved()]), old, { role: { lane: { age: { maxDays: 30 } } } })
    expect(r.started).toEqual(['phase-two'])
    expect(r.report.toContinue[0]!.start).toEqual({ from: 'pull-request' })
    expect(r.asked).toEqual([])
    expect(r.claimed).toEqual([])
  })

  it('is queued once, and the item is neither triaged nor caught up as a one-phase one', async () => {
    const found = item({ inFlight: { ...inFlight, mergeable: 'conflicting' } })
    const r = await plan(pullHost(found, [specification({ mergeable: 'conflicting' })]), found, { found: [found] })
    expect(r.started).toEqual(['catch-up'])
    expect(r.report.toCatchUp).toEqual([])
    expect(r.asked).toEqual([])
  })

  // @scenario two-phase-workflow: A clean merge of the base keeps an approval
  it('starts on an approval that only a clean merge of the base followed', async () => {
    const merge = { sha: 'm1', parents: ['s1', 'base2'], message: 'Merge', own: false, at: at(30), onBranch: true }
    const pull = (): PullReading => approved({ commits: [igorCommit('s1', 10, ['base'], 'one'), merge], head: 'm1' })
    expect((await plan(pullHost(item(), [pull()], { clean: ['m1'] }), item())).started).toEqual(['phase-two'])
    expect((await plan(pullHost(item(), [pull()]), item())).started).toEqual([])
  })

  // @scenario two-phase-workflow: An approval after the role became one-phase starts nothing
  it('does not start for a role that became one-phase', async () => {
    const found = item({ inFlight })
    const host = pullHost(found, [approved()])
    const r = await plan(host, found, { found: [found], role: { workflow: 'one-phase' } })
    expect(r.started).toEqual([])
    expect(r.report.skipped.map((s) => s.reason)).toEqual(['work already in flight: #71'])
    expect(host.wrote).toEqual([])
  })

  // @scenario two-phase-workflow: A one-phase run's pull request is never a specification
  it('does not start on a pull request of a one-phase run', async () => {
    const plain = { ...igorCommit('s1', 10, ['base'], 'one'), message: 'Work' }
    const found = item({ inFlight })
    const host = pullHost(found, [approved({ commits: [plain] })])
    const r = await plan(host, found, { found: [found] })
    expect(r.started).toEqual([])
    expect(r.report.skipped.map((s) => s.reason)).toEqual(['work already in flight: #71'])
    expect(host.wrote).toEqual([])
  })

  // @scenario two-phase-workflow: A catch-up of an older pull request is not a two-phase run
  it('leaves the catch-up of a one-phase pull request a one-phase run', async () => {
    const plain = { ...igorCommit('s1', 10, ['base'], 'one'), message: 'Work' }
    const found = item({ inFlight: { ...inFlight, mergeable: 'conflicting' } })
    const r = await plan(pullHost(found, [specification({ commits: [plain], mergeable: 'conflicting' })]), found, { found: [found] })
    expect([r.started, r.report.toCatchUp.map((c) => c.candidate.id)]).toEqual([[], [found.id]])
  })

  // @scenario two-phase-workflow: A stop holds phase two back
  it('waits for a stop on the item', async () => {
    const host = pullHost(item(), [approved()])
    expect((await plan(host, item(), { spoken: [said('bob', 90, 'stop')] })).started).toEqual([])
    expect((await plan(host, item(), { spoken: [said('bob', 50, 'stop')] })).started).toEqual(['phase-two'])
  })

  // @scenario work-claiming: A lifted stop does not restore a hand-over
  it('stays behind the lane or an assignee where a stop cancelled the hand-over', async () => {
    const lane = { lane: { labels: { includes: [['ui']] } } }
    for (const [on, over] of [[labelled(), lane], [labelled({ assignees: ['carol'] }), {}]] as const) {
      for (const spoken of [[said('bob', 50, 'stop')], [said('bob', 50, 'stop'), said('igor-bot', 51, RECEIPT_MARKER)]]) {
        const r = await plan(pullHost(on, [approved()]), on, { role: over, setting: byPerson(30), spoken })
        expect(r.started).toEqual([])
      }
    }
  })

  it('waits while another Igor holds the item, and while the item is closed', async () => {
    for (const on of [item({ holders: ['igor:api'] }), item({ state: 'closed' })]) {
      const host = pullHost(on, [approved({ requests: [] })])
      expect((await plan(host, on)).started).toEqual([])
      expect(host.wrote).toEqual([])
    }
  })

  it('waits for a person to answer the handoff of an earlier one', async () => {
    stored.set(DEFERRALS, defer(NO_DEFERRALS, item(), 'nothing to build', Date.parse(at(60))))
    const host = pullHost(item(), [approved()])
    expect((await plan(host, item())).started).toEqual([])
    expect((await plan(host, item(), { spoken: [said('bob', 70, 'try again')] })).started).toEqual(['phase-two'])
  })

  // @scenario two-phase-workflow: A new change request lifts the deferral
  it('starts for a review from after that handoff', async () => {
    stored.set(DEFERRALS, defer(NO_DEFERRALS, item(), 'nothing to build', Date.parse(at(60))))
    const reviews = [review('900', 'ann', 'approved', 's1', 20), review('901', 'bob', 'changes-requested', 's1', 70)]
    expect((await plan(pullHost(item(), [specification({ reviews })]), item())).started).toEqual(['revision'])
  })

  it('names an access that was not read in each cycle, because that holds the build back', async () => {
    const reviews = [review('900', 'ann', 'approved', 's1', 20), review('901', 'bob', 'changes-requested', 's1', 21)]
    const host = pullHost(item(), [specification({ reviews })], { broken: (call) => call === 'canPush bob' })
    for (let cycle = 0; cycle < 2; cycle += 1) {
      const r = await plan(host, item())
      expect(r.started).toEqual([])
      expect(r.report.failures).toEqual([
        'github:o/r#31: could not read whether bob may push to o/r, so no review of theirs counts: no answer to canPush bob',
      ])
    }
    expect(host.wrote).toEqual([])
  })

  it('starts nothing new on the item where the cycle could not list the open pull requests', async () => {
    for (const on of [item(), labelled()]) {
      const host = pullHost(on, [approved()], { broken: (call) => call === 'openOwn o/r' })
      const r = await plan(host, on, { found: [on], setting: byPerson(30) })
      expect([r.asked, r.claimed, r.started]).toEqual([[], [], []])
    }
  })

  it('leaves the item alone where its pull request could not be read', async () => {
    const found = item({ inFlight: { ...inFlight, mergeable: 'conflicting' } })
    for (const call of ['openOwn o/r', 'ownFor github:o/r#31', 'read 71']) {
      const r = await plan(pullHost(found, [approved()], { broken: (c) => c === call }), found, { found: [found] })
      expect([r.started, r.report.toCatchUp, r.asked, r.report.failures.length]).toEqual([[], [], [], 1])
    }
  })
})

describe('a review that the lane or an assignee holds back', () => {
  const lane = { lane: { labels: { includes: [['ui']] } } }

  // @scenario two-phase-workflow: An item no query returns is still built
  it('starts a run where the lane admits the item', async () => {
    const on = item({ labels: ['ui'] })
    expect((await plan(pullHost(on, [approved()]), on, { role: lane })).started).toEqual(['phase-two'])
  })

  // @scenario two-phase-workflow: An approval on an item outside the lane
  // @scenario two-phase-workflow: A label the lane excludes holds phase two back
  it('gets one reply that names the label', async () => {
    const host = pullHost(item(), [approved()])
    expect((await plan(host, item(), { role: lane })).started).toEqual([])
    expect((await plan(host, item(), { role: lane })).started).toEqual([])
    expect(host.comments).toEqual([
      '@ann [This review](https://x/71#pullrequestreview-900) starts nothing yet, because the item is outside my lane: ' +
        '` carries none of the required labels: ui `. To have me act on it, hand #31 to me: add my label.\n\n' +
        '<!-- igor:reply held 900 -->',
    ])

    const excluded = item({ labels: ['wontfix'] })
    const other = pullHost(excluded, [approved()])
    expect((await plan(other, excluded, { role: { lane: { labels: { excludes: ['wontfix'] } } } as never })).started).toEqual([])
    expect(other.comments[0]).toContain('` excluded by label: wontfix `')
  })

  // @scenario two-phase-workflow: An approval on an issue assigned to a person
  it('gets one reply that names the assignee', async () => {
    const on = item({ assignees: ['carol'] })
    const host = pullHost(on, [approved()])
    expect((await plan(host, on)).started).toEqual([])
    expect(host.comments[0]).toContain('because the item is assigned to ` carol `')
  })

  // @scenario two-phase-workflow: A hand-over after the reply starts the run
  it('starts a run once a person adds the label, with no reply and no waiting comment', async () => {
    const on = labelled({ assignees: ['carol'] })
    const host = pullHost(on, [approved()])
    const r = await plan(host, on, { role: lane, setting: byPerson(30) })
    expect(r.started).toEqual(['phase-two'])
    expect(r.report.waiting).toEqual([])
    expect(host.comments).toEqual([])
  })

  it('is not lifted by a label that the Igor left behind, or by one whose setter was not read', async () => {
    const on = labelled()
    const host = pullHost(on, [approved()])
    expect((await plan(host, on, { role: lane, setting: { self: true, by: 'igor-bot', at: at(30) } })).started).toEqual([])
    expect(host.comments).toHaveLength(1)

    const unread = pullHost(on, [approved()])
    const r = await plan(unread, on, { role: lane, setting: () => { throw new Error('down') } })
    expect([r.started, unread.wrote, r.report.failures.length]).toEqual([[], [], 2])
  })

  it('does not hold back a catch-up by the lane, but by an assignee', async () => {
    const conflict = (): PullReading => specification({ mergeable: 'conflicting' })
    expect((await plan(pullHost(item(), [conflict()]), item(), { role: lane })).started).toEqual(['catch-up'])
    const on = item({ assignees: ['carol'] })
    expect((await plan(pullHost(on, [conflict()]), on)).started).toEqual([])
  })
})

describe('a hand-over while the pull request is open', () => {
  // @scenario two-phase-workflow: A label added while the specification's pull request is open
  it('gets one comment, which promises nothing after the merge', async () => {
    const on = labelled({ inFlight })
    const r = await plan(pullHost(on, [specification()]), on, { setting: byPerson(30) })
    const link = '[#71](https://x/71)'
    expect(r.report.waiting.map((w) => w.notice)).toEqual([
      `**frontend** is already working on this issue in ${link}. Adding its label while ${link} is open starts nothing, ` +
        `and that label still won't count after ${link} is merged. If ${link} is a specification, someone with write ` +
        'access can approve it in a review, and **frontend** builds it.\n\n<!-- igor:waiting #71 -->',
    ])
    const again = await plan(pullHost(on, [specification()]), on, {
      setting: byPerson(30), spoken: [said('igor-bot', 31, r.report.waiting[0]!.notice!)],
    })
    expect([again.report.waiting, again.claimed]).toEqual([[], []])
  })

  it('gets the comment too where a review starts the run without it', async () => {
    const on = labelled()
    const r = await plan(pullHost(on, [approved()]), on, { setting: byPerson(30) })
    expect([r.started, r.report.waiting.length]).toEqual([['phase-two'], 1])
  })

  it('gets the comment beside a catch-up, unless the catch-up waited for it', async () => {
    const conflict = (): PullReading => specification({ mergeable: 'conflicting' })
    const outside = labelled()
    const role = { lane: { labels: { includes: [['ui']] } } }
    const r = await plan(pullHost(outside, [conflict()]), outside, { role, setting: byPerson(30) })
    expect([r.started, r.report.waiting.length]).toEqual([['catch-up'], 1])
    const assigned = labelled({ assignees: ['carol'] })
    const waited = await plan(pullHost(assigned, [conflict()]), assigned, { setting: byPerson(30) })
    expect([waited.started, waited.report.waiting.length]).toEqual([['catch-up'], 0])
  })

  it('gets no comment where it frees a review that waits behind a catch-up', async () => {
    const reviews = [review('901', 'bob', 'changes-requested', 's1', 20)]
    const host = pullHost(labelled(), [specification({ mergeable: 'conflicting', reviews })])
    const r = await plan(host, labelled(), { role: { lane: { labels: { includes: [['ui']] } } }, setting: byPerson(30) })
    expect([r.started, r.report.waiting]).toEqual([['catch-up'], []])
  })

  it('is not asked for, and gets its comment, where an approval waits behind a conflict that ends it', async () => {
    const outside = { lane: { labels: { includes: [['ui']] } } }
    const host = pullHost(item(), [approved({ mergeable: 'conflicting' })])
    await plan(host, item(), { role: outside })
    expect(host.comments).toEqual([])
    const r = await plan(host, labelled(), { role: outside, setting: byPerson(30) })
    expect([r.started, r.report.waiting.length]).toEqual([['catch-up'], 1])
  })

  it('gets no comment once it has started a run', async () => {
    const on = labelled()
    const r = await plan(pullHost(on, [built()]), on, {
      setting: byPerson(30), spoken: [said('igor-bot', 35, `picked this up\n${CATCH_UP_MARKER}`)],
    })
    expect(r.report.waiting).toEqual([])
  })
})

describe('an item whose two-phase pull request has merged', () => {
  const merged = (over: Partial<PullReading> = {}) => specification({ state: 'merged', closedAt: at(50), ...over })

  // @scenario two-phase-workflow: An issue still open after a merge is left alone
  it('is not discovered again, whatever somebody says on it', async () => {
    const found = item({ updatedAt: at(100) })
    const world = { found: [found], spoken: [said('bob', 100, 'any news?')] }
    const r = await plan(pullHost(found, [merged()]), found, world)
    expect([r.asked, r.claimed, r.started]).toEqual([[], [], []])
    expect(r.report.skipped.map((s) => s.reason)).toEqual([
      'its pull request merged, so only a new hand-over starts work on it',
    ])
    expect((await plan(pullHost(found, [merged()]), found, world)).report.fresh).toBe(0)
  })

  it('is still discovered where no two-phase pull request for it merged', async () => {
    const found = item()
    const r = await plan(pullHost(found, [specification({ state: 'closed', closedAt: at(50) })]), found, { found: [found] })
    expect(r.claimed).toEqual(['item'])
  })

  it('leaves its place in triage to a later item', async () => {
    const host = pullHost(item(), [merged()])
    const later = item({ id: 'github:o/r#32', native: '32', updatedAt: at(1) })
    const many = Array.from({ length: 10 }, (_, i) => item({ id: `github:o/r#${100 + i}`, updatedAt: at(1) }))
    const r = await plan({ ...host, ownFor: async (c) => (c.id === later.id ? [] : [...host.pulls]) }, item(), { found: [...many, later] })
    expect(r.asked).toEqual([later.id])
  })

  it('does not have the whole list read where the code host is down', async () => {
    const many = Array.from({ length: 30 }, (_, i) => item({ id: `github:o/r#${100 + i}`, updatedAt: at(1 + i) }))
    const r = await plan(pullHost(item(), [], { broken: (call) => call.startsWith('ownFor') }), item(), { found: many })
    expect(r.report.failures).toHaveLength(10)
  })

  it('is read again in the next cycle where its pull requests could not be read', async () => {
    const found = item()
    const host = pullHost(found, [merged()], { broken: (call) => call.startsWith('ownFor') })
    expect((await plan(host, found, { found: [found] })).asked).toEqual([])
    expect((await plan(host, found, { found: [found] })).report.fresh).toBe(1)
  })

  // @scenario two-phase-workflow: A label from before the merge starts nothing
  it('starts nothing on a label from before the merge', async () => {
    const r = await plan(pullHost(item(), [merged()]), labelled(), { setting: byPerson(40) })
    expect([r.claimed, r.report.waiting]).toEqual([[], []])
    expect((await plan(pullHost(item(), [merged()]), labelled(), { setting: byPerson(50) })).claimed).toEqual([])
  })

  it('takes a label as any other where no two-phase pull request for it merged', async () => {
    const closed = [specification({ state: 'closed', closedAt: at(50) })]
    expect((await plan(pullHost(item(), closed), labelled(), { setting: byPerson(40) })).claimed).toEqual(['item'])
    const spoken = [said('igor-bot', 41, CLAIM_MARKER)]
    expect((await plan(pullHost(item(), closed), labelled(), { setting: byPerson(40), spoken })).claimed).toEqual([])
  })

  /**
   * The claim comment is all that an earlier build left before it died.
   * @scenario two-phase-workflow: A build that dies is started again
   */
  it('starts on a label from after the merge, and again where an earlier build claimed the item and died', async () => {
    for (const spoken of [[], [said('igor-bot', 61, `picked this up\n${CLAIM_MARKER}`)]]) {
      const r = await plan(pullHost(item(), [merged()]), labelled(), { setting: byPerson(60), spoken })
      expect(r.report.toClaim.map((c) => c.start)).toEqual([{ from: 'merge', by: 'label', at: at(60) }])
      expect(r.report.toClaim[0]!.handedOverAt).toBe(at(60))
    }
  })

  // @scenario two-phase-workflow: A build handed back waits for a new hand-over
  it('starts nothing after the Igor handed the item back, until a new hand-over', async () => {
    const spoken = [said('igor-bot', 70, `released this\n\n${HANDED_BACK_MARKER}`)]
    expect((await plan(pullHost(item(), [merged()]), labelled(), { setting: byPerson(60), spoken })).claimed).toEqual([])
    expect((await plan(pullHost(item(), [merged()]), labelled(), { setting: byPerson(80), spoken })).claimed).toEqual(['merge'])
    const copied = [said('bob', 70, HANDED_BACK_MARKER)]
    expect((await plan(pullHost(item(), [merged()]), labelled(), { setting: byPerson(60), spoken: copied })).claimed).toEqual(['merge'])
  })

  // @scenario two-phase-workflow: One hand-over gives one pull request
  it('starts nothing on a hand-over from before a newer pull request closed', async () => {
    const second = specification({ number: 72, state: 'closed', closedAt: at(70) })
    const r = await plan(pullHost(item(), [second, merged()]), labelled(), { setting: byPerson(60) })
    expect(r.claimed).toEqual([])
  })

  it('starts nothing on a hand-over that a stop cancelled, answered or not', async () => {
    const stop = said('bob', 65, 'stop')
    for (const spoken of [[stop], [stop, said('igor-bot', 66, RECEIPT_MARKER)]]) {
      expect((await plan(pullHost(item(), [merged()]), labelled(), { setting: byPerson(60), spoken })).claimed).toEqual([])
    }
  })
})

describe('the corrections of a cycle', () => {
  const BLOCK = '<!-- igor:phase-one -->\n**This is a specification only.**\n\nAnswers #31\n<!-- igor:end -->'

  // @scenario two-phase-workflow: A phase two killed after its push ends with a right title and body
  it('give a dead phase two its title and body, and ask for the review', async () => {
    const host = pullHost(item(), [built({ body: `${BLOCK}\n\nWhat it says.`, requests: [] })], { changes: [] })
    await plan(host, item())
    expect(host.wrote).toEqual(['edit 71', 'ask rev'])
    expect(host.pulls[0]!.title).toBe('Export invoices')
    expect(host.pulls[0]!.body).toBe(
      '<!-- igor:phase-two -->\n**This pull request holds an implementation.** The run that wrote it ended before it could ' +
        'describe it here, so read the commits. Any text below describes the specification.\n\nCloses #31\n' +
        '<!-- igor:end -->\n\nWhat it says.',
    )
    await plan(host, item())
    expect(host.wrote).toHaveLength(2)
  })

  it('leave the item open where the merge would leave a change open', async () => {
    const pull = built({ title: 'SPEC: Fixes #12 for good', body: `${BLOCK}\n\nFixes #31 and closes: #9` })
    const host = pullHost(item(), [pull])
    await plan(host, item())
    expect(host.pulls[0]!.title).toBe('re #12 for good')
    expect(host.pulls[0]!.body).toContain(
      "**Merging this leaves #31 open**, because ` export ` has work left: it is not archived. To have frontend go on after the " +
        "merge, add frontend's label to the issue, removing it first if it is there.\n\nAnswers #31\n<!-- igor:end -->\n\nre #31 and re: #9",
    )
  })

  it('leave a closing keyword where no change stays open', async () => {
    const host = pullHost(item(), [built({ title: 'SPEC: Fixes #12', body: `${BLOCK}\n\nFixes #9` })], { changes: [] })
    await plan(host, item())
    expect(host.pulls[0]!.title).toBe('Fixes #12')
    expect(host.pulls[0]!.body).toContain('\n\nFixes #9')
  })

  // A pull request with no review request is what a run leaves that dies right after opening it.
  // @scenario two-phase-workflow: A first run killed right after it opened its pull request
  // @scenario two-phase-workflow: A request that failed is tried again
  it('ask each reviewer apart, and name a refusal in the report of each cycle', async () => {
    const host = pullHost(item(), [specification({ requests: [] })], { writers: ['ann', 'rev'], broken: (c) => c === 'ask ann' })
    for (let cycle = 0; cycle < 2; cycle += 1) {
      const r = await plan(host, item(), { role: { reviewers: ['ann', 'rev', 'eve'] } })
      expect(r.report.failures).toEqual(['https://x/71: could not ask ann for a review: no answer to ask ann'])
    }
    expect(host.wrote).toEqual(['ask rev'])
  })

  // @scenario two-phase-workflow: A specification with somebody's code on it is handed to a person
  // @scenario two-phase-workflow: A role without the comment action still replies
  it('answer an approval that cannot start the build, once', async () => {
    const host = pullHost(item(), [approved({ paths: ['openspec/changes/export/proposal.md', 'src/`a`.ts'] })])
    for (let cycle = 0; cycle < 2; cycle += 1) expect((await plan(host, item())).started).toEqual([])
    expect(host.comments).toEqual([
      "@ann [This approval](https://x/71#pullrequestreview-900) doesn't start the build, because the pull request also changes: " +
        '`` src/`a`.ts ``. I build only what an approval covers. To start the build, remove those paths and approve again. ' +
        'Or push the implementation here yourself.\n\n<!-- igor:reply stale 900 -->',
    ])
  })

  it('name the commits that ended an approval, or the rewritten branch', async () => {
    const push = { sha: 'p1', parents: ['s1'], message: 'x', own: false, at: at(30), onBranch: true }
    const later = pullHost(item(), [approved({ commits: [igorCommit('s1', 10, ['base'], 'one'), push], head: 'p1' })])
    await plan(later, item())
    expect(later.comments[0]).toContain(
      'because these commits landed after it: p1. I build only what an approval covers. To start the build, approve the pull request as it now stands.',
    )
    const gone = { ...igorCommit('s1', 10, ['base'], 'one'), onBranch: false }
    const rewritten = pullHost(item(), [approved({ commits: [gone, { ...push, parents: ['base'] }], head: 'p1' })])
    await plan(rewritten, item())
    expect(rewritten.comments[0]).toContain('because the branch was rewritten after it. ')
  })

  // @scenario two-phase-workflow: A stop holds the corrections back
  it('wait for a stop, and for comments that can be read', async () => {
    const host = pullHost(item(), [built({ requests: [] })])
    await plan(host, item(), { spoken: [said('bob', 90, 'stop')] })
    expect(host.wrote).toEqual([])
  })

  // @scenario two-phase-workflow: A merged pull request gets no correction
  it('write nothing once the pull request is not open, or its head has moved', async () => {
    for (const change of [{ state: 'merged' as const }, { head: 'p9' }]) {
      const host = pullHost(item(), [built({ requests: [] })])
      const moved: FakeHost = { ...host, now: async () => ({ ...host.pulls[0]!, ...change }) }
      await plan(moved, item())
      expect(host.wrote).toEqual([])
    }
    const merged = pullHost(item(), [built({ state: 'merged', closedAt: at(50), requests: [] })])
    await plan(merged, item())
    expect(merged.wrote).toEqual([])
  })

  it('are not made in a preview', async () => {
    const host = pullHost(item(), [built({ requests: [] })])
    await plan(host, item(), { preview: true })
    expect(host.wrote).toEqual([])
  })
})

describe('a handoff of a run that a hand-over after a merge started', () => {
  const claim = (afterMerge: 'label' | 'named') =>
    ({ claimedAt: at(60), ...(afterMerge === 'label' ? { directed: true as const } : {}), afterMerge })
  const handoff = async (by: 'label' | 'named', reason: HandoffReason, result?: ExecutionResult): Promise<string> => {
    const posted: string[] = []
    const tracker = { report: async (_c: Candidate, m: string) => void posted.push(m), release: async () => true } as unknown as Tracker
    await handOffFrom(tracker, item(), role(), 'igor-bot', claim(by), reason, result, NOW)
    return posted.join('\n')
  }
  const relabel = 'To have it try again, add the `igor:frontend` label, removing it first if it is there.'

  it('ends the hand-over where nothing brings the item back, and says how to make a new one', async () => {
    for (const by of ['label', 'named'] as const) {
      for (const reason of [
        { kind: 'nothing-to-do', detail: 'all done' },
        { kind: 'failure', detail: 'broke' },
        { kind: 'failure', detail: 'broke', inARow: 3 },
      ] as HandoffReason[]) {
        const text = await handoff(by, reason)
        expect(text).toContain(relabel)
        expect(text.endsWith(`\n\n${HANDED_BACK_MARKER}`)).toBe(true)
      }
    }
  })

  it('says that what was published is caught up, whoever handed the item over', async () => {
    for (const by of ['label', 'named'] as const) {
      const text = await handoff(by, { kind: 'failure', detail: 'broke', next: 'published' })
      expect(text).toContain('What it published stands, and is caught up there if it stops merging')
    }
  })

  it('leaves a label standing where the item comes back by itself', async () => {
    for (const reason of [
      { kind: 'budget' }, { kind: 'failure', detail: 'broke', next: 'retry' }, { kind: 'failure', detail: 'broke', cures: ['role:x:y'] },
    ] as HandoffReason[]) {
      const kept = await handoff('label', reason)
      expect(kept).not.toMatch(/igor:handed-back|label/)
      // A hand-over by `igor run --claim` is good for one run, whatever ended it.
      const once = await handoff('named', reason)
      expect(once).toContain(relabel.replace(/\.$/, ''))
      expect(once).not.toContain(HANDED_BACK_MARKER)
    }
    const refused: ExecutionResult = {
      outcome: 'nothing-to-do', changed: [], refusals: [], transcript: '', reason: 'changed nothing', costUsd: 1, cures: ['role:x:y'],
    }
    expect(await handoff('label', { kind: 'nothing-to-do', detail: 'changed nothing' }, refused)).not.toMatch(/igor:handed-back|label/)
  })
})
