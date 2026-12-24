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

- **WHEN** the event reports a window other than the five-hour and seven-day ones
- **THEN** that window is not recorded as the session or the weekly window
- **AND** it is not recorded at all, unless it is one model's weekly window

#### Scenario: A per-model weekly window keeps its model

- **WHEN** the event reports a weekly window of one model
- **THEN** it is recorded as a week observation carrying that model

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

- **WHEN** a run's last event has status `rejected` and the run's terminal envelope reports success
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

### Requirement: A reading bounds its window from below until the window resets

An instance of a window is one stretch between resets. Until its reset passes, a reading is
unreset (or unexpired), and while it is also its instance's newest reading its fullness SHALL
bound its window from below, and SHALL NOT describe a later instance of the window.

#### Scenario: An old reading still bounds the present

- **WHEN** a seat's newest reading of a window is hours old and its reset has not passed
- **THEN** the window is treated as at least that full
- **AND** reporting shows the figure as a lower bound with the time it was taken

#### Scenario: A reset ends what the reading says

- **WHEN** the reset a reading reported has passed
- **THEN** the reading no longer bears on that window's fullness
- **AND** it remains in the log

### Requirement: A newer reading of an instance replaces an older one

A newer reading of the same instance of a window SHALL replace an older one even where it is
lower, unless the older reading shuts the window: no work starts on the seat until that window
resets. A refusal shuts it, and so does a reading at 100% that is not of one model's week, under *A
seat at 100% is spent until its window resets*. So does a reading that reports extra usage, under
*A seat spending extra usage has no headroom*.

#### Scenario: A newer, lower reading governs

- **WHEN** a seat's week reading is 60% at 09:00 and 40% at 11:00, in one instance of the week
- **THEN** the window is treated as at least 40% full

#### Scenario: A refusal holds over a newer, lower reading

- **WHEN** a seat has an unreset refusal of its week, and a newer reading of that instance is 40%
- **THEN** the week is still treated as at 100% until the refusal's reset

### Requirement: A seat spending extra usage has no headroom

A reading that reports extra usage being spent, billed past the subscription's cap, SHALL leave
the seat no headroom in the window its `rateLimitType` names until that window resets, as a
reading at 100% does, whatever a newer reading of the same instance or any capacity estimate says.
No other window SHALL be shut on that ground. No configuration SHALL let a seat spend extra usage.

#### Scenario: A newer reading that reports no extra usage does not reopen the window

- **WHEN** a reading whose `rateLimitType` names a seat's session reports extra usage being
  spent, and a newer reading of the same instance of the session reports none
- **THEN** the session still has no headroom until its reset

#### Scenario: Overage stops the seat

- **WHEN** an unexpired reading of a seat reports extra usage being spent
- **THEN** that seat is passed over for the window the event's `rateLimitType` names, with that as
  the reason
- **AND** it is usable again once that window resets, without intervention

#### Scenario: Overage in one window does not shut the other

- **WHEN** a reading reports extra usage being spent, with `rateLimitType` `five_hour`
- **THEN** the session window has no headroom until its reset
- **AND** the week window is bounded as it would otherwise be

#### Scenario: Extra usage cannot be opted into

- **WHEN** a seat declares `allow_overage: true`
- **THEN** configuration is refused, naming the key, as any key nobody reads is

### Requirement: A refusal the stream reports is not recorded twice

Where a worker run's stream carries a `rejected` event and the run's terminal envelope is also
recognised as a usage limit, one observation of the refusal SHALL be recorded, from the stream.

#### Scenario: One refusal, one row

- **WHEN** a run's stream carries a `rejected` event and `usageLimit` also recognises its envelope
- **THEN** exactly one observation of the refusal is recorded, from the stream

### Requirement: A refusal no stream row records comes from the envelope

Wherever no stream observation of a run's refusal is recorded, as where only the envelope reports
it, or the stream's `rejected` event cannot be read or names a window that is neither the session
nor the week, the refusal SHALL be recorded from the envelope.

#### Scenario: An unreadable rejected event leaves the envelope to record the refusal

- **WHEN** a run's stream carries a `rejected` event missing fields the parser needs, and
  `usageLimit` recognises its envelope
- **THEN** one observation of the refusal is recorded, from the envelope

#### Scenario: A refusal of a window the stream does not record is recorded from the envelope

- **WHEN** a run's stream carries a `rejected` event naming a window that is neither the session
  nor the week, and `usageLimit` recognises its envelope
