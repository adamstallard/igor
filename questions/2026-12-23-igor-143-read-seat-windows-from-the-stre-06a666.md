---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-23"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-23-igor-143-read-seat-windows-from-the-stre-06a666.md"
---
## Question
igor #143 (read-seat-windows-from-the-stream) and #150 (follow-the-two-gate-workflow) disagree about a run already under way when a seat's reading reaches its reserve line. Which holds for a two-phase run?

#143, requirement *Reaching the line ends no worker run under way*: "A reading at or past the line SHALL NOT end a worker run already under way on the seat: the line decides only whether work starts."

#150, requirement *At the reserve line a run goes on only by an admitted call*: "Where a seat's reading is at or past its reserve line, the gate SHALL refuse a two-phase run's next model step on that seat as it would a new run, unless `seat-budget`'s *A call admitted with the run before it may spend into the reserve* admits the step. A run refused for the hour it may wait ends unpublished, so the line ends work an item's run has begun: an exception to #143's *Reaching the line ends no worker run under way*, read as covering an item's whole run."

Under #150 the worker's session finishes, but the read that follows it is a new model step: if the seat stays at the line for an hour, the run ends with its work unpublished and starts over later. Fix rounds after a read are admitted into the reserve; the first read is not.
## Answer
> #150's exception stands (Recommended)
