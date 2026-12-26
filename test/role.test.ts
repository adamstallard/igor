import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { resolveRole, loadRole, explainRole, listRoles, runnableRoles, RoleError, DEFAULTS } from '../src/role.js'
import { budgetGate, poolFor, type OrgBudget } from '../src/budget.js'
import type { Config } from '../src/config.js'
import { tempDir } from './tmp.js'

function store(roles: Record<string, string>): string {
  const dir = tempDir('igor-roles-')
  mkdirSync(join(dir, 'roles'), { recursive: true })
  for (const [name, body] of Object.entries(roles)) {
    writeFileSync(join(dir, 'roles', `${name}.yaml`), body)
  }
  return dir
}

const ORG = `
allow: [comment, draft-pr]
budget_share: 0.8
lane:
  labels:
    excludes: [Human]
instructions: |
  Link the issue in the pull request body.
reviewers: [alice]
`

describe('lineage', () => {
  it('inherits from org by default without declaring it', () => {
    const dir = store({ org: ORG, frontend: 'sources: []\n' })
    expect(resolveRole(dir, 'frontend').role.extends).toEqual(['org'])
  })

  it('does not make org inherit from itself', () => {
    const dir = store({ org: ORG })
    expect(resolveRole(dir, 'org').role.extends).toEqual([])
  })

  it('rejects a cycle rather than recursing forever', () => {
    const dir = store({ a: 'extends: [b]\nallow: [comment]\n', b: 'extends: [a]\nallow: [comment]\n' })
    expect(() => resolveRole(dir, 'a')).toThrow(/cycles/)
  })

  it('rejects a role that names itself, since the filename is the name', () => {
    const dir = store({ org: ORG, frontend: 'name: frontend\n' })
    expect(() => resolveRole(dir, 'frontend')).toThrow(/names "name", which is not a role key/)
  })
})