- **THEN** the refusal is recorded from the envelope, so the seat is held as for any refusal

#### Scenario: No event, the envelope still records

- **WHEN** a run is refused and its stream carried no `rate_limit_event`
- **THEN** the refusal is recorded from the envelope as before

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

### Requirement: A missing reading closes a reserved seat and changes nothing else

The absence of a `rate_limit_event`, or an event that cannot be read, SHALL record no observation
from the stream, SHALL leave the run's recording as it would otherwise have been, and SHALL NOT
fail the run. Its one effect on a budget decision is the one *A seat with no reading is drawn on
only where its line is the whole window* states.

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
probe each seat that names a token and has no unexpired `usage` or `stream` reading of a window.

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

- **WHEN** a seat has an unexpired reading of both its windows
- **THEN** no probe is made on it to read it, though a crossing probe, a post-reset probe or a
  check of its credential may still probe it

#### Scenario: A probe never runs on a person's machine

- **WHEN** a seat is probed
- **THEN** the call is made by the server running the Igors, with the seat's token as the server
  holds it
- **AND** nothing is installed anywhere else for it

### Requirement: An expiry at a known reset is read by the post-reset probe

Where a seat's reading expired at a reset with a post-reset probe due, the probe *A seat probe just
after a reset measures its window* makes, that probe SHALL serve as the one *A seat nothing has
read is probed on the Igor server with its own token* requires, and no other is made.

#### Scenario: An expiry at a known reset waits for the post-reset probe

- **WHEN** a seat's session reading expires at its reset, a post-reset probe is due after that
  reset, and no run is made on the seat
- **THEN** the seat is probed ten minutes after that reset, once, and that probe also measures the
  window

### Requirement: A seat with no post-reset probe to wait for is read at once

Where a seat's reading has expired and no post-reset probe is due, or a rule of this capability
keeps the seat from being probed when one is, the seat SHALL be probed as soon as no such rule
applies, not at the next reset.

#### Scenario: An excluded post-reset probe does not leave the seat unread

- **WHEN** a seat's session reading expires at a known reset, its post-reset probe is excluded by
  the hourly limit, and no run is made on the seat
- **THEN** the seat is probed once the hourly limit allows, without waiting for another reset

### Requirement: A seat probe is one minimal call on the seat's own token alone

A seat probe SHALL be one minimal `claude -p` call with the seat's own token, run from the
directories *A seat probe runs where only the Igor can write* places, its environment set
explicitly, as task-execution requires of a worker's, holding no other credential. Its
`rate_limit_event` SHALL be recorded as a `stream` reading of the seat, exactly as a worker run's
is.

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

Every seat probe SHALL be recorded on a spend row against the seat it read, marked as a seat probe,
with its cost (0 if none was reported) and whether a `rate_limit_event` arrived. Capacity and
reporting SHALL count that row, and spend attribution between roles SHALL NOT.

#### Scenario: A probe's cost is recorded

- **WHEN** a seat probe completes
- **THEN** its reported cost is recorded against the seat it read, as a seat probe
- **AND** capacity and reporting count it
- **AND** no role's share of the seat's spend counts it

### Requirement: The probe limits are computed from the recorded probes

Any Igor, after a restart too, SHALL compute the hourly limit and the five-hour back-off of *A seat
is probed at most once an hour, and not for five hours after a probe got no event* from the spend
rows recorded for seat probes.

#### Scenario: A restart keeps the probe limits

- **WHEN** an Igor restarts less than an hour after a probe of a seat was recorded
- **THEN** it does not probe that seat until an hour after the recorded probe

### Requirement: A seat probe's spend row counts toward no condition

The spend row of a seat probe SHALL NOT count toward any condition on the seat. A probe's check of
the seat's credential is a separate row, which carries no cost.

#### Scenario: A probe's spend row counts toward no condition

- **WHEN** a seat probe is recorded on a spend row
- **THEN** that row neither opens nor clears any condition on the seat, nor counts toward one

### Requirement: A seat is probed at most once an hour, and not for five hours after a probe got no event

A seat SHALL NOT be probed more than once an hour, counted from the most recent probe of it any Igor
recorded; two Igors starting at once
may both probe. A probe that receives no readable `rate_limit_event` SHALL record no observation,
and the seat SHALL NOT be probed again for five hours, unless it was answered with an authentication
failure or the seat's credential condition is open.

#### Scenario: No event, no observation, no loop

- **WHEN** a seat probe's stream carries no `rate_limit_event`
- **THEN** no observation is recorded
- **AND** that seat is not probed again for five hours

