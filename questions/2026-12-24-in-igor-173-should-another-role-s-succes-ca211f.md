---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-24"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-24-in-igor-173-should-another-role-s-succes-ca211f.md"
---
## Question
In igor #173, should another role's successful run lift a set-down? A set-down is the deferral after three identical failures on an item.

*Another role's successful run lifts a set-down*: "As an exception to `work-triage`'s *An item handed back is not re-worked until something answers*, a set-down SHALL also lift when another role's run on the item succeeds, such as one that opened a pull request for it. This SHALL apply once a role can tell the post or pull request such a run leaves from anything else that other role posts."

You reviewed this as #173's decision 8. Since then #141 says only a person with write access lifts a deferral, and issue #155 says #173 must drop the exception or you must confirm it.

Dropping it makes the two agree and removes task 3.7, which rests on an unmeasured fact: how to recognise another role's successful run. The cost is that a person must answer before the item is tried again, even after another role made progress on it.
## Answer
> Keep the exception
