import { describe, expect, it } from 'vitest'
import {
  accessNeeded, changesIn, itemChanges, mergesToCheck, onSpecificationPath, phaseOf, replyMarker, stateOf,
  type Judged, type PullCommit, type PullReading, type PullReview, type PullState,
} from '../src/phases.js'

/** A time in minutes after midnight, so that a test reads as a sequence of events. */
const at = (minute: number): string => new Date(Date.UTC(2027, 0, 1, 0, minute)).toISOString()

const commit = (sha: string, minute: number, parents: string[], over: Partial<PullCommit> = {}): PullCommit => ({
  sha, parents, message: `Work ${sha}`, own: false, at: at(minute), onBranch: true, ...over,
})
const igor = (sha: string, minute: number, parents: string[], phase: 'one' | 'two', answers: string[] = []): PullCommit =>
  commit(sha, minute, parents, {
    own: true,
    message: ['Work', '', 'Spec-check: ✓', ...answers.map((id) => `Igor-Answers: ${id}`), `Igor-Phase: ${phase}`].join('\n'),
  })

const review = (id: string, author: string, state: PullReview['state'], on: string, minute: number, over: Partial<PullReview> = {}): PullReview => ({
  id, author, bot: false, state, commit: on, at: at(minute), body: '', comments: [], ...over,
})
const approve = (on: string, minute: number, author = 'ann', id = `a${minute}`): PullReview => review(id, author, 'approved', on, minute)
const refuse = (on: string, minute: number, author = 'ann', id = `c${minute}`): PullReview => review(id, author, 'changes-requested', on, minute)

/** The commit of a specification that the Igor pushed at minute 10. */
const S1 = igor('s1', 10, ['base'], 'one')
const pull = (over: Partial<PullReading> = {}): PullReading => ({
  repo: 'o/r', number: 7, url: 'https://x/7', state: 'open', draft: false, branch: 'igor/fe/31-x', base: 'main',
  title: 'SPEC: Export invoices', body: 'text', head: 's1', mergeable: 'clean',
  commits: [S1], reviews: [], requests: [{ reviewer: 'ann', kind: 'requested', at: at(11) }], ownComments: [],
  paths: ['openspec/changes/x/proposal.md'], ...over,
})
const judged = (over: Partial<Judged> = {}): Judged => ({
  access: new Map([['ann', true], ['bob', true], ['rev', true], ['eve', false]]), cleanMerges: new Set(), reviewers: [], ...over,
})

interface Row {
  name: string
  pull: Partial<PullReading>
  judged?: Partial<Judged>
  run?: string
  /** The reviews answered with a reply. */
  stale?: string[]
  phase?: 'one' | 'two' | undefined
}

const describeRun = (state: PullState | undefined): string => {
  const run = state?.run
  if (run === undefined) return 'none'
  if (run.kind === 'revision') return `revision ${run.requests.map((r) => r.id).join(' ')}`
  return run.kind === 'phase-two' ? `phase-two ${run.approval.id}` : run.kind
}

const edit = commit('p1', 30, ['s1'])
const built = igor('b1', 40, ['s1'], 'two')

