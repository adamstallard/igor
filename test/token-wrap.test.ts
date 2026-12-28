import { describe, expect, it, vi } from 'vitest'

/**
 * These tests need a fault that is a bare string. Node's own calls never throw one, so the calls the
 * token readers make are replaced with fakes that do.
 */
vi.mock('node:fs/promises', () => ({ readFile: () => Promise.reject('the disk said no') }))
vi.mock('node:child_process', () => ({
  spawn: () => {
    throw 'no shell today'
  },
}))

const { readUsage, resolveToken } = await import('../src/budget.js')

const caught = (run: Promise<unknown>): Promise<unknown> => run.then(() => 'nothing thrown', (e: unknown) => e)

describe('a token that fails with something other than an Error', () => {
  it('names a token file that could not be read, and keeps what was thrown', async () => {
    const error = await caught(resolveToken({ tokenFile: '/run/igor' }, {}))
    expect(error).toMatchObject({
      message: 'reads its token from /run/igor, which could not be read: the disk said no', cause: 'the disk said no',
    })
  })

  it('names a token command that failed, and keeps what was thrown', async () => {
    const error = await caught(resolveToken({ tokenCommand: 'pass show igor' }, {}))
    expect(error).toMatchObject({
      message: 'reads its token by running `pass show igor`, which failed: no shell today', cause: 'no shell today',
    })
  })

  it('names the seat whose usage was asked for, and keeps what was thrown', async () => {
    const env = {
      get SEAT_TOKEN(): string {
        throw 'the environment is locked'
      },
    }
    const error = await caught(readUsage({ id: 'seat-1', reserve: 0, tokenEnv: 'SEAT_TOKEN' } as never, env))
    expect(error).toMatchObject({ message: 'seat "seat-1" the environment is locked', cause: 'the environment is locked' })
  })
})
