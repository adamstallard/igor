## ADDED Requirements

### Requirement: A two-phase run with nothing to publish hands off on its pull request

Where an unflagged revision or phase two of the two-phase workflow (`two-phase-workflow`) on an
open pull request leaves nothing to publish, the reply that `two-phase-workflow` has the Igor post on the pull request it worked on SHALL be
its handoff, posted before it releases the claim, and it SHALL post no handoff on the item,
whatever *An Igor never goes silent on a claimed item* says of where a handoff goes.

#### Scenario: A two-phase run with nothing to publish hands off on its artifact

- **WHEN** a revision or phase two of the two-phase workflow leaves nothing to publish
- **THEN** the Igor replies on the artifact before releasing, and that reply is its handoff, as
  `two-phase-workflow`'s *A revision that changes nothing is answered and handed off* and *A
  phase two that implements nothing hands off* require
- **AND** no separate handoff is posted on the item

### Requirement: A run that ends without publishing posts no handoff

Where a two-phase run ends without publishing, the Igor SHALL release its claim and post no
handoff, overriding *An Igor never goes silent on a claimed item* and `seat-budget`'s refused-run
handoff, save that it SHALL post what `seat-budget` or `stuck-conditions` requires where a read,
fix round, archive step still refused after its wait, or step put before the push is refused
for a cause needing a person or fails on its seat, and #171's handoff where a seat file's removal
ended the run.

#### Scenario: A read refused by the budget ends the run without a handoff

- **WHEN** a run's worker has committed, and the budget gate does not admit the read's run
  within the hour the run waits, because the role's seats are spent until a usage window resets
- **THEN** the Igor releases its claim and posts no handoff, on the item or on the pull request

#### Scenario: A read no seat can run without a person is the exception

- **WHEN** the budget gate refuses a run's read because every seat the role draws on is passed
  over for an open stuck condition
- **THEN** before it releases its claim the Igor posts on the item whichever handoff
  `seat-budget` or `stuck-conditions` requires for a worker's run refused for that cause, and
  posts none where neither requires one

#### Scenario: A fix round cut off ends the run the same way

- **WHEN** a seat's limit cuts off the fix round, and no seat admits it again within the hour
- **THEN** the Igor releases its claim and posts nothing

#### Scenario: A run whose script cannot run ends without a handoff

- **WHEN** a run's worker has committed, and spec-check's script cannot run
- **THEN** the Igor releases its claim and posts no handoff, on the item or on the pull request

#### Scenario: A run whose read ended without a report ends the same way

- **WHEN** the read's run, asked for no completed report (no step is until a change in force
  asks for one), ends without writing its findings, and neither the budget nor a cut-off from
  outside ended it
- **THEN** the Igor releases its claim and posts no handoff

### Requirement: A refused step before the push ends the run as a refused read does

Where the budget gate refuses, or a seat's limit cuts off, a step's call that a change in force
puts before a two-phase run's push, and no seat admits it before the run's wait ends, or its cause needs a person, the Igor
SHALL end the run as a refused read ends (*A run that ends without publishing posts no
handoff*), save where the commits of an earlier start of the worker passed their step and are pushed alone
(*A refused text of a worker's second work leaves the first work to be published*).

#### Scenario: A refused step after a fix round posts nothing

- **WHEN** a change in force puts a step before a run's push, and the gate refuses that step's
  call for the whole hour the run waits because the seat is at 100% of a window
- **THEN** the Igor releases its claim and posts no handoff, on the item or on the pull
  request