describe('monotonic — permissions may only be restricted', () => {
  it('lets a role drop an inherited permission', () => {
    const dir = store({ org: ORG, docs: 'allow: [comment]\n' })
    expect(resolveRole(dir, 'docs').role.allow).toEqual(['comment'])
  })

  it('rejects a role adding a permission it does not inherit', () => {
    const dir = store({ org: ORG, rogue: 'allow: [comment, pr]\n' })
    expect(() => resolveRole(dir, 'rogue')).toThrow(/widens allow with pr/)
  })

  it('lets a role drop an inherited command', () => {
    const dir = store({ org: `${ORG}commands: ["npm test:*", "npm run lint"]\n`, docs: 'commands: ["npm run lint"]\n' })
    expect(resolveRole(dir, 'docs').role.commands).toEqual(['npm run lint'])
  })

  it('rejects a role adding a command it does not inherit', () => {
    const dir = store({ org: `${ORG}commands: ["npm test:*"]\n`, rogue: 'commands: ["npm test:*", "npm install:*"]\n' })
    expect(() => resolveRole(dir, 'rogue')).toThrow(/widens commands with npm install:\*/)
  })

  it('rejects a pattern that only looks narrower, since subsuming one is a matcher', () => {
    const dir = store({ org: `${ORG}commands: ["npm:*"]\n`, sneaky: 'commands: ["npm test"]\n' })
    expect(() => resolveRole(dir, 'sneaky')).toThrow(/widens commands with npm test/)
  })

  it('leaves a role declaring nothing unable to run anything', () => {
    const dir = store({ org: ORG, docs: 'sources: []\n' })
    expect(resolveRole(dir, 'docs').role.commands).toEqual([])
  })

  it('rejects an entry that would close the Bash(…) it is wrapped in', () => {
    const dir = store({ org: `${ORG}commands: ["npm test:*"]\n`, sneaky: 'commands: ["npm test:*) Edit Bash(rm -rf *"]\n' })
    expect(() => resolveRole(dir, 'sneaky')).toThrow(/not a command/)
  })

  it('rejects raising the budget share', () => {
    const dir = store({ org: ORG, greedy: 'allow: [comment]\nbudget_share: 0.9\n' })
    expect(() => resolveRole(dir, 'greedy')).toThrow(/raises budget_share/)
  })

  it('allows lowering the budget share', () => {
    const dir = store({ org: ORG, modest: 'allow: [comment]\nbudget_share: 0.2\n' })
    expect(resolveRole(dir, 'modest').role.budgetShare).toBe(0.2)
  })

  // @scenario role-config: A role file that declares a reserve loads
  it('loads a role that declares a reserve, and says where it came from', () => {
    const dir = store({ org: ORG, frontend: 'reserve: 0.3\n' })
    const resolved = resolveRole(dir, 'frontend')
    expect(resolved.role.reserve).toBe(0.3)
    expect(explainRole(resolved)).toMatch(/reserve: +0\.3 +\[frontend\]/)
  })

  it('leaves a role with no reserve anywhere in its line with none', () => {
    const dir = store({ org: ORG, plain: 'allow: [comment]\n' })
    expect('reserve' in resolveRole(dir, 'plain').role).toBe(false)
  })

  // @scenario role-config: A child role may raise its inherited reserve
  it('lets a role raise the reserve the org base declares', () => {
    const dir = store({ org: `${ORG}reserve: 0.2\n`, careful: 'reserve: 0.4\n', same: 'reserve: 0.2\n' })
    expect(resolveRole(dir, 'careful').role.reserve).toBe(0.4)
    expect(resolveRole(dir, 'same').role.reserve).toBe(0.2)
  })

  // @scenario role-config: A role declaring none inherits its parent's
  it('gives a role that declares no reserve the largest it inherits', () => {
    const dir = store({
      org: `${ORG}reserve: 0.1\n`,
      engineering: 'reserve: 0.3\n',
      frontend: 'extends: engineering\nallow: [comment]\n',
    })
    const resolved = resolveRole(dir, 'frontend')
    expect(resolved.role.reserve).toBe(0.3)
    expect(explainRole(resolved)).toMatch(/reserve: +0\.3 +\[engineering\]/)
  })

  // @scenario role-config: A child role may not lower its inherited reserve
  it('refuses a role that lowers its inherited reserve, naming both values and both roles', () => {
    const dir = store({ org: ORG, engineering: 'reserve: 0.3\n', frontend: 'extends: engineering\nreserve: 0.1\n' })
    expect(() => resolveRole(dir, 'frontend')).toThrow(
      'role "frontend" lowers reserve to 0.1, below the 0.3 it inherits from "engineering"',
    )
  })

  it('refuses a reserve lowered below the one the org base declares, two levels up', () => {
    const dir = store({ org: `${ORG}reserve: 0.5\n`, engineering: 'allow: [comment]\n', frontend: 'extends: engineering\nreserve: 0.4\n' })
    expect(() => resolveRole(dir, 'frontend')).toThrow('below the 0.5 it inherits from "org"')
  })

  // @scenario seat-budget: A role reserve out of range is refused
  it.each(['-0.1', '1.2', '"0.3"', '.nan'])('refuses a role reserve of %s', (reserve) => {
    const dir = store({ org: ORG, frontend: `reserve: ${reserve}\n` })
    expect(() => resolveRole(dir, 'frontend')).toThrow('frontend.reserve must be a number from 0 to 1')
  })

  it('takes a role reserve of 0 and of 1', () => {
    const dir = store({ org: ORG, none: 'reserve: 0\n', all: 'reserve: 1\n' })
    expect(resolveRole(dir, 'none').role.reserve).toBe(0)
    expect(resolveRole(dir, 'all').role.reserve).toBe(1)
  })

  it('rejects an action outside the closed vocabulary', () => {
    const dir = store({ org: 'allow: [comment, deploy]\n' })
    expect(() => resolveRole(dir, 'org')).toThrow(/unrecognized action: deploy/)
  })
})

