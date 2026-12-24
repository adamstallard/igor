## ADDED Requirements

### Requirement: A read-cleared condition opens on a failing read and clears on a passing one

A read-cleared condition SHALL be a condition on something Igor reads, such as a file. It SHALL
open on the number of failing reads in a row that the rule using it sets, or on the first where
that rule sets none, and SHALL stop nothing by itself. As an exception to *A condition clears by
not recurring, and a probe is what observes that*, it SHALL clear only when a later read passes,
never by a probe item or after a cooldown.

#### Scenario: A failing read opens the condition at once

- **WHEN** a read of a file that a read-cleared condition watches fails for the first time, and
  the rule using the condition sets no count
- **THEN** the condition opens, without waiting for a recurrence

#### Scenario: A rule that sets a count opens the condition on that count

- **WHEN** the rule using a read-cleared condition sets three failing reads in a row, and two
  reads in a row have failed
- **THEN** the condition is not open
- **AND** it opens when the third read in a row fails

#### Scenario: A passing read clears it, with no probe

- **WHEN** a later read of that file passes
- **THEN** the condition clears, with no cooldown waited and no probe item taken

#### Scenario: The condition stops nothing by itself

- **WHEN** a read-cleared condition on a seat file is open, and the role that seat serves has
  another eligible seat
- **THEN** the role keeps working on that other seat
- **AND** only the seat whose file failed to read is out of use

#### Scenario: Where the failed read leaves a role no seat, seat-budget decides

- **WHEN** a read-cleared condition on a seat file is open, and the role that seat serves has no
  other eligible seat
- **THEN** the seat's token is still missing, and seat-budget's
  *A role with no eligible seat stops only on conditions no read clears* says what follows: the role hands off rather than stops
- **AND** the condition records the fault, names its cure, and is reported like any other
  condition

#### Scenario: A rule using the kind states only its own particulars

- **WHEN** a rule opens a condition of this kind
- **THEN** it cites this requirement and states only what is read, what counts as failing, how
  many failing reads in a row open the condition, what the condition is on and, where it is not
  every passing read, which later reads clear it

### Requirement: A rule may name the reads that clear its read-cleared condition

As an exception to *A read-cleared condition opens on a failing read and clears on a passing one*,
where the rule using such a condition names the later reads that clear it, the condition SHALL clear
on those reads alone. The rule may leave out some passing reads, and may include one that does not
pass.

#### Scenario: A passing read the rule leaves out does not clear the condition

- **WHEN** a rule says that a read of an older commit than the refused one does not clear its
  condition, and such a read passes
- **THEN** the condition stays open

### Requirement: A read-cleared condition's count is fixed by its rule

As an exception to *Conditions are counted, not graded* and *No recurrence count or cooldown is
fixed here*, the number of failing reads that opens a read-cleared condition SHALL be fixed by the
rule that uses it, not configured, and the condition SHALL stop no scope however often it recurs.

#### Scenario: A configured threshold does not delay a read-cleared condition

- **WHEN** the configured recurrence threshold is 5, and one lore read cannot decrypt a seat's file
- **THEN** `seat:<id>:decrypt` opens on that read

### Requirement: A read appends a condition row only when it changes one

A read SHALL append a condition row only where it opens or clears a read-cleared condition.

#### Scenario: A read that changes nothing appends no row

- **WHEN** a read leaves a read-cleared condition as it was, open or clear
- **THEN** no condition row is appended

### Requirement: A seat's condition spares a role with another seat

As an exception to *A condition's scope is its cure's scope*, a condition on a seat SHALL take that
seat out of use and SHALL NOT stop a role that another eligible seat serves. Whether a role with no
eligible seat stops SHALL be as `seat-budget`'s *A role with no eligible seat stops only on
conditions no read clears* says.

#### Scenario: A seat-scoped condition passes the seat over for a role with another seat

- **WHEN** a seat's token cannot be read, and a role drawing on it is served by another eligible
  seat
- **THEN** that role draws on the other seat and does not stop

#### Scenario: A role left with no eligible seat follows seat-budget

- **WHEN** the only seat serving a role is under an open condition that is not read-cleared, such
  as one for a refused credential
- **THEN** the role stops

#### Scenario: An undecryptable seat's condition stops no role

- **WHEN** the only seat serving a role is under a condition because Igor could not decrypt its
  file
- **THEN** the role does not stop, and hands off naming the condition

### Requirement: A seat refused and unreadable at once is reported as both

