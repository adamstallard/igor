---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-143-seat-usage-when-a-seat-s-login-toke-7984a2.md"
---
## Question
#143 (seat usage): when a seat's login token is missing on the server, should Igor skip that seat?

The spec and the code disagree. The spec's requirement "A seat whose token is missing is reported unreadable" says: "An unreadable seat SHALL be judged on its recorded observations". So Igor could pick the seat if its earlier usage readings look fine.

The code skips the seat, and the guide in `docs/seats.md` says so too.

A seat with no token can't run a worker. If Igor picked it, it would claim an issue, fail to start the worker, and could do the same again later.
Recorded: adamstallard/igor questions branch (public)
## Answer
> Skip it, and correct the spec
