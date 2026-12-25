import type { Clock } from '../src/probe.js'

/**
 * Time a test controls. Nothing waits: once every sleeper is asleep, the clock jumps to the moment
 * the next one wakes.
 */
export class TestClock implements Clock {
  /** While true, time stands still. A test sets it while it waits on a real process. */
  held = false
  private readonly sleepers = new Set<{ at: number; wake: () => void }>()

  constructor(private time: number) {}

  readonly now = (): number => this.time

  readonly sleep = (ms: number, until?: AbortSignal): Promise<void> =>
    new Promise((resolve) => {
      if (until?.aborted === true) return resolve()
      const sleeper = {
        at: this.time + ms,
        wake: () => {
          this.sleepers.delete(sleeper)
          until?.removeEventListener('abort', sleeper.wake)
          resolve()
        },
      }
      this.sleepers.add(sleeper)
      until?.addEventListener('abort', sleeper.wake)
    })

  /** Lets time pass until `work` is done. */
  async until<T>(work: Promise<T>): Promise<T> {
    let done = false
    const over = () => {
      done = true
    }
    work.then(over, over)
    for (;;) {
      await quiet()
      if (done) return work
      this.wakeNext(Infinity)
    }
  }

  /** Lets `ms` pass. */
  async pass(ms: number): Promise<void> {
    const end = this.time + ms
    do await quiet()
    while (this.wakeNext(end))
    this.time = end
    await quiet()
  }

  private wakeNext(end: number): boolean {
    const [next] = [...this.sleepers].sort((a, b) => a.at - b.at)
    if (this.held || next === undefined || next.at > end) return false
    this.time = Math.max(this.time, next.at)
    next.wake()
    return true
  }
}

/** Lets the promises that wait on no sleep run, by yielding often enough for the chains here. */
async function quiet(): Promise<void> {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve))
}
