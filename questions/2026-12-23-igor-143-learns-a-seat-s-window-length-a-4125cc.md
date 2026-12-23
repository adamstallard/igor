---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-23"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-23-igor-143-learns-a-seat-s-window-length-a-4125cc.md"
---
## Question
igor #143 learns a seat's window length and schedule from a probe sent just after a reset. Should that reading count on a seat someone else may have used since the reset?

Requirement *A post-reset probe's reading names the length and schedule* assumes the probe is the window's first use after the reset: a window that starts at first use then reports a reset one length after the probe. Where the owner or a worker run used the seat earlier, the window started at that use, so its reset does not move with the probe's delay, and that is the sign the requirement reads as a fixed schedule.

The Igor records its own runs on a seat but cannot see the owner's use from other devices, so the second option removes the error only for use the Igor recorded.
## Answer
> counting the probe only where no use is recorded is better. Let's go with that
