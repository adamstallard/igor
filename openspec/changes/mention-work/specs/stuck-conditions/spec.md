## ADDED Requirements

### Requirement: A refused-command condition does not stop a filing run

A refused-command condition SHALL NOT stop or end a filing run, which runs none of the role's
`commands`, as exceptions to *A condition that stops a scope stops its runs that claim nothing*, *A
stop ends the runs under way in its scope, unpublished, and they start over*, and, as far as they
end a run, *A run under way rereads the log once per keepalive interval* and *A run rechecks the
stop just before each write outside the execution log*.

#### Scenario: A filing run under way when a refused-command condition opens files its issue

- **WHEN** a filing run is under way, and a condition about a refused command then stops its role
- **THEN** the run files the issue and posts its reply

#### Scenario: A filing run's row leaves a refused-command condition as it was

- **WHEN** a condition about a refused command stops a role, and a filing run on that role files
  an issue
- **THEN** the run's row neither counts toward the condition's recurrences nor clears it

### Requirement: A filing run's row carries a cure key only for its own GitHub call

A filing run's row SHALL carry a cure key only where its own GitHub call failed in a way that has a
cure key, as a refused App credential does, and so never a refused command's key. Where a condition
that clears by a probe item stops the run's scope, a row the run writes counts as nothing toward
that condition, though the row may open another, as *In a stopped scope, only probe runs settle its
condition* says of any row that is not a probe's.

#### Scenario: A filing run whose App credential is refused opens the Igor-scoped condition

- **WHEN** a filing run's `createIssue` call is refused because the Igor's App credential is
  refused
- **THEN** the run's row carries that credential's cure key, and opens the Igor-scoped condition,
  which a refused App credential opens on its first occurrence