describe('override — the most specific level wins', () => {
  it('replaces a setting rather than merging it', () => {
    const dir = store({
      org: 'allow: [comment]\npoll_minutes: 10\n',
      quick: 'poll_minutes: 2\n',
    })
    expect(resolveRole(dir, 'quick').role.pollMinutes).toBe(2)
  })

  it('replaces sources wholesale', () => {
    const dir = store({
      org: `${ORG}\nsources:\n  - {tracker: github, repo: org/a, query: "is:issue"}\n`,
      fe: 'sources:\n  - {tracker: github, repo: org/b, query: "label:ai"}\n',
    })
    const s = resolveRole(dir, 'fe').role.sources
    expect(s).toHaveLength(1)
    expect(s[0]!.repo).toBe('org/b')
  })

  // @scenario role-config: Default applied when unset
  it('falls back to defaults for unset intervals, and says so', () => {
    const resolved = resolveRole(store({ org: ORG }), 'org')
    expect(resolved.role.settleSeconds).toBe(DEFAULTS.settleSeconds)
    expect(explainRole(resolved)).toMatch(new RegExp(`settle: +${DEFAULTS.settleSeconds}s`))
  })
})

describe('append — levels accumulate', () => {
  it('keeps an org lane exclusion no matter what a role declares', () => {
    // The point of appending: an org-wide exclusion is structurally inescapable, so it needs
    // no separate monotonic rule to protect it.
    const dir = store({
      org: ORG,
      fe: 'lane:\n  labels:\n    includes: [ai]\n    excludes: [wontfix]\n',
    })
    const lane = resolveRole(dir, 'fe').role.lane
    expect(lane.labels!.excludes).toEqual(['Human', 'wontfix'])
    expect(lane.labels!.includes).toEqual([['ai']])
  })

  it('conjoins inclusive constraints rather than pooling them into one "any of"', () => {
    // Flattening would let a role widen its own lane by narrowing it: org requiring `ai` and a
    // role requiring `frontend`, read as one "any of" list, matches an item labelled only `ai`.
    const dir = store({
      org: 'allow: [comment]\nlane:\n  labels:\n    includes: [ai, bot]\n',
      fe: 'lane:\n  labels:\n    includes: [frontend]\n',
    })
    expect(resolveRole(dir, 'fe').role.lane.labels!.includes).toEqual([['ai', 'bot'], ['frontend']])
  })

  it('conjoins path groups the same way', () => {
    const dir = store({
      org: 'allow: [comment]\nlane:\n  paths:\n    under: ["src/**"]\n',
      fe: 'lane:\n  paths:\n    under: ["**/*.tsx"]\n',
    })
    expect(resolveRole(dir, 'fe').role.lane.paths!.under).toEqual([['src/**'], ['**/*.tsx']])
  })

  it('cannot escape an inherited exclusion by redeclaring the field', () => {
    const dir = store({ org: ORG, sneaky: 'lane:\n  labels:\n    excludes: []\n' })
    expect(resolveRole(dir, 'sneaky').role.lane.labels!.excludes).toContain('Human')
  })

  it('takes the stricter age limit when both levels set one', () => {
    const dir = store({
      org: 'allow: [comment]\nlane:\n  age:\n    max_days: 90\n',
      fe: 'lane:\n  age:\n    max_days: 30\n',
    })
    expect(resolveRole(dir, 'fe').role.lane.age!.maxDays).toBe(30)
  })

  it('accumulates instructions from every level', () => {
    const dir = store({ org: ORG, fe: 'instructions: |\n  Prefer the shared query hook.\n' })
    const i = resolveRole(dir, 'fe').role.instructions
    expect(i).toHaveLength(2)
    expect(i[0]).toContain('Link the issue')
    expect(i[1]).toContain('query hook')
  })
})

