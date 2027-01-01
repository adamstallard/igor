---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-171-the-bug-checks-on-the-new-code-that-16087f.md"
---
## Question
#171: the bug checks on the new code that reads seat files reached their limit of three rounds, after fixing 23 bugs. The last seven fixes pass their own tests, but no bug check has looked at them. Six are in the code that reads the seat files while Igor runs, and decides when a seat is reported as broken or working again. An earlier bug there could take a good seat out of use for every Igor process. The seventh is the advice to revoke a token that was pasted where a variable's name belongs. Should an agent run a new bug check on those seven fixes only, before you review the code?
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Yes, on those fixes only
