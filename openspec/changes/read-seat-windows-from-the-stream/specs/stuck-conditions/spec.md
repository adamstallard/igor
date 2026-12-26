## ADDED Requirements

### Requirement: A seat probe counts toward its seat's credential condition, and clears it when it gets an event

While a seat's credential condition does not stop the seat, a seat probe, as `seat-budget` defines
it, refused for authentication SHALL count as one recorded occurrence of `seat:<id>:credential`, as
a refused run does, although a probe hands nothing off. A seat probe that gets a `rate_limit_event` SHALL clear the seat's open
credential condition at once, with no cooldown or item to test it.

#### Scenario: A seat probe's refusal counts as a refused run

- **WHEN** a seat probe is answered with an authentication failure, and the seat's credential
  condition does not stop the seat
- **THEN** it counts as one occurrence of `seat:<id>:credential`, as a refused run does, and the
  condition opens once its occurrences recur as *A condition that recurs stops the affected scope
  from taking new work* requires

#### Scenario: A refusal while the condition stops the seat counts as nothing

- **WHEN** a seat's credential condition stops the seat, and a seat probe of the seat, made with
  the credential the condition was observed against, is answered with an authentication failure
- **THEN** the probe's row is no recurrence and enters no judgement of the condition's cooldown
- **AND** a probe made with another credential is not this case: its row clears the condition at
  once, as any row made with another credential does

#### Scenario: A seat probe that gets an event clears the condition

- **WHEN** a seat's credential condition is open and a seat probe of it gets a `rate_limit_event`
- **THEN** the condition clears, without waiting for a cooldown or letting an item through to test
  it

### Requirement: A seat probe that gets an event sets the count of refusals back to zero

While a seat's credential condition has not opened, a `check` row recording that a seat probe
got a `rate_limit_event` SHALL set the condition's count of refusals back to zero, as a run in which
the condition did not recur does. A seat probe that gets neither such an event nor an
authentication failure SHALL leave the count as it was.

#### Scenario: Refusals with a successful probe between them do not add up

- **WHEN** three refusals of a seat's credential in a row would stop the seat, and two are recorded
- **AND** a seat probe of the seat then gets a `rate_limit_event`, and the refusal after that is
  recorded
- **THEN** the condition does not open, and one refusal counts toward it

#### Scenario: A probe that gets no event keeps the count

- **WHEN** three refusals of a seat's credential in a row would stop the seat, and two are recorded
- **AND** a seat probe of the seat then gets no `rate_limit_event` and no authentication failure, and
  the refusal after that is recorded
- **THEN** that is the third refusal in a row, so the condition opens

### Requirement: The refusals reported for a credential include a seat probe's

As an exception to *Reporting tells a refused credential from an unreadable one, and clears
nothing*, which has Igor print how many runs the provider refused a credential on, Igor SHALL print
how many refusals in a row count toward the seat's credential condition, whether a run or a seat
probe met them, worded as "refused N times in a row" and not as a number of runs. Any time it prints
for them SHALL be that of the last refusal counted.

#### Scenario: Refusals of runs and seat probes are reported as one count

- **WHEN** three refusals of a seat's credential in a row stop the seat, the provider refuses it on two
  runs and then on a seat probe, and an operator asks for the credential state
- **THEN** the report says that the credential was refused 3 times in a row, and does not say 3 runs

#### Scenario: A refusal that does not count leaves the report as it was

- **WHEN** a seat's credential condition opened at the third refusal in a row, and an hourly seat
  probe made while the condition stops the seat is refused too
- **THEN** the report still says 3 times in a row, and gives the time of the third refusal as the time
  of the last one counted

### Requirement: An open credential condition's next test may be a seat probe

While a seat's credential condition is open, a report of when it is next tested SHALL name the end
of its cooldown. Where `seat-budget`'s *A seat nothing has read is probed on the Igor server with
its own token* makes a probe of the seat due for that condition before the cooldown ends, the report
SHALL name that probe instead.

#### Scenario: The next test reported is the sooner of the probe and the cooldown

- **WHEN** a seat that names a token has an open credential condition, its cooldown ends in 40
  minutes, its next hourly seat probe is due in 20, and no rule of `seat-budget` keeps the seat
  from being probed
- **THEN** a report of when the condition will next be tested names the probe, in 20 minutes

#### Scenario: A seat that cannot be probed reports its cooldown

- **WHEN** a seat that names no token has an open credential condition
- **THEN** a report of when the condition will next be tested names the end of its cooldown

#### Scenario: An excluded seat reports its cooldown

- **WHEN** a seat that names a token has an open credential condition, and a reading that reports
  extra usage excludes it from probes
- **THEN** a report of when the condition will next be tested names the end of its cooldown

### Requirement: A seat probe writes no probe row

A seat probe SHALL append no probe row to the execution log, since it takes no item.

#### Scenario: A seat probe of a stopped seat holds nothing

- **WHEN** a seat's credential condition stops the seat, its cooldown has passed, and a seat probe
  made on the seat gets no `rate_limit_event`
- **THEN** the seat probe appends no probe row
- **AND** the condition's probe is due as it would be had no seat probe been made
