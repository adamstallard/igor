---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-113-should-the-lore-workflow-s-first-jo-9ec3d5.md"
---
## Question
#113: should the lore workflow's first job lose its write access?

The workflow that runs after each merge to a lore repository now has two jobs. The first runs Igor and its npm packages. The second has the deploy key and pushes to main.

The first job never sees the key, but it still has GitHub's own temporary token with write access, because Igor uses it to save how far it has read. That was already so before #113. If Igor or one of its packages were compromised, the token could merge an open pull request in the lore repository, or push to any branch that isn't protected.

With read-only access, the second job would save the reading position instead. That takes a small change in src/reconcile.ts, and the workflow takes a little longer after most merges. An agent would test it in Meta-Node/igor-ruleset-test with a temporary deploy key, and delete the key afterwards.
Recorded: adamstallard/igor questions branch (public)
## Answer
> Yes, make it read-only
