## ADDED Requirements

### Requirement: A filing run's row carries a cure key only for its own GitHub call

A filing run's row SHALL carry a cure key only where its own GitHub call failed in a way that has a
cure key, as a refused App credential does, and so never a refused command's key, since a filing
run runs no command.

#### Scenario: A filing run whose App credential is refused opens the Igor-scoped condition

- **WHEN** a filing run's `createIssue` call is refused because the Igor's App credential is
  refused
- **THEN** the run's row carries that credential's cure key, and opens the Igor-scoped condition,
  which a refused App credential opens on its first occurrence

#### Scenario: A filing run under a refused-command condition files its issue

- **WHEN** a condition about a refused command stops a role, and a filing run on that role files
  an issue
- **THEN** the run goes on and posts its reply, and its row neither counts toward the condition
  nor clears it, as *No refused-command condition applies to a run that claims nothing* says
