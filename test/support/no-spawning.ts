import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { afterAll, afterEach } from 'vitest'

/**
 * Fails any test in the `unit` project that starts a process. vitest.workspace.ts registers this
 * file for that project only. The files that do start processes belong in the `SPAWNING` list
 * there, which gives them a long timeout and keeps them from competing with each other for cores.
 *
 * Starting a process throws. Code that runs `git` or `gh` often catches such an error, so each
 * attempt is also recorded, and `check` fails the test for it afterwards.
 */

const started: string[] = []

const refuse = (name: string) => (command: unknown): never => {
  started.push(`${name}(${JSON.stringify(String(command))})`)
  throw refusal()
}

const refusal = (): Error =>
  new Error(`${started.join(', ')}: a test that starts a process belongs in a file listed in SPAWNING, in vitest.workspace.ts`)

const entryPoints = ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork'] as const
Object.assign(childProcess, Object.fromEntries(entryPoints.map((name) => [name, refuse(name)])))
// Without this, `import { spawn } from 'node:child_process'` still gets the real function.
syncBuiltinESMExports()

const check = (): void => {
  if (started.length === 0) return
  const error = refusal()
  started.length = 0
  throw error
}
afterEach(check)
// Catches an attempt made after the last `afterEach`, or in a file where no test ran.
afterAll(check)