#### Scenario: Probes are rate-limited

- **WHEN** a seat was probed less than an hour ago
- **THEN** it is not probed again, whatever its readings

#### Scenario: Another Igor's probe counts toward the hour

- **WHEN** another Igor recorded a probe of a seat less than an hour ago
- **THEN** this Igor does not probe it

#### Scenario: A failed probe is not retried at once

- **WHEN** a seat probe that was not answered with an authentication failure ends in an error exit,
  having received no `rate_limit_event`
- **THEN** no other probe of that seat is made at once
- **AND** the next waits for the hourly limit and the five-hour back-off

### Requirement: A probe still running on a seat is not doubled

A process SHALL NOT start a probe of a seat while a probe that it started on that seat is still
running.

#### Scenario: A probe still running is not doubled

- **WHEN** a probe this process started on a seat has not yet returned
- **THEN** this process starts no other probe of that seat

### Requirement: A seat probe's intervals are fixed in code

The seat probe's hourly limit, its five-hour back-off and the delays of its post-reset probe SHALL
be fixed in code, the same for every seat, and no configuration SHALL set them.

#### Scenario: The seat probe's intervals are not configuration

- **WHEN** a seat declares `probe_interval_minutes: 30`
- **THEN** configuration is refused, naming the key, as an unknown key is

### Requirement: A seat that could not be used is not probed

No seat probe SHALL be made on a seat while an unexpired refusal, an observation at 100% of a
window, holds it, until its stated reset; nor while its unexpired reading reports extra usage, until
the window that reading's `rateLimitType` names resets.

#### Scenario: A refused seat is not probed

- **WHEN** a seat has an unexpired observation at 100% of a window
- **THEN** it is not probed until that observation's reset has passed

#### Scenario: A seat spending extra usage is not probed

- **WHEN** a seat's unexpired reading reports extra usage being spent
- **THEN** it is not probed until the window the reading's `rateLimitType` names resets

### Requirement: A seat at or past its own line is not probed

No seat probe SHALL be made on a seat while its most recent unreset reading of any window is at or
past that window's line. That line SHALL be computed with the seat's own reserve, not a role's,
since a probe is made on no role's behalf.

#### Scenario: A seat past its line is not probed

- **WHEN** a seat's session reading has expired, and its most recent unreset week reading is at or
  past the week's line
- **THEN** it is not probed while that remains so

### Requirement: A seat is probed at its crossing before it is drawn on again

Where a seat's most recent unreset reading of a window was at or past the line the gate checks for
the role, and that line has since risen past it, the gate SHALL NOT start work on that reading
alone: it SHALL probe the seat first, the *crossing probe*, and decide on the reading it records.
Until the probe is made, the seat stays held, reported as holding back.

#### Scenario: A crossing is checked before work starts

- **WHEN** a seat's week reading was at its line, and the line has since risen past it
- **THEN** a seat probe is made before any work starts on the seat
- **AND** the gate decides on the probe's reading

#### Scenario: A probe at the crossing that finds the seat fuller holds it

- **WHEN** the probe made at a crossing returns a reading at or past the line
- **THEN** no work starts on the seat

#### Scenario: A seat probed just before its crossing waits for the hour

- **WHEN** a seat probe recorded a reading at or past the line, and the line rose past that
  reading less than an hour later
- **THEN** the seat stays held, as holding back at the line, until the hourly limit allows the
  crossing probe

### Requirement: A crossing probe that reads nothing leaves the old reading

Where the crossing probe records no observation, or the seat names no token to probe with, the
gate SHALL decide on the reading it has, without waiting for another probe. A probe of the seat
made within the hour before its crossing that recorded no observation SHALL count as the crossing
probe.

#### Scenario: A probe just before the crossing that read nothing is the crossing probe

- **WHEN** a seat was probed less than an hour before its line rose past its newest reading, and
  that probe recorded no observation
- **THEN** at the crossing the gate decides on the reading it already had, and waits for no probe
- **AND** the seat is not probed again until five hours after that probe, as after any probe that
  got no event, and is not held for them

#### Scenario: An earlier probe that read nothing is not the crossing probe

- **WHEN** a seat was probed more than an hour and less than five hours before its line rose
  past its newest reading, and that probe recorded no observation
- **THEN** the seat stays held, as holding back at the line, until five hours after that probe,
  when the crossing probe is made

#### Scenario: A probe at the crossing that returns nothing does not shut the seat out

