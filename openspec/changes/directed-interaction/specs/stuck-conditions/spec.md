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

### Requirement: A claimless run is governed by what it uses

A condition SHALL govern a run that claims no item, such as an answer-only run, as it does a claimed
run, but only where it is on something the run itself uses, such as its seat, the App's credential or
what starts its worker. A condition on anything else, such as what the role may do as work, SHALL
neither stop the run from starting nor end it under way, an exception to *A stop ends the runs under
way in its scope as handoffs*.

#### Scenario: A role that may only comment still answers

- **WHEN** a role's `allow` holds `comment` and neither `draft-pr` nor `pr`, its claimed runs have
  opened the condition `role:<name>:allow`, and someone with write access mentions the Igor
- **THEN** the condition stops the role taking items, and an answer-only run starts for the mention
  and posts its answer

#### Scenario: An answer under way when a refused-command condition opens is posted

- **WHEN** an answer-only run is under way, and a condition about a refused command then stops its
  role
- **THEN** the run goes on and posts its answer, and its mention is answered

#### Scenario: A condition on its seat ends an answer that a role's condition does not

- **WHEN** an answer-only run is under way while a refused-command condition stops its role, and a
  condition about an unset seat token then stops the seat it runs on
- **THEN** the run's reread of the execution log or its check before posting shows the seat's
  condition, and the run ends without posting, and its mention waits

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
ends the runs under way in its scope as handoffs* would end the run.

#### Scenario: A stop read just before a failure reply keeps it from being posted

- **WHEN** an answer-only run has failed because its seat's token is unset, and its read of the log
  just before its failure reply shows a condition stopping that seat
- **THEN** the run posts no reply, and its mention waits to be answered later

### Requirement: A claimless run's fault counts toward its condition

Where a run that claims no item meets a fault whose condition would govern that run, even before its
worker starts, the fault's cure key SHALL go on its row and count toward that condition as a handoff does, an
exception to *A condition that recurs stops the affected scope from taking new work*, which otherwise counts a run's fault only on a handoff.

#### Scenario: Answers that fail on an unset token open the seat's condition

- **WHEN** answer-only runs on a seat fail because its token is unset, as often as the recurrence
  threshold
- **THEN** each run's row carries the seat's cure key
- **AND** the seat's condition opens, and the seat takes no new item

### Requirement: A claimless run's row changes only conditions that govern it

The row of a run that claims no item SHALL neither open nor clear a condition that does not govern
that run, nor add to or reset its count, whether or not the condition is open.

#### Scenario: An answer leaves a condition on the role's `allow` as it is

- **WHEN** answer-only runs end while the condition `role:<name>:allow` is open
- **THEN** their rows neither clear it nor add to its count, and it still stops the role taking items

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
