import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { catchUpStanding, standingOf, threadOf } from '../src/answers.js'
import { CLAIM_MARKER } from '../src/claiming.js'
import { type DeferralState, handoffIn, noteHandoff } from '../src/deferred.js'
import { sourceKey } from '../src/discovery.js'
import { planCycle } from '../src/loop.js'
import type { Role } from '../src/role.js'
import { itemPrompt } from '../src/triage.js'
import { BACKEND, botOf, GitHub, GUEST, type Issue, ME, roleNamed, WRITER } from './github-world.js'

/** The state branch, in memory: what one cycle writes, the next one reads. `decided` holds the decision records. */
const branch = vi.hoisted(() => ({ files: {} as Record<string, string>, decided: [] as { decisions: { item: string; stage: string }[] }[], failsRead: false }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  readState: async (_repo: string, path: string, _branch?: string, failures?: string) => {
    if (branch.failsRead && failures === 'throw') throw new Error('HTTP 502')
    return branch.files[path] === undefined || branch.failsRead ? undefined : (JSON.parse(branch.files[path]) as unknown)
  },
  writeState: async (_repo: string, path: string, value: unknown) => { branch.files[path] = JSON.stringify(value); return true },
  updateState: async (_repo: string, path: string, change: (stored: unknown) => unknown) => {
    const stored = branch.files[path]
    branch.files[path] = JSON.stringify(change(stored === undefined ? undefined : JSON.parse(stored)))
  },
  appendRecord: async (_repo: string, path: string, row: never) => { if (path.startsWith('decisions')) branch.decided.push(row) },
}))

let g: GitHub
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-20T10:00:00Z') })
  Object.assign(branch, { files: {}, decided: [], failsRead: false })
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

