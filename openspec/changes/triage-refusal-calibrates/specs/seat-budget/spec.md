## ADDED Requirements

### Requirement: A refusal met during triage is recorded as a full reading of the seat that refused

Where the provider refuses a triage call on a seat the budget gate named, an observation at 100%
SHALL be recorded for that seat with source `limit`. Its window and its reset SHALL be decided as
for a refused run. A preview, a cycle run only to show what it would do, SHALL record none.

#### Scenario: A refused triage call records the observation

- **WHEN** the provider refuses a triage call on a seat the gate named, in a field the provider
  fills
- **THEN** an observation is recorded at 100% for that seat and window, with source `limit`
- **AND** the reset the refusal stated is recorded with it

#### Scenario: The same reading as a refused run

- **WHEN** a triage refusal and a run's refusal carry the same limit fields
- **THEN** the same window is concluded and the same reset is recorded for each

#### Scenario: A preview records no refusal

- **WHEN** a preview of a cycle meets a triage refusal
- **THEN** no observation is recorded

#### Scenario: A refusal with no seat behind it records nothing

- **WHEN** an organization declares no seats, so budget is not enforced and the triage call is made
  with no seat named, and the provider refuses it
- **THEN** no observation is recorded
- **AND** nothing is attributed to a seat that was not named

#### Scenario: A refusal naming no reset is still recorded

- **WHEN** a triage refusal names no reset, or names one already past
- **THEN** the observation is recorded without a reset

### Requirement: A triage refusal is recognised from a provider-filled field

A triage call SHALL count as refused where it returned no verdict, and the recogniser a refused run
uses finds a usage limit in a field the provider filled. A 429 status SHALL count as a usage limit.
A limit named only in the call's result text SHALL NOT count.

#### Scenario: Prose alone records nothing

- **WHEN** a triage call fails and only its result text mentions a usage limit, with no field the
  provider fills naming one
- **THEN** no observation is recorded
- **AND** the call is reported as the failure it otherwise is

#### Scenario: An ordinary triage failure is not a refusal

- **WHEN** a triage call fails for a reason that is not a usage limit
- **THEN** no observation is recorded
- **AND** the stage goes on to the next candidate

#### Scenario: An envelope that does not say whether it errored can still be a refusal

- **WHEN** a triage call returns no verdict, and its envelope, the JSON result it prints on exit,
  has a 429 status and no `is_error` field
- **THEN** the call counts as refused, as a run with that envelope does

### Requirement: A triage refusal recorded from its event is recorded once

Where an observation of a triage call's refusal is recorded from the call's own `rate_limit_event`,
the event in which the provider reports a seat's usage, no second one SHALL be recorded from its
envelope. Any other refusal that is to be recorded SHALL be recorded from the envelope.

#### Scenario: A refusal recorded from the call's event is not recorded again

- **WHEN** a refused triage call carries a `rate_limit_event` reporting it `rejected`, and an
  observation of the refusal is recorded from that event
- **THEN** no observation is recorded from the call's envelope

#### Scenario: A refusal no event recorded is recorded from the envelope

- **WHEN** a refused triage call carries no `rate_limit_event`, as under `--output-format json`, or
  one from which no observation of the refusal is recorded
- **THEN** an observation is recorded from the call's envelope

### Requirement: One refusal is one observation, however many calls met it

A cycle's model stage SHALL make no further triage call once one is refused, whether or not a seat
was named for it. The stage SHALL record at most one observation of the refusal, without reading the
log first.

#### Scenario: Many refused calls record one row

- **WHEN** a cycle's model stage would meet the same refusal on each of several candidates
- **THEN** exactly one observation is recorded for that seat and window
- **AND** no further triage call is made in that stage

#### Scenario: A refusal with no seat stops the stage too

- **WHEN** an organization declares no seats, and the provider refuses a triage call
- **THEN** no further triage call is made in that stage

#### Scenario: Exactly-once is not read-modify-write

- **WHEN** an observation is recorded for a triage refusal
- **THEN** the log is not read first to decide whether to write
- **AND** two Igors recording refusals on the same seat neither lose a row nor depend on having
  read each other's

#### Scenario: A later cycle records its own refusal

- **WHEN** a subsequent cycle meets a refusal on the same seat and window
- **THEN** it records its own observation

### Requirement: Verdicts reached before a triage refusal stand

A refusal SHALL change no verdict its stage had already reached, and SHALL leave the cost of the
stage's calls counted.

#### Scenario: Earlier verdicts survive the refusal

- **WHEN** some candidates were triaged before the refusal was met
- **THEN** their verdicts stand and are acted on as usual
- **AND** the cost already reported for them is still counted

### Requirement: A candidate whose triage call was refused is left untriaged

A candidate whose triage call was refused SHALL be handled as one no model call was made about. It
and the candidates the stage did not reach SHALL be recorded as untriaged, naming the refusal, under
`work-triage`'s *A candidate left untriaged is not a candidate triage decided about*.

#### Scenario: The untriaged candidates come back

- **WHEN** a stage stops early because a call was refused, and no candidate of the same source that
  got a verdict in that cycle has the same `updatedAt` as one left over, since the watermark is a
  time and cannot pass one of the two and not the other
- **THEN** the refused candidate and each candidate the stage did not reach are recorded as
  untriaged, naming the refusal as the reason, and hold their source's watermark back
- **AND** the next cycle with capacity considers them again, with no edit or reply needed

### Requirement: A refused triage call is not a failed one

A refused triage call SHALL NOT count as a failed call under `work-discovery`'s *A failed triage
call leaves the candidate in the pool*, which keeps the ids of a limited number of candidates, the
*carried* ones, to offer them to triage again. The refusal is the seat's fault, so it SHALL NOT use
up one of those places.

#### Scenario: A refusal starts no carrying

- **WHEN** the provider refuses the call about a candidate that is not carried
- **THEN** the candidate is not carried, and holds its source's watermark back as an untriaged one

#### Scenario: A candidate already carried stays carried

- **WHEN** the provider refuses the call about a candidate that is already carried
- **THEN** the candidate is still carried
- **AND** it does not hold its source's watermark back, because being carried already brings it back
