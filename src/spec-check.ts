import { execFile } from 'node:child_process'
import { access, constants } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { RoleError, type Role } from './role.js'

const execute = promisify(execFile)

/** Where the image and the deployment guide put the skills Igor runs. */
const SKILLS_DIR = '/opt/igor/skills'

/** The oldest `openspec` that spec-check's script accepts: its `OPENSPEC_SINCE`. */
const OPENSPEC_SINCE = [1, 16, 1] as const

/** Far longer than `openspec --version` takes, so only one that hangs is cut off. */
const VERSION_TIMEOUT_MS = 30_000

/**
 * The path of spec-check's script, for a two-phase role. Throws, naming everything that is missing,
 * where the script or a recent enough `openspec` is not installed. A one-phase role needs neither,
 * so for one it checks nothing and returns undefined.
 *
 * The path is absolute, because the loop runs the script from a tree of the repository being worked,
 * where a relative path could name a file that a worker wrote.
 */
export async function findSpecCheck(
  role: Pick<Role, 'name' | 'workflow'>,
  command: 'run' | 'serve',
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
  timeoutMs: number = VERSION_TIMEOUT_MS,
): Promise<string | undefined> {
  if (role.workflow !== 'two-phase') return undefined

  // `||`, so that a variable set to nothing counts as unset and not as the working directory.
  const places = [resolve(env['IGOR_SKILLS_DIR'] || SKILLS_DIR)]
  // A person who starts a run has skills of their own, and need not install a second copy. A worker
  // could write to these, so a served Igor, which nobody watches, never uses them.
  if (command === 'run') places.push(join(home, '.claude'))
  const scripts = places.map((dir) => join(dir, 'skills', 'spec-check', 'scripts', 'spec_check.py'))
  const readable = await Promise.all(
    scripts.map((script) => access(script, constants.R_OK).then(() => true, () => false)),
  )
  const script = scripts.find((_, i) => readable[i])

  const missing: string[] = []
  if (script === undefined) missing.push(`the spec-check skill: no readable ${scripts.join(' or ')}`)
  const openspec = await openspecProblem(env, timeoutMs)
  if (openspec !== undefined) missing.push(`openspec ${OPENSPEC_SINCE.join('.')} or later: ${openspec}`)
  if (missing.length > 0) {
    throw new RoleError(
      `role "${role.name}" has workflow two-phase, and this machine lacks what that needs:\n` +
        missing.map((m) => `  ${m}`).join('\n') +
        `\ndocs/deployment.md, under "For a two-phase role", says how to install both`,
    )
  }
  return script
}

/** Why the `openspec` on the PATH will not do, or undefined where it will. */
async function openspecProblem(env: NodeJS.ProcessEnv, timeoutMs: number): Promise<string | undefined> {
  let printed: string
  try {
    const { stdout } = await execute('openspec', ['--version'], {
      // Away from any repository, so that a relative PATH entry finds no copy a repository holds.
      cwd: '/',
      env: { ...env, OPENSPEC_TELEMETRY: '0' },
      timeout: timeoutMs,
      killSignal: 'SIGKILL',
    })
    printed = stdout
  } catch (error) {
    const { code, killed } = error as { code?: unknown; killed?: boolean }
    if (code === 'ENOENT') return 'none is on the PATH'
    if (killed === true) return `\`openspec --version\` did not end within ${timeoutMs / 1000}s`
    return `\`openspec --version\` failed: ${(error as Error).message.trim()}`
  }
  const version = /\b(\d+)\.(\d+)\.(\d+)\b/.exec(printed)
  if (version === null) return '`openspec --version` printed no version'
  const numbers = version.slice(1).map(Number)
  const differs = OPENSPEC_SINCE.findIndex((n, i) => n !== numbers[i])
  return differs === -1 || numbers[differs]! > OPENSPEC_SINCE[differs]! ? undefined : `the one on the PATH is ${version[0]}`
}
