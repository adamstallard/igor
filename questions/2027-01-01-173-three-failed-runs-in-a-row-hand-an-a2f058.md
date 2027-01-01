---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-173-three-failed-runs-in-a-row-hand-an-a2f058.md"
---
## Question
#173 (three failed runs in a row hand an issue back): the second bug check also used up its three rounds. One small function was rewritten in the last round and not checked again. Should an agent check it once more?

The function is `failedInARow` in `src/failures.ts`, about 10 lines. It counts how many runs of an issue failed in a row, including runs whose record was saved late.

This check found and fixed 6 bugs, and they got milder each round. The last one needed two Igors with the same role, a record that failed to save, and another failure of the same issue. It cost up to two extra tries and never handed an issue back wrongly.

I read the new function and found nothing wrong. The agent broke it on purpose in 8 ways, and a test caught each one. All 1,720 tests pass. The code is not pushed yet, because it waits for this answer.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Check that function once more
