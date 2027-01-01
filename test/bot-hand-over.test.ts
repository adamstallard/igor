import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { takeClaim } from '../src/claiming.js'
import { githubPeople } from '../src/github-people.js'
import type { Handoff } from '../src/handoff.js'
import { composeHandoff } from '../src/handoff.js'
import { findDirected } from '../src/loop.js'
import { BACKEND, GitHub, GUEST, type Issue, ME } from './github-world.js'

const branch = vi.hoisted(() => ({ files: {} as Record<string, string>, decided: [] as { decisions: { item: string; stage: string; reason: string }[] }[] }))
vi.mock('../src/state.js', async (actual) => ({
  ...(await actual<typeof import('../src/state.js')>()),
  readState: async (_repo: string, path: string) => (branch.files[path] === undefined ? undefined : (JSON.parse(branch.files[path]) as unknown)),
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
  Object.assign(branch, { files: {}, decided: [] })
  g = new GitHub((minutes) => { vi.setSystemTime(Date.now() + minutes * 60_000) })
})
afterEach(() => { vi.useRealTimers() })

const BOT = { login: 'dependabot[bot]', bot: true as const }
const LABEL = 'igor:backend'
const RELABEL = `add the \`${LABEL}\` label again`
const REPLY = 'write access can'
const last = (issue: Issue): string => issue.comments.at(-1)!.body
/** An item that no source of the role returns, so that only its label can start work on it. */
const unlisted = (): Issue => g.issue({ queried: false })

describe('a run that a bot’s label started', () => {
  it('is not told that a person gave it the item, over a writer’s "don’t do this yet"', async () => {
    const issue = unlisted()
    g.say(issue, "don't do this yet")
    g.label(issue, LABEL, BOT)
    await g.cycle()
    expect(g.workers).toHaveLength(1)
    expect(g.workers[0]!.prompt).toContain("don't do this yet")
    expect(g.workers[0]!.prompt).not.toContain('A person gave you this item')
  })

  it('is told so where the label is a person’s', async () => {
    const issue = unlisted()
    g.say(issue, "don't do this yet")
    g.label(issue, LABEL, GUEST)
    await g.cycle()
    expect(g.workers[0]!.prompt).toContain('A person gave you this item at')
  })

  // @scenario graceful-handoff: A bot's label ends in a handoff that names a person's label
  it.each([
    ['no source returns', { queried: false }],
    ['is assigned to somebody', { assignees: ['alice'] }],
  ])('ends with a handoff that offers a person’s label and no reply, on an item that %s', async (_which, over) => {
    const issue = g.issue(over)
    g.works = false
    g.label(issue, LABEL, BOT)
    await g.cycle()
    expect(last(issue)).toContain('To have **backend** try again, a person can add the `igor:backend` label, after removing it if it is already there.')
    expect(last(issue)).not.toContain(REPLY)
    // No cycle acts on a reply to this item. A person adding the label starts work.
    g.say(issue, 'yes, please try again')
    await g.cycle()
    expect(g.workers).toHaveLength(1)
    g.label(issue, LABEL, GUEST)
    await g.cycle()
    expect(g.workers).toHaveLength(2)
  })

  it('ends, where a person added the label, with a handoff that says only to add it again', async () => {
    const issue = unlisted()
    g.works = false
    g.label(issue, LABEL, GUEST)
    await g.cycle()
    expect(last(issue)).toContain(RELABEL)
    expect(last(issue)).not.toContain(REPLY)
  })

  it.each([['a bot', BOT, 'a person can '], ['a person', GUEST, '']])(
    'says, where it published and then could not finish, to add the label once that pull request closes (%s)', async (_who, who, how) => {
      const issue = unlisted()
      g.label(issue, LABEL, who)
      const deps = g.deps.bind(g)
      let failed = false
      g.deps = (role) => {
        const made = deps(role)
        const release = made.tracker.release.bind(made.tracker)
        const once: typeof release = async (...args) => {
          if (!failed) { failed = true; throw new Error('HTTP 502') }
          return release(...args)
        }
        return { ...made, tracker: { ...made.tracker, release: once } }
      }
      await g.cycle()
      const said = issue.comments.map((c) => c.body).join('\n')
      expect(said).toContain(`What it published stands. Once that pull request closes, ${how}${RELABEL} to have it try again`)
    },
  )

  const deferring = { reason: { kind: 'nothing-to-do', detail: 'd' }, deferred: true }
  const failing = { reason: { kind: 'failure', detail: 'd' }, deferred: false }
  it.each([
    ['a deferred item', deferring, 'a person can add the `igor:backend` label'],
    ['an item not deferred, which the released label alone brought here', failing, RELABEL],
    ['one held by a setting', { reason: { kind: 'failure', detail: 'd', cures: ['seat:a:token'] }, deferred: false }, RELABEL],
  ])('says how to restart %s', (_what, over, says) => {
    const text = composeHandoff(BACKEND, g.candidate(g.issue()), { done: [], remaining: [], suggested: [], byBot: true, ...over } as Handoff, githubPeople)
    expect(text).toContain(says)
    expect(text).not.toContain('try again next cycle')
    expect(text).not.toContain('comes back to this')
  })

  it('takes the item at once and is stopped by a stop since the label, as after a person’s label', async () => {
    const issue = unlisted()
    g.label(issue, LABEL, BOT)
    g.beforePost = async () => { g.say(issue, 'stop') }
    await g.cycle()
    expect(g.workers).toHaveLength(0)
    expect(issue.labels).not.toContain(LABEL)
  })

  it('claims without writing the label again and without the settle interval, and says so if it can’t finish', async () => {
    const issue = unlisted()
    g.label(issue, LABEL, BOT)
    const [wait, { tracker }, edits] = [vi.fn(async () => {}), g.deps(), issue.edits.length]
    const claimed = await takeClaim(tracker, g.candidate(issue), BACKEND, ME, { wait, byBot: true })
    expect(claimed).toMatchObject({ outcome: 'held', byBot: true })
    expect(claimed.directed).toBeUndefined()
    expect([wait.mock.calls.length, issue.edits.length]).toEqual([0, edits])
    await takeClaim({ ...tracker, verifyClaim: async () => { throw new Error('HTTP 502') } }, g.candidate(issue), BACKEND, ME, { wait, byBot: true })
    expect(last(issue)).toContain(RELABEL)
  })

  it('is in the decision record, with who added the label', async () => {
    const issue = unlisted()
    g.label(issue, LABEL, BOT)
    await g.cycle()
    expect(branch.decided[0]!.decisions).toEqual([
      { item: `github:o/r#${issue.number}`, stage: 'directed', outcome: 'proceed', reason: `dependabot[bot] handed it to ${LABEL}` },
    ])
  })
})

it('reports a bot’s hand-over whose earlier comments could not be read, and starts nothing', async () => {
  const issue = unlisted()
  g.label(issue, LABEL, BOT)
  const { tracker } = g.deps()
  let reads = 0
  const failing = { ...tracker, commentsSince: async (...args: Parameters<typeof tracker.commentsSince>) => {
    reads += 1
    if (reads > 1) throw new Error('HTTP 502')
    return tracker.commentsSince(...args)
  } }
  const report = { failures: [] as string[] }
  const found = await findDirected(failing, BACKEND, ME, { holder: LABEL, distinctFromAssignee: true }, report)
  expect(found.directed).toEqual([])
  expect(report.failures).toEqual([`github:o/r#${issue.number}: could not read who handed it to ${LABEL}: its comments could not be read`])
})

describe('a stop, and a label a bot adds after it', () => {
  /** A person stopped the Igor while its label was on the item, and the Igor has released the item. */
  async function stopped(): Promise<Issue> {
    const issue = unlisted()
    g.label(issue, LABEL, GUEST)
    g.say(issue, 'stop')
    await g.cycle()
    expect(issue.labels).not.toContain(LABEL)
    return issue
  }

  // @scenario work-claiming: A bot's label after a stop waits out the cooldown
  it('waits out the cooldown, and then starts work', async () => {
    const issue = await stopped()
    g.label(issue, LABEL, BOT)
    await g.cycle()
    expect(g.workers).toHaveLength(0)
    g.sleep(60)
    await g.cycle()
    expect(g.workers).toHaveLength(1)
  })

  it('starts work once somebody says to go ahead', async () => {
    const issue = await stopped()
    g.label(issue, LABEL, BOT)
    g.say(issue, 'go ahead')
    await g.cycle()
    expect(g.workers).toHaveLength(1)
  })

  it('does not wait where a person adds it', async () => {
    const issue = await stopped()
    g.label(issue, LABEL, GUEST)
    await g.cycle()
    expect(g.workers).toHaveLength(1)
  })

  // @scenario work-claiming: A bot's label after a stop starts no update of the pull request
  it.each([['a bot', BOT, 0], ['a person', GUEST, 1]])(
    'leaves the Igor’s own pull request stopped, or not, where %s adds it', async (_who, who, caughtUp) => {
      const issue = g.issue()
      const pull = g.pull(issue, { author: ME })
      g.conflicting.add(pull.number)
      g.say(issue, 'stop')
      g.label(issue, LABEL, who)
      expect((await g.plan()).toCatchUp).toHaveLength(caughtUp)
    },
  )
})

// @scenario work-claiming: A label taken off while nothing runs holds back no later label
it.each([['a bot', BOT], ['a person', GUEST]])('starts work at once where %s adds the label a person took off while nothing ran', async (_who, who) => {
  const issue = unlisted()
  g.label(issue, LABEL, GUEST)
  g.unlabel(issue, LABEL, GUEST)
  await g.cycle()
  expect(g.workers).toHaveLength(0)
  g.label(issue, LABEL, who)
  await g.cycle()
  expect(g.workers).toHaveLength(1)
})
