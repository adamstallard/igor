import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { standingOf } from '../src/answers.js'
import { RECEIPT_MARKER } from '../src/claiming.js'
import { type DeferralState } from '../src/deferred.js'
import { sourceKey } from '../src/discovery.js'
import type { Role } from '../src/role.js'
import { BACKEND, botOf, GitHub, GUEST, type Issue, ME, roleNamed, WRITER } from './github-world.js'

/** The state branch, in memory: what one cycle writes, the next one reads. */
const branch = vi.hoisted(() => ({ files: {} as Record<string, string> }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  readState: async (_repo: string, path: string) =>
    branch.files[path] === undefined ? undefined : (JSON.parse(branch.files[path]) as unknown),
  writeState: async (_repo: string, path: string, value: unknown) => { branch.files[path] = JSON.stringify(value); return true },
  appendRecord: async () => undefined,
}))

let g: GitHub
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-20T10:00:00Z') })
  branch.files = {}
  g = new GitHub((minutes) => { vi.setSystemTime(Date.now() + minutes * 60_000) })
})
afterEach(() => { vi.useRealTimers() })

const HOUR = 60
const DAY = 24 * HOUR
const triagedNumbers = (): number[] => g.triaged.map((t) => Number(t.native))
const SOURCE = sourceKey(BACKEND.sources[0]!)
const record = (issue: Issue) => (JSON.parse(branch.files['deferred.json'] ?? '{"items":{}}') as DeferralState).items[`github:${issue.repo}#${issue.number}`]
const mark = (key: string): string | undefined =>
  (JSON.parse(branch.files['discovery.json'] ?? '{"watermarks":{}}') as { watermarks: Record<string, { lastSeen: string }> }).watermarks[key]?.lastSeen
/** What the cycles so far have done: the questions and triage calls on the issue, and the workers run on any. */
const done = (issue: Issue) => ({
  asked: g.questions(issue).length, triaged: triagedNumbers().filter((n) => n === issue.number).length,
  worked: g.workers.length,
})

/** A gate that names no seat, because a condition stops the role. */
const STOPPED = {
  exhausted: () => true,
  condition: { key: 'seat:team:token', scope: { kind: 'seat' as const, name: 'team' }, count: 3, first: '2026-12-20T09:00:00Z', last: '2026-12-20T09:30:00Z', state: 'open' as const },
}
const BOT = { login: 'dependabot[bot]', bot: true as const }

