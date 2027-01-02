---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-02"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-02-in-150-when-your-review-makes-igor-take-b48f38.md"
---
## Question
In #150, when your review makes Igor take another issue's spec back out of a pull request, should Igor stop treating that spec as part of this issue?

Example: while building `export`, a worker also edits the spec `billing`, which belongs to another issue. You ask for that to be taken out, and Igor does it. But Igor still counts `billing` as part of this issue:
- If `billing` has unfinished tasks, the description wrongly says that this issue stays open because of it.
- If all of its tasks are ticked, Igor archives `billing` in this pull request.

The fix: after the worker finishes, Igor drops a spec that the pull request no longer changes, if this run's worker is the one that took it out. The same bug check would cover it.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Fix it now
