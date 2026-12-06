# task-execution: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: a change that shortens `PROBE_LAPSE_MS`, or lengthens a probe item's life from its probe row to its run row, keeps that constant at least 5 minutes beyond the longest a live probe row can last.**
  Because: a stuck condition's probe row lapses at `PROBE_LAPSE_MS`, the worker's run ceiling plus 90 minutes, and a live probe row outlasts the worker's run by the probe and claim settle intervals it waits through and the steps around the worker; a second worker run, a round of checks, a wait for a free slot or a further probed key each lengthen it; `stuck-conditions`' *Every Igor in a scope judges a probe row's lapse alike, from the log* demands the 5 minutes, the clock skew allowed between hosts.
  Evidence: the probe's lapse compares its bound with the row's own time in `probeRunning`, where `probe-claim`'s task 1.2a puts `PROBE_LAPSE_MS`, [src/conditions.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L248-L257)
  Holds while: the probe's lapse bound is `PROBE_LAPSE_MS`.
  Paths: src/conditions.ts, src/execute.ts, src/loop.ts, src/claiming.ts, src/wiring.ts
- **Constraint: a change that removes the worker's run ceiling gives the probe a lapse rule of its own, which every Igor in the stuck condition's scope, the role or seat it stops, applies alike from the log.**
  Because: a probe row lapses once older than `PROBE_LAPSE_MS`, which is the run ceiling plus 90 minutes; without a ceiling the constant has nothing to be derived from, so a live probe row has no bound and a dead one holds the scope for good.
  Evidence: the run ceiling's timer is set when the worker is spawned, [`watchWorker` in src/execute.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/execute.ts#L780-L786)
  Holds while: the probe's lapse bound is derived from the worker's run ceiling.
  Paths: src/conditions.ts, src/execute.ts
