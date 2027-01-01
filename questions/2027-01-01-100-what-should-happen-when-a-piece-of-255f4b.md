---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-100-what-should-happen-when-a-piece-of-255f4b.md"
---
## Question
#100: what should happen when a piece of evidence links to one GitHub repository but names a different one as its source? Igor checks only the source, so a typing mistake could publish private lore.

Example: someone runs `igor create --url https://github.com/acme/private-api/pull/3 --source github:acme/web`. The entry passes, because acme/web is public. Igor today reads the link and would refuse it.

The requirement I'd add: "Where a provenance item's `url` is in a GitHub repository, its `source` SHALL name that repository, compared without regard to letter case. Validation SHALL reject an item whose `source` names anything else."
Recorded: adamstallard/igor questions branch (public)
## Answer
> Reject it when it's written
