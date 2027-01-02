import type { TokenSource } from '../src/budget.js'
import { execute as realExecute } from '../src/execute.js'
import {
  catchUpItem as realCatchUpItem, planCycle as realPlanCycle, runItem as realRunItem, type RunOptions,
} from '../src/loop.js'
import { serve as realServe } from '../src/serve.js'

/**
 * `execute` and the loop's entry points, given a seat with a token wherever a test names none.
 * Igor starts no model call without a seat's token, and most tests are about something else.
 *
 * A test about seats, tokens or a missing gate imports the real function instead.
 */
export const TEST_TOKEN: TokenSource = { held: () => 'test-seat-token' }

type Budget = NonNullable<RunOptions['budget']>

const seated = <T extends Budget>(budget: T): T => (budget.token === undefined ? { ...budget, token: TEST_TOKEN } : budget)

const withBudget = <T extends RunOptions>(options: T): T => ({ ...options, budget: seated(options.budget ?? { exhausted: () => false }) })

export const execute: typeof realExecute = (trees, tracker, host, candidate, role, options = {}) =>
  realExecute(trees, tracker, host, candidate, role, options.seatToken === undefined ? { ...options, seatToken: TEST_TOKEN } : options)

export const runItem: typeof realRunItem = (deps, candidate, role, identity, options = {}) =>
  realRunItem(deps, candidate, role, identity, withBudget(options))

export const catchUpItem: typeof realCatchUpItem = (deps, candidate, role, identity, options = {}) =>
  realCatchUpItem(deps, candidate, role, identity, withBudget(options))

export const planCycle: typeof realPlanCycle = (deps, role, options = {}) => {
  const { gate } = options
  return realPlanCycle(deps, role, gate === undefined ? withBudget(options) : { ...options, gate: async () => seated(await gate()) })
}

export const serve: typeof realServe = (deps, role, identity, options) =>
  realServe(deps, role, identity, { ...options, gate: async (item, only) => seated(await options.gate(item, only)) })
