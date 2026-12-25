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
  The rule covers a directory that execution cannot list or enter because `git status` leaves
  out changes inside it and still exits 0. Where the directory cannot be entered, `git status`
  leaves out changes to tracked files, and where it cannot be listed, new files. That holds for
  an ignored directory with a tracked file in it too. Finding such a directory in git's own
  warning was turned down: git translates the warning. So execution checks each directory
  itself.
  Such a directory stops the run even where nothing inside it changed, because execution cannot
  tell.
  Evidence: `git mv link link2` on a dangling symbolic link put the removal of the source in the change list with nothing for the destination, https://github.com/adamstallard/igor/issues/115
  Evidence: GitHub's tree API accepted a removal of a path the base tree holds and refused one of a path it lacks with 422 `GitRPC::BadObjectState`, recorded 2026-09-24 in [the design of `artifacts-carry-removals`](../../changes/archive/2026-09-24-artifacts-carry-removals/design.md)
  Evidence: `reconcile`, the command that reports lore proposals nobody has acted on, wrote its report to the log of a workflow run that succeeded, where nobody read it, https://github.com/adamstallard/igor/issues/79
  Evidence: with rename detection on, git folded a deletion the worker made into another path's record and the removal was lost, which `--no-renames` recovered, https://github.com/adamstallard/igor/issues/116
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2, and with git 2.39.5 on Linux in a `node:22` container as a user other than root: for a new directory with mode `000` that held a file, and for a tracked one in which a file had been changed or removed, `git status --porcelain -z -uall --no-renames` exited 0 and printed no record for anything inside; after a tracked file was moved into a new directory with mode `000`, it printed only the removal; for a directory with mode `111` it printed a tracked file's change and left out a new file, and for one with mode `444` it left out a tracked file's change and printed a new file, https://github.com/adamstallard/igor/pull/120
  Evidence: measured 2026-12-24 in the same runs: a walk of the tree that called `fs.access` with `R_OK | X_OK` on each directory found every directory with mode `000`, `111` or `444`, and `git check-ignore -z --stdin` then reported each ignored one, except one that held a tracked file, https://github.com/adamstallard/igor/pull/120
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2: for a directory with mode `000`, `git status` warned `could not open directory` under the locale `C`, and gave the warning in German under `de_DE.UTF-8` and in French under `fr_FR.UTF-8`, https://github.com/adamstallard/igor/pull/120

- **Rationale: A lost claim's message names a path execution cannot read.**
  A run that lost its claim still offers its work, so the unreadable path is named beside that
  work and does not stop it. A removal is different: published without the file's new path, it
  shows as a deliberate deletion. Execution cannot tell which removals belong to a rename, so it
  leaves out all of them.
  A run that merged the base branch is different: its commit records the merge, so it must
  carry the removals the merge made. The open pull request #137 has such a run publish nothing.
  Publishing the removals and naming the path beside them was turned down, because the pull
  request itself would still show a deletion the worker did not make.
  Evidence: measured 2026-12-24 with git 2.56.0 on macOS 26.6.2, and with git 2.39.5 on Linux in a `node:22` container: after a tracked file was moved into a new directory with mode `000`, `git status --porcelain -z -uall --no-renames` printed the removal of the file's old path and nothing for its new one, https://github.com/adamstallard/igor/pull/120
