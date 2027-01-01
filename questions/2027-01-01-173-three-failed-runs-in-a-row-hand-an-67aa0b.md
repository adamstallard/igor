---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-173-three-failed-runs-in-a-row-hand-an-67aa0b.md"
---
## Question
#173 (three failed runs in a row hand an issue back): the bug check used up its three rounds, and its last fixes were not checked by a new round. Should an agent run a new check on just those fixes?

The three rounds found and fixed 10 bugs. But one fix from round 1 caused a worse bug, which round 2 found, and both bugs found in round 3 were in round 2's fixes. So the newest fixes are worth a look.

Most of the trouble is in one place: what Igor does when a run's record is saved late, for example because GitHub was down when the run ended. The newest fixes are there, and in how Igor removes its label from an issue.

All 1,709 tests pass. The code is not pushed yet, because it waits for this answer.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Run a new check on those fixes
