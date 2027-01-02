import { generateKeyPairSync } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { AppError, startApp, type Fetch } from '../src/app.js'
import { ConfigError, loadConfig } from '../src/config.js'
import { readRoleFile, RoleError } from '../src/role.js'
import { endFailedStart, FailedStart, startChecks } from '../src/start.js'
import { tempDir } from './tmp.js'

const KEY = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' }).toString()

/** Runs a start whose checks throw `error`, and returns its status, what it said, and how long it slept. */
async function ends(error: Error, env: NodeJS.ProcessEnv = {}, signalled: () => Promise<void> = () => new Promise(() => {})) {
  const failed = await startChecks(() => Promise.reject(error)).catch((e: unknown) => e)
  if (!(failed instanceof FailedStart)) throw failed
  const said: string[] = []
  /** Each sleep, with everything that had been said before it began. */
  const slept: { ms: number; after: string }[] = []
  const status = await endFailedStart(failed, (text) => said.push(text), env, signalled, async (ms) => void slept.push({ ms, after: said.join('') }))
  return { status, said: said.join(''), slept }
}

/** Runs the App check and returns its error. GitHub gives `answers` at the paths they name, and accepts every other call. */
async function appFault(answers: Record<string, () => Response | Promise<Response>>): Promise<Error> {
  const fetch: Fetch = async (url) => {
    const path = url.replace('https://api.github.com', '')
    const own = answers[path]
    if (own !== undefined) return own()
    if (path === '/app') return Response.json({ slug: 'acme-dev' })
    if (path.endsWith('/installation')) return Response.json({ id: 7, account: { login: 'acme' } })
    if (path.endsWith('/access_tokens')) {
      const permissions = { contents: 'write', issues: 'write', pull_requests: 'write' }
      return Response.json({ token: 't', expires_at: new Date(Date.now() + 3_600_000).toISOString(), permissions }, { status: 201 })
    }
    return Response.json({ id: 9 })
  }
  const env = { GITHUB_APP_IDENTITY: 'dev', GITHUB_APP_ID: '1', GITHUB_APP_PRIVATE_KEY: KEY }
  return startApp('dev', ['acme/app'], env, { fetch }).then(
    () => { throw new Error('the App check passed') },
    (error: Error) => error,
  )
}

const answer = (status: number, headers: Record<string, string> = {}, message = 'no') => () =>
  Response.json({ message }, { status, headers })

const REPO = '/repos/acme/app/installation'
const MINT = '/app/installations/7/access_tokens'

describe('the exit status of a failed start', () => {
  // @scenario stuck-conditions: A refused App credential at start exits 1
  it.each(['/app', REPO, MINT, '/users/acme-dev%5Bbot%5D'])('is 1 where GitHub refuses the credential at %s', async (path) => {
    const { status, said } = await ends(await appFault({ [path]: answer(401) }))
    expect(status).toBe(1)
    expect(said).toContain('401')
  })

  it('is 1 where GitHub will not mint a token, whatever status it gives', async () => {
    expect((await ends(await appFault({ [MINT]: answer(403, {}, 'This installation has been suspended') }))).status).toBe(1)
  })

  // @scenario stuck-conditions: A start check GitHub did not answer is not a refusal
  it('is 1 where GitHub cannot be reached, or its answer breaks off', async () => {
    const unreachable = () => Promise.reject(new Error('ENOTFOUND'))
    const brokenOff = () => new Response(new ReadableStream({ start: (c) => c.error(new Error('terminated')) }))
    for (const fault of [unreachable, brokenOff]) {
      const { status, said } = await ends(await appFault({ '/app': fault }))
      expect(status).toBe(1)
      expect(said).toContain('GitHub could not be reached for GET /app')
    }
  })

  it('is 1 where something between Igor and GitHub answers in its place', async () => {
    const { status, said } = await ends(await appFault({ '/app': () => new Response('<html>Sign in to the network</html>') }))
    expect(status).toBe(1)
    expect(said).toContain('GitHub did not answer for the App')
  })

  // @scenario stuck-conditions: A rate limit or a server error at a start check exits 1
  it.each([
    ['a 500', answer(500)],
    ['a 502', answer(502)],
    ['a 408', answer(408)],
    ['a 429', answer(429)],
    ['a 403 with retry-after', answer(403, { 'retry-after': '60' })],
    ['a 403 with no requests left', answer(403, { 'x-ratelimit-remaining': '0' })],
    ['a 403 whose message names a rate limit', answer(403, {}, 'You have exceeded a secondary rate limit')],
  ])('is 1 where GitHub answers %s', async (_, limited) => {
    for (const path of ['/app', REPO, MINT, '/users/acme-dev%5Bbot%5D']) {
      expect((await ends(await appFault({ [path]: limited }))).status).toBe(1)
    }
    // Where the repository's installation is not found, the check asks for the account's, to tell an App
    // that is not installed from one that was not given this repository.
    const fault = await appFault({ [REPO]: answer(404), '/users/acme/installation': limited })
    expect((await ends(fault)).status).toBe(1)
    expect(fault.message).not.toContain('is not installed')
  })

  // @scenario stuck-conditions: A fault in the App's setup that GitHub reports is a refusal
  it('is 78 where the App is not installed, lacks a permission, or is forbidden the repository', async () => {
    const few = () => Response.json({ token: 't', expires_at: new Date(Date.now() + 3_600_000).toISOString(), permissions: { contents: 'write' } }, { status: 201 })
    const faults = {
      'is not installed on acme': { [REPO]: answer(404), '/users/acme/installation': answer(404) },
      'cannot reach acme/app': { [REPO]: answer(404) },
      'lacks Issues write and Pull requests write': { [MINT]: few },
      'would not say which installation': { [REPO]: answer(403, {}, 'an IP allow list is enabled') },
    }
    for (const [says, answers] of Object.entries(faults)) {
      const { status, said } = await ends(await appFault(answers))
      expect(said).toContain(says)
      expect(status).toBe(78)
    }
  })

  it('is 78 for an App whose credentials are missing from the environment', async () => {
    const error = await startApp('dev', ['acme/app'], {}).catch((e: unknown) => e)
    expect((await ends(error as Error)).status).toBe(78)
  })

  it('is 78 for a role file that is not valid YAML, and for a configuration nobody can read', async () => {
    const dir = tempDir('igor-start-')
    mkdirSync(join(dir, 'roles'))
    writeFileSync(join(dir, 'roles', 'dev.yaml'), 'allow: [comment\nlane: {')
    expect(() => readRoleFile(dir, 'dev')).toThrow(RoleError)
    mkdirSync(join(dir, 'igor.config.yaml'))
    const unreadable = await startChecks(async () => loadConfig(join(dir, 'igor.config.yaml'))).catch((e: unknown) => e)
    expect(unreadable).toBeInstanceOf(FailedStart)
    expect((unreadable as FailedStart).status).toBe(78)
  })

  it('belongs to no crash: an error no check raises on purpose passes through as it is', async () => {
    const crash = new TypeError('undefined is not a function')
    expect(await startChecks(() => Promise.reject(crash)).catch((e: unknown) => e)).toBe(crash)
  })
})

