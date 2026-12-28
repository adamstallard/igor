---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-28"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-28-208-a-crash-just-before-igor-tells-a-se-f59010.md"
---
## Question
#208, a crash just before Igor tells a seat's owner that their seat file changed. Igor first saves a record of the notice, so that only one process posts it, then posts the notice. A scenario accepts the gap between the two: "WHEN a process creates a notice's record and crashes before it posts the notice, THEN no process posts that notice." The gap is normally a moment, but lasts longer while GitHub is failing and the post is being retried. Accept a lost notice in that case?
Recorded: adamstallard/igor questions branch (public)
## Answer
> Accept it