/** A close the Igor has asked about. */
async function asked(over: Partial<Issue> = {}) {
  const made = g.closed(over)
  await g.cycle()
  expect(done(made.issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  return made
}

/** An item a run handed back. */
async function handedBack(): Promise<Issue> {
  const issue = g.issue()
  g.works = false
  await g.cycle()
  expect(record(issue)!.handoff).toBeDefined()
  Object.assign(g, { workers: [], triaged: [], works: true })
  return issue
}

/** A writer answers, and triage turns the item down on it. */
async function turnedDown(issue: Issue, answer = (): unknown => g.say(issue, 'no')): Promise<void> {
  answer()
  g.judge = () => 'skip'
  await g.cycle()
  g.judge = () => 'proceed'
  expect(record(issue)!.declined!['backend']).toBeDefined()
  g.triaged = []
}

describe('a pull request of the Igor’s that was closed without being merged', () => {
  // @scenario work-triage: A closed pull request is not retried unanswered
  // @scenario work-triage: A closed pull request is not work in flight
  // @scenario work-triage: The Igor asks what the close meant, once
  // @scenario work-triage: The question is posted without a claim
  // @scenario work-triage: The question is posted though no candidate reaches the model stage
  // @scenario work-triage: A close of a pull request that only mentions its item is found
  // @scenario work-triage: A close of a pull request that closes its item is found
  it('defers its item, and the Igor asks once what the close meant', async () => {
    const { issue, pull } = g.closed()
    const [before, updated] = [issue.comments.length, issue.updatedAt]
    // The close left the item's `updatedAt` as it was, and both marks are past that.
    branch.files['discovery.json'] = JSON.stringify({ watermarks: { 'github:waiting:backend': { lastSeen: g.now() }, [SOURCE]: { lastSeen: g.now() } } })
    expect(updated < g.now()).toBe(true)
    const report = await g.cycle()
    expect(issue.comments.slice(before).map((c) => c.body)).toEqual([
      `**backend**'s pull request ${pull.ref} was closed without being merged, so **backend** has stopped working on this. ` +
        'Should it try a different approach?\n' +
        '- A reply here from someone with write access has **backend** work on this again, if it fits the role.\n' +
        '- Anyone who can add labels here can add `igor:backend`, after removing it if it is already there, and **backend** starts work whether or not this fits the role.\n' +
        `- Closing this issue drops it.\n\n<!-- igor:closed o/r#${pull.number} -->`,
    ])
    expect(issue.edits).toEqual([])
    expect(report.skipped).toMatchObject([{ stage: 'deferred' }])
    for (let i = 0; i < 3; i += 1) {
      g.rewrite(issue, GUEST)
      await g.cycle()
    }
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: An answer restarts it
  // @scenario work-triage: A second close is asked about too
  it.each([
    ['reply', (issue: Issue) => { g.say(issue, 'yes, try again') }],
    ['edit', (issue: Issue) => { g.rewrite(issue) }],
  ])('is no longer in the way once a writer answers by a %s, until the next pull request is closed too', async (_how, answer) => {
    const { issue, pull } = await asked()
    answer(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
    const second = issue.pulls.at(-1)!
    expect(second).not.toBe(pull)
    g.close(second)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 1, worked: 1 })
    expect(g.questions(issue)[1]!.body).toContain(second.ref)
  })

  // @scenario work-triage: A pull request closed again is asked about again
  it('is asked about again where it is reopened and closed a second time', async () => {
    const { issue, pull } = await asked()
    g.say(issue, 'yes')
    g.reopen(pull)
    await g.cycle()
    g.close(pull)
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: A question that could not be posted is posted later
  it('is asked about by a later cycle where the post failed', async () => {
    const { issue } = g.closed()
    g.fails.add('post')
    await g.cycle()
    g.fails.clear()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 0 })
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: A cycle with no seat to pay for triage posts no question
  // @scenario work-triage: A question that could not be posted is posted later
  it('is not asked about in a cycle with no seat', async () => {
    const { issue } = g.closed()
    await g.cycle(BACKEND, { seat: false })
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 0 })
    await g.cycle()
    expect(done(issue).asked).toBe(1)
  })

  // @scenario work-triage: A merged pull request is not a close
  // @scenario work-triage: Only the Igor's own pull request
  it.each([
    ['was merged', { state: 'merged' as const }],
    ['was somebody else’s', { author: 'guest' }],
    ['was another account’s, on a branch named as the Igor’s are', { author: 'copier[bot]' }],
    ['was for another item', { branch: 'igor/backend/99-a-bug' }],
    ['was for an item whose number starts with this one’s', { branch: 'igor/backend/10-a-bug' }],
  ])('means nothing where the pull request %s', async (_what, over) => {
    const issue = g.issue()
    expect(issue.number).toBe(1)
    g.say(issue, 'Looking.', { login: ME, bot: true })
    const pull = g.pull(issue)
    if (!('state' in over)) g.close(pull)
    Object.assign(pull, over)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 1, worked: 1 })
  })

  // @scenario work-triage: An item someone else holds is not asked about
  it.each([['another Igor’s label', { labels: ['igor:frontend'] }], ['an assignee', { assignees: ['wren'] }]])(
    'is not asked about on an item held by %s', async (_who, held) => {
      const { issue } = g.closed(held)
      await g.cycle()
      expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 0 })
    },
  )

  // @scenario work-triage: Closing the item is still how to say no
  // @scenario work-triage: An item reopened later is asked about
  it('is not asked about on a closed item, and is once the item is reopened', async () => {
    const { issue } = g.closed()
    issue.state = 'closed'
    await g.cycle()
    expect(g.questions(issue)).toEqual([])
    g.sleep(40 * DAY)
    issue.state = 'open'
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: A lost record does not restart it
  // @scenario work-triage: The record is a cache, not a source of truth
  it('still defers its item, and is not asked about again, where the state branch is lost', async () => {
    const { issue } = await asked()
    branch.files = {}
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: A reply before the question leaves nothing to ask
  it('is not asked about where a writer replied first', async () => {
    const { issue } = g.closed()
    g.say(issue, 'Another approach, please.')
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 1, worked: 1 })
  })

  // @scenario work-triage: A close made while the Igor was stopped is found
  // @scenario work-triage: An old close is asked about on a role's first cycle
  it('is asked about however long ago it was closed, though no source returns the item', async () => {
    const { issue } = g.closed({ queried: false })
    g.sleep(200 * DAY)
    await g.cycle()
    expect(done(issue).asked).toBe(1)
  })

  // @scenario work-triage: An item outside the role's lane is still asked about
  it('is asked about outside the role’s lane, where a reply starts nothing and a label does', async () => {
    const lane = roleNamed('backend', { lane: { labels: { includes: [['backend']] } } } as Partial<Role>)
    const { issue } = g.closed()
    await g.cycle(lane)
    expect(done(issue).asked).toBe(1)
    g.say(issue, 'yes')
    await g.cycle(lane)
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
    g.label(issue)
    await g.cycle(lane)
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 1 })
  })

  // @scenario work-triage: A close waits while somebody else's pull request is open
  it('is asked about only once somebody else’s open pull request is closed', async () => {
    const { issue } = g.closed()
    const theirs = g.pull(issue, { author: 'guest', branch: 'fix' })
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 0 })
    g.close(theirs)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: Two cycles at once may each ask
  it('may be asked about by two cycles at once, and then by no later one', async () => {
    const { issue } = g.closed()
    // The second cycle does all of its work between the first one's last read and its post.
    g.beforePost = async () => { await g.cycle() }
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: A reviewer says stop and closes the pull request
  it('is not asked about while a stop holds, and is once it no longer does', async () => {
    const { issue } = g.closed()
    g.say(issue, 'stop')
    await g.cycle()
    g.sleep(40)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 0 })
    g.sleep(30)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  it('is not asked about where a comment lifted the stop, since that comment answers', async () => {
    const { issue } = g.closed()
    g.say(issue, 'stop')
    g.say(issue, 'go ahead')
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 1, worked: 1 })
  })

  it('is asked about in a repository where a long thread has pushed the question out of the search’s reach, once', async () => {
    const { issue } = await asked()
    for (let i = 0; i < 25; i += 1) g.say(issue, 'me too', GUEST)
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })
})

