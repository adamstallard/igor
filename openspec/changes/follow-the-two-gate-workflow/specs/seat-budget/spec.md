## ADDED Requirements

### Requirement: A call admitted with the run before it may spend into the reserve

Where the gate picks no seat for a call below, it SHALL admit the call where only a reserve or
`budget_share` refuses the seat, whatever *The reserve is untouchable* and *`budget_share` is a
ceiling, not a reservation* say: a read's fix round and the read after it on the seat of the read
before the fix round, and an archive step, the read after the archive, and a model call of a step
a change in force adds before a push each on the seat of the model run just before it.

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

### Requirement: Some seats refuse even a call admitted with the run before it

A seat SHALL still refuse the calls of *A call admitted with the run before it may spend into
the reserve*, whatever it says, where the seat is at 100% of a window; where it is passed over
as *A seat with no capacity figure at all protects no floor* has it, or, under #143, as *A seat
with no reading is drawn on only where its line is the whole window* has it; where #171 has
removed its file or its file no longer lists the role; and where a worker running now spends
from it.

#### Scenario: A fix round does not run on a seat with no reading of a window

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and the
  gate then chooses no seat, the read's seat being passed over for want of usage figures for
  one of its windows (under #143, no unreset reading of that window)
- **THEN** the gate refuses the fix round

#### Scenario: A fix round does not run on a seat whose file was removed

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and that
  seat's file is then removed (#171's *A removed seat file always takes effect*)
- **THEN** the gate refuses the fix round on that seat