describe('one base per role', () => {
  const TWO = {
    org: 'allow: [comment, draft-pr]\nlane:\n  labels:\n    excludes: [Human]\n',
    engineering: 'allow: [comment, draft-pr]\ncommands: ["npm test:*", "npm run lint"]\n',
    backend: 'extends: engineering\nlane:\n  paths:\n    under: ["server/**"]\n',
    frontend: 'extends: engineering\nlane:\n  paths:\n    under: ["web/**"]\n',
  }

  it('refuses a role naming two bases, naming both and saying how to build a broad role', () => {
    const dir = store({ ...TWO, milton: 'extends: [backend, frontend]\n' })
    expect(() => resolveRole(dir, 'milton')).toThrow(
      'role "milton" extends backend and frontend; a role extends at most one base. For a role ' +
        'spanning several areas, give it its own lane, allow and commands, and put what the roles ' +
        'share in a base they all extend',
    )
  })

  it('builds a role spanning two areas through one shared base', () => {
    const dir = store({
      ...TWO,
      fullstack: 'extends: engineering\nlane:\n  paths:\n    under: ["server/**", "web/**"]\ncommands: ["npm test:*"]\n',
    })
    const { role } = resolveRole(dir, 'fullstack')
    expect(role.extends).toEqual(['org', 'engineering'])
    expect(role.lane.paths!.under).toEqual([['server/**', 'web/**']])
    expect(role.lane.labels!.excludes).toEqual(['Human'])
    expect(role.commands).toEqual(['npm test:*'])
  })

  it('is not widened when a sibling base changes', () => {
    const dir = store({
      ...TWO,
      frontend: 'extends: engineering\nallow: [comment]\n',
      fullstack: 'extends: engineering\nallow: [comment, draft-pr]\n',
    })
    expect(resolveRole(dir, 'fullstack').role.allow).toEqual(['comment', 'draft-pr'])
  })

  it('inherits commands it does not list, and replaces them with a subset where it does', () => {
    const dir = store({ ...TWO, quiet: 'extends: engineering\ncommands: ["npm run lint"]\n' })
    expect(resolveRole(dir, 'backend').role.commands).toEqual(['npm test:*', 'npm run lint'])
    expect(resolveRole(dir, 'quiet').role.commands).toEqual(['npm run lint'])
  })

  it('still narrows down a chain', () => {
    const dir = store({ ...TWO, deep: 'extends: [backend]\nlane:\n  paths:\n    under: ["server/api/**"]\n' })
    expect(resolveRole(dir, 'deep').role.lane.paths!.under).toEqual([['server/**'], ['server/api/**']])
  })
})

describe('a finished run releases its claim, whatever the role says', () => {
  it('refuses a completion setting as a key that is not a role key', () => {
    const dir = store({ org: 'allow: [comment]\ncompletion: close\n' })
    expect(() => resolveRole(dir, 'org')).toThrow(/names "completion", which is not a role key/)
  })

  it('refuses an action nothing checks, naming the valid ones', () => {
    for (const action of ['unassign', 'close', 'assign', 'merge', 'send']) {
      const dir = store({ org: `allow: [comment, ${action}]\n` })
      expect(() => resolveRole(dir, 'org')).toThrow(
        new RegExp(`unrecognized action: ${action}\\. Known actions: comment, review-comment, draft-pr, pr, label`),
      )
    }
  })
})

const BUDGET: OrgBudget = {
  seats: [
    { id: 'igor-1', dedicated: true, reserve: 0 },
    { id: 'adam', owner: 'adam@example.com', reserve: 0.5 },
  ],
  pools: [{ id: 'eng', seats: ['igor-1', 'adam'] }],
}

function config(dir: string, budget: OrgBudget = BUDGET): Config {
  return { destination: dir, reviewers: [], experts: [], budget, conditions: { threshold: 3, cooldownMs: 900_000, maxCooldownMs: 21_600_000 } }
}

