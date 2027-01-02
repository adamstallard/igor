## ADDED Requirements

### Requirement: A worker run's rate-limit event is recorded as a reading of the seat that paid

Where a worker run's stream carries a `rate_limit_event`, the run's last one SHALL be recorded as a
`stream` observation of the seat the gate chose, with each window's fraction consumed and reset.

#### Scenario: A run's event becomes an observation per window

- **WHEN** a worker run's stream carries a `rate_limit_event` reporting the five-hour window at
  `0.07` and the seven-day window at `0.86`, with their resets
- **THEN** an observation of the paying seat's session window at 7% and one of its week window at
  86% are recorded, each with its reset
- **AND** each is recorded with source `stream`

#### Scenario: Several events, one reading

- **WHEN** a run's stream carries more than one `rate_limit_event`
- **THEN** only the last is recorded

#### Scenario: An unknown window is not guessed

- **WHEN** the event reports a window other than the five-hour and seven-day ones, such as
  `seven_day_overage_included`
- **THEN** that window is not recorded as the session or the weekly window
- **AND** it is not recorded at all

### Requirement: A reading keeps its event's status, threshold and overage

Of the rows recorded from one `rate_limit_event`, the row of the window that the event's
`rateLimitType` names SHALL be marked as the one the event named and carry the event's status
and `surpassedThreshold`. Every row SHALL record whether extra usage is spent.

#### Scenario: The warning and its threshold are kept

- **WHEN** the event's status is `allowed_warning` with `surpassedThreshold` `0.75` about the
  seven-day window
- **THEN** the week observation records that status and that threshold

#### Scenario: Overage is kept

- **WHEN** the event carries `isUsingOverage`, true or false
- **THEN** every observation recorded from that event carries its value

#### Scenario: Only the row of the window the event names is marked

- **WHEN** an event whose `rateLimitType` is `seven_day` reports both the five-hour and the
  seven-day window
- **THEN** the week observation is marked as the window the event named
- **AND** the session observation is not

### Requirement: A rejected event is a refusal only where its run errored

A `rejected` event SHALL be recorded as a refusal, at 100% of the window it names with that
window's reset, only where the run that carried it ended in error.

#### Scenario: A rejection that ended the run is a refusal

- **WHEN** a run's last event has status `rejected` about the seven-day window, with its reset, and
  the run ended in error
- **THEN** the week observation is recorded at 100%, with that reset

#### Scenario: A rejection the run finished around is not a refusal

- **WHEN** a run's last event has status `rejected` and the run's terminal envelope, the
  JSON result it prints as it exits, reports success
- **THEN** its observations are recorded at the figures the event gives, not as a refusal

### Requirement: Every model session of an item's work yields a reading

A worker run is the worker's model session on an item. Every other model session that the Igor
starts while it works that item SHALL be read as a worker run is: the last `rate_limit_event` in
its stream is recorded as a `stream` reading of the seat whose token the session used, under
every rule this capability states for a worker run's event.

#### Scenario: A later session of an item's work is read too

- **WHEN** the Igor, working an item, starts a model session after the worker's own, on the token
  of seat `fleet-1`, and that session's stream carries a `rate_limit_event`
- **THEN** the event is recorded as `stream` observations of `fleet-1`, timed when it arrived, as a
  worker run's event is

### Requirement: A stream reading is timed when it arrived, not when the run ended

An observation taken from a worker's stream SHALL carry the instant the event was received as the
instant it was taken.

#### Scenario: A stream reading carries its arrival instant

- **WHEN** a run's `rate_limit_event` arrives at 10:00 and the run ends at 10:20
- **THEN** the observations from it are recorded as taken at 10:00

### Requirement: A capacity counts no spend after its observation

The spend a seat's capacity is derived from SHALL be only spend recorded up to the instant the
capacity's observation was taken.

#### Scenario: The run's own spend is not in the numerator

- **WHEN** a capacity is derived from a stream reading
- **THEN** the spend of the run that carried it is not counted in the numerator

### Requirement: A window is taken to be at least as full as its newest reading says

An instance of a window is one stretch between resets. Until its reset passes, a reading is
unreset (or unexpired). While it is also its instance's newest reading, the window SHALL be treated
as at least that full. A reading SHALL NOT describe a later instance of the window.

#### Scenario: An old reading still bounds the present

- **WHEN** a seat's newest reading of a window is hours old and its reset has not passed
- **THEN** the window is treated as at least that full
- **AND** reporting shows the figure with the time it was taken

#### Scenario: A reset ends what the reading says

- **WHEN** the reset a reading reported has passed
- **THEN** the reading no longer bears on that window's fullness
- **AND** it remains in the log

### Requirement: A newer reading of an instance replaces an older one

A newer reading of the same instance of a window SHALL replace an older one even where it is lower,
and even where the older one is at 100%, a refusal or not. A window that a reading at 100% shut
therefore reopens once a newer reading of it is below 100% and below the window's line (*A window's
reserve line is 1 − r × remaining*).

#### Scenario: A newer, lower reading governs

- **WHEN** a seat's week reading is 60% at 09:00 and 40% at 11:00, in one instance of the week
- **THEN** the window is treated as at least 40% full

#### Scenario: A newer, lower reading reopens a refused window

- **WHEN** a seat with a reserve of 0.3 has an unreset refusal of its week from 09:00, half the week
  remains, and a seat probe at 11:00 reads the week at 2% with the same reset
- **THEN** the week is treated as at least 2% full, and work may start on the seat, because its line
  is 85%

#### Scenario: A newer reading at or past the line reopens nothing

- **WHEN** a seat's session was refused, and a newer reading of that instance is 90% while the
  session's line is 80%
- **THEN** no work starts on the seat

### Requirement: The newer of two readings is the one taken later

Which of two readings of a window is newer SHALL be decided by the instants at which they were
taken, whatever the order in which they were recorded. Of two taken at the same instant, the one
with the higher figure SHALL count as the newer.

#### Scenario: A reading from before a refusal does not lift it

- **WHEN** a worker run's last event arrives at 10:00 with the week at 95%, another run on the seat
  is refused at 10:05 for the week, and the first run ends and is recorded at 10:30
- **THEN** the refusal is the newer reading, and the week stays shut

#### Scenario: Readings recorded out of order are judged by their times

- **WHEN** a refusal of a seat's week taken at 10:05 is recorded after a reading of 2% taken at 11:00
- **THEN** the reading of 2% is the newer, and the refusal does not shut the week

#### Scenario: Two readings taken at once count as the higher

- **WHEN** a reading of 40% and a refusal of the same window were taken at the same instant
- **THEN** the refusal counts as the newer, and the window is shut

### Requirement: A refusal the stream reports is not recorded twice

Where the last `rate_limit_event` of a worker run is a `rejected` event that is recorded as a
refusal, and the run's terminal envelope is also recognised as a usage limit, one observation of the
refusal SHALL be recorded, from the stream.

#### Scenario: One refusal, one row

- **WHEN** a run's last event is a `rejected` event that names the session, with its reset, and
  the run's envelope reports a usage limit too
- **THEN** exactly one observation of the refusal is recorded, from the stream

### Requirement: A refusal no stream row records comes from the envelope

Wherever no stream observation of a run's refusal is recorded, as where only the envelope reports
it, or the stream's `rejected` event cannot be read or names a window other than the session and the
week, the refusal SHALL be recorded from the envelope.

#### Scenario: An unreadable rejected event leaves the envelope to record the refusal

- **WHEN** a run's stream carries a `rejected` event missing fields the parser needs, and
  its envelope reports a usage limit
- **THEN** one observation of the refusal is recorded, from the envelope

#### Scenario: A refusal of a window the stream does not record is recorded from the envelope

- **WHEN** a run's stream carries a `rejected` event naming a window other than the session and
  the week, and its envelope reports a usage limit
- **THEN** the refusal is recorded from the envelope, so the seat is held as for any refusal

#### Scenario: No event, the envelope still records

- **WHEN** a run is refused and its stream carried no `rate_limit_event`
- **THEN** the refusal is recorded from the envelope as before

### Requirement: A refusal from an envelope is assigned a window by its reset

Where a refusal is recorded from an envelope, whether a worker run's, a seat probe's or a triage
call's, Igor SHALL infer its window only from the reset recorded with it, never from a window named
in the envelope or in error output, since their text can quote the item. Where that reset is more
than five hours away when the refusal is recorded, the window SHALL be the seat's week, because a
session lasts only five hours. Otherwise, even where no reset is recorded, it SHALL be the seat's
session.

#### Scenario: A reset more than five hours away is the week's

