import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { ALLOWED, refusedLicences } from '../scripts/check-licences.js'
import { igorRoot } from '../src/config.js'
import { INIT_TARGETS } from '../src/init.js'
import { tempDir } from './tmp.js'

const root = igorRoot()
const read = (name: string): string => readFileSync(join(root, name), 'utf8')
const pkg = JSON.parse(read('package.json')) as {
  name: string
  version: string
  license: string
  description: string
  bin: Record<string, string>
  files: string[]
}
const locked = (JSON.parse(read('package-lock.json')) as {
  packages: Record<string, { dev?: boolean; version?: string }>
}).packages

describe('the npm package', () => {
  it('is igor-agent, runs as igor, and is described by the README’s opening line', () => {
    expect(pkg.name).toBe('igor-agent')
    expect(pkg.bin).toEqual({ igor: './dist/cli.js' })
    const opening = read('README.md').split('\n\n')[1] as string
    expect(pkg.description).toBe(opening.replaceAll('\n', ' '))
  })

  it('is the version the lender guide runs, everywhere the guide runs it', () => {
    const named = [...read('docs/seats.md').matchAll(/\bigor-agent(@[\w.-]*\w)?/g)]
    expect(named.length).toBeGreaterThan(0)
    for (const [command] of named) expect(command).toBe(`igor-agent@${pkg.version}`)
  })

  it('runs from its tarball, which holds the locked dependencies and no TypeScript tooling', { timeout: 60_000 }, () => {
    // Packed from a copy, since packing deletes and rebuilds dist/, which someone may be running igor from.
    const source = tempDir('igor-pack-')
    for (const name of [
      ...pkg.files.filter((f) => f !== 'dist'),
      'src',
      'tsconfig.json',
      'package.json',
      'README.md',
      'LICENSE',
    ]) {
      cpSync(join(root, name), join(source, name), { recursive: true })
    }
    // Copied, not linked: npm leaves out most bundled dependencies of a linked node_modules.
    cpSync(realpathSync(join(root, 'node_modules')), join(source, 'node_modules'), {
      recursive: true,
      verbatimSymlinks: true,
    })
    const elsewhere = realpathSync(tempDir('igor-installed-'))
    execFileSync('npm', ['pack', '--silent', '--offline', '--pack-destination', elsewhere], {
      cwd: source,
      stdio: ['ignore', 'ignore', 'inherit'],
    })

    const installed = join(elsewhere, 'node_modules', pkg.name)
    mkdirSync(installed, { recursive: true })
    execFileSync('tar', [
      '-xzf',
      join(elsewhere, `${pkg.name}-${pkg.version}.tgz`),
      '-C',
      installed,
      '--strip-components=1',
    ])
    // npm resolves nothing for a bundled dependency, so npx runs the versions the release was
    // tested with. npm 12 ignores an npm-shrinkwrap.json inside a package.
    const shipped = Object.entries(locked).filter(([path, { dev }]) => path !== '' && dev !== true)
    expect(shipped.length).toBeGreaterThan(0)
    for (const [path, { version }] of shipped) {
      const manifest = JSON.parse(readFileSync(join(installed, path, 'package.json'), 'utf8'))
      expect(manifest.version, path).toBe(version)
    }
    expect(existsSync(join(installed, 'node_modules', 'typescript'))).toBe(false)

    const igor = (cwd: string, ...args: string[]): string =>
      execFileSync(process.execPath, [join(installed, pkg.bin['igor'] as string), ...args], {
        cwd,
        encoding: 'utf8',
      })
    expect(igor(elsewhere, '--help')).toContain('Usage: igor')

    // `init` reads every file outside dist/ that the package needs to run.
    const lore = tempDir('igor-packed-lore-')
    execFileSync('git', ['init', '-q', lore])
    expect(igor(lore, 'init').match(/^wrote /gm)).toHaveLength(INIT_TARGETS.length)
  })
})

