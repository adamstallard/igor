## ADDED Requirements

### Requirement: A seat probe counts toward its seat's credential condition, and clears it when it gets an event

A seat probe refused for authentication SHALL count as one recorded occurrence of
`seat:<id>:credential`, as a refused run does, so the condition opens only at its recurrence
threshold. A seat probe that gets a `rate_limit_event` SHALL clear the seat's open credential
condition at once, without waiting for a cooldown or letting an item through to test it. While the
condition is open, a report of when it will next be tested SHALL name the seat's next hourly seat
probe.

#### Scenario: A seat probe's refusal counts as a refused run

- **WHEN** a seat probe is answered with an authentication failure
- **THEN** it counts as one occurrence of `seat:<id>:credential`, as a refused run does, and the
  condition opens once its occurrences recur as *A condition that recurs stops the affected scope
  from taking new work* requires

#### Scenario: A seat probe that gets an event clears the condition

- **WHEN** a seat's credential condition is open and a seat probe of it gets a `rate_limit_event`
- **THEN** the condition clears, without waiting for a cooldown or letting an item through to test
  it

#### Scenario: The next probe reported is the hourly seat probe

- **WHEN** a seat's credential condition is open and a report states when it will next be tested
- **THEN** it names the seat's next hourly seat probe
