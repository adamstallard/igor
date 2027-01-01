---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2027-01-01"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2027-01-01-82-what-igor-does-when-it-can-t-run-how-300eee.md"
---
## Question
#82 (what Igor does when it can't run): how long should Igor wait before it tries again after a failed start?

The rules today:
"The systemd unit this repository ships SHALL set Restart=on-failure, RestartSec=30s, [...] so that systemd restarts a crash or an exit 1 after 30 seconds"
"Where IGOR_REFUSAL_WAIT is 1, a failed start SHALL log its reason and then wait 30 seconds before it exits." (Docker Compose)

Both would say 60 seconds instead of 30. You chose 30 for systemd on 2026-10-19. GitHub asks programs to wait at least a minute after it limits them, and a failed start calls GitHub each time. The cost is that under systemd, Igor also comes back 30 seconds later after a crash.
Recorded: adamstallard/igor questions branch (public)
## Answer
> 60 seconds
