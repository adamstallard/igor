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

### Requirement: A run whose consistency read waits for budget ends without a handoff

Where the budget gate refuses a run's consistency read or the fix round (`two-phase-workflow`),
or a seat's limit cuts either off, the Igor SHALL release its claim on the item and SHALL post
no handoff, on the item or on the pull request, whatever this capability's *An Igor never
goes silent on a claimed item*, and `seat-budget`'s scenario *Exhausting every seat in a pool
is a handoff*, say. A later cycle
SHALL take a new claim and run the read from its start, on the worker's commit as pushed.

#### Scenario: A read refused by the budget ends the run without a handoff

- **WHEN** a run's worker commit is on the pull request, and the budget gate does not admit the
  read's run
- **THEN** the Igor releases its claim and posts no handoff, on the item or on the pull request

#### Scenario: A fix round cut off ends the run the same way

- **WHEN** a seat's limit cuts off the fix round
- **THEN** the Igor releases its claim and posts nothing

### Requirement: A run whose consistency read could not be made ends without a handoff

Where a run's consistency read could not be made, as `two-phase-workflow`'s *A read that could
not be made is retried, with nothing posted* describes, the Igor SHALL release its claim on the
item and SHALL post no handoff, on the item or on the pull request, whatever *An Igor never
goes silent on a claimed item* says. A later cycle SHALL take a new claim and run the read from
its start.

#### Scenario: A run whose script cannot run ends without a handoff

- **WHEN** a run's worker commit is on the pull request, and spec-check's script cannot run
- **THEN** the Igor releases its claim and posts no handoff, on the item or on the pull request

#### Scenario: A run whose read ended without a report ends the same way

- **WHEN** the read's run ends without a report, and the budget did not end it
- **THEN** the Igor releases its claim and posts no handoff
