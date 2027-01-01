import { execFileSync } from 'node:child_process'
import { generateKeyPairSync } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Fetch } from '../../src/app.js'
import { tempDir } from '../tmp.js'

/** A lore repository on disk, and a GitHub that answers an App, for the tests of `igor doctor`. */

/** A configuration and a role that pass every check `igor doctor` makes on disk. */
const HEALTHY: Record<string, string> = {
  'igor.config.yaml': 'destination: .\nbudget:\n  seats:\n    - id: fleet\n      dedicated: true\n      token_env: SEAT_FLEET\n',
  'roles/org.yaml': 'allow: [comment, draft-pr]\ncommands: ["git rm:*", "npm test:*"]\nseat: fleet\n',
  'roles/web.yaml': 'sources:\n  - {tracker: github, repo: acme/web, query: "is:open"}\n',
}

/** A checkout of `acme/lore` holding the healthy files with `files` laid over them; an `undefined` one is left out. */
export function loreRepository(
  files: Record<string, string | undefined> = {},
  origin: string | null = 'https://github.com/acme/lore.git',
): string {
  const dir = realpathSync(tempDir('igor-doctor-'))
  for (const [path, body] of Object.entries({ ...HEALTHY, ...files })) {
    if (body === undefined) continue
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), body)
  }
  const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { stdio: 'ignore' })
  git('init', '-q')
  if (origin !== null) git('remote', 'add', 'origin', origin)
  return dir
}

/** Every file under `dir`, `.git` included, with its content and its modification time. */
export function snapshot(dir: string): Record<string, string> {
  const found: Record<string, string> = {}
  for (const name of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
    const path = join(dir, name)
    const stat = statSync(path)
    found[name] = stat.isDirectory() ? 'directory' : `${stat.mtimeMs} ${readFileSync(path, 'base64')}`
  }
  return found
}

const PEM = generateKeyPairSync('rsa', { modulusLength: 2048 })
  .privateKey.export({ type: 'pkcs1', format: 'pem' })
  .toString()

/** The environment of a host that serves `role`, with `over` laid on top. */
export function appEnv(role: string, over: Record<string, string> = {}): NodeJS.ProcessEnv {
  const key = join(tempDir('igor-doctor-key-'), 'app.pem')
  writeFileSync(key, PEM)
  return { GITHUB_APP_IDENTITY: role, GITHUB_APP_ID: '123', GITHUB_APP_PRIVATE_KEY_FILE: key, ...over }
}

export const WRITES = { contents: 'write', issues: 'write', pull_requests: 'write', workflows: 'write' }

/**
 * GitHub's App endpoints, where the App is installed on `acme` and reaches everything there.
 * `over` replaces the answer to a path with a status, a body and headers.
 */
export function appApi(
  over: Record<string, [number, unknown, Record<string, string>?]> = {},
  permissions: Record<string, string> = WRITES,
): { fetch: Fetch; calls: string[] } {
  const calls: string[] = []
  const fetch: Fetch = async (url, init) => {
    const path = url.replace('https://api.github.com', '')
    calls.push(`${init.method ?? 'GET'} ${path}`)
    const standard = (): [number, unknown] => {
      if (path === '/app') return [200, { slug: 'acme-web' }]
      if (/^\/repos\/acme\/[^/]+\/installation$/.test(path)) return [200, { id: 7, account: { login: 'acme' } }]
      if (path === '/app/installations/7/access_tokens') {
        return [201, { token: 'ghs_secret', expires_at: new Date(Date.now() + 3_600_000).toISOString(), permissions }]
      }
      if (path === '/users/acme-web%5Bbot%5D') return [200, { id: 99 }]
      return [404, { message: 'Not Found' }]
    }
    const [status, body, headers] = over[path] ?? standard()
    return new Response(JSON.stringify(body), { status, headers: headers ?? {} })
  }
  return { fetch, calls }
}
