## ADDED Requirements

### Requirement: A two-phase run with nothing to publish hands off on its pull request

Where a revision or phase two of the two-phase workflow (`two-phase-workflow`) on an
open pull request leaves nothing to publish, the reply that `two-phase-workflow` has the Igor post on the pull request it worked on SHALL be
its handoff, posted before it releases the claim, and it SHALL post no handoff on the item,
whatever *An Igor never goes silent on a claimed item* says of where a handoff goes.

#### Scenario: A two-phase run with nothing to publish hands off on its artifact

- **WHEN** a revision or phase two of the two-phase workflow leaves nothing to publish
- **THEN** the Igor replies on the artifact before releasing, and that reply is its handoff, as
  `two-phase-workflow`'s *A revision that changes nothing is answered and handed off* and *A
  phase two that implements nothing hands off* require
- **AND** no separate handoff is posted on the item

### Requirement: A two-phase run that ends without publishing posts only its cause's handoff

When a two-phase run ends without publishing, the Igor SHALL post only the handoff that
`two-phase-workflow`'s *The cause table decides how a run goes on* or *Repeated unfinished ends hand the item off*
gives, where one does. Where neither does, it SHALL post none, although
*An Igor never goes silent on a claimed item* asks for a handoff, and so does `seat-budget` where a
role has no seat left to spend.

#### Scenario: A read refused by the budget ends the run without a handoff

- **WHEN** a two-phase run's worker has committed, and the budget gate does not admit the run's
  consistency read within the hour `two-phase-workflow` has the run wait, because the role's seats are spent until a usage window
  resets
- **THEN** the Igor releases its claim and posts no handoff, on the item or on the pull request

#### Scenario: A run whose script cannot run ends without a handoff

- **WHEN** under `igor serve`, a two-phase run's worker has committed, and spec-check's script
  cannot run
- **THEN** the Igor releases its claim and posts no handoff, on the item or on the pull request,
  and the spec-check condition of `stuck-conditions` reports the missing script instead
