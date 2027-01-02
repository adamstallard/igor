import { execFileSync, spawn } from 'node:child_process'
import { generateKeyPairSync } from 'node:crypto'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { fingerprintToken } from '../src/budget.js'
import { tempDir } from './tmp.js'

const REPO = join(import.meta.dirname, '..')
const SUPPORT = join(import.meta.dirname, 'support')
const KEY = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' }).toString()
/** The poll interval in minutes, short enough that `igor serve` runs several cycles within a test. */
const POLL = 0.005

type Row = Record<string, unknown>

/** A lore checkout with the role `dev` and its seat `bob`, and a stand-in GitHub that serves `igor` an execution log of `rows` and an empty capacity log. */
function lore(rows: Row[] = [], down: string[] = []) {
  const dir = tempDir('igor-conditions-')
  execFileSync('git', ['init', '-q', dir])
  execFileSync('git', ['-C', dir, 'remote', 'add', 'origin', 'https://github.com/acme/lore.git'])
  for (const name of ['roles', 'seats']) mkdirSync(join(dir, name))
  writeFileSync(join(dir, 'igor.config.yaml'), 'destination: .\n')
  writeFileSync(join(dir, 'roles', 'org.yaml'), 'allow: [comment]\n')
  const role = (poll: number) => writeFileSync(join(dir, 'roles', 'dev.yaml'), `poll_minutes: ${poll}\nsources:\n  - {tracker: github, repo: acme/app, query: "is:issue"}\n`)
  role(POLL)
  writeFileSync(join(dir, 'seats', 'bob.yaml'), 'roles: [dev]\ntoken_env: IGOR_SEAT_BOB\n')

  const bin = tempDir('igor-conditions-gh-')
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\nexec '${process.execPath}' '${join(SUPPORT, 'state-branch-gh.mjs')}' "$@"\n`)
  // No seat's usage can be read, and no test reaches a model.
  writeFileSync(join(bin, 'claude'), '#!/bin/sh\nexit 1\n')
  for (const name of ['gh', 'claude']) chmodSync(join(bin, name), 0o755)
  const branch = join(tempDir('igor-conditions-state-'), 'branch.json')
  writeFileSync(branch, JSON.stringify({ logs: { executions: rows.map((r) => JSON.stringify(r)).join('\n'), capacity: '' }, down }))

  /** Starts `igor`. Returns a wait for a text in its output, a wait for its end, and a way to signal it. */
  const start = (command: string[], env: Record<string, string> = {}) => {
    const child = spawn(
      process.execPath,
      [
        '--import', pathToFileURL(join(REPO, 'node_modules', 'tsx', 'dist', 'loader.mjs')).href,
        '--import', pathToFileURL(join(SUPPORT, 'github-app-api.mjs')).href,
        join(REPO, 'src', 'cli.ts'), '--config', join(dir, 'igor.config.yaml'), ...command,
      ],
      {
        env: {
          ...process.env, PATH: `${bin}:${process.env['PATH']}`, STATE_BRANCH: branch, TMPDIR: tempDir('igor-conditions-tmp-'),
          STATE_DIRECTORY: tempDir('igor-conditions-var-'), IGOR_SEAT_BOB: 'token-a', IGOR_RUN_TOKEN: 'token-run',
          GITHUB_APP_IDENTITY: 'dev', GITHUB_APP_ID: '1', GITHUB_APP_PRIVATE_KEY: KEY, ...env,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    )
    let text = ''
    for (const pipe of [child.stdout, child.stderr]) pipe.setEncoding('utf8').on('data', (chunk) => (text += chunk))
    const end = new Promise<{ status: number | null; text: string }>((resolve) => child.on('close', (status) => resolve({ status, text })))
    const says = async (wanted: RegExp): Promise<string> => {
      while (!wanted.test(text)) {
        if (child.exitCode !== null) throw new Error(`it ended, and never said ${wanted}:\n${text}`)
        await new Promise((r) => setTimeout(r, 20))
      }
      return text
    }
    return { says, end, stop: (signal: NodeJS.Signals) => child.kill(signal) }
  }
  const calls = () => readFileSync(`${branch}.calls`, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { args: string[]; token: string | null })
  return { dir, role, start, igor: (command: string[], env?: Record<string, string>) => start(command, env).end, branch, calls }
}

const at = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const met = (role: string, key: string, over: Row = {}): Row[] =>
  [3, 2, 1].map((m) => ({ id: `${key}-${m}`, at: at(m), role, cures: [key], ...over }))
const stopped = met('docs', 'role:docs:commands')

describe('igor conditions', () => {
  // @scenario surface-adapter: Listing conditions acts as the person who runs it
  // @scenario stuck-conditions: Reading changes nothing
  it("lists every role's conditions with the login of whoever runs it, and writes nothing", async () => {
    const { igor, calls, branch } = lore([...stopped, ...met('dev', 'seat:bob:credential', { seat: 'bob', tokenFingerprint: fingerprintToken('token-old') })])
    const before = readFileSync(branch, 'utf8')
    const { status, text } = await igor(['conditions'], { GH_TOKEN: 'ghp_person' })
    expect(text).toMatch(/^`role:docs:commands` stops role "docs".*\n`seat:bob:credential`.*This machine resolves another credential.*\n$/)
    expect(status).toBe(0)
    expect(new Set(calls().map((c) => c.token))).toEqual(new Set(['ghp_person']))
    expect(calls().map((c) => c.args.join(' ')).join('\n')).not.toMatch(/POST|PUT|PATCH|DELETE/)
    for (const log of ['executions', 'capacity']) expect(calls().some((c) => c.args[1]!.includes(`/contents/${log}/`))).toBe(true)
    expect(readFileSync(branch, 'utf8')).toBe(before)
    // For a seat probe that is already due, the command prints the current time, so two runs differ there.
    const timeless = (said: string) => said.replace(/A seat probe is due at \S+/, '')
    expect(timeless((await igor(['conditions'])).text)).toBe(timeless(text))
  })

  // @scenario stuck-conditions: Nothing open reads as nothing open
  it('says that none is open, where faults are short of the threshold', async () => {
    expect(await lore(stopped.slice(1)).igor(['conditions'])).toEqual({ status: 0, text: 'no condition is open\n' })
  })

  it("says when a seat's cooldown passes, and not that the next item tests the seat, whose usage it has not read", async () => {
    const past = (seat: string) =>
      [63, 62, 61].map((m) => ({ id: `${seat}-${m}`, at: at(m), role: 'dev', seat, cures: [`seat:${seat}:credential`], tokenFingerprint: fingerprintToken('token-a') }))
    const rows = [...past('bob'), ...past('gone')]
    const { text } = await lore(rows).igor(['conditions'])
    for (const [line, last] of [[text.split('\n')[0]!, rows[2]!.at], [text.split('\n')[1]!, rows[5]!.at]] as const) {
      expect(line).toContain('has served its cooldown, so it does not stop seat')
      expect(line).toContain(`Its cooldown passes at ${new Date(Date.parse(last) + 15 * 60_000).toISOString()}`)
      expect(line).not.toMatch(/next item|no item/i)
    }
  })

  it('takes no role', async () => {
    const { status, text } = await lore(stopped).igor(['conditions', 'dev'])
    expect(text).toContain('too many arguments')
    expect(status).toBe(1)
  })

  it('lists nothing where the capacity log cannot be read, and names that log', async () => {
    const { status, text } = await lore(stopped, ['capacity']).igor(['conditions'])
    expect(text).toMatch(/^the capacity log, .* could not be read, so no condition is listed: .*HTTP 502/)
    expect(text).not.toContain('role:docs')
    expect(status).toBe(1)
  })
})

// @scenario stuck-conditions: A log that cannot be read is not reported as nothing open
describe('an execution log GitHub does not answer for', () => {
  it.each(['conditions', 'budget'])('is said by igor %s, which cannot tell what is open', async (command) => {
    const { status, text } = await lore([], ['executions']).igor([command])
    expect(text).toMatch(/^could not tell which conditions are open, because the execution log could not be read: .*HTTP 502/)
    expect(status).toBe(1)
  })

  // GitHub is slow to answer for the execution log. If the command asked for both logs at once, the
  // capacity log's failure would arrive first and be the one reported.
  it.each(['conditions', 'budget'])('is what igor %s says where the capacity log cannot be read either', async (command) => {
    const { status, text } = await lore([], ['executions', 'capacity']).igor([command], { SLOW_LOG: 'executions' })
    expect(text).toMatch(/^could not tell which conditions are open/)
    expect(status).toBe(1)
  })

  it("is said by each cycle's report", async () => {
    const { text } = await lore([], ['executions']).igor(['serve', 'dev', '--cycles', '2'])
    for (const cycle of [1, 2]) expect(text).toMatch(new RegExp(`cycle ${cycle}: ! could not tell which conditions are open`))
  })
})

describe('igor budget on a refused credential', () => {
  const refusedOn = (token: string) => met('dev', 'seat:bob:credential', { seat: 'bob', tokenFingerprint: fingerprintToken(token) })

  it('names it where this machine has no token, and not where it has another', async () => {
    const { igor } = lore(refusedOn('token-a'))
    const unread = await igor(['budget'], { IGOR_SEAT_BOB: '' })
    expect(unread.text).toMatch(/stopped on `seat:bob:credential`.*This machine could not check the credential/)
    // This machine cannot read the seat's token, so it cannot tell whether the condition is on the token that
    // a run would use. The gate is not given the condition, and still chooses the seat.
    expect(unread.text).toMatch(/role dev: .*bob/)
    expect(unread.text).not.toMatch(/role dev: .*stopped/)
    expect((await igor(['budget'], { IGOR_SEAT_BOB: 'token-b' })).text).not.toContain('seat:bob:credential')
  })
})

describe('a running igor serve', () => {
  // @scenario stuck-conditions: A fix in the lore repository while the service runs
  it('names its conditions each cycle and goes on, on the role file it read at its start', async () => {
    const { start, role } = lore(met('dev', 'role:dev:commands'))
    const first = start(['serve', 'dev'])
    await first.says(/cycle 1: open condition stops role "dev": `role:dev:commands`/)
    role(POLL * 2)
    const cycle = Number(/cycle (\d+):(?![^]*cycle \d+:)/.exec(await first.says(/cycle 1:/))![1])
    const text = await first.says(new RegExp(`cycle ${cycle + 2}: open condition[^]*sleeping`))
    expect(text.match(/sleeping .*/g)!.every((line) => line === `sleeping ${POLL}m`)).toBe(true)
    first.stop('SIGTERM')
    expect((await first.end).status).toBe(0)
    const second = start(['serve', 'dev'])
    await second.says(new RegExp(`sleeping ${POLL * 2}m`))
    second.stop('SIGTERM')
    await second.end
  })
})

describe('a start that fails a check', () => {
  // @scenario stuck-conditions: A bad setup still refuses to start
  it.each(['serve', 'run'])('ends igor %s with 78 and the reason, before any cycle', async (command) => {
    const { igor, dir } = lore()
    writeFileSync(join(dir, 'igor.config.yaml'), 'destination: .\nreviewers: alice\n')
    expect(await igor([command, 'dev'])).toEqual({ status: 78, text: 'reviewers must be a list of names\n' })
  })

  it('ends with 78 for each other fault in the setup', async () => {
    const { igor, dir } = lore()
    for (const [command, env, says] of [
      [['serve', 'nobody'], {}, 'no role "nobody"'],
      [['serve', 'dev'], { GITHUB_APP_ID: '' }, 'missing GITHUB_APP_ID'],
      [['run', 'dev', '--plan', '--claim', 'x'], {}, '--plan and --claim contradict each other'],
      [['run', 'dev'], { IGOR_RUN_TOKEN: '' }, 'needs a Claude token in IGOR_RUN_TOKEN'],
    ] as [string[], Record<string, string>, string][]) {
      const { status, text } = await igor(command, env)
      expect(text).toContain(says)
      expect(status).toBe(78)
    }
    execFileSync('git', ['-C', dir, 'remote', 'remove', 'origin'])
    const { status, text } = await igor(['serve', 'dev'])
    expect(text).toContain('has no origin remote')
    expect(status).toBe(78)
  })

  // @scenario stuck-conditions: `igor run` exits 78 where it can read the seat key
  it('ends igor run with 78 where it can read the seat key', async () => {
    const { igor, dir } = lore()
    const key = join(tempDir('igor-conditions-key-'), 'seat.key')
    writeFileSync(key, 'AGE-SECRET-KEY')
    writeFileSync(join(dir, 'igor.config.yaml'), `destination: .\nseatKey: ${key}\n`)
    const { status, text } = await igor(['run', 'dev'])
    expect(text).toContain(`igor run can read the seat key at ${key}`)
    expect(status).toBe(78)
  })

  it.each(['serve', 'run'])('ends igor %s with 1 where GitHub refuses the App or does not answer', async (command) => {
    for (const status of ['401', '503']) expect((await lore().igor([command, 'dev'], { APP_STATUS: status })).status).toBe(1)
  })

  it('is not what refuses the item that igor run --claim names, which exits 1', async () => {
    const { status } = await lore().igor(['run', 'dev', '--claim', 'github:acme/app#1'], { IGOR_REFUSAL_WAIT: '1' })
    expect(status).toBe(1)
  })

  // @scenario stuck-conditions: A stop signal ends the wait
  it.each([['serve', 'SIGTERM'], ['run', 'SIGTERM'], ['serve', 'SIGINT']] as const)('leaves igor %s waiting, until a %s ends it at once with 0', async (command, signal) => {
    const { start, dir } = lore()
    writeFileSync(join(dir, 'igor.config.yaml'), 'reviewers: []\n')
    const waiting = start([command, 'dev'], { IGOR_REFUSAL_WAIT: '1' })
    await waiting.says(/destination is required[^]*Exiting with status 78 in 60 seconds/)
    const before = Date.now()
    waiting.stop(signal)
    expect((await waiting.end).status).toBe(0)
    expect(Date.now() - before).toBeLessThan(30_000)
  })
})
