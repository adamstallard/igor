import { execFileSync } from 'node:child_process'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { chmodSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { hostAnswers } from '../src/host-answers.js'
import { CloneProvider, ClonedTree, TreeError } from '../src/worktree.js'
import { tempDir } from './tmp.js'

const servers: Server[] = []
afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections()
    server.close()
  }
})

/** A code host on this machine that answers every request the same way, or never. */
async function host(status: number | undefined, body = ''): Promise<{ url: string; asked: string[] }> {
  const asked: string[] = []
  const server = createServer((request, response) => {
    asked.push(request.url ?? '')
    if (status === undefined) return
    response.writeHead(status)
    response.end(body)
  })
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, asked }
}

/** Only what git needs, so a proxy the developer's machine sets does not reach the request. */
const bare = (over: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv => ({
  PATH: process.env['PATH'], GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', ...over,
})

describe('whether the code host answers', () => {
  it.each([200, 301, 401, 403, 404])('takes a %i as an answer', async (status) => {
    const { url, asked } = await host(status)
    expect(await hostAnswers(`${url}/o/r.git`, bare())).toBe(true)
    expect(asked).toEqual(['/o/r.git/info/refs?service=git-upload-pack'])
  })

  it.each([[500, ''], [503, ''], [408, ''], [429, ''], [403, 'You have exceeded a secondary rate limit']])(
    'takes a %i %s as no answer',
    async (status, body) => {
      const { url } = await host(status, body)
      expect(await hostAnswers(`${url}/o/r.git`, bare())).toBe(false)
    },
  )

  it('takes a refused connection and a silent host as no answer', async () => {
    expect(await hostAnswers('http://127.0.0.1:1/o/r.git', bare())).toBe(false)
    const { url, asked } = await host(undefined)
    expect(await hostAnswers(`${url}/o/r.git`, bare(), 50)).toBe(false)
    expect(asked).toHaveLength(1)
  })

  it('asks through the proxy git would use', async () => {
    const proxy = await host(401)
    const repository = 'http://code-host.invalid/o/r.git'
    expect(await hostAnswers(repository, bare({ http_proxy: proxy.url }))).toBe(true)
    const configured = bare({ GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.proxy', GIT_CONFIG_VALUE_0: proxy.url })
    expect(await hostAnswers(repository, configured)).toBe(true)
    expect(proxy.asked).toHaveLength(2)
    expect(await hostAnswers(repository, bare({ http_proxy: proxy.url, no_proxy: 'code-host.invalid' }))).toBe(false)
    expect(proxy.asked).toHaveLength(2)
  })
})

describe('a proxy set the way git also accepts', () => {
  const repository = 'http://code-host.invalid/o/r.git'

  it('is asked where its address names no scheme', async () => {
    const proxy = await host(401)
    expect(await hostAnswers(repository, bare({ http_proxy: proxy.url.replace('http://', '') }))).toBe(true)
  })

  it('is asked for an https address, unless an empty `https_proxy` turns it off', async () => {
    const proxy = await host(401)
    let tunnels = 0
    servers[0]!.on('connect', (_request, socket) => {
      tunnels++
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n')
    })
    const secure = 'https://127.0.0.1:1/o/r.git'
    await hostAnswers(secure, bare({ HTTPS_PROXY: proxy.url }))
    expect(tunnels).toBe(1)
    await hostAnswers(secure, bare({ HTTPS_PROXY: proxy.url, https_proxy: '' }))
    expect(tunnels).toBe(1)
  })

  it('is not read from a repository the process happens to run in', async () => {
    const { url } = await host(401)
    const dir = tempDir('igor-proxied-repo-')
    execFileSync('git', ['init', '--quiet', dir])
    execFileSync('git', ['-C', dir, 'config', 'http.proxy', 'http://127.0.0.1:1'])
    const cwd = process.cwd()
    process.chdir(dir)
    try {
      expect(await hostAnswers(`${url}/o/r.git`, bare())).toBe(true)
    } finally {
      process.chdir(cwd)
    }
  })

  it('is not asked where an empty `http.proxy` turns it off', async () => {
    const proxy = await host(401)
    const direct = await host(401)
    const off = { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.proxy', GIT_CONFIG_VALUE_0: '' }
    expect(await hostAnswers(`${direct.url}/o/r.git`, bare({ http_proxy: proxy.url, ...off }))).toBe(true)
    expect(proxy.asked).toEqual([])
  })
})

describe('a clone or a fetch that fails', () => {
  const PATH = process.env['PATH']
  afterEach(() => {
    process.env['PATH'] = PATH
  })

  /** A `git` whose networked commands fail the same way whatever the cause, as git's do. */
  const brokenGit = (): void => {
    const dir = tempDir('igor-broken-git-')
    writeFileSync(
      join(dir, 'git'),
      '#!/bin/sh\ncase " $* " in *" clone "*|*" fetch "*) echo "fatal: unable to access" >&2; exit 128;; esac\necho false\n',
    )
    chmodSync(join(dir, 'git'), 0o755)
    process.env['PATH'] = `${dir}${delimiter}${PATH ?? ''}`
  }
  const failure = async (work: Promise<unknown>): Promise<TreeError> => {
    const error: unknown = await work.then(() => undefined, (e: unknown) => e)
    expect(error).toBeInstanceOf(TreeError)
    return error as TreeError
  }

  it.each([true, false])('says whether the code host answered (%s)', async (answers) => {
    brokenGit()
    const asked: string[] = []
    const check = async (repository: string) => { asked.push(repository); return answers }
    const clone = await failure(new CloneProvider(1, undefined, check).provision('o/r'))
    expect(clone.message).toContain('unable to access')
    expect(clone.unanswered).toBe(!answers)
    const fetch = await failure(new ClonedTree(tempDir('igor-fetch-'), 'o/r', undefined, undefined, check).merge('main'))
    expect(fetch.unanswered).toBe(!answers)
    expect(asked).toEqual(['https://github.com/o/r.git', 'https://github.com/o/r.git'])
  })

  it.each([[503, true], [undefined, true], [401, false]])(
    'goes by the mint\'s own error where no token could be minted (%s)',
    async (status, unanswered) => {
      const mint = async (): Promise<string> => { throw Object.assign(new Error('no token'), { status }) }
      const check = async (): Promise<boolean> => { throw new Error('not asked') }
      const error = await failure(new CloneProvider(1, mint, check).provision('o/r'))
      expect(error.message).toBe('no token')
      expect(error.unanswered).toBe(unanswered)
    },
  )
})
