import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { AppError, appRepositories, ID_VARIABLE, KEY_FILE_VARIABLE, KEY_VARIABLE, startApp, type AppFailure, type Fetch, type Permissions } from './app.js'
import { poolFor } from './budget.js'
import { attempt, type Fix, type Outcome } from './check.js'
import { configFile, DEFAULT_CONFIG_FILENAME, loadConfig, type Config } from './config.js'
import { repoFromCheckout } from './github.js'
import { checkRepository, REPOSITORY_SUBJECTS } from './repository-checks.js'
import { basesIn, listRoles, loadRole, permitsRemoval, readRoleFile, resolveRole, ROLES_DIR, type Role } from './role.js'

/**
 * `igor doctor`: whether a lore repository is wired to work. It reads, and changes nothing.
 *
 * Each check returns outcomes. One that could not be made, or that throws, is reported as
 * `unchecked`, so no failed read ends the run or passes for a healthy setup.
 */

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

interface Loaded {
  /** A name as the file under `roles/` spells it. */
  name: string
  /** Absent where its files do not resolve; its finding says why. */
  role?: Role
  /** True where the loader refuses the role although its files resolve, as for a seat it lacks. */
  refused?: boolean
}

const fileOf = (name: string): string => `${ROLES_DIR}/${name}.yaml`

/** Every file under `roles/` resolved, and every one that is not a base handed back to check. */
function resolveRoles(config: Config): { roles: Loaded[]; outcomes: Outcome[] } {
  const roles: Loaded[] = []
  const outcomes: Outcome[] = []
  const bases = basesIn(config.destination)
  for (const name of listRoles(config.destination)) {
    const base = bases.has(name)
    const subject = base ? `base ${name}` : `role ${name}`
    let role: Role | undefined
    try {
      role = resolveRole(config.destination, name).role
      // `loadRole` also refuses a role with no seat, which a base may lack.
      if (!base) loadRole(config, name)
      if (!base) roles.push({ name, role })
      outcomes.push({
        state: 'pass',
        subject,
        says: base ? `${fileOf(name)} resolves. It is a base, so it is not checked as a role` : `${fileOf(name)} resolves`,
      })
    } catch (error) {
      if (!base) roles.push({ name, refused: true, ...(role === undefined ? {} : { role }) })
      outcomes.push({
        state: 'finding',
        subject,
        says: `does not resolve: ${messageOf(error)}`,
        fix: { by: 'edit', what: `correct ${fileOf(name)}, or the file it inherits from that the message names` },
      })
    }
  }
  return { roles, outcomes }
}

function checkSources(role: Role): Outcome {
  const subject = `role ${role.name}, sources`
  if (role.sources.length > 0) return { state: 'pass', subject, says: `looks for work in ${role.sources.length} place(s)` }
  return {
    state: 'finding',
    subject,
    says: 'names no source, so it discovers no work and reports nothing wrong',
    fix: { by: 'edit', what: `add \`sources:\` to ${fileOf(role.name)}, naming a tracker, a repo and a query` },
  }
}

/** Made here because `loadRole` refuses a role with no seat only where the configuration declares one. */
function checkSeat(role: Role, config: Config): Outcome {
  const subject = `role ${role.name}, seat`
  const pool = role.seat === undefined ? undefined : poolFor(config.budget, role.seat)
  if (pool !== undefined && pool.seats.length > 0) return { state: 'pass', subject, says: `spends from ${pool.seats.join(', ')}` }
  const named = role.seat === undefined ? 'it names none' : `"${role.seat}" holds no declared seat`
  return {
    state: 'finding',
    subject,
    says: `has no seat to spend from: ${named}`,
    fix: {
      by: 'edit',
      what:
        `declare a seat under \`budget.seats\` in ${DEFAULT_CONFIG_FILENAME}, and name it with \`seat:\` in ` +
        `${fileOf(role.name)} or in a base it inherits from`,
    },
  }
}

function checkRemovals(role: Role, config: Config): Outcome[] {
  // Only these two actions publish a file change.
  if (!role.allow.includes('pr') && !role.allow.includes('draft-pr')) return []
  const subject = `role ${role.name}, removing files`
  if (permitsRemoval(role.commands)) return [{ state: 'pass', subject, says: 'its worker may run `git rm`' }]
  // A level may only narrow what it inherits. So each level that sets the list has to hold the
  // entry. A list added to a base that has none would make the loader refuse each role whose own
  // list holds anything else.
  const levels = [...role.extends, role.name]
  const setting = levels.filter((level) => readRoleFile(config.destination, level)['commands'] !== undefined)
  const files = (setting.length === 0 ? [role.name] : setting).map(fileOf)
  return [
    {
      state: 'finding',
      subject,
      says:
        'no entry of its `commands` permits `git rm`, so its worker cannot delete a file. Without this check, ' +
        'the worker\'s `git rm` would be refused only after the work is paid for',
      fix: {
        by: 'edit',
        what: `add "git rm:*" to \`commands\` in ${files.join(' and ')}`,
      },
    },
  ]
}

