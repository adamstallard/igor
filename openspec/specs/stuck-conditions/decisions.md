# stuck-conditions: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A seat's refused credential is a condition on that seat.**
  Nothing on the machine separates a revoked credential from a working one, so the record of runs
  and seat probes the provider refused is the only account of a refused credential, and
  what `/usage` or `claude auth status` reports cannot overrule it.
  Evidence: `claude -p '/usage'` exits zero whatever the token is, and `claude auth status` reports the same fields for a valid `setup-token` and for the string `garbage`, measured in adamstallard/igor#56
- **Rationale: A seat probe counts toward its seat's credential condition, and clears it when it gets an event.**
  A seat probe that gets a `rate_limit_event` shows that the provider accepted the seat's token,
  so it is the provider's verdict on the credential and clears the condition with no item let
  through to confirm it. A probe refused for authentication is the same verdict the other way, so
  it counts as a refused run does, but only while the condition does not yet stop the seat. Once it does,
  only a probe item's run is judged, under *In a stopped scope, only probe runs settle its
  condition*. Before the condition opens, a probe that gets an event sets the count back to zero. If it did not, refusals far
  apart, with successful probes between them, could stop a seat whose token works.
  Evidence: a probe on only a seat's `setup-token` got a `rate_limit_event` while its `init` line reported `apiKeySource` as `none`, so the event is the one sign that the token answered, measured on Claude Code 2.1.303 on 2026-10-18, [the measurement](https://github.com/adamstallard/igor/blob/6ce1c6e1a5bbe7434bcb7dcf4d84999471c34aa7/openspec/changes/read-seat-windows-from-the-stream/design.md)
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
