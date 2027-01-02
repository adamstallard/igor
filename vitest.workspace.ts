import { defineWorkspace } from 'vitest/config'

/**
 * Files whose tests spawn real processes: `git`, a shell, or a stub standing in for `gh` or
 * `claude`. On a loaded machine each spawn waits for a core, so these run apart from the rest, one
 * file at a time, under a timeout far above their healthy duration. The timeout is still there so
 * a process that hangs fails only its own test, rather than leaving the whole run waiting.
 *
 * Running two or three of these files in parallel would be faster, but Vitest 2 has no setting for
 * how many files one project runs in parallel: its worker count applies to the whole run. A project
 * can only ask, with `singleFork`, for its files to run one at a time, as `spawning` below does.
 * Vitest runs `singleFork` files after the files that run in parallel, so these start once the
 * unit project is done.
 *
 * Add each new test file that spawns a process to this list. Until it is listed it runs in the
 * `unit` project, where test/support/no-spawning.ts makes any test that starts a process fail.
 */
const SPAWNING = [
  'test/act-as-app.test.ts',
  'test/as-an-app.test.ts',
  'test/budget.test.ts',
  'test/conditions-cli.test.ts',
  'test/create-over-gh.test.ts',
  'test/execute.test.ts',
  'test/explain-cli.test.ts',
  'test/gh.test.ts',
  'test/init.test.ts',
  'test/lore-read.test.ts',
  'test/package.test.ts',
  'test/propose-over-gh.test.ts',
  'test/reconcile-over-gh.test.ts',
  'test/refused-run-return.test.ts',
  'test/seat-add.test.ts',
  'test/seat-notice.test.ts',
  'test/seat-probe.test.ts',
  'test/seat-reading.test.ts',
  'test/seat-spend.test.ts',
  'test/stopped-probe.test.ts',
  'test/store.test.ts',
  'test/sweep.test.ts',
  'test/triage.test.ts',
  'test/without-gh.test.ts',
  'test/worktree.test.ts',
]

/** On a Mac with other work running, the slowest test in these files took 0.4 s. */
const SPAWNING_TIMEOUT_MS = 120_000

export default defineWorkspace([
  {
    extends: './vitest.config.ts',
    // `exclude` and `setupFiles` add to the ones in vitest.config.ts, which both projects get.
    // There, `exclude` skips the copies of the test files inside `.claude/worktrees/`, and
    // `setupFiles` stops tests from reaching GitHub.
    test: { name: 'unit', exclude: SPAWNING, setupFiles: ['test/support/no-spawning.ts'] },
  },
  {
    extends: './vitest.config.ts',
    test: {
      name: 'spawning',
      include: SPAWNING,
      testTimeout: SPAWNING_TIMEOUT_MS,
      hookTimeout: SPAWNING_TIMEOUT_MS,
      pool: 'forks',
      poolOptions: { forks: { singleFork: true } },
    },
  },
])