- **WHEN** the probe made at a crossing records no observation
- **THEN** the gate decides on the reading it already had

#### Scenario: A seat naming no token is not held at its crossing

- **WHEN** a seat that names no token reaches a crossing
- **THEN** no probe is made on it
- **AND** the gate decides on the reading it already had, which the line has risen past, so work
  may start on the seat

#### Scenario: A crossing probe the directory check refuses shuts no seat out

- **WHEN** the probe made at a crossing is not spawned, because a directory failed the check of *Every
  directory above a seat probe is checked before it is spawned*
- **THEN** the gate decides on the reading it already had

### Requirement: A seat probe checks the seat's credential too

A probe answered with a 401 SHALL be recorded as an execution-log row with the key
`seat:<id>:credential` and a full hash of the credential. While the seat's credential condition
is open, a probe that gets a `rate_limit_event` SHALL be recorded as a check of that key finding
the condition not holding.

#### Scenario: A probe the provider refuses for its credential counts toward the condition

- **WHEN** a seat probe is answered with an authentication failure
- **THEN** it is recorded as a row carrying `seat:<id>:credential`
- **AND** the `stuck-conditions` capability decides whether that row counts toward the seat's
  credential condition
- **AND** no observation is recorded

#### Scenario: A probe that gets an event is recorded as a clearing check

- **WHEN** a seat's credential condition is open and a probe of it gets a `rate_limit_event`
- **THEN** it is recorded as a check of `seat:<id>:credential` that found the condition not
  holding
- **AND** the probe's reading is recorded as usual

### Requirement: A seat whose credential condition is open is probed hourly

While a seat's credential condition is open, a seat that names a token SHALL be probed once an
hour, whether or not it has an unexpired reading, unless *A seat that could not be used is not
probed* or *A seat at or past its own line is not probed* keeps it from being probed.

#### Scenario: A stopped credential is checked hourly

- **WHEN** a seat's credential condition is open and it was probed less than an hour ago
- **THEN** it is not probed again
- **AND** once an hour has passed it is probed again, with no five-hour back-off

#### Scenario: A stopped credential's probe that gets no event waits only the hour

- **WHEN** a seat's credential condition is open, and a probe of it exits with an error, getting
  neither a `rate_limit_event` nor an authentication failure
- **THEN** the seat is probed again once an hour has passed, not after five hours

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

#### Scenario: The state directory is found from the environment

- **WHEN** `igor serve` probes a seat
- **THEN** its state directory is `$STATE_DIRECTORY` where that is set, and otherwise
  `$XDG_STATE_HOME/igor`, or `~/.local/state/igor` where `XDG_STATE_HOME` is unset

#### Scenario: The shipped unit and image provide the state directory

- **WHEN** Igor is deployed with the shipped systemd unit or container image
- **THEN** the unit sets `StateDirectory=igor`, so the state directory is `/var/lib/igor`
- **AND** the image, where one is shipped, creates `/var/lib/igor` for the user Igor runs as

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
spawned*, the Igor SHALL log that directory and what failed, since a person has to fix it.

#### Scenario: A home that holds Claude Code's files is named

- **WHEN** neither `STATE_DIRECTORY` nor `XDG_STATE_HOME` is set, so the state directory is under
  the home of the Igor's user, and that home holds a `.claude` directory
- **THEN** no probe is spawned
- **AND** the log names the home directory and the `.claude` it holds

### Requirement: A seat probe not spawned is recorded as one that errored

A seat probe that is not spawned, because a directory failed the check of *Every directory above a
seat probe is checked before it is spawned* or its two directories could not be created, SHALL be
recorded as one that errored: a spend row with no cost and no event, and no observation or check
row.

#### Scenario: A probe the directory check refuses is recorded, and waits

- **WHEN** the directory check refuses a seat probe
- **THEN** no observation or check row is recorded
- **AND** a spend row records the probe with no cost and no event
- **AND** the next attempt waits for the hourly limit and the five-hour back-off

#### Scenario: Directories that cannot be made stop the probe

- **WHEN** a seat probe's two directories cannot be created
- **THEN** no probe is spawned, and it is recorded as one that errored, with no cost and no event

### Requirement: A role has a seat it can spend when the gate would choose one now

A role SHALL have *a seat it can spend* exactly when the budget gate, deciding for that role now,
would choose a seat: some seat serving the role is admitted by every rule the gate applies. Such a
seat has no reading at or past the role's line, is not refused or spending extra usage, and is not
passed over for want of a reading. An unread seat can be such a seat, where no reserve applies.