- **WHEN** a refusal is recorded from an envelope at 10:00, with a reset at 15:01 that day
- **THEN** the refusal is recorded against the seat's week

#### Scenario: A reset within five hours is taken for the session's

- **WHEN** a refusal is recorded from an envelope at 10:00, with a reset at 15:00 that day
- **THEN** the refusal is recorded against the seat's session

#### Scenario: A refusal with no readable reset is taken for the session's

- **WHEN** a refusal is recorded from an envelope, and no reset is recorded with it, because the
  envelope gives none, or one that Igor cannot read
- **THEN** the refusal is recorded against the seat's session

#### Scenario: A window named in the envelope is not used

- **WHEN** a refusal is recorded from an envelope that names the seat's week as the window used up,
  with a reset two hours away
- **THEN** the refusal is recorded against the seat's session

### Requirement: A reset further away than any window lasts is ignored

Where an envelope gives a reset more than seven days and one minute away, Igor SHALL record the
refusal with no reset, because no window lasts longer than seven days. The minute allows for Igor's
clock running behind the provider's.

#### Scenario: A reset months away is not recorded

- **WHEN** a run is refused, its envelope has no reset field, and the envelope's result text says the
  limit lasts until a date months away
- **THEN** the refusal is recorded against the seat's session, with no reset

### Requirement: The provider's warning is shown and decides nothing

A reading whose status is `allowed_warning` SHALL be shown in budget reporting with its threshold,
its window and its time, and SHALL NOT change whether work starts on the seat.

#### Scenario: A warning is shown

- **WHEN** a seat's newest unreset reading of its week is `allowed_warning` with threshold 0.75
- **THEN** budget reporting says the provider warned that the seat is past 75% of its week, and
  when that reading was taken

#### Scenario: A warning changes no gate decision

- **WHEN** a seat's newest unreset reading is `allowed_warning` and below the line
- **THEN** work may start on the seat, as for the same reading with status `allowed`

### Requirement: A run with no readable event records no reading from its stream

Where a worker run carries no `rate_limit_event`, or one that cannot be read, the Igor SHALL record
no observation from the stream and SHALL record the run as it would otherwise. That alone SHALL NOT
fail the run. What a budget decision does without a reading is stated by *A seat with no reading is
drawn on only where its line is the whole window*, and for a `budget_share` ceiling by *A role's use
of a seat is measured against its reading*.

#### Scenario: No event, no observation

- **WHEN** a worker run's stream carries no `rate_limit_event`
- **THEN** no observation is recorded from the stream
- **AND** the run is recorded as it would have been otherwise

#### Scenario: A malformed event is not a failed run

- **WHEN** a `rate_limit_event` is missing fields or carries values of the wrong type
- **THEN** no observation is recorded for what cannot be read
- **AND** the run's outcome is unaffected

### Requirement: A seat nothing has read is probed on the Igor server with its own token

In a deployment that declares seats, the server running the Igors, and no other machine, SHALL
probe a seat whose token it holds when any of these is true:

- a window has no unexpired `stream` reading, except the session of a seat that has no session
  window (*A seat with no session window is judged on its week alone*);
- a reading of it keeps the gate from starting a role's work on it, under *A seat held by a reading
  is probed once an hour*;
- its credential condition is open: then once an hour.

#### Scenario: A reserved seat with no reading is probed

- **WHEN** a seat declares a reserve, and has no reading of any window
- **THEN** the server running the Igors makes one seat probe with that seat's token
- **AND** the probe's `rate_limit_event`, if there is one, is recorded as a `stream` reading of
  that seat

#### Scenario: An idle seat is read again once its reading expires

- **WHEN** a seat's newest reading of its session window has passed its reset and no run has been
  made on the seat since
- **THEN** the seat is probed

#### Scenario: A seat with an unexpired reading of every window is not probed

- **WHEN** a seat has an unexpired reading of both its windows, each is below its line and puts no
  role at its `budget_share` ceiling, and the seat has no open credential condition
- **THEN** no probe is made on it

#### Scenario: A probe never runs on a person's machine

- **WHEN** a seat is probed
- **THEN** the call is made by the server running the Igors, with the seat's token as the server
  holds it
- **AND** nothing is installed anywhere else for it

#### Scenario: A seat with an open credential condition is probed hourly

- **WHEN** a seat's credential condition is open, both its windows have an unexpired reading, and it
  was probed less than an hour ago
- **THEN** it is not probed again
- **AND** once an hour has passed it is probed again, even where the last probe exited with an
  error, getting neither a `rate_limit_event` nor an authentication failure

### Requirement: A seat with no session window is judged on its week alone

Where a seat's newest readable `rate_limit_event` reports the seven-day window and no five-hour
window, the seat SHALL be treated as having no session window: its missing session reading SHALL
neither hold it back nor make a probe due. Once an event of that seat reports a five-hour window,
the seat SHALL again be judged on both.

#### Scenario: A reserved seat with no session window is drawn on

- **WHEN** a seat declares a reserve of 0.5, its newest event reports the week at 2% and no
  five-hour window, and half its week remains
- **THEN** work may start on the seat, because its week is below its line of 75%
- **AND** no probe is due for want of a session reading

#### Scenario: A seat with no session window is held by its week

- **WHEN** a seat's newest event shows no session window, and its week reading is at or past the
  week's line
- **THEN** no work starts on the seat

#### Scenario: A session window that appears is judged again

- **WHEN** a seat was judged on its week alone, and a newer event of the seat reports the five-hour
  window at 90%, past the session's line
- **THEN** no work starts on the seat

### Requirement: An event shows no session window only where it names none

An event SHALL show that its seat has no session window only where its `unifiedWindows` holds a
readable seven-day window and neither `unifiedWindows` nor `rateLimitType` names a five-hour
window. An event that names a five-hour window SHALL count as reporting one, even where its figure
cannot be read. Any other event SHALL change nothing about which windows the seat has.

#### Scenario: An unreadable event does not remove the session window

- **WHEN** a seat's session and week have both been read, and its newest event has no seven-day
  window that can be read and names no five-hour window
- **THEN** the seat is still judged on both windows

#### Scenario: A five-hour window with no readable figure is still a window

- **WHEN** a seat's newest event holds a readable seven-day window and a five-hour entry with no
  figure, and the seat has no unexpired session reading
- **THEN** the session is unread, and a probe is due

### Requirement: Older session readings lapse once an event shows no session

Where an event shows that a seat has no session window, every session observation of the seat taken
before that event, a refusal included, SHALL count as one whose window has reset. A session
observation taken at that event's instant or later SHALL bear on the seat as any observation does.

#### Scenario: An older session refusal no longer holds the seat

- **WHEN** a seat has an unreset refusal of its session from 10:00, and an event at 11:00 reports
  its week at 2% and no five-hour window
- **THEN** the refusal does not hold the seat

#### Scenario: A later refusal still holds the seat

- **WHEN** a seat's newest event shows no session window, and a refusal is recorded from an envelope
  after that event, against the session, as *A refusal from an envelope is assigned a window by its
  reset* says
- **THEN** no work starts on the seat, and it is probed once an hour
- **AND** a probe whose event shows no session window lifts the refusal

### Requirement: The log records that an event showed no session window

A week observation recorded from an event SHALL record whether that event showed no session window
or reported one, so that an Igor that restarts knows from the log which windows the seat has. An
observation without that record SHALL NOT count as showing that a seat has no session window.

#### Scenario: A restarted Igor still judges the seat on its week

- **WHEN** a seat's newest event showed no session window, and the Igor restarts
- **THEN** the Igor judges the seat on its week alone, with no probe made to learn it again

#### Scenario: An observation without the record shows nothing

- **WHEN** a seat's only observation is a refusal of its week read from a run's envelope
- **THEN** the seat is still judged on both windows

### Requirement: A record of no session window outlives the week's reset

The record of whether an event showed a session window SHALL count until a newer event of the seat
shows otherwise, even after the reset of the week observation that holds it, when that observation's
usage figure no longer counts. This is an exception to *Observations are appended to their own log
and never rewritten*, under which an observation stops bearing on the present at its reset.

#### Scenario: The record outlives the week's reset

- **WHEN** a seat's newest event showed no session window, and the week it reported has since reset
- **THEN** a probe is due for want of a week reading, and none for want of a session reading

### Requirement: A seat held by a reading is probed once an hour

While a reading of a window keeps the gate from starting a role's work on a seat, the seat SHALL be
due a probe once an hour. A reading does so where it is at 100%, where it is at or past the line the
gate checks for the role, or where it puts the role at its `budget_share` ceiling. The provider
sometimes returns a seat's usage to 0 before its window resets, and only a new reading shows it.