describe('a seat a role names must be declared', () => {
  // @scenario seat-budget: Role referencing an undeclared seat rejected
  it('rejects a seat no organization configuration declares', () => {
    const dir = store({ org: ORG, fe: 'seat: igor-2\n' })
    expect(() => loadRole(config(dir), 'fe')).toThrow(/role "fe" names seat "igor-2", which is not declared/)
  })

  it('says what is declared, so the typo is visible against it', () => {
    const dir = store({ org: ORG, fe: 'seat: igor-2\n' })
    expect(() => loadRole(config(dir), 'fe')).toThrow(/Declared seats: igor-1, adam; pools: eng/)
  })

  it('rejects an undeclared pool the same way', () => {
    const dir = store({ org: ORG, fe: 'seat: pool:backend\n' })
    expect(() => loadRole(config(dir), 'fe')).toThrow(/names seat "pool:backend", which is not declared/)
  })

  it('names the level an inherited seat came from, since that is the file to fix', () => {
    const dir = store({ org: `${ORG}seat: igor-2\n`, fe: 'sources: []\n' })
    expect(() => loadRole(config(dir), 'fe')).toThrow(/inherited from org/)
  })

  it('accepts a declared seat', () => {
    const dir = store({ org: ORG, fe: 'seat: adam\n' })
    expect(loadRole(config(dir), 'fe').role.seat).toBe('adam')
  })

  // @scenario seat-budget: A role reserve with a dedicated seat is valid
  it('accepts a role that declares a reserve and names a seat nobody works on', () => {
    const dir = store({ org: ORG, fe: 'seat: bot\nreserve: 0.4\n' })
    const budget: OrgBudget = { seats: [{ id: 'bot', dedicated: true, reserve: 0 }], pools: [] }
    expect(loadRole(config(dir, budget), 'fe').role).toMatchObject({ seat: 'bot', reserve: 0.4 })
  })

  it('lists for a report every role that loads, and leaves out a file that does not', () => {
    const dir = store({
      org: `${ORG}reserve: 0.2\n`,
      engineering: 'seat: adam\n',
      frontend: 'reserve: 0.4\n',
      generalist: 'allow: [comment]\n',
      broken: 'allow: [comment\nseat: adam',
      lost: 'seat: igor-2\n',
    })
    const roles = runnableRoles(config(dir))
    // `org` names no seat, so it does not load as a role. `frontend` and `generalist` name none
    // either, and `broken` is not YAML. `lost` names a seat nothing declares.
    expect(roles.map((r) => [r.name, r.reserve])).toEqual([['engineering', 0.2]])
    // An org base that names a seat is a role an Igor can run as, and is listed.
    const whole = store({ org: `${ORG}seat: adam\nreserve: 0.2\n`, frontend: 'reserve: 0.4\n' })
    expect(runnableRoles(config(whole)).map((r) => [r.name, r.reserve])).toEqual([['frontend', 0.4], ['org', 0.2]])
    expect(runnableRoles(config(tempDir('igor-no-roles-')))).toEqual([])
  })

  // @scenario seat-budget: Seat declared and referenced
  it('bills a role that names a seat to that seat, whose owner the configuration names', () => {
    const dir = store({ org: ORG, fe: 'seat: adam\n' })
    const { role } = loadRole(config(dir), 'fe')
    const seat = BUDGET.seats.find((s) => s.id === role.seat)
    expect(seat).toMatchObject({ owner: 'adam@example.com', reserve: 0.5 })
    // The gate offers the role that seat and no other. The seat the gate names is the seat a
    // run is billed to: `recordExecution` writes it on the run's row, which its own tests check.
    const gate = budgetGate(BUDGET, role, BUDGET.seats.map((s) => ({
      seat: s, usage: { session: { percentUsed: 10 }, week: { percentUsed: 10 }, perModel: [] },
    })), [])
    expect(gate.exhausted()).toBe(false)
    expect(gate.seat).toBe('adam')
  })

  // @scenario seat-budget: Sharing made legible
  it('shows from the configuration alone which roles share a seat', () => {
    const dir = store({ org: ORG, fe: 'seat: adam\n', be: 'seat: adam\n', ops: 'seat: igor-1\n', all: 'seat: pool:eng\n' })
    const drawsOn = (seat: string) =>
      runnableRoles(config(dir)).filter((r) => poolFor(BUDGET, r.seat!)?.seats.includes(seat)).map((r) => r.name).sort()
    expect(drawsOn('adam')).toEqual(['all', 'be', 'fe'])
    expect(drawsOn('igor-1')).toEqual(['all', 'ops'])
  })

  it('accepts a declared pool', () => {
    const dir = store({ org: ORG, fe: 'seat: pool:eng\n' })
    expect(loadRole(config(dir), 'fe').role.seat).toBe('pool:eng')
  })

  it('checks nothing when no seats are declared, since budget is then not enforced', () => {
    const dir = store({ org: ORG, fe: 'seat: igor-2\n' })
    expect(loadRole(config(dir, { seats: [], pools: [] }), 'fe').role.seat).toBe('igor-2')
  })

  it('rejects a role that names no seat, since omission reached the same default a typo did', () => {
    // Falling through to the first pool declared is not a decision anybody made about this
    // role, and it may be a person's seat.
    const dir = store({ org: ORG, fe: 'sources: []\n' })
    expect(() => loadRole(config(dir), 'fe')).toThrow(/names no seat/)
  })

  it('says where to put the seat, since it may belong on a level the role inherits', () => {
    const dir = store({ org: ORG, fe: 'sources: []\n' })
    expect(() => loadRole(config(dir), 'fe')).toThrow(/on the role or on a level it inherits/)
  })

  it('leaves a role without a seat alone where no seats are declared', () => {
    // No seats means budget is not enforced, which is a legitimate way to run.
    const dir = store({ org: ORG, fe: 'sources: []\n' })
    expect(loadRole(config(dir, { seats: [], pools: [] }), 'fe').role.seat).toBeUndefined()
  })
})

