import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RawIssue } from '../src/github-adapter.js'

/** How many nodes each page of the search holds, in order, and whether GitHub offers another page after the last. */
const pages = vi.hoisted(() => ({ sizes: [] as number[], more: false, at: 0 }))
vi.mock('../src/gh.js', async (actual) => ({
  ...(await actual<typeof import('../src/gh.js')>()),
  ghGraphql: async () => {
    const size = pages.sizes[Math.min(pages.at, pages.sizes.length - 1)]!
    pages.at += 1
    // A pull request arrives as an empty node, and still counts toward GitHub's limit.
    const nodes = Array.from({ length: size }, () => ({}) as RawIssue)
    return { search: { nodes, pageInfo: { hasNextPage: pages.more || pages.at < pages.sizes.length, endCursor: 'c' } } }
  },
}))

const { GitHubTracker } = await import('../src/github-adapter.js')

async function cutOff(): Promise<boolean> {
  let cut = false
  await new GitHubTracker().search({ tracker: 'github', repo: 'o/r', query: 'is:issue' }, () => {
    cut = true
  })
  return cut
}

describe("a search that reaches GitHub's limit of 1000 results", () => {
  beforeEach(() => {
    pages.at = 0
    pages.more = false
  })

  it('says more may match, though GitHub offers no next page', async () => {
    pages.sizes = Array.from({ length: 40 }, () => 25)
    expect(await cutOff()).toBe(true)
  })

  it('says the result is complete one short of it', async () => {
    pages.sizes = [...Array.from({ length: 39 }, () => 25), 24]
    expect(await cutOff()).toBe(false)
  })

  it('says more may match where it stopped asking before the pages ran out', async () => {
    pages.sizes = [1]
    pages.more = true
    expect(await cutOff()).toBe(true)
  })
})