#### Scenario: A refused seat is probed hourly

- **WHEN** a seat has an unreset refusal of its week, whose reset is three days away, and the seat
  was last probed an hour ago
- **THEN** the seat is probed

#### Scenario: A seat at its line is probed hourly

- **WHEN** a seat's week reading is past the week's line, and the seat was last probed an hour ago
- **THEN** the seat is probed
- **AND** where the probe reads the week below its line, work may start on the seat

#### Scenario: A seat whose role is at its ceiling is probed hourly

- **WHEN** a seat's readings are below their lines, a role's `budget_share` ceiling for the week,
  measured against the seat's week reading, is reached, and the seat was last probed an hour ago
- **THEN** that role's `igor serve` process probes the seat
- **AND** where the probe reads the week at 0%, the role is below its ceiling and may start work on
  the seat

#### Scenario: A refused probe leaves the window shut

- **WHEN** a seat's week is shut by a refusal, and the provider refuses the seat's hourly probe for
  a usage limit too
- **THEN** the probe's refusal is recorded, and no work starts on the seat
- **AND** the next probe is made an hour later, with no five-hour back-off

### Requirement: A seat probe that was held off is made once nothing holds it off

Where a seat is due a probe and a rule of this capability keeps it from being probed, the seat SHALL
be probed as soon as no such rule applies. Two requirements hold such rules: *The hourly limit and
the five-hour back-off hold a seat probe off* and *Extra usage holds a seat probe off*.

#### Scenario: The hourly limit only delays a probe

- **WHEN** a seat's session reading expires at its reset, the seat was probed 40 minutes earlier,
  and no run is made on the seat
- **THEN** the seat is probed 20 minutes after that reset, once the hourly limit allows

### Requirement: A seat probe is one minimal call on the seat's own token alone

A seat probe SHALL be one minimal `claude -p` call with the seat's own token, run from the
directories *A seat probe runs where only the Igor can write* places. The probe's environment SHALL
be set explicitly, as task-execution requires of a worker's environment, and SHALL hold no other
credential.

#### Scenario: A probe loads no project's settings

- **WHEN** a seat is probed
- **THEN** the call runs from an empty directory, with `HOME` set to a second empty directory
- **AND** every directory above the first has passed the check of *Every directory above a seat
  probe is checked before it is spawned*

#### Scenario: A probe is minimal

- **WHEN** a seat is probed
- **THEN** the call uses the cheapest model, a trivial prompt and no tools

#### Scenario: A probe reads the stream

- **WHEN** a seat is probed
- **THEN** the call runs with `--output-format stream-json --verbose`, on the seat's token alone

### Requirement: Every seat probe is recorded as spend on the seat it read

Every seat probe SHALL be recorded on a spend row, an execution-log row that carries a cost, against
the probed seat. The row SHALL be marked as a seat probe, and SHALL hold its cost (0 if none was
reported) and its answer, one of those that *A seat probe records what its answer shows* lists.
Capacity and reporting SHALL count that cost.

#### Scenario: A probe's cost is recorded

- **WHEN** a seat probe completes
- **THEN** its reported cost is recorded against the seat it read, as a seat probe
- **AND** capacity and reporting count it
- **AND** it counts as no role's spend, so it raises no role's share of the seat's cost, which the
  role's `budget_share` ceiling is measured with

### Requirement: A seat probe's cost is no role's spend

Whichever role's Igor makes a seat probe, its cost SHALL be no role's spend and SHALL count toward
no `budget_share` ceiling, because the probe's reading serves every role that may draw on the seat.

#### Scenario: A probe leaves every role's share as it was

- **WHEN** two roles each account for half of the recorded cost of the runs on a seat, and one role's
  Igor then makes a seat probe of it
- **THEN** each role's share of the seat, as its ceiling measures it, is still half

### Requirement: The probe limits are computed from the recorded probes

Any Igor, after a restart too, SHALL work out whether a seat is held off by the limits of *The
hourly limit and the five-hour back-off hold a seat probe off* from the spend rows recorded for seat
probes.

#### Scenario: A restart keeps the probe limits

- **WHEN** an Igor restarts less than an hour after a probe of a seat was recorded
- **THEN** it does not probe that seat until an hour after the recorded probe

#### Scenario: Another Igor tells a refused probe from one that failed

- **WHEN** one Igor recorded a probe refused for a usage limit on one seat, and one that failed with
  no readable event on another, both more than an hour and less than five hours ago
- **THEN** another Igor may probe the first seat, and not the second, whose credential condition is
  not open

### Requirement: A seat probe's spend row counts toward no condition

The spend row of a seat probe SHALL NOT count toward any condition on the seat. A probe's check of
the seat's credential is a separate row, which carries no cost.

#### Scenario: A probe's spend row counts toward no condition

- **WHEN** a seat probe is recorded on a spend row
- **THEN** that row neither opens nor clears any condition on the seat, and leaves the count of each
  as it was

### Requirement: The hourly limit and the five-hour back-off hold a seat probe off

A seat SHALL NOT be probed more than once an hour, counted from the most recent probe of it any Igor
recorded; two Igors starting at once may both probe. After a probe that receives no readable
`rate_limit_event`, the seat SHALL NOT be probed again for five hours, unless the probe was refused
for a usage limit or for its credential, or the seat's credential condition is open. A process SHALL
NOT start a probe of a seat while one that it started on that seat is still running.

#### Scenario: No event, no observation, no loop

- **WHEN** a seat probe receives no `rate_limit_event`, whether or not it exits with an error, and
  is answered with neither a usage limit nor an authentication failure
- **THEN** no observation is recorded
- **AND** that seat is not probed again for five hours, unless its credential condition is open

#### Scenario: Probes are rate-limited

- **WHEN** a seat was probed less than an hour ago
- **THEN** it is not probed again, whatever its readings

#### Scenario: Another Igor's probe counts toward the hour

- **WHEN** another Igor recorded a probe of a seat less than an hour ago
- **THEN** this Igor does not probe it

#### Scenario: A probe refused for its credential is followed by another after an hour

- **WHEN** a seat probe is answered with an authentication failure, and the seat's credential
  condition is not open
- **THEN** the seat may be probed again once an hour has passed, not after five hours

#### Scenario: A probe still running is not doubled

- **WHEN** a probe this process started on a seat has not yet returned
- **THEN** this process starts no other probe of that seat

### Requirement: Extra usage holds a seat probe off

No seat probe SHALL be made on a seat while its unexpired reading reports extra usage, until the
window that reading's `rateLimitType` names resets, since the probe could itself cost money. Where
it names neither the session nor the week, that is until the later of the resets the reading states.

#### Scenario: A seat spending extra usage is not probed

- **WHEN** a seat's unexpired reading reports extra usage being spent
- **THEN** it is not probed until the window the reading's `rateLimitType` names resets

#### Scenario: Extra usage that names neither window holds probes off until the later reset

- **WHEN** a seat's unexpired reading reports extra usage, its `rateLimitType` names neither the
  session nor the week, and it states a reset for each of them
- **THEN** the seat is not probed until the later of the two resets

### Requirement: A seat probe's intervals are fixed in code

The seat probe's hourly limit and its five-hour back-off SHALL be fixed in code, the same for every
seat, and no configuration SHALL set them.

#### Scenario: The seat probe's intervals are not configuration

- **WHEN** a seat declares `probe_interval_minutes: 30`
- **THEN** the seat's configuration is refused, naming the key, as an unknown key is

### Requirement: A seat probe still running after two minutes is ended

The process that started a seat probe SHALL end it, with every process the probe's call started,
where it is still running two minutes after it started. A probe ended this way SHALL be recorded
according to the output that had arrived from it, as *A seat probe records what its answer shows*
says. The two minutes SHALL be fixed
in code, as the probe's other intervals are.

#### Scenario: A probe that hangs is ended and recorded as one with no event

- **WHEN** a seat probe has printed no readable `rate_limit_event` and no result two minutes after
  it started
- **THEN** the process that started it ends it
- **AND** it is recorded as a probe that received no event: no observation, and a spend row of
  cost 0, since no result reported a cost
- **AND** the five-hour back-off follows it, as *The hourly limit and the five-hour back-off hold
  a seat probe off* says

### Requirement: A seat probe records what its answer shows

By the answer a seat probe gets, it SHALL record:

- for a readable `rate_limit_event`: a `stream` reading of the seat, exactly as a worker run's is;
- for a usage-limit refusal that no `stream` reading records: that refusal, as *A refusal no stream
  row records comes from the envelope* says;
- for an authentication failure: a check of the seat's credential, under *A seat probe checks the
  seat's credential too*, and no observation;
- for any other answer: no observation.

