---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-30"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-30-140-the-bug-checks-on-the-new-mention-c-0e1ab2.md"
---
## Question
#140: the bug checks on the new mention code reached their limit of three rounds, after fixing 39 bugs. The last four fixes haven't been checked by anyone. Most of the late bugs had two causes: comparing facts read at different times in a cycle, and treating something as saved before the save succeeded. Should an agent run a new bug check on those two causes and the four fixes before you review the code?
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Yes, on those only
