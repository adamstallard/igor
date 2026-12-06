## ADDED Requirements

### Requirement: A call admitted with the run before it may spend into the reserve

Where the budget gate chooses no seat for a read's fix round, the read after it, or the call
of a step a change in force puts between a worker's end and its commit's push, it SHALL admit
the call on the read's seat, or for a step on its worker's latest seat, if only a reserve or
the role's `budget_share` refuses it there. For these calls alone, this overrides each rule
here that keeps a reserve unspent or holds a role to its `budget_share`. A seat at 100% of a
window SHALL still refuse them.

#### Scenario: A fix round spends into the reserve

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and
  the gate then chooses no seat, the read's seat being refused only for a reserve
- **THEN** the gate admits the fix round on the read's seat, where *The reserve is
  untouchable* would refuse a new item

#### Scenario: An item's first call still stops at the reserve

- **WHEN** only a reserve keeps the gate from choosing each seat of a role, and the role
  would take a new item
- **THEN** the gate refuses, as *The reserve is untouchable* has it
