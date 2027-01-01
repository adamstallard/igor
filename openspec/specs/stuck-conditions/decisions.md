# stuck-conditions: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: A run row that lands after its first append failed is marked late, and is placed by when its run ended (*Failed runs are counted from the execution log*, *An incomplete log hands nothing back*, *A run row written late opens and clears no condition*). Known weakness: for rows of different Igors, neither the log's order nor a row's time is always the order of the runs.**
  Because: another Igor's rows can land while the first Igor's row waits, so landing one Igor's rows in order does not put the log in the order of the runs, and sorting every row by its stamp trusts Igors' clocks to agree.
  Evidence: without the mark, one Igor's late row let a second item through during another Igor's probe, and handed an item back at the first failure after a published run. With every row sorted by its stamp, one Igor's clock running 30 minutes ahead kept a failing role from pausing. Each was reproduced by running the code, [the tests of late rows](../../../test/failed-runs.test.ts)
  Holds while: that weakness is the only kind of fault found in marking rows late.
  Paths: openspec/specs/stuck-conditions/spec.md, openspec/specs/work-claiming/spec.md, src/wiring.ts, src/conditions.ts, src/failures.ts

## Rationale
- **Rationale: A seat's refused credential is a condition on that seat.**
  Nothing on the machine separates a revoked credential from a working one, so the record of runs
  the provider refused is the only account of a refused credential, and the seat's own reading
  cannot overrule it.
  Evidence: `claude -p '/usage'` exits zero whatever the token is, and `claude auth status` reports the same fields for a valid `setup-token` and for the string `garbage`, measured in adamstallard/igor#56
- **Rationale: A credential refusal is the provider's verdict on a run that did not finish.**
  A run that exited non-zero did not finish. A run that exited zero may have published a pull
  request, so it counts as unfinished only where its envelope, the JSON result the worker prints
  as it exits, says it errored. A looser test, which also counts a zero exit whose envelope says
  nothing either way, suits deciding whether to save a run's envelope as a possible refusal,
  where a wrong call only saves one envelope too many. Deciding to stop a seat, a wrong call takes a
  working seat out of use, and does so again each time a finished run repeats an old
  authentication error in its output.
  Evidence: a run that finished while repeating a stale 401 stopped a working seat, and the loose guard copied from the usage-limit check was wrong for this decision, bug-hunter findings 3 and 5 on adamstallard/igor#65
- **Rationale: Reporting tells a refused credential from an unreadable one, and clears nothing.**
  The two are fixed by different people in different places: a token this machine could not read
  is fixed on the machine, by whoever runs the Igor; a token the provider read and refused is
  fixed with the provider, by whoever owns the seat. A report that merges them sends somebody to
  check a path or a variable that is correct. Reading the report clears nothing, and no command
  clears the condition, because a clear on request would serve an operator who believes they
  fixed the credential and has not, and the seat would go straight back to failing items.
  Evidence: budget reporting showed a stopped seat as having an unreadable credential when its usage reading failed, bug-hunter finding 1 on adamstallard/igor#65
- **Rationale: Failed runs in a row pause their role.**
  Counted only per item, a fault that every item meets hands back every item the role has, and each then waits for a person after the fault is gone. With the default 10 minutes between cycles, every item would reach its third failed run within 20 minutes. Paused, the role tries one item after 15 minutes, the next after 30 more, and so on, doubling up to 6 hours. So where a full disk first fails three different items, and the two tries after that take the same item, that item is handed back 45 minutes after the pause began. Any other order takes longer. Ending the cycle after two items fail only slows the loss: two items go back every three cycles.
  Evidence: `pollMinutes` in https://github.com/adamstallard/igor/blob/b84175dc/src/role.ts, and the cooldown and its ceiling in https://github.com/adamstallard/igor/blob/b84175dc/src/conditions.ts
