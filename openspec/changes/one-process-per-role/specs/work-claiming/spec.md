## ADDED Requirements

### Requirement: A write says what the surface recorded

Where the Igor asks a surface to say or to release something, what the surface's adapter returns
SHALL say what the surface recorded, not merely that no error was raised, because a raised error
cannot tell *this did not happen* from *this happened and the answer was lost*.

#### Scenario: A release whose answer was lost is read back

- **WHEN** the Igor releases a claim and the answer is lost after GitHub removed the label
- **THEN** what the Igor acts on says the label is gone, and it does not report the claim as held

### Requirement: A replaced or cut-off process keeps its workers' claims

As an exception to *A claim that cannot be kept is given back, out loud*, a serving process that
stops its workers because it cannot rewrite its serving record, or because another process wrote
it, SHALL leave their claims in place and say nothing on their items. Another process may already
be working them. The next process to take over the role adopts the claims (`role-process`).

#### Scenario: Workers stopped for an unwritten record keep their claims

- **WHEN** a serving process stops three workers because its last landed record write is 20
  minutes old
- **THEN** the three items keep the role's label, and the process posts nothing on them

## MODIFIED Requirements

### Requirement: Two runs in a row that the surface failed stop a cycle

A run holding a claim that ends because a tracker or code host did not answer, including a
finished run whose release went unanswered, SHALL be distinguishable from a refusal about the item
itself. Each run SHALL count when it ends, toward the cycle then running or, where none is, the
next. A cycle that counts two such runs in a row SHALL stop instead of attempting the rest. A
cycle that met one such run and then ran an item cleanly SHALL NOT be recorded as failed.

#### Scenario: A cycle stops when the surface stops answering

- **WHEN** two runs in a row end because a surface did not answer
- **THEN** the cycle is recorded as failed and the remaining items are not attempted

#### Scenario: One run ending that way does not stop the cycle

- **WHEN** a run ends because a surface did not answer and the next run to end does not
- **THEN** the cycle continues and is not recorded as failed

#### Scenario: A refusal about the item does not stop the cycle

- **WHEN** a claim is refused because the tracker did not record it
- **THEN** the cycle continues to the remaining items

#### Scenario: Runs that end out of order are counted as they end

- **WHEN** the workers in slots 1 and 2 end, one after the other, because GitHub did not answer,
  while a cycle runs
- **THEN** that cycle claims no further item and is recorded as failed

#### Scenario: A failure after a clean run starts the count again

- **WHEN** a run ends because a surface did not answer, the next run to end finishes cleanly, and
  a third ends because a surface did not answer
- **THEN** no cycle is stopped for those runs
