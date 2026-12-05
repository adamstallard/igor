## ADDED Requirements

### Requirement: A spec-check script that cannot run is an occurrence without a handoff

`two-phase-workflow` has the loop record, with no handoff posted, that spec-check's script
could not run, under one cure key, and that the Igor has no `openspec` installed, under
another. Each such record SHALL count as one occurrence of its key, as a handoff whose cause
has that key counts. Each key's scope SHALL be the Igor, so that the stuck condition its
occurrences open stops that Igor and no other.

#### Scenario: A missing openspec becomes its own condition

- **WHEN** the Igor had no `openspec` installed on as many cycles as handoffs with one cure key
  open a condition
- **THEN** the condition for that key opens, and the stop names installing `openspec` as its
  cure

#### Scenario: A missing spec-check becomes a condition with no handoff posted

- **WHEN** spec-check's script could not run on as many cycles as handoffs with one cure key
  open a condition, and no handoff was posted for it
- **THEN** the condition for that key opens, and the Igor takes no new item
- **AND** the stop names installing spec-check as its cure

### Requirement: While a spec-check condition is open, one waiting read is its probe

While the stuck condition that those occurrences open is open, the loop SHALL try a waiting
consistency read only where *A condition clears by not recurring, and a probe is what observes
that* has it take a probe, and SHALL try one read as that probe.

#### Scenario: Waiting reads are not all tried while the condition is open

- **WHEN** the condition is open and three artifacts wait for their reads
- **THEN** a cycle that takes a probe tries one of the three reads, and no cycle tries the
  others until the condition clears
