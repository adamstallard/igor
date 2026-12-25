---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-25"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-25-should-pull-request-143-drop-its-extra-c-69221b.md"
---
## Question
Should pull request #143 drop its extra check of a seat just before Igor uses it again? When a seat is held at its reserve, the amount Igor may use rises as the reset gets closer, and in time passes the last reading. #143 makes Igor check the seat at that moment. But since today it also checks every held seat once an hour, so the last reading is usually less than an hour old anyway. The extra check can also leave a seat held for longer under igor run, which makes no checks.
## Answer
> Drop the extra check (Recommended)
