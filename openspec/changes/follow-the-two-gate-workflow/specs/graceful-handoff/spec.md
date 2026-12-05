## MODIFIED Requirements

### Requirement: An Igor never goes silent on a claimed item

Where an Igor stops work it has claimed **of its own accord** — exhaustion, unrecoverable
failure, or any condition it detects itself — it SHALL post a handoff to the item before
releasing. Silence after a claim MUST NOT be a permitted outcome. The one exception is
a revision or phase two of the two-phase workflow (`two-phase-workflow`) that leaves nothing to
publish: the Igor's reply on its pull request is its handoff, and it posts no handoff on the
item.

**A stop directed at the Igor is exempt:** it releases the claim at once, announced by a stop
receipt, not a handoff. Where partial work product exists, the receipt SHALL name it in one line.

#### Scenario: Handoff posted on exhaustion

- **WHEN** an Igor exhausts its budget mid-task
- **THEN** it posts a handoff to the claimed item before stopping

#### Scenario: A directed stop posts no handoff

- **WHEN** a stop is issued for a claimed item
- **THEN** the claim is released without waiting to compose a handoff

#### Scenario: A directed stop names partial work

- **WHEN** a stop arrives after a draft artifact was already produced
- **THEN** the release message names that artifact
- **AND** it is a single line rather than a full handoff

#### Scenario: Handoff posted on unrecoverable failure

- **WHEN** execution fails in a way the Igor cannot recover from
- **THEN** it posts a handoff rather than leaving the claim silent

#### Scenario: A two-phase run with nothing to publish hands off on its artifact

- **WHEN** a revision or phase two of the two-phase workflow leaves nothing to publish
- **THEN** the Igor replies on the artifact before releasing, and that reply is its handoff, as
  `two-phase-workflow`'s *A revision that changes nothing is answered and handed off* and *A
  phase two that implements nothing hands off* require
- **AND** no separate handoff is posted on the item