// Each row's run and replies are the whole answer, so a row fails on one it did not expect.
const ROWS: Row[] = [
  { name: 'an untouched specification needs nothing', pull: {} },

  // @scenario two-phase-workflow: An approval starts phase two
  { name: 'an approval of a draft', pull: { draft: true, reviews: [approve('s1', 20)] }, run: 'phase-two a20' },
  // @scenario two-phase-workflow: A change request goes before an approval
  {
    name: 'a change request beside an approval',
    pull: { reviews: [approve('s1', 20), refuse('s1', 21, 'bob')] },
    run: 'revision c21',
  },
  // @scenario two-phase-workflow: An approval past phase one starts nothing
  { name: 'an approval past phase one', pull: { commits: [S1, built], head: 'b1', reviews: [approve('b1', 50)] }, phase: 'two' },
  // @scenario two-phase-workflow: A comment saying go is not a go
  {
    name: 'a comment that says go',
    pull: { reviews: [review('m1', 'ann', 'commented', 's1', 20, { body: 'LGTM, go ahead' })] },
  },
  { name: 'a conflict', pull: { mergeable: 'conflicting' }, run: 'catch-up' },
  { name: 'a mergeability not known yet', pull: { mergeable: 'unknown', reviews: [approve('s1', 20)] }, run: 'phase-two a20' },
  // @scenario two-phase-workflow: A catch-up does not lose a change request
  { name: 'a conflict beside a change request', pull: { mergeable: 'conflicting', reviews: [refuse('s1', 20)] }, run: 'catch-up' },
  {
    name: 'the same change request once the catch-up has pushed',
    pull: { commits: [S1, igor('k1', 30, ['s1', 'm9'], 'one')], head: 'k1', reviews: [refuse('s1', 20)] },
    run: 'revision c20',
  },

  // @scenario two-phase-workflow: An approval from someone without write access does nothing
  { name: 'a reviewer without write access', pull: { reviews: [approve('s1', 20, 'eve')] }, judged: { reviewers: ['eve'] } },
  // @scenario two-phase-workflow: An Igor's approval does nothing
  {
    name: 'an approval by an App that may push',
    pull: { reviews: [review('a1', 'igor-two[bot]', 'approved', 's1', 20, { bot: true })] },
    judged: { access: new Map([['igor-two[bot]', true]]) },
  },
  // @scenario two-phase-workflow: An access that cannot be read starts nothing
  { name: 'an approver whose access was not read', pull: { reviews: [approve('s1', 20)] }, judged: { access: new Map() } },
  // @scenario two-phase-workflow: A change request whose author's access cannot be read holds phase two back
  {
    name: 'an approval beside a change request whose author\'s access was not read',
    pull: { reviews: [approve('s1', 20), refuse('s1', 21, 'bob')] },
    judged: { access: new Map([['ann', true]]) },
  },
  { name: 'an approval by a deleted account', pull: { reviews: [approve('s1', 20, '')] }, judged: { access: new Map([['', true]]) } },
  // @scenario two-phase-workflow: A dismissed review does nothing
  { name: 'a dismissed change request', pull: { reviews: [review('c1', 'ann', 'dismissed', 's1', 20)] } },
  {
    name: 'an approval from before a dismissed change request',
    pull: { reviews: [approve('s1', 20), review('c1', 'ann', 'dismissed', 's1', 21)] },
  },
  // @scenario two-phase-workflow: A later change request replaces an approval
  { name: 'an approval, then a change request', pull: { reviews: [approve('s1', 20), refuse('s1', 21)] }, run: 'revision c21' },
  { name: 'a change request, then an approval', pull: { reviews: [refuse('s1', 20), approve('s1', 21)] }, run: 'phase-two a21' },
  {
    name: 'a comment after an approval leaves it standing',
    pull: { reviews: [approve('s1', 20), review('m1', 'ann', 'commented', 's1', 21)] },
    run: 'phase-two a20',
  },

  // @scenario two-phase-workflow: A clean merge of the base keeps an approval
  {
    name: 'a clean merge of the base after an approval',
    pull: { commits: [S1, commit('m1', 30, ['s1', 'base2'])], head: 'm1', reviews: [approve('s1', 20)] },
    judged: { cleanMerges: new Set(['m1']) },
    run: 'phase-two a20',
  },
  // @scenario two-phase-workflow: A resolved conflict ends an approval
  {
    name: 'a resolved merge of the base after an approval',
    pull: { commits: [S1, commit('m1', 30, ['s1', 'base2'])], head: 'm1', reviews: [approve('s1', 20)] },
    stale: ['a20'],
  },
  // @scenario two-phase-workflow: A rewritten branch ends an approval
  {
    name: 'a branch squashed after an approval',
    pull: { commits: [{ ...S1, onBranch: false }, commit('q1', 30, ['base'])], head: 'q1', reviews: [approve('s1', 20)] },
    stale: ['a20'],
  },
  // @scenario two-phase-workflow: A revision ends an approval
  // @scenario two-phase-workflow: An approval that a revision ended gets no reply
  {
    name: 'a revision that pushed after an approval',
    pull: { commits: [S1, igor('r1', 30, ['s1'], 'one', ['c5'])], head: 'r1', reviews: [approve('s1', 20)] },
  },
  {
    name: 'a commit that joins the branch beside the approved one',
    pull: {
      commits: [S1, commit('side', 5, ['base']), commit('m1', 30, ['s1', 'side'])], head: 'm1', reviews: [approve('s1', 20)],
    },
    judged: { cleanMerges: new Set(['m1']) },
    stale: ['a20'],
  },

  // @scenario two-phase-workflow: A specification with somebody's code on it is handed to a person
  // No build starts, and the approval is due one reply, which asks that person to act.
  {
    name: 'an approval of a specification with code on it',
    pull: { paths: ['openspec/changes/x/proposal.md', 'src/a.ts'], commits: [S1, commit('p1', 15, ['s1'])], head: 'p1', reviews: [approve('p1', 20)] },
    stale: ['a20'],
  },
  {
    name: 'the same approval in a later cycle',
    pull: { paths: ['src/a.ts'], reviews: [approve('s1', 20)], ownComments: [`Hello\n\n${replyMarker('a20', 'stale')}`] },
  },
  {
    name: 'an approval answered for another reason',
    pull: { paths: ['src/a.ts'], reviews: [approve('s1', 20)], ownComments: [replyMarker('a20', 'held')] },
    stale: ['a20'],
  },
  {
    name: 'an approval from the second of the Igor\'s own push',
    pull: { paths: ['src/a.ts'], reviews: [approve('s1', 10)] },
    stale: ['a10'],
  },
  // @scenario two-phase-workflow: An approval that a person's commit ended is answered
  { name: 'an edit after an approval', pull: { commits: [S1, edit], head: 'p1', reviews: [approve('s1', 20)] }, stale: ['a20'] },
  // @scenario two-phase-workflow: An approval beside a newer one gets no reply
  {
    name: 'an approval of the head beside an older one',
    pull: { commits: [S1, edit], head: 'p1', reviews: [approve('s1', 20), approve('p1', 35, 'bob')] },
    run: 'phase-two a35',
  },

  // @scenario two-phase-workflow: A squash does not reopen an answered change request
  {
    name: 'an answer that a squash took off the branch',
    pull: {
      commits: [S1, igor('r1', 30, ['s1'], 'one', ['c20']), commit('q1', 40, ['base'])].map((c) => ({ ...c, onBranch: c.sha === 'q1' })),
      head: 'q1', reviews: [refuse('s1', 20)],
    },
  },
  {
    name: 'an answer in a commit by somebody else',
    pull: { commits: [S1, commit('p1', 30, ['s1'], { message: 'x\n\nIgor-Answers: c20' })], head: 'p1', reviews: [refuse('s1', 20)] },
    run: 'revision c20',
  },
  // @scenario two-phase-workflow: A person's push does not lose a change request
  { name: 'a push after a change request', pull: { commits: [S1, edit], head: 'p1', reviews: [refuse('s1', 20)] }, run: 'revision c20' },
  // @scenario two-phase-workflow: A change request made during a run starts a revision
  {
    name: 'a change request from while phase two worked',
    pull: { commits: [S1, built], head: 'b1', reviews: [approve('s1', 20), refuse('s1', 30, 'bob')] },
    phase: 'two', run: 'revision c30',
  },
  {
    name: 'two change requests, one answered',
    pull: { commits: [S1, igor('r1', 30, ['s1'], 'one', ['c20'])], head: 'r1', reviews: [refuse('s1', 20), refuse('r1', 35, 'bob')] },
    run: 'revision c35',
  },

  // @scenario two-phase-workflow: A person's push does not move the phase
  {
    name: 'a push of code, and a new title',
    pull: { title: 'Export invoices', paths: ['src/a.ts'], commits: [S1, edit], head: 'p1' },
  },
  // @scenario two-phase-workflow: A phase two killed right after its push is past phase one
  { name: 'a build whose title still says SPEC', pull: { commits: [S1, built], head: 'b1', reviews: [approve('s1', 20)] }, phase: 'two' },
  // @scenario two-phase-workflow: A one-phase run's pull request is never a specification
  {
    name: 'an unmarked pull request with an approval',
    pull: { commits: [commit('w1', 10, ['base'], { own: true })], head: 'w1', reviews: [approve('w1', 20)] },
    phase: undefined,
  },
  // @scenario two-phase-workflow: A squash does not undo the phase
  {
    name: 'a build squashed into one unmarked commit',
    pull: { commits: [{ ...S1, onBranch: false }, { ...built, onBranch: false }, commit('q1', 50, ['base'])], head: 'q1' },
    phase: 'two',
  },
  {
    name: 'a mark that somebody else wrote',
    pull: { commits: [S1, commit('p1', 30, ['s1'], { message: 'x\n\nIgor-Phase: two' })], head: 'p1' },
  },
  {
    name: 'a mark in the subject or the body of a commit of the Igor\'s',
    pull: {
      commits: [S1, commit('p1', 30, ['s1'], { own: true, message: 'Igor-Phase: two\n\nIgor-Phase: two\n\nIgor-Phase: one' })], head: 'p1',
    },
  },
]

