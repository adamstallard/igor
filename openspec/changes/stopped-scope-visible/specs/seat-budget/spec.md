## ADDED Requirements

### Requirement: A seat's line names each open condition on the seat

For each open condition scoped to a seat, budget reporting SHALL name the condition on that
seat's own line by its cure key, such as `seat:<id>:credential`. Beside the key the line SHALL
state what clears the condition and whether the condition stops the seat: the same two facts
that the requirement defining the condition's kind states. Budget reporting SHALL remove
nothing from the seat's line that another requirement puts there.

#### Scenario: A refused credential is named as stopping the seat

- **WHEN** an operator inspects the budget and a seat's `seat:<id>:credential`, its
  refused-credential condition, is open
- **THEN** the seat's line names `seat:<id>:credential` and says that it stops the seat
- **AND** it says that three things clear the condition: a different credential for the seat;
  a work item, let through as a probe, that the model answers without the provider refusing the
  credential; and a seat probe, a call Igor makes only to learn the seat's usage, that gets a
  `rate_limit_event`, which shows that the provider accepted the credential. *A condition
  clears by not recurring, and a probe is what observes that* defines the first two. *A seat probe
  counts toward its seat's credential condition, and clears it when it gets an event*, from #143's
  change `read-seat-windows-from-the-stream`, defines the third
- **AND** the line still holds what `stuck-conditions`' *Reporting tells a refused credential
  from an unreadable one, and clears nothing* requires of it

#### Scenario: A read-cleared condition is named as stopping nothing

- **WHEN** an operator who can read the key file that decrypts seat files runs `igor budget`,
  a seat's file does not decrypt with that key, and the seat's only open condition is
  `seat:<id>:decrypt`, a read-cleared condition under the requirement *A failed decryption
  opens `seat:<id>:decrypt` on the seat* of #171's change `seat-files`
- **THEN** the seat's line names `seat:<id>:decrypt`, and says that it clears when a
  running `igor serve`, not this command, reads the seat's file and decrypts it
- **AND** it says that the condition stops nothing, as #171's *A read-cleared condition opens
  on a failing read and clears on a passing one* has every condition of that kind; the seat is
  out of use because Igor cannot read its token, not because a condition stops it
- **AND** the line still shows the seat as unreadable, as #171's *A seat Igor cannot decrypt is
  unreadable and passed over* requires

#### Scenario: A seat under a condition still shows its headroom

- **WHEN** a seat's `seat:<id>:credential` is open, and the seat still has headroom in its
  session window and in its weekly window
- **THEN** the seat's line names the condition and still shows the headroom of each of the two
  windows, as `seat-budget`'s *Budget reporting states what each seat has left* requires

### Requirement: Only a seat's conditions appear in budget reporting

A condition not scoped to a seat, such as one that stops a role or the Igor's own GitHub App
credential, SHALL NOT appear in budget reporting.

#### Scenario: A stop on a role or on the App credential is not in the budget

- **WHEN** a condition stops a role, or the Igor's own GitHub App credential
- **THEN** budget reporting is unchanged by it

### Requirement: Reading the budget changes no condition

Reading budget reporting SHALL clear no condition, and SHALL leave each open condition's
recurrence count and cooldown as they were.

#### Scenario: The report does not clear what it reports

- **WHEN** the budget has been read while conditions are open
- **THEN** each open condition's recurrence count and cooldown are unchanged

#### Scenario: The command's own passing read clears no condition

- **WHEN** a seat's `seat:<id>:decrypt` is open, the seat's file has been fixed since Igor
  last read it, and an operator who can read the key file that decrypts seat files
  runs `igor budget`, which decrypts the file
- **THEN** `seat:<id>:decrypt` is still open, and the seat's line still names it
