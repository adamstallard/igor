import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Artifact, Candidate, Comment, Tracker } from '../src/adapter.js'
import { CONDITION_DEFAULTS, conditionsFrom } from '../src/conditions.js'
import { redact, stringifyRedacted } from '../src/redact.js'
import type { Role } from '../src/role.js'
import type { SpendRecord } from '../src/budget.js'
import { stubGuard } from './support/guard.js'

/** A pull request's body, and every request that changed it. */
let body = ''
const sent: string[] = []
vi.mock('../src/gh.js', async (a) => ({
  ...(await a<object>()),
  gh: async (args: readonly string[], input?: string) => {
    if (args.includes('PATCH')) sent.push((JSON.parse(input!) as { body: string }).body)
    return { body }
  },
}))

const { GitHubCodeHost } = await import('../src/github-adapter.js')
const { clearCured, lookAt, openConditions, withNames } = await import('../src/guard.js')
const { letGo } = await import('../src/loop.js')

/**
 * A credential-named variable can hold a value that is no secret, such as part of a repository's or
 * a role's name. What the Igor wrote or posted with that value in it holds `[redacted]` instead.
 */
const VARIABLE = 'IGOR_TEST_VISIBILITY_TOKEN'
const NAME = 'payrollweb'
beforeEach(() => {
  process.env[VARIABLE] = NAME
  sent.length = 0
})
afterEach(() => {
  delete process.env[VARIABLE]
})

describe('a visibility condition whose key was redacted when it was written', () => {
  const repo = `Acme/${NAME}`

  /** A guard whose log redacts each row, as `appendRecord` does. */
  function logged(seen: Record<string, 'private' | 'public'>) {
    const guard = stubGuard(seen, { role: NAME })
    guard.append = async (row) => {
      guard.rows.push(JSON.parse(stringifyRedacted({ at: new Date().toISOString(), ...row })) as SpendRecord)
    }
    guard.conditions = async () => conditionsFrom(guard.rows, CONDITION_DEFAULTS, Date.now())
    return guard
  }
  /** Opens the condition, then clears what is cured, knowing the names in `named`, with the repository answering 404. */
  async function afterNotFound(named: readonly string[]) {
    const guard = logged({ [repo]: 'private' })
    await openConditions(guard, await lookAt(guard, [repo]), [{ repo }], [])
    const gone = Object.assign(new Error('Not Found (HTTP 404)'), { status: 404 })
    guard.read = async (name) => {
      if (name !== guard.store) throw gone
      return 'public'
    }
    const open = withNames(await guard.conditions(), named)
    await clearCured(guard, await lookAt(guard, open.map((c) => c.scope.name)), open)
    return guard.conditions()
  }

  it('is cleared once its repository is gone, by the role that opened it', async () => {
    expect(await afterNotFound([repo])).toEqual([])
  })

  it('stays open where the 404 is the answer for the redacted name', async () => {
    expect(await afterNotFound([])).toHaveLength(1)
  })
})

describe('the lines taken out of a pull request body', () => {
  const artifact = { ref: '#9', url: 'https://github.com/o/r/pull/9' } as Artifact

  it('are found where the text in them was redacted when the body was posted', async () => {
    const path = `transcripts/github/acme/${NAME}/12.md`
    body = redact(`Closes #12\n\nDid it.\n\n_Full transcript: \`${path}\`._`)
    await new GitHubCodeHost().dropLines('o/r', artifact, path)
    expect(sent).toEqual(['Closes #12\n\nDid it.'])
  })

  // @scenario task-execution: A token in a pull request is not sent
  it('leave a body that is redacted again before it is sent', async () => {
    body = `Somebody added ${NAME} here.\n\nsee the transcript`
    await new GitHubCodeHost().dropLines('o/r', artifact, 'the transcript')
    expect(sent).toEqual(['Somebody added [redacted] here.'])
  })
})

describe('a label this Igor could not remove', () => {
  // @scenario visibility-guard: The label could not be removed
  it('is spoken of once, where the role name in the comment was redacted', async () => {
    const ME = 'igor-web[bot]'
    const role = { name: NAME, cooldownMinutes: 60 } as unknown as Role
    const item = { id: 'github:o/r#1', repo: 'o/r', native: '1', holders: [`igor:${NAME}`] } as unknown as Candidate
    const comments: Comment[] = []
    const tracker = {
      holderSetBy: async () => ({ self: false, by: 'adam', at: new Date(Date.now() - 60_000).toISOString() }),
      commentsSince: async () => comments,
      report: async (_c: Candidate, said: string) => {
        comments.push({ author: ME, at: new Date().toISOString(), body: redact(said), accounts: {} })
        return 'url'
      },
      release: async () => false,
    } as unknown as Tracker
    await letGo(tracker, item, role, ME)
    await letGo(tracker, item, role, ME)
    expect(comments).toHaveLength(2)
  })
})
