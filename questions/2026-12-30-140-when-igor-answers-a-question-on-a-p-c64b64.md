---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-30"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-30-140-when-igor-answers-a-question-on-a-p-c64b64.md"
---
## Question
#140: when Igor answers a question on a pull request, it runs the project's own commands only if every commit is by someone with write access. GitHub reads the author from the commit's email address, which can be faked. A faked commit only gets in if someone with write access pushes it to a branch of the repository, since forks are already excluded. Is that check enough, or must commits also be signed?
Recorded: adamstallard/igor questions branch (public)
## Answer
> The check is enough
