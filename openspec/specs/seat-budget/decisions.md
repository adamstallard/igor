# seat-budget: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A call admitted with the run before it may spend into the reserve.**
  A refused fix round discards its read, and the run, or its start-over, makes the read again,
  so a seat that admits a read and then refuses the fix round spends a read on every try and
  never finishes one. Likewise, a step that runs after the worker and before the push makes
  model calls of its own, and a gate that admitted the worker and then refuses the step leaves
  finished work that cannot be published, so a later cycle runs the whole worker again to get
  back to the same step. The gate therefore admits such a call with the model run before it: on
  another seat with headroom where there is one, and otherwise on that run's seat, where it can
  spend into the reserve and past the role's `budget_share`. The archive step and the read after
  the archive are admitted the same way, so a reserve the fix round spent into does not then
  refuse them and throw the run's finished work away. A seat at 100% of a window still refuses,
  since the gate treats such a seat as spent until its window resets.
  Rejected: leaving the repeated reads, and letting the gate refuse a step after the worker as it
  refuses any call, which repeats the worker's run.
  Evidence: at commit [bd6239e6](https://github.com/adamstallard/igor/pull/150/commits/bd6239e6) of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150), the change's requirement *A read the budget does not admit waits, with nothing posted* has the loop "discard the attempt, with any edit the fix round made" where the gate refuses a fix round.
  Evidence: at commit [9594a11b](https://github.com/adamstallard/igor/pull/150/commits/9594a11b) of [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150), the change's requirement *A run whose text its step refuses has failed before it published* has a run whose step "cannot be run" push nothing, and at that commit a step the gate refused counted as one that cannot be run.
