---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-23"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-23-igor-137-carry-what-a-tree-holds-adds-th-4d6e7a.md"
---
## Question
igor #137 (carry-what-a-tree-holds) adds this requirement. Keep it or drop it?

"Nested working content stops a run that lost its claim. As an exception to *Work finished before a claim is lost is offered, not discarded*, a run that lost its claim SHALL publish nothing where a nested repository it changed, which the index has no gitlink for, holds working content: a file, ignored or not, that the repository's checked-out commit lacks or holds differently. A draft would offer the work without files the worker wrote."

Without it, the run's work is offered as a draft that leaves the nested repository out and names its path and kind. The worker's tree is released either way, so the nested files are lost either way. No stop for this case is in force on main; #175 adds one later for its own reason.
1. Drop it; offer the draft (Recommended)
2. Keep it; publish nothing
Recorded: adamstallard/igor questions branch (public)
## Answer
> Drop it; offer the draft (Recommended)
