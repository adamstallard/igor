import { spawn } from 'node:child_process'
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { gh, GH_LIMIT_MS, GhError, ghPaginated } from '../src/gh.js'
import { tempDir } from './tmp.js'

// The real `spawn`, wrapped so that a test can look at each call's arguments and the process started.
vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>()
  return { ...real, spawn: vi.fn(real.spawn) }
})

/** Puts a fake `gh` on PATH that runs `script`. */
function scriptedGh(script: string): void {
  const bin = tempDir('igor-scripted-gh-')
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\n${script}\n`)
  chmodSync(join(bin, 'gh'), 0o755)
  vi.stubEnv('PATH', `${bin}:/usr/bin:/bin`)
}

/** Whether `pid` is still a process. */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** Waits until `ready` returns true. Only the test's own timeout limits the wait. */
async function until(ready: () => boolean): Promise<void> {
  while (!ready()) await new Promise((r) => setImmediate(r))
}

/**
 * The processes are real, but `setTimeout` is faked, so a call reaches its limit only when a test
 * advances the clock. A test does that only after the fake `gh` has reported that it is running.
 */
describe('a gh call that never finishes', { timeout: 60_000 }, () => {
  let pids: number[] = []

  afterEach(() => {
    for (const pid of pids) if (alive(pid)) process.kill(pid, 'SIGKILL')
    pids = []
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  /**
   * Puts a fake `gh` on PATH that runs `script`. The function returned waits until the script has
   * called `report <pid>...`, and returns those pids.
   */
  function hangingGh(script: string): () => Promise<number[]> {
    const file = join(tempDir('igor-hanging-gh-'), 'pids')
    scriptedGh(`report() { echo "$@" > '${file}.part'; mv '${file}.part' '${file}'; }\n${script}`)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    return async () => {
      await until(() => existsSync(file))
      pids = readFileSync(file, 'utf8').trim().split(' ').map(Number)
      return pids
    }
  }

  /** An object whose `ended` holds what `call` resolved or rejected with, once it has. */
  function watched(call: Promise<unknown>): { ended?: unknown } {
    const seen: { ended?: unknown } = {}
    call.then(
      (value) => (seen.ended = value),
      (error: unknown) => (seen.ended = error),
    )
    return seen
  }

  it('is killed at the limit, though it ignores every signal it can, and rejects with a GhError', async () => {
    const running = hangingGh(`trap '' TERM INT HUP\nreport $$\nexec sleep 600`)
    const call = watched(gh(['api', 'repos/o/r/issues/1']))
    const [pid] = await running()

    await vi.advanceTimersByTimeAsync(GH_LIMIT_MS - 1)
    expect(call.ended).toBeUndefined()
    expect(alive(pid!)).toBe(true)

    await vi.advanceTimersByTimeAsync(1)
    expect(call.ended).toBeInstanceOf(GhError)
    // `claiming.ts` takes an error with no status to mean that GitHub did not answer.
    expect((call.ended as GhError).status).toBeUndefined()
    expect((call.ended as GhError).message).toContain('gh api repos/o/r/issues/1 was stopped after 120s')
    await until(() => !alive(pid!))
  })

  it('ends the call while a process gh started still holds its pipes', async () => {
    const running = hangingGh(`sleep 600 &\nreport $! $$\nwait`)
    const call = watched(gh(['api', 'repos/o/r/issues/1']))
    const [holder, pid] = await running()
    const child = vi.mocked(spawn).mock.results.at(-1)!.value as ReturnType<typeof spawn>

    await vi.advanceTimersByTimeAsync(GH_LIMIT_MS)
    expect(call.ended).toBeInstanceOf(GhError)
    await until(() => !alive(pid!))
    expect(alive(holder!)).toBe(true)
    // Left open, a pipe would keep Igor from exiting while that process lives.
    for (const pipe of child.stdio) expect(pipe?.destroyed).toBe(true)
  })

  it('survives killing a gh that has not read all of its input', async () => {
    // The input is larger than a pipe holds, so most of it is unwritten when `gh` is killed. If the
    // pipe were not destroyed, the unwritten input would raise an EPIPE error that nothing handles.
    // Vitest would then fail the run, although this test's own checks would pass.
    const running = hangingGh(`report $$\nexec sleep 600`)
    const call = watched(gh(['api', 'repos/o/r/git/blobs', '--input', '-'], 'x'.repeat(4_000_000)))
    const [pid] = await running()
    await vi.advanceTimersByTimeAsync(GH_LIMIT_MS)
    expect(call.ended).toBeInstanceOf(GhError)
    await until(() => !alive(pid!))
    for (let turn = 0; turn < 10; turn++) await new Promise((r) => setImmediate(r))
  })

  it('lets a caller ask for longer', async () => {
    const running = hangingGh(`report $$\nexec sleep 600`)
    const call = watched(ghPaginated(['api', 'repos/o/r/pulls'], GH_LIMIT_MS * 2))
    await running()
    await vi.advanceTimersByTimeAsync(GH_LIMIT_MS)
    expect(call.ended).toBeUndefined()
    await vi.advanceTimersByTimeAsync(GH_LIMIT_MS)
    expect(call.ended).toBeInstanceOf(GhError)
  })

  it.each([
    ['answers', `echo '{}'`],
    ['fails', 'exit 1'],
  ])('leaves no timer behind once gh %s, so Igor can exit', async (_, script) => {
    hangingGh(script)
    await gh(['api', 'repos/o/r']).catch(() => undefined)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('leaves no timer behind where gh could not be started', async () => {
    vi.stubEnv('PATH', tempDir('igor-no-gh-'))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await expect(gh(['api', 'repos/o/r'])).rejects.toBeInstanceOf(GhError)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('what a gh call is given, and what it answers', { timeout: 60_000 }, () => {
  afterEach(() => vi.unstubAllEnvs())

  it('sends the input and closes it, so a gh reading to the end of it finishes', async () => {
    scriptedGh('cat')
    const body = { body: 'é'.repeat(100_000) }
    expect(await gh(['api', 'x', '--input', '-'], JSON.stringify(body))).toEqual(body)
  })

  it('answers null for no output, which is how a merge with nothing to bring in reads', async () => {
    scriptedGh('exit 0')
    expect(await gh(['api', 'repos/o/r/merges', '--method', 'POST'])).toBeNull()
  })

  it('rejects output that is not JSON', async () => {
    scriptedGh('echo not json')
    await expect(gh(['api', 'x'])).rejects.toBeInstanceOf(GhError)
  })

  it('asks for every page as one document, and answers the records of all of them', async () => {
    scriptedGh(`echo '[[{"id":1}],[{"id":2}]]'`)
    expect(await ghPaginated(['api', 'x'])).toEqual([{ id: 1 }, { id: 2 }])
    expect(vi.mocked(spawn).mock.lastCall?.[1]).toEqual(['api', 'x', '--paginate', '--slurp'])
  })

  it('keeps a multi-byte character whole in the error, where the pipe split it', async () => {
    const said = join(tempDir('igor-gh-stderr-'), 'said')
    writeFileSync(said, `gh: ${'—'.repeat(100_000)}`)
    scriptedGh(`cat '${said}' >&2\nexit 1`)
    const error = await gh(['api', 'x']).catch((e: unknown) => e)
    expect((error as Error).message.includes('\uFFFD')).toBe(false)
  })
})
