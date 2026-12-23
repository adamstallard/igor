# task-execution: constraints, rejected alternatives and rationale

## Rejected
- **Rejected: one guard comparing the published artifact with the list `changes()` returns, in place of a requirement for each way an artifact can misstate the worker's changes.**
  Facing: an artifact that differs from what the worker did in a way review cannot see.
  Lost because: the list itself lacked a deletion the worker made during a conflicted merge, so the comparison would have passed, https://github.com/adamstallard/igor/issues/116
  Instead: each way an artifact can misstate the worker's changes has a requirement of its own.
  Paths: src/worktree.ts, src/execute.ts

## Rationale
- **Rationale: A path execution cannot read is never silently omitted.**
  Without this requirement, a rename whose destination cannot be read publishes the removal of its
  source alone. Nothing fails then, because the code host accepts a removal of a path the base
  tree holds, and the pull request shows a deletion that reads as deliberate.
  The alternative of publishing that removal and recording a warning with the run was turned
  down, because a report written where nobody is looking goes unread.
  The rule covers every added or modified path, not only a rename's destination: the working
  tree is read with `--no-renames`, so nothing pairs a rename's removal with its addition, and
  execution cannot tell which added path is a rename's destination.
  Evidence: `git mv link link2` on a dangling symbolic link put the removal of the source in the change list with nothing for the destination, https://github.com/adamstallard/igor/issues/115
  Evidence: GitHub's tree API accepted a removal of a path the base tree holds and refused one of a path it lacks with 422 `GitRPC::BadObjectState`, recorded 2026-09-24 in [the design of `artifacts-carry-removals`](../../changes/archive/2026-09-24-artifacts-carry-removals/design.md)
  Evidence: `reconcile`, the command that reports lore proposals nobody has acted on, wrote its report to the log of a workflow run that succeeded, where nobody read it, https://github.com/adamstallard/igor/issues/79
  Evidence: with rename detection on, git folded a deletion the worker made into another path's record and the removal was lost, which `--no-renames` recovered, https://github.com/adamstallard/igor/issues/116
