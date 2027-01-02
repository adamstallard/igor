import { spawn } from 'node:child_process'
import { TreeError } from './worktree.js'

export interface Ran {
  code: number
  stdout: Buffer
  stderr: string
}

/** How long one program may run. spec-check gives each `openspec` it starts a shorter limit of its own. */
const PROGRAM_LIMIT_MS = 15 * 60 * 1000

/** Runs a program to its end, with exactly the environment given. */
export function runProgram(
  command: string,
  args: readonly string[],
  options: { cwd: string; env: NodeJS.ProcessEnv; input?: Buffer },
): Promise<Ran> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: PROGRAM_LIMIT_MS,
      killSignal: 'SIGKILL',
    })
    const out: Buffer[] = []
    const err: Buffer[] = []
    child.stdout.on('data', (c: Buffer) => out.push(c))
    child.stderr.on('data', (c: Buffer) => err.push(c))
    // A program that exits without reading its input closes the pipe. Its exit code says what happened.
    child.stdin.on('error', () => undefined)
    child.stdin.end(options.input)
    child.on('error', reject)
    child.on('close', (code, signal) => {
      if (code === null) return reject(new TreeError(`${command} ${args[0] ?? ''} was ended by ${signal}`))
      resolve({ code, stdout: Buffer.concat(out), stderr: Buffer.concat(err).toString('utf8') })
    })
  })
}
