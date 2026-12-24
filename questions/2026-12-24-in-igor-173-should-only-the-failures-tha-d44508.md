---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-24"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-24-in-igor-173-should-only-the-failures-tha-d44508.md"
---
## Question
In igor #173, should only the failures that get counted write a `pre-worker` row?

You asked how Igor would otherwise know to set an item aside after repeated failures without a cure key. It would know exactly as it does now: each of those failures still writes a `pre-worker` row, and Igor counts those rows per item.

The change is only for a failure with a cure key, such as a seat whose token isn't set. It never counts against the item, so its `pre-worker` row is written today with a mark that says "skip me". It would write just its run row, which is the row that stops the seat or role:

*A failure that records a cure key writes a run row*: "A run that fails before the worker and records a cure key SHALL write a run row carrying the key and marked `workerless`, as a run that started no worker, besides its `pre-worker` row."

The words "besides its `pre-worker` row" would become "and no `pre-worker` row".
## Answer
> ok let's drop it