#### Scenario: Seats at their lines leave none to spend

- **WHEN** every seat serving a role is at or past that role's line in some window
- **THEN** the role has no seat it can spend

#### Scenario: One admitted seat is enough

- **WHEN** one seat serving a role is below the role's line in both windows, and nothing else
  passes it over
- **THEN** the role has a seat it can spend

### Requirement: Observations arrive irregularly, and a gap is waiting, not a fault

No behaviour SHALL require that a reading of a seat was taken at a particular time or interval, save
the post-reset probe, whose skipping only delays measuring a window's length, and the crossing
probe, which a held seat waits for. A gap between readings SHALL NOT be treated as an error,
including a gap past a reset that leaves a reserved
seat waiting for its next reading.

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

### Requirement: A window's length is measured, and so is whether it starts at first use

A window's length, and whether its instances run on a fixed schedule or start at the first use
after a reset, SHALL be measured, never configured. Until measured, the built-in ones stand: a
session lasts five hours from its first use, and a week seven days on a fixed schedule. A reported
length or schedule SHALL say whether it is built-in or measured, and how it was measured.

#### Scenario: Before measurement the built-in length stands, and says so

- **WHEN** no post-reset probe has measured a window and fewer than two differing resets have been
  observed for it
- **THEN** the window's built-in length and schedule are used
- **AND** both are reported as built-in rather than measured

#### Scenario: A window's length is not settable

- **WHEN** an operator supplies a window length in configuration
- **THEN** it is rejected

### Requirement: An instance is placed by its window's schedule

On a fixed schedule, one reset SHALL fix every boundary of the window. Where a window's instances
start at first use, an instance SHALL be placed only from its own reset: it starts one window
length before that reset.

#### Scenario: One reset places every boundary on a fixed schedule

- **WHEN** a window is measured to run on a fixed schedule, and one reading states its reset
- **THEN** every boundary of that window's instances is that reset moved by a whole number of
  window lengths

#### Scenario: No instance is inferred across a gap at first use

- **WHEN** a window is measured to start at first use
- **THEN** an instance is placed only from its own reset
- **AND** no instance is placed from another instance's reset

### Requirement: A seat probe just after a reset measures its window

Per seat and window type, the Igor server SHALL make a seat probe, the *post-reset probe*, ten
minutes after a reset it knows of: until that type's length and schedule are measured, then about
weekly. The delay differs only for the second probe that *A reading that matches no known length
waits for a second probe* requires.

#### Scenario: A post-reset probe keeps the probe's limits

- **WHEN** a seat's session has just reset, and the seat was probed less than an hour ago or its
  unreset week reading is at or past the week's line
- **THEN** no post-reset probe is made on it after that reset
- **AND** the measurement waits for the next reset Igor knows of

#### Scenario: The measurement is repeated

- **WHEN** a window's length and schedule were measured after a reset about a week ago
- **THEN** a post-reset probe is made after that window's next known reset

### Requirement: A post-reset probe's reading names the length and schedule

From a post-reset probe's reading, the new reset less the old SHALL be taken as the window's length
on a fixed schedule, and the new reset less the probe's time as its length at first use. Whichever
is within five minutes of the built-in or last measured length names the schedule, and the built-in
or last measured length stays in use.

#### Scenario: A post-reset probe finds a fixed schedule

- **WHEN** a session reading reported a reset at 14:00, the log holds no use of the seat since that
  reset, and a probe at 14:10 reads a new reset at 19:00
- **THEN** the session's length is five hours, measured after a reset
- **AND** its instances run on a fixed schedule

#### Scenario: A post-reset probe finds instances starting at first use

- **WHEN** a session reading reported a reset at 14:00, the log holds no use of the seat since that
  reset, and a probe at 14:10 reads a new reset at 19:10
- **THEN** the session's length is five hours, measured after a reset
- **AND** its instances start at first use

#### Scenario: The seconds a probe takes do not hide the schedule

- **WHEN** a session reading reported a reset at 14:00, the log holds no use of the seat since that
  reset, and a probe whose reading arrives at 14:10:20 reads a new reset at 19:10:00
- **THEN** the session's instances start at first use
- **AND** its length is five hours, not twenty seconds less

### Requirement: A reading that matches no known length waits for a second probe

Where neither difference of *A post-reset probe's reading names the length and schedule* is within
five minutes of the built-in or last measured length, the window's next post-reset probe SHALL be
made at a delay at least ten minutes longer. Whichever of the two differences is the same, within
five minutes, after both probes SHALL name the schedule and be the length.