describe('the search for waiting items', () => {
  const ELSEWHERE = { repo: 'o/api', queried: false }

  // @scenario work-triage: A close in a repository no source names is found
  // @scenario work-triage: A reply on an item no query returns restarts it
  it('has a close asked about, and a reply triaged, in a repository no source names', async () => {
    const { issue } = await asked(ELSEWHERE)
    g.say(issue, 'yes')
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
  })

  // @scenario work-triage: A label restarts an item in a repository no source names
  it('has a hand-over found there, though the read of who made it failed at first', async () => {
    const { issue } = await asked(ELSEWHERE)
    g.label(issue)
    g.fails.add('who')
    g.judge = () => 'skip'
    await g.cycle()
    g.fails.clear()
    Object.assign(g, { triaged: [] })
    // Another waiting item, updated later, takes the search's mark past this one.
    const other = g.closed(ELSEWHERE)
    g.say(other.issue, 'later', GUEST)
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 1 })
  })

  // @scenario work-triage: An item with a newer pull request is no longer waiting
  it('leaves out an item whose newer pull request was merged, and one the Igor opened none for', async () => {
    const { issue } = await asked(ELSEWHERE)
    Object.assign(g.pull(issue), { state: 'merged' })
    const spoken = g.issue(ELSEWHERE)
    g.say(spoken, 'I looked at this.', { login: ME, bot: true })
    for (const i of [issue, spoken]) g.say(i, 'and this?')
    await g.cycle()
    expect(g.triaged).toEqual([])
  })

  // @scenario work-triage: An answer triage could not take up yet is kept
  it('brings back an answered item that a cycle with no seat could not triage', async () => {
    const { issue } = g.closed(ELSEWHERE)
    g.say(issue, 'yes')
    await g.cycle(BACKEND, { seat: false })
    await g.cycle(BACKEND, { seat: false })
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 0 })
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 1, worked: 1 })
  })

  it('brings back an item whose question was already asked, too, where a cycle had no seat for its answer', async () => {
    const { issue } = await asked(ELSEWHERE)
    g.say(issue, 'yes')
    await g.cycle(BACKEND, { seat: false })
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
  })

  it('leaves alone an item answered before the question, once a run has handed it back', async () => {
    const { issue } = g.closed(ELSEWHERE)
    g.say(issue, 'yes')
    g.works = false
    await g.cycle()
    // The mark passes the handoff comment, and the record is pruned some time later.
    await g.cycle()
    delete branch.files['deferred.json']
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 1, worked: 1 })
  })

  it('has triage judge an item once, where it was answered before the question and cannot be claimed', async () => {
    const { issue } = g.closed(ELSEWHERE)
    g.say(issue, 'yes')
    const deps = g.deps.bind(g)
    g.deps = (role) => { const made = deps(role); return { ...made, tracker: { ...made.tracker, claim: async () => false } } }
    await g.cycle()
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toMatchObject({ asked: 0, triaged: 1 })
  })

  it('goes by what the later of two searches in a cycle returned, where nothing else tells their copies apart', async () => {
    const { issue } = await asked()
    const theirs = g.pull(issue, { author: 'guest', branch: 'fix' })
    g.say(issue, 'yes')
    const deps = g.deps.bind(g)
    g.deps = (role) => {
      const made = deps(role)
      return { ...made, tracker: { ...made.tracker, commented: async (known) => { g.close(theirs); return made.tracker.commented(known) } } }
    }
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
  })

  it('has an answer from long ago judged once, where no earlier cycle can have read it', async () => {
    const { issue } = g.closed(ELSEWHERE)
    g.say(issue, 'yes')
    g.sleep(30 * DAY)
    g.judge = () => 'skip'
    await g.cycle()
    delete branch.files['deferred.json']
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 1, worked: 0 })
  })

  it('keeps an answer that the search had not caught up with, though the mark passes the item', async () => {
    const [{ issue }, other] = [g.closed(ELSEWHERE), g.closed(ELSEWHERE)]
    branch.files['discovery.json'] = JSON.stringify({ watermarks: { 'github:waiting:backend': { lastSeen: g.now() } } })
    const before = g.candidate(issue)
    g.say(issue, 'yes')
    g.say(other.issue, 'yes')
    g.judge = () => 'skip'
    const deps = g.deps.bind(g)
    g.deps = (role) => {
      const made = deps(role)
      const commented = async (known: readonly string[]) => (await made.tracker.commented(known)).map((c) => (c.id === before.id ? before : c))
      return { ...made, tracker: { ...made.tracker, commented } }
    }
    await g.cycle()
    g.deps = deps
    await g.cycle()
    expect(triagedNumbers().filter((n) => n === issue.number)).toHaveLength(1)
  })

  it('counts an item among a cycle’s fresh ones only where it goes on, though its close is looked at each time', async () => {
    const { issue } = g.closed(ELSEWHERE)
    g.say(issue, 'yes')
    g.judge = () => 'skip'
    expect((await g.cycle()).fresh).toBe(1)
    expect((await g.cycle()).fresh).toBe(0)
    issue.assignees = ['wren']
    expect((await g.cycle()).fresh).toBe(0)
  })

  it('keeps such an answer, or one from long ago, for a later cycle where this one has no seat for it', async () => {
    const old = g.closed(ELSEWHERE).issue
    g.say(old, 'yes')
    g.sleep(30 * DAY)
    const other = g.closed(ELSEWHERE).issue
    g.say(other, 'yes')
    await g.cycle(BACKEND, { seat: false })
    g.judge = () => 'skip'
    await g.cycle()
    await g.cycle()
    expect(triagedNumbers().sort()).toEqual([old.number, other.number].sort())
  })

  it.each([['access'], ['comments'], ['edits']] as const)('has an answer from long ago judged where the first cycle’s read of %s failed', async (read) => {
    const { issue } = g.closed(ELSEWHERE)
    g.say(issue, 'yes')
    g.sleep(30 * DAY)
    // Another item, which changed after those 30 days, so that the mark could move past the first.
    g.closed(ELSEWHERE)
    g.fails.add(read)
    await g.cycle()
    g.fails.clear()
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 1, worked: 1 })
  })

  it('has every answer from long ago judged, a cycle’s limit at a time', async () => {
    const old = Array.from({ length: 13 }, () => g.closed(ELSEWHERE).issue)
    for (const issue of old) g.say(issue, 'yes')
    g.sleep(30 * DAY)
    g.judge = () => 'skip'
    for (let i = 0; i < 4; i += 1) await g.cycle()
    expect(triagedNumbers().sort()).toEqual(old.map((i) => i.number).sort())
  })

  // @scenario work-triage: Two roles watch their items apart
  it('keeps one mark for each role', async () => {
    const frontend = roleNamed('frontend')
    const { issue } = await asked(ELSEWHERE)
    const theirs = g.closed(ELSEWHERE, 'frontend')
    await g.cycle(frontend)
    g.say(issue, 'yes')
    g.say(theirs.issue, 'yes')
    await g.cycle(frontend)
    await g.cycle()
    expect(triagedNumbers()).toEqual([theirs.issue.number, issue.number])
  })

  it('does not make a role look new whose sources have been read before', async () => {
    branch.files['discovery.json'] = JSON.stringify({ watermarks: { [SOURCE]: { lastSeen: g.now() } } })
    expect((await g.cycle()).coldStart).toBe(false)
    branch.files = {}
    expect((await g.cycle()).coldStart).toBe(true)
  })

  // @scenario work-triage: A close answered after the search is not asked about
  it.each([
    ['a writer replied', (issue: Issue) => { g.say(issue, 'yes') }],
    ['the pull request was reopened', (issue: Issue) => { g.reopen(issue.pulls[0]!) }],
    ['the item was closed', (issue: Issue) => { issue.state = 'closed' }],
    ['somebody took the item', (issue: Issue) => { issue.assignees = ['wren'] }],
    ['somebody said stop', (issue: Issue) => { g.say(issue, 'stop') }],
  ])('starts no question where %s right after it', async (_what, change) => {
    const { issue } = g.closed()
    // Another item, so that the change comes while triage judges, after the cycle read this one.
    g.issue()
    g.judge = () => 'skip'
    g.duringTriage = () => { change(issue) }
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: An answer to an earlier close starts no work
  it('starts no work on an answer to a close that a newer one has replaced', async () => {
    const { issue, pull } = await asked()
    g.say(issue, 'yes')
    g.duringTriage = () => { g.reopen(pull); g.close(pull) }
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 0 })
    expect(g.claims(issue)).toHaveLength(1)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 1, worked: 0 })
  })

  it('starts no work on a hand-over from before such a close', async () => {
    const { issue, pull } = await asked(ELSEWHERE)
    g.label(issue)
    g.afterSearch = () => { g.reopen(pull); g.close(pull) }
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: A close the search did not show is asked about later
  it('leaves a close it failed to return to the next cycle', async () => {
    const { issue } = g.closed({ queried: false })
    g.fails.add('waiting')
    const report = await g.cycle()
    expect(report.failures.join()).toContain('items waiting on an answer')
    g.fails.clear()
    await g.cycle()
    expect(done(issue).asked).toBe(1)
  })

  it('moves no mark in a plan or a look-back, and a plan asks nothing', async () => {
    const { issue } = await asked()
    const before = branch.files['discovery.json']
    g.say(issue, 'nothing yet', GUEST)
    const other = g.closed()
    const plan = await g.plan()
    expect(plan.toAsk.map((c) => c.candidate.native)).toEqual([String(other.issue.number)])
    expect(g.questions(other.issue)).toEqual([])
    await g.cycle(BACKEND, { sinceDays: 3 })
    expect(branch.files['discovery.json']).toBe(before)
    expect(g.questions(other.issue)).toHaveLength(1)
  })

  it('is not held back by a close still to be asked about', async () => {
    const { issue } = g.closed()
    const later = g.closed()
    g.say(later.issue, 'nothing yet', GUEST)
    await g.cycle(BACKEND, { seat: false })
    expect(g.questions(issue)).toEqual([])
    expect(Date.parse(mark('github:waiting:backend')!)).toBeGreaterThanOrEqual(Date.parse(later.issue.updatedAt))
  })
})

