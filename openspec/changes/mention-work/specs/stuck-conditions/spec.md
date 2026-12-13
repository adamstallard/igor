## ADDED Requirements

### Requirement: A filing run under a refused-command condition settles nothing

A refused-command condition SHALL NOT stop a filing run, which runs none of the role's `commands`,
an exception to *A condition that stops a scope stops its runs that claim nothing*. The filing
run's row SHALL neither count toward nor clear such a condition, an exception to *Only a probe run
clears, and a meeting row naming no probe row is a recurrence*. The row SHALL carry a cure key only
where its own GitHub call failed in a way that has a cure key, as a refused App credential does.

#### Scenario: A filing run's row leaves a refused-command condition as it was

- **WHEN** a condition about a refused command stops a role, and a filing run on that role files
  an issue
- **THEN** the run's row neither counts toward the condition's recurrences nor clears it

#### Scenario: A filing run whose App credential is refused opens the Igor-scoped condition

- **WHEN** a filing run's `createIssue` call is refused because the Igor's App credential is
  refused
- **THEN** the run's row carries that credential's cure key, and opens the Igor-scoped condition,
  which a refused App credential opens on its first occurrence