const compose = () => parse(readFileSync('deploy/docker-compose.yml', 'utf8')) as {
  services: Record<string, { restart: string; env_file: string; environment: Record<string, unknown> }>
}
/** The unit's settings, each line that is not a comment. */
const unit = () => readFileSync('deploy/igor.service', 'utf8').split('\n').filter((line) => /^\w+=/.test(line))

describe('a failed start under the shipped compose file', () => {
  const environment = () => Object.values(compose().services)[0]!.environment as NodeJS.ProcessEnv

  // @scenario stuck-conditions: Compose retries a refusal slowly
  it('logs its reason, then waits 60 seconds before it exits 78, and compose restarts it', async () => {
    const { status, said, slept } = await ends(new ConfigError('destination is required'), environment())
    expect(status).toBe(78)
    expect(said).toContain('destination is required\n')
    expect(slept).toEqual([{ ms: 60_000, after: said }])
    for (const service of Object.values(compose().services)) {
      expect(service.restart).toBe('unless-stopped')
      expect(service.environment['IGOR_REFUSAL_WAIT']).toBe('1')
    }
  })

  // @scenario stuck-conditions: Compose waits between retries after GitHub refuses the App's credential
  it('waits as long before it exits 1', async () => {
    const { status, slept } = await ends(new AppError('GitHub would not mint a token', 401, 'unaccepted'), environment())
    expect(status).toBe(1)
    expect(slept.map((s) => s.ms)).toEqual([60_000])
  })

  it('does not wait out the 60 seconds once it is signalled, and exits 0', async () => {
    expect((await ends(new ConfigError('bad'), environment(), async () => {})).status).toBe(0)
  })

  // @scenario stuck-conditions: Recreating the container applies a fix in compose's environment
  it("loads `.env` into the service's environment, so that a change to it changes the container's configuration", () => {
    for (const service of Object.values(compose().services)) expect(service.env_file).toBe('.env')
  })
})

describe('the shipped systemd unit', () => {
  // @scenario stuck-conditions: systemd does not restart a refusal
  // @scenario stuck-conditions: A clean exit is not restarted
  it('restarts a process that fails, except one that exits 78', () => {
    expect(unit().filter((line) => line.startsWith('Restart'))).toEqual(['Restart=on-failure', 'RestartSec=60s', 'RestartPreventExitStatus=78'])
  })

  // @scenario stuck-conditions: systemd retries an exit 1 slowly
  it('waits 60 seconds between tries, and sets no start-rate limit of its own', () => {
    expect(unit()).toContain('RestartSec=60s')
    expect(unit().filter((line) => line.startsWith('StartLimit'))).toEqual([])
  })

  // @scenario stuck-conditions: A fix in the environment file waits for a restart
  it('gives the process its environment files, which systemd reads only as it starts the process', () => {
    expect(unit().filter((line) => line.startsWith('EnvironmentFile='))).toEqual(['EnvironmentFile=/etc/igor/env', 'EnvironmentFile=/etc/igor/%i.env'])
  })

  // @scenario stuck-conditions: Under the shipped unit a refusal exits without waiting
  it('sets no wait, and without one a refusal exits as soon as it has said why', async () => {
    expect(readFileSync('deploy/igor.service', 'utf8')).not.toContain('IGOR_REFUSAL_WAIT')
    expect(await ends(new ConfigError('bad'))).toEqual({ status: 78, said: 'bad\n', slept: [] })
  })
})
