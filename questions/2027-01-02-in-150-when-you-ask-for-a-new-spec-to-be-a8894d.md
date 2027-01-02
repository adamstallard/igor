---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-02"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-02-in-150-when-you-ask-for-a-new-spec-to-be-a8894d.md"
---
## Question
In #150, when you ask for a new spec to be renamed or removed in review, should Igor let the worker do it?

Example: Igor opens a pull request with a new spec called `export`. You ask for it to be called `csv-export`. The worker renames the folder, but Igor thinks the worker deleted `export` by mistake and puts it back. The pull request then holds both, and only a person can remove the old one.

Igor puts specs back to protect ones that are already approved and merged. So I'd limit it to this: a spec that `main` doesn't have yet may be renamed or removed in a revision, as long as the issue still has at least one spec. A spec that a worker archives would still always be put back.

The next bug check would cover it.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Yes, let the worker do it
