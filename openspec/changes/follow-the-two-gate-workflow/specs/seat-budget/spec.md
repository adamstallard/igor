## ADDED Requirements

### Requirement: A call admitted with the run before it may spend into the reserve

Where the budget gate chooses no seat for a consistency read's fix round, for the read
after it, or for a step's model call between a worker's end and its commit's push, it
SHALL admit the call on the seat of the run before it, if only that seat's reserve or the
role's `budget_share` on it refuses it. It admits no other call on such a seat. It
is an exception to *The reserve is untouchable* and *`budget_share` is a ceiling, not a
reservation*. A seat at 100% of a window SHALL still refuse them.

#### Scenario: A fix round spends into the reserve

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and
  the gate then chooses no seat, the read's seat being refused only for its reserve
- **THEN** the gate admits the fix round on the read's seat, where *The reserve is
  untouchable* would refuse a new item

#### Scenario: An item's first call still stops at the reserve

- **WHEN** only its reserve keeps the gate from choosing each seat of a role, and the role
  would take a new item
- **THEN** the gate refuses, as *The reserve is untouchable* has it