#### Scenario: A probe refused for a usage limit shuts the window

- **WHEN** a seat probe carries no `rate_limit_event`, and its envelope reports a usage limit
- **THEN** one observation of the refusal is recorded, from the envelope
- **AND** the seat is not drawn on until the refusal's reset, or until a newer reading shows room
- **AND** the next probe waits an hour, with no five-hour back-off

### Requirement: A seat probe checks the seat's credential too

A probe answered with an authentication failure (a 401) SHALL be recorded in the execution log as a
`check` row, which records a test of a condition. The row SHALL be of `seat:<id>:credential`, SHALL
find the credential refused, and SHALL carry the credential's full hash, which tells a replaced
credential from the refused one.

#### Scenario: A probe the provider refuses for its credential counts toward the condition

- **WHEN** a seat probe is answered with an authentication failure
- **THEN** it is recorded as a `check` row of `seat:<id>:credential`
- **AND** the row carries the credential's full hash
- **AND** the `stuck-conditions` capability decides whether that row counts toward the seat's
  credential condition
- **AND** no observation is recorded

### Requirement: A probe that gets an event is recorded as a check while any refusal counts

While any refusal of the seat's credential counts toward its condition, open or not, a probe that
gets a `rate_limit_event` SHALL be recorded as a `check` row of `seat:<id>:credential` finding the
condition not holding. Where no refusal counts, no `check` row SHALL be written for it.

#### Scenario: A probe that gets an event is recorded as a clearing check

- **WHEN** a seat's credential condition is open and a probe of it gets a `rate_limit_event`
- **THEN** it is recorded as a check of `seat:<id>:credential` that found the condition not
  holding
- **AND** the probe's reading is recorded as usual

#### Scenario: A probe that gets an event before the condition opens is recorded as a check

- **WHEN** two refusals of a seat's credential count toward its condition, which has not opened, and
  a probe of the seat gets a `rate_limit_event`
- **THEN** it is recorded as a check of `seat:<id>:credential` that found the condition not holding

#### Scenario: A probe of a seat with no refusal writes no check

- **WHEN** no refusal of a seat's credential counts toward its condition, and a probe of the seat gets
  a `rate_limit_event`
- **THEN** its reading is recorded and no `check` row is

### Requirement: A seat probe runs where only the Igor can write

For each seat probe the Igor SHALL create two new, empty directories of mode `0700`, the probe's
working directory and its `HOME`, in `<state dir>/probes/<role>` under the Igor's state directory,
each with a new name that begins with the id and start time of the process making the probe,
`<role>` being the role that process serves.

#### Scenario: A probe runs under the Igor's state directory

- **WHEN** `igor serve` probes a seat
- **THEN** the probe's working directory and its `HOME` are new directories of mode `0700` in
  `<state dir>/probes/<role>`, which under the shipped unit is in `/var/lib/igor/probes`
- **AND** the name of each begins with the id and start time of that `igor serve` process
- **AND** neither is under the system's temporary directory

### Requirement: The state directory is found from the environment

Igor SHALL find its state directory from its environment, with a default under the user's home where
the environment names none. The shipped systemd unit and container image SHALL each provide the
directory.

#### Scenario: The state directory is found from the environment

- **WHEN** `igor serve` probes a seat
- **THEN** its state directory is `$STATE_DIRECTORY` where that is set, and otherwise
  `$XDG_STATE_HOME/igor`, or `~/.local/state/igor` where `XDG_STATE_HOME` is unset

#### Scenario: The shipped unit and image provide the state directory

- **WHEN** Igor is deployed with the shipped systemd unit or container image
- **THEN** the unit sets `StateDirectory=igor`, so the state directory is `/var/lib/igor`
- **AND** the image creates `/var/lib/igor` for the user Igor runs as, and the shipped compose file
  sets `STATE_DIRECTORY` to it

### Requirement: A seat probe's directories do not outlive it

The Igor SHALL remove both of a seat probe's directories once the probe exits. At start,
`igor serve` SHALL remove any that a process no longer running left in its role's probe
directory, and no other.

#### Scenario: A probe's directories do not outlive it

- **WHEN** a seat probe exits, or `igor serve` starts after a crash left a probe's directories
  behind
- **THEN** no directory of that probe remains in the probe directory of the role whose process
  made it

#### Scenario: A start leaves another process's probe alone

- **WHEN** `igor serve` starts while another `igor serve` on the same host, of this role or
  another, is making a seat probe
- **THEN** the other process's probe directories remain until its probe exits

### Requirement: Every directory above a seat probe is checked before it is spawned

Immediately before each seat probe the Igor SHALL check every directory from the probe's working
directory up to the root: owned by root or the Igor's user, with neither the group nor the other
write bit set, and holding no `.claude`, `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md` or `.mcp.json`.
Where any of those directories fails the check, the probe SHALL NOT be spawned.

#### Scenario: A settings file above the probe stops it

- **WHEN** a directory above the probe's working directory holds a `.claude`, `CLAUDE.md`,
  `CLAUDE.local.md`, `AGENTS.md` or `.mcp.json`
- **THEN** no probe is spawned, and the attempt is recorded as a probe that errored

#### Scenario: A directory others could write stops the probe

- **WHEN** a directory above the probe's working directory is owned by a user other than root and
  the Igor's own, or has its group or other write bit set
- **THEN** no probe is spawned

### Requirement: A directory that stops a seat probe is named in the log

Where a directory fails the check of *Every directory above a seat probe is checked before it is
spawned*, the Igor SHALL log that directory and the condition it broke, since a person has to fix
it. Where the probe's own two directories cannot be created, it SHALL log the path it could not
create and the error.

#### Scenario: A home that holds Claude Code's files is named

- **WHEN** neither `STATE_DIRECTORY` nor `XDG_STATE_HOME` is set, so the state directory is under
  the home of the Igor's user, and that home holds a `.claude` directory
- **THEN** no probe is spawned
- **AND** the log names the home directory and the `.claude` it holds

#### Scenario: A directory that could not be created is named

- **WHEN** the disk is full, so a seat probe's working directory cannot be created
- **THEN** no probe is spawned
- **AND** the log names that directory's path and the error

### Requirement: A seat probe not spawned is recorded as one that errored

A seat probe that is not spawned, because a directory failed the check of *Every directory above a
seat probe is checked before it is spawned* or its two directories could not be created, SHALL be
recorded as one that errored: a spend row with cost 0 and no event, marked as not spawned, and no
observation or check row.

#### Scenario: A probe the directory check refuses is recorded, and waits

- **WHEN** the directory check refuses a seat probe
- **THEN** no observation or check row is recorded
- **AND** a spend row records the probe with cost 0 and no event, marked as not spawned
- **AND** the next attempt waits for the hourly limit and the five-hour back-off

#### Scenario: Directories that cannot be made stop the probe

- **WHEN** a seat probe's two directories cannot be created
- **THEN** no probe is spawned, and it is recorded as one that errored, with cost 0 and no event

### Requirement: A role has a seat it can spend when the gate would choose one now

A role SHALL have *a seat it can spend* exactly when the budget gate, deciding for that role now,
would choose a seat: some seat serving the role is admitted by every rule the gate applies. Among
those rules, no window's newest unreset reading is at 100%, is at or past the line for that role,
or puts the role at its `budget_share` ceiling, and the gate does not pass the seat over as
unread.

#### Scenario: Seats at their lines leave none to spend

- **WHEN** every seat serving a role is at or past that role's line in some window
- **THEN** the role has no seat it can spend

#### Scenario: One admitted seat is enough

- **WHEN** one seat serving a role is below the role's line in both windows, and nothing else
  passes it over
- **THEN** the role has a seat it can spend

#### Scenario: A role can spend an unread seat with no reserve

- **WHEN** nothing has read the one seat serving a role, the reserve held back from the role on that
  seat is 0, and nothing else passes the seat over
- **THEN** the role has a seat it can spend, since there is no reserve for a reading to protect

#### Scenario: A role can spend a seat with no session window

- **WHEN** the one seat serving a role has no session window, its week reading is below the role's
  line, and nothing else passes it over
- **THEN** the role has a seat it can spend

### Requirement: Observations arrive irregularly, and a gap is waiting, not a fault

No behaviour SHALL require that a reading of a seat was taken at a particular time or interval. A
gap between readings SHALL NOT be treated as an error, including a gap past a reset that leaves a
reserved seat waiting for its next reading.

#### Scenario: A gap is not a fault

- **WHEN** no reading of a seat has been taken for many hours
- **THEN** nothing reports an error on that ground
- **AND** the most recent observation remains available, with its own time

### Requirement: A gap between readings is not filled in

