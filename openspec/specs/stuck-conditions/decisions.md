# stuck-conditions: constraints, rejected alternatives and rationale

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
- **Rationale: A finish neither ends a condition's count nor clears it.**
  A two-phase run on a condition's probe item writes several rows: first a run row naming the
  item's probe row, then rows for its read, its push and its review request. Under #228's rework
  every row of the probe item's run names its probe rows; the first after a probe row ends that
  probe row and settles the probe, and the later rows, which without that rule would each
  start a cooldown, as a row that meets the condition can, start none. A finish of a waiting run
  writes only later rows of a run already begun, so it clears no condition and ends no
  condition's count of recurrences, with two exceptions. It ends the spec-check key's count
  when the finish itself calls the script and finds it, and the state-directory key's when its
  writes to the held store land, since each of those is what ends that key's count; a start-over is a new run and writes a first row of its own.
  Rejected: a continuation field on those later rows, which #228's rework makes unneeded.
  Evidence: [#228's *A probe row names its bid, and a void row the probe row it ends* at commit 72c97c5c, #228's head when this entry was last checked; task 13.47 checked an earlier rule at c40f219c](https://github.com/adamstallard/igor/blob/72c97c5c241d43b9e69446e375408450be412063/openspec/changes/probe-claim/specs/stuck-conditions/spec.md#L42-L48): every row a probe item's run writes names its probe rows, the first after a probe row ends it, and the rest start no cooldown.
- **Rationale: The drafts condition clears when the role's file changes.**
  The condition a draft-only role's handoff opens, under `role:<role>:drafts`, takes no probe. A role that may open only drafts is refused a draft pull request because of something no worker's
  run can change: the role's `allow`, the repository's visibility, or the plan its owner pays
  for. The cure is always a person's action, and the person can tell the Igor by editing the
  role's file, which the Igor already reads from its local copy of the repository holding its roles (on `main`, only at each start, so the person updates that copy and restarts the Igor, and the report and paused reply say so; #208's task 6 removes the restart wording from the report and the paused reply once the Igor rereads role files each cycle). Carrying the file's hash as the condition's
  discriminator lets `main`'s rule that a changed discriminator clears a condition do the rest,
  with no new action on the code host and no new kind of row.
  Rejected: a drafts probe run, which spent a worker's whole run to see what an edit shows and
  needed exceptions to #228's probe rules in over ten places; a draft opened and closed in each
  refusing repository at every start, which notifies the repository's watchers and needed rules of its own: #153 would have to exempt its empty commit from signing, #190 to give its body an evidence section, and #242 to run it only in the serving process; a read of each repository's visibility every cycle,
  which misses an owner who moves to a plan that offers drafts on a private repository; and deleting the condition's
  rows by hand, which edits a log every Igor rebuilds its conditions from.
  Known limit: two processes serving the role (two hosts, or two of #208's ranks, its processes of one Igor) reading copies of the role's file with
  different contents clear and reopen the condition in turn, at each read of the other copy, and
  each reopening costs a first run's whole worker run before its draft is refused. `igor run`,
  which may read uncommitted edits, neither opens nor clears the condition, so it is no such process.
  Evidence: `main`'s `stuck-conditions` says, in *A condition clears by not recurring, and a probe is what observes that*, "A condition carrying a discriminator SHALL also clear the moment its scope yields a different discriminator", [openspec/specs/stuck-conditions/spec.md](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/openspec/specs/stuck-conditions/spec.md#L130-L131)
  Evidence: GitHub's documentation of [draft pull requests](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/about-pull-requests#draft-pull-requests) says that draft pull requests are available in public repositories with GitHub Free, and in public and private repositories with GitHub's paid plans.
- **Rationale: A failed write to the held store is an occurrence on its instance.**
  A full or read-only state directory fails every two-phase run on its host, and a person
  cures it on that host, so the cure key names the instance and the condition stops that
  instance's new items. It follows the spec-check condition: an occurrence needs no handoff,
  a write that lands ends the count, and a check at a cycle's start (a test write to the held
  store) clears it, with no probe, since an item's run would only meet the same write.
  Rejected: counting each failure as a failed run in #173's breaker, which sets down every item
  the fault meets and leaves the whole backlog deferred after the fault is fixed, and opens no
  condition.
  Evidence: [#173's design.md at commit 71e2c959, lines 259-262](https://github.com/adamstallard/igor/blob/71e2c959/openspec/changes/pre-worker-breaker/design.md#L259-L262) rejects counting a fault every item meets per item for that reason.
