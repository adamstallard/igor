// A `gh` that serves a state branch from the JSON file STATE_BRANCH names, which holds `{ logs, down }`.
// `logs` maps the name of a log to the text of its file for today. `down` lists the logs for which GitHub
// answers 502. For the log that SLOW_LOG names, it answers half a second late. It refuses any call that
// is not a read of the logs. It appends each call, with its token, to `<STATE_BRANCH>.calls`.
import { appendFileSync, readFileSync } from 'node:fs'

const file = process.env.STATE_BRANCH
const { logs, down = [] } = JSON.parse(readFileSync(file, 'utf8'))
const args = process.argv.slice(2)
appendFileSync(`${file}.calls`, `${JSON.stringify({ args, token: process.env.GH_TOKEN ?? null })}\n`)

const answer = (body) => {
  const headers = args.includes('--include') ? `HTTP/2 200\ndate: ${new Date().toUTCString()}\n\n` : ''
  process.stdout.write(headers + JSON.stringify(body))
  process.exit(0)
}
const fail = (status) => {
  process.stderr.write(`gh: refused (HTTP ${status})\n`)
  process.exit(1)
}
const day = `${new Date().toISOString().slice(0, 10)}.ndjson`
const path = args[1] ?? ''
if (args.includes('POST') || args.includes('PUT')) fail(403)
if (path.endsWith('/git/ref/heads/igor-state')) answer({ sha: 'root' })
if (path.endsWith('/git/trees/root')) answer({ truncated: false, tree: Object.keys(logs).map((path) => ({ path, type: 'tree', sha: `dir-${path}` })) })
const name = Object.keys(logs).find((log) => path.endsWith(`/git/trees/dir-${log}`) || path.includes(`/contents/${log}/`))
if (name === undefined) fail(500)
if (process.env.SLOW_LOG === name) await new Promise((r) => setTimeout(r, 500))
if (down.includes(name)) fail(502)
if (path.includes('/git/trees/')) answer({ truncated: false, tree: [{ path: day, type: 'blob', sha: `blob-${name}` }] })
answer({ content: Buffer.from(logs[name]).toString('base64'), encoding: 'base64', sha: `blob-${name}` })
