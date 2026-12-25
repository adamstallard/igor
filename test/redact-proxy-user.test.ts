import { describe, expect, it } from 'vitest'
import { redact, rememberUrlCredentials } from '../src/redact.js'

describe("a proxy URL's user name with no password is registered with its host", () => {
  // @scenario task-execution: A proxy's user name is redacted with its host
  it('a token used as the user name is redacted where it is quoted with its host', () => {
    const env = { HTTPS_PROXY: 'http://x7Kp2mQ9vL@proxy-a.corp:3128' }
    expect(redact('auth for x7Kp2mQ9vL@proxy-a.corp failed', env)).toBe('auth for [redacted] failed')
    expect(redact('CONNECT via x7Kp2mQ9vL@proxy-a.corp:3128', env)).toBe('CONNECT via [redacted]:3128')
    expect(redact('via http://x7Kp2mQ9vL@proxy-a.corp:3128/', env)).toBe('via [redacted]/')
  })

  it('the bare user name is not redacted, however much it looks like a token', () => {
    rememberUrlCredentials('http://eIdzgfAshpjKnBZECmsq@proxy-b.corp:3128')
    expect(redact('x eIdzgfAshpjKnBZECmsq y', {})).toBe('x eIdzgfAshpjKnBZECmsq y')
  })

  // @scenario task-execution: A proxy's user name is not redacted on its own
  it("a login is never redacted from an item id, whatever its shape", () => {
    for (const login of ['JaneDoeContractor2024', 'team-infra-k8s-runners']) {
      const id = `github:${login}/igor#3`
      expect(redact(id, { HTTPS_PROXY: `http://${login}@proxy-c.corp:3128` })).toBe(id)
    }
  })

  // @scenario task-execution: A proxy's user name is redacted in each spelling
  it('the user name is matched as written, percent-decoded and percent-encoded', () => {
    const env = { HTTPS_PROXY: 'http://CORP%5Cjane.doe@proxy-d.corp:3128' }
    expect(redact('as CORP%5Cjane.doe@proxy-d.corp', env)).toBe('as [redacted]')
    expect(redact('as CORP\\jane.doe@proxy-d.corp', env)).toBe('as [redacted]')
    const raw = { HTTPS_PROXY: 'http://CORP\\svc.build@proxy-d.corp:3128' }
    expect(redact('as CORP%5Csvc.build@proxy-d.corp', raw)).toBe('as [redacted]')
  })

  it('an IPv6 host is taken whole, with its brackets', () => {
    rememberUrlCredentials('http://w9RtQ2zLp@[2001:db8::1]:3128')
    expect(redact('as w9RtQ2zLp@[2001:db8::1] refused', {})).toBe('as [redacted] refused')
  })

  it('a URL naming no host registers nothing', () => {
    rememberUrlCredentials('http://k4VnB8sXq2@')
    expect(redact('x k4VnB8sXq2 y k4VnB8sXq2@', {})).toBe('x k4VnB8sXq2 y k4VnB8sXq2@')
  })
})

describe("a proxy URL's password shorter than 8 characters", () => {
  // @scenario task-execution: A proxy password shorter than 8 characters is not matched alone
  it('is not matched apart from its user name', () => {
    const env = { HTTPS_PROXY: 'http://proxyuser:abc1234@proxy-f.corp:3128' }
    expect(redact('password abc1234 rejected', env)).toBe('password abc1234 rejected')
    expect(redact('auth proxyuser:abc1234 rejected', env)).toBe('auth [redacted] rejected')
  })
})

describe("a proxy URL's user name with an empty password", () => {
  // @scenario task-execution: A proxy's user name with an empty password is redacted with its host
  // @scenario task-execution: A proxy's user name with an empty password is redacted with its colon
  // `name@host` and `name:@host` are redacted. `name:` with no host after it is not.
  it('is registered with its host, as a user name with no password is', () => {
    const env = { HTTPS_PROXY: 'http://eIdzgfAshpjKnBZECmtr:@proxy-e.corp:3128' }
    expect(redact('as eIdzgfAshpjKnBZECmtr@proxy-e.corp', env)).toBe('as [redacted]')
    expect(redact('as eIdzgfAshpjKnBZECmtr:@proxy-e.corp', env)).toBe('as [redacted]')
    expect(redact('@eIdzgfAshpjKnBZECmtr: approved', env)).toBe('@eIdzgfAshpjKnBZECmtr: approved')
  })
})
