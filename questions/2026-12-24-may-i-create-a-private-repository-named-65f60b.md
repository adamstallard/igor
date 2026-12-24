---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-24"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-24-may-i-create-a-private-repository-named-65f60b.md"
---
## Question
May I create a private repository named igor-write-test under your GitHub account, to measure whether two simultaneous writes to one branch can both succeed?

igor #242 keeps two processes from serving one role by relying on GitHub to refuse one of two writes sent at the same moment (GraphQL createCommitOnBranch with expectedHeadOid). GitHub documents the check, but nobody has tested two calls at once. #106 has the same unknown for writes through the Contents API with one sha.

The test takes a few minutes, holds only dummy files, and uses your own gh login. I would leave the repository for you to delete.
## Answer
> Yes, create it (Recommended)