describe('what a two-phase pull request needs next', () => {
  for (const row of ROWS) {
    it(row.name, () => {
      const phase = 'phase' in row ? row.phase : 'one'
      const state = stateOf(pull(row.pull), judged(row.judged))
      expect(state?.phase).toBe(phase)
      expect(describeRun(state)).toBe(row.run ?? 'none')
      expect((state?.stale ?? []).map((s) => s.review.id)).toEqual(row.stale ?? [])
    })
  }

  it('needs nothing once it is merged or closed', () => {
    for (const state of ['merged', 'closed'] as const) {
      expect(stateOf(pull({ state, reviews: [approve('s1', 20)] }), judged())).toBeUndefined()
    }
  })

  it('names each commit, path and rewrite that keeps an approval from starting a build', () => {
    const [stale] = stateOf(
      pull({ commits: [S1, commit('m1', 25, ['s1', 'base2']), commit('p1', 30, ['m1'])], head: 'p1', reviews: [approve('s1', 20)], paths: ['src/a.ts', 'openspec/changes/x/a'] }),
      judged({ cleanMerges: new Set(['m1']) }),
    )!.stale
    expect(stale).toMatchObject({ commits: ['p1'], paths: ['src/a.ts'], rewritten: false })

    const [rewritten] = stateOf(pull({ commits: [commit('q1', 30, ['base']), { ...S1, onBranch: false }], reviews: [approve('s1', 20)] }), judged())!.stale
    expect(rewritten).toMatchObject({ commits: [], paths: [], rewritten: true })
  })

  // @scenario two-phase-workflow: A merged pull request keeps its marks
  it('gives a merged pull request the phase its commits say', () => {
    expect(phaseOf(pull({ state: 'merged', commits: [S1, built] }))).toBe('two')
  })

  it('asks git only about merges of two parents that follow an approval of a specification', () => {
    const merge = commit('m1', 30, ['s1', 'base2'])
    const commits = [S1, merge, commit('p1', 31, ['m1']), commit('o1', 32, ['p1', 'x', 'y'])]
    expect(mergesToCheck(pull({ commits, reviews: [approve('s1', 20), approve('s1', 21, 'bob')] }))).toEqual([merge])
    expect(mergesToCheck(pull({ commits, reviews: [approve('m1', 33)] }))).toEqual([])
    expect(mergesToCheck(pull({ commits: [...commits, built], reviews: [approve('s1', 20)] }))).toEqual([])
  })
})

