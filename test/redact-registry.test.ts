import { generateKeyPairSync } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { appJwt, GitHubApp, readCredentials, type Fetch } from '../src/app.js'
import { workerEnv } from '../src/execute.js'
import { redact } from '../src/redact.js'
import { tempDir } from './tmp.js'

/**
 * Each place the Igor obtains a secret registers it, so text quoting it is redacted by value
 * with no pattern for its shape. Every check passes an empty environment, so the
 * credential-named-variable rule cannot be what redacts it.
 */
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const PEM = privateKey.export({ type: 'pkcs1', format: 'pem' }).toString()
const bodyLine = PEM.split('\n')[3]!

describe('the Igor registers each secret as it obtains it', () => {
  // @scenario task-execution: A line of the App's private key is redacted
  // @scenario task-execution: The App's whole private key is redacted
  it("the App's private key, read from GITHUB_APP_PRIVATE_KEY_FILE, whole and by the line", () => {
    const file = join(tempDir('igor-redact-key-'), 'k.pem')
    writeFileSync(file, PEM)
    readCredentials('reviewer', { GITHUB_APP_IDENTITY: 'reviewer', GITHUB_APP_ID: '1', GITHUB_APP_PRIVATE_KEY_FILE: file })
    expect(redact(`leaked:\n${PEM}`, {})).toBe('leaked:\n[redacted]')
    expect(redact(`- ${bodyLine}`, {})).toBe('- [redacted]')
  })

  it("the App's signed JWT", () => {
    const jwt = appJwt({ identity: 'reviewer', appId: '1', key: PEM })
    expect(redact(`Bearer ${jwt}`, {})).toBe('Bearer [redacted]')
  })

  it('an installation token the App mints', async () => {
    const minted = `minted-${'0123456789abcdef'.repeat(2)}`
    const fetch: Fetch = async () =>
      new Response(JSON.stringify({ token: minted, expires_at: new Date(Date.now() + 3600_000).toISOString(), permissions: {} }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })
    await new GitHubApp({ identity: 'reviewer', appId: '1', key: PEM }, { fetch }).mint(7)
    expect(redact(`git said ${minted}`, {})).toBe('git said [redacted]')
  })

  // @scenario task-execution: A credential handed to a worker is redacted
  it("an ambient login workerEnv puts in a worker's environment", async () => {
    for (const name of ['CLAUDE_CODE_OAUTH_TOKEN', 'ANTHROPIC_API_KEY']) {
      const login = `ambient-login-${name}`
      const env = await workerEnv({}, { PATH: '/bin', [name]: login })
      expect(env[name]).toBe(login)
      expect(redact(`worker env: ${login}`, {})).toBe('worker env: [redacted]')
    }
  })

  // @scenario task-execution: A proxy's password is redacted
  // @scenario task-execution: A proxy's whole URL and user info are redacted
  it("a forwarded proxy URL's credentials: the userinfo, the password and the whole URL", async () => {
    // Each variable gets its own password. A registered value stays registered, so with a shared
    // password the test would pass even if `workerEnv` registered only the first variable's URL.
    for (const name of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy']) {
      const password = `s3cret-pass-${name}`
      const proxy = `http://proxyuser:${password}@proxy.corp:3128`
      const env = await workerEnv({}, { PATH: '/bin', [name]: proxy, CLAUDE_CODE_OAUTH_TOKEN: 'ambient-login-0123456789' })
      expect(env[name]).toBe(proxy)
      expect(redact(`curl: (56) via ${proxy}/`, {})).toBe('curl: (56) via [redacted]/')
      expect(redact(`auth proxyuser:${password} rejected`, {})).toBe('auth [redacted] rejected')
      expect(redact(`password ${password} rejected`, {})).toBe('password [redacted] rejected')
    }
  })

  it('a proxy URL with no credentials is left out', async () => {
    await workerEnv({}, { PATH: '/bin', HTTP_PROXY: 'http://proxy.example:8080', CLAUDE_CODE_OAUTH_TOKEN: 'ambient-login-0123456789' })
    expect(redact('via http://proxy.example:8080', {})).toBe('via http://proxy.example:8080')
  })

  // @scenario task-execution: NO_PROXY registers nothing
  it('a forwarded NO_PROXY is left out, and the worker still gets it', async () => {
    const list = 'http://svc:left-out-pass@proxy-none.corp:3128'
    for (const name of ['NO_PROXY', 'no_proxy']) {
      const env = await workerEnv({}, { PATH: '/bin', [name]: list, CLAUDE_CODE_OAUTH_TOKEN: 'ambient-login-0123456789' })
      expect(env[name]).toBe(list)
      expect(redact('password left-out-pass', {})).toBe('password left-out-pass')
    }
  })

  it("a proxy URL's credentials where the URL names no scheme, as gh and git accept", async () => {
    await workerEnv({}, { PATH: '/bin', HTTPS_PROXY: 'alice:s3cretpassw0rd@proxy.corp:3128', CLAUDE_CODE_OAUTH_TOKEN: 'ambient-login-0123456789' })
    expect(redact('proxy said s3cretpassw0rd', {})).toBe('proxy said [redacted]')
  })
})
