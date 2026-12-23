---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-23"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-23-in-igor-82-stopped-scope-visible-should-9afed2.md"
---
## Question
In igor #82 (stopped-scope-visible), should `igor budget` keep a separate "stopped" line for a seat, or name each open condition on the seat's own line?

The consistency read flagged the stopped state as a mechanism: it is defined by exceptions, so every pairing of states needs a scenario. Three requirements and ten scenarios carry it:

*A seat a condition has stopped reads as stopped*: "Budget reporting SHALL show a seat that an open condition has stopped on a line of the seat's own that says it is stopped, except as *Not every open condition on a seat shows it as stopped* says. The line SHALL give the cure key of each open condition on the seat and what would clear it, and the headroom the seat still has against each reserve that applies to it."

*Not every open condition on a seat shows it as stopped*: "A seat whose open conditions are all of the kind #171 calls read-cleared SHALL be shown as #171 shows a seat with such a condition, naming each open condition, and not as stopped. A seat whose only open condition is its refused credential SHALL be shown as *A seat stopped only by a refused credential keeps that line* says."

*A seat stopped only by a refused credential keeps that line*: "A seat whose only open condition is its refused credential SHALL be shown on the refused-credential line ... not on the line that says it is stopped, because the refused-credential line already says what stopped it."

The simpler form: the seat's line names each open condition, what clears it, and whether it stops the seat; no stopped state. It replaces your decision of 2026-10-19 that a seat's stop goes on its own line. No evidence separates the two forms.
## Answer
> Name each condition; no stopped state (Recommended)
