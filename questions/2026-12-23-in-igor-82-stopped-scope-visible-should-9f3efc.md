---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-23"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-23-in-igor-82-stopped-scope-visible-should-9f3efc.md"
---
## Question
In igor #82 (stopped-scope-visible), should the per-kind scenarios for what `igor conditions` lists stay in #82?

*The listing shows each condition as its kind defines it*: "For each open condition, the listing of `igor conditions` SHALL show its cure key, the scope it stops or that it stops nothing, what a person would fix to cure it, its recurrence count where its kind keeps one, and the event that clears it. It SHALL show each as the requirement that defines the condition's kind says."

The consistency read flagged that five scenarios under it restate what #171, #175, #143 and #228 say clears their kinds, so each can drift from its source, and proposed that each kind's own change add its listing scenario. But all four of those changes are built before #82, when `igor conditions` does not exist, so a listing scenario moved into them could not be tested there. That is this repository's build order, not evidence in spec-check's sense, so keeping the scenarios needs your word.
## Answer
> Keep them in #82 (Recommended)
