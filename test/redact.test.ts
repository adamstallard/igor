import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveToken } from '../src/budget.js'
import { redact, rememberKey, rememberSecret, stringifyRedacted } from '../src/redact.js'
import { githubToken } from './tokens.js'

// Every token here is built at run time, so no token-shaped literal sits in the source for a
// scanner to flag.
// 22 characters (`11ABCDEFG0` twice, then `xy`), `_`, and 59 more: 82 after the prefix, the
// length FINE_GRAINED matches, in the two parts a real fine-grained token has.
const fineGrained = () => `github_pat_${'11ABCDEFG0'.repeat(2)}xy_${'Zq9Wv8Ut7S'.repeat(6).slice(0, 59)}`
const anthropic = (kind = 'api03') => `sk-ant-${kind}-${'Zq9_x-Y8'.repeat(6)}`

describe('credential redaction strips a GitHub token whose checksum is right', () => {
  for (const prefix of ['ghp_', 'gho_', 'ghu_', 'ghs_', 'ghr_']) {
    // @scenario task-execution: A GitHub token with a right checksum is redacted
    it(`a ${prefix} token`, () => {
      expect(redact(`auth failed for ${githubToken(prefix)}, retrying`, {})).toBe('auth failed for [redacted], retrying')
    })
  }

  // @scenario task-execution: A token-shaped string with a wrong checksum is left alone
  it('not a token-shaped string whose checksum is wrong', () => {
    const fake = `ghp_${'A1b2C3d4E5'.repeat(4).slice(0, 36)}`
    expect(redact(`fixture ${fake} here`, {})).toBe(`fixture ${fake} here`)
  })

  // @scenario task-execution: A token run on into more letters or digits is left alone
  it('not a token run on into more letters or digits', () => {
    const longer = `${githubToken('ghp_')}x`
    expect(redact(longer, {})).toBe(longer)
  })

  // @scenario task-execution: A token straight after a JSON escape or a percent-encoded character is redacted
  it('after a JSON-escaped line break and after a percent-encoded character', () => {
    const token = githubToken('ghs_')
    expect(redact(`"log":"CI\\n${token} leaked"`, {})).toBe('"log":"CI\\n[redacted] leaked"')
    expect(redact(`https%3A%2F%2Fx%3A${token}%40github.com`, {})).toBe('https%3A%2F%2Fx%3A[redacted]%40github.com')
  })

  it('not inside a word, as `highs_` holds `ghs_`', () => {
    const text = 'github:acme/highs_and_lows#7 const laughs_count = weighs_more'
    expect(redact(text, {})).toBe(text)
  })

  // @scenario task-execution: A token straight after a letter is left alone
  it('not a real token straight after a letter', () => {
    const text = `high${githubToken('ghs_')}`
    expect(redact(text, {})).toBe(text)
  })
})

describe('credential redaction strips a fine-grained GitHub token of its full length', () => {
  // @scenario task-execution: A fine-grained GitHub token is redacted
  it('github_pat_ and 82 characters', () => {
    expect(redact(`token ${fineGrained()} expired`, {})).toBe('token [redacted] expired')
  })

  it('not a shorter one', () => {
    const short = `github_pat_${'11ABCDEFG0'.repeat(3)}`
    expect(redact(short, {})).toBe(short)
  })

  // @scenario task-execution: A fine-grained token run on into `_` is left alone
  it('not one run on into `_`', () => {
    const longer = `${fineGrained()}_`
    expect(redact(longer, {})).toBe(longer)
  })
})

