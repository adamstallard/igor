# stuck-conditions: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A failed worker spawn is a condition on its instance.**
  A sudoers line belongs to one host and one worker user, which one role has, so the cure key names both: the instance is a role's `igor serve` on one host. Failures are counted per key, and a condition opens once a key's count reaches a threshold. A key naming an item would give each item a count of its own, so no condition would open and every item would fail in turn. A key naming only the role would also stop a developer's `igor run`, which has no worker user. It would also let the role's clean runs on another host end the broken host's count, and a passing check of `sudo` there clear its condition. The key for an Igor's App credential would clear only when `serve` mints an App token again, which fixing a sudoers line does not cause.
  Evidence: `scopeOf` in `src/conditions.ts` reads only keys that start with `role:`, `seat:` or `app:`, and a condition on any other key stops nothing, so an `instance:` key needs a scope of its own, https://github.com/adamstallard/igor/blob/b4f8ac0/src/conditions.ts#L66-L77
  Evidence: a condition on an `app:` key has no cooldown and no probe item, and stays open until `serve` mints an App token again, in `src/conditions.ts`, https://github.com/adamstallard/igor/blob/b4f8ac0/src/conditions.ts#L225-L228
- **Rationale: A seat's refused credential is a condition on that seat.**
  Nothing on the machine separates a revoked credential from a working one, so the record of runs
  the provider refused is the only account of a refused credential, and a reading of the seat's
  usage cannot overrule it.
  Evidence: `claude -p '/usage'` exits zero whatever the token is, and `claude auth status` reports the same fields for a valid `setup-token` and for the string `garbage`, measured in adamstallard/igor#56
- **Rationale: A credential refusal is the provider's verdict on a run that did not finish.**
  An authentication error counts as a refusal only where the run did not finish. A run that exited
  non-zero did not finish. A run that exited zero may have published a pull
  request, so it counts as unfinished only where its envelope, the JSON result the worker prints
  as it exits, says it errored. A looser test, which also counts a zero exit whose envelope says
  nothing either way, suits deciding whether to save a run's envelope as a possible refusal,
  where a wrong call only saves one envelope too many. When deciding to stop a seat, a wrong call takes a
  working seat out of use, and does so again each time a finished run repeats an old
  authentication error in its output.
  Evidence: a run that finished while repeating a stale 401 stopped a working seat, and the looser test, copied from the check for a usage limit, was wrong for this decision, bug-hunter findings 3 and 5 on adamstallard/igor#65
- **Rationale: Reporting tells a refused credential from an unreadable one, and clears nothing.**
  The two are fixed by different people in different places: a token this machine could not read
  is fixed on the machine, by whoever runs the Igor; a token the provider read and refused is
  fixed with the provider, by whoever owns the seat. A budget report that merges them sends somebody to
  check a path or a variable that is correct. Reading the report clears nothing, and no command
  clears the condition, because a clear on request would serve an operator who believes they
  fixed the credential and has not, and the seat would go straight back to failing items.
  Evidence: budget reporting showed a stopped seat as having an unreadable credential when its usage reading failed, bug-hunter finding 1 on adamstallard/igor#65
