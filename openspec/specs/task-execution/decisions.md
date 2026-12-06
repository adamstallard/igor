# task-execution: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: a change that shortens `SWEEP_AFTER_MS`, or lengthens a probe item's life from its probe row to its run row, keeps that constant at least 5 minutes beyond the longest a live probe row can last.**
  Because: a stuck condition's probe row lapses at the same constant, which is sized to how long a worker can use its working tree, while a live probe row outlasts the worker's use of its tree by the probe and claim settle intervals it waits through and the steps around the worker; a second worker run, a round of checks or a wait for a free slot each lengthen it further; `stuck-conditions`' *Every Igor in a scope judges a probe row's lapse alike, from the log* demands the 5 minutes, the clock skew allowed between hosts.
  Evidence: the probe's lapse and the tree sweep share one constant, [`SWEEP_AFTER_MS` in src/sweep.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/sweep.ts#L25), which the probe's lapse reads, [`probeRunning` in src/conditions.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L248-L257)
  Holds while: the probe's lapse bound is `SWEEP_AFTER_MS`.
  Paths: src/sweep.ts, src/execute.ts, src/loop.ts, src/claiming.ts, src/wiring.ts
- **Constraint: a change that removes the worker's run ceiling gives the probe a lapse rule of its own, which every Igor in the stuck condition's scope, the role or seat it stops, applies alike from the log.**
  Because: a probe row lapses once older than `SWEEP_AFTER_MS`, which is the run ceiling plus an hour; without a ceiling the constant has nothing to be derived from, so a live probe row has no bound and a dead one holds the scope for good.
  Evidence: the lapse bound is the run ceiling plus an hour, [`SWEEP_AFTER_MS` in src/sweep.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/sweep.ts#L25)
  Holds while: the probe's lapse bound is derived from the worker's run ceiling.
  Paths: src/sweep.ts, src/conditions.ts, src/execute.ts
