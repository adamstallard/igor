## REMOVED Requirements

### Requirement: Limits Igor records but the loop does not enforce are still shown

**Reason**: The live `/usage` read was the only source that named a limit on one model, and this
change removes it. Rows already in the log from that read
carry a source that Igor, since #143, does not know, so it skips them. No such limit is left to show.

**Migration**: None. `igor budget` shows each seat's session and week limits.

### Requirement: An observation records how full a window was, and when it resets

**Reason**: It has a rule and a scenario for an observation of a limit on one model, and nothing makes such an
observation any more. The rest stands unchanged in *An observation records a window's fullness and its reset*.

**Migration**: None.

### Requirement: A seat whose credential yields no window is judged on its recorded observations

**Reason**: It decides by what a live `/usage` read answers, and this change removes that read. Every seat
whose token is available is then judged on its recorded observations, by *A seat's fullness is read from
the seat, not supplied by a person* and *The line is checked against the newest unreset reading, a
refusal included*, or by *A seat with no reading is drawn on only where its line is the whole window*.

**Migration**: None.

## ADDED Requirements

### Requirement: An observation records a window's fullness and its reset

A capacity observation SHALL record the seat, the window, the fraction consumed, the instant it was
taken, the instant the window resets, and its source: a `rate_limit_event` (`stream`), or a provider
limit error that no `stream` row records (`limit`). The reset SHALL be recorded as an absolute time, so that it can be compared with the present.

#### Scenario: One record shape for every source

- **WHEN** a reading of seat `adam`'s week is recorded from a run's stream
- **THEN** it is a row such as
  `{"at":…,"seat":"adam","window":"week","percentUsed":86,"resetsAt":…,"source":"stream"}`, the
  shape a `limit` row also has

#### Scenario: A limit error becomes an observation at 100%

- **WHEN** the provider refuses a run because a window is exhausted, and the run's stream
  reported no refusal, and its envelope gives a reset two hours away
- **THEN** an observation is recorded at 100% for that window, with that reset and source `limit`

#### Scenario: A reading becomes an observation

- **WHEN** a run's output stream carries a `rate_limit_event` reporting a window's fullness and
  reset
- **THEN** an observation is recorded with that fullness, that reset, and source `stream`

#### Scenario: A reset that cannot be resolved is not invented

- **WHEN** an observation's reset time cannot be resolved to a comparable instant
- **THEN** the observation is still recorded
- **AND** it yields no capacity figure and places no window boundary
- **AND** it stops bearing on the present one window length after it was taken

## MODIFIED Requirements

### Requirement: A seat's fullness is read from the seat, not supplied by a person

How full a seat is SHALL be established from the seat itself: from its recorded observations. The
system MUST NOT require a person to submit a usage figure, and neither a usage figure nor a capacity
SHALL be configured.

#### Scenario: Capacity established without a person

- **WHEN** an Igor needs to know whether it may spend
- **THEN** the seat's usage comes from recorded observations of that seat, including readings taken
  with its own credential in a run's or a probe's stream
- **AND** no human supplies how full the window is

#### Scenario: A seat is read through its own credential

- **WHEN** a seat declares where its token is held
- **THEN** the reading is taken using that token
- **AND** the figure therefore describes that seat and no other

### Requirement: The line is checked against the newest unreset reading, a refusal included

The line SHALL be checked against the window's newest unreset reading, whether that is a `stream`
reading or a refusal, including a refusal that came with no `rate_limit_event`.

#### Scenario: Work may start once the line has risen past the reading

- **WHEN** a seat's newest unreset week reading was at or past its line when taken, the line has since
  risen past it, and the seat's session is below its line
- **THEN** work may start on the seat, on that reading, with no probe made first

#### Scenario: A refusal is the reading until its reset

- **WHEN** a seat's newest observation of its session is a refusal recorded from a run's envelope,
  and its reset has not passed
- **THEN** the session's reading is 100%, and no work starts on the seat
- **AND** once the reset passes, that row no longer bears on the session

### Requirement: A seat passed over as unread gets no call but a read of it

No call SHALL be made on a seat for a role while the seat is passed over for that role for want of a
reading, apart from a seat probe.

#### Scenario: A seat passed over as unread is left to the seat probe

- **WHEN** a seat declares a reserve of 0.5, has no unreset reading of its week, and is passed over
- **THEN** no call is made on it for that role but a seat probe
- **AND** it is left to the seat probe

### Requirement: A seat shut in both windows returns on the later of the two

Where a seat is shut in both its session and its weekly window, and both returns can be placed on
a clock, the hour stated for that seat SHALL be the later of the two, whichever window it belongs
to and whether it is a reset or a line's crossing. This governs which of a seat's own hours is
stated, not how seats are ordered: a role is still back when its first seat is.

#### Scenario: The later hour is stated for a seat that could be read

- **WHEN** a seat's own reading reports both windows exhausted, the week returning at 5pm and
  the session at 8pm
- **THEN** the hour stated for that seat is 8pm
- **AND** the week's hour is not chosen for being the week's

#### Scenario: The later hour is stated for a seat that could not be read

- **WHEN** readings and refusals in the log shut a seat in both windows, and since they were recorded
  no run or seat probe has read the seat
- **THEN** the hour stated for that seat is the later of the two returns

#### Scenario: Both paths answer alike

- **WHEN** two seats are shut in both windows with the same two return times, one by refusals and
  one by its line, two of the paths by which a window shuts
- **THEN** the same hour is stated for each

#### Scenario: A return that cannot be placed is not ordered against

- **WHEN** one of a seat's two shut windows names no return, or names one that cannot be
  resolved to a comparable instant
- **THEN** the hour stated for that seat is not arrived at by comparing the two
- **AND** which hour is stated is decided by the rules already governing an unplaceable return,
  which this requirement does not disturb

#### Scenario: The role is still back on its earliest seat

- **WHEN** several seats that serve the role are each shut in both windows
- **THEN** each seat answers with the later of its own two returns
- **AND** the role's stated return is the earliest of those
