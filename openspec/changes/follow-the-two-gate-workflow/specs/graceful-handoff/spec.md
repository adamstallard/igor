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


## MODIFIED Requirements

### Requirement: An Igor never goes silent on a claimed item

An Igor that stops claimed work **of its own accord** SHALL post a handoff to the item before
releasing, save in three cases. A stop directed at the Igor releases with a one-line receipt
naming any partial work. A serving process that stops, because it cannot rewrite its serving
record or because another process rewrote it, posts nothing; its successor answers on each claim
(`role-process`). A two-phase run that ends without publishing posts only its cause's handoff
(`two-phase-workflow`).

#### Scenario: Handoff posted on exhaustion

- **WHEN** an Igor exhausts its budget mid-task, in a run other than a two-phase run that ends
  without publishing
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

#### Scenario: A stand-down leaves its claims to the next process

- **WHEN** a serving process stops, with three items claimed, because another process rewrote
  its serving record
- **THEN** it posts nothing on them, and the process that next takes over the role works each
  again or gives it back out loud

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
