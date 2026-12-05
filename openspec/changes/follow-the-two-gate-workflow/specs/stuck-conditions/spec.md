## ADDED Requirements

### Requirement: A spec-check script that cannot run is an occurrence without a handoff

`two-phase-workflow` names a cure key for a spec-check script that could not run, and has the
loop write an execution-log entry under it and post no handoff. Each such entry SHALL count as
one occurrence of that cure key, exactly as one handoff with that cure key counts. The key's
scope SHALL be the Igor, so that the stuck condition those occurrences open stops that Igor
and no other.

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
