## ADDED Requirements

### Requirement: A seat a condition has stopped reads as stopped

Budget reporting SHALL show a seat that an open condition has stopped on a line of the seat's
own that says it is stopped, except as *Not every open condition on a seat shows it as stopped*
says. The line SHALL give the cure key of each open condition on the seat and what would clear
it, and the headroom the seat still has against each reserve that applies to it.

#### Scenario: A stopped seat says so on its own line

- **WHEN** an operator inspects the budget and a condition has stopped a seat
- **THEN** the report says so once for that seat, naming the cure key and what would clear it

#### Scenario: A seat stopped on its unreadable token says both

- **WHEN** a seat's token cannot be read, and the condition that opens on it, one no later read
  clears, has stopped the seat
- **THEN** the seat's line shows it as stopped, naming the condition, and also says its credential
  could not be read

#### Scenario: A stopped seat the command cannot decrypt says both

- **WHEN** a stopped seat is one whose credential #171 keeps in an encrypted seat file, and the
  operator running `igor budget` cannot read the key file that decrypts seat files
- **THEN** the seat's line shows it as stopped, naming each open condition, and also says it was
  not checked, as #171 requires

#### Scenario: A role's larger reserve sets a stopped seat's headroom

- **WHEN** a stopped seat declares reserve 0, and a role it serves declares reserve 0.3
- **THEN** that role's headroom on the seat is shown against the reserve of 0.3 that #171's *A
  role may hold back more of a seat than the seat does* sets for the role on that seat

#### Scenario: Stopped is not out of headroom

- **WHEN** a stopped seat still has headroom in both windows
- **THEN** the report shows the seat's headroom against the reserve that applies, and the stop
  that is keeping the seat unspent

#### Scenario: Stopped is not awaiting a reading, nor holding back

- **WHEN** one seat is stopped, a second has no reading of its windows taken since they last
  reset, and a third has only its reserve left in its windows, the state #143 calls holding back
- **THEN** the report shows three different states, one on each seat's line

### Requirement: Not every open condition on a seat shows it as stopped

A seat whose open conditions are all of the kind #171 calls read-cleared SHALL be shown as #171
shows a seat with such a condition, naming each open condition, and not as stopped. A seat whose
only open condition is its refused credential SHALL be shown as *A seat stopped only by a
refused credential keeps that line* says.

#### Scenario: A seat Igor could not decrypt reads as unreadable

- **WHEN** a seat's only open condition is that Igor could not decrypt its seat file, and the
  command running the report cannot decrypt it either: in one case decryption fails with the key
  file the command read, and in another the command cannot read the key file
- **THEN** the report shows the seat as unreadable in the first case and as not checked in the
  second, as #171 requires, naming the condition in both
- **AND** it does not show the seat as stopped

#### Scenario: A malformed seat file's seat reads as #171 shows it

- **WHEN** a seat's only open condition is `seat:<id>:file`, for its malformed seat file
- **THEN** the report shows the seat as #171 shows a seat whose file Igor rejected as malformed,
  naming the condition
- **AND** it does not show the seat as stopped

### Requirement: A seat stopped only by a refused credential keeps that line

A seat whose only open condition is its refused credential SHALL be shown on the
refused-credential line of `stuck-conditions`' *Reporting tells a refused credential from an
unreadable one, and clears nothing*, not on the line that says it is stopped, because the
refused-credential line already says what stopped it. The line SHALL name the condition.

#### Scenario: A refused credential alone keeps its own line

- **WHEN** a seat's only open condition is its refused credential
- **THEN** the report shows it on the refused-credential line, not on the stopped line

#### Scenario: A refused credential beside another condition is a stop

- **WHEN** a seat has its refused-credential condition open, which stops it, and a second
  condition on the seat, such as Igor failing to decrypt its seat file
- **THEN** the report shows the seat on the line that says it is stopped, naming both conditions

### Requirement: Only a seat's conditions appear in budget reporting

A condition not scoped to a seat, such as one that stops a role or the Igor's own GitHub App
credential, SHALL NOT appear in budget reporting.

#### Scenario: A stop on a role or on the App credential is not in the budget

- **WHEN** a condition stops a role, or the Igor's own GitHub App credential
- **THEN** budget reporting is unchanged by it

### Requirement: Reading the budget changes no condition

Reading budget reporting SHALL open no condition, clear none, and leave each open condition's
recurrence count and cooldown as they were. The reads the command itself makes of a seat's
file or token SHALL NOT count as reads that open or clear a condition.

#### Scenario: The report does not clear what it reports

- **WHEN** the budget has been read while conditions are open
- **THEN** each open condition's recurrence count and cooldown are unchanged
