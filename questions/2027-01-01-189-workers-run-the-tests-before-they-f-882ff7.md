---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-189-workers-run-the-tests-before-they-f-882ff7.md"
---
## Question
#189 (workers run the tests before they finish): should Igor keep everything a worker reports, instead of only its last message?

A worker can run something in the background and write its final report before that ends. Claude Code then gives it another turn when the background command finishes. Igor keeps only the last message, so the pull request could say just "The background run has finished; all green" and lose the real report.

A simulated worker showed this. The code is older than #189, but it matters more if workers may use the background freely. The fix would keep the text of each message a worker ends a turn with.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Fix it now in #189
