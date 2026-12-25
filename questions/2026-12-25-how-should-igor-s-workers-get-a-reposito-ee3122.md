---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-25"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-25-how-should-igor-s-workers-get-a-reposito-ee3122.md"
---
## Question
How should Igor's workers get a repository's CLAUDE.md and AGENTS.md? Today Claude Code loads them into every worker. Pull request #174 turns that loading off, so that an item can't steer a worker by changing its settings, tools, skills or CLAUDE.md. But those two files also hold the team's conventions, and #174 puts nothing in their place, so workers would stop seeing them. You chose to keep CLAUDE.md out on 2026-10-17, when nobody had pointed out that cost.
## Answer
> Igor adds them to the prompt (Recommended)