describe('the licence check', () => {
  const project = (
    own: unknown,
    packages: Record<string, unknown>,
    installed: Record<string, unknown> = {},
  ): string => {
    const dir = tempDir('igor-licences-')
    const manifest = { name: 'ours', version: '1.0.0', type: 'module', license: own }
    writeFileSync(join(dir, 'package.json'), JSON.stringify(manifest))
    writeFileSync(
      join(dir, 'package-lock.json'),
      JSON.stringify({ packages: { '': manifest, ...packages } }),
    )
    for (const [path, body] of Object.entries(installed)) {
      mkdirSync(join(dir, path), { recursive: true })
      writeFileSync(join(dir, path, 'package.json'), JSON.stringify(body))
    }
    return dir
  }

  it('allows exactly the licences agreed on', () => {
    expect(ALLOWED).toEqual([
      'MIT',
      'ISC',
      'BSD-2-Clause',
      'BSD-3-Clause',
      'Apache-2.0',
      '0BSD',
      'CC0-1.0',
      'Unlicense',
      'BlueOak-1.0.0',
    ])
  })

  it('passes this package and everything it depends on', () => {
    expect(refusedLicences(root)).toEqual([])
  })

  it('names the package and the licence of each one it refuses', () => {
    const dir = project('GPL-3.0-only', {
      'node_modules/fine': { version: '1.0.0', license: 'MIT' },
      'node_modules/a/node_modules/@scope/copyleft': { version: '2.0.0', license: 'LGPL-3.0' },
      'node_modules/dev-only': { version: '3.0.0', license: 'MPL-2.0', dev: true },
      'node_modules/either': { version: '4.0.0', license: '(MIT OR GPL-2.0)' },
      'node_modules/silent': { version: '5.0.0' },
    })
    expect(refusedLicences(dir)).toEqual([
      'ours@1.0.0: "GPL-3.0-only"',
      '@scope/copyleft@2.0.0: "LGPL-3.0"',
      'dev-only@3.0.0: "MPL-2.0"',
      'either@4.0.0: "(MIT OR GPL-2.0)"',
      'silent@5.0.0: states no licence',
    ])
  })

  it('fails as a command, through a linked path too, and is silent where every licence is allowed', () => {
    const run = (dir: string): unknown => {
      cpSync(join(root, 'scripts'), join(dir, 'scripts'), { recursive: true })
      const link = join(tempDir('igor-licences-link-'), 'project')
      symlinkSync(dir, link)
      const script = join(link, 'scripts', 'check-licences.ts')
      const { status, stdout, stderr } = spawnSync(process.execPath, [script], { encoding: 'utf8' })
      return { status, output: stdout + stderr }
    }
    const bad = { 'node_modules/copyleft': { version: '2.0.0', license: 'LGPL-3.0' } }
    expect(run(project('ISC', bad))).toEqual({
      status: 1,
      output: expect.stringMatching(/scripts\/check-licences\.ts:\ncopyleft@2\.0\.0: "LGPL-3\.0"\n$/),
    })
    expect(run(project('ISC', {}))).toEqual({ status: 0, output: '' })
  })

  it('believes an installed package over the lockfile’s copy of its licence', () => {
    const dir = project(
      'ISC',
      { 'node_modules/edited': { version: '1.0.0', license: 'MIT' } },
      { 'node_modules/edited': { name: 'edited', version: '1.0.0', license: 'AGPL-3.0-only' } },
    )
    expect(refusedLicences(dir)).toEqual(['edited@1.0.0: "AGPL-3.0-only"'])
  })
})