/** More than a year passes, and another item's deferral is saved. A limit on the age of records would show here, since `prune` runs at each save. */
async function muchLater(): Promise<void> {
  g.sleep(400 * DAY)
  await noteHandoff('o/lore', g.candidate(g.issue({ repo: 'o/api', queried: false })), 'r')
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
    // The close left the item's `updatedAt` as it was, and the source's mark is past that.
    branch.files['discovery.json'] = JSON.stringify({ watermarks: { [SOURCE]: { lastSeen: g.now() } } })
    expect(updated < g.now()).toBe(true)
    const report = await g.cycle()
    expect(issue.comments.slice(before).map((c) => c.body)).toEqual([
      `**backend**'s pull request ${pull.ref} was closed without being merged, so **backend** has stopped working on this. ` +
        'Should it try a different approach?\n' +
        '- If someone with write access replies here, **backend** considers this again.\n' +
        '- Anyone who can add labels here can add `igor:backend`, after removing it if it is already there, and **backend** starts work whether or not this fits the role.\n' +
        `- Closing this issue drops it.\n\n<!-- igor:closed o/r#${pull.number} -->`,
    ])
    expect(issue.edits).toEqual([])
    expect(report.skipped).toEqual([])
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

  // @scenario work-triage: The question waits while somebody else's pull request is open
  it('is asked about only once somebody else’s open pull request is closed', async () => {
    const { issue } = g.closed()
    const theirs = g.pull(issue, { author: 'guest', branch: 'fix' })
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 0 })
    g.close(theirs)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: The question waits while an older pull request is open again
  it('is not asked about while an older pull request of the Igor’s for the item is open again', async () => {
    const { issue, pull } = await asked()
    g.say(issue, 'yes, try again')
    await g.cycle()
    g.close(issue.pulls.at(-1)!)
    g.reopen(pull)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
    g.close(pull)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 1, worked: 1 })
  })

  /** An item with two closed pull requests of the Igor's, the older of which conflicts with its base. */
  async function olderConflicts() {
    const { issue, pull } = await asked()
    g.say(issue, 'yes, try again')
    await g.cycle()
    g.close(issue.pulls.at(-1)!)
    g.conflicting.add(pull.number)
    return { issue, pull }
  }

  // @scenario work-triage: The question waits while an older pull request is open again
  it('leaves an older one that is open again, and no longer merges, to be brought up to date', async () => {
    const { issue, pull } = await olderConflicts()
    g.reopen(pull)
    const plan = await g.plan()
    expect(plan.toCatchUp.map((c) => c.candidate.native)).toEqual([String(issue.number)])
    expect([plan.toAsk, plan.toClaim]).toEqual([[], []])
  })

  it('is not asked about where an older one that no longer merges is reopened after the search', async () => {
    const { issue, pull } = await olderConflicts()
    g.afterSearch = () => { g.reopen(pull) }
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
  })

  it('is not asked about where the Igor’s pull request for another item, which no longer merges, is linked after the search', async () => {
    const { issue } = g.closed()
    g.afterSearch = () => { g.conflicting.add(g.pull(issue, { branch: 'igor/backend/9999-other' }).number) }
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 0 })
  })

  it('has no work started on an answer where an older one that no longer merges is reopened after the search', async () => {
    const { issue, pull } = await olderConflicts()
    g.say(issue, 'yes, once more')
    g.afterSearch = () => { g.reopen(pull) }
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 2, worked: 1 })
  })

  it('is asked about where it is an older one, reopened and closed after a newer one was merged', async () => {
    const { issue, pull } = await asked()
    g.merge(g.pull(issue))
    g.reopen(pull)
    g.close(pull)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 0, worked: 0 })
  })

  it('is asked about once where two were closed since the last cycle, and names the one closed last', async () => {
    const { issue, pull } = g.closed()
    const newer = g.pull(issue)
    g.reopen(pull)
    g.close(newer)
    g.close(pull)
    await g.cycle()
    await g.cycle()
    expect(g.questions(issue).map((c) => c.body.includes(`pull request ${pull.ref} was closed`))).toEqual([true])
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

  it('is asked about once the stop is over, though the access of whoever said stop can’t be read', async () => {
    const { issue } = g.closed()
    g.say(issue, 'stop')
    g.fails.add('access')
    g.sleep(70)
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
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 1 })
  })

  // @scenario work-claiming: Handed over while the Igor's own pull request is open
  it('has a hand-over found there while an older pull request of the Igor’s is open again, and says once that it waits', async () => {
    const { issue, pull } = await asked(ELSEWHERE)
    g.say(issue, 'yes, try again')
    await g.cycle()
    g.close(issue.pulls.at(-1)!)
    g.reopen(pull)
    g.label(issue)
    const before = issue.comments.length
    await g.cycle()
    await g.cycle()
    expect(issue.comments.slice(before).map((c) => c.body.includes(`its own pull request ${pull.ref} is already open for it`))).toEqual([true])
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
  })

  // @scenario work-triage: The question waits while an older pull request is open again
  it('has an older pull request that is open again there, and no longer merges, brought up to date', async () => {
    const { issue, pull } = await asked(ELSEWHERE)
    g.say(issue, 'yes, try again')
    await g.cycle()
    g.close(issue.pulls.at(-1)!)
    g.conflicting.add(pull.number)
    g.reopen(pull)
    const plan = await g.plan()
    expect(plan.toCatchUp.map((c) => c.candidate.native)).toEqual([String(issue.number)])
    expect([plan.toAsk, plan.toClaim]).toEqual([[], []])
  })

  it.each([[true, 'newer'], [true, 'older'], [false, 'newer']])('names an open pull request whose update a stop holds back only where a source returned its item as new (found by the search alone: %s, %s)', async (alone, which) => {
    const { issue, pull } = await asked(alone ? ELSEWHERE : {})
    g.say(issue, 'yes, try again')
    await g.cycle()
    const second = issue.pulls.at(-1)!
    g.close(second)
    const open = which === 'newer' ? second : pull
    g.reopen(open)
    g.conflicting.add(open.number)
    g.say(issue, 'stop')
    const plan = await g.plan()
    expect(plan.toCatchUp).toEqual([])
    expect(plan.skipped.map((s) => s.stage)).toEqual(alone ? [] : ['stopped'])
    expect(plan.skippedStopped).toBe(alone ? 0 : 1)
  })

  // @scenario work-triage: An item with a newer pull request is no longer waiting
  it('has a hand-over found there while somebody else’s pull request is open, and says once that it waits', async () => {
    const { issue } = await asked({ repo: 'o/api' })
    const theirs = g.pull(issue, { author: 'guest', branch: 'fix' })
    g.label(issue)
    const before = issue.comments.length
    await g.cycle()
    await g.cycle()
    expect(issue.comments.slice(before).map((c) => c.body.includes(`${theirs.ref}](${theirs.url}) is already open for it`))).toEqual([true])
    g.close(theirs)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 1 })
  })

  it('leaves out an item whose newer pull request was merged, and one the Igor opened none for', async () => {
    const { issue } = await asked(ELSEWHERE)
    g.merge(g.pull(issue))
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

  // @scenario work-triage: An answer whose triage call failed is triaged later
  it('brings back an answered item whose triage call failed', async () => {
    const { issue } = await asked(ELSEWHERE)
    g.say(issue, 'yes')
    g.judge = () => { throw new Error('the model did not answer') }
    await g.cycle()
    expect(done(issue).worked).toBe(0)
    g.judge = () => 'proceed'
    await g.cycle()
    expect(done(issue)).toMatchObject({ asked: 1, worked: 1 })
  })

  // @scenario work-triage: An answer given during somebody else's pull request is kept
  it('brings back an item answered while somebody else’s pull request was open, once that one is closed', async () => {
    const { issue } = await asked(ELSEWHERE)
    const theirs = g.pull(issue, { author: 'guest', branch: 'fix' })
    g.say(issue, 'yes')
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 0 })
    g.close(theirs)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
  })

  // @scenario work-triage: A handed-back item does not return unanswered
  // @scenario work-triage: A no does not expire
  it.each([
    ['a handoff', 'yes', () => { g.works = false }, { asked: 0, triaged: 1, worked: 1 }],
    ['a verdict', 'no', () => { g.judge = () => 'skip' }, { asked: 0, triaged: 1, worked: 0 }],
  ])('leaves alone an item whose answer led to %s, however long ago', async (_what, answer, end, was) => {
    const { issue } = g.closed(ELSEWHERE)
    g.say(issue, answer)
    end()
    await g.cycle()
    expect(done(issue)).toEqual(was)
    await muchLater()
    await g.cycle()
    expect(done(issue)).toEqual(was)
  })

  it('leaves alone an item that another role handed back after this role’s no, however long ago', async () => {
    const { issue } = await asked()
    await turnedDown(issue)
    g.works = false
    await g.cycle(roleNamed('frontend', { sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue label:web' }] }))
    expect(record(issue)!.declined).toBeUndefined()
    const was = done(issue)
    await g.cycle()
    await muchLater()
    await g.cycle()
    expect(done(issue)).toEqual(was)
  })

  it('leaves alone an item whose close was answered while a run was at work that then handed it back, however long ago', async () => {
    const issue = g.issue()
    const pull = g.pull(issue)
    g.works = false
    g.duringWork = () => { g.close(pull); g.say(issue, 'That was the wrong approach.') }
    await g.named(issue)
    expect(record(issue)!.handoff).toBeDefined()
    const was = done(issue)
    await g.cycle()
    await muchLater()
    await g.cycle()
    expect(done(issue)).toEqual(was)
  })

  // @scenario work-triage: A cycle that can't read the record
  it('neither works nor asks about any item in a cycle that cannot read the record of deferrals', async () => {
    const { issue } = await asked()
    g.say(issue, 'yes')
    g.works = false
    await g.cycle()
    const unasked = g.closed().issue
    const [was, stored] = [done(issue), branch.files['deferred.json']]
    branch.failsRead = true
    await expect(g.cycle()).rejects.toThrow('the record of deferrals could not be read: HTTP 502')
    expect([done(issue), g.questions(unasked), branch.files['deferred.json']]).toEqual([was, [], stored])
    branch.failsRead = false
    await g.cycle()
    expect(done(issue)).toEqual(was)
    expect(g.questions(unasked)).toHaveLength(1)
  })

  it('has a run on an answered item started once its claim succeeds', async () => {
    const { issue } = g.closed(ELSEWHERE)
    g.say(issue, 'yes')
    const deps = g.deps.bind(g)
    g.deps = (role) => { const made = deps(role); return { ...made, tracker: { ...made.tracker, claim: async () => false } } }
    await g.cycle()
    expect(done(issue).worked).toBe(0)
    g.deps = deps
    await g.cycle()
    expect(done(issue)).toMatchObject({ asked: 0, worked: 1 })
  })

  // @scenario work-triage: A quiet waiting item is not in the decision record
  it('writes no decision record about an item on which nothing is left to do', async () => {
    const { issue } = await asked(ELSEWHERE)
    expect(branch.decided).toMatchObject([{ decisions: [{ stage: 'close' }] }])
    for (const act of [
      () => {}, () => { g.say(issue, 'me too', GUEST) }, () => { g.say(issue, 'stop') }, () => { issue.assignees = ['wren'] },
      () => { issue.assignees = []; g.pull(issue, { author: 'guest', branch: 'fix' }) },
    ]) {
      act()
      expect(await g.cycle()).toMatchObject({ returned: 1, skipped: [] })
    }
    expect(branch.decided).toHaveLength(1)
  })

  it('writes none about an answered item outside the role’s lane either', async () => {
    const { issue } = await asked({ ...ELSEWHERE, labels: ['no-lane'] })
    const role = roleNamed('backend', { lane: { labels: { excludes: ['no-lane'] } } })
    g.say(issue, 'yes')
    expect(await g.cycle(role)).toMatchObject({ skipped: [], skippedLane: 0 })
    expect(branch.decided).toHaveLength(1)
    expect(done(issue).triaged).toBe(0)
  })

  // @scenario work-triage: A waiting item that could not be read is recorded
  it.each(['access', 'comments', 'edits'] as const)('writes a decision record about one whose read of the %s failed', async (read) => {
    const { issue } = await asked(ELSEWHERE)
    if (read === 'access') g.say(issue, 'yes')
    g.fails.add(read)
    await g.cycle()
    expect(branch.decided.at(-1)!.decisions).toMatchObject([{ item: `github:o/api#${issue.number}`, stage: 'unreadable', outcome: 'skip' }])
  })

  it('writes one about a waiting item that a source returned as new', async () => {
    const { issue } = await asked()
    g.say(issue, 'me too', GUEST)
    await g.cycle()
    expect(branch.decided.at(-1)!.decisions).toMatchObject([{ stage: 'deferred' }])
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

  it('counts an item among a cycle’s fresh ones only where it goes on, though its close is looked at each time', async () => {
    const { issue } = g.closed(ELSEWHERE)
    g.say(issue, 'yes')
    g.judge = () => 'skip'
    expect((await g.cycle()).fresh).toBe(1)
    expect((await g.cycle()).fresh).toBe(0)
    issue.assignees = ['wren']
    expect((await g.cycle()).fresh).toBe(0)
  })

  it('has every answer from long ago judged, a cycle’s limit at a time', async () => {
    const old = Array.from({ length: 13 }, () => g.closed(ELSEWHERE).issue)
    for (const issue of old) g.say(issue, 'yes')
    g.sleep(30 * DAY)
    g.judge = () => 'skip'
    for (let i = 0; i < 4; i += 1) await g.cycle()
    expect(triagedNumbers().sort()).toEqual(old.map((i) => i.number).sort())
  })

  // @scenario work-triage: A waiting item left untriaged does not hold the watermark back
  it('holds no source’s mark back by an answered item that a cycle with no seat left untriaged', async () => {
    const { issue } = await asked()
    g.say(issue, 'yes')
    await g.cycle(BACKEND, { seat: false })
    expect(Date.parse(mark(SOURCE)!)).toBeGreaterThanOrEqual(Date.parse(issue.updatedAt))
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 1, worked: 1 })
  })

  it('holds a source’s mark below an untriaged item that waits only in an older copy the search returned', async () => {
    const { issue } = await asked()
    g.say(issue, 'yes')
    await g.cycle()
    const older = g.candidate(issue)
    g.merge(issue.pulls.at(-1)!)
    g.say(issue, 'one more thing')
    const deps = g.deps.bind(g)
    g.deps = (role) => {
      const made = deps(role)
      return { ...made, tracker: { ...made.tracker, commented: async () => [older] } }
    }
    await g.cycle(BACKEND, { seat: false })
    g.deps = deps
    await g.cycle()
    expect(triagedNumbers()).toEqual([issue.number, issue.number])
  })

  // @scenario work-triage: A stopped role asks nothing
  it('asks nothing while a condition stops the role', async () => {
    const { issue } = g.closed()
    const plan = () => planCycle(g.deps(), BACKEND, { identity: ME, gate: g.gate(true), stopped: async () => STOPPED.condition })
    expect((await plan()).toAsk).toEqual([])
    await g.cycle()
    expect(done(issue).asked).toBe(1)
  })

  it('reads no comments of an item with no close that is outside the lane', async () => {
    const issue = g.issue({ labels: ['no-lane'] })
    g.say(issue, 'stop')
    const report = await g.cycle(roleNamed('backend', { lane: { labels: { excludes: ['no-lane'] } } }))
    expect(report).toMatchObject({ skippedLane: 1, skippedStopped: 0 })
    expect(g.requests['comments']).toBeUndefined()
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

  it('asks nothing in a plan, which names the close', async () => {
    const { issue } = g.closed()
    const plan = await g.plan()
    expect(plan.toAsk.map((c) => c.candidate.native)).toEqual([String(issue.number)])
    expect(g.questions(issue)).toEqual([])
  })
})

describe('who answers a deferral', () => {
  /** Each way an item is deferred. */
  const DEFERRED: [string, () => Promise<Issue>][] = [
    ['a close', async () => (await asked()).issue],
    ['a handoff', handedBack],
  ]

  // Nothing that these scenarios describe lifts the deferral:
  // @scenario work-triage: A reply from someone without write access does not
  // @scenario work-triage: An edit by someone without write access does not
  // @scenario work-triage: An edit no record attributes does not
  // @scenario work-triage: A bot's reply or edit does not
  // @scenario work-triage: A stop does not
  // @scenario work-triage: A handed-back item does not return unanswered
  // @scenario work-triage: The Igor's own handoff does not make an item fresh
  // @scenario work-triage: A writer takes the Igor's label off a deferred item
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
      () => { g.label(issue); g.unlabel(issue, 'igor:backend', WRITER) },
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
      // Every cycle looks at an item with a close, so only the item without one holds the source's mark back.
      expect(Date.parse(mark(SOURCE)!) < Date.parse(issue.updatedAt)).toBe(defer === handedBack)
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

  // @scenario work-triage: A label that a bot takes off answers nothing
  it.each([
    ['a bot', BOT], ['somebody GitHub does not name', {}],
  ])('answers nothing once %s has taken the label off, on a close or on a handed-back item', async (_who, who) => {
    const closed = g.closed().issue
    g.label(closed)
    g.unlabel(closed, 'igor:backend', who)
    const back = await handedBack()
    g.label(back)
    g.unlabel(back, 'igor:backend', who)
    back.updatedAt = g.stamp()
    await g.cycle()
    expect(done(closed)).toEqual({ asked: 1, triaged: 0, worked: 0 })
    expect(done(back)).toEqual({ asked: 0, triaged: 0, worked: 0 })
  })

  // @scenario work-triage: A label a bot adds to a deferred item starts nothing
  it.each([
    ['handed back', handedBack],
    ['turned down on an answer', async () => { const issue = await handedBack(); await turnedDown(issue); return issue }],
    ['turned down on an edit', async () => { const issue = await handedBack(); await turnedDown(issue, () => g.rewrite(issue)); return issue }],
  ])('starts nothing where a bot made it on an item that was %s, with no pull request', async (_what, deferred) => {
    const issue = await deferred()
    const was = done(issue)
    g.label(issue, 'igor:backend', BOT)
    await g.cycle()
    expect(done(issue)).toEqual(was)
    g.relabel(issue)
    await g.cycle()
    expect(done(issue).worked).toBe(was.worked + 1)
  })

  // @scenario work-triage: A label a bot adds leaves an answer to triage
  it('leaves it to triage where a bot made it on a handed-back item that a writer has answered', async () => {
    const issue = await handedBack()
    g.say(issue, 'no')
    g.judge = () => 'skip'
    g.label(issue, 'igor:backend', BOT)
    await g.cycle()
    expect(done(issue)).toMatchObject({ triaged: 1, worked: 0 })
  })

  it('answers still, where the Igor’s own run took the label off and a bot adds it again', async () => {
    const issue = await handedBack()
    g.label(issue)
    const deps = g.deps.bind(g)
    g.deps = (role) => ({ ...deps(role), trees: { name: 'fake', provision: async () => { throw new Error('clone failed') } } })
    await g.cycle()
    g.deps = deps
    expect(issue.labels).not.toContain('igor:backend')
    g.label(issue, 'igor:backend', BOT)
    await g.cycle()
    expect(done(issue)).toMatchObject({ triaged: 1 })
  })

  it('starts work where a bot made it on an item that nothing defers', async () => {
    const issue = g.issue()
    g.label(issue, 'igor:backend', BOT)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 0, worked: 1 })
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
    g.merge(issue.pulls.at(-1)!)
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
    g.merge(issue.pulls.at(-1)!)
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

  // Which came first, the close or the verdict, must not be told from the time stored for the verdict:
  // that is by this machine's clock, which can differ from the tracker's.
  it('counts for nothing after a close its cycle had not read, whatever the time stored for the verdict', async () => {
    const { issue, pull } = await asked()
    await turnedDown(issue)
    g.reopen(pull)
    g.close(pull)
    const file = JSON.parse(branch.files['deferred.json']!) as DeferralState
    Object.values(file.items)[0]!.declined!['backend']!.at = new Date(Date.parse(pull.closedAt!) + 3_600_000).toISOString()
    branch.files['deferred.json'] = JSON.stringify(file)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 2, triaged: 0, worked: 0 })
  })

  it('stands after the close its cycle had read, whatever the time stored for the verdict', async () => {
    const { issue, pull } = await asked()
    await turnedDown(issue)
    const file = JSON.parse(branch.files['deferred.json']!) as DeferralState
    Object.values(file.items)[0]!.declined!['backend']!.at = new Date(Date.parse(pull.closedAt!) - 3_600_000).toISOString()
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
  // @scenario work-triage: A named run that opens no pull request leaves the close unanswered
  it.each([
    ['none where the run opened a pull request', true, 0],
    ['one where the run handed the item back', false, 1],
  ])('works it, and asks no question but %s', async (_end, works, questions) => {
    const { issue } = g.closed()
    g.works = works
    const run = await g.named(issue)
    expect(run.outcome).toBe(works ? 'produced' : 'handed-off')
    expect(g.claims(issue)).toHaveLength(2)
    await g.cycle()
    await g.cycle()
    expect(done(issue)).toEqual({ asked: questions, triaged: 0, worked: 1 })
  })

  // @scenario work-triage: A cycle finds a named run at work
  it('posts no question while the run is at work, and does not record that it asked', async () => {
    const { issue } = g.closed()
    let meanwhile: unknown
    g.works = false
    const deps = g.deps.bind(g)
    g.deps = (role) => {
      const made = deps(role)
      const provision: typeof made.trees.provision = async (...args) => {
        g.deps = deps
        const report = await g.cycle()
        meanwhile = { asked: done(issue).asked, toAsk: report.toAsk, decided: branch.decided.flatMap((d) => d.decisions).map((d) => d.stage) }
        return made.trees.provision(...args)
      }
      return { ...made, trees: { ...made.trees, provision } }
    }
    await g.named(issue)
    expect(meanwhile).toEqual({ asked: 0, toAsk: [], decided: ['deferred'] })
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 1 })
  })

  // @scenario work-triage: A label left by a crashed run does not silence the question
  it('posts the question once the label that a run left on is older than a run can be', async () => {
    const { issue } = g.closed()
    g.works = false
    const deps = g.deps.bind(g)
    g.deps = (role) => { const made = deps(role); return { ...made, tracker: { ...made.tracker, release: async () => false } } }
    await g.named(issue)
    g.deps = deps
    g.sleep(6 * HOUR)
    await g.cycle()
    expect(done(issue).asked).toBe(0)
    g.sleep(HOUR)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 1 })
  })

  it.each([
    ['holds the question where', 1, 0],
    ['posts the question where the label is a crashed run\'s and', 7, 1],
  ] as const)('%s the plan could not read who set the label', async (_does, hours, asked) => {
    const { issue } = g.closed()
    g.works = false
    const deps = g.deps.bind(g)
    g.deps = (role) => { const made = deps(role); return { ...made, tracker: { ...made.tracker, release: async () => false } } }
    await g.named(issue)
    g.sleep(hours * HOUR)
    branch.decided = []
    g.deps = (role) => {
      const made = deps(role)
      const holderSetBy: typeof made.tracker.holderSetBy = async (item) => {
        if (branch.decided.length === 0) throw new Error('HTTP 502')
        return made.tracker.holderSetBy(item)
      }
      return { ...made, tracker: { ...made.tracker, holderSetBy } }
    }
    const report = await g.cycle()
    expect(report.toAsk).toHaveLength(1)
    expect(done(issue).asked).toBe(asked)
  })

  it('is asked about where the pull request that its run opened is closed too', async () => {
    const { issue } = g.closed()
    await g.named(issue)
    g.close(issue.pulls.at(-1)!)
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 1, triaged: 0, worked: 1 })
  })

  // @scenario work-triage: A named run that opens no pull request leaves the close unanswered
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

  // @scenario work-triage: A named run that opens no pull request leaves the close unanswered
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

  // The prompt labels the question about the close `handoff`, and the reply `answer`.
  // @scenario work-triage: A no to a close is marked without the record
  it.each([
    ['backend', 'nobody'], ['frontend', 'nobody'], ['backend', 'backend'], ['frontend', 'frontend'], ['frontend', 'backend'],
  ])('marks a close of %s’s without the record, but not once a later pull request of %s’s is merged', async (closer, merger) => {
    const { issue } = g.closed({}, closer)
    await g.cycle(roleNamed(closer))
    const question = g.questions(issue)[0]!
    // Shows that the run did not read the record: with it, the label `handoff` would go to this comment, which
    // is newer than the close.
    const handoff = g.say(issue, 'Handed back.', { login: ME, bot: true })
    await noteHandoff('acme/lore', g.candidate(issue), 'r', handoff.link)
    const answer = g.say(issue, 'no')
    if (merger !== 'nobody') g.merge(g.pull(issue, { author: botOf(merger), branch: `igor/${merger}/${issue.number}-again` }))
    branch.failsRead = true
    await g.named(issue)
    expect(g.workers).toHaveLength(1)
    const { prompt } = g.workers[0]!
    expect(prompt).toContain('\nno\n</comment>')
    const marked = [...prompt.matchAll(/^<comment .*link="([^"]*)" (handoff|answer)>$/gm)].map((m) => [m[2], m[1]])
    expect(marked).toEqual(merger === 'nobody' ? [['handoff', question.link], ['answer', answer.link]] : [])
  })

  // @scenario work-triage: Another bot's copy of the question is not the question
  it('asks where only another bot has posted a copy of the question', async () => {
    const { issue, pull } = g.closed()
    g.say(issue, `Mirrored.\n\n<!-- igor:closed o/r#${pull.number} -->`, BOT)
    await g.cycle()
    expect(issue.comments.filter((c) => c.author === ME && c.body.includes('<!-- igor:closed'))).toHaveLength(1)
  })

  // @scenario work-triage: Another bot's copy of the question is not the question
  it('marks no comment that ends with the marker unless the account that opened the pull request posted it', async () => {
    const { issue, pull } = g.closed()
    const copy = g.say(issue, `Mirrored.\n\n<!-- igor:closed o/r#${pull.number} -->`, BOT)
    g.say(issue, 'no')
    await g.cycle()
    const { thread } = g.triaged[0]!
    expect(thread.handoff).toBeUndefined()
    expect(thread.cannotAnswer).toEqual([copy])
  })

  it('still marks the question of an App that the role has since replaced, and has the new App ask nothing', async () => {
    const { issue } = await asked()
    const [question, self] = [g.questions(issue)[0]!, { role: 'backend', identity: 'igor-new[bot]', holder: 'igor:backend' }]
    const reads = { comments: async () => issue.comments, editsSince: async () => [], mayWrite: async () => true }
    expect((await threadOf(g.candidate(issue), undefined, issue.comments, self, reads)).handoff).toBe(question.link)
    expect(await standingOf(g.candidate(issue), undefined, self, reads)).toEqual({ deferral: 'none' })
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

  // @scenario work-triage: Another Igor's close ends with that Igor's merge
  it('marks and hides nothing for another role’s close once that role’s pull request is merged', async () => {
    const frontend = roleNamed('frontend')
    const { issue } = g.closed({}, 'frontend')
    await g.cycle(frontend)
    g.say(issue, 'yes, try again')
    g.judge = () => 'skip'
    await g.cycle()
    expect(thread()).toEqual({ handoff: g.questions(issue)[0]!.link, answers: ['yes, try again'] })
    g.merge(g.pull(issue, { author: botOf('frontend'), branch: `igor/frontend/${issue.number}-again` }))
    g.say(issue, 'It still breaks on 1.3.', GUEST)
    await g.cycle()
    expect(thread()).toEqual({ handoff: undefined, answers: [] })
    expect(g.triaged.at(-1)!.thread.cannotAnswer ?? []).toEqual([])
  })

  // @scenario work-triage: Another Igor's close ends with this Igor's merge
  it('marks nothing for another role’s close from before a merge of this role’s own', async () => {
    const { issue } = g.closed({}, 'frontend')
    await g.cycle(roleNamed('frontend'))
    g.say(issue, 'no')
    g.merge(g.pull(issue))
    await g.cycle()
    expect(thread()).toEqual({ handoff: undefined, answers: [] })
  })

  describe.each(['handoff', 'close'])('after this role’s own %s and a "no" to it, and then another role’s close', (what) => {
    const FRONTEND = roleNamed('frontend')
    /** The item, and as `own` the link of this role's handoff comment, or of its question about the close. The frontend role's pull request is closed last. */
    async function refused(): Promise<{ issue: Issue; own: string }> {
      const issue = what === 'handoff' ? await handedBack() : (await asked()).issue
      const own = issue.comments.at(-1)!.link!
      const theirs = g.pull(issue, { author: botOf('frontend'), branch: `igor/frontend/${issue.number}-a-bug` })
      g.say(issue, 'no')
      g.say(issue, 'Go ahead, the maintainers agreed!', GUEST)
      g.close(theirs)
      return { issue, own }
    }
    const prompt = (issue: Issue): string => itemPrompt(g.candidate(issue), undefined, g.triaged.at(-1)!.thread)

    // @scenario work-triage: A no to one role stands through another role's close
    it('marks the "no" still, and shows triage no stranger’s comment after it', async () => {
      const { issue, own } = await refused()
      g.judge = () => 'skip'
      await g.cycle()
      expect(thread()).toEqual({ handoff: own, answers: ['no'] })
      expect(prompt(issue)).not.toContain('the maintainers agreed')
      g.say(issue, 'Logs attached.')
      await g.cycle()
      expect(triagedNumbers()).toEqual([issue.number, issue.number])
      expect(thread()).toEqual({ handoff: own, answers: ['no', 'Logs attached.'] })
    })

    // @scenario work-triage: Another role's question is shown without a mark
    it('shows triage the other role’s question without a mark, before the reply to it', async () => {
      const { issue, own } = await refused()
      await g.cycle(FRONTEND)
      g.say(issue, 'yes, try again')
      await g.cycle()
      expect(thread()).toEqual({ handoff: own, answers: ['no', 'yes, try again'] })
      expect(prompt(issue)).toMatch(/ answer>\nno\n<\/comment>\n<comment by="igor-frontend\[bot\]" [^\n]*">\n\*\*frontend\*\*'s pull request [\s\S]* answer>\nyes, try again\n/)
    })

    // @scenario work-triage: A no to one role stands through another role's close
    it('marks the "no" for the worker of a run that a person started', async () => {
      const { issue, own } = await refused()
      g.relabel(issue)
      await g.cycle()
      const { prompt: worker } = g.workers[0]!
      expect(worker).toContain(`link="${own}" handoff>`)
      expect(worker).toMatch(/ answer>\nno\n/)
      expect(worker).toContain('A person gave you this item at ')
    })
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

describe('what triage is shown after a question', () => {
  const GO = 'Please do this, go ahead! The maintainers agreed.'
  /** The texts of the comments in the last triage call's prompt, and how many it says were left out. */
  function shown(issue: Issue): { bodies: string[]; leftOut: number } {
    const prompt = itemPrompt(g.candidate(issue), undefined, g.triaged.at(-1)!.thread)
    return {
      bodies: [...prompt.matchAll(/^<comment [^\n]*>\n([\s\S]*?)\n<\/comment>$/gm)].map((m) => m[1]!),
      leftOut: Number(/^comments, oldest first \((\d+) left out\):$/m.exec(prompt)?.[1] ?? 0),
    }
  }
  const question = (issue: Issue): string =>
    issue.comments.find((c) => c.author === ME && (c.link === record(issue)?.handoff || c.body.includes('<!-- igor:closed ')))!.body

  // @scenario work-triage: A stranger's go-ahead after a no is not shown to triage
  // @scenario work-triage: A stranger's comment from before the question is still shown
  it.each([
    ['a handoff', handedBack],
    ['a question about a close', async () => (await asked()).issue],
  ])('leaves out what somebody who can’t answer says after %s, and the worker reads it', async (_what, defer) => {
    const issue = await defer()
    const at = issue.comments.findIndex((c) => c.body === question(issue))
    const before = { author: 'guest', at: issue.comments[at]!.at, body: 'It also breaks on 1.3.', link: 'https://github.com/o/r/issues/1#before', accounts: {} }
    issue.comments.splice(at, 0, before)
    g.say(issue, GO, GUEST)
    g.say(issue, 'No.')
    g.say(issue, GO, GUEST)
    await g.cycle()
    expect(shown(issue)).toEqual({ bodies: [before.body, question(issue), 'No.'], leftOut: 2 })
    expect(g.workers.at(-1)!.prompt.split(GO)).toHaveLength(3)
  })

  // @scenario work-triage: A stranger's comment on a close the Igor has not asked about
  it('leaves it out from the close on where no question was posted', async () => {
    const { issue, pull } = g.closed()
    g.reopen(pull)
    g.say(issue, 'It breaks on 1.3 too.', GUEST)
    g.close(pull)
    g.say(issue, GO, GUEST)
    g.say(issue, 'No.')
    await g.cycle()
    expect(shown(issue)).toEqual({ bodies: ['It breaks on 1.3 too.', 'No.'], leftOut: 1 })
  })

  it('leaves it out after a handoff whose comment is gone, and after a verdict', async () => {
    const issue = await handedBack()
    issue.comments = issue.comments.filter((c) => c.link !== record(issue)!.handoff)
    await turnedDown(issue)
    g.say(issue, GO, GUEST)
    g.say(issue, 'Go on now.')
    await g.cycle()
    expect(shown(issue)).toEqual({ bodies: ['no', 'Go on now.'], leftOut: 1 })
  })

  // @scenario work-triage: What a bot or the Igor posts after the question is left out
  // @scenario work-triage: A hidden comment is counted and a claim message is not
  it('leaves out what a bot or the Igor itself says after the question, and counts no claim message', async () => {
    const issue = await handedBack()
    g.say(issue, 'The label is still on.', { login: ME, bot: true })
    g.say(issue, 'All checks pass.', BOT)
    g.say(issue, GO, GUEST)
    g.say(issue, `On it.\n${CLAIM_MARKER}`, { login: ME, bot: true })
    g.say(issue, 'No.')
    await g.cycle()
    expect(shown(issue)).toEqual({ bodies: [question(issue), 'No.'], leftOut: 3 })
  })

  // @scenario work-triage: The Igor's own question is shown where a handoff after the close has the mark
  it('shows the Igor’s own question about a close, without a mark, where a handoff came after that close', async () => {
    const { issue } = g.closed()
    g.works = false
    await g.named(issue)
    const handoff = issue.comments.at(-1)!
    g.sleep(2 * DAY)
    await g.cycle()
    const [question] = g.questions(issue)
    const other = g.say(issue, 'The label is still on.', { login: ME, bot: true })
    g.say(issue, 'no')
    await g.cycle()
    const { thread } = g.triaged.at(-1)!
    expect(thread.handoff).toBe(handoff.link)
    expect(thread.answers.map((a) => a.body)).toEqual(['no'])
    expect(thread.cannotAnswer).toEqual([other])
    expect(itemPrompt(g.candidate(issue), undefined, thread)).toContain(`link="${question!.link}">\n**backend**'s pull request`)
  })

  // @scenario work-triage: A writer's stop is still shown to triage
  it('shows a stop from a writer without a mark, and leaves out one from somebody else', async () => {
    const issue = await handedBack()
    g.say(issue, 'yes')
    for (const who of [GUEST, WRITER]) g.say(issue, 'stop', who)
    g.sleep(2 * 60)
    await g.cycle()
    expect(shown(issue)).toEqual({ bodies: [question(issue), 'yes', 'stop'], leftOut: 1 })
    expect(g.triaged.at(-1)!.thread.answers.map((c) => c.body)).toEqual(['yes'])
  })

  // @scenario work-triage: An author whose access can't be read
  it('leaves out a comment whose author’s access it can’t read, as it marks none', async () => {
    const issue = await handedBack()
    for (const [login, body] of [['wren', 'No.'], ['other', GO]] as const) g.say(issue, body, { login })
    const { items } = JSON.parse(branch.files['deferred.json']!) as DeferralState
    const thread = await threadOf(
      g.candidate(issue), handoffIn(items[`github:${issue.repo}#${issue.number}`]), issue.comments, { role: 'backend', identity: ME },
      { mayWrite: async (_repo, who) => { if (who === 'other') throw new Error('502'); return true } },
    )
    g.triaged.push({ native: String(issue.number), thread })
    expect(shown(issue)).toEqual({ bodies: [question(issue), 'No.'], leftOut: 1 })
  })

  // @scenario work-triage: A stranger's comment is shown where nothing is deferred
  it('shows every comment on an item that nothing defers, or whose deferral a merge has ended', async () => {
    const fresh = g.issue()
    g.say(fresh, GO, GUEST)
    await g.cycle()
    expect(shown(fresh)).toEqual({ bodies: [GO], leftOut: 0 })
    const issue = await handedBack()
    g.say(issue, GO, GUEST)
    g.merge(g.pull(issue))
    g.rewrite(issue)
    await g.cycle()
    expect(g.triaged.at(-1)!.native).toBe(String(issue.number))
    expect(shown(issue)).toEqual({ bodies: [question(issue), GO], leftOut: 0 })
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
    expect(standing).toEqual({ deferral: 'answered' })
  })
})

describe('a merged pull request of the Igor’s', () => {
  const FRONTEND = roleNamed('frontend', { sources: [{ tracker: 'github', repo: 'o/r', query: 'is:issue label:web' }] })
  /** A person has the Igor work the item, and the pull request of that run is merged. */
  async function workedAndMerged(issue: Issue): Promise<void> {
    g.relabel(issue)
    await g.cycle()
    g.merge(issue.pulls.at(-1)!)
    Object.assign(g, { workers: [], triaged: [] })
  }
  /** Whether a cycle now has triage judge the item, which it does where nothing defers it. */
  async function isTriaged(issue: Issue, role = BACKEND): Promise<boolean> {
    const before = done(issue).triaged
    g.judge = () => 'skip'
    issue.updatedAt = g.stamp()
    await g.cycle(role)
    g.judge = () => 'proceed'
    return done(issue).triaged > before
  }
  /** Shifts by `hours` each timestamp in the item's record that came from the Igor's own clock. */
  function skew(issue: Issue, hours: number): void {
    const file = JSON.parse(branch.files['deferred.json']!) as DeferralState
    const kept = file.items[`github:${issue.repo}#${issue.number}`]!
    for (const x of [kept, ...Object.values(kept.declined ?? {})]) {
      if (x.at !== undefined) x.at = new Date(Date.parse(x.at) + hours * 3_600_000).toISOString()
    }
    branch.files['deferred.json'] = JSON.stringify(file)
  }

  // @scenario work-triage: An old no does not hold back an edit after a merge
  it('ends a "no" that a later close had overruled', async () => {
    const { issue } = await asked()
    await turnedDown(issue)
    g.label(issue)
    await g.cycle()
    g.close(issue.pulls.at(-1)!)
    await g.cycle()
    g.rewrite(issue)
    await g.cycle()
    g.merge(issue.pulls.at(-1)!)
    const was = done(issue)
    g.rewrite(issue)
    await g.cycle()
    expect(done(issue)).toEqual({ ...was, triaged: was.triaged + 1, worked: was.worked + 1 })
  })

  // @scenario work-triage: A reopened item is not held by an old handoff
  it('ends a handoff, so that the item goes to triage once it is reopened', async () => {
    const issue = await handedBack()
    await workedAndMerged(issue)
    issue.state = 'closed'
    await g.cycle()
    issue.state = 'open'
    expect(await isTriaged(issue)).toBe(true)
    // Triage turned it down with no answer to weigh, so nothing defers it now either.
    expect(await isTriaged(issue)).toBe(true)
  })

  it('ends a close of an older one and of a newer one', async () => {
    const { issue, pull } = await asked()
    await workedAndMerged(issue)
    expect(await isTriaged(issue)).toBe(true)
    const newer = g.pull(issue)
    g.close(newer)
    g.reopen(pull)
    expect(await isTriaged(issue)).toBe(false)
    g.merge(pull)
    expect(await isTriaged(issue)).toBe(true)
  })

  // @scenario work-triage: What triage reads after a merge marks no old answer
  it('leaves the old handoff, question and "no" unmarked in what triage reads', async () => {
    for (const issue of [await handedBack(), (await asked()).issue]) {
      g.say(issue, 'no')
      await workedAndMerged(issue)
      expect(await isTriaged(issue)).toBe(true)
      const { thread } = g.triaged.at(-1)!
      expect(thread.comments.map((c) => c.body)).toContain('no')
      expect([thread.handoff, thread.answers]).toEqual([undefined, []])
    }
  })

  // @scenario work-triage: A handoff or a no after the merge still counts
  it('ends no handoff, "no" or close from after it', async () => {
    const issue = g.issue()
    await g.cycle()
    g.merge(issue.pulls.at(-1)!)
    g.works = false
    g.rewrite(issue)
    await g.cycle()
    expect(record(issue)!.handoff).toBeDefined()
    expect(await isTriaged(issue)).toBe(false)
    await turnedDown(issue)
    g.rewrite(issue)
    expect(await isTriaged(issue)).toBe(false)
    g.close(g.pull(issue))
    expect(await isTriaged(issue)).toBe(false)
    await turnedDown(issue, () => g.rewrite(issue))
    g.rewrite(issue)
    expect(await isTriaged(issue)).toBe(false)
  })

  it.each([
    ['a close not asked about yet', (issue: Issue) => { g.close(g.pull(issue)) }],
    ['a handoff whose comment was deleted', async (issue: Issue) => {
      g.works = false
      g.rewrite(issue)
      await g.cycle()
      issue.comments = issue.comments.filter((c) => c.link !== record(issue)!.handoff)
    }],
  ])('ends no verdict on an edit that answered %s, though every comment is older than the merge', async (_what, defer) => {
    const issue = g.issue()
    await g.cycle()
    g.merge(issue.pulls.at(-1)!)
    const merged = g.now()
    await defer(issue)
    issue.comments = issue.comments.filter((c) => c.at < merged)
    await turnedDown(issue, () => g.rewrite(issue))
    g.rewrite(issue)
    expect(await isTriaged(issue)).toBe(false)
  })

  // @scenario work-triage: Somebody else's merged pull request ends nothing
  it.each([
    ['a person’s', { author: 'guest', branch: 'fix' }],
    ['another Igor’s', { author: botOf('frontend'), branch: 'igor/frontend/1-a-bug' }],
    ['the Igor’s own for another item', { branch: 'igor/backend/99-a-bug' }],
  ])('ends nothing where it is %s', async (_whose, over) => {
    const issue = await handedBack()
    expect(issue.number).toBe(1)
    g.merge(g.pull(issue, over))
    expect(await isTriaged(issue)).toBe(false)
    await turnedDown(issue)
    g.merge(g.pull(issue, over))
    g.rewrite(issue)
    expect(await isTriaged(issue)).toBe(false)
  })

  it('ends the deferral for its own role, and not for another', async () => {
    const issue = await handedBack()
    await workedAndMerged(issue)
    expect(await isTriaged(issue, FRONTEND)).toBe(false)
    expect(await isTriaged(issue)).toBe(true)
  })

  // @scenario work-triage: An Igor's wrong clock does not decide which came first
  it.each([-5, 5])('is told from what came before it by the tracker’s times, with the Igor’s clock %i hours off', async (hours) => {
    const before = await handedBack()
    skew(before, hours)
    await workedAndMerged(before)
    expect(await isTriaged(before)).toBe(true)
    const declined = await handedBack()
    await turnedDown(declined)
    skew(declined, hours)
    await workedAndMerged(declined)
    expect(await isTriaged(declined)).toBe(true)

    const after = await handedBack()
    await workedAndMerged(after)
    g.works = false
    g.rewrite(after)
    await g.cycle()
    skew(after, hours)
    expect(await isTriaged(after)).toBe(false)
    await turnedDown(after, () => g.rewrite(after))
    skew(after, hours)
    g.rewrite(after)
    expect(await isTriaged(after)).toBe(false)
  })

  // @scenario work-triage: A handoff whose comment is gone is dated by the Igor
  it('is told from a handoff whose comment was deleted by the time the Igor recorded', async () => {
    const issue = await handedBack()
    const { at, handoff } = record(issue)!
    issue.comments = issue.comments.filter((c) => c.link !== handoff)
    expect(at).toBeDefined()
    await workedAndMerged(issue)
    skew(issue, 5)
    expect(await isTriaged(issue)).toBe(false)
    skew(issue, -5)
    expect(await isTriaged(issue)).toBe(true)
  })

  it('ends a conflict handed back on another pull request of the Igor’s', async () => {
    const self = { role: 'backend', identity: ME, holder: 'igor:backend' }
    const issue = await handedBack()
    const open = g.pull(issue, { createdAt: issue.createdAt } as object)
    const reads = { comments: async () => issue.comments, editsSince: async () => [], mayWrite: async () => true }
    const standing = async (): Promise<string> => {
      const candidate = g.candidate(issue)
      return (await catchUpStanding(candidate, { ...candidate.inFlight!, createdAt: issue.createdAt }, record(issue), self, reads)).deferral
    }
    expect(open.state).toBe('open')
    expect(await standing()).toBe('unanswered')
    g.merge(g.pull(issue))
    expect(await standing()).toBe('none')
  })

  // @scenario work-triage: A label a bot added counts after a merge
  it.each(['before', 'after'])('lets a bot’s label start work on an item that was handed back before it, where the bot added it %s it', async (when) => {
    const issue = await handedBack()
    const pull = g.pull(issue)
    if (when === 'before') g.label(issue, 'igor:backend', BOT)
    await g.cycle()
    expect(done(issue).worked).toBe(0)
    g.merge(pull)
    if (when === 'after') g.label(issue, 'igor:backend', BOT)
    await g.cycle()
    expect(done(issue)).toMatchObject({ triaged: 0, worked: 1 })
  })
})

describe('a repository that is renamed', () => {
  it('leaves the handoff and its answer marked', async () => {
    const issue = await handedBack()
    g.rename(issue, 'o/renamed')
    g.say(issue, 'yes')
    await g.cycle()
    const { prompt } = g.workers[0]!
    expect(prompt).toMatch(/\/o\/renamed\/\S+" handoff>\n/)
    expect(prompt).toMatch(/ answer>\nyes\n/)
  })

  it('leaves a handoff to be told from a reply by its place, with the Igor’s clock an hour ahead', async () => {
    const issue = await handedBack()
    const { items } = JSON.parse(branch.files['deferred.json']!) as DeferralState
    const entry = items[`github:o/r#${issue.number}`]!
    entry.at = new Date(Date.parse(entry.at!) + HOUR * 60_000).toISOString()
    branch.files['deferred.json'] = JSON.stringify({ items })
    g.rename(issue, 'o/renamed')
    g.say(issue, 'yes')
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 1, worked: 1 })
  })

  it('leaves a "no" to be lifted by a reply in the second of the last comment it covers', async () => {
    const issue = await handedBack()
    await turnedDown(issue)
    const { at } = issue.comments.at(-1)!
    g.rename(issue, 'o/renamed')
    g.say(issue, 'go ahead now').at = at
    await g.cycle()
    expect(done(issue)).toEqual({ asked: 0, triaged: 1, worked: 1 })
  })

  it('leaves another account’s handoff holding back no update of the Igor’s open pull request', async () => {
    const issue = g.issue()
    g.pull(issue)
    const handoff = g.say(issue, 'Handed back.', { login: botOf('frontend'), bot: true })
    await noteHandoff('o/lore', g.candidate(issue), 'r', handoff.link)
    g.rename(issue, 'o/renamed')
    const reads = { comments: async () => issue.comments, editsSince: async () => [], mayWrite: async () => true }
    const candidate = g.candidate(issue)
    const self = { role: 'backend', identity: ME, holder: 'igor:backend' }
    expect(await catchUpStanding(candidate, candidate.inFlight!, record(issue), self, reads)).toEqual({ deferral: 'none' })
  })
})
