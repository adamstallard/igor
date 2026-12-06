## ADDED Requirements

### Requirement: A call admitted with the run before it may spend into the reserve

The budget gate SHALL admit, on a seat that is at its reserve line or whose role has used
its `budget_share`, the calls `two-phase-workflow` has it admit there: a consistency read's
fix round, the read after that fix round, and a model call of a step between a worker's end
and its run's push. It SHALL admit no other call there. This is an exception to *The reserve
is untouchable* and to *`budget_share` is a ceiling, not a reservation*. A seat at 100% of a
window SHALL still refuse such a call.

#### Scenario: A fix round spends into the reserve

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and
  every seat of the role is then at its reserve line
- **THEN** the gate admits the fix round on the read's seat, and the seat's recorded spend
  passes `(1 − reserve) × capacity`

#### Scenario: An item's first call still stops at the reserve

- **WHEN** every seat of a role is at its reserve line, and the role would take a new item
- **THEN** the gate refuses, as *The reserve is untouchable* has it
