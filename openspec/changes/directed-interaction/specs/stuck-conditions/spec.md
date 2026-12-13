## ADDED Requirements

### Requirement: An answer-only probe item is taken without a claim

An answer-only run answers a mention and takes no claim. Where the item an answer-only run
answers is a condition's probe item, which that run's probe row SHALL name, the clause of
*Exactly one Igor takes a due probe, decided by the log after it writes* requiring that the
Igor's claim holds SHALL NOT apply, and the rest of that requirement SHALL apply unchanged,
so that its Igor takes the item on that requirement's checks of the log alone.

#### Scenario: An answer-only probe item whose row decides is taken

- **WHEN** the item an answer-only run answers is a condition's probe item, and its Igor's
  reread of the log after its probe row lands shows that row deciding, and shows no run row
  of the cooldown that met the condition or counts as clearing it
- **THEN** its Igor takes the item and posts the answer, with no claim, and its run row
  names each of its probe rows, one for each condition key it bid on

#### Scenario: An answer-only probe item whose row does not decide is not taken

- **WHEN** the item an answer-only run answers is a condition's probe item, and its
  Igor's reread of the log shows another Igor's probe row deciding
- **THEN** its Igor takes no item, so the mention stays held, and appends, for each of its own
  probe rows, a void row naming and ending only that row, as *A probe row names its bid, and a
  void row the probe row it ends* defines a void row

### Requirement: A refused-command condition stops no run that claims nothing

A refused-command condition SHALL neither stop its scope from starting a run that claims no item,
such as an answer-only run, nor end one under way: for such a run, that condition's stop is an
exception to *A stop ends the runs under way in its scope, unpublished, and they start over*, *A run
under way rereads the log once per keepalive interval* and *A run rechecks the stop just before each
write outside the execution log*. Every other condition SHALL apply to such a run as to any run.

#### Scenario: An answer under way when a refused-command condition opens is posted

- **WHEN** an answer-only run is under way, and a condition about a refused command then stops its
  role
- **THEN** the run goes on and posts its answer, and its mention is answered

#### Scenario: A second condition opening mid-run still ends an answer under way

- **WHEN** an answer-only run is under way while a refused-command condition stops its role,
  whether that condition opened before or during the run, and a condition about an unset seat
  token then stops the seat it runs on
- **THEN** the run's reread of the execution log or its check before posting shows the seat's
  condition, and it ends without posting, and its mention waits

### Requirement: A run that claims nothing is no evidence about a refused command

A run row of a run that claims no item SHALL neither count toward a refused-command condition nor
reset its count of recurrences, since such a run need not run the role's commands. Once the
condition stops the scope, *In a stopped scope, only probe runs settle its condition* already has
the row count as nothing; this rule covers the rows filed before it opens.

#### Scenario: An answer refused a command does not count toward opening its condition

- **WHEN** an answer-only run tries a command and is refused, before any condition about that
  command has opened on its role
- **THEN** the run's row does not count toward the recurrences that would open the condition

#### Scenario: An answer that is not refused a command leaves that command's count as it was

- **WHEN** a refused command's cure key has been recorded on a role's run rows fewer times than
  the recurrence threshold, and an answer-only run on that role then ends without being refused
  that command
- **THEN** the answer's row does not reset the count, as a run row that does not meet a key
  otherwise would, and the next claimed run that hands its item back naming that key adds to it

### Requirement: A condition that stops a scope stops its runs that claim nothing

Where *A condition that recurs stops the affected scope from taking new work* stops a scope, such
as a seat, a role, an instance or the whole Igor, from taking new items, the condition SHALL also
stop it starting a run that claims no item, such as an answer-only run, save the run that tests
the condition as its probe, and save where *A refused-command condition stops no run that claims
nothing* exempts the run.

#### Scenario: A condition on every seat a role answers on stops an answer-only run

- **WHEN** a condition about an unset seat token stops every seat a role could answer on, and
  someone with write access mentions the Igor
- **THEN** no answer-only run starts for the mention while the condition is open

#### Scenario: A condition on the whole Igor stops an answer-only run

- **WHEN** the Igor's App credential is refused, opening the Igor-scoped condition, and someone
  with write access mentions the Igor
- **THEN** no answer-only run starts for the mention while the condition is open

### Requirement: A failed run that claims nothing counts toward the condition on its fault

A run that claims no item and fails on a fault with a cure key, even before starting any worker,
SHALL put that key on its run row, not on any start or end record, which readers counting runs
skip, and the row SHALL count toward
the condition on that key as a claimed run's handoff naming that key counts, save as *A run that
claims nothing is no evidence about a refused command* says.

#### Scenario: Answers that fail on an unset token open the seat's condition

- **WHEN** answer-only runs on a seat fail because its token is unset, as often as the recurrence
  threshold, and no handoff records that key
- **THEN** each run's row, not its start or end record, carries the seat's cure key
- **AND** the seat's condition opens, and the seat takes no new item
