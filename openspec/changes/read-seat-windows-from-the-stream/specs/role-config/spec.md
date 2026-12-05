## ADDED Requirements

### Requirement: A role's reserve is raised by inheritance and never lowered

A role file MAY declare `reserve`, as seat-budget's *A role may hold back more of a seat than the
seat does* defines it. A role MAY declare a larger reserve than it inherits from its parent or
from the org base, and SHALL NOT declare a smaller one: such configuration SHALL be refused,
naming both values and the role or org base each came from. A role declaring none SHALL take its parent's.

#### Scenario: A child role may raise its inherited reserve

- **WHEN** the org base declares a reserve of 0.2 and a role extending it declares 0.4
- **THEN** configuration is valid, and the role's reserve is 0.4

#### Scenario: A child role may not lower its inherited reserve

- **WHEN** a role's parent declares a reserve of 0.3 and the role declares 0.1
- **THEN** validation fails
- **AND** the refusal names both reserves and the role each came from

#### Scenario: A role declaring none inherits its parent's

- **WHEN** a role's parent declares a reserve of 0.3 and the role declares none
- **THEN** the role's reserve is 0.3

## MODIFIED Requirements

### Requirement: A role declares its sources, lane, behaviour, permissions, and reviewers

A role file SHALL support: `extends`, `seat`, `sources`, `lane`, `instructions`, `allow`,
`commands`, `budget_share`, `reserve`, and `reviewers`. Each `sources` entry MUST name a
`tracker` and carry that tracker's own query verbatim. Entries failing validation SHALL be
rejected.

`commands` names the shell commands a worker may run, and nothing else lets a worker run a
command. It is declared only in role files and the bases they extend, never in the repository the
worker is working.

#### Scenario: Well-formed role accepted

- **WHEN** a role declares a tracker source, a lane, standing instructions, an allow list, and
  reviewers
- **THEN** validation passes and the role loads

#### Scenario: Declared commands bound what the worker may run

- **WHEN** a role declares `commands` and an item is executed
- **THEN** the worker may run those commands and nothing else

#### Scenario: Source without a tracker rejected

- **WHEN** a `sources` entry omits `tracker`
- **THEN** validation fails, because a query cannot be dispatched without knowing who executes it

### Requirement: Merge semantics differ by field kind

Inheritance SHALL merge each field by kind:

- **Monotonic** for permission-shaped fields (`allow`, `commands`, `budget_share`, `reserve`, and
  the repositories and surfaces a role reaches): a role MAY restrict what it inherits (raise
  `reserve`) and MUST NOT widen it (lower `reserve`).
- **Override** for settings (`seat`, and the poll, settle and cooldown intervals): the most
  specific level wins.
- **Append** for `instructions` and `lane`: levels accumulate, with lane constraints conjoined.

#### Scenario: Role narrows a permission

- **WHEN** the org base allows `[draft-pr, comment]` and a role allows `[comment]`
- **THEN** the role's effective allow list is `[comment]`

#### Scenario: Role attempting to widen a permission is rejected

- **WHEN** the org base allows `[comment]` and a role allows `[draft-pr, comment]`
- **THEN** validation fails, because widening an inherited permission is self-escalation

#### Scenario: Role attempting to widen its commands is rejected

- **WHEN** the org base permits the command `npm test` and a role also declares `npm install`
- **THEN** validation fails, for the reason widening `allow` fails: a role that can grant
  itself a command can grant itself every command

#### Scenario: Setting overridden

- **WHEN** the org base sets `poll_minutes: 10` and a role sets `poll_minutes: 2`
- **THEN** the role's effective poll interval is 2 minutes

#### Scenario: Instructions accumulate

- **WHEN** both the org base and a role declare `instructions`
- **THEN** both texts apply to the worker

#### Scenario: Org lane exclusion is inescapable

- **WHEN** the org base excludes label `Human` and a role declares its own lane
- **THEN** the effective lane still excludes `Human`
- **AND** no role-level declaration can remove it, because lane constraints are conjoined

### Requirement: Timing values are configurable with stated defaults

Every interval not fixed in code SHALL be configurable and SHALL have a default; a scenario lists
each with its key. Each default SHALL be marked, where the code sets it, as a starting point, not
a derived value.

Fixed in code are a condition probe's append deadline and probe settle interval, in
`stuck-conditions`, and the seat probe's three intervals, in `seat-budget`. A claim settle
interval above the largest value `stuck-conditions` allows is refused at load, so a live probe row
cannot lapse.

#### Scenario: Default applied when unset

- **WHEN** a role does not set the claim settle interval
- **THEN** the inherited or default value is used
- **AND** the effective value is visible via `role explain`

#### Scenario: Each configurable interval has a key and a default

- **WHEN** a role and its bases set none of `settle_seconds`, `poll_minutes` and
  `cooldown_minutes`, the only configurable intervals
- **THEN** its claim settle interval, the wait before a claim is verified, is 10 seconds
- **AND** its poll interval is 10 minutes
- **AND** its cooldown, the wait before an item stopped as `work-claiming`'s *Stop is
  unconditional and open to anyone* describes returns to the pool, is 1 hour

#### Scenario: The seat probe's intervals are not configuration

- **WHEN** a seat declares `probe_interval_minutes: 30`
- **THEN** configuration is refused, naming the key, as an unknown key is
