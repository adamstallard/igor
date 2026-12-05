# stuck-conditions: constraints, rejected alternatives and rationale

## Rejected
- **Rejected: a conditional probe-row append, refused if the state branch moved since the read that decided.**
  Facing: a probe-row write stamped just before midnight, which the store accepts into the earlier day's partition after its Igor gave up on it, is filed ahead of a row already read as deciding, and may give a second probe by a path not yet established.
  Lost because: every write to the state branch by any role moves its one ref, and two concurrent writes to different paths conflict on that ref, so on a busy fleet a probe append would be refused for unrelated writes and each retry would need a new deciding read, [the 409 measurement in adamstallard/igor#179](https://github.com/adamstallard/igor/blob/7eacf627c5762dbee331011f60538a39d9c7acaf/openspec/changes/concurrent-instances/proposal.md#L136-L139).
  Instead: the oldest unended probe row decides on a re-read after the probe settle interval, and a second probe at midnight, should one follow, is accepted at the cost of an extra worker run against a fault that is probably still there.
  Paths: src/conditions.ts, src/wiring.ts, src/state.ts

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
- **Rationale: Exactly one Igor takes a due probe, decided by the log after it writes.**
  An Igor that takes the item on the read that found the probe due races every other Igor that
  read the log before either probe row landed, and both take an item. A re-read made as soon as
  the Igor's own row lands can miss a row still in flight that lands ahead of it at midnight, so
  the re-read waits the probe settle interval. The newest unended row cannot decide. A stale
  re-read, missing later rows, shows one Igor its own row as the newest. Another Igor, reading
  the whole log, sees its own later row as the newest, and both take an item. An Igor whose
  append failed takes no item, because its row may never have landed, and another Igor's row
  may have decided meanwhile.
  Evidence: two Igors racing for one probe both took an item, in a test that failed on `main` and that the reviewing agent could not refute, candidate 4 of [adamstallard/igor#226](https://github.com/adamstallard/igor/issues/226)
  Evidence: TLC finds a violation of `ExactlyOneProbe` in the change's model with each of these rules turned off, in the configurations `NoReread.cfg`, `NoSettle.cfg`, `NoOldestDecides.cfg` and `NoFailedTakesNone.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs and requires to fail
- **Rationale: An Igor that bid for a probe and takes no item voids its row.**
  A row nobody works would hold the scope until it lapses. One such row is the loser's, when it
  names an item other than the winner's: the winner's run row ends only rows naming its item,
  so after a run that neither meets nor clears the condition, the loser's row holds the scope
  and the next probe never comes. Another is a row whose append its Igor was told failed, but
  which landed. A void names its row by identifier, not by item, because two Igors that cover
  the same work pick the same item, and a void by item from the loser would end the winner's
  probe and let another Igor probe beside it.
  Evidence: TLC finds a violation in the change's model with each of these rules turned off: of `HeldOnlyByItsProbe` in `NoVoidLoser.cfg` and `NoVoidFailed.cfg`, of `DueProbed` in `NoVoidLoserLiveness.cfg`, and of `ExactlyOneProbe` in `NoVoidById.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs and requires to fail
- **Rationale: The read that decides a probe is fresh, in storage order.**
  Every Igor appends through GitHub's contents API and reads the log back through it. A read
  that missed a row another client had landed would leave an older probe row out of storage
  order, so two Igors could each see their own row as deciding. The deciding read comes a probe
  settle interval, at least 5 minutes, after the reader's own row lands, and so after every row
  that could land ahead of it; the measured reads came within 5 seconds of the write. The
  measurement covers one host, one small repository and one file, and no read earlier than half
  a second after the write returned.
  Evidence: on 2026-12-05, in `adamstallard/igor-throwaway-tests` on a branch since deleted, so the result is checked by repeating these steps, two clients (a user's token and the `igor-generalist` App's) took turns as writer over 60 trials; each write was `appendRecord`'s own append, a GET for content and sha then a PUT with that sha; the other client then read the file through the contents API at the branch ref, through a directory listing compared with the PUT's blob sha as `readLog` does, and through `git/ref/heads/<branch>`, compared with the commit the PUT made, first 0.49 to 0.89 seconds after the PUT returned and again at 1 and 5 seconds; every read showed the write, 0 misses in 180 reads per method, and no append was lost, [GitHub REST: create or update file contents](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)
