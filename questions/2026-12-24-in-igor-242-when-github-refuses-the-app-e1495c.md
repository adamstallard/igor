---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-24"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-24-in-igor-242-when-github-refuses-the-app-e1495c.md"
---
## Question
In igor #242, when GitHub refuses the App's credential for 20 minutes, should `igor serve` exit, or stay up with its workers stopped?

*A serving process that cannot rewrite its record stops its workers*: "Where a serving process's last landed record write was sent 20 minutes ago, it SHALL stop every worker at once, post nothing, leave its claims for the next serving process to adopt, and exit with status 1. Its timer SHALL check at every firing, and the process SHALL check before every claim, publication or post, measuring age on a clock that counts time the host was suspended. A starting process watches for 30 minutes, so this process stops first."

If the credential stays refused, the service manager restarts it, it fails again, and that loop alerts nobody. `surface-adapter`'s *A credential refused mid-run stops new work and recovers* says the opposite: the process keeps running.

Staying up still prevents two processes serving one role: the workers stop, and the process takes over again through the normal startup guard once a token is issued. That variant is not yet modelled in TLA+; the model would be extended first.
## Answer
> Stay up, workers stopped (Recommended)
