## ADDED Requirements

### Requirement: A call admitted with the run before it may spend into the reserve

Where the budget gate chooses no seat for a read's fix round or the read made after it, it
SHALL admit the call on the first read's seat; for the call of a step another change adds
before a commit's push, on the seat of the last worker start before the step. Either holds
only where just a reserve or the role's `budget_share` refuses the call there, and overrides,
for these calls alone, every rule here that guards a reserve or a role's share. A seat at
100% of a window SHALL still refuse them.

#### Scenario: A fix round spends into the reserve

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and
  the gate then chooses no seat, the read's seat being refused only for a reserve
- **THEN** the gate admits the fix round on the read's seat, where *The reserve is
  untouchable* would refuse a new item

#### Scenario: An item's first call still stops at the reserve

- **WHEN** only a reserve keeps the gate from choosing each seat of a role, and the role
  would take a new item
- **THEN** the gate refuses, as *The reserve is untouchable* has it
