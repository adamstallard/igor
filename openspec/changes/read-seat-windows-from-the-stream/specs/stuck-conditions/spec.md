## ADDED Requirements

### Requirement: A seat probe counts toward its seat's credential condition, and clears it when it succeeds

A seat probe refused for authentication SHALL count as one recorded occurrence of
`seat:<id>:credential`, as a refused run does, so the condition opens only once its occurrences
recur as *A condition that recurs stops the affected scope from taking new work* requires. A seat
probe that gets a `rate_limit_event` SHALL clear the seat's open credential condition at once, without waiting for
a cooldown or letting an item through to test it.

#### Scenario: A seat probe's refusal counts as a refused run

- **WHEN** a seat probe is answered with an authentication failure
- **THEN** it counts as one occurrence of `seat:<id>:credential`, as a refused run does, and the
  condition opens once its occurrences recur as *A condition that recurs stops the affected scope
  from taking new work* requires

#### Scenario: A seat probe that succeeds clears the condition

- **WHEN** a seat's credential condition is open and a seat probe of it succeeds
- **THEN** the condition clears, without waiting for a cooldown or letting an item through to test
  it
- **AND** a report of when the condition's next probe is due names the seat's next hourly seat
  probe