describe('who answers a deferral', () => {
  /** Each way an item is deferred. */
  const DEFERRED: [string, () => Promise<Issue>][] = [
    ['a close', async () => (await asked()).issue],
    ['a handoff', handedBack],
  ]

  // These do not lift the deferral:
  // @scenario work-triage: A reply from someone without write access does not
  // @scenario work-triage: An edit by someone without write access does not
  // @scenario work-triage: An edit no record attributes does not
  // @scenario work-triage: A bot's reply or edit does not
  // @scenario work-triage: A stop does not
  // @scenario work-triage: A handed-back item does not return unanswered
  // @scenario work-triage: The Igor's own handoff does not make an item fresh
  it.each(DEFERRED)('is nobody but a writer, and no stop, after %s', async (_what, defer) => {
    const issue = await defer()
    const before = done(issue)
    const nothing: (() => void)[] = [
      () => {},
      () => { g.say(issue, 'please do it', GUEST) },
      () => { g.rewrite(issue, GUEST) },
      () => { g.label(issue, 'urgent', GUEST) },
      () => { g.rewrite(issue, {}) },
      () => { g.say(issue, 'bump', BOT) },
      () => { g.rewrite(issue, BOT) },
      () => { g.label(issue, 'igor:backend', BOT); g.unlabel(issue, 'igor:backend', BOT) },
      () => { g.say(issue, 'stop', WRITER) },
      () => { g.sleep(2 * HOUR) },
      () => { g.label(issue); g.unlabel(issue) },
    ]
    for (const [i, act] of nothing.entries()) {
      act()
      await g.cycle()
      expect([i, done(issue)]).toEqual([i, before])
    }
    g.say(issue, 'go on then', WRITER)
    await g.cycle()
    expect(done(issue)).toEqual({ ...before, triaged: 1, worked: 1 })
  })

  // @scenario work-triage: A reply lifts the suppression
  // @scenario work-triage: An edit lifts the suppression
  it.each([
    ['reply', (issue: Issue) => { g.say(issue, 'It is on 1.2.') }],
    ['rewording', (issue: Issue) => { g.rewrite(issue) }],
    ['label', (issue: Issue) => { g.label(issue, 'urgent', WRITER) }],
    ['removal of a label that another Igor held', (issue: Issue) => { g.label(issue, 'igor:frontend', GUEST); g.unlabel(issue, 'igor:frontend', WRITER) }],
  ])('is a writer by a %s, on an item handed back', async (_how, act) => {
    const issue = await handedBack()
    act(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 1, worked: 1 })
  })

  // @scenario work-triage: A label from someone with only the triage role restarts a handed-back item
  it('is anybody who adds the Igor’s label to an item handed back', async () => {
    const issue = await handedBack()
    g.label(issue, 'igor:backend', GUEST)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 1 })
  })

  // @scenario work-triage: A writer's reply whose permission read failed is read again
  // @scenario work-triage: A reply whose author's access could not be read restarts nothing
  // @scenario work-triage: Comments that could not be read hold the question back
  it.each(['access', 'comments', 'edits'] as const)('cannot be told where the read of the %s fails, so that the item waits', async (read) => {
    for (const [, defer] of DEFERRED) {
      const issue = await defer()
      const before = done(issue)
      if (read === 'edits') g.rewrite(issue)
      else g.say(issue, 'yes')
      g.fails.add(read)
      for (let i = 0; i < 2; i += 1) {
        const report = await g.cycle()
        expect(report.skippedUnreadable).toBeGreaterThan(0)
        expect(done(issue)).toEqual(before)
      }
      expect(Date.parse(mark(SOURCE)!)).toBeLessThan(Date.parse(issue.updatedAt))
      g.fails.clear()
      await g.cycle()
      expect(done(issue)).toEqual({ ...before, triaged: 1, worked: before.worked + 1 })
      issue.state = 'closed'
      Object.assign(g, { triaged: [], workers: [] })
    }
  })

  it.each(['access', 'comments', 'edits'] as const)('cannot be told before the question either, which is then not asked, where the read of the %s fails', async (read) => {
    const { issue } = g.closed({ queried: false })
    g.say(issue, 'yes', GUEST)
    g.fails.add(read)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 0 })
    g.fails.clear()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  // Once one writer has replied, whether another commenter may write no longer matters.
  // @scenario work-triage: Another answer needs no second look
  it('is told by one writer’s reply, whatever became of the read about another’s', async () => {
    const { issue } = await asked()
    g.say(issue, 'me too', { login: 'unknown' })
    g.say(issue, 'yes')
    const deps = g.deps()
    const access = deps.tracker.mayWrite
    g.deps = () => ({
      ...deps, tracker: Object.assign(deps.tracker, {
        mayWrite: async (repo: string, login: string) => { if (login === 'unknown') throw new Error('HTTP 502'); return access(repo, login) },
      }),
    })
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
  })
})