function checkRoles(config: Config): { roles: Loaded[]; outcomes: Outcome[] } {
  const { roles, outcomes } = resolveRoles(config)
  if (roles.length === 0) {
    outcomes.push({ state: 'unchecked', subject: 'roles', says: `no role is defined under ${ROLES_DIR}/` })
  }
  for (const { name, role, refused } of roles) {
    if (role === undefined) {
      outcomes.push({ state: 'unchecked', subject: `role ${name}, sources, seat and commands`, says: `the role does not resolve; see "role ${name}"` })
      continue
    }
    const seat = checkSeat(role, config)
    // Where the configuration declares seats, the loader has refused the role for lacking one, and
    // its finding already says so.
    const seats = refused === true && config.budget.seats.length > 0 && seat.state === 'finding' ? [] : [seat]
    outcomes.push(checkSources(role), ...seats, ...checkRemovals(role, config))
  }
  return { roles, outcomes }
}

/** Reading a token is `igor budget`'s, so this says which seats it leaves to that command. */
function tokensNotRead(config: Config): Outcome[] {
  const named = config.budget.seats.filter(
    (s) => s.tokenEnv !== undefined || s.tokenFile !== undefined || s.tokenCommand !== undefined,
  )
  if (named.length === 0) return []
  return [
    {
      state: 'unchecked',
      subject: 'seat tokens',
      says: `this command reads no token. \`igor budget\` reports whether each can be read: ${named.map((s) => s.id).join(', ')}`,
    },
  ]
}

async function checkDestination(config: Config): Promise<{ repo?: string; outcome: Outcome }> {
  const subject = 'destination'
  try {
    const repo = await repoFromCheckout(config.destination)
    return { repo, outcome: { state: 'pass', subject, says: `${config.destination} is a checkout of ${repo}` } }
  } catch (error) {
    return {
      outcome: {
        state: 'finding',
        subject,
        says: messageOf(error),
        fix: {
          by: 'command',
          what:
            '`git remote add origin https://github.com/<owner>/<repository>.git` in the destination, or ' +
            '`git remote set-url origin` with that URL where `origin` names another host',
        },
      },
    }
  }
}

/** The fix for each failure of the startup check, or none where this run cannot tell whether the App works. */
const APP_FIX: Record<AppFailure, ((file: string) => Fix) | undefined> = {
  elsewhere: undefined,
  'unreadable-key': undefined,
  unanswered: undefined,
  credentials: () => ({ by: 'edit', what: `correct ${ID_VARIABLE}, and ${KEY_FILE_VARIABLE} or ${KEY_VARIABLE}, in the role's environment file` }),
  'two-accounts': (file) => ({ by: 'edit', what: `name only repositories on the lore repository's account under \`sources:\` in ${file}` }),
  refused: (file) => ({
    by: 'host',
    what:
      "change what the message names, in the App's settings or in its installation on that account. Where it names a " +
      `repository that does not exist, correct \`sources:\` in ${file} instead`,
  }),
}

const ON_ITS_HOST =
  'To check it, run `igor doctor` on the host that serves the role, as the user its `igor serve` runs as, with that ' +
  'role\'s environment file'

/**
 * Whether the role can push to the state branch. An Igor pushes as its App, so the answer comes
 * from the permissions the startup check read, never from the login this command runs with.
 */
function statePush(name: string, permissions: Permissions | undefined): Outcome[] {
  const subject = `role ${name}, writing the state branch`
  if (permissions === undefined) {
    return [{ state: 'unchecked', subject, says: 'its App check read no permissions', readsHost: true }]
  }
  // A missing Contents write is part of the App check's own finding, and is reported once.
  if (permissions['contents'] !== 'write') return []
  return [{ state: 'pass', subject, says: 'its App has Contents write, read from the installation and not tested by a push', readsHost: true }]
}

const NO_REPOSITORY = 'the destination names no GitHub repository; see "destination"'

