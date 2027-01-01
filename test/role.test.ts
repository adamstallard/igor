import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { resolveRole, loadRole, explainRole, listRoles, runnableRoles, RoleError, DEFAULTS } from '../src/role.js'
import { budgetGate, localBudget, seatsServing, usableSeats, type OrgBudget } from '../src/budget.js'
import { readSeats, type Config } from '../src/config.js'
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
    { id: 'igor-1', reserve: 0, roles: ['ops', 'all'], tokenEnv: 'IGOR_SEAT_IGOR_1' },
    { id: 'adam', owner: 'adam', reserve: 0.5, roles: ['fe', 'be', 'all'], tokenEnv: 'IGOR_SEAT_ADAM' },
  ],
  faults: [],
}
const serves = (...roles: string[]): OrgBudget => ({ seats: [{ id: 'one', reserve: 0, roles, tokenEnv: 'IGOR_SEAT_ONE' }], faults: [] })

function config(dir: string, budget: OrgBudget = BUDGET): Config {
  return { destination: dir, reviewers: [], experts: [], budget, conditions: { threshold: 3, cooldownMs: 900_000, maxCooldownMs: 21_600_000 } }
}

describe('a role loads only where a seat can serve it', () => {
  const plain = 'sources: []\n'

  // @scenario seat-budget: Role referencing an undeclared seat rejected
  it('refuses a seat with no seat file, naming the seats there are', () => {
    const dir = store({ org: ORG, fe: 'seat: igor-2\n' })
    expect(() => loadRole(config(dir), 'fe')).toThrow('role "fe" names seat "igor-2", which has no seat file. Seats: adam, igor-1')
  })

  // @scenario seat-budget: A named seat that does not list the role is refused
  it('refuses a seat whose file does not list the role, naming the file', () => {
    const dir = store({ org: ORG, ops: 'seat: adam\n' })
    expect(() => loadRole(config(dir), 'ops')).toThrow(
      'role "ops" names seat "adam", and seats/adam.yaml does not list it. The seat\'s holder lists the roles it serves in that file.',
    )
  })

  // @scenario seat-budget: A role no seat serves is refused
  it('refuses a role no seat file lists, saying how a seat comes to serve one', () => {
    const dir = store({ org: ORG, docs: plain })
    const refusal =
      'role "docs" is served by no seat. A seat serves a role when its file under seats/ lists the role in `roles`. With no lender, ' +
      'declare one from your own token: docs/deployment.md, "Declaring a seat by hand".'
    expect(() => loadRole(config(dir), 'docs')).toThrow(refusal)
  })

  // @scenario seat-budget: No seat files means no role can spend
  it('refuses every role where there is no seat file', () => {
    const dir = store({ org: ORG, fe: plain, be: 'seat: adam\n' })
    const none = config(dir, readSeats(dir))
    expect(none.budget.seats).toEqual([])
    expect(() => loadRole(none, 'fe')).toThrow(/is served by no seat/)
    expect(() => loadRole(none, 'be')).toThrow('role "be" names seat "adam", which has no seat file. Seats: (none)')
    expect(runnableRoles(none)).toEqual([])
  })

  // @scenario seat-budget: An organization with no lenders declares a seat from its own token
  it('loads every role that one seat file taking its token from a variable lists', () => {
    const dir = store({ org: ORG, fe: plain, be: plain })
    mkdirSync(join(dir, 'seats'))
    writeFileSync(join(dir, 'seats', 'ours.yaml'), 'roles: [fe, be]\ntoken_env: IGOR_SEAT_OURS\n')
    expect(runnableRoles(config(dir, readSeats(dir))).map((r) => r.name)).toEqual(['be', 'fe'])
  })

  // @scenario seat-budget: Taking a role off a seat takes effect on the next load
  it('stops drawing on a seat once its file no longer lists the role', () => {
    const dir = store({ org: ORG, fe: plain })
    mkdirSync(join(dir, 'seats'))
    const list = (roles: string) => writeFileSync(join(dir, 'seats', 'bob.yaml'), `roles: ${roles}\ntoken_env: IGOR_SEAT_BOB\n`)
    list('[fe]')
    expect(seatsServing(readSeats(dir), { name: 'fe' }).seats.map((s) => s.id)).toEqual(['bob'])
    list('[]')
    expect(seatsServing(readSeats(dir), { name: 'fe' }).seats).toEqual([])
    expect(() => loadRole(config(dir, readSeats(dir)), 'fe')).toThrow(/is served by no seat/)
  })

  // @scenario seat-budget: A role named in no seat file is not refused under `igor run`
  it('loads a role no seat file lists where the budget is the one seat of igor run', () => {
    const dir = store({ org: ORG, docs: plain, fe: 'seat: igor-2\n' })
    const local = config(dir, localBudget({ IGOR_RUN_TOKEN: 'tok' }))
    expect(loadRole(local, 'docs').role.name).toBe('docs')
    expect(loadRole(local, 'fe').role.name).toBe('fe')
  })

  it('loads a role that names a seat with no file beside a file that may be meant for it', () => {
    const dir = store({ org: ORG, fe: 'seat: bob\n', be: 'seat: bob\n' })
    mkdirSync(join(dir, 'seats'))
    writeFileSync(join(dir, 'seats', 'Bob_1.yaml'), 'roles: [fe]\ntoken_env: IGOR_SEAT_BOB\n')
    writeFileSync(join(dir, 'seats', 'adam.yaml'), 'roles: [be]\ntoken_env: IGOR_SEAT_ADAM\n')
    expect(loadRole(config(dir, readSeats(dir)), 'fe').role.name).toBe('fe')
    // `adam` serves this one, so only its `seat` keeps it from a seat.
    expect(() => loadRole(config(dir, readSeats(dir)), 'be')).toThrow('names seat "bob", which has no seat file. Seats: adam')
  })

  it('refuses a role whose only seats are lent, where no worker has a user of its own', () => {
    const dir = store({ org: ORG, fe: plain, be: 'seat: bob\n' })
    const lent: OrgBudget = { seats: [{ id: 'bob', reserve: 0, roles: ['fe', 'be'], encryptedToken: 'CIPHERTEXT' }], faults: [] }
    const refusal =
      'is served by no seat this igor serve can use: its seats are lent, and this version of igor serve has no worker users, so it ' +
      'decrypts no lent seat. Until you install a version that has them, declare a seat by token_env: docs/deployment.md, "Declaring a seat by hand".'
    for (const name of ['fe', 'be']) {
      expect(() => loadRole(config(dir, usableSeats(lent, false)), name)).toThrow(`role "${name}" ${refusal}`)
      expect(loadRole(config(dir, usableSeats(lent, true)), name).role.name).toBe(name)
    }
  })

  it('explains which seats a role draws on, each with its file, and why it does not use another', () => {
    const dir = store({ org: ORG, fe: plain, docs: plain, ops: 'seat: adam\n' })
    mkdirSync(join(dir, 'seats'))
    const seats = {
      'adam.yaml': 'roles: [fe, ops]\ntoken_env: IGOR_SEAT_ADAM\n',
      'bob.yaml': 'roles: [fe]\nreserv: 1\n',
      'Eve_1.yaml': 'roles: [fe]\n',
    }
    for (const [file, text] of Object.entries(seats)) writeFileSync(join(dir, 'seats', file), text)
    const files = readSeats(dir)
    const budget = usableSeats({
      ...files, seats: [...files.seats, { id: 'dana', reserve: 0, roles: ['fe'], encryptedToken: 'CIPHERTEXT' }],
    }, false)
    const drawn = (name: string) => explainRole(resolveRole(dir, name), {}, budget).split('\n')
      .filter((l) => /draws on:|seats\//.test(l)).map((l) => l.trim().replace(/ +/g, ' '))
    expect(drawn('fe')).toEqual([
      'draws on: adam [seats/adam.yaml]',
      'dana [seats/dana.yaml] not used: it is lent, and this version of igor serve has no worker users',
      'bob [seats/bob.yaml] not used: the file is malformed',
    ])
    expect(drawn('docs')).toEqual(['draws on: ? [seats/Eve_1.yaml] the file is malformed, and may be meant for this role'])
    expect(drawn('ops')).toEqual(['draws on: adam [seats/adam.yaml]'])
    expect(explainRole(resolveRole(dir, 'docs'), {}, { seats: [], faults: [] })).toMatch(/draws on: +\(none\)/)
  })

  describe('beside a malformed seat file', () => {
    const load = (seats: Record<string, string>, roles: Record<string, string>, name: string) => {
      const dir = store({ org: ORG, ...roles })
      mkdirSync(join(dir, 'seats'))
      for (const [file, text] of Object.entries(seats)) writeFileSync(join(dir, 'seats', file), text)
      return loadRole(config(dir, readSeats(dir)), name).role.name
    }

    it('loads a role the malformed file is known to list', () => {
      expect(load({ 'bob.yaml': 'roles: [fe]\nreserv: 0.5\n' }, { fe: plain }, 'fe')).toBe('fe')
      // Its roles are known, so it is not meant for a role it leaves out.
      expect(() => load({ 'bob.yaml': 'roles: [fe]\nreserv: 0.5\n' }, { fe: plain, be: plain }, 'be')).toThrow(/is served by no seat/)
    })

    it.each([
      ['a file that does not parse', { 'bob.yaml': 'roles: [fe\n' }],
      ['a file that lists the org base', { 'bob.yaml': 'roles: [org]\ntoken_env: IGOR_SEAT_BOB\n' }],
      ['a badly named file', { 'Bob_1.yaml': 'roles: []\ntoken_env: IGOR_SEAT_BOB_1\n' }],
    ])('loads a role nothing lists beside %s, which may be meant for it', (_what, seats) => {
      expect(load(seats, { fe: plain }, 'fe')).toBe('fe')
    })

    it('loads a role naming the malformed file\'s seat', () => {
      expect(load({ 'bob.yaml': 'reserv: 0.5\n' }, { fe: 'seat: bob\n' }, 'fe')).toBe('fe')
    })

    it('refuses a role naming a seat with no file only where a file is known to list the role', () => {
      const roles = { fe: 'seat: eve\n' }
      expect(load({ 'bob.yaml': 'reserv: 0.5\n' }, roles, 'fe')).toBe('fe')
      const listed = { 'bob.yaml': 'reserv: 0.5\n', 'adam.yaml': 'roles: [fe]\ntoken_env: IGOR_SEAT_ADAM\n' }
      expect(() => load(listed, roles, 'fe')).toThrow(/names seat "eve", which has no seat file/)
    })
  })

  describe('beside a seat file that lists a name no role has', () => {
    const seated = (roles: Record<string, string>, text: string) => {
      const dir = store({ org: ORG, ...roles })
      mkdirSync(join(dir, 'seats'))
      writeFileSync(join(dir, 'seats', 'bob.yaml'), text)
      return { dir, load: (name: string) => loadRole(config(dir, readSeats(dir)), name).role.name }
    }
    const said = 'seats/bob.yaml lists role "frontnd", which has no file under roles/'

    // @scenario seat-budget: A refusal shows the mistyped name that caused it
    it.each([
      ['well formed', 'roles: [docs, frontnd]\ntoken_env: IGOR_SEAT_BOB\n'],
      ['malformed', 'roles: [docs, frontnd]\nreserv: 1\n'],
    ])('loads the other roles, and names a misspelling where it refuses a role, the file being %s', (_what, text) => {
      const { load } = seated({ docs: plain, frontend: plain, ops: 'seat: bob\n' }, text)
      expect(load('docs')).toBe('docs')
      expect(() => load('frontend')).toThrow(/is served by no seat/)
      expect(() => load('frontend')).toThrow(said)
    })

    // @scenario seat-budget: A role that names a seat is shown that seat's unknown names alone
    it('names it where a role names the seat, and no name from another seat\'s file', () => {
      const { dir, load } = seated({ ops: 'seat: bob\n' }, 'roles: [opps]\ntoken_env: IGOR_SEAT_BOB\n')
      writeFileSync(join(dir, 'seats', 'adam.yaml'), 'roles: [docz]\ntoken_env: IGOR_SEAT_ADAM\n')
      expect(() => load('ops')).toThrow(/seats\/bob\.yaml does not list it.* in that file\. seats\/bob\.yaml lists role "opps", which has no file/)
      expect(() => load('ops')).not.toThrow(/docz/)
    })

    it('names one in a lent seat\'s file, which igor serve does not use', () => {
      const dir = store({ org: ORG, docs: plain })
      const budget = { seats: [{ id: 'bob', reserve: 0, roles: [], unknownRoles: ['docz'], encryptedToken: 'CIPHERTEXT' }], faults: [] }
      expect(() => loadRole(config(dir, usableSeats(budget, false)), 'docs')).toThrow(/is served by no seat\..*lists role "docz"/)
    })

    // @scenario seat-budget: A role whose file comes back is served again
    it('serves a role again once its deleted file is back', () => {
      const { dir, load } = seated({ docs: plain, ops: plain }, 'roles: [docs, ops]\ntoken_env: IGOR_SEAT_BOB\n')
      rmSync(join(dir, 'roles', 'ops.yaml'))
      expect(readSeats(dir).seats[0]).toMatchObject({ roles: ['docs'], unknownRoles: ['ops'] })
      writeFileSync(join(dir, 'roles', 'ops.yaml'), plain)
      expect(load('ops')).toBe('ops')
      expect(readSeats(dir).seats[0]).not.toHaveProperty('unknownRoles')
    })
  })

  it('accepts a named seat that lists the role', () => {
    const dir = store({ org: ORG, fe: 'seat: adam\n' })
    expect(loadRole(config(dir), 'fe').role.seat).toBe('adam')
  })

  // @scenario seat-budget: A role reserve with a dedicated seat is valid
  it('accepts a role that declares a reserve and names a seat that declares none', () => {
    const dir = store({ org: ORG, ops: 'seat: igor-1\nreserve: 0.4\n' })
    expect(loadRole(config(dir), 'ops').role).toMatchObject({ seat: 'igor-1', reserve: 0.4 })
  })

  it('lists for a report every role that loads, and leaves out a file that does not', () => {
    const dir = store({
      org: `${ORG}reserve: 0.2\n`,
      engineering: 'seat: one\n',
      frontend: 'reserve: 0.4\n',
      generalist: 'allow: [comment]\n',
      broken: 'allow: [comment\nseat: one',
      lost: 'seat: igor-2\n',
    })
    const roles = runnableRoles(config(dir, serves('engineering', 'frontend', 'broken', 'lost')))
    // No seat may list `org`, and none lists `generalist`. `broken` is not YAML. `lost` names a
    // seat with no file.
    expect(roles.map((r) => [r.name, r.reserve])).toEqual([['engineering', 0.2], ['frontend', 0.4]])
    expect(runnableRoles(config(tempDir('igor-no-roles-')))).toEqual([])
  })

  // @scenario seat-budget: Seat declared and referenced
  it('bills a role that names a seat to that seat, whose owner its file names', () => {
    const dir = store({ org: ORG, all: 'seat: adam\n' })
    const { role } = loadRole(config(dir), 'all')
    const seat = BUDGET.seats.find((s) => s.id === role.seat)
    expect(seat).toMatchObject({ owner: 'adam', reserve: 0.5 })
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
    const dir = store({ org: ORG, fe: plain, be: 'seat: adam\n', ops: plain, all: plain })
    const drawsOn = (seat: string) =>
      runnableRoles(config(dir)).filter((r) => seatsServing(BUDGET, r).seats.some((s) => s.id === seat)).map((r) => r.name).sort()
    expect(drawsOn('adam')).toEqual(['all', 'be', 'fe'])
    expect(drawsOn('igor-1')).toEqual(['all', 'ops'])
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
  const src = (tracker: string, repo = 'o/r') => `sources:\n  - {tracker: ${tracker}, repo: ${repo}, query: "is:open"}\n`

  it('loads where every role claims on one tracker', () => {
    const dir = store({ org: ORG, a: src('github'), b: src('github', 'o/other') })
    expect(() => loadRole(config(dir, serves('a', 'chat')), 'a')).not.toThrow()
  })

  it('refuses roles that claim on two trackers, naming both', () => {
    const dir = store({ org: ORG, a: src('github'), b: src('linear') })
    expect(() => loadRole(config(dir, serves('a', 'chat')), 'a')).toThrow(
      /claim on more than one tracker: github \(a\); linear \(b\)/,
    )
  })

  it('refuses a role that claims on Discord, which directs work and holds no claims', () => {
    const dir = store({ org: ORG, chat: src('discord') })
    expect(() => loadRole(config(dir, serves('a', 'chat')), 'chat')).toThrow(
      /claims on discord, which directs work and cannot hold claims/,
    )
  })

  it('leaves a broken other role to its own load', () => {
    const dir = store({ org: ORG, a: src('github'), broken: 'extends: [a, org]\n' })
    expect(() => loadRole(config(dir, serves('a', 'chat')), 'a')).not.toThrow()
  })
})

describe('a cycle in the chain of bases', () => {
  it('is named in the order the roles extend', () => {
    const dir = store({ a: 'extends: b\n', b: 'extends: c\n', c: 'extends: b\n' })
    expect(() => resolveRole(dir, 'a')).toThrow('role inheritance cycles: a -> b -> c -> b')
  })
})
