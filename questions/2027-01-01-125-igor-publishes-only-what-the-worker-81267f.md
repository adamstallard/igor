---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-125-igor-publishes-only-what-the-worker-81267f.md"
---
## Question
#125 (Igor publishes only what the worker changed): should the spec also cover a file that both branches renamed differently?

Example: Igor's branch renames a.ts to b.ts, main renames it to c.ts, and the worker keeps b.ts as it is. Igor has to record that the worker chose b.ts, or it would think the conflict was abandoned.

The code already does this, and so does task 4.2. But the scenario "A conflict left as the artifact's branch had it" only covers a file the base branch deleted.

Its WHEN now starts: "the base branch deleted a file that the artifact's branch changed, so that the merge leaves the path in conflict"

It would start: "the base branch deleted a file that the artifact's branch changed, or each side renamed it differently, so that the merge leaves the path in conflict"

The rest of the WHEN would say that the worker leaves the file at the name Igor's branch gave it, and declares a revert where keeping it undoes a change on the base branch. The THEN stays the same.
Recorded: adamstallard/igor questions branch (public)
## Answer
> Add it to the scenario
