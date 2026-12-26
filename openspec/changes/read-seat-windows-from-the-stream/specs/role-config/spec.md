## ADDED Requirements

### Requirement: A role's reserve is raised by inheritance and never lowered

A role file MAY declare `reserve`, which seat-budget's *A role may hold back more of a seat than
the seat does* defines. Its merge kind SHALL be monotonic, as *Merge semantics differ by field
kind* defines that kind: a role MAY declare a larger reserve than it inherits from its parent or
from the org base, and SHALL NOT declare a smaller one.

#### Scenario: A role file that declares a reserve loads

- **WHEN** a role file declares `reserve: 0.3`, and neither its parent nor the org base declares
  a larger one
- **THEN** the role loads, and `reserve` is not refused as a key nobody reads

#### Scenario: A child role may raise its inherited reserve

- **WHEN** the org base declares a reserve of 0.2 and a role extending it declares 0.4
- **THEN** configuration is valid, and the role's reserve is 0.4

### Requirement: A role declaring no reserve takes the largest it inherits

A role file that declares no `reserve` SHALL take the largest reserve among those its parents and
the org base declare.

#### Scenario: A role declaring none inherits its parent's

- **WHEN** a role's parent declares a reserve of 0.3 and the role declares none
- **THEN** the role's reserve is 0.3

### Requirement: A lowered reserve is refused, naming both values

A role file that declares a smaller `reserve` than it inherits SHALL be refused, naming both
values and the role or org base each came from.

#### Scenario: A child role may not lower its inherited reserve

- **WHEN** a role's parent declares a reserve of 0.3 and the role declares 0.1
- **THEN** validation fails
- **AND** the refusal names both reserves and the role each came from