describe('the release workflow', () => {
  const text = read('.github/workflows/release.yml')
  interface Job {
    needs?: string[]
    if?: string
    environment?: string
    permissions?: unknown
    concurrency?: unknown
    uses?: string
    'runs-on'?: string
    outputs?: Record<string, string>
    steps?: { id?: string; uses?: string; run?: string; with?: Record<string, string> }[]
  }
  interface Workflow {
    on: Record<string, unknown>
    permissions: unknown
    concurrency?: unknown
    jobs: Record<string, Job>
  }
  const workflow = parse(text) as Workflow
  const ci = parse(read('.github/workflows/ci.yml')) as Workflow
  const jobs = [...Object.values(workflow.jobs), ...Object.values(ci.jobs)]
  const { test, package: pack, publish } = workflow.jobs as Record<string, Job | undefined>
  const runs = (job: typeof pack): string[] =>
    (job?.steps ?? []).flatMap((s) => (s.run === undefined ? [] : [s.run]))

  it('runs only for a pushed version tag, on hosted runners', () => {
    expect(workflow.on).toEqual({ push: { tags: ['v*'] } })
    for (const job of jobs) {
      if (job.uses === undefined) expect(['ubuntu-latest', 'ubuntu-24.04']).toContain(job['runs-on'])
    }
  })

  it('gives npm’s identity only to the job that runs no code but npm’s', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' })
    expect(ci.permissions).toEqual({ contents: 'read' })
    expect(publish?.permissions).toEqual({ 'id-token': 'write' })
    for (const job of jobs) if (job !== publish) expect(job.permissions).toBeUndefined()
    expect(publish?.environment).toBe('npm')
    expect(runs(publish)).toEqual(['npm publish ./*.tgz'])
  })

  it('publishes only what the tests and the licence check passed', () => {
    expect(publish?.needs).toEqual(['test', 'package'])
    expect(publish?.if).toBeUndefined()
    expect(test?.uses).toBe('./.github/workflows/ci.yml')
    expect(Object.keys(ci.on)).toContain('workflow_call')
    expect(Object.values(ci.jobs).flatMap(runs).join('\n')).toContain('npm test')
    expect(runs(pack)).toContain('npm run licences')
  })

  it('tests in a run that no other run cancels, nor is cancelled by', () => {
    // A release is a tag push, which has no pull request number, so its group is named by its run ID.
    // Named by commit instead, a release and main's run on the tagged commit would share a group.
    expect(ci.concurrency).toEqual({
      group: 'ci-${{ github.event.pull_request.number || github.run_id }}',
      'cancel-in-progress': true,
    })
    expect(workflow.concurrency).toBeUndefined()
    for (const job of jobs) expect(job.concurrency).toBeUndefined()
  })

  it('publishes the artifact `package` uploaded, not one another job put in its place', () => {
    const upload = pack?.steps?.find((s) => s.uses?.startsWith('actions/upload-artifact@'))
    const download = publish?.steps?.find((s) => s.uses?.startsWith('actions/download-artifact@'))
    expect(upload?.id).toBe('upload')
    expect(pack?.outputs).toEqual({ artifact: '${{ steps.upload.outputs.artifact-id }}' })
    expect(download?.with).toEqual({ 'artifact-ids': '${{ needs.package.outputs.artifact }}' })
  })

  it('packs and uploads before running any dependency’s install script', () => {
    // An install script could rewrite the dependencies the package carries, or the tarball.
    const commands = runs(pack).join('\n')
    expect(commands).toContain('npm ci --ignore-scripts')
    expect(commands.match(/npm (ci|install|i)\b/g)).toEqual(['npm ci', 'npm install'])
    const step = (what: string): number =>
      (pack?.steps ?? []).findIndex((s) => `${s.run ?? ''}${s.uses ?? ''}`.includes(what))
    expect(step('npm pack')).toBeLessThan(step('actions/upload-artifact@'))
    expect(step('actions/upload-artifact@')).toBeLessThan(step('npm install'))
  })

  it('stores no token, and pins every action to a commit', () => {
    expect(text + JSON.stringify(ci)).not.toMatch(/secrets\.|NODE_AUTH_TOKEN|NPM_TOKEN/)
    for (const { uses } of jobs.flatMap((j) => j.steps ?? [])) {
      if (uses !== undefined) expect(uses).toMatch(/@[0-9a-f]{40}$/)
    }
  })
})
