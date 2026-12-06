# task-execution: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: a change to `SWEEP_AFTER_MS` keeps it at least 5 minutes beyond the longest a live probe row can last.**
  Because: a stuck condition's probe row lapses at the same constant, which is sized to how long a worker can use its working tree, while a live probe row lasts longer than that by the probe and claim settle intervals it waits through; `stuck-conditions`' *Every Igor in a scope judges a probe row's lapse alike, from the log* demands the 5 minutes, the clock skew allowed between hosts.
  Evidence: the probe's lapse and the tree sweep share one constant, [`SWEEP_AFTER_MS` in src/sweep.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/sweep.ts#L25)
  Holds while: the probe's lapse bound is `SWEEP_AFTER_MS`.
  Paths: src/sweep.ts