describe('the corrections that are due', () => {
  const BODY = '<!-- igor:phase-one -->\n**This is a specification only.**\n<!-- igor:end -->\n\nWhat it says.'

  it('finds what still says phase one only past phase one', () => {
    const past = { commits: [S1, built], head: 'b1' }
    expect(stateOf(pull({ body: BODY }), judged())!.outdated).toEqual({ title: false, body: false })
    expect(stateOf(pull({ ...past, body: BODY }), judged())!.outdated).toEqual({ title: true, body: true })
    expect(stateOf(pull({ ...past, title: 'Export' }), judged())!.outdated).toEqual({ title: false, body: false })
  })

  it('does not take the opening mark inside a sentence for the block', () => {
    const body = 'The loop looks for `<!-- igor:phase-one -->`.'
    expect(stateOf(pull({ commits: [S1, built], head: 'b1', title: 'x', body }), judged())!.outdated.body).toBe(false)
  })

  interface Asking { name: string; pull?: Partial<PullReading>; judged?: Partial<Judged>; ask: string[] }
  const requested = (reviewer: string, minute: number, kind: 'requested' | 'withdrawn' = 'requested') => ({ reviewer, kind, at: at(minute) })
  const revised = [S1, igor('r1', 30, ['s1'], 'one', ['c20'])]
  const asking: Asking[] = [
    // @scenario two-phase-workflow: A first run killed right after it opened its pull request
    { name: 'the role\'s reviewers after a first run that died', pull: { requests: [] }, judged: { reviewers: ['rev'] }, ask: ['rev'] },
    { name: 'nobody who was asked', judged: { reviewers: ['ann'] }, ask: [] },
    // @scenario two-phase-workflow: A run killed before its review request is made good
    // The next cycle makes the request.
    { name: 'the author of an answered change request', pull: { commits: revised, reviews: [refuse('s1', 20)] }, ask: ['ann'] },
    // @scenario two-phase-workflow: An approver whose approval a revision ended is asked again
    {
      name: 'an approver and the one who requested changes',
      pull: { commits: revised, reviews: [approve('s1', 19, 'bob'), refuse('s1', 20)] }, ask: ['bob', 'ann'],
    },
    // @scenario two-phase-workflow: Phase two asks the person whose approval started it
    {
      name: 'the approver beside each reviewer who may push',
      pull: { commits: [S1, built], requests: [], reviews: [approve('s1', 20)] }, judged: { reviewers: ['rev', 'eve'] }, ask: ['rev', 'ann'],
    },
    // @scenario two-phase-workflow: A withdrawn request is not made again
    {
      name: 'nobody whose request somebody withdrew',
      pull: { commits: revised, reviews: [refuse('s1', 20)], requests: [requested('ann', 31), requested('ann', 32, 'withdrawn')] }, ask: [],
    },
    {
      name: 'somebody whose request was withdrawn before the push',
      pull: { commits: revised, requests: [requested('ann', 11), requested('ann', 12, 'withdrawn')] }, judged: { reviewers: ['ann'] }, ask: ['ann'],
    },
    {
      name: 'somebody whose request was withdrawn in the second it was made',
      pull: { commits: revised, requests: [requested('ann', 11), requested('ann', 11, 'withdrawn')] }, judged: { reviewers: ['ann'] }, ask: ['ann'],
    },
    {
      name: 'somebody whose decision came in the second of the request',
      pull: { commits: revised, reviews: [approve('s1', 11)] }, ask: ['ann'],
    },
    {
      name: 'somebody whose comment had ended the request before the push',
      pull: { commits: revised, reviews: [review('m1', 'ann', 'commented', 's1', 20)] }, judged: { reviewers: ['ann'] }, ask: ['ann'],
    },
    {
      name: 'nobody whose comment came after the push that their request was open at',
      pull: { commits: revised, reviews: [review('m1', 'ann', 'commented', 'r1', 35)] }, judged: { reviewers: ['ann'] }, ask: [],
    },
    { name: 'nobody who decided in the second of the push', pull: { commits: revised, reviews: [approve('s1', 30)], requests: [] }, ask: [] },
    {
      name: 'nobody whose request was open at the push',
      pull: { commits: revised, requests: [requested('bob', 11)] }, judged: { reviewers: ['bob'] }, ask: [],
    },
    { name: 'nobody who decided since the push', pull: { commits: revised, reviews: [approve('r1', 35)], requests: [] }, ask: [] },
    {
      name: 'somebody who only commented since the push',
      pull: { commits: revised, requests: [], reviews: [review('m1', 'ann', 'commented', 'r1', 35)] }, judged: { reviewers: ['ann'] }, ask: ['ann'],
    },
    { name: 'a person whose access was not read, in a later cycle', pull: { requests: [] }, judged: { reviewers: ['rev'], access: new Map() }, ask: [] },
    { name: 'who decided on the merged specification', judged: { earlierReviewers: ['bob'] }, ask: ['bob'] },
    {
      name: 'nobody twice for the case of a name',
      pull: { requests: [requested('Ann', 11)] }, judged: { reviewers: ['ANN', 'ann'] }, ask: [],
    },
    {
      name: 'nobody again for a commit of a person\'s',
      pull: { commits: [S1, commit('p1', 30, ['s1'])], requests: [requested('ann', 11)], reviews: [approve('s1', 20)] }, ask: [],
    },
  ]
  for (const row of asking) {
    it(`asks ${row.name}`, () => {
      expect(stateOf(pull(row.pull), judged(row.judged))!.ask).toEqual(row.ask)
    })
  }

  it('needs the access of reviewers and of everyone who decided', () => {
    expect(accessNeeded(pull({ reviews: [approve('s1', 20, 'Bob'), review('m', 'eve', 'commented', 's1', 21)] }), { reviewers: ['rev', 'bob'] })).toEqual(['rev', 'bob'])
  })
})