describe('credential redaction strips an Anthropic key with its type and version', () => {
  for (const kind of ['api03', 'oat01', 'admin01']) {
    // @scenario task-execution: An Anthropic key with its type and version is redacted
    it(`sk-ant-${kind}-`, () => {
      expect(redact(`key ${anthropic(kind)} rejected`, {})).toBe('key [redacted] rejected')
    })
  }

  // @scenario task-execution: An Anthropic prefix with no version, or too short a body, is left alone
  it('not one with no version, or under 40 characters', () => {
    const text = `sk-ant-${'Zq9WxVY8'.repeat(6)} and sk-ant-api03-short`
    expect(redact(text, {})).toBe(text)
  })

  it('leaves a bare prefix, as text naming the prefixes has', () => {
    const text = 'GitHub tokens begin `ghp_` or `github_pat_`, Anthropic keys `sk-ant-`'
    expect(redact(text, {})).toBe(text)
  })
})

describe('credential redaction strips a registered secret by value', () => {
  afterEach(() => {
    delete process.env['IGOR_TEST_DEPLOY_KEY']
    delete process.env['IGOR_TEST_PRIVATE_KEY_FILE']
    delete process.env['IGOR_TEST_SECRET_PATH']
    delete process.env['IGOR_TEST_KEY_FILE_COPY']
  })

  // @scenario task-execution: A seat token is redacted by its value
  it("a seat's token once read, whatever its variable's name", async () => {
    const token = 'seatvalue-0123456789abcdef'
    await resolveToken({ tokenEnv: 'SEAT_A' }, { SEAT_A: token })
    expect(redact(`env printed CLAUDE_CODE_OAUTH_TOKEN=${token}`, {})).toBe('env printed CLAUDE_CODE_OAUTH_TOKEN=[redacted]')
  })

  // @scenario task-execution: A removed seat's token is still redacted
  it("a removed seat's token, however long ago it was read", async () => {
    vi.useFakeTimers()
    try {
      await resolveToken({ tokenEnv: 'SEAT_REMOVED' }, { SEAT_REMOVED: 'removedseat-0123456789' })
      vi.setSystemTime(Date.now() + 365 * 24 * 60 * 60_000)
      // SEAT_REMOVED is now in neither the configuration nor the environment. Only SEAT_KEPT is.
      const env = { SEAT_KEPT: 'keptseat-0123456789' }
      await resolveToken({ tokenEnv: 'SEAT_KEPT' }, env)
      expect(redact('printed removedseat-0123456789', env)).toBe('printed [redacted]')
    } finally {
      vi.useRealTimers()
    }
  })

  // @scenario task-execution: A registered secret is redacted JSON-escaped and URL-encoded
  it('as written, JSON-escaped and URL-encoded', () => {
    const secret = 'pa"ss\\w/rd 42&x'
    rememberSecret(secret)
    expect(redact(`raw ${secret}`, {})).toBe('raw [redacted]')
    expect(redact(JSON.stringify({ said: `got ${secret}` }), {})).toBe('{"said":"got [redacted]"}')
    expect(redact(`https://h/?p=${encodeURIComponent(secret)}`, {})).toBe('https://h/?p=[redacted]')
  })

  // @scenario task-execution: A credential-named variable's value is redacted
  it('the value of a variable whose name holds a credential word', () => {
    process.env['IGOR_TEST_DEPLOY_KEY'] = 'opensesame42'
    expect(redact('used opensesame42 to deploy')).toBe('used [redacted] to deploy')
  })

  it('not a value shorter than 8 characters', () => {
    process.env['IGOR_TEST_DEPLOY_KEY'] = 'abc'
    expect(redact('abc is fine')).toBe('abc is fine')
  })

  it('a variable value of exactly 8 characters, and not one of 7', () => {
    expect(redact('x abcdefgh y', { IGOR_TEST_TOKEN: 'abcdefgh' })).toBe('x [redacted] y')
    expect(redact('x abcdefg y', { IGOR_TEST_TOKEN: 'abcdefg' })).toBe('x abcdefg y')
  })

  it('nothing for a credential-named variable with no value', () => {
    expect(redact('value is undefined', { IGOR_TEST_TOKEN: undefined })).toBe('value is undefined')
  })

  // @scenario task-execution: A credential-named variable ending in `_FILE` or `_PATH` is not matched
  it('not the value of a credential-named variable whose name ends in _FILE or _PATH', () => {
    process.env['IGOR_TEST_PRIVATE_KEY_FILE'] = '/etc/igor/app-key.pem'
    process.env['IGOR_TEST_SECRET_PATH'] = '/run/secrets/deploy'
    const text = 'cannot read /etc/igor/app-key.pem or /run/secrets/deploy'
    expect(redact(text)).toBe(text)
  })

  // @scenario task-execution: CREDENTIALS_DIRECTORY is not matched
  it('not the value of CREDENTIALS_DIRECTORY, which systemd sets to a path', () => {
    const env = { CREDENTIALS_DIRECTORY: '/run/credentials/igor.service' }
    const text = 'cannot read /run/credentials/igor.service/igor-seat-example'
    expect(redact(text, env)).toBe(text)
  })

  it('the value of a credential-named variable that holds _FILE or _PATH before its end', () => {
    process.env['IGOR_TEST_KEY_FILE_COPY'] = 'opensesame42'
    expect(redact('used opensesame42 to deploy')).toBe('used [redacted] to deploy')
  })

  // @scenario task-execution: A variable with no credential word in capitals is not matched
  it('not the value of a variable whose name holds no credential word in capitals', () => {
    const env = { DATABASE_URL: 'postgres://db.corp/lore', npm_config__authToken: 'opensesame43' }
    const text = 'used opensesame43 on postgres://db.corp/lore'
    expect(redact(text, env)).toBe(text)
  })

  // @scenario task-execution: A short seat token is not matched by value
  it('a seat token of 8 characters, and not one of 4', async () => {
    await resolveToken({ tokenEnv: 'SEAT_B' }, { SEAT_B: 'eightchr' })
    await resolveToken({ tokenEnv: 'SEAT_C' }, { SEAT_C: 'igor' })
    expect(redact('printed eightchr here', {})).toBe('printed [redacted] here')
    expect(redact('github:adamstallard/igor#12', {})).toBe('github:adamstallard/igor#12')
  })

  // @scenario task-execution: A registered secret is no longer matched by value once it expires
  it('until it expires, where it was registered with an expiry', () => {
    rememberSecret('expired-secret-value', Date.now() - 1)
    rememberSecret('live-secret-value-1', Date.now() + 60_000)
    expect(redact('expired-secret-value live-secret-value-1', {})).toBe('expired-secret-value [redacted]')
    // A token that has expired is still matched by its shape.
    const token = githubToken('ghs_')
    rememberSecret(token, Date.now() - 1)
    expect(redact(token, {})).toBe('[redacted]')
  })

  // @scenario task-execution: A registered secret is no longer matched by value once it expires
  it('up to the millisecond of its expiry, and not at it', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(1_000)
      rememberSecret('boundary-secret-value', 2_000)
      expect(redact('saw boundary-secret-value', {})).toBe('saw [redacted]')
      vi.setSystemTime(2_000)
      expect(redact('saw boundary-secret-value', {})).toBe('saw boundary-secret-value')
    } finally {
      vi.useRealTimers()
    }
  })

  // @scenario task-execution: A proxy URL under another variable name is redacted
  // The other names are those in the loop: HTTP_PROXY, ALL_PROXY and the three in lower case.
  // @scenario task-execution: A proxy's password is redacted
  it("a proxy URL in the Igor's environment, with no worker's environment built", () => {
    // Each variable gets its own password. A registered value stays registered, so with one
    // shared password this test would pass even if the code read only the first variable.
    for (const name of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) {
      const password = `pr0xy-pass-${name}`
      const url = `http://proxyuser:${password}@proxy-start.corp:3128`
      const error = `fatal: unable to access 'https://github.com/o/r.git/': CONNECT tunnel failed via ${url}`
      expect(redact(error, { [name]: url })).toBe(
        "fatal: unable to access 'https://github.com/o/r.git/': CONNECT tunnel failed via [redacted]",
      )
      // The password on its own too, which a tool can quote without the rest of the URL.
      expect(redact(`proxy refused ${password}`, { [name]: url })).toBe('proxy refused [redacted]')
    }
  })

  // @scenario task-execution: A percent-encoded proxy password is redacted where text holds it decoded
  it("a proxy's percent-encoded password, where text holds it decoded", () => {
    const env = { HTTPS_PROXY: 'http://user:Pa%2Fssw0rd-dec4@proxy-decoded.corp:3128' }
    expect(redact('proxy refused Pa/ssw0rd-dec4', env)).toBe('proxy refused [redacted]')
  })

  // @scenario task-execution: NO_PROXY registers nothing
  it('not a value of NO_PROXY, which lists the hosts reached without a proxy', () => {
    for (const name of ['NO_PROXY', 'no_proxy']) {
      const text = `see http://svc:unread-pass-${name}@proxy-none.corp:3128 and unread-pass-${name}`
      expect(redact(text, { [name]: `http://svc:unread-pass-${name}@proxy-none.corp:3128` })).toBe(text)
    }
  })

  // @scenario task-execution: A proxy value git refuses as malformed is redacted whole
  it('a proxy value git and curl refuse as malformed, which they quote whole', () => {
    for (const value of [
      'http://svc:Pa/ssw0rd-9x@proxy-bad.corp:3128',
      'http://svc:Pa#ssw0rd-9y@proxy-bad.corp:3128',
      '"http://svc:Quoted-pw-77@proxy-bad.corp:3128"',
      ' http://svc:Spaced-pw-77@proxy-bad.corp:3128',
      'http://svc:Pa/ssw0rd-9z@proxy-bad.corp:3128@',
      'http://svc:Pa/ssw0rd-9w@',
      'svc:Pa#ssw0rd-9v@',
      'http//svc/Pa55word-9u@',
    ]) {
      expect(redact(`fatal: Invalid proxy URL '${value}': unsupported`, { HTTPS_PROXY: value })).toBe(
        "fatal: Invalid proxy URL '[redacted]': unsupported",
      )
    }
  })

  // @scenario task-execution: A malformed proxy value that ends in a carriage return is redacted
  it('a malformed proxy value with a control character, which git prints as `?`', () => {
    // A trailing carriage return, as an env file with CRLF line endings leaves on a value.
    const value = 'http://svc:Pa/ssw0rd-cr7@proxy-cr.corp:3128\r'
    const printed = "fatal: Invalid proxy URL 'http://svc:Pa/ssw0rd-cr7@proxy-cr.corp:3128?': only SOCKS proxies support paths"
    const redacted = "fatal: Invalid proxy URL '[redacted]': only SOCKS proxies support paths"
    expect(redact(printed, { HTTPS_PROXY: value })).toBe(redacted)
    // curl prints the carriage return as it is.
    expect(redact(printed.replace('3128?', '3128\r'), { HTTPS_PROXY: value })).toBe(redacted)
  })

  // @scenario task-execution: No piece of a proxy value that does not parse is redacted on its own
  // Where the value does not parse, only the whole value is redacted.
  it('not a piece cut from a proxy value that does not parse', () => {
    // One slash after the scheme: curl takes it as a proxy, git refuses it.
    const env = { HTTPS_PROXY: 'http:/JaneDoeContractor2024@proxy-typo.corp:3128' }
    const text = 'see https://github.com/JaneDoeContractor2024/igor/pull/3 and https://JaneDoeContractor2024.github.io/x'
    expect(redact(text, env)).toBe(text)
    expect(redact(`Invalid proxy URL '${env.HTTPS_PROXY}'`, env)).toBe("Invalid proxy URL '[redacted]'")
  })

  // @scenario task-execution: A bare name that ends at its `@` is not registered
  // A proxy variable whose whole value is `name@` registers nothing.
  it('not a proxy value that ends at its `@`, or holds none', () => {
    const mail = 'ask JaneDoeContractor2024@users.noreply.github.com'
    expect(redact(mail, { HTTPS_PROXY: 'JaneDoeContractor2024@' })).toBe(mail)
    const plain = 'via http://proxy-plain.corp:3128'
    expect(redact(plain, { HTTPS_PROXY: 'http://proxy-plain.corp:3128' })).toBe(plain)
  })

  // @scenario task-execution: A proxy's user name is not redacted on its own
  // @scenario task-execution: A proxy's user name with an empty password is redacted with its colon
  // `name:@host` is redacted. `name:` with no host after it is not.
  it("not a proxy's user name on its own, where the variable gives it an empty password", () => {
    const env = { HTTPS_PROXY: 'http://build-agent.proxy-env01:@proxy-env.corp:3128' }
    const text = '@build-agent.proxy-env01: approved, see github:build-agent.proxy-env01/igor#3'
    expect(redact(text, env)).toBe(text)
    expect(redact('via build-agent.proxy-env01:@proxy-env.corp', env)).toBe('via [redacted]')
    const bare = { HTTPS_PROXY: 'http://JaneRoeContractor2025@proxy-env.corp:3128' }
    const id = 'github:JaneRoeContractor2025/igor#3'
    expect(redact(id, bare)).toBe(id)
  })

  // @scenario task-execution: The longer of two registered secrets is replaced whole
  it('a longer value whole, where it holds a shorter one', () => {
    rememberSecret('inner-secret')
    rememberSecret('outer-inner-secret-x')
    expect(redact('saw outer-inner-secret-x', {})).toBe('saw [redacted]')
  })
})

