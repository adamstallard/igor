# stuck-conditions: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: An answer-only probe item is taken without a claim.**
  An answer-only run never claims an item, so the claim condition of *Exactly one Igor takes a due
  probe, decided by the log after it writes* could never hold, and a mention that gets only an
  answer could never be a condition's probe. That rule's two log checks, its probe row deciding
  and no run of the cooldown having met the condition or counted as clearing, are made from the
  log after the Igor writes its row, and still stop a second Igor from probing. #228's model,
  ProbeClaim.tla, has a step Claim, where a claim holds, and a step ClaimLost, where it is lost.
  Taking an item with no claim behaves as Claim always firing, a case the model already checks.
  Evidence: #228's model of the take rule, `ProbeClaim.tla` with its `Claim` and `ClaimLost` steps, [#228](https://github.com/adamstallard/igor/pull/228)
- **Rationale: A refused-command condition does not govern a run that claims nothing.**
  A run that claims no item, such as an answer-only run, may answer, as for "why does this fail?",
  without running the refused command, so it cannot be relied on to test the fault: as a probe it
  could clear the condition uncured, and its row says nothing about the command either way. If the
  condition stopped such a run, its mention would wait until a discovered item probes and clears the condition, since allowing
  the command does not clear the condition, only a probe whose run does not meet the fault again;
  for a role asked mostly questions, such an item may never come. So the condition lets such a run
  start and finish, and its row neither counts toward the condition nor resets its count.
  Evidence: `exercisedNothing` treats a run as testing nothing where it started no worker or its credential was refused, but not where the worker was given no commands. On that alone, a run with no commands would count as a probe's test of a refused-command condition and clear it. `observes` prevents that: for a role's conditions it leaves out every run that answers a mention, [src/conditions.ts](../../../src/conditions.ts)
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