#### Scenario: One probe against no expected length settles nothing

- **WHEN** neither difference a post-reset probe gives is within five minutes of the built-in
  length or the last measured one
- **THEN** neither the length nor the schedule in use changes
- **AND** a post-reset probe after a later reset, at a different delay, settles it

#### Scenario: A second probe at another delay settles the schedule

- **WHEN** a post-reset probe after a later reset, at a different delay, reads its new reset
- **THEN** a new reset that does not move with the probe's delay names a fixed schedule, and one
  that moves by the same amount names instances starting at first use

#### Scenario: A longer length measured after a reset is followed

- **WHEN** post-reset probes after two resets, at different delays, measure a session length
  longer than five hours
- **THEN** that length is used, and reported as measured after a reset

### Requirement: A post-reset probe counts only where no use is recorded

As an exception to *A post-reset probe's reading names the length and schedule*, a post-reset
probe's reading SHALL name neither the window's length nor its schedule where the log holds use
of the seat since the reset the probe follows: a `stream` observation of the seat, or an
invocation recorded against it, that the log times after that reset and before the probe.

#### Scenario: A post-reset probe on a seat used since the reset names no schedule

- **WHEN** a session reading reported a reset at 14:00, the log holds a worker run on the seat
  that it times at 14:06, and a post-reset probe at 14:10 reads a new reset at 19:02
- **THEN** the probe's reading is recorded as a reading of the seat
- **AND** neither the session's length nor its schedule in use changes
- **AND** a post-reset probe is still due after the session's next known reset

### Requirement: A shorter window length is also taken from ordinary readings

The smallest positive difference between two differing reset instants among a window's `stream`
observations is a passive estimate of its length. Resets less than an hour apart SHALL count as one
reset, not two. The estimate SHALL replace the length in use only where shorter; a longer one SHALL
be reported and not used.

#### Scenario: Unread instances do not stretch the window

- **WHEN** no post-reset probe has measured a window, and the resets of its observations differ by
  five hours and by fifteen hours
- **THEN** its length is five hours

#### Scenario: Two reports of one reset do not shorten the window

- **WHEN** two observations of a session report resets three seconds apart
- **THEN** they count as one reset, and the session's length does not change

#### Scenario: A shorter passive length replaces the one in use

- **WHEN** the smallest difference between a window's observed resets is shorter than the length
  in use
- **THEN** that measured length is used
- **AND** nothing is configured for it to take effect

#### Scenario: A longer passive length is reported and not used

- **WHEN** no post-reset probe has measured a window, and every difference between its observed
  resets is longer than its built-in length
- **THEN** the built-in length is still used
- **AND** reporting shows the measured length beside it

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

### Requirement: Budget reporting says when a seat holding back returns

Budget reporting SHALL say that a seat at or past its line is holding back, and SHALL name, for
each role's line, the instant that line reaches the seat's newest reading, as *A handoff for a
window the line shut states its crossing, marked approximate* does for a handoff.

#### Scenario: Reporting says when the line passes the reading

- **WHEN** a seat declares a reserve of 0.3, its week reading is 94%, and 30% of the week remains,
  so its line is 91%
- **THEN** reporting says the seat is holding back
- **AND** it names the instant at which 20% of the week remains, when the line reaches 94%

### Requirement: A handoff for a window the line shut states its crossing, marked approximate

Where a window is shut because its reading is at or above the reserve line the gate checks, and the
reading is below 100%, the hour a handoff states for that window SHALL be the instant the line
rises past the reading, not the window's reset, and it SHALL be marked approximate.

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

#### Scenario: A configured capacity is refused

- **WHEN** a seat declares `capacity_estimate`
- **THEN** configuration is refused, naming the key, as any key nobody reads is

### Requirement: A seat whose token is missing is reported unreadable

A seat whose named token is not available SHALL be reported unreadable, and no other credential
SHALL be used in its place. An unreadable seat SHALL be judged on its recorded observations, and
SHALL NOT keep the other seats from being reported or used.

#### Scenario: A missing token is refused, not substituted

- **WHEN** a seat names a token that is not available
- **THEN** the seat is reported unreadable
- **AND** no other credential is used in its place

#### Scenario: An unreadable seat is not treated as free

- **WHEN** a seat's usage cannot be read
- **THEN** it is judged on its recorded observations against its line rather than passed over on
  that ground alone
- **AND** where it has no unreset observation, it is judged as *A seat with no reading is drawn on
  only where its line is the whole window* says