Where a seat's `seat:<id>:credential` and its `seat:<id>:decrypt` or `seat:<id>:file` are both open,
budget reporting and the reason for passing the seat over SHALL name both, because each has its own
cure. This is an exception to *A seat's refused credential is a condition on that seat* and to
*Reporting tells a refused credential from an unreadable one, and clears nothing*, which name the
refused credential alone.

#### Scenario: A refused seat whose file no longer decrypts names both

- **WHEN** `seat:bob:credential` is open, and a later lore read cannot decrypt `seats/bob.yaml`
- **THEN** `seat:bob:credential` stays open and `seat:bob:decrypt` opens
- **AND** `bob`'s line in `igor budget` names both conditions, and the reason for passing `bob` over
  names both

## MODIFIED Requirements

### Requirement: A condition that recurs stops the affected scope from taking new work

Where the same cure key is recorded as the cause of a handoff repeatedly, the scope that key names
SHALL stop taking new items until the condition clears, and SHALL say which key stopped it and what
would cure it. Recurrence is the trigger, with two exceptions. A refused GitHub App credential opens
on its first occurrence and stops the Igor, as `app-identity` requires. A read-cleared condition
opens on as many failing reads in a row as its rule sets, one where it sets none, and stops nothing.

#### Scenario: A recurring condition stops the scope

- **WHEN** one cure key has been recorded as the cause of a handoff enough times
- **THEN** the scope that key names takes no new items

#### Scenario: A first occurrence is not a condition

- **WHEN** a cure key is recorded for the first time, other than a refused App credential or a
  read-cleared condition
- **THEN** work continues, because one occurrence is what finds the cure

#### Scenario: A refused App credential stops at once

- **WHEN** GitHub refuses the Igor's App credential once
- **THEN** the Igor-scoped condition opens, and the Igor takes no new item

#### Scenario: The stop names its cure

- **WHEN** a scope stops on a condition
- **THEN** it states the cure key and what changing it would take, rather than reporting itself
  unavailable

#### Scenario: The record says which kind of idle this is

- **WHEN** a cycle takes no work because a condition is open
- **THEN** the decision record names the condition and its key, distinctly from an exhausted
  budget, from holding back at the line, and from an empty queue

### Requirement: A seat's refused credential is a condition on that seat

A run the provider refuses for authentication SHALL mint `seat:<id>:credential` for the seat it ran
on, recorded with a full SHA-256 hash of that seat's own token.

A seat whose credential condition is open SHALL be passed over before its headroom is checked, and
the reason given SHALL be that the provider refused its credential, not unreadable usage or no
headroom.

#### Scenario: A refused credential is named where it is refused

- **WHEN** a run that did not finish comes back with the provider's authentication-error status
- **THEN** `seat:<id>:credential` is minted for the seat it ran on
- **AND** the execution record carries a full hash of the credential the run used

#### Scenario: A seat's own reading does not overrule the condition

- **WHEN** a seat with an open credential condition reports headroom, or reports nothing at all
- **THEN** it is passed over, and the reason is the refused credential

#### Scenario: The published record discloses no credential

- **WHEN** a refusal is recorded to a log that is committed
- **THEN** it carries a full cryptographic hash of the credential and no part of the credential

#### Scenario: A lent seat's credential is hashed after decryption

- **WHEN** a seat whose file carries `encrypted_token` is refused
- **THEN** the credential hashed is the decrypted token that seat-budget's *A seat's token
  travels as ciphertext in its file* defines, never the ciphertext

### Requirement: Reporting tells a refused credential from an unreadable one, and clears nothing

Budget reporting SHALL show a seat with an open credential condition on a line of the seat's own,
distinctly from a seat whose credential could not be read. It SHALL offer a way to print, for each
seat, which credential resolves, identified by its source and its hash and never by the credential
itself, how many runs the provider refused it on, and when its next probe is due. Reading any of
this SHALL NOT clear the condition, and no command SHALL clear it.

#### Scenario: A stopped seat reads as stopped on its credential

- **WHEN** an operator inspects the budget, and a seat whose token can be read has an open
  credential condition
- **THEN** the report says so once, for the seat
- **AND** it does not report that seat as having an unreadable credential

#### Scenario: The condition can be inspected without being cleared

- **WHEN** an operator asks for the credential state
- **THEN** the credential that resolves, the number of refusals and when the next probe is due
  are printed
- **AND** the credential is shown by its source and its hash, never itself
- **AND** the condition is unchanged by having been read

#### Scenario: No command clears a credential condition

- **WHEN** an operator wants an open credential condition cleared
- **THEN** no command clears it
