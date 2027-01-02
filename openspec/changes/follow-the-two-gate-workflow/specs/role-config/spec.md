## ADDED Requirements

### Requirement: A role may opt into the two-phase workflow

A role file SHALL accept a `workflow` key whose value is `one-phase` or `two-phase`. Unset, it SHALL
mean `one-phase`, where each item is worked in one run that publishes one artifact, and the
requirements of `two-phase-workflow` SHALL NOT apply. Any other value SHALL be refused, naming the
key and the two values. The key SHALL merge by *override* (*Merge semantics differ by field kind*).

#### Scenario: A role without the key behaves as before

- **WHEN** neither a role nor any base it extends sets `workflow`
- **THEN** its items are worked in one run, whose artifact carries every change the worker made

#### Scenario: A role overrides its base

- **WHEN** the org base sets `workflow: two-phase` and a role sets `workflow: one-phase`
- **THEN** the role's effective workflow is `one-phase`

#### Scenario: An unknown workflow is refused

- **WHEN** a role sets `workflow: spec-first`
- **THEN** the role is refused, naming `workflow`, `one-phase` and `two-phase`

### Requirement: A two-phase role allows a pull request or a draft

A role whose effective `workflow` is `two-phase` SHALL be refused at load unless its effective
`allow` lists `pr` or `draft-pr`. The refusal SHALL name `allow` and both actions.

#### Scenario: A two-phase role that may open no pull request is refused

- **WHEN** a role sets `workflow: two-phase` and its effective `allow` is `[comment]`
- **THEN** the role is refused, naming `allow`, `pr` and `draft-pr`
