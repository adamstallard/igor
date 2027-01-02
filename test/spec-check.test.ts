import { execFile, execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { RoleError } from '../src/role.js'
import { findSpecCheck } from '../src/spec-check.js'
import { tempDir } from './tmp.js'

const TWO_PHASE = { name: 'frontend', workflow: 'two-phase' } as const

/** A directory holding the skill where `findSpecCheck` looks for it, and the script's path. */
function skillsDir(): { dir: string; script: string } {
  const dir = tempDir('igor-skills-')
  const script = join(dir, 'skills', 'spec-check', 'scripts', 'spec_check.py')
  mkdirSync(dirname(script), { recursive: true })
  writeFileSync(script, '')
  return { dir, script }
}

/** A directory for the PATH. It holds an `openspec` with this body, or is empty where none is given. */
function bin(body?: string): string {
  const dir = tempDir('igor-openspec-')
  if (body !== undefined) {
    writeFileSync(join(dir, 'openspec'), `#!/bin/sh\n${body}\n`)
    chmodSync(join(dir, 'openspec'), 0o755)
  }
  return dir
}

const prints = (version: string) => bin(`[ "$1" = --version ] && echo ${version}`)

const emptyHome = () => tempDir('igor-home-')

const refusal = async (found: Promise<unknown>): Promise<string> => {
  const error = await found.then(() => undefined, (e: unknown) => e)
  expect(error).toBeInstanceOf(RoleError)
  return (error as Error).message
}

describe('where the script is found', () => {
  it('is the directory IGOR_SKILLS_DIR names, before the person\'s own', async () => {
    const { dir, script } = skillsDir()
    const env = { PATH: prints('1.16.1'), IGOR_SKILLS_DIR: dir }
    expect(await findSpecCheck(TWO_PHASE, 'serve', env, emptyHome())).toBe(script)
    const own = emptyHome()
    mkdirSync(join(own, '.claude', 'skills', 'spec-check', 'scripts'), { recursive: true })
    writeFileSync(join(own, '.claude', 'skills', 'spec-check', 'scripts', 'spec_check.py'), '')
    expect(await findSpecCheck(TWO_PHASE, 'run', env, own)).toBe(script)
  })

  it('is absolute where IGOR_SKILLS_DIR is not, so it names nothing in a tree a worker wrote', async () => {
    const message = await refusal(
      findSpecCheck(TWO_PHASE, 'serve', { PATH: prints('1.16.1'), IGOR_SKILLS_DIR: 'my-skills' }, emptyHome()),
    )
    expect(message).toContain(resolve('my-skills/skills/spec-check/scripts/spec_check.py'))
  })

  it('is /opt/igor/skills where IGOR_SKILLS_DIR is unset or empty', async () => {
    for (const env of [{}, { IGOR_SKILLS_DIR: '' }]) {
      const message = await refusal(findSpecCheck(TWO_PHASE, 'serve', { ...env, PATH: bin() }, emptyHome()))
      expect(message).toContain('/opt/igor/skills/skills/spec-check/scripts/spec_check.py')
    }
  })
})

describe('which openspec will do', () => {
  const found = (path: string, timeoutMs?: number) =>
    findSpecCheck(TWO_PHASE, 'serve', { PATH: path, IGOR_SKILLS_DIR: skillsDir().dir }, emptyHome(), timeoutMs)

  it.each(['1.16.1', '1.16.10', '1.17.0', '2.0.0', '10.0.0'])('accepts %s', async (version) => {
    await expect(found(prints(version))).resolves.toMatch(/spec_check\.py$/)
  })

  it.each(['1.16.0', '1.9.9', '0.99.99'])('refuses %s, naming it and the version needed', async (version) => {
    const message = await refusal(found(prints(version)))
    expect(message).toContain(`openspec 1.16.1 or later: the one on the PATH is ${version}`)
    expect(message).not.toContain('spec-check skill')
  })

  it('refuses one that fails, prints no version or never ends', async () => {
    expect(await refusal(found(bin('echo 2.0.0; echo broken >&2; exit 3')))).toMatch(/failed:[^]*broken/)
    expect(await refusal(found(bin('echo hello')))).toContain('printed no version')
    expect(await refusal(found(`${bin('exec sleep 60')}:/bin:/usr/bin`, 200))).toContain('did not end within 0.2s')
  })

  it('does not take a copy that a repository holds, through a relative PATH entry', async () => {
    const copy = tempDir('igor-repo-')
    writeFileSync(join(copy, 'openspec'), '#!/bin/sh\necho 2.0.0\n')
    chmodSync(join(copy, 'openspec'), 0o755)
    const before = process.cwd()
    process.chdir(copy)
    try {
      expect(await refusal(found('.'))).toContain('openspec 1.16.1 or later')
    } finally {
      process.chdir(before)
    }
  })
})

/** Starts the real command for a role, with a `gh` that records whether anything called it. */
async function igor(command: 'run' | 'serve', workflow: string, path: string, home: string) {
  const lore = tempDir('igor-lore-')
  execFileSync('git', ['init', '-q', lore])
  execFileSync('git', ['-C', lore, 'remote', 'add', 'origin', 'https://github.com/o/lore.git'])
  writeFileSync(join(lore, 'igor.config.yaml'), 'destination: .\n')
  mkdirSync(join(lore, 'roles'))
  writeFileSync(join(lore, 'roles', 'frontend.yaml'), `allow: [pr]\nworkflow: ${workflow}\n`)
  const tools = tempDir('igor-gh-')
  const called = join(tools, 'called')
  writeFileSync(join(tools, 'gh'), `#!/bin/sh\ntouch '${called}'\nexit 1\n`)
  chmodSync(join(tools, 'gh'), 0o755)
  const args = ['--import', 'tsx', 'src/cli.ts', '-c', join(lore, 'igor.config.yaml'), command, 'frontend']
  return new Promise<{ code: unknown; stderr: string; calledGitHub: boolean }>((done) => {
    execFile(
      process.execPath,
      args,
      { env: { HOME: home, PATH: `${path}:${tools}:/usr/bin:/bin`, IGOR_SKILLS_DIR: join(home, 'none') } },
      (error, _stdout, stderr) => done({ code: error?.code ?? 0, stderr, calledGitHub: existsSync(called) }),
    )
  })
}

/** A home whose `~/.claude` holds the skill. */
function homeWithSkill(): string {
  const home = emptyHome()
  const scripts = join(home, '.claude', 'skills', 'spec-check', 'scripts')
  mkdirSync(scripts, { recursive: true })
  writeFileSync(join(scripts, 'spec_check.py'), '')
  return home
}

/** What a command that passes the startup check prints: it has no App to act as, and stops there. */
const PAST_THE_CHECK = /GITHUB_APP_ID/

describe('igor run and igor serve', () => {
  // @scenario two-phase-workflow: A person's own spec-check is enough for igor run
  it('lets a person\'s own skill do for run, and not for serve', async () => {
    const home = homeWithSkill()
    const script = join(home, '.claude', 'skills', 'spec-check', 'scripts', 'spec_check.py')
    const openspec = prints('2.0.0')
    const env = { PATH: openspec, IGOR_SKILLS_DIR: join(home, 'none') }
    expect(await findSpecCheck(TWO_PHASE, 'run', env, home)).toBe(script)
    expect((await igor('run', 'two-phase', openspec, home)).stderr).toMatch(PAST_THE_CHECK)

    const served = await igor('serve', 'two-phase', openspec, home)
    expect(served.stderr).toContain(join(home, 'none', 'skills', 'spec-check', 'scripts', 'spec_check.py'))
    expect(served.stderr).not.toMatch(PAST_THE_CHECK)
    expect(served.code).toBe(1)
  })

  // @scenario two-phase-workflow: A host without openspec refuses a two-phase role
  it.each(['run', 'serve'] as const)('%s refuses a host without openspec, before it calls GitHub', async (command) => {
    const refused = await igor(command, 'two-phase', bin(), homeWithSkill())
    expect(refused.stderr).toContain('openspec 1.16.1 or later: none is on the PATH')
    expect(refused.code).toBe(1)
    expect(refused.calledGitHub).toBe(false)
  })

  it('asks a one-phase role for neither', async () => {
    expect((await igor('serve', 'one-phase', bin(), emptyHome())).stderr).toMatch(PAST_THE_CHECK)
  })
})