#### Scenario: One unreadable seat does not blind the rest

- **WHEN** one seat of several cannot be read
- **THEN** the others are still reported and still usable

### Requirement: Recorded spend attributes a seat between its roles, and decides no headroom

Recorded cost, an equivalent value at list prices, SHALL be used to apportion a seat between the
roles drawing on it, and to derive the seat's capacity in dollars for reporting. It SHALL NOT
decide whether the seat has anything left: that is decided by the seat's reading against its line
(*The reserve is untouchable*).

#### Scenario: A role's share derived from its spend

- **WHEN** two roles have drawn on one seat
- **THEN** each role's share of the consumed limit follows its share of recorded cost

#### Scenario: No recorded spend attributes nothing

- **WHEN** a seat has no recorded spend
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

### Requirement: A window's reserve line is 1 − r × remaining

A window's reserve line SHALL be:

    line      = 1 − r × remaining
    remaining = (resetsAt − now) ÷ window length, clamped to [0, 1]

`r` is the larger of the seat's reserve and the role's, as *A role may hold back more of a seat
than the seat does* states it, `resetsAt` is the checked reading's reset, and the window length is
the one in use for that window.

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

The line SHALL be checked against the window's newest unreset all-models reading, of any
source: a `stream` reading, a `usage` row, a live `/usage` read wherever one is made, or a refusal.
A refusal SHALL count as such a reading whether or not it names a model, and needs no
`rate_limit_event`.

#### Scenario: A refusal is the reading until its reset

- **WHEN** a seat's newest observation of its session is a refusal recorded from a run's envelope,
  and its reset has not passed
- **THEN** the session's reading is 100%, and no work starts on the seat
- **AND** once the reset passes, that row no longer bears on the session

#### Scenario: A refusal of one model's week holds the seat

- **WHEN** a seat's newest unreset week observation is a refusal of one model's weekly window
- **THEN** the week's reading is 100%, and no work starts on the seat until that refusal's reset

### Requirement: A reading that shuts its window is the one checked until the reset

As an exception to *The line is checked against the newest unreset reading, a refusal included*,
where a reading shuts its window until the window resets, as *A newer reading of an instance
replaces an older one* says, the line SHALL be checked against that reading until then.

#### Scenario: A lower reading after a refusal admits no work

- **WHEN** a seat has an unreset refusal of its week, and a newer reading of that instance is 40%
- **THEN** no work starts on the seat until the refusal's reset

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

For its `budget_share` ceiling, what a role has consumed of a seat's window SHALL be the fraction
of that window that the seat's newest unreset reading reports used, multiplied by the role's share
of the seat's recorded cost, which *A role's ceiling counts only the current window's cost* limits
to the current window. No capacity figure SHALL enter the measure.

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

### Requirement: A new observation's source is `limit` or `stream`

New observations SHALL be `limit` or `stream` only; rows already recorded as `usage` SHALL still be
read like any other.

#### Scenario: A recorded usage reading is still read

- **WHEN** the log holds an observation with source `usage`
- **THEN** it is read, and bears on capacity, expiry and reporting as any observation does

#### Scenario: Nothing new is recorded as a usage reading

- **WHEN** any observation is recorded
- **THEN** its source is `limit` or `stream`

### Requirement: An approximate hour is worded "back around"

An hour that a handoff marks approximate SHALL read "back around", and an unmarked one "back at".

#### Scenario: The wording follows the mark

- **WHEN** a handoff states one hour that is marked approximate and another that is not
- **THEN** the first reads "back around" and the second "back at"

## REMOVED Requirements

### Requirement: Usage is read from the seat, not supplied by a person

**Reason**: It derives what a seat has left from recorded spend where no reading answers. Under
the moving line a seat is admitted on its reading alone, and recorded spend decides nothing.

**Migration**: Replaced by *A seat's fullness is read from the seat, not supplied by a person* and
*A seat whose token is missing is reported unreadable*, added by this change. Between them they
keep every other rule and scenario, and remove `capacity_estimate`, which is no longer a seat key.

### Requirement: A declared capacity is a starting figure for each window it names

**Reason**: Under the moving line a reserved seat starts on a reading, which a seat probe
supplies, so no declared capacity is needed, and `capacity_estimate` is no longer a seat key.

**Migration**: A seat declaring `capacity_estimate` is refused, as any key nobody reads is (the
scenario *A configured capacity is refused* of *A seat's fullness is read from the seat, not
supplied by a person*).

