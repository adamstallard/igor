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
  [src/discovery.ts](../../../src/discovery.ts), so some may get none. Suppose the cycle
  chose the ones with the oldest updates, and the calls for those always failed. Where they were enough
  to use up that half, they would use it every cycle, and a carried candidate whose last update is more
  recent than theirs would never be asked about again.
  Evidence: on 2026-12-27, with code that chose the oldest first, where a cycle had one call for carried candidates, and the call for the oldest of them always failed, a more recently updated one got no call in 60 cycles, and the test "reaches each of them in time, though the oldest fail every time" failed, in [test/carried-candidates.test.ts](../../../test/carried-candidates.test.ts)
- **Rationale: Watermarks reduce reconsideration without governing it.**
  The watermark only saves calls: it keeps items already decided about from being triaged again. So a
  role's watermark passes an item its lane rejected, as it passes any item the cycle skipped. If it
  stayed below such an item, a role whose lane rejects much of what its query returns would triage again,
  every cycle, each item newer than the oldest rejected one.
  Evidence: a watermark held below candidates already decided, as a rejected item is, cost every cycle as many triage calls as it is allowed, and the backlog never drained, measured in the comment above `survivors.sort(byAge)` in [src/loop.ts](../../../src/loop.ts)
- **Rationale: A role's watermark is its own.**
  The lane runs after discovery. With one watermark for all roles, the first role to run moves it past
  the items its lane rejects, and no other role is offered them. Having each role use a query of its own
  instead would not do, because a lane can select by path and GitHub's issue search cannot.
  Evidence: with one watermark per source, an item that one role's lane skips is not offered to a second role polling that source until something updates it, found by reading the code, [#104](https://github.com/adamstallard/igor/issues/104)
  Evidence: GitHub's search qualifiers for issues and pull requests include none for the paths a pull request changes, [GitHub's documentation](https://docs.github.com/en/search-github/searching-on-github/searching-issues-and-pull-requests)
- **Rationale: Each role's discovery state is in its own file.**
  The alternative is one file for all roles, with the role's name in each key. Every save would then
  write every other role's watermarks and carried candidates again, so a fault in one role's save, or
  damaged content in the file, would lose the discovery state of every role.
  Evidence: a write through GitHub's contents API sends the file's whole new content, [GitHub's documentation](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)
- **Rationale: A save applies only its own cycle's changes.**
  A cycle may save hours after it first read the file, and another process of the role may have saved in
  between. The alternative is to work only from what the cycle read when it began. Suppose another process
  then begins to carry a candidate, and this cycle decides about it. Under that
  alternative the save would leave the candidate carried, because the cycle had not read that it was.
  Evidence: on 2026-12-27, with code that worked from the ids it read at its start, a skipped candidate stayed carried, and the test "clears where another process began to carry it during the cycle that skipped it" failed, in [test/carried-candidates.test.ts](../../../test/carried-candidates.test.ts)
- **Rationale: A cycle that fails to read its file saves nothing.**
  A cycle reads the file when it begins, and again when it saves. If the second read failed and the save
  took the file for empty, it would replace the stored watermark with one that can be past an item that
  another process had left waiting. No cycle would then offer that item until something updates it.
  Where only the read at the start fails, refusing to save is a second safeguard. Such a cycle runs as a
  first run does, offering only recent items, and *A save applies only its own cycle's changes* already
  keeps its watermark below each item that it did not offer and that is newer than the stored watermark.
  The alternative is to let that cycle save. No item is known to be lost that way, so what would settle the
  choice is the cost of refusing: for as long as the read at the start keeps failing, every cycle triages
  the same recent items again. How often that read fails where Igor runs is not yet known.
  Evidence: in a model of the file, TLC, the TLA+ model checker, found that one save which takes a file it failed to read for an empty one is enough to leave an item that no later cycle offers to triage, measured on 2027-01-01 with [UnreadAsEmpty.cfg](model/negative/UnreadAsEmpty.cfg)
  Evidence: where only reads at the start of a cycle failed and those cycles saved, TLC found no item lost in any state of two processes that run two cycles each, measured on 2027-01-01 in two runs with `RefuseUnreadFirst` set to `FALSE`: one of [RoleFile.cfg](model/RoleFile.cfg), which has three items and no edits, and one of [RoleFileEdits.cfg](model/RoleFileEdits.cfg), which has two items and two edits in all
