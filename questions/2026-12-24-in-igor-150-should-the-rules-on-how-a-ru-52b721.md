---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-24"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-24-in-igor-150-should-the-rules-on-how-a-ru-52b721.md"
---
## Question
In igor #150, should the rules on how a run waits and ends become one table?

Eleven requirements each say, for one step or one cause, whether a run waits, what it posts and how it ends. Nine of the last read's 41 findings come from them disagreeing, and six are still open. For example:

*A step refused for a seat waits in its process up to an hour*: "... or the archive step for any cause, the run SHALL keep its claim and tree, and retry the gate for up to an hour from its first refusal ... After that, or where every seat the role draws on resets only after the hour, the run SHALL end without publishing."

*A refused read waits in silence only where the wait ends by itself*: "... Where every seat needs a person, or the step fails on its seat, ... the run ends without publishing at once, unless the refused step is the archive step, which waits first."

The table would have one row per cause: clears by itself, needs a person, removed seat file, a person's stop, a condition's stop, lost claim, dying process. Each row gives the wait, the post and the end, and every step follows it.

The behaviour change: the archive step loses its one-hour wait when the cause needs a person, so that run ends at once and its work is redone.
## Answer
> Build the table (Recommended)
