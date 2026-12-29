---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-29"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-29-140-someone-asks-igor-are-you-working-o-f568f4.md"
---
## Question
#140: someone asks Igor "are you working on this?". Igor's "picked this up and is working on it" comment stays on the issue after its run ends, and in a test, once the pull request was open, the model wrongly said yes 5 times out of 5. Warning it in the prompt didn't fix that reliably. Telling it whether a run is under way did: 30 of 30 right. How should Igor know what to answer?
Recorded: adamstallard/igor questions branch (public)
## Answer
> Tell it, and hide old claim comments
