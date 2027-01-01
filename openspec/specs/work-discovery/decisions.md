# work-discovery: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A recorded failure carries what a reader who was not there can act on.**
  An Igor runs where nobody is watching, so the cycle record is all that survives a failure. A record
  that held only the caught error's message, such as `triage: fetch failed`, would give a later
  reader no error code, no cause and no place to look. The error object is gone by then, so nothing
  could recover them.
  Evidence: ten places in the code reduced a caught error to one sentence, [#90](https://github.com/adamstallard/igor/issues/90)
- **Rationale: A failure entry holds only named fields.**
  A console prints every property of an error object. For a program that could not be started, those
  include each argument it was to be given. Igor passes the triage program the item's title and body
  and the role's instructions as arguments, so an entry that held what a console prints would put
  them on the state branch.
  Evidence: on Node 26.3.0, printing the error from `spawn` of a program that does not exist showed both the prompt and the system prompt passed to it, measured on 2026-12-24 with the argument list in [src/triage.ts](../../../src/triage.ts)
- **Rationale: Igor writes a failure entry's sentence itself.**
  The alternative is to record the error's message without the parts that quote something private.
  Each place that throws would then have to keep such text out of its message, and one that did not
  would publish it.
  Evidence: the error for a triage answer that holds no verdict quotes the answer's first 200 characters, in [src/triage.ts](../../../src/triage.ts)
  Evidence: the error for a failed credential command quotes the command and what it printed, in [src/budget.ts](../../../src/budget.ts)
- **Rationale: A status a program printed is part of the identity.**
  Igor makes a triage call by starting the program `claude`. Without what it printed, an entry for a
  failed call would say only that it exited with 1, for an expired credential and an outage alike. The program states the cause as values
  too, so the entry can name it and quote no text.
  Evidence: Claude Code 2.1.356, run with a made-up API key and `--output-format json`, exited with 1 and printed `api_error_status` 401 and `api_error_type` `authentication_error`, measured on 2026-12-24 with the arguments in [src/triage.ts](../../../src/triage.ts)
- **Rationale: A failed triage call leaves the candidate in the pool.**
  Discovery offers only items updated after their source's mark. If a candidate whose call failed were
  not carried, the mark would pass it, and nothing about the item would change to bring it back.
  Evidence: a triage call that threw put its candidate only in the cycle's failure list, and the mark passed it, [#78](https://github.com/adamstallard/igor/issues/78)
- **Rationale: A failed candidate is carried by its id.**
  The alternative is to hold the source's mark below the failed candidate. Triage takes
  candidates oldest first, so those decided after the failed one are newer than it, and a mark below
  it is below them too. The next cycle would then triage them again, which uses up its
  calls. Where no candidate decided in the cycle is as new as the failed one, holding the mark has no such
  cost, so in that case the mark is held and the candidate is not carried.
  Evidence: a mark held below candidates already decided cost every cycle as many triage calls as it is allowed, and the backlog never drained, measured in the comment above `survivors.sort(byAge)` in [src/loop.ts](../../../src/loop.ts)
- **Rationale: Carried candidates take their calls in random order.**
  Carried candidates may use at most half of a cycle's calls, the `CARRIED_SHARE` of
  [src/discovery.ts](../../../src/discovery.ts), so some may get none. If the cycle chose the ones with
  the oldest updates, those whose calls always fail would use that half every cycle, and a carried one
  updated later would never be asked about again.
  Evidence: on 2026-12-27, with code that chose the oldest first, where a cycle had one call for carried candidates, one behind another that always failed got no call in 60 cycles, and the test "reaches each of them in time, though the oldest fail every time" failed, in [test/carried-candidates.test.ts](../../../test/carried-candidates.test.ts)