A gap between readings of a seat SHALL NOT be filled by interpolating or repeating a reading. Every
observation carries the instant it was taken.

#### Scenario: A gap is not filled in

- **WHEN** no run or probe was made on a seat across a stretch of time
- **THEN** no observation is recorded for that stretch
- **AND** the next reading is recorded at the time it was actually taken

#### Scenario: Age travels with the figure

- **WHEN** a capacity figure is derived from an observation
- **THEN** the observation's time is available wherever that figure is used

### Requirement: A window's length and schedule are fixed in code

A session SHALL last five hours from its first use, and a week seven days on a fixed schedule, for
every seat. Neither configuration nor a reading SHALL change a length or a schedule.

#### Scenario: A window's length is not settable

- **WHEN** an operator supplies a window length in configuration
- **THEN** it is rejected

#### Scenario: Readings do not change a window's length

- **WHEN** the provider, against what it publishes, states two resets of a seat's session that are
  four hours apart
- **THEN** the session's length is still five hours

### Requirement: An instance is placed by its window's schedule

One reset of a seat's week SHALL fix every boundary of that week, since the week runs on a fixed
schedule. An instance of a session SHALL be placed only from its own reset: it starts five hours
before that reset.

#### Scenario: One reset places every boundary on a fixed schedule

- **WHEN** one reading states the reset of a seat's week
- **THEN** every boundary of the week's instances is that reset moved by a whole number of weeks

#### Scenario: No instance is inferred across a gap at first use

- **WHEN** a reading states the reset of one instance of a seat's session
- **THEN** no other instance of the session is placed from that reset

### Requirement: Holding back at the line is distinguishable from having nothing to do

An Igor that takes no work because every seat it may draw on is at or past its line SHALL record
that as the reason, distinct from a refused seat, a seat passed over for want of a reading, and an
empty queue, naming each seat with its own reason where they differ.

#### Scenario: The record says which

- **WHEN** a cycle takes no work because the role's seats are at their lines
- **THEN** the decision record names holding back at the line rather than exhaustion or an empty
  queue

#### Scenario: Seats passed over for different reasons are each named

- **WHEN** a cycle takes no work because one of the role's seats is at its line and another was
  refused
- **THEN** the decision record names the first as holding back and the second as refused

#### Scenario: A seat nothing has read is named as unread

- **WHEN** a cycle takes no work because one of the role's seats is at its line and nothing has read
  the other, which has a reserve
- **THEN** the decision record names the first as holding back and the second as unread

### Requirement: Budget reporting says when a seat holding back returns

Budget reporting SHALL say that a seat whose reading is at or past its line and below 100% is
holding back, and SHALL name, for each role's line, the instant that line reaches the seat's newest
reading, as *A handoff for a window the line shut states its crossing, marked approximate* does for
a handoff. Where the reading's reset cannot be resolved, it SHALL name the instant the reading
expires, one window length after it was taken.

#### Scenario: Reporting says when the line passes the reading

- **WHEN** a seat declares a reserve of 0.3, its week reading is 94%, and 30% of the week remains,
  so its line is 91%
- **THEN** reporting says the seat is holding back
- **AND** it names the instant at which 20% of the week remains, when the line reaches 94%

#### Scenario: Reporting names an instant for each role's line

- **WHEN** a seat declares a reserve of 0.3, one of its two roles declares 0.6, its week reading is
  94%, and 30% of the week remains
- **THEN** reporting names, for the role that declares 0.6, the instant at which 10% of the week
  remains, and for the other role the instant at which 20% remains

#### Scenario: Reporting says when a reading with no resolved reset expires

- **WHEN** a seat is holding back on a session reading whose reset cannot be resolved
- **THEN** reporting names the instant five hours after the reading was taken

### Requirement: A handoff for a window the line shut states its crossing, marked approximate

Where a window is shut only because its reading is at or above the reserve line the gate checks, the
reading is below 100% and its reset time could be resolved, the hour a handoff states for that
window SHALL be the instant the line rises past the reading, not the window's reset, and it SHALL be
marked approximate.

#### Scenario: A reserve line's crossing is stated, and hedged

- **WHEN** a window is shut because its reading, below 100%, is at or above the reserve line the
  gate checks
- **THEN** the hour stated for it is the instant the line rises past that reading, not its reset
- **AND** it is marked approximate

#### Scenario: A refused window still returns at its reset

- **WHEN** a window is shut because its reading is 100%
- **THEN** the hour stated for it is its reset

### Requirement: A seat's fullness is read from the seat, not supplied by a person

How full a seat is SHALL be established from the seat itself: from its recorded observations, and
from a live `/usage` read wherever one is made with a credential that yields the seat's windows,
which a `setup-token` credential does not. The system MUST NOT require a person to submit a usage
figure, and neither a usage figure nor a capacity SHALL be configured.

#### Scenario: Capacity established without a person

- **WHEN** an Igor needs to know whether it may spend
- **THEN** the seat's usage comes from recorded observations of that seat, including readings taken
  with its own credential in a run's or a probe's stream
- **AND** from a live `/usage` read wherever one is made and its credential yields windows to it
- **AND** no human supplies how full the window is, in either case

#### Scenario: A seat is read through its own credential

- **WHEN** a seat declares where its token is held
- **THEN** the reading is taken using that token
- **AND** the figure therefore describes that seat and no other

### Requirement: A seat whose token is missing is reported unreadable

A seat whose named token is not available SHALL be passed over, whatever its recorded observations say,
because a run on it could not start. It SHALL be reported unreadable, saying why the token is not
available, and no other credential SHALL be used in its place. The other seats SHALL still be reported
and used.

#### Scenario: A missing token is refused, not substituted

- **WHEN** a seat names an environment variable for its token, and the variable is unset or empty
- **THEN** the seat is passed over and reported unreadable, naming the variable
- **AND** no other credential is used in its place

#### Scenario: A token source that cannot be read keeps its seat out

- **WHEN** the place a seat's token is kept cannot be read, and the seat's recorded observations are below
  its lines
- **THEN** the seat is passed over and reported unreadable, with the reason

#### Scenario: One unreadable seat does not blind the rest

- **WHEN** one seat of several cannot be read
- **THEN** the others are still reported and still usable

### Requirement: A seat whose credential yields no window is judged on its recorded observations

Where a seat's token is available, and a live `/usage` read reports no window only because the credential
has no subscription, the seat SHALL be judged on its recorded observations. Seats usually hold a
`setup-token` credential, and none of those has a subscription, so a missing window is no sign of a fault. Where a live read fails for
any other reason, the seat SHALL be passed over, with that reason, because a run on it might not start.

#### Scenario: A seat that answers without a window is judged on its readings

- **WHEN** a seat's credential answers, and has no subscription for `/usage` to report on
- **THEN** the seat is judged on its recorded observations against its line, and is not passed over for
  having no live reading
- **AND** where the windows of all its recorded observations have since reset, it is judged as *A seat with no reading is
  drawn on only where its line is the whole window* says

#### Scenario: A live read that fails keeps its seat out

- **WHEN** a seat's token is available, `/usage` fails for a reason other than a missing subscription, and
  the seat's recorded observations are below its lines
- **THEN** the seat is passed over, with the failure as the reason

### Requirement: Recorded spend attributes a seat between its roles, and decides no headroom

Recorded cost, an equivalent value at list prices, SHALL be used to apportion a seat between the
roles drawing on it, and to derive the seat's capacity in dollars for reporting. It SHALL NOT
decide whether the seat has anything left: that is decided by the seat's reading against its line
(*The reserve is untouchable*).

#### Scenario: A role's share derived from its spend

- **WHEN** two roles have drawn on one seat
- **THEN** each role's share of the consumed limit follows its share of recorded cost

#### Scenario: No recorded spend attributes nothing

- **WHEN** a seat has no recorded spend, or only the spend of seat probes
- **THEN** no role is held to have consumed any of it

#### Scenario: The record does not decide exhaustion

- **WHEN** a seat has recorded spend and no unreset reading
- **THEN** whether it may be drawn on is decided as *A seat with no reading is drawn on only where
  its line is the whole window* says
- **AND** no sum of recorded spend opens or shuts it

### Requirement: A capacity figure is reported and decides nothing

A seat's capacity figure in dollars SHALL be reported with the observation it came from and that
observation's time, as information. It SHALL NOT be an input to whether work starts on a seat: no
capacity figure admits a seat or keeps one out.

#### Scenario: A capacity figure decides nothing

- **WHEN** a seat has a capacity figure in dollars
- **THEN** whether work may start on it is the same as it would be without one

#### Scenario: A seat with readings needs no capacity figure

