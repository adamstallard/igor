---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-02"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-02-in-150-should-this-rare-bug-be-written-d-a05bdc.md"
---
## Question
In #150, should this rare bug be written down as an issue instead of fixed now?

It takes three things: a pull request edits a spec that was already on `main`, that is the issue's only spec, and a later run takes the edit back out. Igor then forgets that the spec belongs to the issue. The description says the pull request closes the issue, although the spec still has unfinished tasks.

A person still merges, and can reopen the issue. The small fix works for only one run. A lasting one would have Igor record each issue's specs in its commits, which is a bigger change that deserves its own pull request.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> File an issue
