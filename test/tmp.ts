import { chmodSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach } from 'vitest'

/**
 * A temp directory that is actually removed afterwards.
 *
 * Every helper here used to `mkdtempSync` and leave it, so a suite run stranded a directory per
 * test. Measured on a development machine before this existed: 5,485 of them, the oldest months
 * old. Nothing swept them — `sweepAbandonedTrees` only reclaims what the clone provider makes,
 * and correctly refuses to touch anything else.
 */

const made: string[] = []

export function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  made.push(dir)
  return dir
}

const closed: string[] = []

/** Gives `path` a mode that may keep this process out. The cleanup below opens it again. */
export function close(path: string, mode = 0o000): void {
  closed.push(path)
  chmodSync(path, mode)
}

afterEach(() => {
  // Last closed first: a test closes an inner directory before the one around it, and the outer
  // one must open first. All open before the removals, which fail on a closed directory.
  for (const path of closed.splice(0).reverse()) if (existsSync(path)) chmodSync(path, 0o700)
  while (made.length > 0) {
    const dir = made.pop()
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  }
})
