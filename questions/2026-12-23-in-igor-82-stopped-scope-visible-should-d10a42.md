---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-23"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-23-in-igor-82-stopped-scope-visible-should-d10a42.md"
---
## Question
In igor #82 (stopped-scope-visible), should a failed start under the shipped compose file wait a doubling time or a fixed 30 seconds?

Requirement *A failed start's wait doubles, up to 30 minutes*: "Under the shipped compose file, a failed start's wait SHALL last 30 seconds at the first failed start in a row and twice as long at each further one, up to 30 minutes. The count of failed starts in a row SHALL be kept when the container restarts and lost when it is recreated. A start that passes every start check SHALL reset the count. A stop signal SHALL end the wait at once."

The consistency read flagged the count and doubling as a mechanism and proposed a fixed 30-second wait. Measured on 2026-12-23: the doubling design works as written (a file in the container's own filesystem survives every restart and is lost on a recreate). A fixed wait also works, and removes the count file, the reset rule and the scenario *The count of failed starts is kept off every volume*. During a long outage or an unfixed refusal, a fixed wait retries about 2,880 times a day, each attempt logging its reason and calling GitHub; the doubling wait settles at about 48 a day. spec-check keeps a flagged mechanism only on evidence or on your word; the retry count is arithmetic, not a measured failure.
## Answer
> Keep the doubling wait (Recommended)
