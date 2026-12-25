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

- **WHEN** a seat's credential condition stops the seat, and a seat probe of the seat is answered
  with an authentication failure
- **THEN** the probe's row is no recurrence and enters no judgement of the condition's cooldown
- **AND** that is the rule of *In a stopped scope, only probe runs settle its condition*, since a
  seat probe takes no item and so is not a probe run

#### Scenario: A seat probe that gets an event clears the condition

- **WHEN** a seat's credential condition is open and a seat probe of it gets a `rate_limit_event`
- **THEN** the condition clears, without waiting for a cooldown or letting an item through to test
  it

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
