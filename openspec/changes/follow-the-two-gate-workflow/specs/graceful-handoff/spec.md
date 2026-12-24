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

When a two-phase run ends without publishing, the Igor SHALL post the handoff, if any, that
`two-phase-workflow`'s *A run that ends without publishing is started over* allows for the cause,
and no other: an exception to *An Igor never goes silent on a claimed item*.

#### Scenario: A read refused by the budget ends the run without a handoff

- **WHEN** a two-phase run's worker has committed, and the budget gate does not admit the run's
  consistency read within the hour `two-phase-workflow` has the run wait, because the role's seats are spent until a usage window
  resets
- **THEN** the Igor releases its claim and posts no handoff, on the item or on the pull request

#### Scenario: A read no seat can run without a person gets its cause's handoff

- **WHEN** the budget gate refuses a two-phase run's consistency read because an open stuck
  condition stops every seat the role draws on
- **THEN** before it releases its claim the Igor posts on the item whichever handoff
  `seat-budget` or `stuck-conditions` requires for a worker's run refused for that cause, and
  posts none where neither requires one

#### Scenario: A fix round cut off ends the run without a handoff

- **WHEN** a seat's limit cuts off a two-phase run's fix round, the worker run that fixes what
  its consistency read found, and no seat admits it again within the hour
- **THEN** the Igor releases its claim and posts nothing

#### Scenario: A run whose script cannot run ends without a handoff

- **WHEN** a two-phase run's worker has committed, and spec-check's script cannot run
- **THEN** the Igor releases its claim and posts no handoff, on the item or on the pull request,
  and the spec-check condition of `stuck-conditions` reports the missing script instead

#### Scenario: A read that wrote no findings report ends the run without a handoff

- **WHEN** a two-phase run's consistency read ends without writing its findings report, and neither the budget nor
  a cut-off from outside ended it
- **THEN** the Igor releases its claim and posts no handoff
