import { spawn } from 'node:child_process'
import { request as httpRequest, Agent as HttpAgent, type AgentOptions } from 'node:http'
import { request as httpsRequest, Agent as HttpsAgent } from 'node:https'
import { tmpdir } from 'node:os'
import { unanswered } from './claiming.js'

/** A code host that takes longer than this to answer one small request is not answering. */
const TIMEOUT_MS = 30_000

/** The most of a refusal's body that is read, in characters, to see whether it names a rate limit. */
const BODY_LIMIT = 16_384

/**
 * The proxy git would reach `url` through: `http.proxy` as git's own configuration sets it for the
 * URL, or else the environment's. An empty `http.proxy` means no proxy at all. `NO_PROXY` is not
 * read here: Node's HTTP agent applies it to a proxy from either source, as git does.
 */
async function proxyFor(url: URL, env: NodeJS.ProcessEnv): Promise<string | undefined> {
  const configured = await new Promise<string | undefined>((resolve) => {
    const child = spawn('git', ['config', '--get-urlmatch', 'http.proxy', url.href], {
      // Run outside any repository. Igor may have been started in one, whose config a clone ignores.
      cwd: tmpdir(),
      env,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    let out = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => (out += chunk))
    child.on('error', () => resolve(undefined))
    child.on('close', (code) => resolve(code === 0 ? out.trim() : undefined))
  })
  // `HTTP_PROXY` in capitals is left out, as git leaves it out: a CGI server sets it from a
  // request header, so whoever sends the request could choose the proxy.
  const own = url.protocol === 'https:' ? (env['https_proxy'] ?? env['HTTPS_PROXY']) : env['http_proxy']
  const proxy = configured ?? own ?? env['all_proxy'] ?? env['ALL_PROXY']
  if (proxy === undefined || proxy === '') return undefined
  // git assumes that an address with no scheme is an HTTP proxy, and Node ignores such an address.
  return proxy.includes('://') ? proxy : `http://${proxy}`
}

/**
 * Whether the code host answers a request for the repository at `repository`, asked after a clone
 * or a fetch failed, because git's error does not say whether the code host answered. Every status is judged as any other call's is
 * (`unanswered`), so a 401 or a 404 is an answer. No token is sent: GitHub answers 401 for a
 * private repository.
 *
 * `env` is the environment the failed git command ran with.
 */
export async function hostAnswers(
  repository: string,
  env: NodeJS.ProcessEnv = process.env,
  timeoutMs: number = TIMEOUT_MS,
): Promise<boolean> {
  const url = new URL(`${repository}/info/refs?service=git-upload-pack`)
  const proxy = await proxyFor(url, env)
  const noProxy = env['no_proxy'] ?? env['NO_PROXY']
  const secure = url.protocol === 'https:'
  // `proxyEnv` is Node 24's, and the type definitions installed here are Node 22's.
  const options: AgentOptions & { proxyEnv: Record<string, string> } = {
    proxyEnv: {
      ...(proxy === undefined ? {} : secure ? { HTTPS_PROXY: proxy } : { HTTP_PROXY: proxy }),
      ...(noProxy === undefined ? {} : { NO_PROXY: noProxy }),
    },
  }
  const failure = await new Promise<unknown>((resolve) => {
    // Any failure to get a status is no answer, so that the item is tried again rather than handed
    // back. That includes a proxy of a kind Node does not speak.
    try {
      const agent = secure ? new HttpsAgent(options) : new HttpAgent(options)
      const asked = (secure ? httpsRequest : httpRequest)(
        url,
        { agent, signal: AbortSignal.timeout(timeoutMs), headers: { 'user-agent': 'igor' } },
        (response) => {
          let body = ''
          const done = () => {
            resolve(Object.assign(new Error(body), { status: response.statusCode }))
            response.destroy()
          }
          // Only a 403 needs its body: it is how a rate limit differs from a refusal.
          if (response.statusCode !== 403) return done()
          response.setEncoding('utf8')
          response.on('data', (chunk: string) => {
            body += chunk
            if (body.length >= BODY_LIMIT) done()
          })
          response.on('end', done)
          response.on('error', done)
        },
      )
      asked.on('error', resolve)
      asked.end()
    } catch (error) {
      resolve(error)
    }
  })
  return !unanswered(failure)
}
