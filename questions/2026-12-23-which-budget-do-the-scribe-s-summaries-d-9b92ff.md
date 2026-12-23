---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-23"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-23-which-budget-do-the-scribe-s-summaries-d-9b92ff.md"
---
## Question
Which budget do the scribe's summaries draw on? (igor #202, discussion-scribe)

Requirement *A scribe summarises a discussion at intervals or when asked, within a declared budget*: "The scribe SHALL summarise the discussion at intervals, and when a person with authority asks. ... Its summaries SHALL draw on a budget declared for them, and SHALL stop when that budget is spent. A summary is the scribe's own work, posted on its schedule ... which answers nobody, even when a request brought it forward."

#140 defines `conversation_share` for answer-only runs, and a summary is not one. `seat-budget` already bounds everything a role spends by its `budget_share`, and a team can keep a busy channel off its coding seats by giving the scribe's role a seat of its own. An API-key seat paid from a Max plan's credits would need a new kind of seat, because the budget gate reads fullness from an event an API key may not emit, which nothing has measured. Whether to spend API credits on chat roles is a choice about your plan that the specs cannot make.
## Answer
> Role's budget_share (Recommended)
