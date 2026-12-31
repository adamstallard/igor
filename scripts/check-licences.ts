import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Refuses a release unless this package's licence and each dependency's is one of ALLOWED.
 * Development dependencies are checked too, although the package does not carry them. The release workflow runs it
 * before publishing, and `npm run licences` runs it by hand.
 */

/** SPDX identifiers. Any other licence fails the release until somebody adds it here on purpose. */
export const ALLOWED: readonly string[] = [
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'CC0-1.0',
  'Unlicense',
  'BlueOak-1.0.0',
]

interface Manifest {
  name?: string
  version?: string
  license?: unknown
}

const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))

/**
 * One line for each package whose licence is not allowed, naming both.
 *
 * The lockfile lists every dependency, including those npm installs on another platform only. An
 * installed package's own manifest is believed over the lockfile's copy of its licence, which a
 * hand edit can change without npm noticing.
 */
export function refusedLicences(root: string): string[] {
  const { packages } = read(join(root, 'package-lock.json')) as {
    packages: Record<string, Manifest>
  }
  const refused: string[] = []
  for (const [path, locked] of Object.entries(packages)) {
    const manifest = join(root, path, 'package.json')
    const own = existsSync(manifest) ? (read(manifest) as Manifest) : locked
    if (typeof own.license === 'string' && ALLOWED.includes(own.license)) continue
    const name = own.name ?? path.split('node_modules/').at(-1)
    refused.push(
      `${name}@${own.version ?? locked.version}: ${
        own.license === undefined ? 'states no licence' : JSON.stringify(own.license)
      }`,
    )
  }
  return refused
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const refused = refusedLicences(fileURLToPath(new URL('..', import.meta.url)))
  if (refused.length > 0) {
    console.error(
      `These licences are not on the allowlist in scripts/check-licences.ts:\n${refused.join('\n')}`,
    )
    process.exitCode = 1
  }
}
