---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-02"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-02-for-82-igor-conditions-and-naming-what-h-467313.md"
---
## Question
For #82 (`igor conditions`, and naming what has stopped in each cycle's report), should the agent run one more bug check, on only the last three fixes?

The first check used up its three rounds and fixed 8 bugs. Three of them had one cause: a report said when Claude's refusal of a seat's login would next be tested, without having what it needed to know that.

The agent has already removed that cause:
- Each cycle's report no longer says when the next test is.
- `igor conditions` says when the waiting time ended, and no longer promises what happens next.
- Only `igor budget`, which reads the seat's usage, says more.

This took code out and changed no rule in the spec. The other five bugs each had their own cause.

Nobody has checked the last round's three fixes yet.
Inquisitor: a person must decide this (required by bug-hunter).
Recorded: adamstallard/igor questions branch (public)
## Answer
> Yes, check those three fixes
