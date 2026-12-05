## ADDED Requirements

### Requirement: A two-phase run with nothing to publish hands off on its pull request

Where a revision or phase two of the two-phase workflow (`two-phase-workflow`) leaves nothing to
publish, the reply that `two-phase-workflow` has the Igor post on its pull request SHALL be
its handoff, posted before it releases the claim, and it SHALL post no handoff on the item.

#### Scenario: A two-phase run with nothing to publish hands off on its artifact

- **WHEN** a revision or phase two of the two-phase workflow leaves nothing to publish
- **THEN** the Igor replies on the artifact before releasing, and that reply is its handoff, as
  `two-phase-workflow`'s *A revision that changes nothing is answered and handed off* and *A
  phase two that implements nothing hands off* require
- **AND** no separate handoff is posted on the item
