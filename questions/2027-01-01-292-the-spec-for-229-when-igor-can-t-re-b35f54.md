---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-292-the-spec-for-229-when-igor-can-t-re-b35f54.md"
---
## Question
#292 (the spec for #229): when Igor can't resolve a merge conflict in its own pull request, who should its message mention first?

The spec counts this as a failed run, so the operator comes first, as your October decision says for failures. But the person on the issue often knows better which side of the conflict is right.

Example: Igor's pull request for maya's issue conflicts with main, and the worker leaves a conflict unresolved. Olivia runs this Igor.
Recorded: adamstallard/igor questions branch (public)
## Answer
> The people on the issue
