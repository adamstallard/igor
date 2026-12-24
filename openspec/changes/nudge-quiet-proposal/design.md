# Design

## Open Questions

- **Should reconciliation be fixed so that deleting a record in `rejected/` always lets the
  candidate be proposed again?** The nudge and the pull request body both tell a reviewer that it
  does. Reconciliation writes the record again whenever it rereads the merged pull request that
  deleted the candidate's file. A run that finds the record in `rejected/` saves a note that it has
  finished with that pull request, and never rereads it. So the record comes back in two cases: when
  it is deleted before any run has found it there; and on every run, while reconciliation has no
  saved note of which merged pull requests it has finished with, because none was ever saved or the
  write was refused.
  1. Fix it in a change of its own to `reconcile`.
  2. File an issue and leave it.
