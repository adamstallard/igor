## ADDED Requirements

### Requirement: A call admitted with the run before it may spend into the reserve

Where the budget gate chooses no seat for a read's fix round, the read after it, or a step's
call before a commit's push, it SHALL admit the call on the seat of the read before the fix
round, or for a step on the seat of the last read, fix round or worker before it. This holds
only where just a reserve or the role's `budget_share` refuses the call there, and
overrides for these calls alone each `seat-budget` rule guarding a reserve or a share.
A seat at 100% of a window SHALL still refuse them.

#### Scenario: A fix round spends into the reserve

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and
  the gate then chooses no seat, the read's seat being refused only for a reserve
- **THEN** the gate admits the fix round on the read's seat, where *The reserve is
  untouchable* would refuse a new item

#### Scenario: A fix round spends past the role's share

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and
  the gate then chooses no seat, the read's seat being refused only for the role's
  `budget_share`
- **THEN** the gate admits the fix round on the read's seat

#### Scenario: An item's first call still stops at the reserve

- **WHEN** only a reserve keeps the gate from choosing each seat of a role, and the role
  would take a new item
- **THEN** the gate refuses, as *The reserve is untouchable* has it
