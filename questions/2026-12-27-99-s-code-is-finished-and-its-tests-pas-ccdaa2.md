---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-27"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-27-99-s-code-is-finished-and-its-tests-pas-ccdaa2.md"
---
## Question
#99's code is finished and its tests pass, but the bug hunt on the part that keeps failed items for a later cycle stopped at its limit of three rounds. All three rounds found bugs there, and the last two fixes have not been read by a fresh bug finder. They cover two processes saving at the same time, and an item edited between two searches. What should happen before you review the code?
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Run a new hunt on those fixes
