---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-31"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-31-141-the-bug-checks-on-today-s-change-to-31610d.md"
---
## Question
#141: the bug checks on today's change to the closed pull request code reached their limit of three rounds, after fixing four bugs. The last fix, made in the third round, passes its own test and the full test suite, but no bug check has looked at it. It decides which issues Igor looks at again next cycle, and when someone who hands Igor an issue is told that it waits for an open pull request. Should an agent run a new bug check on that fix only, before you review the code?
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Yes, on that fix only
