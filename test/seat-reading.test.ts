import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { budgetGate, type Seat, type SeatUsage } from '../src/budget.js'
import { boundsForSeats } from '../src/capacity.js'
import { claudeWorker, ExecutionError, limitSignals, readingFrom, runReading, streamObservations, usageLimit, type WorkerEvent, type WorkerOutput } from '../src/execute.js'
import { tempDir } from './tmp.js'

const CAPTURES = join(import.meta.dirname, '..', 'openspec', 'changes', 'read-seat-windows-from-the-stream', 'captures')

/** The `rate_limit_event` line of a capture file, as the provider sent it. */
function captured(file: string): unknown {
  const events = readFileSync(join(CAPTURES, file), 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as { type?: string })
    .filter((event) => event.type === 'rate_limit_event')
  expect(events).toHaveLength(1)
  return events[0]
}

/** The lines of a capture file that the CLI printed, without the capture's own note. */
function printed(file: string): string[] {
  const lines = readFileSync(join(CAPTURES, file), 'utf8').split('\n').filter((line) => line.trim() !== '')
  return lines.filter((line) => (JSON.parse(line) as { type?: string }).type !== 'capture_note')
}

/** The event `docs/architecture.md` §6.3.3 quotes, captured on 2026-09-27. */
const WARNING = {
  type: 'rate_limit_event',
  rate_limit_info: {
    status: 'allowed_warning',
    resetsAt: 1790982000,
    rateLimitType: 'seven_day',
    utilization: 0.86,
    isUsingOverage: false,
    surpassedThreshold: 0.75,
    unifiedWindows: {
      five_hour: { utilization: 0.07, resetsAt: 1790569200 },
      seven_day: { utilization: 0.86, resetsAt: 1790982000 },
    },
  },
}

const AT = '2026-09-27T14:02:11.000Z'
const iso = (epochSeconds: number): string => new Date(epochSeconds * 1000).toISOString()

describe('a rate_limit_event is read as a reading of its seat', () => {
  it('reads both windows of the 2026-09-27 capture, with what the event says of the one it names', () => {
    expect(readingFrom(WARNING, AT)).toEqual({
      at: AT,
      windows: {
        session: { percentUsed: 7, resetsAt: iso(1790569200) },
        week: { percentUsed: 86, resetsAt: iso(1790982000) },
      },
      named: 'week',
      namedResetsAt: iso(1790982000),
      status: 'allowed_warning',
      surpassedThreshold: 0.75,
      isUsingOverage: false,
      noSession: false,
    })
  })

  it('reads a seat below every threshold from unifiedWindows, with no threshold', () => {
    const reading = readingFrom(captured('2026-10-11-one-call.jsonl'), AT)
    expect(reading?.windows).toEqual({
      session: { percentUsed: 43, resetsAt: iso(1791755400) },
      week: { percentUsed: 11, resetsAt: iso(1792227600) },
    })
    expect(reading?.named).toBe('session')
    expect(reading?.status).toBe('allowed')
    expect(reading?.surpassedThreshold).toBeUndefined()
  })

  it('maps no window but the five-hour and the seven-day one', () => {
    const reading = readingFrom(captured('2026-12-25-fable-call-same-seat.jsonl'), AT)
    expect(reading?.windows).toEqual({ week: { percentUsed: 2, resetsAt: iso(1798275600) } })
  })

  // `readingFrom` drops such a limit, so no row is recorded for it, and the report prints only what rows hold.
  // @scenario seat-budget: A limit under usageScopes is not shown
  it('does not read usageScopes', () => {
    const plain = captured('2026-12-25-seat-with-no-five-hour-limit.jsonl') as {
      rate_limit_info: Record<string, unknown>
    }
    const atLimit = {
      ...plain,
      rate_limit_info: {
        ...plain.rate_limit_info,
        usageScopes: { others: { '264d05e766ec': { utilization: 1, resets_at: 1798275600, at_limit: true } } },
      },
    }
    expect(readingFrom(atLimit, AT)).toEqual(readingFrom(plain, AT))
  })

  it('takes the top-level figures only where the event has no unifiedWindows', () => {
    const rejected = { status: 'rejected', rateLimitType: 'seven_day', utilization: 1, resetsAt: 1790982000 }
    expect(readingFrom({ type: 'rate_limit_event', rate_limit_info: rejected }, AT)?.windows).toEqual({
      week: { percentUsed: 100, resetsAt: iso(1790982000) },
    })
    const withWindows = { ...rejected, unifiedWindows: { five_hour: { utilization: 0.1, resetsAt: 1790569200 } } }
    expect(readingFrom({ type: 'rate_limit_event', rate_limit_info: withWindows }, AT)?.windows).toEqual({
      session: { percentUsed: 10, resetsAt: iso(1790569200) },
    })
  })

  it('names no window where rateLimitType is neither of the two', () => {
    const info = { ...WARNING.rate_limit_info, rateLimitType: 'seven_day_overage_included' }
    const reading = readingFrom({ type: 'rate_limit_event', rate_limit_info: info }, AT)
    expect(reading?.named).toBeUndefined()
    expect(Object.keys(reading?.windows ?? {})).toEqual(['session', 'week'])
  })
})

