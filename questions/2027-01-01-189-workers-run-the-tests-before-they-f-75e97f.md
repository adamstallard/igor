---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-189-workers-run-the-tests-before-they-f-75e97f.md"
---
## Question
#189 (workers run the tests before they finish): what should we do about commands that may keep running after Igor stops a worker?

Claude Code seems to start each command separately from the worker. When Igor stops a worker that hangs, a command it started may run on and still write files. A simulated worker showed this. Nobody has confirmed it with a real one, and #189 doesn't cause it.

#175 already covers this: each worker gets its own Linux user, and Igor stops everything that user is running. Its spec is ready for your review.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Leave it to #175
