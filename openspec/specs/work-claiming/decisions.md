# work-claiming: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: Three failed runs in a row hand the item back.**
  Without a count, a failure that always recurs would claim the item and post on it every cycle, for ever. Runs that failed differently are counted together, because matching error messages needs a rule for every part of a message that changes from run to run.
  Evidence: the loop, found by the bug-hunter run on #146, https://github.com/adamstallard/igor/issues/155
  Evidence: 80 clones from one closed port gave 5 different messages for the same failure, since git's message holds the time it took to connect; git 2.56.0 and curl 8.7.1, measured on 2026-12-31, https://github.com/adamstallard/igor/blob/f1f7a367/openspec/specs/work-claiming/decisions.md
- **Rationale: Which failed runs do not count.**
  GitHub sends a 403 both for a rate limit and for a refusal, so the Igor reads a 403's message to tell which it is.
  Evidence: GitHub answers an exceeded rate limit with a 403 or a 429, https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api#exceeding-the-rate-limit
- **Rationale: A failed clone or fetch is checked with the host.**
  git's exit code is the same for every cause, and its message is wording that a release can change. Reading the status from git's HTTP trace also works, but needs rules for proxies and for clones that stall. One request of the Igor's own needs none, and its answer is judged as any other call's is.
  Evidence: a clone exited 128 both from a closed port and for a repository that does not exist, while a request for the repository's `info/refs` page got no answer from the closed port and a 401 for the missing repository; git 2.56.0 and github.com, measured on 2027-01-01, https://github.com/adamstallard/igor/pull/173#issuecomment-8278166106
- **Rationale: Failed runs are counted from the execution log.**
  A count in memory is lost at a restart, which a lasting failure outlives. A count in `deferred.json` can be overwritten by another role's Igor, since that file is written whole.
  Evidence: `appendRecord` sends the version of the file it read, so the code host refuses an append over another writer's, while `writeState` sends the version current when it writes, https://github.com/adamstallard/igor/blob/b84175dc/src/state.ts
- **Rationale: An incomplete log hands nothing back.**
  The count starts again at the row of a run that published, so losing that row would join the failures on either side of it into one count.
  Evidence: a day's file that fails to read comes back as nothing, with no error, https://github.com/adamstallard/igor/blob/b84175dc/src/state.ts
