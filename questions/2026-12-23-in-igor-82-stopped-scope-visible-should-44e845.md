---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-23"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-23-in-igor-82-stopped-scope-visible-should-44e845.md"
---
## Question
In igor #82 (stopped-scope-visible), should the scenarios that test other changes' start and exit outcomes stay in #82 or move to the changes that build them?

*A process that refuses to start exits with status 78*: "A *start check* is a check that a requirement says refuses a start, run before `igor serve`'s first cycle or, where that requirement says so, before its first model call. A failing start check SHALL log the reason and exit with status 78, a *refusal*, unless a requirement gives the failure status 1, as *A start failed by an outage or a refused credential exits 1* does. Nothing else SHALL exit with status 78."

The consistency read flagged that five scenarios under #82's requirements test another change's outcome: #242's serving-record stop and its exit 1 beside a live process, #174's skills check, and two that only #208 creates (*A configuration refused at a cycle is not a refusal*, *A start that falls back to a configuration that passed is not a refusal*). #208 archives eight places after #82, so those two cannot be tested when #82 is built, and CI fails on a scenario no test tags. The second rests on your decision of 2026-10-18, which would move to #208 with it.

The simpler form keeps the definition of a refusal, status 78 and the exit-1 exception in #82 with the scenarios its own code creates, and each other change states its own status by citing that definition. It gives up reading every start outcome in one place; task 1.3 keeps that list for the implementer.
## Answer
> Move them to their changes (Recommended)
