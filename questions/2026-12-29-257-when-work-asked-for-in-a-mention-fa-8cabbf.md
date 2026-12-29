---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-29"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-29-257-when-work-asked-for-in-a-mention-fa-8cabbf.md"
---
## Question
#257: when work asked for in a mention fails because of a problem on Igor's side, such as a command it isn't allowed to run, the mention waits and Igor tries again. Igor stops a role only after three such failures in a row, and a success on another issue resets that count. So one mention could be retried forever, leaving a comment on the issue each time. Should a mention have its own limit?
Recorded: adamstallard/igor questions branch (public)
## Answer
> Yes, three tries, then say so
