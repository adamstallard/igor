---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-100-each-piece-of-evidence-behind-a-lor-f76558.md"
---
## Question
#100: each piece of evidence behind a lore entry will name its source, such as github:acme/web. Before lore goes into a public repository, Igor checks that every source is public. Some sources it can't check, such as a Jira project, so an operator can list those as public in the configuration. May that list also name GitHub repositories?

The requirement now: "Configuration MAY declare any source public by listing it in `publicSources`, in the same `<host>:<identifier>` form a provenance item's `source` has. The visibility check SHALL count a listed source as public and make no network call for it. A listed source SHALL match only a `source` equal to it."

If you say no, the first sentence gains: "except a `github:` source, which loading the configuration SHALL refuse."

Example: someone lists github:acme/web while it is public, and Acme makes it private in March. With the rule as it is now, Igor still publishes lore from it in April.
Recorded: adamstallard/igor questions branch (public)
## Answer
> No, Igor always asks GitHub