- **WHEN** a seat declares a reserve of 0.5, has no capacity figure for either window, and its
  most recent unreset readings put the session at 20% and the week at 30%, both below their lines
- **THEN** work may be charged to it

#### Scenario: A capacity figure is information

- **WHEN** a seat has a capacity figure for a window
- **THEN** reporting shows it with the observation it came from
- **AND** it does not present it as what admits or stops the seat

### Requirement: A role may hold back more of a seat than the seat does

A role MAY declare a `reserve`, a fraction from 0 to 1, both included, applying to every seat it
draws on and not set per seat. The line its Igor checks on a seat SHALL use the larger of the
seat's reserve and the role's, a reserve that is not declared counting as 0, so a role can hold
back more than a seat does and never less; on a seat declaring 0, the role's alone sets it.

#### Scenario: A higher-reserve role yields to a lower one

- **WHEN** `frontend` declares a reserve of 0.3 and `generalist` declares none, both draw on one
  seat declaring reserve 0, half its week remains, and its week reading is 88%
- **THEN** `frontend`'s Igor takes no item on that seat, because its line is 85%
- **AND** `generalist`'s Igor may, because its line is 100%

#### Scenario: A role cannot lower a lender's reserve

- **WHEN** a seat declares a reserve of 0.5 and a role drawing on it declares 0.2
- **THEN** the role's line on that seat uses 0.5

#### Scenario: One reserve for every seat the role draws on

- **WHEN** a role declares a reserve of 0.3 and may draw on three seats
- **THEN** each of the three is judged against a line using at least 0.3

#### Scenario: A role reserve out of range is refused

- **WHEN** a role declares a reserve below 0 or above 1
- **THEN** validation fails

#### Scenario: A role reserve with a dedicated seat is valid

- **WHEN** a role naming a seat that no person uses, at reserve 0, declares a reserve of 0.4
- **THEN** configuration is valid

### Requirement: A seat's reserve is a fraction of its remaining window

A seat's `reserve` SHALL be a fraction from 0 to 1, both included, of the remaining window held
back from Igors, as *The reserve is untouchable* holds it back. A seat that declares no reserve has
reserve 0, and any seat MAY declare one, a seat that nobody works on included.

#### Scenario: A seat nobody works on may declare a reserve

- **WHEN** a seat that nobody works on declares a reserve of 0.5
- **THEN** configuration is valid
- **AND** the seat is held to its line as any other seat is

#### Scenario: A reserve of 1 is accepted

- **WHEN** a seat declares a reserve of 1
- **THEN** configuration is valid

#### Scenario: A seat reserve out of range is refused

- **WHEN** a seat declares a reserve of 1.2 or of -0.1
- **THEN** validation fails, naming the seat and the value

### Requirement: A window's reserve line is 1 − r × remaining

A window's reserve line SHALL be:

    line      = 1 − r × remaining
    remaining = (resetsAt − now) ÷ window length, clamped to [0, 1]

`r` is the larger of the seat's reserve and the role's, as *A role may hold back more of a seat
than the seat does* states it, `resetsAt` is the checked reading's reset, and the window length
is the one *A window's length and schedule are fixed in code* gives.

#### Scenario: The reserve is released toward the reset

- **WHEN** a seat declares a reserve of 0.3, a tenth of its week remains, and its most recent
  unreset week reading is 90%
- **THEN** work may start on it, because its line is 97%

#### Scenario: Just after a reset the whole reserve is held

- **WHEN** a seat declares a reserve of 0.3, its session has just reset, and its reading of the new
  session is 72%
- **THEN** the Igor starts no new work on that seat, because its line is 70%

#### Scenario: At reserve 0 the line is the whole window

- **WHEN** a seat declares reserve 0, the role drawing on it declares none, and its most recent
  unreset readings are at 99%
- **THEN** work may start on it, because its line is 100% at every moment
- **AND** its line holds it back only once a reading of a window reaches 100%

#### Scenario: At reserve 1 the line is the elapsed fraction

- **WHEN** a seat declares a reserve of 1 and 40% of its week has elapsed
- **THEN** work may start on it while its week reading is below 40%
- **AND** not once the reading reaches 40%

### Requirement: Reaching the line ends no worker run under way

A reading at or past the line SHALL NOT end a worker run already under way on the seat: the line
decides only whether work starts.

#### Scenario: A worker run under way when the line is reached goes on

- **WHEN** a worker run is under way on a seat, and a newer reading of the seat is at or past its
  line
- **THEN** that run is not ended on that ground
- **AND** the Igor starts no new work on the seat

### Requirement: The line is checked against the newest unreset reading, a refusal included

The line SHALL be checked against the window's newest unreset reading that is not of one model's limit, of any
source: a `stream` reading; a refusal, including one that came with no `rate_limit_event`; or a
live `/usage` read, where one is made. This requirement asks for no live read. One that is made
counts for the decision it was made for, and is not logged.

#### Scenario: Work may start once the line has risen past the reading

- **WHEN** a seat's newest unreset week reading was at or past its line when taken, the line has since
  risen past it, and the seat's session is below its line
- **THEN** work may start on the seat, on that reading, with no probe made first

#### Scenario: A refusal is the reading until its reset

- **WHEN** a seat's newest observation of its session is a refusal recorded from a run's envelope,
  and its reset has not passed
- **THEN** the session's reading is 100%, and no work starts on the seat
- **AND** once the reset passes, that row no longer bears on the session

### Requirement: A reading with no resolved reset holds the whole reserve

A reading whose reset cannot be resolved SHALL take `remaining` as 1 in the line of *A window's
reserve line is 1 − r × remaining*, so its line is `1 − r` until the reading expires, one window
length after it was taken. Where such a reading shuts a window, the hour a `graceful-handoff`
handoff states for the window's return SHALL be that expiry, marked approximate.

#### Scenario: An unresolved reset holds the whole reserve

- **WHEN** a seat's most recent unreset reading of a window states a reset that cannot be resolved
- **THEN** that window's line is `1 − r`

#### Scenario: A reading with no resolved reset is stated at its expiry

- **WHEN** a window is shut by a reading below 100% whose reset never resolved
- **THEN** the hour a handoff states for the window's return is one window length after the reading
  was taken
- **AND** it is marked approximate

### Requirement: A role's use of a seat is measured against its reading

For its `budget_share` ceiling, what a role has consumed of a seat's window SHALL be the fraction of
that window that the seat's newest unreset reading reports used, multiplied by the role's share of
Igor's recorded cost on the seat. That share SHALL be the role's cost on the seat divided by all the
cost recorded on the seat, with seat probes left out of both. *A role's ceiling counts only the
current window's cost* limits both to the current window. No capacity figure SHALL enter the
measure.

#### Scenario: A share is measured against the reading

- **WHEN** a role accounts for half of Igor's recorded spend on a seat whose latest unreset week
  reading is 60%, and the role declares a `budget_share` of 0.3
- **THEN** the role is at its ceiling for the week on that seat
- **AND** no capacity figure enters the decision

#### Scenario: A window with no reading gives the ceiling nothing to measure

- **WHEN** a role declares a `budget_share`, and a seat it may draw on has no unreset reading of
  its week
- **THEN** the ceiling judges nothing for that window
- **AND** whether the seat is drawn on is decided as *A seat with no reading is drawn on only where
  its line is the whole window* says

### Requirement: A role's ceiling counts only the current window's cost

A role's share of a seat's recorded cost, as its `budget_share` ceiling uses it, SHALL count only
cost recorded in the one window length that ends at the reset of the reading the ceiling is measured
against. If that reset cannot be resolved, it SHALL count the one window length that ends when the
reading was taken.

#### Scenario: Spend from an earlier window does not count toward the ceiling

- **WHEN** a role accounts for all of Igor's recorded spend on a seat in last week's instance and
  none of it in this week's, and the seat's latest unreset week reading is 60%
- **THEN** the role has consumed none of this week's window

#### Scenario: An unresolved reset counts one window length back from the reading

- **WHEN** a role's ceiling for the week is measured against a reading whose reset cannot be resolved
- **THEN** the cost counted is that of the seven days before the reading was taken

### Requirement: A cost that a crash zeroed is taken from an earlier result

Claude Code may end a crashed worker's stream with a result whose cost and token counts are all zero.
Where those are zero in a worker's last result, Igor SHALL record the run's cost and per-model usage from
the last earlier result whose cost or token counts are above zero, because each result's figures are
running totals. This is an exception to *The last result describes how a run ended*, in open
pull request #189, which takes every field from the last result.

#### Scenario: A zeroed last result keeps the cost an earlier one reported

