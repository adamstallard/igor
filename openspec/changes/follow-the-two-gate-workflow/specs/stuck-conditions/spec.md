## ADDED Requirements

### Requirement: A spec-check script that cannot run is an occurrence without a handoff

Where `two-phase-workflow` has the loop record, under a cure key, that spec-check's script
could not run, and post no handoff, each such record SHALL count as one occurrence of that key,
as a handoff whose cause has that key counts. The key SHALL be scoped to the Igor.

#### Scenario: A missing spec-check becomes a condition with no handoff posted

- **WHEN** spec-check's script could not run on as many cycles as handoffs with one cure key
  open a condition, and no handoff was posted for it
- **THEN** the condition for that key opens, and the Igor takes no new item
- **AND** the stop names installing spec-check as its cure
