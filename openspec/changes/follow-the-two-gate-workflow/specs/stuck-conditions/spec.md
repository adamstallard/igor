## ADDED Requirements

### Requirement: A spec-check script that cannot run is an occurrence without a handoff

`two-phase-workflow` names a cure key for a spec-check script that could not run, and has the
loop write an execution-log entry under it, except under `igor run`, and post no handoff. Each such entry SHALL count as
one occurrence of that cure key, exactly as one handoff with that cure key counts. The key's
scope SHALL be the role's instance, as this capability defines one: the condition stops new
items for the role's processes on the host where the script could not run, and on no other
host.

#### Scenario: A missing spec-check becomes a condition with no handoff posted

- **WHEN** spec-check's script could not run on as many cycles as handoffs with one cure key
  open a condition, and no handoff was posted for it
- **THEN** the condition for that key opens, and the role's processes on the host that lacks
  the script take no new item
- **AND** the stop names installing spec-check as its cure

#### Scenario: A loop under `igor run` counts nothing when the script is missing

- **WHEN** a loop that a person started with `igor run`, whose runs name no instance, cannot
  run spec-check's script
- **THEN** that loop writes no entry under the key, and each later cycle of it tries the read
  again

### Requirement: While a spec-check condition is open, a waiting read is tried only as its probe

While a stuck condition under the spec-check cure key is open, the instance it stops SHALL
resume a pull request waiting for its consistency read only as the one item that *A condition
clears by not recurring, and a probe is what observes that* has a stopped scope take as a
probe. That resume is an item's run like any other, so whatever this capability says of a
probe's item holds for the resume.

#### Scenario: Waiting reads are not all tried while the condition is open

- **WHEN** the condition is open and three artifacts wait for their reads
- **THEN** each cycle that takes a probe resumes one of the three, and no cycle resumes a
  second beside its probe while the condition is open
