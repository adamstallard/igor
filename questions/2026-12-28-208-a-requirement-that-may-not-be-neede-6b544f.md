---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-28"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-28-208-a-requirement-that-may-not-be-neede-6b544f.md"
---
## Question
#208, a requirement that may not be needed. *Processes apply new commits independently* says: "Each `igor serve` process SHALL apply the newest commit it has fetched at its own cycle start, with no agreement among the processes sharing a lore checkout or a lore repository about which commit applies. Two roles' processes MAY run on different commits until each has fetched and started a cycle." Two other requirements already lead to this: *Each process keeps a fetched ref and an applied ref* and *A cycle start applies what passes and refuses what fails*. Keep it or cut it?
Recorded: adamstallard/igor questions branch (public)
## Answer
> Cut it
