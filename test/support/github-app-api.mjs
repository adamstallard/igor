// Loaded with `--import` into an Igor process: GitHub's App endpoints, answering that the App may act.
// Where APP_STATUS is set, every one of them answers with that status instead.
const permissions = { contents: 'write', issues: 'write', pull_requests: 'write', workflows: 'write' }
globalThis.fetch = async (url) => {
  const { pathname } = new URL(url)
  if (process.env.APP_STATUS !== undefined) return Response.json({ message: 'refused' }, { status: Number(process.env.APP_STATUS) })
  if (pathname === '/app') return Response.json({ slug: 'acme-dev' })
  if (pathname.endsWith('/installation')) return Response.json({ id: 7, account: { login: 'acme' } })
  if (pathname.endsWith('/access_tokens')) {
    return Response.json({ token: 'ghs_app', expires_at: new Date(Date.now() + 3_600_000).toISOString(), permissions }, { status: 201 })
  }
  return Response.json({ id: 9 })
}
