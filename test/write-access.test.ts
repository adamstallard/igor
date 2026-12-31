import { beforeEach, describe, expect, it, vi } from 'vitest'

class FakeGhError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}

const asked: string[] = []
let answer: () => unknown = () => null

vi.mock('../src/gh.js', () => ({
  GhError: FakeGhError,
  gh: async (args: readonly string[]) => {
    asked.push(args[1] ?? '')
    return answer()
  },
  ghPaginated: async () => [],
}))

const { mayWrite, readOnce } = await import('../src/github.js')

/** The endpoint's answer, whose `permission` string is what the read must not go by. */
const record = (permission: string, push: boolean) => ({
  permission, user: { login: 'dana', permissions: { admin: permission === 'admin', push, pull: true } },
})

describe('whether an account may write to a repository', () => {
  beforeEach(() => { asked.length = 0 })

  // @scenario surface-adapter: An admin has write access
  it('says yes for an admin, whose permission is not called "write"', async () => {
    answer = () => record('admin', true)
    expect(await mayWrite('o/r', 'dana')).toBe(true)
    expect(asked).toEqual(['repos/o/r/collaborators/dana/permission'])
  })

  // @scenario surface-adapter: An account that may not push has no write access
  it('goes by the push permission and not by the name of the role', async () => {
    answer = () => record('write', false)
    expect(await mayWrite('o/r', 'dana')).toBe(false)
  })

  // @scenario surface-adapter: An account that does not exist has no write access
  it('says no for a login that names no account', async () => {
    answer = () => { throw new FakeGhError('gh: ghost-1 is not a user (HTTP 404)', 404) }
    expect(await mayWrite('o/r', 'ghost-1')).toBe(false)
  })

  // @scenario surface-adapter: A failed read is reported as a failed read
  // `mayWrite` throws where the request fails, and where GitHub's answer has no `push` field. Only a
  // 404 saying that the login "is not a user" gives `false` instead, as the test above checks.
  it.each([
    ['a server error', () => { throw new FakeGhError('gh: HTTP 502', 502) }],
    ['a repository the token cannot see', () => { throw new FakeGhError('gh: Not Found (HTTP 404)', 404) }],
    ['a refusal', () => { throw new FakeGhError('gh: Resource not accessible by integration (HTTP 403)', 403) }],
    ['an answer without the permission', () => ({ permission: 'write', user: null })],
    ['an empty answer', () => null],
  ])('throws on %s, rather than saying no', async (_name, answers) => {
    answer = answers
    await expect(mayWrite('o/r', 'dana')).rejects.toThrow()
  })

  // @scenario directed-interaction: Organization membership is not authority
  // What GitHub's API returns for an account's permission has no field for membership, so `mayWrite`
  // gives `false` for a member who can only read, as it does for anybody else who can only read.
  it('says no for an organization member who can only read the repository', async () => {
    answer = () => record('read', false)
    expect(await mayWrite('o/r', 'dana')).toBe(false)
  })
})

describe('reading each account once', () => {
  it('asks once for each account and repository, whatever the case of the login', async () => {
    const reads: string[] = []
    const read = readOnce(async (repo, login) => { reads.push(`${repo} ${login}`); return login === 'dana' })
    expect(await Promise.all([read('o/r', 'dana'), read('o/r', 'Dana'), read('o/r', 'eli'), read('o/s', 'dana')]))
      .toEqual([true, true, false, true])
    expect(reads).toEqual(['o/r dana', 'o/r eli', 'o/s dana'])
  })

  it('keeps a failure as a failure', async () => {
    let reads = 0
    const read = readOnce(async () => { reads += 1; throw new Error('502') })
    await expect(read('o/r', 'dana')).rejects.toThrow('502')
    await expect(read('o/r', 'dana')).rejects.toThrow('502')
    expect(reads).toBe(1)
  })
})
