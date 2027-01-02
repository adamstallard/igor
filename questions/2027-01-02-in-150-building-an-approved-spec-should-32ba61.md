---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-02"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-02-in-150-building-an-approved-spec-should-32ba61.md"
---
## Question
In #150 (building an approved spec), should the agent run one more bug check, on only the last two fixes?

This check covered the code you had us change: the handoff comment and the description now share their notes. It used up its three rounds and fixed 8 bugs.

Five of them had one cause: Igor shortened or reworded what the worker said about the requirements. Now it quotes the worker's whole answer. The last round tried 200,000 random combinations of worker messages on that code and found nothing wrong.

Nobody has checked the last round's two fixes yet. They are three lines of code:
- when the description leaves out a worker's earlier "yes"
- when a spec that the pull request added still counts as part of its issue
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Yes, check them
