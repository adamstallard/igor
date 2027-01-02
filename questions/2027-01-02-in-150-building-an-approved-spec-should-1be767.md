---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-02"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-02-in-150-building-an-approved-spec-should-1be767.md"
---
## Question
In #150 (building an approved spec), should Igor's handoff comment and the pull request's description use the same code to say what happened in a run?

When Igor can't publish a run, it writes a handoff comment on the issue. Today that comment is built separately from the description, though both report the same things: specs left open, edits that were dropped, and what the worker said. So the two drift apart.

That caused 8 of the 9 bugs in the latest bug check. For example, a handoff didn't say that open questions were holding a spec back, though a description would have.

With shared code, a handoff would be one sentence on why nothing was published, followed by the same notes a description gets. A full bug check would follow.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Share the code, then check
