## ADDED Requirements

### Requirement: A call admitted with the run before it may spend into the reserve

Where the budget gate chooses no seat for a read's fix round, the read after the fix round, or
a call of a step that a change in force puts before a push, it SHALL admit the call on the
seat of the read before the fix round or, for a step, of the last read, fix round or worker's
run before it, if only a reserve or `budget_share` refuses that seat. This
overrides the rules guarding those two, but a seat at 100% of a window, or passed over for
want of usage figures, SHALL still refuse the call.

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

#### Scenario: A fix round does not run on a seat with no reading of a window

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and the
  gate then chooses no seat, the read's seat being passed over because it has neither a reading
  nor an observation of its week window
- **THEN** the gate refuses the fix round

#### Scenario: An item's first call still stops at the reserve

- **WHEN** only a reserve keeps the gate from choosing each seat of a role, and the role
  would take a new item
- **THEN** the gate refuses, as *The reserve is untouchable* has it
