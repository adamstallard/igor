import { describe, expect, it } from 'vitest'
import { ConfigError, resolveConfig } from '../src/config.js'
import { tempDir } from './tmp.js'

const somewhere = () => tempDir('igor-config-')

describe('the config file refuses a key nobody reads', () => {
  it('names the offending key and the ones it accepts', () => {
    expect(() => resolveConfig({ destination: '.', reviewer: ['alice'] }, somewhere())).toThrow(
      /config names "reviewer", which is not a config key: destination, reviewers, experts, publicStore, budget/,
    )
  })

  it('reports a misspelt destination as the typo rather than as an absence', () => {
    // "destination is required" over a file whose second line is `destinaton: .` sends somebody
    // looking for the key they can see, so the spelling is checked before the requirement.
    expect(() => resolveConfig({ destinaton: '.' }, somewhere())).toThrow(/names "destinaton"/)
  })

  it('takes every key it documents', () => {
    const config = resolveConfig(
      {
        destination: '.',
        reviewers: ['alice'],
        experts: ['alice'],
        publicStore: true,
        budget: { seats: [{ id: 'adam', owner: 'alice', reserve: 0.5 }] },
      },
      somewhere(),
    )
    expect(config.budget.seats.map((s) => s.id)).toEqual(['adam'])
    expect(config.publicStore).toBe(true)
  })
})

describe('publicSources', () => {
  const withSources = (publicSources: unknown) => resolveConfig({ destination: '.', publicSources }, somewhere())

  it('takes sources on hosts Igor cannot ask, and is absent when the file leaves it out', () => {
    expect(withSources(['jira:ACME', 'gitlab-internal:acme/web']).publicSources).toEqual([
      'jira:ACME',
      'gitlab-internal:acme/web',
    ])
    expect(resolveConfig({ destination: '.' }, somewhere())).not.toHaveProperty('publicSources')
  })

  // @scenario lore-review: A GitHub repository cannot be declared public
  it('refuses a GitHub repository, naming the setting and the entry', () => {
    const load = () => withSources(['jira:ACME', 'github:acme/web'])
    expect(load).toThrow(ConfigError)
    expect(load).toThrow(/publicSources.*github:acme\/web/)
    // Telling the operator to name one repository would be no help: that is refused here too.
    expect(() => withSources(['github:acme'])).toThrow(/cannot be declared public/)
  })

  // @scenario lore-review: A declared value with no host
  // And values that have a host but are malformed in another way.
  it.each(['ACME', 'https://jira.example.com/ACME', 'Jira:ACME', 'jira:', 'github:acme'])(
    'refuses %j, which could match no source',
    (value) => {
      const load = () => withSources([value])
      expect(load).toThrow(ConfigError)
      expect(load).toThrow('publicSources')
      expect(load).toThrow(value)
    },
  )

  it('refuses a list that holds itself', () => {
    const itself: unknown[] = []
    itself.push(itself)
    expect(() => withSources(itself)).toThrow(ConfigError)
  })

  it.each([null, 'jira:ACME', { jira: 'ACME' }, [7], [null], [{ jira: 'ACME' }]])('refuses %j', (value) => {
    expect(() => withSources(value)).toThrow(/^publicSources/)
  })
})