describe('a malformed event yields no reading for what is missing, and never throws', () => {
  it.each([['constructor'], ['__proto__'], ['toString']])('names no window for a rateLimitType of %j', (rateLimitType) => {
    const info = { status: 'rejected', rateLimitType, utilization: 1, resetsAt: 1790982000 }
    const reading = readingFrom({ rate_limit_info: info }, AT)
    expect(reading).not.toHaveProperty('named')
    expect(reading?.windows).toEqual({})
  })

  it.each([[undefined], [null], [7], ['rate_limit_event'], [[]], [{}], [{ rate_limit_info: 'full' }], [{ rate_limit_info: [] }]])(
    'gives nothing for %j',
    (event) => {
      expect(readingFrom(event, AT)).toBeUndefined()
    },
  )

  it('drops a window whose utilization is not a number, and keeps the other', () => {
    const info = {
      rateLimitType: 'seven_day',
      unifiedWindows: {
        five_hour: { utilization: '0.07', resetsAt: 1790569200 },
        seven_day: { utilization: 0.86, resetsAt: 1790982000 },
      },
    }
    expect(readingFrom({ rate_limit_info: info }, AT)?.windows).toEqual({
      week: { percentUsed: 86, resetsAt: iso(1790982000) },
    })
  })

  it.each([[-0.1], [Number.NaN], [Number.POSITIVE_INFINITY], [null], [{}]])('drops a utilization of %j', (utilization) => {
    const info = { unifiedWindows: { seven_day: { utilization, resetsAt: 1790982000 } } }
    expect(readingFrom({ rate_limit_info: info }, AT)?.windows).toEqual({})
  })

  it('keeps a figure whose reset is not a time, without a reset', () => {
    const info = { unifiedWindows: { seven_day: { utilization: 0.5, resetsAt: 'Friday 9am' } } }
    expect(readingFrom({ rate_limit_info: info }, AT)?.windows).toEqual({ week: { percentUsed: 50 } })
  })

  it('drops a status, a threshold and an overage flag of the wrong type', () => {
    const info = { ...WARNING.rate_limit_info, status: 3, surpassedThreshold: '0.75', isUsingOverage: 'no' }
    const reading = readingFrom({ rate_limit_info: info }, AT)
    expect(reading).not.toHaveProperty('status')
    expect(reading).not.toHaveProperty('surpassedThreshold')
    expect(reading).not.toHaveProperty('isUsingOverage')
    expect(reading?.windows.week?.percentUsed).toBe(86)
  })

  /** A warning about the week whose thresholds sit in `unifiedWindows`, with `over` laid on its `rate_limit_info`. */
  const nested = (over: Record<string, unknown> = {}) => {
    const { surpassedThreshold: _, ...info } = WARNING.rate_limit_info
    const unifiedWindows = {
      five_hour: { ...info.unifiedWindows.five_hour, surpassedThreshold: 0.5 },
      seven_day: { ...info.unifiedWindows.seven_day, surpassedThreshold: 0.75 },
    }
    return { rate_limit_info: { ...info, unifiedWindows, ...over } }
  }

  it('takes the threshold from the entry of the window the event names where the top level has none', () => {
    expect(readingFrom(nested(), AT)?.surpassedThreshold).toBe(0.75)
    expect(readingFrom(nested({ rateLimitType: 'five_hour' }), AT)?.surpassedThreshold).toBe(0.5)
  })

  it('takes the top level\'s threshold over the entry\'s', () => {
    expect(readingFrom(nested({ surpassedThreshold: 0.9 }), AT)?.surpassedThreshold).toBe(0.9)
  })

  it('takes no threshold from an entry where the event names neither window', () => {
    const unifiedWindows = { seven_day_opus: { utilization: 0.8, surpassedThreshold: 0.75 } }
    expect(readingFrom(nested({ rateLimitType: 'seven_day_opus', unifiedWindows }), AT)).not.toHaveProperty('surpassedThreshold')
  })

  it.each([[Number.POSITIVE_INFINITY], [Number.NaN]])('drops a threshold of %s', (surpassedThreshold) => {
    const info = { ...WARNING.rate_limit_info, surpassedThreshold }
    expect(readingFrom({ rate_limit_info: info }, AT)).not.toHaveProperty('surpassedThreshold')
  })

  it('reads a list in place of unifiedWindows as no unifiedWindows', () => {
    const info = { rateLimitType: 'five_hour', utilization: 0.2, resetsAt: 1790569200, unifiedWindows: [] }
    expect(readingFrom({ rate_limit_info: info }, AT)?.windows).toEqual({
      session: { percentUsed: 20, resetsAt: iso(1790569200) },
    })
  })
})

