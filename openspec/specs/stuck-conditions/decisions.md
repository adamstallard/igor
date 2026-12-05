# stuck-conditions: constraints, rejected alternatives and rationale

## Constraints
- **Constraint: a change that removes the worker's run ceiling gives the probe a lapse rule of its own, which every Igor in the scope applies alike from the log.**
  Because: a probe row lapses once older than the run ceiling plus an hour, so without the ceiling a live probe row has no bound and a dead one holds the scope for good.
  Evidence: the lapse bound is the run ceiling plus an hour, [`SWEEP_AFTER_MS` in src/sweep.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/sweep.ts#L25)
  Holds while: the probe's lapse bound is derived from the worker's run ceiling.
  Paths: src/sweep.ts, src/conditions.ts, src/execute.ts
- **Constraint: only a bid for a stuck condition's probe writes a probe row; a seat probe writes none.**
  Because: a seat probe is one minimal model call on a seat's token that spends no item, and a probe row it wrote would hold a stopped scope as if an item were being probed.
  Evidence: `read-seat-windows-from-the-stream` records each seat probe on a spend row marked as a seat probe, in its requirement *Every seat probe is recorded as spend on the seat it read*, [adamstallard/igor#143](https://github.com/adamstallard/igor/pull/143)
  Holds while: seat probes are recorded as spend rows, apart from the condition rows the loop appends.
  Paths: src/conditions.ts, src/budget.ts, src/wiring.ts

- **Constraint: a change to `SWEEP_AFTER_MS` keeps it at least 5 minutes beyond the longest a live probe row can last.**
  Because: the probe's lapse bound is that constant, which `task-execution` derives from a tree's life alone, without the probe and claim settle intervals a live probe row also waits through, and the 5 minutes cover the clock skew allowed between hosts.
  Evidence: the probe's lapse and the tree sweep share one constant, [`SWEEP_AFTER_MS` in src/sweep.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/sweep.ts#L25)
  Holds while: the probe's lapse bound is `SWEEP_AFTER_MS`.
  Paths: src/sweep.ts

## Rejected
- **Rejected: a conditional probe-row append, refused if the state branch moved since the read that decided.**
  Facing: a probe-row write stamped just before midnight, which the store accepts into the earlier day's partition after its Igor gave up on it, is filed ahead of a row already read as deciding, and may give a second probe by a path not yet established.
  Lost because: every write to the state branch by any role moves its one ref, and two concurrent writes to different paths conflict on that ref, so on a busy fleet a probe append would be refused for unrelated writes and each retry would need a new deciding read, [the 409 measurement in adamstallard/igor#179](https://github.com/adamstallard/igor/blob/7eacf627c5762dbee331011f60538a39d9c7acaf/openspec/changes/concurrent-instances/proposal.md#L136-L139).
  Instead: the oldest unended probe row decides on a re-read after the probe settle interval, and a second probe at midnight, should one follow, is accepted at the cost of an extra worker run against a fault that is probably still there; revisit this if the log ever shows a double probe, two probe rows for one cooldown that each led to a run.
  Paths: src/conditions.ts, src/wiring.ts, src/state.ts

- **Rejected: a designated prober, such as the lowest-named role, as the only Igor that takes a scope's probe.**
  Facing: two Igors in one scope both taking the probe item.
  Lost because: a seat's scope spans roles and nothing in Igor's specs or code tells one role's process whether another role's is alive, so a dead designee would hold every probe until somebody noticed, [adamstallard/igor#241](https://github.com/adamstallard/igor/issues/241).
  Instead: every Igor may bid, and the oldest unended probe row decides.
  Paths: src/conditions.ts, src/wiring.ts
- **Rejected: taking the log's order from the state branch's commit history rather than its files.**
  Facing: the midnight gap, where a row filed late into the earlier day's file is read ahead of rows already read.
  Lost because: every reader of the log, spend attribution and condition rebuilds included, reads it through `readLog`'s day files, so the change would reorder rows for all of them to close a gap the probe accepts, [`readLog` in src/state.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/state.ts#L188-L215).
  Instead: storage order is each day file's line order, earlier days first.
  Paths: src/state.ts, src/conditions.ts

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
  A row nobody works would hold the scope until it lapses. One such row is the loser's: the
  winner's run row names the winner's probe row and ends only that one, so after a run that
  neither meets nor clears the condition, the loser's row holds the scope and no next probe comes
  until that row lapses. Another is a row whose append its Igor was told failed, but which landed.
  A void names its row by identifier, not by item, because two Igors that cover the same work pick
  the same item, and a void by item from the loser would end the winner's probe and let another
  Igor probe beside it.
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
- **Rationale: A condition is rebuilt from the execution log alone.**
  A lock file per condition, created only if absent, would decide a probe in one step, but it is
  condition state kept apart from the log, which a reader can find disagreeing with the log with
  no way to tell which is right. Creating it only if absent also needs a conditional write to the
  state branch, which any other role's write refuses on a busy fleet.
  Evidence: two concurrent writes to different paths on one branch conflict on the branch ref, [the 409 measurement in adamstallard/igor#179](https://github.com/adamstallard/igor/blob/7eacf627c5762dbee331011f60538a39d9c7acaf/openspec/changes/concurrent-instances/proposal.md#L136-L139)
- **Rationale: Every Igor in a scope judges a probe row's lapse alike, from the log.**
  Igors that disagree on a lapse disagree on which row decides. Igors whose clocks differ can
  still disagree about a row near its lapse bound, but that only delays a probe. This requirement
  keeps the bound at least 5 minutes past the longest a live row can last, as the `probe-claim`
  change's measurement task checks, and Igors' clocks agree within those 5 minutes, so no Igor
  reads a live row as lapsed. A row near its bound is therefore dead, and an Igor that still
  counts it as holding only takes no item.
  Evidence: the lapse bound is the run ceiling plus an hour, counted from the row's own time, [`SWEEP_AFTER_MS` in src/sweep.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/sweep.ts#L25)
- **Rationale: An item that would probe several conditions bids for them one at a time.**
  Igors that bid for every key at once and judge their rows only once all have landed can each
  win one key, void every row, and do the same at the next probe without end, so no probe is
  ever taken. Bidding in key order, appending the next key's row only once its row for the previous key decides,
  lets some Igor win every key it bids for, as processes taking locks in one fixed order do.
  Evidence: TLC finds a violation of `DueProbed` in the change's model of several keys, `ProbeClaimKeys.tla`, with ordered bidding turned off, in `NoOrderedKeys.cfg`, and finds no violation of `DueProbed` or `OnePerKey` with it on, in `ProbeClaimKeys.cfg` and `ProbeClaimKeysWide.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs
