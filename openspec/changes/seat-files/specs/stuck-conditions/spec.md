## ADDED Requirements

### Requirement: A read-cleared condition opens on a failing read and clears on a passing one

A read-cleared condition SHALL be one on something Igor reads, such as a file. The first failing
read SHALL open it, unless the rule using it sets how many reads in a row must fail. It SHALL stop
no role by itself. The log row that opens it SHALL start no cooldown, though other conditions' rows
do (*A row that starts a cooldown is its occurrence row*). It SHALL clear only when a later read
passes, an exception to *A condition clears by not recurring, and a probe is what observes that*.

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

#### Scenario: The condition stops no role by itself

- **WHEN** a read-cleared condition on a seat file is open, and the role that seat serves has
  another eligible seat
- **THEN** the role keeps working on that other seat
- **AND** only the seat whose file failed to read is out of use

#### Scenario: Where the failed read leaves a role no seat, seat-budget decides

- **WHEN** a read-cleared condition on a seat file is open, and the role that seat serves has no
  other eligible seat
- **THEN** the role hands off rather than stops, as seat-budget's *A role with no eligible seat stops
  only on conditions no read clears* says
- **AND** the condition records the fault, names its cure, and is reported like any other
  condition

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

As an exception to *A condition that recurs stops the affected scope from taking new work*,
*Conditions are counted, not graded* and *No recurrence count or cooldown is fixed here*, the number
of failing reads that opens a read-cleared condition SHALL be fixed by the rule that uses it, not
configured, and the condition SHALL stop no role however often it recurs.

#### Scenario: A configured threshold does not delay a read-cleared condition

- **WHEN** the configured recurrence threshold is 5, and one lore read cannot decrypt a seat's file
- **THEN** `seat:<id>:decrypt` opens on that read

### Requirement: A read appends a condition row only when it changes one

A read SHALL append a condition row only where it opens or clears a read-cleared condition.

#### Scenario: A read that changes nothing appends no row

- **WHEN** a read leaves a read-cleared condition as it was, open or clear
- **THEN** no condition row is appended

### Requirement: A seat's condition spares a role with another seat

As an exception to *A condition's scope is its cure's scope*, a condition on a seat SHALL take the
seat, not its roles, out of use for every Igor until the condition clears or is due a probe (see *A
probe is due once its cooldown has passed and no probe row holds the scope*). A role that another
eligible seat serves SHALL NOT stop. Whether a role with no eligible seat stops SHALL be as
`seat-budget`'s *A role with no eligible seat stops only on conditions no read clears* says.

#### Scenario: A seat-scoped condition passes the seat over for a role with another seat

- **WHEN** a seat that serves a role is under an open condition, and the role's other seat is
  eligible
- **THEN** that role draws on the other seat and does not stop

#### Scenario: A role left with no eligible seat follows seat-budget

- **WHEN** the only seat serving a role is under an open condition that is neither read-cleared nor
  due a probe, such as one for a refused credential that is still in its cooldown
- **THEN** the role stops

#### Scenario: An undecryptable seat's condition stops no role

- **WHEN** the only seat serving a role is under a condition because Igor could not decrypt its
  file
- **THEN** the role does not stop, and hands off naming the condition

### Requirement: An Igor whose clock is off does not choose a seat due a probe

The requirement *An Igor whose clock is more than 2.5 minutes off bids for no probe* keeps an Igor
from bidding. Such an Igor SHALL treat a condition due a probe as one not due, an exception to each
requirement that lets a seat be chosen once its condition is due a probe, among them `seat-budget`'s
*A handoff for want of a seat names each open condition*. Its report SHALL say that it cannot test
the condition now, and that its machine's clock is why.

#### Scenario: A clock that is off keeps out a seat whose cooldown has passed

- **WHEN** an Igor's clock is an hour off GitHub's, and the cooldown of a refused credential's
  condition on its role's only seat has passed
- **THEN** the Igor does not choose the seat, and the role stops, as `seat-budget`'s *A role with no
  eligible seat stops only on conditions no read clears* says
- **AND** the reason says that this machine's clock is too far off to take the probe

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

Where handoffs repeatedly record one *cure key*, which names what would cure the fault and so the
scope it affects, that scope SHALL stop taking new items until the condition clears. Its Igors SHALL
say which key stopped it and its cure.

A first occurrence opens no condition, with three exceptions. A refused GitHub App credential opens
the Igor-scoped condition, as the Igor can do no work. One probe run that shows the fault can open a
condition, as *A probe row a run or void row ended keeps that end* says. A read-cleared condition
follows its own rules.

#### Scenario: A recurring condition stops the scope

- **WHEN** one cure key has been recorded as the cause of a handoff enough times
- **THEN** the scope that key names takes no new items

#### Scenario: A first occurrence is not a condition

- **WHEN** a cure key is recorded for the first time, and none of the three exceptions holds
- **THEN** the scope goes on taking items

#### Scenario: A refused App credential stops at once

- **WHEN** GitHub refuses the Igor's App credential once
- **THEN** the Igor-scoped condition opens, and the Igor takes no new item

#### Scenario: The stop names its cure

- **WHEN** a scope stops on a condition
- **THEN** its Igor's report gives the cure key and what a person would have to change, and does not
  say only that the scope is unavailable

#### Scenario: The record says which kind of idle this is

- **WHEN** a cycle takes no work because a condition is open
- **THEN** the decision record names the condition and its key, distinctly from an exhausted
  budget, from holding back at the line, and from an empty queue

### Requirement: A seat's refused credential is a condition on that seat

A run the provider refuses for authentication SHALL mint `seat:<id>:credential` for the seat it ran
on, recorded with a full SHA-256 hash of that seat's own token.

A seat whose credential condition is open and not due a probe SHALL be passed over before its
headroom is checked, and the reason given SHALL be that the provider refused its credential, not
unreadable usage or no headroom.

#### Scenario: A refused credential is named where it is refused

- **WHEN** a run that did not finish comes back with the provider's authentication-error status
- **THEN** `seat:<id>:credential` is minted for the seat it ran on
- **AND** the execution record carries a full hash of the credential the run used

#### Scenario: A seat's own reading does not overrule the condition

- **WHEN** a seat with an open credential condition that is not due a probe reports headroom, or
  reports nothing at all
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