describe('what an event shows about the session window', () => {
  it('shows none where it holds a readable week and names no five-hour window', () => {
    expect(readingFrom(captured('2026-12-25-seat-with-no-five-hour-limit.jsonl'), AT)?.noSession).toBe(true)
  })

  it('shows one where unifiedWindows reports it, at 0 too', () => {
    const reading = readingFrom(captured('2026-12-25-call-that-started-the-session.jsonl'), AT)
    expect(reading?.noSession).toBe(false)
    expect(reading?.windows.session).toEqual({ percentUsed: 0, resetsAt: iso(1798234200) })
  })

  it('shows one where the five-hour entry has no readable figure', () => {
    const info = { rateLimitType: 'seven_day', unifiedWindows: { five_hour: {}, seven_day: { utilization: 0.02 } } }
    const reading = readingFrom({ rate_limit_info: info }, AT)
    expect(reading?.noSession).toBe(false)
    expect(reading?.windows.session).toBeUndefined()
  })

  it('shows one where only rateLimitType names the five-hour window', () => {
    const info = { rateLimitType: 'five_hour', unifiedWindows: { seven_day: { utilization: 0.02 } } }
    expect(readingFrom({ rate_limit_info: info }, AT)?.noSession).toBe(false)
  })

  it('shows nothing where the event has no unifiedWindows', () => {
    const info = { rateLimitType: 'seven_day', utilization: 0.02, resetsAt: 1798275600 }
    const reading = readingFrom({ rate_limit_info: info }, AT)
    expect(reading).not.toHaveProperty('noSession')
    expect(reading?.windows.week?.percentUsed).toBe(2)
  })

  it('shows nothing where the event has no readable week', () => {
    const info = { rateLimitType: 'seven_day', unifiedWindows: { seven_day: { utilization: 'low' } } }
    expect(readingFrom({ rate_limit_info: info }, AT)).not.toHaveProperty('noSession')
  })
})

describe('the refusal captured on 2026-12-31, of a seat whose session was used up', () => {
  it('reads the event of an errored run as a refusal of the session, and keeps the week\'s figure', () => {
    const event = captured('2026-12-31-refused-worker-run.jsonl')
    expect(runReading({ event, at: AT }, true)).toEqual({
      at: AT,
      windows: {
        session: { percentUsed: 100, resetsAt: iso(1798772400) },
        week: { percentUsed: 13, resetsAt: iso(1799110800) },
      },
      named: 'session',
      namedResetsAt: iso(1798772400),
      status: 'rejected',
      surpassedThreshold: 1,
      isUsingOverage: false,
      noSession: false,
      refusal: true,
    })
  })

  it('reaches Igor from the CLI\'s own output as one event and an envelope that names the limit', async () => {
    const seen: unknown[] = []
    const failed = await run(streamOf(printed('2026-12-31-refused-worker-run.jsonl'), 1), (event) => seen.push(event)).catch(
      (error: unknown) => error,
    )
    expect(seen).toEqual([captured('2026-12-31-refused-worker-run.jsonl')])
    expect(failed).toBeInstanceOf(ExecutionError)
    expect(usageLimit((failed as ExecutionError).output)).toEqual({})
  })

  it.each([['2026-12-31-refused-worker-run.jsonl'], ['2026-12-31-refused-triage-call.jsonl']])(
    'recognises the envelope of %s by its status alone, and finds no reset in it',
    (file) => {
      const envelope = JSON.parse(printed(file).at(-1) ?? '') as WorkerOutput
      expect(limitSignals(envelope)).toEqual(['api_error_status'])
      expect(usageLimit(envelope)).toEqual({})
    },
  )
})

