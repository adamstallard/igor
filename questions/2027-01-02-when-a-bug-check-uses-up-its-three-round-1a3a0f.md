---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-02"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-02-when-a-bug-check-uses-up-its-three-round-1a3a0f.md"
---
## Question
When a bug check uses up its three rounds and the last round's fixes haven't been checked, may agents always start one new check on just those fixes, without asking you?

This came up again in #150 (building an approved spec). The unchecked fixes are in the code that decides which of a worker's files get published. Three of them had no second look at all. An agent would check only `src/spec-steps.ts` and `src/loop-tree.ts`.

You were asked the same about #125 and #173, and chose a new check each time.

If that new check also uses up its three rounds, the agent would still stop and ask you.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> yes unless we should be looking for root causes. we should do that together.