### Requirement: Recorded spend attributes a seat between its roles

**Reason**: It made recorded spend, taken against a capacity, what decides whether a seat has
anything left, and its scenario *The record decides exhaustion where no reading can* says so.
Under the moving line that is decided by the seat's reading, and openspec will not archive a
`MODIFIED` block that drops the scenario.

**Migration**: Replaced by *Recorded spend attributes a seat between its roles, and decides no
headroom*, added by this change. It keeps apportioning between roles and deriving the reported
capacity, and says the record opens and shuts nothing.

## RENAMED Requirements

- FROM: `### Requirement: A seat with no capacity figure at all protects no floor`
- TO: `### Requirement: A seat with no reading is drawn on only where its line is the whole window`

## MODIFIED Requirements

### Requirement: Limits the provider reports but the loop does not enforce are still shown

Where the provider reports a limit the loop does not act on, such as one model's weekly reading
that is not a refusal, alongside the overall one, that figure SHALL appear in budget reporting.

A fleet concentrated on one model can exhaust a limit the headline figures never show, and
omitting it would make that failure unexplainable.

#### Scenario: Per-model limit surfaced

- **WHEN** the provider reports a limit scoped to one model
- **THEN** budget reporting includes it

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

- **WHEN** a seat that no live read reaches at the gate is shut in both windows by readings and
  refusals recorded earlier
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
taken, the instant the window resets, and its source: a usage reading (`usage`), a provider limit
error (`limit`), or a `rate_limit_event` (`stream`). An observation of a window scoped to one
model SHALL record that model. The reset SHALL
be recorded as an instant comparable with the present.

#### Scenario: One record shape for every source

- **WHEN** a reading of seat `adam`'s week is recorded from a run's stream
- **THEN** it is a row such as
  `{"at":…,"seat":"adam","window":"week","percentUsed":86,"resetsAt":…,"source":"stream"}`, the
  shape a `limit` or `usage` row also has

#### Scenario: A limit error becomes an observation at 100%

- **WHEN** the provider refuses a run because a window is exhausted, and the run's stream
  reported no refusal
- **THEN** an observation is recorded at 100% for that window, with the reset the provider
  stated and source `limit`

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

A seat SHALL be drawn on only where it is known to be below its line in every window (*The reserve
is untouchable*). Where it has no unreset reading of a window and the reserve its line uses is not
0, it SHALL be passed over for that role, saying so; where that reserve is 0 it MAY be drawn on,
stopped by the provider's refusal.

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
- **AND** the window it names is shut until its reset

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
decides for a window with no unreset reading.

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
- **AND** each may carry the seat past the line by its own overshoot

### Requirement: Capacity is recorded spend divided by the fraction it consumed

A seat's capacity for a window SHALL be derived as Igor's spend recorded for that seat within the
window instance an observation belongs to, bounded by its reset and the window's length, divided by
the fraction of the window it reported consumed, never from spend over all recorded history. An
observation with no recorded spend in its instance SHALL yield none.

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
no unreset reading SHALL be reported as unread, distinct from one at its line or refused.

#### Scenario: Headroom legible per window

- **WHEN** an operator inspects the budget
- **THEN** each seat's reading, reserve, line, headroom, reset time and Igor spend are shown for
  every window
- **AND** each reading is shown with its source and the time it was taken

#### Scenario: An unmeasured seat reads as unmeasured

- **WHEN** a seat has no observation for a window
- **THEN** reporting says so
- **AND** it does not report that seat as having no capacity left

#### Scenario: A seat whose readings have all reset reads as unread

- **WHEN** every reading of a seat's window has passed its reset, and none was a refusal
- **THEN** reporting says the window is unread
- **AND** it does not report the seat as at its line or as refused

### Requirement: A limit error lowers the estimate that permitted it

An observation implying a capacity lower than the seat's current estimate SHALL lower that
estimate. A limit error always does: it says the window was full when the estimate said there was
room. The estimate is reported, not a gate input; a refusal acts on the gate directly, as a reading
at 100%.

#### Scenario: The estimate falls after a refusal

- **WHEN** the provider refuses a run on a seat whose estimate said capacity remained
- **THEN** the seat's capacity estimate for that window is lowered to what the refusal implies

#### Scenario: Correction requires no operator

- **WHEN** an estimate has been corrected by a limit error
- **THEN** no reading is re-run and no configuration is edited to make the correction take
  effect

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

- **WHEN** a seat is blocked in both windows and one of them names no return
- **THEN** the hour stated is marked approximate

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
