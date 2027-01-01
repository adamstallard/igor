import { chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gh, ghDated, GhError } from '../src/gh.js'
import { tempDir } from './tmp.js'

/** A real `gh` on PATH, so what is under test is the pipe rather than a stub's return value. */
function fakeGh(stdout: string, opts: { stderr?: string; code?: number } = {}): void {
  const bin = tempDir('igor-fake-gh-')
  const payload = join(bin, 'payload.json')
  writeFileSync(payload, stdout)
  const complain = opts.stderr === undefined ? '' : `printf '%s' '${opts.stderr}' >&2\n`
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\ncat '${payload}'\n${complain}exit ${opts.code ?? 0}\n`)
  chmodSync(join(bin, 'gh'), 0o755)
  vi.stubEnv('PATH', `${bin}:/usr/bin:/bin`)
}

describe('what gh says, read back whole', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('decodes a multi-byte character that the pipe split across two chunks', async () => {
    // A search page carries every matching issue's title and body, well past the pipe buffer.
    // A boundary inside a three-byte character decodes to replacement characters, and since
    // those are legal inside a JSON string the payload still parses — an issue body silently
    // corrupted on the way into triage, rather than a read that fails and can be retried.
    const body = `steps to reproduce ${'—'.repeat(100_000)} expected a window`
    fakeGh(JSON.stringify({ body }))
    const issue = await gh<{ body: string }>(['api', 'repos/o/r/issues/1'])
    expect(issue.body.includes('�')).toBe(false)
    expect(issue.body).toBe(body)
  })

  it('carries the HTTP status off a failed request, so a caller can act on one code', async () => {
    // A merge that conflicts answers 409 and is a routine outcome rather than a fault. Read
    // back off the message at each call site, that parse would be spread over the codebase —
    // and a caller that took every failure for a conflict would send a worker at a rate limit.
    fakeGh('{"message":"Merge conflict","status":"409"}', {
      stderr: 'gh: Merge conflict (HTTP 409)',
      code: 1,
    })
    const error = await gh(['api', 'repos/o/r/merges', '--method', 'POST']).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(GhError)
    expect((error as GhError).status).toBe(409)
  })

  it('carries the status where the response had no JSON body, which gh prints bare', async () => {
    // With no JSON to read a message from, gh prints only `gh: HTTP <code>`. If `GhError.status`
    // were left unset here, a claim GitHub refused would look like one GitHub never answered,
    // and the discovery watermark would be held below that item, triaging it again every cycle.
    fakeGh('<html>Forbidden</html>', { stderr: 'gh: HTTP 403\n', code: 1 })
    const error = await gh(['api', 'repos/o/r/issues/1/labels', '--method', 'POST']).catch((e: unknown) => e)
    expect((error as GhError).status).toBe(403)
  })

  it("reads GitHub's own time off the headers, and the body after them", async () => {
    fakeGh('HTTP/2.0 200 OK\r\nContent-Type: application/json\r\nDate: Fri, 25 Dec 2026 08:50:16 GMT\r\n\r\n{"sha":"a"}\n\n')
    expect(await ghDated(['api', 'repos/o/r/git/ref/heads/main'])).toEqual({
      body: { sha: 'a' }, date: Date.parse('2026-12-25T08:50:16Z'),
    })
  })

  it('gives no time where the headers carry none, whatever the body says', async () => {
    fakeGh('HTTP/2.0 200 OK\r\nX-Other: 1\r\n\r\n{"a":1,\n"b":"\\ndate: 2026-12-25"}')
    expect(await ghDated(['api', 'x'])).toEqual({ body: { a: 1, b: '\ndate: 2026-12-25' } })
  })

  it('refuses an answer that came with no headers', async () => {
    fakeGh('{"sha":"a"}')
    await expect(ghDated(['api', 'x'])).rejects.toBeInstanceOf(GhError)
  })

  it('reads an empty answer as nothing, since a request may succeed with no body', async () => {
    fakeGh('')
    expect(await gh(['api', 'x', '--method', 'DELETE'])).toBeNull()
  })

  it('leaves the status unset where gh named none', async () => {
    fakeGh('', { stderr: 'gh: could not resolve host', code: 1 })
    const error = await gh(['api', 'repos/o/r/merges']).catch((e: unknown) => e)
    expect((error as GhError).status).toBeUndefined()
  })
})

describe('a gh that exits without reading its input', () => {
  const uncaught: unknown[] = []
  const catching = (error: unknown): void => void uncaught.push(error)

  beforeEach(() => void process.on('uncaughtException', catching))

  afterEach(() => {
    process.off('uncaughtException', catching)
    uncaught.length = 0
    vi.unstubAllEnvs()
  })

  /**
   * Calls Igor's `gh()` with more input than a pipe holds. The fake `gh` on PATH exits without
   * reading any of it, so Igor's write fails.
   */
  async function unread(): Promise<unknown> {
    const ended = await gh(['api', 'x', '--input', '-'], 'x'.repeat(4_000_000)).catch((e: unknown) => e)
    // The write's error can arrive after the call has ended.
    for (let turn = 0; turn < 10; turn++) await new Promise((r) => setImmediate(r))
    return ended
  }

  it('rejects with what gh said, and the broken write does not end Igor', async () => {
    fakeGh('', { stderr: 'gh: Bad credentials (HTTP 401)', code: 1 })
    const error = await unread()
    expect(uncaught).toEqual([])
    expect(error).toBeInstanceOf(GhError)
    expect((error as GhError).message).toBe('gh api x failed: gh: Bad credentials (HTTP 401)')
    expect((error as GhError).status).toBe(401)
  })

  it('answers with what gh printed when it succeeded, so a write that landed is not repeated', async () => {
    fakeGh('{"id":1}')
    const answer = await unread()
    expect(uncaught).toEqual([])
    expect(answer).toEqual({ id: 1 })
  })
})
