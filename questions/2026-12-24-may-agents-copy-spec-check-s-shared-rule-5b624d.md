---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-24"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-24-may-agents-copy-spec-check-s-shared-rule-5b624d.md"
---
## Question
May agents copy spec-check's shared rules into igor's `openspec/config.yaml` word for word, keeping whatever the cold read stops on in that copied text?

The copy must match shared-skills' openspec-rules.yaml, so it can't be reworded in igor. The first cold read stopped at 7 places. Shared-skills reworded them and merged that, and a second reader then stopped at 8, most of them different, such as «The one exception is for order.» and «once your branch holds that change's result».

Until it is copied, igor's rules still ask for a `Builds on:` line for every change a proposal relies on, where CI now needs one only for a requirement it modifies, removes or renames. Extra lines still pass, so nothing breaks. Shared-skills #169 would make this question go away once it is built.
## Answer
> Yes, keep the copy exact (Recommended)