describe('a role file refuses a key nobody reads', () => {
  it('names the offending key and the ones it accepts', () => {
    const dir = store({ org: ORG, fe: 'sources: []\nseat: igor-1\nreviewer: [sarah]\n' })
    expect(() => resolveRole(dir, 'fe')).toThrow(/names "reviewer", which is not a role key: extends, seat/)
  })

  it('refuses one on the org base, where it would otherwise be dropped for every role', () => {
    const dir = store({ org: `${ORG}budget_shar: 0.4\n`, fe: 'sources: []\n' })
    expect(() => resolveRole(dir, 'fe')).toThrow(/names "budget_shar"/)
  })

  it('refuses one on a parent read only for what it contributes', () => {
    const dir = store({ org: ORG, base: 'lanes:\n  labels:\n    excludes: [x]\n', fe: 'extends: [base]\n' })
    expect(() => resolveRole(dir, 'fe')).toThrow(/base\.yaml names "lanes"/)
  })

  it('refuses a lane constraint nobody reads, which is a safety rail going missing', () => {
    const dir = store({ org: ORG, fe: 'lane:\n  labels:\n    exclude: [Human]\n' })
    expect(() => resolveRole(dir, 'fe')).toThrow(
      /fe\.lane\.labels names "exclude", which is not a label constraint: includes, excludes/,
    )
    expect(() => resolveRole(store({ org: ORG, fe: 'lane:\n  label: {}\n' }), 'fe')).toThrow(
      /fe\.lane names "label"/,
    )
    expect(() => resolveRole(store({ org: ORG, fe: 'lane:\n  age:\n    maxDays: 3\n' }), 'fe')).toThrow(
      /fe\.lane\.age names "maxDays"/,
    )
  })

  it('refuses a source key nobody reads', () => {
    const dir = store({ org: ORG, fe: 'sources:\n  - {tracker: github, repo: o/r, query: q, label: ai}\n' })
    expect(() => resolveRole(dir, 'fe')).toThrow(/fe\.sources\[0\] names "label"/)
  })

  it('takes every key a role documents, timing included', () => {
    const dir = store({
      org: ORG,
      fe: [
        'extends: [org]',
        'seat: igor-1',
        'sources:',
        '  - {tracker: github, repo: o/r, query: q}',
        'lane:',
        '  labels:',
        '    includes: [ai]',
        '    excludes: [wontfix]',
        '  paths:',
        '    under: [src/]',
        '  age:',
        '    max_days: 30',
        'instructions: Link the issue.',
        'allow: [comment]',
        'commands: []',
        'budget_share: 0.4',
        'reviewers: [sarah]',
        'settle_seconds: 5',
        'cooldown_minutes: 30',
        'poll_minutes: 2',
        '',
      ].join('\n'),
    })
    expect(() => resolveRole(dir, 'fe')).not.toThrow()
  })
})

describe('explain', () => {
  const dir = store({ org: ORG, fe: 'poll_minutes: 2\nlane:\n  labels:\n    includes: [ai]\n' })
  const text = explainRole(resolveRole(dir, 'fe'))

  it('names the level each value came from', () => {
    expect(text).toMatch(/allow:.*\[org\]/)
    expect(text).toMatch(/poll:.*\[fe\]/)
  })

  it('marks unset values as defaults rather than inventing a source', () => {
    expect(text).toMatch(/settle:.*\[default\]/)
  })

  it('shows an appended lane as coming from several levels', () => {
    expect(text).toMatch(/lane:.*org, fe/)
  })

  it('renders conjoined groups as "and", so a reader sees each level adds a constraint', () => {
    const two = store({
      org: 'allow: [comment]\nlane:\n  labels:\n    includes: [ai, bot]\n',
      fe: 'lane:\n  labels:\n    includes: [frontend]\n',
    })
    expect(explainRole(resolveRole(two, 'fe'))).toContain('ai or bot  and  frontend')
  })
})

