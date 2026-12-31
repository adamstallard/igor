// A `gh` that answers from the JSON file FAKE_GH names. A call that would change something on GitHub
// changes that file.
// Each call is appended to `<FAKE_GH>.calls` with its arguments, input and environment.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const file = process.env.FAKE_GH
const state = JSON.parse(readFileSync(file, 'utf8'))
const args = process.argv.slice(2)
const input = readFileSync(0, 'utf8')
appendFileSync(`${file}.calls`, `${JSON.stringify({ args, input, env: process.env })}\n`)

const done = (body) => {
  writeFileSync(file, JSON.stringify(state))
  process.stdout.write(typeof body === 'string' ? body : JSON.stringify(body ?? null))
  process.exit(0)
}
const fail = (status, message) => {
  writeFileSync(file, JSON.stringify(state))
  process.stderr.write(`gh: ${message} (HTTP ${status})\n`)
  process.exit(1)
}
const sha = (value) => createHash('sha1').update(JSON.stringify(value)).digest('hex')

if (state.signedOut) {
  process.stderr.write('To get started with GitHub CLI, please run:  gh auth login\n')
  process.exit(4)
}

if (args[0] === 'repo' && args[1] === 'fork') {
  if (state.forkRefusal) {
    process.stderr.write(`failed to fork: ${state.forkRefusal}\n`)
    process.exit(1)
  }
  const parent = state.repos[args[2]]
  state.repos[`${state.login}/${args[2].split('/')[1]}`] = {
    default_branch: parent.default_branch, push: true, fork: args[2],
    branches: { ...parent.branches }, unservedFor: state.forkUnservedFor ?? 0,
  }
  done('')
}

const jq = args.indexOf('--jq')
const path = args[1]
const post = args.includes('POST')
const body = post || path === 'graphql' ? JSON.parse(input) : undefined

if (path === 'user' && state.userFault) fail(state.userFault, 'Bad answer')
if (path === 'user') done({ login: state.login })
if (path === 'graphql') {
  const parent = `${body.variables.owner}/${body.variables.name}`
  const nodes = Object.entries(state.repos)
    .filter(([, r]) => r.fork === parent)
    .map(([name]) => ({ nameWithOwner: name, owner: { login: name.split('/')[0] } }))
  done({ data: { repository: { forks: { nodes } } } })
}
if (path.startsWith('users/')) {
  if (state.noSuchUser) fail(404, 'Not Found')
  done({ login: path.slice(6) })
}

const [, name, , rest = ''] = /^repos\/([^/]+\/[^/]+)(\/(.*))?$/.exec(path)
const repo = state.repos[name]
if (repo === undefined) fail(404, 'Not Found')
if (repo.unservedFor > 0) {
  repo.unservedFor--
  fail(state.unservedStatus ?? 404, 'Not served')
}
if (rest === '') done({ full_name: name, default_branch: repo.default_branch, permissions: { push: repo.push } })

let m
if ((m = /^git\/ref\/heads\/(.+)$/.exec(rest))) {
  const at = repo.branches[m[1]]
  if (at === undefined) fail(404, 'Not Found')
  done(jq === -1 ? { object: { sha: at } } : { sha: at })
}
if ((m = /^contents\/(.+)\?ref=(.+)$/.exec(rest))) {
  if (state.contentsFault) fail(502, 'Bad Gateway')
  const files = state.commits[m[2]]
  if (files[m[1]] !== undefined) done(files[m[1]])
  const inside = Object.keys(files).filter((f) => f.startsWith(`${m[1]}/`))
  if (inside.length === 0) fail(404, 'Not Found')
  done(inside.map((f) => ({ name: f.slice(m[1].length + 1) })))
}
if ((m = /^git\/matching-refs\/heads\/(.+)$/.exec(rest))) {
  done([Object.keys(repo.branches).filter((b) => b.startsWith(m[1])).map((b) => ({ ref: `refs/heads/${b}` }))])
}
if (rest.startsWith('compare/')) done(repo.compare ?? { ahead_by: 0, behind_by: 0 })
if (rest === 'merge-upstream') {
  if (state.mergeRefusal) fail(422, state.mergeRefusal)
  if (!state.mergeBringsNothing) repo.compare = { ahead_by: 0, behind_by: 0 }
  done({ merge_type: 'fast-forward' })
}
if (rest === 'git/blobs') {
  const id = sha(body)
  state.blobs[id] = body.content
  done({ sha: id })
}
if (rest === 'git/trees') {
  const files = { ...state.commits[body.base_tree] }
  for (const entry of body.tree) files[entry.path] = state.blobs[entry.sha]
  const id = sha(files)
  state.trees[id] = files
  done({ sha: id })
}
if (rest === 'git/commits') {
  const id = sha([body, 'commit'])
  state.commits[id] = state.trees[body.tree]
  state.parents[id] = body.parents
  done({ sha: id })
}
if (rest === 'git/refs') {
  const branch = body.ref.replace('refs/heads/', '')
  if (repo.branches[branch] !== undefined) fail(422, 'Reference already exists')
  repo.branches[branch] = body.sha
  done({})
}
if (rest === 'pulls') {
  if (state.pullRefusal) fail(422, state.pullRefusal)
  state.pulls.push({ repo: name, ...body })
  done({ number: 7, html_url: `https://github.com/${name}/pull/7` })
}
fail(500, `the fake gh does not know ${path}`)