describe('the specification path', () => {
  it('holds open changes and decision records, and nothing else', () => {
    for (const path of ['openspec/changes/add-billing/specs/billing/spec.md', 'openspec/changes/add-billing/model/Billing.tla', 'openspec/specs/billing/decisions.md']) {
      expect(onSpecificationPath(path), path).toBe(true)
    }
    for (const path of [
      'openspec/specs/billing/spec.md', 'openspec/specs/decisions.md', 'openspec/specs/a/b/decisions.md', 'openspec/specs/billing/decisions.md/x',
      'openspec/changes', 'sub/openspec/changes/x/a.md', 'openspec/config.yaml', 'openspec/changesx/a', 'src/openspec/specs/a/decisions.md', 'openspec/specs/billing/decisions.md\n',
    ]) expect(onSpecificationPath(path), path).toBe(false)
  })
})

describe('the item\'s changes', () => {
  it('reads their names from the paths, leaving the archive out', () => {
    expect(changesIn(['openspec/changes/x/a.md', 'openspec/changes/x/b.md', 'openspec/changes/archive/2027-01-01-y/a.md', 'openspec/changes/README.md', 'src/a.ts'])).toEqual(['x'])
  })

  // @scenario two-phase-workflow: A change that is no longer open is not the item's
  // It was archived, or removed from the branch.
  it('takes them from open and merged two-phase pull requests, where the branch still holds them', () => {
    const on = (name: string, over: Partial<PullReading> = {}) => pull({ paths: [`openspec/changes/${name}/a.md`], ...over })
    const pulls = [
      on('open'), on('merged', { state: 'merged' }), on('closed', { state: 'closed' }), on('archived'),
      on('one-phase', { commits: [commit('w1', 10, ['base'], { own: true })] }),
    ]
    expect(itemChanges(pulls, ['open', 'merged', 'closed', 'one-phase', 'somebody-elses'])).toEqual(['open', 'merged'])
  })
})