- **WHEN** a worker emits a result with a cost of $0.42, and then crashes, emitting a result that
  states an error and has a cost and token counts of zero
- **THEN** the run is recorded with a cost of $0.42 and the per-model usage of the first result
- **AND** the run's stated error is the last result's

### Requirement: An answered run is not recorded as free

Where the model answered a worker, and no result of the worker reports a cost or token counts above
zero, Igor SHALL record the run with no cost rather than a cost of 0, and with the number
of the model's answers that Igor itself counted.

#### Scenario: A run whose only cost is zeroed is recorded with no cost

- **WHEN** the model has answered a worker, and the worker crashes, its only result having a cost and
  token counts of zero
- **THEN** the run's record holds no cost, and holds the number of the model's answers

### Requirement: A seat passed over as unread gets no call but a read of it

No call SHALL be made on a seat for a role while the seat is passed over for that role for want of
a reading, apart from a seat probe and any read of the seat's windows.

#### Scenario: A seat passed over as unread is left to the seat probe

- **WHEN** a seat declares a reserve of 0.5, has no unreset reading of its week, and is passed over
- **THEN** no call is made on it for that role but a seat probe or a live `/usage` read of its
  windows
- **AND** it is left to the seat probe

### Requirement: Reporting shows a role's own line beside the seat's

Beside a seat's line, budget reporting SHALL show the line of each role that draws on the seat with
a larger reserve of its own.

#### Scenario: A role's own line is shown

- **WHEN** a seat declares reserve 0 and a role drawing on it declares 0.3
- **THEN** reporting shows the seat's line and, beside it, the line that role checks

### Requirement: An observation whose source Igor does not know is skipped

When Igor reads the observation log, it SHALL skip a row whose source it does not know. The row
SHALL bear on nothing, and Igor SHALL raise no error over it.

#### Scenario: A row from an unknown source changes nothing

- **WHEN** the log holds a `stream` row that puts a seat's week at 20%, and a later row, with a
  source Igor does not know, that puts it at 100%
- **THEN** Igor takes the seat's week to be at 20%
- **AND** no error is raised or reported

### Requirement: An approximate hour is worded "back around"

An hour that a handoff marks approximate SHALL read "back around", and an unmarked one "back at".

#### Scenario: The wording follows the mark

- **WHEN** a handoff states one hour that is marked approximate and another that is not
- **THEN** the first reads "back around" and the second "back at"

## REMOVED Requirements

### Requirement: Usage is read from the seat, not supplied by a person

**Reason**: It derives what a seat has left from recorded spend where no reading answers. Under
the moving line a seat is admitted on its reading alone, and recorded spend decides nothing.

**Migration**: Replaced by three requirements that this change adds: *A seat's fullness is read from the
seat, not supplied by a person*, *A seat whose token is missing is reported unreadable*, and *A seat whose
credential yields no window is judged on its recorded observations*. The scenario *An unreadable
seat is not treated as free* judged every unreadable seat on its observations. The last two of the
three requirements replace it: a seat whose credential has no subscription is still judged on its
observations, and every other unreadable seat is now passed over.
What a seat has left is no longer derived from recorded spend, and `capacity_estimate` is no longer a seat key. Everything else
in the removed requirement is kept.

### Requirement: A declared capacity is a starting figure for each window it names

**Reason**: Under the moving line a reserved seat starts on a reading, which a seat probe
supplies, so no declared capacity is needed, and `capacity_estimate` is no longer a seat key.

### Requirement: Recorded spend attributes a seat between its roles

**Reason**: It made recorded spend, taken against a capacity, what decides whether a seat has
anything left, and its scenario *The record decides exhaustion where no reading can* says so.
Under the moving line that is decided by the seat's reading, and openspec will not archive a
`MODIFIED` block that drops the scenario.

**Migration**: Replaced by *Recorded spend attributes a seat between its roles, and decides no
headroom*, added by this change. It keeps apportioning between roles and deriving the reported
capacity, and says the record opens and shuts nothing.

## RENAMED Requirements

- FROM: `### Requirement: A seat at 100% is spent until its window resets`
- TO: `### Requirement: A seat at 100% is spent until its window resets or a newer reading shows room`
- FROM: `### Requirement: A seat with no capacity figure at all protects no floor`
- TO: `### Requirement: A seat with no reading is drawn on only where its line is the whole window`
- FROM: `### Requirement: Limits the provider reports but the loop does not enforce are still shown`
- TO: `### Requirement: Limits Igor records but the loop does not enforce are still shown`

## MODIFIED Requirements

### Requirement: Limits Igor records but the loop does not enforce are still shown

Where Igor reads a limit from `/usage`, or records one, and the loop does not act on it, as with a
per-model weekly limit alongside the overall one, that figure SHALL appear in budget reporting. This
covers no limit that an event reports only under `usageScopes`. Igor does not read those: the one
limit seen there is for a model Igor does not run.

A fleet concentrated on one model can exhaust a limit that the overall session and week figures
never show, and omitting it would make that failure unexplainable.

#### Scenario: Per-model limit surfaced

- **WHEN** a live `/usage` read reports a limit scoped to one model, or a recorded observation holds
  one
- **THEN** budget reporting includes it

#### Scenario: A limit under usageScopes is not shown

- **WHEN** a run's event lists a limit under `usageScopes` and nowhere else
- **THEN** budget reporting does not include it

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

- **WHEN** a seat whose credential has no subscription, so that no live read gives its usage, is shut in
  both windows by readings and refusals recorded earlier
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

### Requirement: Seats are named configuration entities with an owner and a reserve

Organization configuration SHALL declare seats. Each has an identifier and an `owner`, who is the
person who can read that seat's usage, and MAY declare a `reserve`, which *A seat's reserve is a
fraction of its remaining window* defines. A role SHALL reference the seat it spends from.

#### Scenario: Seat declared and referenced

- **WHEN** a seat declares an owner and a reserve, and a role references it
- **THEN** that role's spend is accounted against that seat
- **AND** the seat's owner is identifiable from configuration alone

#### Scenario: Sharing made legible

- **WHEN** several roles reference the same seat
- **THEN** it is determinable from configuration that they share a budget

#### Scenario: Role referencing an undeclared seat rejected

- **WHEN** a role references a seat not declared in organization configuration
- **THEN** validation fails

### Requirement: An observation records how full a window was, and when it resets

A capacity observation SHALL record the seat, the window, the fraction consumed, the instant it was
taken, the instant the window resets, and its source: a `rate_limit_event` (`stream`), or a provider
limit error that no `stream` row records (`limit`). An observation of a window scoped to one model
SHALL record that model. The reset SHALL be recorded as an instant comparable with the present.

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

#### Scenario: A per-model window is recorded as one

- **WHEN** an observation concerns a limit scoped to a single model
- **THEN** the record names that model
- **AND** it is not recorded as the all-models window

#### Scenario: A reset that cannot be resolved is not invented

- **WHEN** an observation's reset time cannot be resolved to a comparable instant
- **THEN** the observation is still recorded
- **AND** it yields no capacity figure and places no window boundary
- **AND** it stops bearing on the present one window length after it was taken

### Requirement: A seat with no reading is drawn on only where its line is the whole window

Where a seat has an unreset reading of a window, *The reserve is untouchable* decides whether a role
may draw on the seat. Where the seat has none and the reserve of its line for the role is not 0, the
gate SHALL pass the seat over for that role and give that reason; where that reserve is 0 the role
MAY draw on it, stopped by the provider's refusal. A seat with no session window needs no reading of
one, under *A seat with no session window is judged on its week alone*.

#### Scenario: A reserved seat is not spent from on a guess

- **WHEN** a seat declares a reserve of 0.5 and has no unreset reading of its week
- **THEN** it is passed over
- **AND** the reason given is that nothing has read it

#### Scenario: A role's reserve needs a reading even on a reserve-0 seat

- **WHEN** a seat declares reserve 0, a role drawing on it declares 0.3, and the seat has no unreset
  reading of a window
- **THEN** that role's Igor does not draw on the seat until something reads it
- **AND** a role declaring no reserve still may

#### Scenario: A dedicated seat runs uncalibrated

- **WHEN** a seat declares reserve 0, the role drawing on it declares none, and the seat has no
  observation
- **THEN** work may be charged to it, because at reserve 0 the line is 100% at every moment

#### Scenario: The first refusal calibrates it

- **WHEN** a seat at reserve 0 with no reading is refused by the provider
- **THEN** that refusal is recorded as an observation, and is the seat's first reading
- **AND** the window the refusal is counted against is shut until that window resets, or until a
  newer reading of it shows room

### Requirement: Every invocation records which role spent from which seat

