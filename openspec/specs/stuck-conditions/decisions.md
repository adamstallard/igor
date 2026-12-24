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
- **Rationale: The drafts condition clears when the role's file changes.**
  The condition a draft-only role's handoff opens, under `role:<role>:drafts`, takes no probe. A role that may open only drafts is refused a draft pull request because of something no worker's
  run can change: the role's `allow`, the repository's visibility, or the plan its owner pays
  for. The cure is always a person's action, and the person can tell the Igor by editing the
  role's file, which the Igor already reads from its local copy of the repository holding its roles (on `main`, only at each start, so the person updates that copy and restarts the Igor, and the condition's report and the paused reply to a mention say so). Carrying a hash of the role's file and of the `allow` value it inherits as the condition's
  discriminator lets the first cycle that reads a changed hash clear the condition with a
  `check` row with `met: false`, with no new action on the code host and no new kind of row. The
  row puts the clear in the execution log, which `igor conditions` reads, so the command does
  not show a cured condition as open.
  Rejected: a draft opened and closed in each
  refusing repository at every start, which notifies the repository's watchers and needed rules of its own: #153 would have to exempt its empty commit from signing, #190 to give its body an evidence section, and #242 to run it only in the serving process; a read of each repository's visibility every cycle,
  which misses an owner who moves to a plan that offers drafts on a private repository; and deleting the condition's
  rows by hand, which edits a log every Igor rebuilds its conditions from.
  Known limit: under #242 one process serves a role at a time, but successive processes, as one
  takes over from another, may read copies of the role's file with different contents; a takeover
  may then clear the condition, which opens again only at the next refused draft, after a first
  run's whole worker run. `igor run`,
  which may read uncommitted edits, neither opens nor clears the condition, so it is no such process.
  Evidence: `main`'s `stuck-conditions` says, in *A condition clears by not recurring, and a probe is what observes that*, "A condition carrying a discriminator SHALL also clear the moment its scope yields a different discriminator", [openspec/specs/stuck-conditions/spec.md](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/openspec/specs/stuck-conditions/spec.md#L130-L131)
  Evidence: this condition may never open on github.com. GitHub's [changelog of 2025-05-01](https://github.blog/changelog/2025-05-01-draft-pull-requests-are-now-available-in-all-repositories/) says "You can now create draft pull requests in any repository, public or private, completely free of charge", and [the documentation's commit 740550c8](https://github.com/github/docs/commit/740550c8a8d6ebb6a1cb348c7c32930bd6d3584e) removes the text that limited drafts in private repositories to paid plans. No repository that refuses a draft has been observed, and the condition stays only until task 1.4 of the change `follow-the-two-gate-workflow` tries one.
