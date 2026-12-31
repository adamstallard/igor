import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Seat } from '../src/budget.js'
import { resolveConfig, type Config } from '../src/config.js'
import { tokenVariable } from '../src/seat-file.js'
import { tempDir } from './tmp.js'

/** The configuration of a lore checkout whose `seats/` declares these seats, each on the variable named for it. */
export function seatedConfig(seats: readonly Pick<Seat, 'id' | 'reserve' | 'roles'>[] = []): Config {
  const dir = tempDir('igor-seated-')
  mkdirSync(join(dir, 'roles'))
  mkdirSync(join(dir, 'seats'))
  for (const role of ['org', ...seats.flatMap((s) => s.roles ?? [])]) writeFileSync(join(dir, 'roles', `${role}.yaml`), 'allow: [comment]\n')
  for (const { id, reserve, roles } of seats) {
    writeFileSync(join(dir, 'seats', `${id}.yaml`), `reserve: ${reserve}\nroles: [${(roles ?? []).join(', ')}]\ntoken_env: ${tokenVariable(id)}\n`)
  }
  return resolveConfig({ destination: '.' }, dir)
}
