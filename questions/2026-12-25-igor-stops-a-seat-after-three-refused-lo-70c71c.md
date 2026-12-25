---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-25"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-25-igor-stops-a-seat-after-three-refused-lo-70c71c.md"
---
## Question
Igor stops a seat after three refused logins in a row. Suppose two runs are refused, then an ordinary run's worker never gets any answer from the model, for example because the network is down or Igor kills the worker for silence. Today that run sets the count back to zero, though it never tested the login. For probe items, #228's spec already says such a run counts as nothing. For ordinary runs it says nothing, so this would be a new rule, added after your review. Should an ordinary run the model never answered count as nothing too?
## Answer
> Yes, count it as nothing (Recommended)
