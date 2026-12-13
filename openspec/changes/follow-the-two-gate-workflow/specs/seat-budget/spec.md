## ADDED Requirements

### Requirement: A call admitted with the run before it may spend into the reserve

Some calls continue a run the gate already admitted: a read's fix round and the read after it,
an archive step, the read after the archive, and a model call of a step that an archived change
adds before a push. Where the gate picks no seat for such a call, it SHALL admit it on the seat of
the model run just before it, or for a fix round and the read after it on the read's seat,
wherever only a reserve or the role's `budget_share` refuses that seat.

#### Scenario: A fix round spends into the reserve

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and
  the gate then chooses no seat, the read's seat being refused only for a reserve
- **THEN** the gate admits the fix round on the read's seat, where *The reserve is
  untouchable* would refuse a new item
- **AND** the read is kept, which a refused fix round would discard

#### Scenario: A fix round spends past the role's share

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and
  the gate then chooses no seat, the read's seat being refused only for the role's
  `budget_share`
- **THEN** the gate admits the fix round on the read's seat

#### Scenario: A fix round that spent into the reserve does not stop the archive

- **WHEN** phase two's fix round was admitted into a seat's reserve, and the gate then chooses
  no seat for the archive step, that seat being refused only for its reserve
- **THEN** the gate admits the archive step on that seat

#### Scenario: A step runs though the worker used up the seat's headroom

- **WHEN** a worker's run has ended, the role's only seat is then refused only for a
  reserve, and a step a change in force adds before the push makes a model call for the run's
  description
- **THEN** the gate admits the call on that seat, and the run goes on to its push

#### Scenario: A step after the read that follows a fix round runs on that read's seat

- **WHEN** a change in force puts a step before the push of the commit that records a read, the
  read that follows a fix round has ended on a seat, and the gate then chooses no seat, that seat being
  refused only for a reserve
- **THEN** the gate admits the step's call on that seat, and the commit recording the read is
  pushed

#### Scenario: An item's first call still stops at the reserve

- **WHEN** only a reserve keeps the gate from choosing each seat of a role, and the role
  would take a new item
- **THEN** the gate refuses, as *The reserve is untouchable* has it

### Requirement: Some seats refuse even a call admitted with the run before it

A seat SHALL still refuse the calls of *A call admitted with the run before it may spend into
the reserve* where the seat is at 100% of a window; where it is passed over for want of a usage
reading, as #143's *A seat with no reading is drawn on only where its line is the whole window*
has it; where #171 has
removed its file or its file no longer lists the role; and where a worker running now spends
from it.

#### Scenario: A seat at its limit still refuses the fix round

- **WHEN** the gate admits a read on a seat, and the seat's usage, as observed before the
  fix round, is at 100% of a window
- **THEN** the gate refuses the fix round on that seat, the read's attempt is discarded with
  any edit the fix round made, and the run
  waits, as `two-phase-workflow`'s *A read the budget does not admit waits, with nothing posted*
  has it

#### Scenario: A fix round does not run on a seat with no reading of a window

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and the
  gate then chooses no seat, the read's seat being passed over because it has no usage
  reading of one of its windows taken since that window last reset
- **THEN** the gate refuses the fix round

#### Scenario: A fix round does not run on a seat whose file was removed

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and that
  seat's file is then removed (#171's *A removed seat file always takes effect*)
- **THEN** the gate refuses the fix round on that seat

## MODIFIED Requirements

### Requirement: `budget_share` is a ceiling, not a reservation

A role's `budget_share` SHALL bound what that role may consume from its pool, save a call that
*A call admitted with the run before it may spend into the reserve* admits. It MUST NOT
reserve capacity for that role, and shares across roles MUST NOT be required to sum to one —
several roles may each declare the same ceiling.

#### Scenario: Ceilings need not sum to one

- **WHEN** three roles sharing a pool each declare a share of 0.4
- **THEN** configuration is valid
- **AND** each is capped at 0.4 of the pool rather than allotted a third of it

#### Scenario: Unused capacity is available to another role

- **WHEN** one role is idle and another is working
- **THEN** the working role may consume up to its own ceiling
- **AND** it is not limited to a fraction reserved for it

#### Scenario: A busy role cannot starve the seat's owner

- **WHEN** a role reaches its ceiling while a person's seat is in its pool
- **THEN** that seat's reserve is still untouched
- **AND** the reserve is enforced independently of any role's ceiling

### Requirement: The reserve is untouchable

An Igor SHALL enforce the reserve as a cap on spend, not a threshold on how full the seat reads:
Igors' recorded spend, summed over every Igor and role on the seat in the window, SHALL NOT
exceed `(1 − reserve) × capacity`, save calls *A call admitted with the run before it
may spend into the reserve* admits. Every Igor on the seat records its executions to the same
state branch, so the sum can be read. Work MUST stop at that bound, not at exhaustion, so a
person sharing the seat keeps capacity.

#### Scenario: Igor stops at the reserve

- **WHEN** recorded Igor spend against a seat reaches `(1 − reserve) × capacity` for a window
- **THEN** the Igor stops taking new work on that seat and hands off any in progress, save a
  two-phase run, which goes on where its next call is one *A call admitted with the run before it
  may spend into the reserve* admits, and otherwise ends without publishing
- **AND** the reserved fraction of capacity remains unspent by Igors, save by calls that
  requirement admits

#### Scenario: Human capacity preserved

- **WHEN** an Igor shares a seat with the person who owns it
- **THEN** the reserved fraction is available to that person, save what the calls *A call
  admitted with the run before it may spend into the reserve* admits spend

#### Scenario: The floor holds without observing the owner

- **WHEN** nothing reports how much of a seat its owner has consumed
- **THEN** the bound on Igor spend is still enforced
- **AND** the reserve is still guaranteed to the owner, save what those calls spend

#### Scenario: Several Igors share one bound

- **WHEN** two Igors spend from the same seat
- **THEN** their recorded spend is summed against a single bound
