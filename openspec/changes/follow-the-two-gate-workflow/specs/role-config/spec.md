## ADDED Requirements

### Requirement: A role may opt into the two-phase workflow

A role file SHALL accept a `workflow` key whose value is one of a closed set, `one-phase` or
`two-phase`. An unset `workflow` SHALL mean `one-phase`, where each item is worked in one run that
publishes one artifact. A value that is neither of the two SHALL be refused, naming the key
and the accepted values. The key SHALL merge by *override* (*Merge semantics differ by field
kind*).

#### Scenario: A role opts in

- **WHEN** a role that lists `pr` in its `allow` sets `workflow: two-phase`
- **THEN** the role loads, and its items are worked in two phases

#### Scenario: A role without the key behaves as before

- **WHEN** neither a role nor any base it extends sets `workflow`
- **THEN** its items are worked in one run

#### Scenario: A role overrides its base

- **WHEN** the org base sets `workflow: two-phase` and a role sets `workflow: one-phase`
- **THEN** the role's effective workflow is `one-phase`

#### Scenario: An unknown workflow is refused

- **WHEN** a role sets `workflow: spec-first`, a value outside the set
- **THEN** the role is refused, naming `workflow` and the accepted values

### Requirement: A two-phase role allows a pull request or a draft

A role whose effective `workflow` is `two-phase` SHALL NOT load unless its effective `allow`
lists `pr` or `draft-pr`. The refusal SHALL name `allow` and both actions.

#### Scenario: A two-phase role that may open no pull request is refused

- **WHEN** a role sets `workflow: two-phase` and its effective `allow` lists neither `pr` nor
  `draft-pr`
- **THEN** the role is refused, naming `allow`, `pr` and `draft-pr`