describe('credential redaction strips a registered private key, whole or by the line', () => {
  const lines = ['MIIEowIBAAKCAQEAu1SU1LfVLPHCozMxH2Mo4lgOEePzNm0tRgeLezV9ffvaRaB1', 'Zq9Wv8Ut7SrQpOnMlKjIhGfEdCbA0123456789abcdefghijklmnopqrstuvwxyz']
  const pem = `-----BEGIN RSA PRIVATE KEY-----\n${lines.join('\n')}\n-----END RSA PRIVATE KEY-----\n`
  rememberKey(pem)

  // @scenario task-execution: The App's whole private key is redacted
  it('the whole key, as written and JSON-escaped', () => {
    expect(redact(`key:\n${pem}done`, {})).toBe('key:\n[redacted]done')
    expect(redact(JSON.stringify({ private_key: pem }), {})).toBe('{"private_key":"[redacted]"}')
  })

  // @scenario task-execution: A line of the App's private key is redacted
  it('a line of it, whatever prefix a quote puts before it', () => {
    const quoted = `-${lines[0]}\n     2\t${lines[1]}\n# "${lines[0]}\\n" +`
    expect(redact(quoted, {})).toBe('-[redacted]\n     2\t[redacted]\n# "[redacted]\\n" +')
  })

  it('not its BEGIN and END lines, which are not secret', () => {
    const text = 'the check looks for -----BEGIN RSA PRIVATE KEY----- headers'
    expect(redact(text, {})).toBe(text)
  })
})

describe('stringifyRedacted', () => {
  it('redacts every string in a document, keys included, and keeps the rest', () => {
    const token = githubToken('ghp_')
    expect(JSON.parse(stringifyRedacted({ [token]: [1, true, null, { why: `bad ${token}` }] }, undefined, {}))).toEqual({
      '[redacted]': [1, true, null, { why: 'bad [redacted]' }],
    })
  })
})

describe('credential redaction takes little time on text shaped like many near-tokens', () => {
  for (const [name, unit] of [
    ['sk-ant-', 'sk-ant-api03-'],
    ['ghp_', 'ghp_'],
    ['github_pat_', 'github_pat_'],
  ] as const) {
    it(`64 KiB of ${name} runs`, () => {
      const text = unit.repeat(Math.ceil(65536 / unit.length))
      const started = performance.now()
      redact(text, {})
      expect(performance.now() - started).toBeLessThan(200)
    })
  }
})
