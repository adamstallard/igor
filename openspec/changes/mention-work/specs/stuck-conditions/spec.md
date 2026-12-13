## ADDED Requirements

### Requirement: A filing run's row meets only its own call's fault

A filing run's row, which names no seat and no worker, SHALL meet a condition, counting as an
occurrence of it, only where the run's own GitHub call failed with a fault that condition's cure
key names, such as a refused App credential, and SHALL otherwise count as neither meeting nor
clearing any condition, an exception to *A condition that recurs stops the affected scope from
taking new work* and *Only a probe run clears, and a meeting row naming no probe row is a
recurrence*.

#### Scenario: A filing run under a refused-command condition is no recurrence

- **WHEN** a condition about a refused command stops a role, and a filing run on that role files
  an issue
- **THEN** the run's row does not count toward the condition's recurrences, and the condition
  stays open

#### Scenario: A filing run refused its App credential opens the Igor's condition

- **WHEN** GitHub refuses the Igor's App credential on a filing run's `createIssue` call
- **THEN** the run's row carries that cure key, and the Igor-scoped condition opens
