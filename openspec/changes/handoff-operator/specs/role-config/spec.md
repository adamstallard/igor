## ADDED Requirements

### Requirement: A role may name its operator

A role file or a base it extends MAY set `operator`: the handle, on the tracker where the Igor claims
items, of the person who runs the Igor. It SHALL merge as a setting under *Merge semantics differ by
field kind*. Igor SHALL refuse at load a value, in the role or any base it extends, that is not one
handle a person on that tracker can have, naming the value. A role with no operator SHALL load.

#### Scenario: One operator for every role

- **WHEN** the org base sets `operator: olivia`, and a role sets none
- **THEN** the role's operator is `olivia`

#### Scenario: A role with an operator of its own

- **WHEN** the org base sets `operator: olivia`, and a role sets `operator: sam`
- **THEN** the role's operator is `sam`

#### Scenario: A value that is not a handle

- **WHEN** a role whose Igor claims on GitHub sets `operator` to `@olivia`, `acme/oncall` or
  `[olivia, sam]`
- **THEN** Igor refuses the role at load, naming the value

#### Scenario: A bad value in a base

- **WHEN** the org base sets `operator: "@olivia"`, and a role sets `operator: sam`
- **THEN** Igor refuses the role at load, naming `@olivia`

#### Scenario: No operator

- **WHEN** neither a role nor any base it extends sets `operator`
- **THEN** the role loads
- **AND** `igor role explain` shows that it has no operator
