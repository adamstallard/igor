## MODIFIED Requirements

### Requirement: An Igor never goes silent on a claimed item

Where an Igor stops work it has claimed **of its own accord**, such as on exhaustion or failure,
it SHALL post a handoff to the item before releasing. On a stop directed at it, the Igor instead
releases at once, with a stop receipt that names any partial work in one line. A serving process
that stops its workers because it cannot rewrite its serving record, or because another process
wrote it, posts nothing. The next process to take over the role, which can be the same one, adopts
the claims (`role-process`).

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

#### Scenario: Workers stopped for an unwritten record leave their claims

- **WHEN** a serving process stops its workers because it cannot rewrite its serving record, with
  three items claimed, each of which the Igor labelled itself (where a person added the label, the
  item is a hand-over, and is not adopted)
- **THEN** it posts nothing on them, and the process that next takes over the role works each
  again or gives it back out loud