describe('the events captured on 2027-01-02, either side of a seat\'s weekly reset', () => {
  const RESET = '2027-01-02T09:00:00.000Z'
  /** The gate's answer at `now` for a seat with this reserve, whose only readings are the rows of one capture. */
  const gate = (file: string, at: string, errored: boolean, reserve: number, now: string) => {
    const seat: Seat = { id: 'ultra', owner: 'o', reserve, tokenEnv: 'T' }
    const usage: SeatUsage = { seat, error: 'its credential carries no subscription', unmeasured: true }
    const rows = streamObservations(runReading({ event: captured(file), at }, errored)!, 'ultra')
    return {
      rows,
      ...budgetGate({ seats: [seat], pools: [{ id: 'p', seats: ['ultra'] }] }, { name: 'web', seat: 'pool:p' },
        [usage], [], boundsForSeats(rows, [], [seat], now), now),
    }
  }

  // @scenario seat-budget: A rejection that ended the run is a refusal
  // @scenario seat-budget: A refused window still returns at its reset
  it('hold the seat on its week until the reset, and record no refusal of a session', () => {
    const refused = (now: string) => gate('2027-01-02-refused-week.jsonl', '2027-01-02T08:56:59.000Z', true, 0, now)
    const held = refused('2027-01-02T08:59:59.000Z')
    expect(held.rows).toEqual([{
      at: '2027-01-02T08:56:59.000Z', seat: 'ultra', window: 'week', percentUsed: 100, resetsAt: RESET,
      source: 'stream', named: true, status: 'rejected', surpassedThreshold: 1, isUsingOverage: false, noSession: true,
    }])
    expect(held.exhausted()).toBe(true)
    expect(held).toMatchObject({ blocked: 'spent', resetAt: RESET })
    expect(held.resetApproximate).not.toBe(true)
    expect(refused(RESET).seat).toBe('ultra')
  })

  it('leave a seat with a reserve of 0.5 usable once the new week has been read at 0', () => {
    const at = '2027-01-02T09:06:31.000Z'
    const fresh = gate('2027-01-02-first-call-of-a-week.jsonl', at, false, 0.5, at)
    expect(fresh.rows).toMatchObject([{ window: 'week', percentUsed: 0, resetsAt: '2027-01-09T09:00:00.000Z', noSession: true }])
    expect(fresh.exhausted()).toBe(false)
    expect(fresh.seat).toBe('ultra')
  })
})

/** Stands in for the CLI: a script that writes `lines` to its stdout and exits. */
function streamOf(lines: readonly string[], exit = 0): string {
  const path = join(tempDir('igor-test-stream-'), 'stub')
  const body = lines.map((line) => `process.stdout.write(${JSON.stringify(`${line}\n`)})`).join('\n')
  writeFileSync(path, `#!/usr/bin/env node\n${body}\nprocess.exitCode = ${exit}\n`, { mode: 0o755 })
  return path
}

const run = (command: string, onRateLimit: (event: WorkerEvent, arrivedAt: string) => void) =>
  claudeWorker(command)({
    cwd: tempDir('igor-test-cwd-'),
    system: 's',
    prompt: 'p',
    model: 'm',
    limits: { toolMs: 60_000, modelMs: 60_000, ceilingMs: 60_000 },
    env: { PATH: process.env['PATH'] ?? '' },
    onRateLimit,
  })

const eventAt = (fiveHour: number): string =>
  JSON.stringify({
    type: 'rate_limit_event',
    rate_limit_info: { status: 'allowed', rateLimitType: 'five_hour', unifiedWindows: { five_hour: { utilization: fiveHour } } },
  })

describe('the runner hands over each rate_limit_event as it arrives', () => {
  it('reports every event in order, so the last call is the run\'s last event', async () => {
    const seen: { reading: unknown; arrivedAt: string }[] = []
    const before = Date.now()
    const out = await run(
      streamOf([eventAt(0), eventAt(0.01), '7', 'null', eventAt(0.02), JSON.stringify({ type: 'result', result: 'done' })]),
      (event, arrivedAt) => seen.push({ reading: readingFrom(event, arrivedAt)?.windows.session?.percentUsed, arrivedAt }),
    )
    expect(out).toEqual({ type: 'result', result: 'done' })
    expect(seen.map((s) => s.reading)).toEqual([0, 1, 2])
    for (const { arrivedAt } of seen) {
      expect(new Date(arrivedAt).toISOString()).toBe(arrivedAt)
      expect(Date.parse(arrivedAt)).toBeGreaterThanOrEqual(before)
      expect(Date.parse(arrivedAt)).toBeLessThanOrEqual(Date.now())
    }
  })

  it('reports the event of a run that then exits with an error', async () => {
    const seen: unknown[] = []
    await expect(
      run(streamOf([eventAt(0.5), JSON.stringify({ type: 'result', is_error: true, result: 'refused' })], 1), (event) =>
        seen.push(event.type),
      ),
    ).rejects.toThrow('refused')
    expect(seen).toEqual(['rate_limit_event'])
  })

  it('reports nothing for a run whose stream carries no such event', async () => {
    const seen: unknown[] = []
    await run(streamOf([JSON.stringify({ type: 'result', result: 'done' })]), (event) => seen.push(event))
    expect(seen).toEqual([])
  })
})
