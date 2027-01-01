---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-120-a-run-stops-when-it-can-t-read-a-fi-a08dbd.md"
---
## Question
#120 (a run stops when it can't read a file): the bug check used up its three rounds, and nobody has checked its last fix. Should an agent run a new check on just that fix?

The fix is about 10 lines in src/worktree.ts (isRepository). It handles a worker deleting a file and leaving a separate git repository in its place. Before the fix, Igor published only the deletion. Now it stops the run and names the path.

The three rounds found 8 bugs. A new check on this one function should be quick, and any fix it makes would be one more small commit.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Run a new check on that fix
