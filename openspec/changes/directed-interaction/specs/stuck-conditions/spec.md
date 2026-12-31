## ADDED Requirements

### Requirement: An answer-only probe item is taken without a claim

An answer-only run answers a mention and takes no claim. Where the item an answer-only run
answers is a condition's probe item, which that run's probe row SHALL name, the clause of
*Exactly one Igor takes a due probe, decided by the log after it writes* requiring that the
Igor's claim holds SHALL NOT apply, and the rest of that requirement SHALL apply unchanged,
so that its Igor takes the item on that requirement's checks of the log alone.

#### Scenario: An answer-only probe item whose row decides is taken

- **WHEN** the item an answer-only run answers is a condition's probe item, and its Igor's
  reread of the log after its probe row lands shows its row deciding for each key, and shows
  no probe run row from the condition's current cooldown that met the condition again or counted
  as clearing it
- **THEN** its Igor takes the item and posts the answer, with no claim, and its run row
  names each of its probe rows, one for each condition key it bid on

#### Scenario: An answer-only probe item whose row does not decide is not taken

- **WHEN** the item an answer-only run answers is a condition's probe item, and its
  Igor's reread of the log shows another Igor's probe row deciding
- **THEN** its Igor takes no item, so the mention stays held, and appends, for each of its own
  probe rows, a void row naming and ending only that row, as *A probe row names its bid, and a
  void row the probe row it ends* defines a void row

### Requirement: A run that claims nothing is held to every condition but a refused command's

A condition SHALL govern a run that claims no item, such as an answer-only run, as it does a
claimed one, save as *A refused-command condition does not govern a run that claims nothing*
says: the condition stops such a run starting where it stops its scope taking items, save the
condition's own probe run, which it lets start, and ends such a run under way where it would end a claimed one. *A claimless run's fault counts toward its
condition* says how such a run's fault counts toward a condition.

#### Scenario: A condition on every seat a role answers on stops an answer-only run

- **WHEN** a condition about an unset seat token stops every seat a role could answer on, and
  someone with write access mentions the Igor
- **THEN** while the condition is open, no answer-only run starts for the mention, unless that
  run is the condition's probe

#### Scenario: A condition on the whole Igor stops an answer-only run

- **WHEN** the Igor's App credential is refused, opening the Igor-scoped condition, and someone
  with write access mentions the Igor
- **THEN** no answer-only run starts for the mention while the condition is open

### Requirement: An answer-only run rechecks the log before it posts

The read of the log that *A run rechecks the stop just before each write that publishes its work*
requires SHALL be made just before an answer-only run's reply, and just before the failure reply it
posts where it could not answer. Neither SHALL be posted where the read shows a stop by which *A stop
ends the runs under way in its scope as handoffs* would end the run. A refused command's condition is
never such a stop for this run.

#### Scenario: A stop read just before a failure reply keeps it from being posted

- **WHEN** an answer-only run has failed because its seat's token is unset, and its read of the log
  just before its failure reply shows a condition stopping that seat
- **THEN** the run posts no reply, and its mention waits to be answered later

### Requirement: A claimless run's fault counts toward its condition

A cure-key fault other than a refused command's that a run claiming no item meets, even before
its worker starts, SHALL go on its row and count toward its key's condition as a handoff does, an
exception to *A condition that recurs stops the affected scope from taking new work*, which otherwise counts a run's fault only on a handoff.

#### Scenario: Answers that fail on an unset token open the seat's condition

- **WHEN** answer-only runs on a seat fail because its token is unset, as often as the recurrence
  threshold
- **THEN** each run's row carries the seat's cure key
- **AND** the seat's condition opens, and the seat takes no new item

### Requirement: A refused-command condition does not govern a run that claims nothing

A refused-command condition SHALL neither stop a run that claims no item from starting nor end one
under way, an exception to this capability's *A stop ends the runs under way in its scope as
handoffs*, *A run under way rereads the log once per keepalive interval* and *A run rechecks the
stop just before each write that publishes its work*: such a run still rereads and rechecks, but a
refused-command condition it finds neither stops nor ends it.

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

### Requirement: A claimless run's row does not open a refused-command condition

The row of a run that claims no item, filed before a refused-command condition opens, SHALL
neither count toward that command's condition nor reset its count, so answers alone never open
it. One filed while the
condition stops the scope counts as *In a stopped scope, only probe runs settle its condition*
says, which counts only a probe run's row.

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
