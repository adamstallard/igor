# Keep an action log of each run

## Why

A run keeps what its worker says it did, but not the worker's tool calls, so nobody can see
afterwards which commands the worker ran, which files it read or what failed (issue #183).
`docs/architecture.md` promises, under "Audit what was accepted", that what an Igor did can be
discovered afterwards.

## What Changes

- `task-execution`: each run writes an *action log* beside its transcript on the state branch. The
  log lists the run's tool calls, and keeps nothing the tools returned. Whether to withhold the
  log where the item's tracker, such as Linear, is private is left to a later change.