/** The startup check of `igor run` and `igor serve`, on every repository the role's App must reach. */
async function checkApp(
  { name, role, refused }: Loaded,
  destination: string | undefined,
  env: NodeJS.ProcessEnv,
  fetch: Fetch | undefined,
): Promise<Outcome[]> {
  const subject = `role ${name}, GitHub App`
  if (role === undefined || refused === true || destination === undefined) {
    const why = role === undefined || refused === true ? `the role does not resolve; see "role ${name}"` : NO_REPOSITORY
    return [{ state: 'unchecked', subject, says: why, readsHost: true }, ...statePush(name, undefined)]
  }
  try {
    const session = await startApp(name, appRepositories(role, destination), env, fetch === undefined ? {} : { fetch })
    return [
      {
        state: 'pass',
        subject,
        says: `acts as ${session.account.login} on ${session.installation.account}`,
        notes: session.warnings,
        readsHost: true,
      },
      ...statePush(name, session.tokens.permissions),
    ]
  } catch (error) {
    // Anything else thrown is a fault of this command's, and says nothing about the App.
    const { failure, permissions } = error instanceof AppError ? error : { failure: 'unanswered' as const, permissions: undefined }
    const fix = APP_FIX[failure]
    if (fix === undefined) {
      const how = failure === 'unanswered' ? '' : `. ${ON_ITS_HOST}`
      return [{ state: 'unchecked', subject, says: `${messageOf(error)}${how}`, readsHost: true }, ...statePush(name, permissions)]
    }
    const alsoState = permissions !== undefined && permissions['contents'] !== 'write'
    return [
      {
        state: 'finding',
        subject,
        says: `${messageOf(error)}${alsoState ? '. Without Contents write the role cannot write the state branch either' : ''}`,
        fix: fix(fileOf(name)),
        // A credential can be wrong before GitHub is asked anything.
        readsHost: failure !== 'credentials' || (error as AppError).status !== undefined,
      },
      ...statePush(name, permissions),
    ]
  }
}

/** What a run that stops at the configuration leaves unchecked. */
const AFTER_CONFIG: readonly string[] = ['destination', 'roles', 'seat tokens', 'GitHub Apps, and writing the state branch', ...REPOSITORY_SUBJECTS]

function loadOrFinding(path: string | undefined): { config: Config } | { finding: Outcome } {
  const subject = 'configuration'
  let file: string | undefined
  try {
    file = configFile(path)
    return { config: loadConfig(path) }
  } catch (error) {
    const said = messageOf(error)
    // git refuses a checkout that another user owns, and its message holds the command that allows it.
    const allow = /git config --global --add safe\.directory .+/.exec(said)?.[0]
    let fix: Fix = { by: 'edit', what: `do what the message says, or correct the setting it names in ${file}` }
    if (file === undefined) fix = { by: 'command', what: '`igor init` in the lore repository, which writes the configuration' }
    else if (!existsSync(file) || statSync(file).isDirectory()) fix = { by: 'edit', what: 'correct the path in `--config` or in IGOR_CONFIG' }
    else if (allow !== undefined) fix = { by: 'command', what: allow }
    return {
      finding: {
        state: 'finding',
        subject,
        says: file === undefined || said.includes(file) ? said : `${file}: ${said}`,
        fix,
      },
    }
  }
}

export interface DoctorOptions {
  /** As `--config` gives it. */
  config?: string
  env?: NodeJS.ProcessEnv
  /** Replaces the network the App check uses. */
  fetch?: Fetch
}

export async function diagnose(options: DoctorOptions = {}): Promise<Outcome[]> {
  const loaded = loadOrFinding(options.config)
  if ('finding' in loaded) {
    return [
      loaded.finding,
      ...AFTER_CONFIG.map((subject): Outcome => ({ state: 'unchecked', subject, says: 'the configuration does not load' })),
    ]
  }
  const { config } = loaded
  const env = options.env ?? process.env
  const { repo, outcome: destination } = await checkDestination(config)
  let roles: Loaded[] = []
  const local = await attempt('roles', false, () => {
    const checked = checkRoles(config)
    roles = checked.roles
    return checked.outcomes
  })
  const onGitHub = await Promise.all([
    repo === undefined
      ? REPOSITORY_SUBJECTS.map((subject): Outcome => ({ state: 'unchecked', subject, says: NO_REPOSITORY, readsHost: true }))
      : attempt('the repository on GitHub', true, () => checkRepository(repo, config.destination)),
    ...roles.map((each) => attempt(`role ${each.name}, GitHub App`, true, () => checkApp(each, repo, env, options.fetch))),
  ])
  return [destination, ...local, ...tokensNotRead(config), ...onGitHub.flat()]
}