Because a seat is chosen at run time, configuration alone cannot say which seat paid for a
given piece of work. Each invocation SHALL record the role, the seat, the reported cost, and
the time, so the question is answerable from the record. A seat probe's record names no role:
*Every seat probe is recorded as spend on the seat it read* governs it.

#### Scenario: Attribution recoverable after the fact

- **WHEN** an operator asks which Igor consumed a person's spare capacity
- **THEN** the answer is determinable from recorded invocations
- **AND** it does not depend on inferring anything from configuration

### Requirement: The reserve is untouchable

An Igor SHALL start work on a seat only while, in each of the seat's two windows, its session and
its week, the seat's reading is below the window's line, which *A window's reserve line is 1 − r ×
remaining* defines. *A seat with no reading is drawn on only where its line is the whole window*
decides for a window with no unreset reading, and *A seat with no session window is judged on its
week alone* for a seat that has no session.

#### Scenario: Igor stops at the reserve

- **WHEN** a seat declares a reserve of 0.3, half its week remains, and its most recent unreset
  week reading is 85%
- **THEN** the Igor starts no new work on that seat

#### Scenario: Both windows must pass

- **WHEN** a seat's session reading is below its line and its week reading is at or past its line
- **THEN** the Igor starts no new work on that seat

#### Scenario: Human capacity preserved

- **WHEN** an Igor shares a seat with the person who owns it
- **THEN** Igors leave that person the reserved share of what remains of each window, less one
  overshoot for each worker drawing on the seat
- **AND** a worker's overshoot is the spend of the item the gate admits for that worker, plus
  whatever that worker's previous run spent after the last `rate_limit_event` of that run arrived,
  which no reading had counted when the gate decided

#### Scenario: The floor holds without observing the owner

- **WHEN** nothing reports how much of a seat its owner in particular has consumed
- **THEN** the line is still enforced, against the whole seat's reading
- **AND** when the owner has used much of the window Igor reaches the line with less spend of its
  own, and when the owner has used little Igor may take more

#### Scenario: Several Igors share one bound

- **WHEN** two Igors spend from the same seat
- **THEN** each compares the same whole-seat reading, which counts both
- **AND** each worker of each Igor may carry the seat past the line by its own overshoot

### Requirement: Capacity is recorded spend divided by the fraction it consumed

A seat's capacity for a window SHALL be derived as Igor's spend recorded for that seat within the
window instance an observation belongs to (bounded by its reset and the window's length, never all
recorded history), divided by the fraction of the window the observation reported consumed. Spend
recorded after the fraction was read is left out, as the requirement *A capacity counts no spend
after its observation* says. Where no spend remains, the observation SHALL yield no capacity.

#### Scenario: Capacity derived from one observation

- **WHEN** an observation reports a window 36% consumed and the record shows Igor spent an
  amount within that instance
- **THEN** capacity for that window is that amount divided by 0.36

#### Scenario: Only the instance the observation belongs to counts

- **WHEN** spend is recorded for a seat across several instances of the same window
- **THEN** only spend within the observation's own instance is the numerator

#### Scenario: A co-consumer makes the estimate low, not high

- **WHEN** a seat's owner has also consumed part of the observed window
- **THEN** the derived capacity is lower than the seat's true capacity
- **AND** no decision to spend rests on it

#### Scenario: No spend in the instance derives nothing

- **WHEN** an observation's window instance has no recorded Igor spend
- **THEN** no capacity figure is derived from it

### Requirement: Budget reporting states what each seat has left

Reporting SHALL show, per seat and window, the newest unreset reading and when it was taken, the
reserve, the line now and the headroom to it, the reset, and what Igors have spent. A window with
no unreset reading SHALL be reported as unread, distinct from one at its line or refused. Where a
seat has no session window, reporting SHALL say so instead of calling the session unread. For a seat passed
over as unreadable, reporting SHALL give the reason in place of all these figures.

#### Scenario: Headroom legible per window

- **WHEN** an operator inspects the budget
- **THEN** the reading, reserve, line, headroom, reset time and Igor spend of each seat not passed over as
  unreadable are shown for every window
- **AND** each reading is shown with its source and the time it was taken

#### Scenario: An unmeasured seat reads as unmeasured

- **WHEN** a seat has no observation for a window
- **THEN** reporting says so
- **AND** it does not report that seat as having no capacity left

#### Scenario: A seat whose readings have all reset reads as unread

- **WHEN** every reading of a seat's window has passed its reset
- **THEN** reporting says the window is unread
- **AND** it does not report the seat as at its line or as refused

#### Scenario: A seat with no session window is not reported as unread

- **WHEN** a seat's newest event reports its week and no five-hour window
- **THEN** reporting says that the seat has no session window
- **AND** it does not say that nothing has read the session

### Requirement: A limit error lowers the estimate that permitted it

An observation implying a capacity lower than the seat's current estimate SHALL lower that
estimate. A limit error usually does: it says the window was full when the estimate said there was
room.

#### Scenario: The estimate falls after a refusal

- **WHEN** the provider refuses a run on a seat whose estimate said capacity remained
- **THEN** the seat's capacity estimate for that window is lowered to what the refusal implies

#### Scenario: Correction requires no operator

- **WHEN** an estimate has been corrected by a limit error
- **THEN** no reading is re-run and no configuration is edited to make the correction take
  effect

### Requirement: A seat at 100% is spent until its window resets or a newer reading shows room

A seat whose reading of a window is at 100% SHALL be treated as having no headroom in that window,
independently of any capacity estimate, until the window resets or a newer reading replaces that
one, as *A newer reading of an instance replaces an older one* says. Once the reset passes, the
observation SHALL stop having that effect.

#### Scenario: A spent seat is passed over

- **WHEN** a seat has an unexpired observation at 100% for a window, and no newer reading of it
- **THEN** that seat has no headroom and is passed over

#### Scenario: The reset time reaches the handoff

- **WHEN** an Igor hands off because every seat is spent
- **THEN** the reset time recorded with the observation is what the handoff states

#### Scenario: A seat recovers without intervention

- **WHEN** the reset time on a 100% observation passes
- **THEN** the seat is no longer treated as spent
- **AND** nothing had to be run to clear it

### Requirement: `budget_share` is a ceiling, not a reservation

A role's `budget_share` SHALL be a ceiling on what that role may consume of each seat in its pool,
the seats it may draw on, measured as *A role's use of a seat is measured against its reading*
says. It MUST NOT reserve capacity for that role, and shares across roles MUST NOT be required to
sum to one.

#### Scenario: Ceilings need not sum to one

- **WHEN** three roles sharing a pool each declare a share of 0.4
- **THEN** configuration is valid
- **AND** each role is capped at 0.4 of each seat in the pool, not allotted a third of each seat

#### Scenario: Unused capacity is available to another role

- **WHEN** one role is idle and another is working
- **THEN** the working role may consume up to its own ceiling
- **AND** it is not limited to a fraction reserved for it

#### Scenario: A busy role cannot starve the seat's owner

- **WHEN** a role reaches its ceiling while a person's seat is in its pool
- **THEN** that seat's reserve is still untouched
- **AND** the reserve is enforced independently of any role's ceiling

### Requirement: An hour is marked approximate where a stated reset does not fix it

An hour a handoff states SHALL be marked approximate unless a reset the provider stated fixes it.
An hour the provider stated, the later of two such hours, and a boundary placed from one by whole
lengths on a fixed schedule are fixed. A cadence ceiling and a reserve line's crossing are not, nor
is the hour for a seat shut in both windows where either window named no return or is shut at a
crossing.

#### Scenario: A compared pair of stated hours is exact

- **WHEN** both of a seat's blocked windows name a provider-stated return and the later is taken
- **THEN** the hour stated is not marked approximate

#### Scenario: An unstated return still hedges the hour

- **WHEN** a seat is blocked in both windows, its week names a return and its session names none
- **THEN** the hour stated is the week's return, marked approximate, because the session may keep
  the seat shut for longer

#### Scenario: A crossing in either window hedges the hour

- **WHEN** a seat is shut in both windows, one until its line rises past its reading and the other
  until a reset the provider stated
- **THEN** the hour stated is marked approximate, even where it is that reset, because which of
  the two is later rests on a crossing that is itself approximate

#### Scenario: A cadence ceiling is still approximate

- **WHEN** the hour stated is a cadence ceiling: the latest a window can return judged from its
  length alone, standing in for a reset the provider never named
- **THEN** it is marked approximate

#### Scenario: A tiled boundary is still exact

- **WHEN** the hour stated is the end of a window instance, placed by whole window lengths from a
  reset the provider stated, on a window that runs on a fixed schedule
- **THEN** it is not marked approximate