describe('a hand-over and a close', () => {
  // @scenario work-claiming: Handed over while the Igor's own pull request is open
  // @scenario work-claiming: A label that waited for the Igor's pull request does not restart the item
  // @scenario work-claiming: A writer's reply under an old label makes the item an ordinary candidate
  it('waits for the Igor’s own open pull request, says what a close does, and starts nothing by itself after one', async () => {
    const issue = g.issue()
    const pull = g.pull(issue)
    g.label(issue)
    await g.cycle()
    await g.cycle()
    const notices = issue.comments.filter((c) => c.body.includes('igor:waiting'))
    expect(notices).toHaveLength(1)
    expect(notices[0]!.body.split('\n')[0]).toBe(
      `**backend** was asked to take this, but its own pull request ${pull.ref} is already open for it. ` +
        `**backend** takes this up once ${pull.ref} is merged, if this is still open then. ` +
        `If ${pull.ref} is closed without being merged, **backend** asks here what that meant instead.`,
    )
    g.close(pull)
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
    g.say(issue, 'yes')
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
  })

  it('says nothing about a close where the open pull request is somebody else’s', async () => {
    const issue = g.issue()
    g.pull(issue, { author: 'guest', branch: 'fix' })
    g.label(issue)
    await g.cycle()
    expect(issue.comments.at(-1)!.body).toContain('It takes this up once')
  })

  it('says nothing about a close where the open pull request is the Igor’s for another item', async () => {
    const issue = g.issue()
    g.pull(issue, { branch: 'igor/backend/99-another' })
    g.label(issue)
    await g.cycle()
    expect(issue.comments).toHaveLength(1)
    expect(issue.comments[0]!.body).not.toContain('without being merged')
  })

  // @scenario work-claiming: A hand-over after the close leaves no question to ask
  // @scenario work-claiming: Adding the label anew answers the question
  it.each([[true], [false]])('starts work without triage where it is made after the close (question asked first: %s)', async (question) => {
    const { issue } = question ? await asked() : g.closed()
    g.label(issue)
    // With no question, the label just added is made older than the close, by closing the pull request
    // again. Then `relabel` takes it off and adds it anew.
    if (!question) g.close(Object.assign(issue.pulls[0]!, { state: 'open' }))
    g.relabel(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: question ? 1 : 0, triaged: 0, worked: 1 })
  })

  it('starts nothing where a bot made it', async () => {
    const { issue } = await asked()
    g.label(issue, 'igor:backend', BOT)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  it('leaves the question owed where a stop cancelled it', async () => {
    const { issue } = g.closed()
    g.label(issue)
    g.say(issue, 'stop')
    await g.cycle()
    g.sleep(2 * HOUR)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  it('starts nothing where it was made in the second of the close', async () => {
    const { issue, pull } = g.closed()
    g.label(issue)
    issue.edits.at(-1)!.at = pull.closedAt!
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  it('leaves the question owed where a stop cancelled it within the same second', async () => {
    const { issue } = g.closed()
    g.label(issue)
    g.say(issue, 'stop').at = issue.edits.at(-1)!.at
    await g.cycle()
    g.sleep(70)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: A pull request whose creation got no answer is not opened twice
  it('opens no second pull request where the answer to the first was lost', async () => {
    const issue = g.issue()
    g.fails.add('answer to a new pull request')
    await g.cycle()
    g.fails.clear()
    expect(record(issue)).toBeDefined()
    g.say(issue, 'yes, again')
    await g.cycle()
    g.relabel(issue)
    await g.cycle()
    expect(issue.pulls).toHaveLength(1)
    expect(issue.comments.at(-1)!.body).toContain('igor:waiting')
  })
})

describe('an answer to a close that triage turned the item down on', () => {
  // @scenario work-triage: A no leaves the item alone until a later go-ahead
  it.each([
    ['a reply', undefined],
    ['an edit', (issue: Issue) => g.rewrite(issue)],
  ])('leaves nothing to ask and nothing to judge until a writer replies again, after %s', async (_how, answer) => {
    const { issue } = await asked()
    await turnedDown(issue, answer === undefined ? undefined : () => answer(issue))
    for (const act of [() => { g.say(issue, 'why not?', GUEST) }, () => { g.rewrite(issue) }, () => { g.say(issue, 'stop') }, () => { g.sleep(2 * HOUR) }]) {
      act()
      await g.cycle()
    }
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
    g.say(issue, 'go ahead now')
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
  })

  // @scenario work-triage: A no before the question leaves nothing to ask
  it('leaves nothing to ask where it came before the question', async () => {
    const { issue } = g.closed()
    await turnedDown(issue)
    g.rewrite(issue)
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 0 })
  })

  it.each([
    ['the comment that answered is deleted', (issue: Issue) => { issue.comments = issue.comments.filter((c) => c.body !== 'no') }],
    ['whoever wrote it loses write access', (issue: Issue) => { issue.comments.find((c) => c.body === 'no')!.author = 'guest' }],
  ])('leaves nothing to ask where %s afterwards', async (_what, lose) => {
    const { issue } = g.closed()
    await turnedDown(issue)
    lose(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 0 })
  })

  it('does not hide a second close of the older pull request, after a newer one was merged', async () => {
    const { issue, pull } = await asked()
    g.say(issue, 'yes')
    await g.cycle()
    Object.assign(issue.pulls.at(-1)!, { state: 'merged', closedAt: g.stamp() })
    g.reopen(pull)
    g.close(pull)
    g.rewrite(issue, GUEST)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 1, worked: 1 })
  })

  it('stops counting where the item has a newer pull request, which was merged', async () => {
    const { issue } = await asked()
    g.say(issue, 'yes')
    await g.cycle()
    Object.assign(issue.pulls.at(-1)!, { state: 'merged', closedAt: g.stamp() })
    g.judge = () => 'skip'
    g.rewrite(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 2, worked: 1 })
    g.judge = () => 'proceed'
    g.rewrite(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 3, worked: 2 })
  })

  it('is weighed once more where the record of that is lost, and nothing is asked', async () => {
    const { issue } = await asked()
    await turnedDown(issue)
    branch.files = {}
    g.judge = () => 'skip'
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 0 })
  })

  it('covers an edit made while triage judged', async () => {
    const { issue } = await asked()
    g.duringTriage = () => { g.rewrite(issue) }
    await turnedDown(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  // The refusal still holds after the run.
  // @scenario work-triage: A run a person starts leaves the no standing
  it.each([
    ['named to the command', async (issue: Issue) => { await g.named(issue) }],
    ['handed over', async (issue: Issue) => { g.label(issue); await g.cycle() }],
  ])('still stands after a run of the item, %s, that ends with nothing', async (_how, start) => {
    const { issue } = await asked()
    await turnedDown(issue)
    const deps = g.deps.bind(g)
    g.deps = (role) => ({ ...deps(role), trees: { name: 'fake', provision: async () => { throw new Error('clone failed') } } })
    await start(issue)
    g.deps = deps
    expect(g.claims(issue)).toHaveLength(2)
    g.rewrite(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
    g.say(issue, 'yes')
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
  })

  // @scenario work-triage: A close after a no is asked about
  it.each([[false], [true]])('counts for nothing after a new close (during that triage call: %s)', async (during) => {
    const { issue, pull } = await asked()
    const again = (): void => { g.reopen(pull); g.close(pull) }
    if (during) g.duringTriage = again
    await turnedDown(issue)
    if (!during) again()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 0, worked: 0 })
    g.rewrite(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 1, worked: 1 })
  })

  // A cycle's `readAt` can be later than a close it never read: this machine's clock can be ahead of the
  // tracker's, or a search can return the item as it was before the close.
  it('counts for nothing after a close its cycle had not read, whenever that cycle began to read', async () => {
    const { issue, pull } = await asked()
    await turnedDown(issue)
    g.reopen(pull)
    g.close(pull)
    const file = JSON.parse(branch.files['deferred.json']!) as DeferralState
    Object.values(file.items)[0]!.declined!['backend']!.readAt = new Date(Date.parse(pull.closedAt!) + 3_600_000).toISOString()
    branch.files['deferred.json'] = JSON.stringify(file)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 0, worked: 0 })
  })

  it('stands after the close its cycle had read, whenever that cycle began to read', async () => {
    const { issue, pull } = await asked()
    await turnedDown(issue)
    const file = JSON.parse(branch.files['deferred.json']!) as DeferralState
    Object.values(file.items)[0]!.declined!['backend']!.readAt = new Date(Date.parse(pull.closedAt!) - 3_600_000).toISOString()
    branch.files['deferred.json'] = JSON.stringify(file)
    g.rewrite(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: The pull request of a run that overrode the no is closed
  it('counts for nothing once the pull request of a run that a label started is closed', async () => {
    const { issue } = await asked()
    await turnedDown(issue)
    g.label(issue)
    await g.cycle()
    g.close(issue.pulls.at(-1)!)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 0, worked: 1 })
    g.rewrite(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 1, worked: 2 })
  })
})

