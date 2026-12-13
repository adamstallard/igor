# task-execution: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: a change that adds a step to a probe item's life, from its probe row to its run row, keeps the probe row's keepalive going through that step.**
  Because: `stuck-conditions`' *An Igor keeps its probe row alive until the row ends* has a probe row lapse 20 minutes after the newest stamp in it or its keepalives; a step that stops the keepalive, such as a new process taking over the item or a wait outside the process that appends them, lets a live row lapse and a second Igor probe beside it.
  Evidence: on main the probe's lapse compares a bound with the row's own time in `probeRunning`, a comparison `probe-claim`'s task 1.2a changes to use the row's newest stamp, [src/conditions.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L248-L257)
  Holds while: a probe row lapses by its newest stamp.
  Paths: src/conditions.ts, src/execute.ts, src/loop.ts, src/claiming.ts, src/wiring.ts, src/serve.ts
