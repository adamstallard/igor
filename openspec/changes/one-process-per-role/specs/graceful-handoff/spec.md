## ADDED Requirements

### Requirement: A process that cannot keep its role posts no handoff

As an exception to *An Igor never goes silent on a claimed item*, a serving process that stops its
workers because it cannot rewrite its serving record, or because another process wrote it, SHALL
post no handoff on their items, because another process may already be working them. The process
that takes over the role adopts the claims (`role-process`). That is the process that wrote the
record or, where none did, the next to take over, which can be the stopped one.

#### Scenario: Workers stopped for an unwritten record leave their claims

- **WHEN** a serving process stops its workers because it cannot rewrite its serving record, with
  three items claimed, each of which the Igor labelled itself (where a person added the label, the
  item is a hand-over, and is not adopted)
- **THEN** it posts nothing on them, and the process that next takes over the role works each
  again or gives it back out loud
