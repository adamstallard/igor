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

### Requirement: An admitted call is excepted from the ceiling and the line

*A call admitted with the run before it may spend into the reserve* SHALL be read as an exception
to #143's *`budget_share` is a ceiling, not a reservation* and *The reserve is untouchable*, which
would otherwise refuse the calls it admits: neither a role's ceiling nor a reserve line, the
seat's or the role's, refuses such a call.

#### Scenario: A fix round spends past the role's share

- **WHEN** the gate admitted a consistency read on a seat, the read reports findings, and
  the gate then chooses no seat, the read's seat being refused only for the role's
  `budget_share`
- **THEN** the gate admits the fix round on the read's seat

#### Scenario: An admitted fix round spends what the reserve holds back

- **WHEN** an Igor shares a seat with the person who owns it, the seat's reading is at or past its
  reserve line, and a run comes to a fix round that *A call admitted with the run before it may
  spend into the reserve* admits on that seat
- **THEN** the fix round runs on that seat
- **AND** no rule makes up what the fix round spent: the person who owns the seat is left less
  of the window by that amount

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
