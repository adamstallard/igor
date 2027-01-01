---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-125-igor-publishes-only-what-the-worker-53bda4.md"
---
## Question
#125 (Igor publishes only what the worker changed): the bug check used up its three rounds, and nobody has checked its last fix. Should an agent run a new check on just that fix?

The fix is in two functions in src/worktree.ts (unchanged and kept). They decide whether a file left from a merge counts as the worker's choice. The fix mostly deletes code: an earlier version guessed from file contents whether a merge was still going on, and could publish an abandoned merge as if it were finished.

The three rounds found and fixed 5 bugs, and 3 of them came from that guessing. A mistake in this part could lose someone's edit. Any fix the new check makes would be one more small commit.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Run a new check on that fix