describe('igor run --claim on an item with a close', () => {
  // @scenario work-triage: A named item is worked though nobody has answered its close
  it.each([
    ['opened a pull request', true],
    ['handed the item back', false],
  ])('works it, and its claim answers the close where the run %s', async (_end, works) => {
    const { issue } = g.closed()
    g.works = works
    let during = 0
    g.duringWork = () => { during = g.claims(issue).length }
    const run = await g.named(issue)
    expect(during).toBe(2)
    expect(run.outcome).toBe(works ? 'produced' : 'handed-off')
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 1 })
  })

  it('is asked about where the pull request that its run opened is closed too', async () => {
    const { issue } = g.closed()
    await g.named(issue)
    g.close(issue.pulls.at(-1)!)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 1 })
  })

  // @scenario work-triage: A stopped run leaves the close unanswered
  it.each([
    ['a comment', (issue: Issue) => { g.say(issue, 'stop') }],
    ['taking the label off', (issue: Issue) => { g.unlabel(issue) }],
  ])('leaves the close unanswered where the run was stopped by %s', async (_how, stop) => {
    const { issue } = g.closed()
    g.duringWork = () => { stop(issue) }
    const run = await g.named(issue)
    expect(run.outcome).toBe('stopped')
    g.sleep(2 * HOUR)
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 1 })
  })

  // @scenario work-triage: A run that ends before its claim leaves the close unanswered
  it.each([
    ['the budget gate stopped the run', (issue: Issue) => g.named(issue, BACKEND, STOPPED)],
    ['the item could not be read', (issue: Issue) => { g.fails.add('comments'); return g.named(issue) }],
  ])('is asked about where %s before its claim', async (_why, start) => {
    const { issue } = g.closed()
    expect((await start(issue)).outcome).toBe('refused')
    g.fails.clear()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  it('is not asked about where a stop came only after its run, for a new hand-over', async () => {
    const { issue } = g.closed()
    g.works = false
    await g.named(issue)
    g.label(issue)
    g.say(issue, 'stop')
    await g.cycle()
    g.sleep(70)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 1 })
  })

  it('is asked about where the run was stopped, though the label that started it came in the second of the claim', async () => {
    const { issue } = g.closed()
    g.label(issue)
    g.duringWork = () => { g.say(issue, 'stop') }
    await g.cycle()
    issue.edits.find((e) => e.added === true)!.at = g.claims(issue).at(-1)!.at
    g.sleep(70)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 1 })
  })

  it('is asked about where the label was taken off in the second of the claim, and the run left no receipt', async () => {
    const { issue } = g.closed()
    g.duringWork = () => { g.unlabel(issue) }
    await g.named(issue)
    issue.comments = issue.comments.filter((c) => !c.body.includes(RECEIPT_MARKER))
    issue.edits.find((e) => e.added === false)!.at = g.claims(issue).at(-1)!.at
    g.sleep(70)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 1 })
  })

  it.each([
    ['the clone failed', () => {
      const deps = g.deps.bind(g)
      g.deps = (role) => ({ ...deps(role), trees: { name: 'fake', provision: async () => { g.say(g.issues[0]!, 'stop'); throw new Error('clone failed') } } })
      return () => { g.deps = deps }
    }],
    ['its receipt could not be posted', () => {
      g.duringWork = () => { g.say(g.issues[0]!, 'stop'); g.fails.add('post') }
      return () => { g.fails.clear() }
    }],
  ])('is asked about where the run was stopped and %s', async (_what, start) => {
    const { issue } = g.closed()
    const end = start()
    await g.named(issue)
    end()
    expect(issue.comments.some((c) => c.body.includes(RECEIPT_MARKER))).toBe(false)
    g.sleep(2 * HOUR)
    await g.cycle()
    expect(done(issue)).toMatchObject({ asked: 1, triaged: 0 })
  })

  it.each([
    ['said stop', (issue: Issue) => { g.say(issue, 'stop') }],
    ['took the label off', (issue: Issue) => { g.unlabel(issue) }],
  ])('is asked about where somebody %s just before the claim comment of the run', async (_what, stop) => {
    const { issue } = g.closed()
    const deps = g.deps.bind(g)
    g.deps = (role) => {
      const { tracker, ...rest } = deps(role)
      return { ...rest, tracker: { ...tracker, claim: async (c, who) => { const ok = await tracker.claim(c, who); stop(issue); return ok } } }
    }
    expect((await g.named(issue, { ...BACKEND, settleSeconds: 0.05 })).outcome).toBe('stopped')
    g.deps = deps
    g.sleep(2 * HOUR)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  it('is not asked about where the run could not take its label off, and a person did so after it ended', async () => {
    const { issue } = g.closed()
    g.works = false
    const deps = g.deps.bind(g)
    g.deps = (role) => { const made = deps(role); return { ...made, tracker: { ...made.tracker, release: async () => false } } }
    await g.named(issue)
    g.deps = deps
    g.unlabel(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 1 })
  })

  it('keeps an item it handed back deferred, however the repository was spelled to it', async () => {
    const { issue } = await asked({ repo: 'o/api', queried: false })
    g.works = false
    await g.named(issue, BACKEND, undefined, 'O/API')
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 1 })
  })

  // @scenario work-triage: A person names a handed-back item
  it('works an item handed back, which stays deferred', async () => {
    const issue = await handedBack()
    g.works = false
    await g.named(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 1 })
  })
})

