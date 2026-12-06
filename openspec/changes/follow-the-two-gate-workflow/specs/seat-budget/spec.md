## ADDED Requirements

### Requirement: A call admitted with the run before it may spend into the reserve

Where the budget gate chooses no seat for a consistency read's fix round or the read after
it, it SHALL admit the call on that read's seat, and for a step's call between a worker's
end and its commit's push, on that worker's latest start's seat, if nothing there
refuses it but a reserve or the role's `budget_share`. For these calls alone, this
overrides each rule here that keeps a reserve unspent or holds a role to its
`budget_share`. A seat at 100% of a window SHALL still refuse these calls.

#### Scenario: A fix round spends into the reserve

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and
  the gate then chooses no seat, the read's seat being refused only for a reserve
- **THEN** the gate admits the fix round on the read's seat, where *The reserve is
  untouchable* would refuse a new item

#### Scenario: An item's first call still stops at the reserve

- **WHEN** only a reserve keeps the gate from choosing each seat of a role, and the role
  would take a new item
- **THEN** the gate refuses, as *The reserve is untouchable* has it
