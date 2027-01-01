---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-125-igor-publishes-only-what-the-worker-5269fa.md"
---
## Question
#125 (Igor publishes only what the worker changed): the bug check used up its three rounds, and its last fix was not checked by a new round. Should an agent run a new check on just that fix?

The fix is in src/github-adapter.ts. It deletes three lines that refused a resolved merge in which no file changed. Without it, Igor could not publish a merge where the worker correctly kept every file as the pull request had it.

A test failed before the fix and passes after it. The full test suite then passed on macOS and Linux, and the real code resolved a conflict this way in igor-throwaway-tests. The three rounds found and fixed 6 bugs.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Run a new check on that fix
