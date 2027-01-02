import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { tempDir } from './tmp.js'

const REPO = join(import.meta.dirname, '..')

/**
 * Runs a command of `igor` on a new lore checkout, and returns its output and exit status. The
 * checkout holds these seat files, and these roles beside `org` and `generalist`.
 */
const igor = (command: string[], seats: Record<string, string>, roles: string[] = [], env: Record<string, string> = {}) => {
  const dir = tempDir('igor-explain-')
  execFileSync('git', ['init', '-q', dir])
  execFileSync('git', ['-C', dir, 'remote', 'add', 'origin', 'https://github.com/o/lore.git'])
  // Stands in for a GitHub where the lore repository has no state branch, so that no command reaches github.com.
  const bin = tempDir('igor-explain-gh-')
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\ncase "$*" in 'api repos/o/lore '*) echo '{"name":"lore"}' ;; *) echo 'gh: Not Found (HTTP 404)' >&2; exit 1 ;; esac\n`)
  chmodSync(join(bin, 'gh'), 0o755)
  mkdirSync(join(dir, 'roles'))
  mkdirSync(join(dir, 'seats'))
  writeFileSync(join(dir, 'igor.config.yaml'), 'destination: .\n')
  for (const role of ['org', 'generalist', ...roles]) writeFileSync(join(dir, 'roles', `${role}.yaml`), 'allow: [comment]\n')
  for (const [name, text] of Object.entries(seats)) writeFileSync(join(dir, 'seats', name), text)
  return spawnSync(
    join(REPO, 'node_modules', '.bin', 'tsx'),
    [join(REPO, 'src', 'cli.ts'), '--config', join(dir, 'igor.config.yaml'), ...command],
    { encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env['PATH']}`, ...env } },
  )
}
const explain = (seats: Record<string, string>) => igor(['role', 'explain', 'generalist'], seats)
const CIPHER = Buffer.from('age-encryption.org/v1\n-> X25519 abc').toString('base64')
const LENT = `roles: [generalist]\nencrypted_token: ${CIPHER}\n`

describe('igor role explain', () => {
  it('shows a lent seat as not used, as igor serve does not draw on it', () => {
    const { stdout } = explain({ 'adam.yaml': 'roles: [generalist]\ntoken_env: IGOR_SEAT_ADAM\n', 'bob.yaml': LENT })
    expect(stdout).toMatch(/draws on: +adam +\[seats\/adam\.yaml\]/)
    expect(stdout).toMatch(/bob +\[seats\/bob\.yaml\] +not used: it is lent/)
  })

  it('refuses a role igor serve refuses, whose only seats are lent', () => {
    const { status, stderr } = explain({ 'bob.yaml': LENT })
    expect(status).toBe(1)
    expect(stderr).toContain('is served by no seat this igor serve can use: its seats are lent')
  })
})

describe('igor budget', () => {
  // @scenario seat-budget: A token pasted as a role is not printed
  it('hides a token pasted as a role, and says to revoke it', () => {
    const token = 'sk-ant-oat01-NOT-A-REAL-TOKEN'
    const { status, stdout, stderr } = igor(['budget'], { 'bob.yaml': `roles: [generalist, ${token}]\ntoken_env: IGOR_SEAT_BOB\n` })
    expect(status).toBe(0)
    expect(stdout).toMatch(/seats\/bob\.yaml.*If it is one, revoke it at Anthropic/)
    expect(`${stdout}${stderr}`).not.toContain(token)
  })
})

describe('igor run', () => {
  // @scenario seat-budget: A run spends its own token
  it('prints which token it spends, and as which seat, before it asks GitHub for anything', () => {
    const { stdout, stderr } = igor(['run', 'generalist'], {}, [], { IGOR_RUN_TOKEN: 'alice-token' })
    const seat = `_run-${createHash('sha256').update('alice-token').digest('hex')}`
    expect(stdout.split('\n')[0]).toBe(`igor run spends the token in IGOR_RUN_TOKEN, as seat "${seat}". It draws on no seat under seats/.`)
    expect(`${stdout}${stderr}`).not.toContain('alice-token')
  })
})

describe('a role file whose name holds a line break', () => {
  it('adds no line of its own to a list of roles', () => {
    const list = igor(['role', 'list'], {}, ['a\nadmin'])
    expect(list.stdout.split('\n')).toEqual(['a\\u000aadmin', 'generalist', 'org', ''])
    const missing = igor(['role', 'explain', 'missing'], {}, ['a\nadmin'])
    expect(missing.stderr).toContain('Roles here: a\\u000aadmin, generalist, org\n')
    const seats = { 'bob.yaml': 'roles: ["a\\nadmin"]\ntoken_env: IGOR_SEAT_BOB\n' }
    const explained = igor(['role', 'explain', 'a\nadmin'], seats, ['a\nadmin'])
    expect(explained.stdout).toContain('role: a\\u000aadmin\n')
    expect(explained.stdout).not.toMatch(/^admin/m)
  })
})