describe('what the prompts mark', () => {
  const thread = (): { handoff: string | undefined; answers: string[] } => {
    const { thread: t } = g.triaged.at(-1)!
    return { handoff: t.handoff, answers: t.answers.map((a) => a.body) }
  }

  // @scenario work-triage: A no before the question is marked as an answer
  it('marks a reply to a close as an answer before the question too, and nothing from before the close', async () => {
    const issue = await handedBack()
    g.say(issue, 'yes, on 1.2')
    await g.cycle()
    g.close(issue.pulls[0]!)
    g.say(issue, 'no')
    g.judge = () => 'skip'
    await g.cycle()
    expect(thread()).toEqual({ handoff: undefined, answers: ['no'] })
  })

  it('marks the question as the handoff, and only what answers it', async () => {
    const { issue } = await asked()
    const question = g.questions(issue)[0]!
    g.say(issue, 'me too', GUEST)
    g.say(issue, question.body, GUEST)
    g.say(issue, 'yes')
    await g.cycle()
    expect(thread()).toEqual({ handoff: question.link, answers: ['yes'] })
    expect(g.workers[0]!.prompt).toMatch(/ handoff>\n\*\*backend\*\*'s pull request[\s\S]* answer>\nyes\n/)
  })

  // @scenario work-triage: One role reads another role's question
  it('marks another role’s question, and a reply to it', async () => {
    const frontend = roleNamed('frontend')
    const { issue } = await asked()
    g.say(issue, 'frontend should do it')
    await g.cycle(frontend)
    expect(thread()).toEqual({ handoff: g.questions(issue)[0]!.link, answers: ['frontend should do it'] })
    expect(g.questions(issue).every((q) => q.author === botOf('backend'))).toBe(true)
  })

  it('marks a handoff that came after the close, and no answer from before it', async () => {
    const { issue } = await asked()
    g.say(issue, 'yes')
    g.works = false
    await g.cycle()
    g.say(issue, 'on 1.2')
    await g.cycle()
    expect(thread()).toEqual({ handoff: issue.comments.filter((c) => c.body.includes('I could not reproduce this.'))[0]!.link, answers: ['on 1.2'] })
  })
})

describe('a verdict on an item', () => {
  it('is lifted by a reply in the second of the last comment it covers, where that is the item’s first', async () => {
    const at = '2026-12-20T09:00:00Z'
    const said = (link: string) => ({ author: 'wren', at, body: 'yes', link, accounts: {} })
    const reads = {
      comments: async () => [said('one'), said('two')], editsSince: async () => [], mayWrite: async () => true,
    }
    const verdict = { last: { link: 'one', at }, readAt: at, at }
    const standing = await standingOf(
      g.candidate(g.issue()), { declined: { backend: verdict } }, { role: 'backend', identity: ME, holder: 'igor:backend' }, reads,
    )
    expect(standing).toEqual({ deferral: 'answered', answeredAt: at })
  })
})