describe('listing', () => {
  it('finds roles by filename and returns none when absent', () => {
    expect(listRoles(store({ org: ORG, fe: 'sources: []\n' }))).toEqual(['fe', 'org'])
    expect(listRoles(tempDir('igor-empty-'))).toEqual([])
  })

  it('reports a missing role by path rather than throwing something opaque', () => {
    expect(() => resolveRole(store({ org: ORG }), 'nope')).toThrow(RoleError)
  })
})

describe('the GitHub App a role acts as', () => {
  it('refuses a role file naming an App, as a key that is not a role key', () => {
    const dir = store({ org: 'allow: [comment]\n', reviewer: 'github_app: maintainer\n' })
    expect(() => resolveRole(dir, 'reviewer')).toThrow(/names "github_app", which is not a role key/)
  })

  it('refuses a base naming an App, so no role inherits another Igor\'s App', () => {
    const dir = store({ org: 'allow: [comment]\ngithub_app: shared\n', reviewer: '' })
    expect(() => resolveRole(dir, 'reviewer')).toThrow(/names "github_app", which is not a role key/)
  })

  it('explains the identity and whether the environment holds its credentials, without reading a key', () => {
    const dir = store({ org: 'allow: [comment]\n', reviewer: '' })
    const resolved = resolveRole(dir, 'reviewer')
    const missing = explainRole(resolved, { GITHUB_APP_IDENTITY: 'reviewer', GITHUB_APP_PRIVATE_KEY_FILE: '/nonexistent.pem' })
    expect(missing).toContain('github app:    reviewer')
    expect(missing).toContain('credentials:   the GitHub App "reviewer" is missing GITHUB_APP_ID in its environment')
    const present = explainRole(resolved, {
      GITHUB_APP_IDENTITY: 'reviewer',
      GITHUB_APP_ID: '1',
      GITHUB_APP_PRIVATE_KEY_FILE: '/nonexistent.pem',
    })
    expect(present).toContain('credentials:   in the environment')
  })
})

describe('an organization claims on one tracker', () => {
  const noSeats = { seats: [], pools: [] } as unknown as OrgBudget
  const src = (tracker: string, repo = 'o/r') => `sources:\n  - {tracker: ${tracker}, repo: ${repo}, query: "is:open"}\n`

  it('loads where every role claims on one tracker', () => {
    const dir = store({ org: ORG, a: src('github'), b: src('github', 'o/other') })
    expect(() => loadRole(config(dir, noSeats), 'a')).not.toThrow()
  })

  it('refuses roles that claim on two trackers, naming both', () => {
    const dir = store({ org: ORG, a: src('github'), b: src('linear') })
    expect(() => loadRole(config(dir, noSeats), 'a')).toThrow(
      /claim on more than one tracker: github \(a\); linear \(b\)/,
    )
  })

  it('refuses a role that claims on Discord, which directs work and holds no claims', () => {
    const dir = store({ org: ORG, chat: src('discord') })
    expect(() => loadRole(config(dir, noSeats), 'chat')).toThrow(
      /claims on discord, which directs work and cannot hold claims/,
    )
  })

  it('leaves a broken other role to its own load', () => {
    const dir = store({ org: ORG, a: src('github'), broken: 'extends: [a, org]\n' })
    expect(() => loadRole(config(dir, noSeats), 'a')).not.toThrow()
  })
})

describe('a cycle in the chain of bases', () => {
  it('is named in the order the roles extend', () => {
    const dir = store({ a: 'extends: b\n', b: 'extends: c\n', c: 'extends: b\n' })
    expect(() => resolveRole(dir, 'a')).toThrow('role inheritance cycles: a -> b -> c -> b')
  })
})
