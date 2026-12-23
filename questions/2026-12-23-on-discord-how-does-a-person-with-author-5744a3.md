---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-23"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-23-on-discord-how-does-a-person-with-author-5744a3.md"
---
## Question
On Discord, how does a person with authority approve a decision record or confirm work the scribe proposes to file? (igor #202, discussion-scribe)

Requirement *Each decision is one MADR, accepted only on approval*: "The scribe SHALL write a MADR as `proposed`. It SHALL mark the MADR `accepted` only when a person with authority over the repository holding the MADR, under `directed-interaction`'s rule, approves it, and SHALL record who approved."

Requirement *The scribe files work only after a person with authority confirms it*: "The scribe SHALL suggest each issue or OpenSpec change in the discussion, and SHALL file it only after a person with authority, under `directed-interaction`'s rule, confirms it."

Neither says what counts as approving. #257 already has an Igor act on a reply from someone with write access that names an option, such as `2b`, matched against a stored record of the question. The inquisitor's answer service is the other existing mechanism: its relay posts the person's answer and logs it on the questions branch. The evidence does not separate these two. Nothing blocks on this today; it is needed before #202's phase two.
## Answer
> Reply naming an option (Recommended)
