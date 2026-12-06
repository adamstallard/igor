## ADDED Requirements

### Requirement: A seat probe counts toward its seat's credential condition, and clears it when it gets an event

A seat probe refused for authentication SHALL count as one recorded occurrence of
`seat:<id>:credential`, as a refused run does. A seat probe that gets a `rate_limit_event` SHALL
clear the seat's open credential condition at once, with no cooldown or item to test it. While the
condition is open, a report of its next test SHALL name the end of its cooldown, or the seat's next
hourly seat probe where that comes sooner, the seat names a token and no `seat-budget` exclusion
holds it.

#### Scenario: A seat probe's refusal counts as a refused run

- **WHEN** a seat probe is answered with an authentication failure
- **THEN** it counts as one occurrence of `seat:<id>:credential`, as a refused run does, and the
  condition opens once its occurrences recur as *A condition that recurs stops the affected scope
  from taking new work* requires

#### Scenario: A seat probe that gets an event clears the condition

- **WHEN** a seat's credential condition is open and a seat probe of it gets a `rate_limit_event`
- **THEN** the condition clears, without waiting for a cooldown or letting an item through to test
  it

#### Scenario: The next test reported is the sooner of the probe and the cooldown

- **WHEN** a seat that names a token has an open credential condition, its cooldown ends in 40
  minutes, its next hourly seat probe is due in 20, and no refusal, overage or line exclusion of
  `seat-budget` holds the seat
- **THEN** a report of when the condition will next be tested names the probe, in 20 minutes

#### Scenario: A seat that cannot be probed reports its cooldown

- **WHEN** a seat that names no token has an open credential condition
- **THEN** a report of when the condition will next be tested names the end of its cooldown

#### Scenario: An excluded seat reports its cooldown

- **WHEN** a seat that names a token has an open credential condition, and a refusal of its week
  excludes it from probes
- **THEN** a report of when the condition will next be tested names the end of its cooldown
