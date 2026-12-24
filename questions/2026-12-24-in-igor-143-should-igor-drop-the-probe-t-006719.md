---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-24"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-24-in-igor-143-should-igor-drop-the-probe-t-006719.md"
---
## Question
In igor #143, should Igor drop the probe that measures how long a seat's usage window lasts?

*A seat probe just after a reset measures its window*: "Per seat and window type, the Igor server SHALL make a seat probe, the *post-reset probe*, ten minutes after a reset it knows of: until that type's length and schedule are measured, then about weekly. The delay differs only for the second probe that *A reading that matches no known length waits for a second probe* requires."

You asked whether dropping it simplifies the spec and the code. It does both. In the spec, 8 of 79 seat-budget requirements go, with 17 scenarios and about 165 of 1,588 lines. In the code, none of it built yet, there is no probe timed after each reset, no second probe at another delay, and no window lengths measured and stored per seat: the lengths stay as two constants. The code that makes a probe call stays, because Igor still probes a seat nobody has read, or one crossing its reserve line.

What it gives up: Igor would not notice by itself that the provider changed a window's length. The provider's help page states them: a session lasts five hours from first use, and a week is seven days on a fixed schedule.
## Answer
> Drop the probe (Recommended)
