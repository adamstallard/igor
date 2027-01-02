import { chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Candidate } from '../src/adapter.js'
import { claudeWorker, DENIED_COMMAND_LIMIT, denialsFrom, PR_BODY_LIMIT, prBody, transcriptPointer } from '../src/execute.js'
import { gh } from '../src/gh.js'
import { declineReason } from '../src/loop.js'
import { rememberSecret } from '../src/redact.js'
import { parseEnvelope, parseVerdict } from '../src/triage.js'
import { tempDir } from './tmp.js'

const SECRET = 'Qz7hunter2-registered-value-that-is-long'
/** The start of the secret. It would show in any text cut before it was redacted. */
const FIRST_PART = SECRET.slice(0, 5)

beforeEach(() => rememberSecret(SECRET))
afterEach(() => vi.unstubAllEnvs())

/** Text in which the secret starts 20 characters before `limit`, so a cut there splits it. */
const across = (limit: number): string => `${'word '.repeat(limit).slice(0, limit - 20)}${SECRET} and more after it`

/** What is kept of `across(limit)`: the redacted text's first `limit` characters. */
const kept = (limit: number): string => across(limit).replace(SECRET, '[redacted]').slice(0, limit)

const messageOf = (run: () => unknown): string => {
  try {
    run()
  } catch (error) {
    return (error as Error).message
  }
  throw new Error('expected a throw')
}

describe('text is redacted before it is cut', () => {
  // @scenario task-execution: A secret that straddles a cut does not leak its first part
  it("the reason a worker gave for doing nothing, which its handoff posts", () => {
    expect(declineReason(across(400))).toBe(`${kept(400).trimEnd()}…`)
  })

  // @scenario task-execution: A secret that straddles a cut does not leak its first part
  it("a refused tool call's command and tool name, which the run row keeps", () => {
    const text = across(DENIED_COMMAND_LIMIT)
    const line = `${kept(DENIED_COMMAND_LIMIT).slice(0, -1)}…`
    expect(denialsFrom([{ tool_name: text, tool_input: { command: text } }], 'triage')).toEqual([
      { tool: line, command: line },
    ])
  })

  // @scenario task-execution: A secret that straddles a cut does not leak its first part
  it("a worker's error output, which becomes the reason its run failed", async () => {
    const bin = join(tempDir('igor-cut-worker-'), 'claude')
    writeFileSync(bin, `#!/bin/sh\nprintf '%s' '${across(200)}' >&2\n`)
    chmodSync(bin, 0o755)
    const failed = await claudeWorker(bin)({
      cwd: tempDir('igor-cut-cwd-'), system: 's', prompt: 'p', model: 'm', allowedTools: [],
      limits: { toolMs: 10_000, modelMs: 10_000, ceilingMs: 10_000 },
      env: { PATH: process.env['PATH'] ?? '' },
    }).catch((e: unknown) => e as Error)
    expect((failed as Error).message).toBe(`worker produced no result: ${kept(200)}`)
  })

  // @scenario task-execution: A secret that straddles a cut does not leak its first part
  it("a worker's summary in a pull request's body", () => {
    const item = { tracker: 'github', repo: 'o/r', native: '7' } as Candidate
    const body = prBody('Closes #7', across(PR_BODY_LIMIT), transcriptPointer(item, { destination: 'acme/lore', isPublic: false }))
    expect(body).toContain(`\n\n${kept(PR_BODY_LIMIT).trimEnd()}\n\n_Full transcript`)
  })

  // @scenario task-execution: A secret that straddles a cut does not leak its first part
  it.each([
    ['output that is not JSON', () => parseEnvelope(across(200)), kept(200)],
    ['an envelope that is not an object', () => parseEnvelope(`["${across(200)}"]`), `["${kept(200)}`.slice(0, 200)],
    ['a verdict that holds no object', () => parseVerdict(across(200)), kept(200)],
    ['a verdict that is not JSON', () => parseVerdict(`{${across(200)}}`), `{${kept(200)}`.slice(0, 200)],
    ['a verdict that names no lane', () => parseVerdict(`{"a":"${across(200)}"}`), `{"a":"${kept(200)}`.slice(0, 200)],
  ])("%s from triage in the error's message", (_what, run, expected) => {
    expect(messageOf(run).endsWith(`: ${expected}`)).toBe(true)
  })

  // The cut here is the JSON parser's: its message quotes a few characters around the fault.
  // @scenario task-execution: A secret that straddles a cut does not leak its first part
  it("a verdict that is not JSON, whose parse error quotes the text around the fault", () => {
    const message = messageOf(() => parseVerdict(`{"in_lane": ${SECRET}}`))
    expect(message).not.toContain(FIRST_PART)
  })

  // `parseVerdict` keeps only the reply's JSON object, so a secret with braces in it could be cut
  // down to its middle.
  // @scenario task-execution: A secret that straddles a cut does not leak its first part
  it.each([
    ['is not JSON', 'Zx9first{Wv8middle}Uu7last', 'verdict is not JSON'],
    ['names no lane', 'Zx9first{"Wv8middle":1}Uu7last', 'verdict has no boolean in_lane'],
  ])('a verdict that %s, where the only braces are inside the secret', (_what, secret, message) => {
    rememberSecret(secret)
    expect(messageOf(() => parseVerdict(`It said ${secret} so no.`))).toBe(`${message}: It said [redacted] so no.`)
  })

  // @scenario task-execution: A secret that straddles a cut does not leak its first part
  it("a reply from gh that is not JSON, which becomes a run's or a cycle's failure", async () => {
    const bin = tempDir('igor-cut-gh-')
    writeFileSync(join(bin, 'gh'), `#!/bin/sh\nprintf '%s' '${across(200)}'\n`)
    chmodSync(join(bin, 'gh'), 0o755)
    vi.stubEnv('PATH', `${bin}:/usr/bin:/bin`)
    const failed = await gh(['api', 'repos/o/r']).catch((e: unknown) => e as Error)
    expect((failed as Error).message).toBe(`gh returned unparseable output: ${kept(200)}`)
  })
})
