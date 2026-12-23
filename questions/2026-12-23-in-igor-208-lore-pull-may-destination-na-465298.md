---
repository: "adamstallard/igor"
asked_from: "adamstallard/igor"
asked: "2026-12-23"
answered_by: "adamstallard"
authority: "decision"
recorded_in: "questions/2026-12-23-in-igor-208-lore-pull-may-destination-na-465298.md"
---
## Question
In igor #208 (lore-pull), may `destination` name a repository other than the lore repository, the one holding `igor.config.yaml`?

#208 treats them as possibly two. Requirement *A `destination` naming another repository is not fetched*: "A `destination` naming a repository other than the lore repository SHALL be read at the location the configuration gives for it, and SHALL NOT be fetched." Three more requirements write records differently when the lore repository is private and the store public: *Igor judges lore visibility by `visibility-guard`'s rule*, *An unanswered visibility read counts as private*, and *A private lore repository leaves no path in a public store* ("every record this capability writes to the state branch SHALL name a commit only by its id, a seat only by its id and a failed check only by its name, and SHALL hold no path, file content, commit message or text of git's error").

Other specs assume one repository: `role-config` on main and #171 place roles and seats under `destination`, and #220 and #140 call the store and the lore repository one repository. If two are allowed, #208 reads roles and seats from the checkout's repository, so #171 and `role-config` must say that too. If only one is allowed, those four requirements have no case left to cover.
## Answer
> One repository only (Recommended)
